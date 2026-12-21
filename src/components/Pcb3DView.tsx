// 3D 실물 PCB 뷰어 (Three.js PBR + 53종 프로시저럴 3D 부품 + 궤도 회전/확대/선택)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useStore } from '../store';
import { useT } from '../i18n';
import { getDef, partBox } from '../lib/library';
import { partName } from '../lib/library.i18n';
import { HOLE_D, mountingHoles } from '../lib/features';
import { netConnections } from '../lib/geometry';
import { SOLDERMASK_THEMES, type SoldermaskThemeId } from '../lib/pcb3dHelpers';
import { buildBoardTextures } from '../lib/pcb3dTextures';
import { buildPart3D, createSharedMaterials, PCB_THICKNESS, ResourceBag } from '../lib/pcb3dModels';
import CanvasHud from './CanvasHud';

type CameraPreset = 'iso' | 'top' | 'bottom';

const THEME_IDS: SoldermaskThemeId[] = ['green', 'black', 'blue', 'red', 'white'];

function createRoundedBoardShape(bw: number, bh: number, r: number, holes: [number, number][]): THREE.Shape {
  const hw = bw / 2, hh = bh / 2;
  const rr = Math.min(r, hw, hh);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + rr, -hh);
  shape.lineTo(hw - rr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  shape.lineTo(hw, hh - rr);
  shape.quadraticCurveTo(hw, hh, hw - rr, hh);
  shape.lineTo(-hw + rr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  shape.lineTo(-hw, -hh + rr);
  shape.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);

  for (const [hx, hy] of holes) {
    const hole = new THREE.Path();
    hole.absarc(hx - hw, hy - hh, HOLE_D / 2, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  return shape;
}

export default function Pcb3DView() {
  const project = useStore((s) => s.project);
  const selected = useStore((s) => s.selected);
  const realSide = useStore((s) => s.realSide);
  const show = useStore((s) => s.showLayer);
  const appearance = useStore((s) => s.appearance);
  const fitTick = useStore((s) => s.fitTick);
  const lastRoute = useStore((s) => s.lastRoute);
  const { select, rotatePart, toggleLockPart, duplicatePart, deletePart, setRealSide } = useStore.getState();
  const t = useT();

  const hostRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [maskTheme, setMaskTheme] = useState<SoldermaskThemeId>(() => {
    try {
      const saved = localStorage.getItem('ezboard.pcbMask') as SoldermaskThemeId | null;
      if (saved && saved in SOLDERMASK_THEMES) return saved;
    } catch { /* 무시 */ }
    return 'green';
  });
  const [zoomPct, setZoomPct] = useState(100);
  const [hoveredRef, setHoveredRef] = useState<string | null>(null);
  const [preset, setPreset] = useState<CameraPreset>(realSide === 'bottom' ? 'bottom' : 'iso');

  // Three.js 인스턴스 참조
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const boardGroupRef = useRef<THREE.Group | null>(null);
  const partsGroupRef = useRef<THREE.Group | null>(null);
  const selMeshRef = useRef<THREE.LineLoop | null>(null);
  const bagRef = useRef<ResourceBag | null>(null);
  const texDisposeRef = useRef<(() => void) | null>(null);
  const baseDistRef = useRef(90);
  const animTargetRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; progress: number; startPos: THREE.Vector3; startTarget: THREE.Vector3 } | null>(null);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);

  const changeMaskTheme = (id: SoldermaskThemeId) => {
    setMaskTheme(id);
    try { localStorage.setItem('ezboard.pcbMask', id); } catch { /* 무시 */ }
  };

  /** 카메라 프리셋 목표 위치 계산 */
  const moveCameraTo = useCallback((mode: CameraPreset, instant = false) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const { width: bw, height: bh } = useStore.getState().project.board;
    const diag = Math.hypot(bw, bh);
    const dist = Math.max(54, diag * 1.25);
    baseDistRef.current = dist;

    let pos: THREE.Vector3;
    if (mode === 'top') {
      pos = new THREE.Vector3(0, dist * 1.08, 0.01);
    } else if (mode === 'bottom') {
      pos = new THREE.Vector3(0, -dist * 0.92, dist * 0.52);
    } else {
      pos = new THREE.Vector3(dist * 0.44, dist * 0.84, dist * 0.72);
    }
    const target = new THREE.Vector3(0, 1.5, 0);
    setPreset(mode);

    if (instant) {
      animTargetRef.current = null;
      cam.position.copy(pos);
      ctrl.target.copy(target);
      ctrl.update();
      setZoomPct(100);
    } else {
      animTargetRef.current = {
        startPos: cam.position.clone(),
        startTarget: ctrl.target.clone(),
        pos,
        target,
        progress: 0,
      };
    }
  }, []);

  const zoomBy = useCallback((factor: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    animTargetRef.current = null;
    const dir = cam.position.clone().sub(ctrl.target);
    const nextLen = Math.min(420, Math.max(18, dir.length() * factor));
    dir.setLength(nextLen);
    cam.position.copy(ctrl.target).add(dir);
    ctrl.update();
    setZoomPct(Math.round((baseDistRef.current / Math.max(1, nextLen)) * 100));
  }, []);

  // 1. WebGLRenderer · Scene · Lights · OrbitControls 초기화
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
      });
    } catch {
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: false,
          alpha: false,
          preserveDrawingBuffer: true,
        });
      } catch (err) {
        console.error('[ezBoard 3D] WebGL init failed:', err);
        setWebglError(err instanceof Error ? err.message : 'WebGL unavailable');
        return;
      }
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.className = 'pcb3d-canvas';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(useStore.getState().appearance === 'light' ? '#dfe3e8' : '#18191d');

    let pmrem: THREE.PMREMGenerator | null = null;
    let envTex: THREE.Texture | null = null;
    try {
      pmrem = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      envTex = pmrem.fromScene(room, 0.04).texture;
      room.dispose();
      scene.environment = envTex;
      scene.environmentIntensity = 0.65;
    } catch (err) {
      console.warn('[ezBoard 3D] PMREM environment skipped:', err);
    }

    const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 1200);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 18;
    controls.maxDistance = 420;
    controls.maxPolarAngle = Math.PI - 0.04;
    controls.minPolarAngle = 0.04;

    // 스튜디오 3점 조명
    const hemi = new THREE.HemisphereLight('#ffffff', '#3a4252', 0.72);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff8ec', 1.45);
    key.position.set(60, 110, 75);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 10;
    key.shadow.camera.far = 360;
    const d = 110;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0006;
    scene.add(key);

    const fill = new THREE.DirectionalLight('#b7d3ff', 0.65);
    fill.position.set(-70, 50, -60);
    scene.add(fill);

    const under = new THREE.DirectionalLight('#d8e6ff', 0.78);
    under.position.set(-20, -90, 45);
    scene.add(under);

    const boardGroup = new THREE.Group();
    const partsGroup = new THREE.Group();
    boardGroup.add(partsGroup);
    scene.add(boardGroup);

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    controlsRef.current = controls;
    boardGroupRef.current = boardGroup;
    partsGroupRef.current = partsGroup;

    const resize = () => {
      const r = host.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      camera.aspect = r.width / r.height;
      camera.updateProjectionMatrix();
      renderer.setSize(r.width, r.height, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    // 사용자 입력 시작 시 자동 카메라 애니메이션 중단
    const onControlStart = () => { animTargetRef.current = null; };
    const onControlChange = () => {
      const dist = camera.position.distanceTo(controls.target);
      setZoomPct(Math.round((baseDistRef.current / Math.max(1, dist)) * 100));
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // 포인터 클릭으로 부품 선택 / 호버 감지
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const pickRef = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return null;
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(partsGroup.children, true);
      for (const h of hits) {
        let obj: THREE.Object3D | null = h.object;
        while (obj) {
          if (typeof obj.userData.ref === 'string') return obj.userData.ref;
          obj = obj.parent;
        }
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 0) pointerDownRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const start = pointerDownRef.current;
      pointerDownRef.current = null;
      if (!start || e.button !== 0) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) return;
      const ref = pickRef(e.clientX, e.clientY);
      select(ref);
    };
    let hoverRaf = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (e.buttons !== 0) return;
      cancelAnimationFrame(hoverRaf);
      const cx = e.clientX, cy = e.clientY;
      hoverRaf = requestAnimationFrame(() => {
        const ref = pickRef(cx, cy);
        setHoveredRef((prev) => (prev === ref ? prev : ref));
        renderer.domElement.style.cursor = ref ? 'pointer' : 'grab';
      });
    };
    const onPointerLeave = () => setHoveredRef(null);
    const onDblClick = () => moveCameraTo('iso', false);

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('dblclick', onDblClick);

    moveCameraTo(useStore.getState().realSide === 'bottom' ? 'bottom' : 'iso', true);

    let rafId = 0;
    const clock = new THREE.Clock();
    const tick = () => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, clock.getDelta());
      const anim = animTargetRef.current;
      if (anim) {
        anim.progress = Math.min(1, anim.progress + dt * 3.2);
        const k = 1 - Math.pow(1 - anim.progress, 3);
        camera.position.lerpVectors(anim.startPos, anim.pos, k);
        controls.target.lerpVectors(anim.startTarget, anim.target, k);
        if (anim.progress >= 1) animTargetRef.current = null;
      }
      controls.update();
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(hoverRaf);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('dblclick', onDblClick);
      bagRef.current?.dispose();
      texDisposeRef.current?.();
      envTex?.dispose();
      pmrem?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      controlsRef.current = null;
      boardGroupRef.current = null;
      partsGroupRef.current = null;
    };
  }, [moveCameraTo, select]);

  // 2. 다크/라이트 배경색 동기화
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.background = new THREE.Color(appearance === 'light' ? '#dfe3e8' : '#18191d');
  }, [appearance]);

  // 3. 앞면/뒷면 리본 버튼과 카메라 동기화
  const prevSideRef = useRef(realSide);
  useEffect(() => {
    if (prevSideRef.current !== realSide) {
      prevSideRef.current = realSide;
      moveCameraTo(realSide === 'bottom' ? 'bottom' : 'iso', false);
    }
  }, [realSide, moveCameraTo]);

  const selectPreset = useCallback((mode: CameraPreset) => {
    const nextSide = mode === 'bottom' ? 'bottom' : 'top';
    prevSideRef.current = nextSide;
    if (useStore.getState().realSide !== nextSide) setRealSide(nextSide);
    moveCameraTo(mode, false);
  }, [moveCameraTo, setRealSide]);

  // 4. 화면 맞춤 요청 (fitTick), 보드 크기 변경, 빈 보드에서 회로 로드 시 카메라 자동 프레임
  const prevFitRef = useRef(fitTick);
  const prevBoardKeyRef = useRef(`${project.board.width}x${project.board.height}`);
  const prevHadPartsRef = useRef(project.parts.length > 0);
  useEffect(() => {
    const bkey = `${project.board.width}x${project.board.height}`;
    const hasParts = project.parts.length > 0;
    const loadedFromEmpty = !prevHadPartsRef.current && hasParts;
    prevHadPartsRef.current = hasParts;
    if (prevFitRef.current !== fitTick || prevBoardKeyRef.current !== bkey || loadedFromEmpty) {
      prevFitRef.current = fitTick;
      prevBoardKeyRef.current = bkey;
      moveCameraTo(preset, false);
    }
  }, [fitTick, project.board.width, project.board.height, project.parts.length, preset, moveCameraTo]);

  // 4b. Locate 요청 시 선택 부품 위치로 3D 카메라 포커스 이동
  const locateReq = useStore((s) => s.locateReq);
  const lastLocateTick = useRef(0);
  useEffect(() => {
    if (!locateReq || locateReq.tick === lastLocateTick.current) return;
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    const part = project.parts.find((p) => p.ref === locateReq.ref);
    if (!cam || !ctrl || !part) return;
    lastLocateTick.current = locateReq.tick;
    const { width: bw, height: bh } = project.board;
    const target = new THREE.Vector3(part.x - bw / 2, PCB_THICKNESS / 2 + 1.5, part.y - bh / 2);
    const offset = cam.position.clone().sub(ctrl.target);
    const dist = Math.min(offset.length(), Math.max(36, baseDistRef.current * 0.7));
    offset.setLength(dist);
    animTargetRef.current = {
      startPos: cam.position.clone(),
      startTarget: ctrl.target.clone(),
      pos: target.clone().add(offset),
      target,
      progress: 0,
    };
  }, [locateReq, project.parts, project.board]);

  // 5. 보드·부품·배선·실크스크린 3D 지오메트리 재구축
  useEffect(() => {
    const boardGroup = boardGroupRef.current;
    const partsGroup = partsGroupRef.current;
    if (!boardGroup || !partsGroup) return;

    try {
      // 이전 리소스 정리
      bagRef.current?.dispose();
      texDisposeRef.current?.();
      for (let i = boardGroup.children.length - 1; i >= 0; i--) {
        const c = boardGroup.children[i];
        if (c !== partsGroup) boardGroup.remove(c);
      }
      partsGroup.clear();
      selMeshRef.current = null;

      const bag = new ResourceBag();
      bagRef.current = bag;
      const M = createSharedMaterials(bag);
      const { width: bw, height: bh } = project.board;
      const holes = mountingHoles(project);
      const theme = SOLDERMASK_THEMES[maskTheme];

      // FR-4 기판 본체 (M3 나사 구멍 실제 관통)
      const shape = createRoundedBoardShape(bw, bh, 1.0, holes);
      const coreGeo = bag.geo(new THREE.ExtrudeGeometry(shape, { depth: PCB_THICKNESS, bevelEnabled: false, curveSegments: 20 }));
      coreGeo.rotateX(Math.PI / 2);
      coreGeo.translate(0, PCB_THICKNESS / 2, 0);
      const edgeMat = bag.mat(new THREE.MeshStandardMaterial({ color: theme.edge, roughness: 0.72, metalness: 0.04 }));
      const capMat = bag.mat(new THREE.MeshStandardMaterial({ color: theme.mask, roughness: theme.roughness, metalness: 0.05 }));
      const coreMesh = new THREE.Mesh(coreGeo, [capMat, edgeMat]);
      coreMesh.castShadow = true;
      coreMesh.receiveShadow = true;
      boardGroup.add(coreMesh);

      // 고해상도 윗면/아랫면 텍스처(솔더마스크 + GND 채우기 + 배선 + 패드 + 실크스크린)
      const textures = buildBoardTextures(project, {
        theme: maskTheme,
        showTop: show.top,
        showBottom: show.bottom,
        showSilk: show.silk,
      });
      texDisposeRef.current = textures.dispose;

      const topPlaneGeo = bag.geo(new THREE.PlaneGeometry(bw, bh));
      topPlaneGeo.rotateX(-Math.PI / 2);
      const topMat = bag.mat(new THREE.MeshStandardMaterial({
        map: textures.topMap,
        bumpMap: textures.topBump,
        bumpScale: 0.06,
        roughness: theme.roughness,
        metalness: 0.08,
        transparent: true,
        alphaTest: 0.2,
      }));
      const topMesh = new THREE.Mesh(topPlaneGeo, topMat);
      topMesh.position.y = PCB_THICKNESS / 2 + 0.015;
      topMesh.receiveShadow = true;
      boardGroup.add(topMesh);

      const botPlaneGeo = bag.geo(new THREE.PlaneGeometry(bw, bh));
      botPlaneGeo.rotateX(Math.PI / 2);
      const botMat = bag.mat(new THREE.MeshStandardMaterial({
        map: textures.bottomMap,
        bumpMap: textures.bottomBump,
        bumpScale: 0.06,
        roughness: theme.roughness,
        metalness: 0.08,
        transparent: true,
        alphaTest: 0.2,
      }));
      const botMesh = new THREE.Mesh(botPlaneGeo, botMat);
      botMesh.position.y = -PCB_THICKNESS / 2 - 0.015;
      botMesh.receiveShadow = true;
      boardGroup.add(botMesh);

      // 각 부품 3D 모델 배치 (좌표계: x = part.x - bw/2, y = +PCB_THICKNESS/2, z = part.y - bh/2)
      for (const part of project.parts) {
        const model = buildPart3D(part, bag, M);
        model.position.set(part.x - bw / 2, PCB_THICKNESS / 2, part.y - bh / 2);
        model.rotation.y = (-part.rot * Math.PI) / 180;
        partsGroup.add(model);
      }

      // 미배선 래츠네스트 3D 곡선 표시 (연결선 레이어가 켜져 있을 때)
      if (show.ratsnest) {
        const routedNets = new Set(project.tracks.map((tr) => tr.net));
        const failed = new Set((lastRoute?.failed ?? []).map((f) => f.net));
        const ratMat = bag.mat(new THREE.LineBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.85 }));
        for (const net of project.nets) {
          if (routedNets.has(net.name) && !failed.has(net.name)) continue;
          for (const [a, b] of netConnections(project.parts, net)) {
            const ax = a.ax - bw / 2, az = a.ay - bh / 2;
            const bx = b.ax - bw / 2, bz = b.ay - bh / 2;
            const dist = Math.hypot(bx - ax, bz - az);
            const lift = Math.min(6, Math.max(1.2, dist * 0.14));
            const curve = new THREE.QuadraticBezierCurve3(
              new THREE.Vector3(ax, PCB_THICKNESS / 2 + 0.15, az),
              new THREE.Vector3((ax + bx) / 2, PCB_THICKNESS / 2 + lift, (az + bz) / 2),
              new THREE.Vector3(bx, PCB_THICKNESS / 2 + 0.15, bz),
            );
            const pts = curve.getPoints(16);
            const geo = bag.geo(new THREE.BufferGeometry().setFromPoints(pts));
            boardGroup.add(new THREE.Line(geo, ratMat));
          }
        }
      }

      // 선택 부품 하이라이트 사각형 (선택 변경 시에도 반응하도록 별도 업데이트)
      const selGeo = bag.geo(new THREE.BufferGeometry());
      const selMat = bag.mat(new THREE.LineBasicMaterial({ color: '#ff9e29' }));
      const selLoop = new THREE.LineLoop(selGeo, selMat);
      selLoop.visible = false;
      boardGroup.add(selLoop);
      selMeshRef.current = selLoop;
    } catch (err) {
      console.error('[ezBoard 3D] Scene build failed:', err);
      setWebglError(err instanceof Error ? err.message : String(err));
    }
  }, [project, maskTheme, show.top, show.bottom, show.silk, show.ratsnest, lastRoute]);

  // 6. 선택 부품 하이라이트 테두리 갱신
  useEffect(() => {
    const loop = selMeshRef.current;
    if (!loop) return;
    const part = selected ? project.parts.find((p) => p.ref === selected) : undefined;
    if (!part) {
      loop.visible = false;
      return;
    }
    const { width: bw, height: bh } = project.board;
    const b = partBox(part);
    const pad = 0.5;
    const y = PCB_THICKNESS / 2 + 0.12;
    const pts = [
      new THREE.Vector3(b.x1 - pad - bw / 2, y, b.y1 - pad - bh / 2),
      new THREE.Vector3(b.x2 + pad - bw / 2, y, b.y1 - pad - bh / 2),
      new THREE.Vector3(b.x2 + pad - bw / 2, y, b.y2 + pad - bh / 2),
      new THREE.Vector3(b.x1 - pad - bw / 2, y, b.y2 + pad - bh / 2),
    ];
    loop.geometry.setFromPoints(pts);
    loop.visible = true;
  }, [selected, project]);

  // 7. 키보드 단축키
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('.modal-bg')) return;
      const el = hostRef.current;
      if (!el || el.getBoundingClientRect().width < 10) return;
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        if (selected) { e.preventDefault(); duplicatePart(selected); }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') { select(null); return; }
      if (e.key === 'f' || e.key === 'F' || e.key === '0') { selectPreset('iso'); return; }
      if (e.key === '=' || e.key === '+') { zoomBy(0.82); return; }
      if (e.key === '-') { zoomBy(1.22); return; }
      if (!selected) return;
      if (e.key === 'r' || e.key === 'R') rotatePart(selected);
      if (e.key === 'Delete' || e.key === 'Backspace') deletePart(selected);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, rotatePart, duplicatePart, deletePart, select, selectPreset, zoomBy]);

  const selectedPart = useMemo(() => (selected ? project.parts.find((p) => p.ref === selected) : undefined), [selected, project.parts]);
  const hoveredPart = useMemo(() => (hoveredRef ? project.parts.find((p) => p.ref === hoveredRef) : undefined), [hoveredRef, project.parts]);
  const hoveredDef = hoveredPart ? getDef(hoveredPart.type) : undefined;

  if (webglError) {
    return (
      <div className="canvas-empty" style={{ pointerEvents: 'auto' }}>
        <div>{t('pcb3d.noWebgl')}</div>
        <div className="muted small">{webglError}</div>
      </div>
    );
  }

  return (
    <>
      <div ref={hostRef} className="pcb3d-host" aria-label={t('vp.pcbReal')} />

      {/* 우상단 3D 카메라 프리셋 + 솔더마스크 색상 선택 HUD */}
      <div className="pcb3d-hud" role="toolbar" aria-label="3D view controls">
        <div className="pcb3d-seg">
          <button type="button" className={`ghost small ${preset === 'iso' ? 'engaged' : ''}`} onClick={() => selectPreset('iso')} data-tip={t('pcb3d.isoTip')}>
            3D
          </button>
          <button type="button" className={`ghost small ${preset === 'top' ? 'engaged' : ''}`} onClick={() => selectPreset('top')} data-tip={t('pcb3d.topTip')}>
            {t('rb.flipFront')}
          </button>
          <button type="button" className={`ghost small ${preset === 'bottom' ? 'engaged' : ''}`} onClick={() => selectPreset('bottom')} data-tip={t('pcb3d.bottomTip')}>
            {t('rb.flipBack')}
          </button>
        </div>
        <span className="pcb3d-sep" />
        <div className="pcb3d-masks" role="group" aria-label={t('pcb3d.maskColor')}>
          {THEME_IDS.map((id) => (
            <button
              key={id}
              type="button"
              className={`mask-dot ${maskTheme === id ? 'active' : ''}`}
              style={{ background: SOLDERMASK_THEMES[id].swatch }}
              onClick={() => changeMaskTheme(id)}
              data-tip={t(`pcb3d.mask.${id}` as Parameters<typeof t>[0])}
              aria-label={t(`pcb3d.mask.${id}` as Parameters<typeof t>[0])}
              aria-pressed={maskTheme === id}
            />
          ))}
        </div>
      </div>

      {/* 부품 호버 정보 칩 */}
      {hoveredPart && (
        <div className="pcb3d-hover-pill">
          <b>{hoveredPart.ref}</b>
          <span>{hoveredDef ? partName(hoveredDef) : hoveredPart.type}</span>
          {hoveredPart.value && <em>{hoveredPart.value}</em>}
        </div>
      )}

      <CanvasHud
        zoomPct={zoomPct}
        onZoomIn={() => zoomBy(0.82)}
        onZoomOut={() => zoomBy(1.22)}
        onFit={() => moveCameraTo(preset, false)}
        selectedPart={selectedPart}
        onRotate={selectedPart ? () => rotatePart(selectedPart.ref) : undefined}
        onToggleLock={selectedPart ? () => toggleLockPart(selectedPart.ref) : undefined}
        onDuplicate={selectedPart ? () => duplicatePart(selectedPart.ref) : undefined}
        onDelete={selectedPart ? () => deletePart(selectedPart.ref) : undefined}
      />
    </>
  );
}
