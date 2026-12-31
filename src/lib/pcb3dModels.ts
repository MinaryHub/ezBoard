// 모든 라이브러리 부품의 프로시저럴 3D 모델 빌더 (Three.js, 단위 mm)
import * as THREE from 'three';
import type { Part } from '../types';
import { getDef, type Pad } from './library';
import { HOLE_D } from './features';
import { parseLedColor, resistorColorBands } from './pcb3dHelpers';
import { makeDhtGrilleTexture, makeLabelTexture, makeLdrTexture } from './pcb3dTextures';

export const PCB_THICKNESS = 1.6;

/** 둥근 모서리와 M3 고정 구멍을 포함한 PCB 외곽 2D 셰이프 */
export function createRoundedBoardShape(bw: number, bh: number, r: number, holes: [number, number][]): THREE.Shape {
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

/** 씬 리빌드 시 안전하게 해제할 리소스 수집기 */
export class ResourceBag {
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private texs: THREE.Texture[] = [];

  geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }
  mat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }
  tex<T extends THREE.Texture>(t: T): T {
    this.texs.push(t);
    return t;
  }
  dispose() {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const t of this.texs) t.dispose();
    this.geos = [];
    this.mats = [];
    this.texs = [];
  }
}

export interface SharedMaterials {
  metal: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  solder: THREE.MeshStandardMaterial;
  blackPlastic: THREE.MeshStandardMaterial;
  icBody: THREE.MeshStandardMaterial;
  darkGrey: THREE.MeshStandardMaterial;
  whitePlastic: THREE.MeshStandardMaterial;
  creamPlastic: THREE.MeshStandardMaterial;
  greenTerminal: THREE.MeshStandardMaterial;
  blueModule: THREE.MeshStandardMaterial;
  blueRelay: THREE.MeshStandardMaterial;
  bluePot: THREE.MeshStandardMaterial;
  greenPico: THREE.MeshStandardMaterial;
  ceramicOrange: THREE.MeshStandardMaterial;
  resistorTan: THREE.MeshStandardMaterial;
  capSleeve: THREE.MeshStandardMaterial;
  capStripe: THREE.MeshStandardMaterial;
  polyYellow: THREE.MeshStandardMaterial;
  glassOrange: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  ldrTex: THREE.Texture;
  dhtTex: THREE.Texture;
}

export function createSharedMaterials(bag: ResourceBag): SharedMaterials {
  const std = (color: string, roughness: number, metalness = 0) =>
    bag.mat(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  return {
    metal: std('#d8dde4', 0.24, 0.92),
    metalDark: std('#8d95a0', 0.36, 0.85),
    gold: std('#e3be58', 0.22, 0.92),
    solder: std('#cfd5de', 0.22, 0.94),
    blackPlastic: std('#202328', 0.56, 0.05),
    icBody: std('#181a1f', 0.62, 0.08),
    darkGrey: std('#363b42', 0.52, 0.1),
    whitePlastic: std('#eef1f4', 0.42, 0.02),
    creamPlastic: std('#ede8db', 0.48, 0.02),
    greenTerminal: std('#1e7a48', 0.42, 0.04),
    blueModule: std('#12498a', 0.36, 0.08),
    blueRelay: std('#1e88d6', 0.35, 0.04),
    bluePot: std('#1c6bc4', 0.4, 0.04),
    greenPico: std('#1c6d3e', 0.36, 0.08),
    ceramicOrange: std('#d6782a', 0.38, 0.04),
    resistorTan: std('#d8b683', 0.46, 0.04),
    capSleeve: std('#1a2b4c', 0.32, 0.15),
    capStripe: std('#cfd8e3', 0.4, 0.1),
    polyYellow: std('#e6b422', 0.38, 0.05),
    glassOrange: std('#d9571e', 0.2, 0.05),
    brass: std('#d4a73b', 0.28, 0.88),
    ldrTex: bag.tex(makeLdrTexture()),
    dhtTex: bag.tex(makeDhtGrilleTexture()),
  };
}

function addBox(
  parent: THREE.Object3D,
  bag: ResourceBag,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(bag.geo(new THREE.BoxGeometry(w, h, d)), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCyl(
  parent: THREE.Object3D,
  bag: ResourceBag,
  rt: number,
  rb: number,
  h: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  segs = 20,
): THREE.Mesh {
  const m = new THREE.Mesh(bag.geo(new THREE.CylinderGeometry(rt, rb, h, segs)), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** 스루홀 다리 (보드 위에서 패드 구멍까지 내려가는 금속 리드) */
function addVerticalLeads(parent: THREE.Object3D, bag: ResourceBag, pads: Pad[], height: number, mat: THREE.Material, radius = 0.28) {
  const geo = bag.geo(new THREE.CylinderGeometry(radius, radius, height, 10));
  for (const p of pads) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(p.x, height / 2, p.y);
    parent.add(m);
  }
}

/** 축방향 부품(저항/다이오드)의 양쪽 구부러진 리드 */
function addAxialLeads(parent: THREE.Object3D, bag: ResourceBag, halfPitch: number, bodyHalfLen: number, centerY: number, mat: THREE.Material, radius = 0.26) {
  const horizLen = Math.max(0.2, halfPitch - bodyHalfLen);
  const vGeo = bag.geo(new THREE.CylinderGeometry(radius, radius, centerY, 10));
  const hGeo = bag.geo(new THREE.CylinderGeometry(radius, radius, horizLen + radius, 10));
  const kneeGeo = bag.geo(new THREE.SphereGeometry(radius, 8, 8));
  for (const sign of [-1, 1]) {
    const vm = new THREE.Mesh(vGeo, mat);
    vm.position.set(sign * halfPitch, centerY / 2, 0);
    parent.add(vm);

    const hm = new THREE.Mesh(hGeo, mat);
    hm.rotation.z = Math.PI / 2;
    hm.position.set(sign * (bodyHalfLen + horizLen / 2), centerY, 0);
    parent.add(hm);

    const km = new THREE.Mesh(kneeGeo, mat);
    km.position.set(sign * halfPitch, centerY, 0);
    parent.add(km);
  }
}

function buildResistor(part: Part, g: THREE.Group, bag: ResourceBag, M: SharedMaterials) {
  const cy = 1.6;
  const bodyLen = 6.2;
  const rMid = 1.05;
  const rEnd = 1.24;

  // 저항 몸체 (가운데가 살짝 잘록한 클래식 1/4W 실루엣)
  const mid = addCyl(g, bag, rMid, rMid, bodyLen * 0.62, M.resistorTan, 0, cy, 0, 20);
  mid.rotation.z = Math.PI / 2;
  for (const sign of [-1, 1]) {
    const cap = new THREE.Mesh(bag.geo(new THREE.SphereGeometry(rEnd, 16, 12)), M.resistorTan);
    cap.scale.set(0.85, 1, 1);
    cap.position.set(sign * (bodyLen * 0.33), cy, 0);
    cap.castShadow = true;
    g.add(cap);
  }

  // 실제 저항값 파싱 기반 4색띠
  const bands = resistorColorBands(part.value);
  const bandXs = [-1.55, -0.55, 0.45, 1.55];
  bands.forEach((col, i) => {
    const bMat = bag.mat(new THREE.MeshStandardMaterial({ color: col, roughness: i === 3 ? 0.25 : 0.4, metalness: i === 3 ? 0.8 : 0.05 }));
    const r = i === 0 || i === 3 ? rMid + 0.06 : rMid + 0.045;
    const band = addCyl(g, bag, r, r, 0.46, bMat, bandXs[i], cy, 0, 20);
    band.rotation.z = Math.PI / 2;
  });

  addAxialLeads(g, bag, 5.08, bodyLen / 2, cy, M.metal);
}

function buildCeramicCap(g: THREE.Group, bag: ResourceBag, M: SharedMaterials) {
  const disc = new THREE.Mesh(bag.geo(new THREE.SphereGeometry(2.3, 20, 14)), M.ceramicOrange);
  disc.scale.set(1.0, 1.05, 0.48);
  disc.position.set(0, 3.3, 0);
  disc.castShadow = true;
  g.add(disc);

  // 다리 2개
  for (const sx of [-2.54, 2.54]) {
    addCyl(g, bag, 0.24, 0.24, 2.0, M.metal, sx, 1.0, 0, 10);
  }
}

function buildElectrolyticCap(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const r = 3.1;
  const h = 8.4;
  // 원통 몸체
  addCyl(g, bag, r, r, h - 0.5, M.capSleeve, 0, 0.5 + (h - 0.5) / 2, 0, 28);
  // 하단 고무 베이스
  addCyl(g, bag, r * 0.96, r * 0.96, 0.5, M.blackPlastic, 0, 0.25, 0, 24);
  // 상단 브러시드 알루미늄 뚜껑
  addCyl(g, bag, r * 0.88, r * 0.88, 0.14, M.metal, 0, h + 0.04, 0, 24);
  // 알루미늄 X-벤트 스코어 홈
  for (const ang of [Math.PI / 4, -Math.PI / 4]) {
    const score = addBox(g, bag, r * 1.35, 0.08, 0.16, M.metalDark, 0, h + 0.1, 0);
    score.rotation.y = ang;
  }
  // 캐소드(-) 쪽 흰색 극성 띠 (library.ts에서 '-' 핀은 +X)
  const stripeGeo = bag.geo(new THREE.CylinderGeometry(r + 0.04, r + 0.04, h - 1.2, 12, 1, true, Math.PI * 0.35, Math.PI * 0.3));
  const stripe = new THREE.Mesh(stripeGeo, M.capStripe);
  stripe.position.set(0, 0.5 + (h - 0.5) / 2, 0);
  g.add(stripe);

  addVerticalLeads(g, bag, pads, 0.6, M.metal, 0.26);
}

function buildLed(part: Part, g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[], isRgb = false) {
  const color = isRgb ? { body: '#e8eef5', emissive: '#94a3b8' } : parseLedColor(part.value);
  const lensMat = bag.mat(new THREE.MeshPhysicalMaterial({
    color: color.body,
    emissive: color.emissive,
    emissiveIntensity: isRgb ? 0.22 : 0.34,
    roughness: isRgb ? 0.24 : 0.14,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: isRgb ? 0.82 : 0.86,
  }));
  const baseY = 1.6;
  const r = 2.5;
  const cylH = 4.6;

  // 하단 테두리 플랜지 (캐소드 K=-X 쪽에 평면 컷 표시)
  addCyl(g, bag, r + 0.36, r + 0.36, 0.9, lensMat, 0, baseY + 0.45, 0, 24);
  // 본체 원통 + 돔
  addCyl(g, bag, r, r, cylH, lensMat, 0, baseY + 0.9 + cylH / 2, 0, 24);
  const dome = new THREE.Mesh(bag.geo(new THREE.SphereGeometry(r, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2)), lensMat);
  dome.position.set(0, baseY + 0.9 + cylH, 0);
  dome.castShadow = true;
  g.add(dome);

  // 내부 리드프레임(반사컵)
  addBox(g, bag, 1.3, 1.8, 0.4, M.metal, -0.5, baseY + 2.8, 0);
  addBox(g, bag, 0.45, 1.6, 0.35, M.metal, 0.65, baseY + 2.6, 0);

  // 캐소드 평면 강조 마커 (-X)
  if (!isRgb) {
    addBox(g, bag, 0.2, 0.95, 2.2, M.blackPlastic, -(r + 0.32), baseY + 0.45, 0);
  }
  addVerticalLeads(g, bag, pads, baseY + 0.4, M.metal, 0.24);
}

function buildDiode(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, isZener: boolean) {
  const cy = 1.45;
  const bodyLen = 5.2;
  const r = isZener ? 0.95 : 1.3;
  const bodyMat = isZener ? M.glassOrange : M.icBody;
  const bandMat = isZener ? M.icBody : M.metal;

  const cyl = addCyl(g, bag, r, r, bodyLen, bodyMat, 0, cy, 0, 20);
  cyl.rotation.z = Math.PI / 2;
  // 캐소드(K, -X) 쪽 극성 띠
  const band = addCyl(g, bag, r + 0.05, r + 0.05, 0.95, bandMat, -bodyLen / 2 + 1.0, cy, 0, 20);
  band.rotation.z = Math.PI / 2;

  addAxialLeads(g, bag, 5.08, bodyLen / 2, cy, M.metal, 0.28);
}

function buildTo92(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const baseY = 2.0;
  const h = 4.6;
  const r = 2.35;
  // D-형 단면 돌출 (평면이 +Z 방향, library.ts silk: line(-2.4, 1.6, 2.4, 1.6))
  const shape = new THREE.Shape();
  const flatZ = 1.35;
  const a0 = Math.asin(flatZ / r);
  // Shape의 y축이 3D -z에 매핑되도록 작성
  shape.absarc(0, 0, r, -a0, Math.PI + a0, false);
  shape.closePath();
  const extrude = bag.geo(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.12, bevelSegments: 2 }));
  extrude.rotateX(-Math.PI / 2);
  const body = new THREE.Mesh(extrude, M.icBody);
  body.position.set(0, baseY, 0);
  body.castShadow = true;
  g.add(body);

  addVerticalLeads(g, bag, pads, baseY + 0.2, M.metal, 0.23);
}

function buildTo220(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const baseY = 3.2;
  const bodyW = 10.0;
  const bodyH = 9.0;
  const bodyD = 4.4;

  // 검은 몰드 몸체
  addBox(g, bag, bodyW, bodyH, bodyD, M.icBody, 0, baseY + bodyH / 2, 0.35);

  // 뒤쪽(-Z) 방열판 금속 탭 + 원형 마운팅 구멍
  const tabShape = new THREE.Shape();
  tabShape.moveTo(-bodyW / 2, 0);
  tabShape.lineTo(bodyW / 2, 0);
  tabShape.lineTo(bodyW / 2, 6.2);
  tabShape.lineTo(-bodyW / 2, 6.2);
  tabShape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 3.2, 1.8, 0, Math.PI * 2, true);
  tabShape.holes.push(hole);
  const tabGeo = bag.geo(new THREE.ExtrudeGeometry(tabShape, { depth: 1.25, bevelEnabled: false }));
  const tab = new THREE.Mesh(tabGeo, M.metal);
  tab.position.set(0, baseY + bodyH - 0.1, -bodyD / 2 + 0.35);
  tab.castShadow = true;
  g.add(tab);
  // 방열판 뒤쪽 연장판
  addBox(g, bag, bodyW, bodyH, 1.25, M.metal, 0, baseY + bodyH / 2, -bodyD / 2 + 0.95);

  // 금속 리드 3개
  for (const p of pads) {
    addBox(g, bag, 0.72, baseY + 0.4, 0.42, M.metal, p.x, (baseY + 0.4) / 2, p.y);
  }
}

function buildDipIc(part: Part, g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const half = pads.length / 2;
  const bw = half * 2.54 + 0.3;
  const bd = 6.35;
  const bh = 3.3;
  const lift = 0.8;

  // 상단 레이저 각인 텍스처
  const topTex = bag.tex(makeLabelTexture([part.value || part.type.toUpperCase(), part.ref], {
    bg: '#181a1f',
    fg: '#c2c8d0',
    width: 256,
    height: 128,
    fontSize: 34,
    subFontSize: 22,
  }));
  const topMat = bag.mat(new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.58, metalness: 0.08 }));
  const mats = [M.icBody, M.icBody, topMat, M.icBody, M.icBody, M.icBody];
  const body = new THREE.Mesh(bag.geo(new THREE.BoxGeometry(bw, bh, bd)), mats);
  body.position.set(0, lift + bh / 2, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // 1번 핀 노치 (-X 끝) + 1번 핀 도트 (-X, +Z)
  addCyl(g, bag, 0.85, 0.85, 0.14, M.darkGrey, -bw / 2 + 0.4, lift + bh + 0.03, 0, 16);
  addCyl(g, bag, 0.42, 0.42, 0.08, M.darkGrey, -bw / 2 + 1.3, lift + bh + 0.04, bd / 2 - 1.0, 12);

  // 각 패드로 내려가는 금속 DIP 다리
  for (const p of pads) {
    const sideSign = p.y >= 0 ? 1 : -1;
    // 어깨(몸체에서 바깥으로)
    addBox(g, bag, 0.95, 0.32, Math.abs(p.y) - bd / 2 + 0.35, M.metal, p.x, lift + bh * 0.46, sideSign * (bd / 2 + (Math.abs(p.y) - bd / 2) / 2));
    // 수직 다리
    addBox(g, bag, 0.55, lift + bh * 0.5, 0.28, M.metal, p.x, (lift + bh * 0.5) / 2, p.y);
  }
}

function buildTerminalBlock(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const n = pads.length;
  const bw = n * 5.08;
  const bh = 10.0;
  const bd = 7.6;

  addBox(g, bag, bw, bh, bd, M.greenTerminal, 0, bh / 2, 0);
  // 상단 각진 경사 느낌 립
  addBox(g, bag, bw, 1.4, bd * 0.55, M.greenTerminal, 0, bh + 0.3, -bd * 0.18);

  for (const p of pads) {
    // 상단 나사 홈 + 십자/일자 금속 나사 머리
    addCyl(g, bag, 1.75, 1.75, 0.4, M.darkGrey, p.x, bh - 0.1, 0, 18);
    addCyl(g, bag, 1.45, 1.45, 0.5, M.metal, p.x, bh + 0.05, 0, 18);
    addBox(g, bag, 2.2, 0.15, 0.38, M.metalDark, p.x, bh + 0.32, 0);
    // 앞면 전선 삽입구
    addBox(g, bag, 3.0, 3.6, 1.2, M.blackPlastic, p.x, 3.2, bd / 2 - 0.45);
    // 하단 리드
    addCyl(g, bag, 0.45, 0.45, 0.4, M.metal, p.x, 0.2, p.y, 10);
  }
}

function buildPinHeader(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[], female = false) {
  if (female) {
    const xs = pads.map((p) => p.x);
    const zs = pads.map((p) => p.y);
    const bw = Math.max(2.54, Math.max(...xs) - Math.min(...xs) + 2.54);
    const bd = Math.max(2.54, Math.max(...zs) - Math.min(...zs) + 2.54);
    const h = 8.4;
    addBox(g, bag, bw, h, bd, M.blackPlastic, 0, h / 2, 0);
    for (const p of pads) {
      addBox(g, bag, 1.05, 0.2, 1.05, M.gold, p.x, h + 0.02, p.y);
      addBox(g, bag, 0.6, 0.24, 0.6, M.icBody, p.x, h + 0.04, p.y);
    }
    return;
  }
  const baseH = 2.54;
  const pinH = 8.8;
  const blockGeo = bag.geo(new THREE.BoxGeometry(2.44, baseH, 2.44));
  const pinGeo = bag.geo(new THREE.BoxGeometry(0.64, pinH, 0.64));
  for (const p of pads) {
    const b = new THREE.Mesh(blockGeo, M.blackPlastic);
    b.position.set(p.x, baseH / 2, p.y);
    b.castShadow = true;
    g.add(b);
    const pin = new THREE.Mesh(pinGeo, M.gold);
    pin.position.set(p.x, pinH / 2, p.y);
    pin.castShadow = true;
    g.add(pin);
  }
}

function buildJstXh(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const n = pads.length;
  const bw = n * 2.5 + 2.4;
  const bd = 5.75;
  const bh = 7.0;
  const wall = 0.85;

  // 바닥판 + 3면 벽 + 노치 있는 앞벽(-Z)
  addBox(g, bag, bw, 1.6, bd, M.creamPlastic, 0, 0.8, 0);
  addBox(g, bag, wall, bh, bd, M.creamPlastic, -bw / 2 + wall / 2, bh / 2, 0);
  addBox(g, bag, wall, bh, bd, M.creamPlastic, bw / 2 - wall / 2, bh / 2, 0);
  addBox(g, bag, bw, bh, wall, M.creamPlastic, 0, bh / 2, bd / 2 - wall / 2);
  // 극성 노치(-Z 쪽 가운데 비움)
  const segW = bw * 0.28;
  addBox(g, bag, segW, bh, wall, M.creamPlastic, -bw / 2 + segW / 2, bh / 2, -bd / 2 + wall / 2);
  addBox(g, bag, segW, bh, wall, M.creamPlastic, bw / 2 - segW / 2, bh / 2, -bd / 2 + wall / 2);
  addBox(g, bag, bw, 2.2, wall, M.creamPlastic, 0, 1.1, -bd / 2 + wall / 2);

  // 내부 은색 핀
  for (const p of pads) {
    addBox(g, bag, 0.64, 5.4, 0.64, M.metal, p.x, 3.0, p.y);
  }
}

function buildTactileButton(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  // 검은 하우징
  addBox(g, bag, 6.0, 2.8, 6.0, M.blackPlastic, 0, 1.4, 0);
  // 은색 금속 상판
  addBox(g, bag, 5.8, 0.45, 5.8, M.metal, 0, 3.0, 0);
  // 네 귀퉁이 리벳
  for (const sx of [-2.2, 2.2]) {
    for (const sz of [-2.2, 2.2]) {
      addCyl(g, bag, 0.42, 0.42, 0.25, M.blackPlastic, sx, 3.25, sz, 10);
    }
  }
  // 가운데 원형 푸시 버튼 플런저
  addCyl(g, bag, 1.7, 1.75, 1.9, M.blackPlastic, 0, 3.9, 0, 20);

  // 4개 구부러진 금속 다리
  for (const p of pads) {
    addBox(g, bag, 0.65, 1.8, 0.38, M.metal, p.x, 0.9, p.y);
  }
}

function buildSlideSwitch(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addBox(g, bag, 8.6, 3.4, 3.6, M.metal, 0, 1.9, 0);
  addBox(g, bag, 8.4, 0.6, 3.4, M.blackPlastic, 0, 0.3, 0);
  // 슬라이드 노브
  addBox(g, bag, 2.0, 2.4, 1.8, M.blackPlastic, -1.2, 4.7, 0);
  addVerticalLeads(g, bag, pads, 0.5, M.metal, 0.25);
}

function buildPotentiometer(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  // 파란 트리머/가변저항 몸체 (library.ts silk: rect(0, -1, 9.6, 6.4))
  addBox(g, bag, 9.5, 5.2, 6.4, M.bluePot, 0, 2.6, -1.0);
  // 상단 회전 다이얼 + 십자 슬롯
  addCyl(g, bag, 2.6, 2.6, 1.6, M.whitePlastic, 0, 5.8, -1.0, 24);
  addBox(g, bag, 3.6, 0.25, 0.7, M.darkGrey, 0, 6.62, -1.0);
  addBox(g, bag, 0.7, 0.25, 3.6, M.darkGrey, 0, 6.62, -1.0);
  addVerticalLeads(g, bag, pads, 0.8, M.metal, 0.3);
}

function buildLdr(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const lift = 3.2;
  const r = 2.5;
  const topMat = bag.mat(new THREE.MeshStandardMaterial({ map: M.ldrTex, roughness: 0.32, metalness: 0.05 }));
  const cyl = new THREE.Mesh(bag.geo(new THREE.CylinderGeometry(r, r, 1.9, 24)), [M.creamPlastic, topMat, M.creamPlastic]);
  cyl.position.set(0, lift + 0.95, 0);
  cyl.castShadow = true;
  g.add(cyl);
  addVerticalLeads(g, bag, pads, lift + 0.2, M.metal, 0.22);
}

function buildBuzzer(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const r = 6.0;
  const h = 9.0;
  addCyl(g, bag, r, r, h, M.icBody, 0, h / 2, 0, 32);
  // 상단 소리 배출구
  addCyl(g, bag, 1.5, 1.5, 0.2, M.darkGrey, 0, h + 0.02, 0, 20);
  addCyl(g, bag, 1.1, 1.1, 0.26, M.blackPlastic, 0, h + 0.03, 0, 18);
  // '+' 극성 표시 (-X 쪽)
  addBox(g, bag, 1.6, 0.08, 0.35, M.whitePlastic, -3.4, h + 0.05, 0);
  addBox(g, bag, 0.35, 0.08, 1.6, M.whitePlastic, -3.4, h + 0.05, 0);
  addVerticalLeads(g, bag, pads, 0.5, M.metal, 0.3);
}

function buildCrystal(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  // HC-49 스타디움(타원 사각) 은색 금속 캔
  const baseH = 0.55;
  const canH = 3.6;
  const r = 2.15;
  const span = 6.4;
  const makeStadium = (rad: number, sp: number, h: number) => {
    const sh = new THREE.Shape();
    sh.absarc(-sp / 2, 0, rad, Math.PI / 2, (3 * Math.PI) / 2, false);
    sh.absarc(sp / 2, 0, rad, -Math.PI / 2, Math.PI / 2, false);
    sh.closePath();
    const geo = bag.geo(new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 }));
    geo.rotateX(-Math.PI / 2);
    return geo;
  };
  const base = new THREE.Mesh(makeStadium(r + 0.2, span, baseH), M.metalDark);
  base.position.set(0, 0.1, 0);
  g.add(base);
  const can = new THREE.Mesh(makeStadium(r - 0.15, span - 0.3, canH), M.metal);
  can.position.set(0, baseH + 0.1, 0);
  can.castShadow = true;
  g.add(can);
  addVerticalLeads(g, bag, pads, 0.4, M.metal, 0.22);
}

function buildDht22(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const lift = 3.2;
  const bw = 15.1;
  const bh = 18.0;
  const bd = 7.7;
  const frontMat = bag.mat(new THREE.MeshStandardMaterial({ map: M.dhtTex, roughness: 0.42, metalness: 0.02 }));
  const mats = [M.whitePlastic, M.whitePlastic, M.whitePlastic, M.whitePlastic, frontMat, M.whitePlastic];
  const body = new THREE.Mesh(bag.geo(new THREE.BoxGeometry(bw, bh, bd)), mats);
  body.position.set(0, lift + bh / 2, 0);
  body.castShadow = true;
  g.add(body);
  // 상단 마운팅 탭
  addBox(g, bag, 7.0, 3.0, 2.2, M.whitePlastic, 0, lift + bh + 1.4, -bd / 2 + 1.1);
  addVerticalLeads(g, bag, pads, lift + 0.3, M.metal, 0.28);
}

function buildDcJack(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const bw = 9.0;
  const bh = 11.0;
  const bd = 14.2;
  addBox(g, bag, bw, bh, bd, M.blackPlastic, 0, bh / 2, 0);
  // 앞면(+Z) 원형 배럴 소켓 개구부 + 중앙 금속 핀
  const collar = addCyl(g, bag, 3.4, 3.4, 0.7, M.darkGrey, 0, 6.2, bd / 2 + 0.2, 24);
  collar.rotation.x = Math.PI / 2;
  const bore = addCyl(g, bag, 2.75, 2.75, 0.78, M.icBody, 0, 6.2, bd / 2 + 0.24, 24);
  bore.rotation.x = Math.PI / 2;
  const pin = addCyl(g, bag, 1.0, 1.0, 1.4, M.metal, 0, 6.2, bd / 2 - 0.1, 16);
  pin.rotation.x = Math.PI / 2;
  addVerticalLeads(g, bag, pads, 0.5, M.metal, 0.4);
}

function buildPolyfuse(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const pill = new THREE.Mesh(bag.geo(new THREE.SphereGeometry(3.2, 20, 14)), M.polyYellow);
  pill.scale.set(1.0, 1.15, 0.36);
  pill.position.set(0, 4.6, 0);
  pill.castShadow = true;
  g.add(pill);
  addVerticalLeads(g, bag, pads, 2.4, M.metal, 0.26);
}

function buildRelay5v(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const bw = 19.0;
  const bh = 15.5;
  const bd = 15.5;
  const topTex = bag.tex(makeLabelTexture(['SRD-05VDC-SL-C', '10A 250VAC · 5V'], {
    bg: '#1e88d6',
    fg: '#ffffff',
    width: 256,
    height: 192,
    fontSize: 24,
    subFontSize: 18,
    border: '#a5dcff',
  }));
  const topMat = bag.mat(new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.34, metalness: 0.04 }));
  const mats = [M.blueRelay, M.blueRelay, topMat, M.blueRelay, M.blueRelay, M.blueRelay];
  const body = new THREE.Mesh(bag.geo(new THREE.BoxGeometry(bw, bh, bd)), mats);
  body.position.set(0, bh / 2 + 0.3, 0);
  body.castShadow = true;
  g.add(body);
  addVerticalLeads(g, bag, pads, 0.5, M.metal, 0.35);
}

function buildBuckModule(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const lift = 3.2;
  const bw = 38.0;
  const bd = 19.0;
  const pcbH = 1.6;

  // 4개 모서리 스탠드오프 핀
  addVerticalLeads(g, bag, pads, lift + 0.4, M.gold, 0.5);
  // 파란 모듈 PCB
  addBox(g, bag, bw, pcbH, bd, M.blueModule, 0, lift + pcbH / 2, 0);
  const topY = lift + pcbH;
  // 대형 차폐 인덕터
  addBox(g, bag, 10.5, 4.8, 10.5, M.icBody, 6.0, topY + 2.4, -1.0);
  // 전해 커패시터 2개
  addCyl(g, bag, 3.6, 3.6, 6.2, M.metal, -10.5, topY + 3.1, -3.5, 22);
  addCyl(g, bag, 3.6, 3.6, 6.2, M.metal, -10.5, topY + 3.1, 4.2, 22);
  // 파란 멀티턴 가변저항 + 황동 조절 나사
  addBox(g, bag, 9.4, 8.6, 4.6, M.bluePot, 4.0, topY + 4.3, 6.0);
  addCyl(g, bag, 1.0, 1.0, 0.8, M.brass, 7.6, topY + 8.9, 6.0, 14);
  // LM2596 IC
  addBox(g, bag, 8.2, 3.4, 6.8, M.icBody, -2.5, topY + 1.7, -3.0);
}

function buildArduinoNano(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const lift = 5.2;
  const bw = 18.0;
  const bd = 43.2;
  const pcbH = 1.6;

  // 핀 헤더 소켓/다리 (메인 보드 ↔ 나노 모듈)
  for (const p of pads) {
    addBox(g, bag, 2.2, 2.4, 2.2, M.blackPlastic, p.x, 1.2, p.y);
    addBox(g, bag, 0.62, lift + pcbH + 0.6, 0.62, M.gold, p.x, (lift + pcbH + 0.6) / 2, p.y);
  }
  // 파란 아두이노 나노 PCB
  addBox(g, bag, bw, pcbH, bd, M.blueModule, 0, lift + pcbH / 2, 0);
  const topY = lift + pcbH;
  // 하단(+Z, VIN/D1 쪽) Mini/USB-C 포트
  addBox(g, bag, 7.8, 3.8, 9.0, M.metal, 0, topY + 1.9, bd / 2 - 3.2);
  addBox(g, bag, 6.4, 2.4, 0.6, M.icBody, 0, topY + 1.9, bd / 2 + 1.25);
  // 중앙 45도 회전 ATmega328P TQFP 칩
  const mcu = addBox(g, bag, 6.8, 1.1, 6.8, M.icBody, 0, topY + 0.55, -2.0);
  mcu.rotation.y = Math.PI / 4;
  // 리셋 버튼
  addBox(g, bag, 4.0, 1.3, 3.2, M.metal, 0, topY + 0.65, 7.2);
  addCyl(g, bag, 0.9, 0.9, 0.7, M.whitePlastic, 0, topY + 1.5, 7.2, 14);
  // 상단(-Z, D13/D12 쪽) ICSP 2x3 핀 헤더
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      addBox(g, bag, 0.6, 5.2, 0.6, M.gold, (c - 1) * 2.54, topY + 2.6, -bd / 2 + 3.6 - r * 2.54);
    }
  }
  // 상태 LED 4개
  const ledColors = ['#22c55e', '#ef4444', '#f59e0b', '#3b82f6'];
  ledColors.forEach((col, i) => {
    const lm = bag.mat(new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.5, roughness: 0.25 }));
    addBox(g, bag, 1.4, 0.6, 0.9, lm, -3.6 + i * 2.4, topY + 0.3, 11.5);
  });
}

function buildEsp32Devkit(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const lift = 5.4;
  const bw = 28.0;
  const bd = 51.4;
  const pcbH = 1.6;

  for (const p of pads) {
    addBox(g, bag, 2.2, 2.4, 2.2, M.blackPlastic, p.x, 1.2, p.y);
    addBox(g, bag, 0.62, lift + pcbH + 0.6, 0.62, M.gold, p.x, (lift + pcbH + 0.6) / 2, p.y);
  }
  // 검은 ESP32 DevKit PCB
  addBox(g, bag, bw, pcbH, bd, M.icBody, 0, lift + pcbH / 2, 0);
  const topY = lift + pcbH;

  // ESP-WROOM-32 모듈 기판 + 은색 RF 실드 캔 (-Z 상단 안테나 아래)
  addBox(g, bag, 18.0, 0.9, 25.5, M.blackPlastic, 0, topY + 0.45, -12.6);
  const shieldTex = bag.tex(makeLabelTexture(['ESP-WROOM-32', 'Wi-Fi · BLE'], {
    bg: '#cfd5de',
    fg: '#334155',
    width: 256,
    height: 256,
    fontSize: 24,
    subFontSize: 18,
  }));
  const shieldTop = bag.mat(new THREE.MeshStandardMaterial({ map: shieldTex, roughness: 0.26, metalness: 0.85 }));
  const shield = new THREE.Mesh(bag.geo(new THREE.BoxGeometry(16.0, 2.8, 17.5)), [M.metal, M.metal, shieldTop, M.metal, M.metal, M.metal]);
  shield.position.set(0, topY + 0.9 + 1.4, -8.5);
  shield.castShadow = true;
  g.add(shield);

  // 상단(-Z) PCB 트레이스 안테나 금색 패턴
  for (let i = 0; i < 4; i++) {
    addBox(g, bag, 1.0, 0.12, 5.2, M.gold, -5.5 + i * 3.6, topY + 0.96, -21.8);
  }
  addBox(g, bag, 12.2, 0.12, 0.9, M.gold, 0, topY + 0.96, -24.0);

  // 하단(+Z) Micro-USB 포트 + EN/BOOT 버튼 + CP2102 칩
  addBox(g, bag, 7.6, 2.9, 5.6, M.metal, 0, topY + 1.45, bd / 2 - 2.2);
  addBox(g, bag, 5.0, 1.0, 5.0, M.icBody, 0, topY + 0.5, 14.5);
  for (const sx of [-7.2, 7.2]) {
    addBox(g, bag, 3.2, 1.2, 4.2, M.metal, sx, topY + 0.6, bd / 2 - 5.8);
    addCyl(g, bag, 0.8, 0.8, 0.6, M.blackPlastic, sx, topY + 1.4, bd / 2 - 5.8, 12);
  }
}

function buildPico(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const lift = 5.0;
  const bw = 21.0;
  const bd = 51.0;
  const pcbH = 1.6;

  for (const p of pads) {
    addBox(g, bag, 2.2, 2.4, 2.2, M.blackPlastic, p.x, 1.2, p.y);
    addBox(g, bag, 0.62, lift + pcbH + 0.6, 0.62, M.gold, p.x, (lift + pcbH + 0.6) / 2, p.y);
  }
  // 초록 피코 PCB
  addBox(g, bag, bw, pcbH, bd, M.greenPico, 0, lift + pcbH / 2, 0);
  const topY = lift + pcbH;
  // 상단(-Z) Micro-USB 포트
  addBox(g, bag, 7.6, 2.8, 5.6, M.metal, 0, topY + 1.4, -bd / 2 + 2.4);
  // 흰색 BOOTSEL 버튼
  addBox(g, bag, 4.0, 1.3, 4.0, M.metal, -3.2, topY + 0.65, -13.5);
  addBox(g, bag, 2.6, 1.0, 2.6, M.whitePlastic, -3.2, topY + 1.4, -13.5);
  // 중앙 RP2040 칩
  const rp = addBox(g, bag, 7.0, 1.0, 7.0, M.icBody, 0, topY + 0.5, 1.0);
  rp.rotation.y = Math.PI / 4;
  // 전원 LED
  const ledMat = bag.mat(new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 0.6 }));
  addBox(g, bag, 1.5, 0.5, 0.9, ledMat, 4.5, topY + 0.25, -16.5);
}

function buildInductor(g: THREE.Group, bag: ResourceBag, M: SharedMaterials) {
  const y = 2.1;
  const bodyMat = bag.mat(new THREE.MeshStandardMaterial({ color: '#2b7a5a', roughness: 0.42, metalness: 0.06 }));
  const cyl = addCyl(g, bag, 1.45, 1.45, 6.4, bodyMat, 0, y, 0, 20);
  cyl.rotation.z = Math.PI / 2;
  for (const sx of [-2.4, 2.4]) {
    const cap = addCyl(g, bag, 1.65, 1.65, 1.1, bodyMat, sx, y, 0, 20);
    cap.rotation.z = Math.PI / 2;
  }
  const lead = addCyl(g, bag, 0.34, 0.34, 10.16, M.metal, 0, y, 0, 10);
  lead.rotation.z = Math.PI / 2;
  for (const sx of [-5.08, 5.08]) addCyl(g, bag, 0.34, 0.34, y + 1.8, M.metal, sx, (y - 1.8) / 2, 0, 10);
}

function buildBridgeRect(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.2, M.metal, 0.42);
  addCyl(g, bag, 4.1, 4.1, 5.2, M.icBody, 0, 1.2 + 2.6, 0, 24);
  const topTex = bag.tex(makeLabelTexture(['W04G', '+  ~  -'], { bg: '#202228', fg: '#d4d8e0', fontSize: 32, subFontSize: 22 }));
  const topMat = bag.mat(new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.45 }));
  addCyl(g, bag, 3.6, 3.6, 0.12, topMat, 0, 6.45, 0, 20);
}

function buildCoinBattery(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.2, M.metal, 0.55);
  // 검은 홀더 베이스
  addCyl(g, bag, 10.8, 10.8, 4.2, M.blackPlastic, 0, 2.1, 0, 32);
  // 은색 CR2032 동전 배터리
  const cellTex = bag.tex(makeLabelTexture(['CR2032', '3V +'], { bg: '#d8dee6', fg: '#334155', fontSize: 36, subFontSize: 28 }));
  const cellTop = bag.mat(new THREE.MeshStandardMaterial({ map: cellTex, roughness: 0.22, metalness: 0.85 }));
  const cell = new THREE.Mesh(bag.geo(new THREE.CylinderGeometry(9.8, 9.8, 3.0, 32)), [M.metal, cellTop, M.metal]);
  cell.position.set(0, 3.1, 0);
  cell.castShadow = true;
  g.add(cell);
  // 금속 클립
  addBox(g, bag, 18.0, 0.5, 4.2, M.metal, -1.5, 4.85, 0);
}

function buildTp4056(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const lift = 2.6;
  addVerticalLeads(g, bag, pads, lift + 0.4, M.gold, 0.45);
  addBox(g, bag, 26.0, 1.6, 17.0, M.blueModule, 0, lift + 0.8, 0);
  const topY = lift + 1.6;
  // USB-C 포트 (-X)
  addBox(g, bag, 7.2, 3.2, 8.8, M.metal, -9.8, topY + 1.6, 0);
  // TP4056 + 보호 IC
  addBox(g, bag, 5.2, 1.6, 4.0, M.icBody, 1.2, topY + 0.8, -1.5);
  addBox(g, bag, 3.2, 1.2, 2.8, M.icBody, 6.2, topY + 0.6, 2.5);
  // 충전/완료 상태 LED (빨강/파랑)
  const rLed = bag.mat(new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.5 }));
  const bLed = bag.mat(new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#3b82f6', emissiveIntensity: 0.5 }));
  addBox(g, bag, 1.6, 0.6, 0.9, rLed, -4.5, topY + 0.3, -4.8);
  addBox(g, bag, 1.6, 0.6, 0.9, bLed, -4.5, topY + 0.3, 4.8);
}

function buildBoostModule(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const lift = 2.8;
  addVerticalLeads(g, bag, pads, lift + 0.4, M.gold, 0.48);
  addBox(g, bag, 31.0, 1.6, 16.0, M.blueModule, 0, lift + 0.8, 0);
  const topY = lift + 1.6;
  addBox(g, bag, 7.8, 4.0, 7.8, M.icBody, -5.0, topY + 2.0, -1.2);
  addBox(g, bag, 9.2, 8.2, 4.4, M.bluePot, 4.8, topY + 4.1, 3.6);
  addCyl(g, bag, 0.9, 0.9, 0.8, M.brass, 8.2, topY + 8.5, 3.6, 12);
  addBox(g, bag, 4.5, 2.2, 2.8, M.icBody, 4.5, topY + 1.1, -3.5);
}

function buildD1Mini(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const lift = 5.0;
  for (const p of pads) {
    addBox(g, bag, 2.2, 2.4, 2.2, M.blackPlastic, p.x, 1.2, p.y);
    addBox(g, bag, 0.62, lift + 2.2, 0.62, M.gold, p.x, (lift + 2.2) / 2, p.y);
  }
  addBox(g, bag, 25.4, 1.6, 34.0, M.blueModule, 0, lift + 0.8, 0);
  const topY = lift + 1.6;
  const shieldTex = bag.tex(makeLabelTexture(['ESP-12F', 'D1 Mini'], { bg: '#cfd5de', fg: '#334155', fontSize: 26, subFontSize: 18 }));
  const shieldTop = bag.mat(new THREE.MeshStandardMaterial({ map: shieldTex, roughness: 0.25, metalness: 0.85 }));
  const shield = new THREE.Mesh(bag.geo(new THREE.BoxGeometry(15.0, 2.6, 16.0)), [M.metal, M.metal, shieldTop, M.metal, M.metal, M.metal]);
  shield.position.set(0, topY + 1.3, -2.5);
  shield.castShadow = true;
  g.add(shield);
  // 상단 안테나 트레이스
  for (let i = 0; i < 3; i++) addBox(g, bag, 0.9, 0.12, 4.2, M.gold, -4.0 + i * 4.0, topY + 0.08, -13.2);
  // 하단 USB 포트
  addBox(g, bag, 7.6, 2.8, 5.6, M.metal, 0, topY + 1.4, 14.5);
}

function buildXiao(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  const lift = 4.2;
  for (const p of pads) {
    addBox(g, bag, 2.0, 2.0, 2.0, M.blackPlastic, p.x, 1.0, p.y);
    addBox(g, bag, 0.58, lift + 2.0, 0.58, M.gold, p.x, (lift + 2.0) / 2, p.y);
  }
  addBox(g, bag, 17.8, 1.4, 20.8, M.icBody, 0, lift + 0.7, 0);
  const topY = lift + 1.4;
  // USB-C 포트 (-Z)
  addBox(g, bag, 8.8, 3.1, 6.8, M.metal, 0, topY + 1.55, -7.2);
  // 실버 RF 쉴드
  addBox(g, bag, 11.4, 2.2, 9.6, M.metal, 0, topY + 1.1, 2.6);
}

function buildRotaryEncoder(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.0, M.metal, 0.42);
  addBox(g, bag, 12.0, 6.4, 12.0, M.blueModule, 0, 3.2, 0);
  addBox(g, bag, 12.4, 1.4, 12.4, M.metal, 0, 6.4, 0);
  addCyl(g, bag, 3.4, 3.4, 5.0, M.brass, 0, 9.5, 0, 20);
  addCyl(g, bag, 3.0, 3.0, 12.0, M.metal, 0, 17.0, 0, 20);
}

function buildDipSwitch(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 0.8, M.metal, 0.36);
  const redMat = bag.mat(new THREE.MeshStandardMaterial({ color: '#c82333', roughness: 0.4 }));
  addBox(g, bag, 11.2, 5.0, 6.6, redMat, 0, 2.7, 0);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 2.54;
    addBox(g, bag, 1.4, 0.8, 3.6, M.icBody, x, 5.1, 0);
    addBox(g, bag, 1.2, 1.4, 1.4, M.whitePlastic, x, 5.5, -0.8);
  }
}

function buildSeg7(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.0, M.metal, 0.36);
  addBox(g, bag, 12.6, 8.0, 19.0, M.darkGrey, 0, 4.2, 0);
  // 전면 검정 면 + 빨간 7세그먼트 '8.' 패턴
  addBox(g, bag, 12.2, 0.3, 18.6, M.icBody, 0, 8.2, 0);
  const segMat = bag.mat(new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.65, roughness: 0.3 }));
  const y = 8.42;
  // 가로 3획 (A, G, D)
  for (const sz of [-5.8, 0, 5.8]) addBox(g, bag, 5.8, 0.14, 1.2, segMat, -0.5, y, sz);
  // 세로 4획 (F, B, E, C)
  for (const sx of [-3.6, 2.6]) {
    addBox(g, bag, 1.2, 0.14, 5.0, segMat, sx, y, -2.9);
    addBox(g, bag, 1.2, 0.14, 5.0, segMat, sx, y, 2.9);
  }
  // 소수점 DP
  addCyl(g, bag, 0.7, 0.7, 0.14, segMat, 4.6, y, 6.2, 12);
}

function buildAudioJack(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.2, M.metal, 0.48);
  addBox(g, bag, 10.0, 6.2, 11.4, M.blackPlastic, 0, 3.1, 0.6);
  const barrel = addCyl(g, bag, 2.9, 2.9, 3.0, M.metal, 0, 3.2, -6.2, 20);
  barrel.rotation.x = Math.PI / 2;
  const hole = addCyl(g, bag, 1.8, 1.8, 3.2, M.icBody, 0, 3.2, -6.3, 16);
  hole.rotation.x = Math.PI / 2;
}

function buildPowerResistor(part: Part, g: THREE.Group, bag: ResourceBag, M: SharedMaterials) {
  const y = 3.6;
  addBox(g, bag, 16.0, 6.4, 6.4, M.whitePlastic, 0, y, 0);
  const tex = bag.tex(makeLabelTexture([part.value || '5W 10Ω'], { bg: '#f1f3f5', fg: '#2b2f36', fontSize: 30 }));
  const mat = bag.mat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  addBox(g, bag, 15.2, 0.08, 5.6, mat, 0, y + 3.24, 0);
  const lead = addCyl(g, bag, 0.42, 0.42, 20.32, M.metal, 0, y, 0, 10);
  lead.rotation.z = Math.PI / 2;
  for (const sx of [-10.16, 10.16]) addCyl(g, bag, 0.42, 0.42, y + 1.8, M.metal, sx, (y - 1.8) / 2, 0, 10);
}

function buildFilmCap(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.2, M.metal, 0.36);
  const redMat = bag.mat(new THREE.MeshStandardMaterial({ color: '#c92a2a', roughness: 0.28, metalness: 0.05 }));
  addBox(g, bag, 11.4, 8.2, 5.0, redMat, 0, 5.1, 0);
}

function buildTrimmerPot(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.0, M.metal, 0.34);
  addBox(g, bag, 9.5, 9.5, 4.8, M.bluePot, 0, 5.2, 0);
  addCyl(g, bag, 1.1, 1.1, 1.6, M.brass, -3.2, 10.4, -1.1, 16);
  addBox(g, bag, 1.8, 0.3, 0.32, M.darkGrey, -3.2, 11.2, -1.1);
}

function buildFerriteBead(g: THREE.Group, bag: ResourceBag, M: SharedMaterials) {
  const y = 2.0;
  const body = addCyl(g, bag, 1.4, 1.4, 5.0, M.darkGrey, 0, y, 0, 16);
  body.rotation.z = Math.PI / 2;
  const lead = addCyl(g, bag, 0.32, 0.32, 7.62, M.metal, 0, y, 0, 10);
  lead.rotation.z = Math.PI / 2;
  for (const sx of [-3.81, 3.81]) addCyl(g, bag, 0.32, 0.32, y + 1.6, M.metal, sx, (y - 1.6) / 2, 0, 10);
}

function buildGlassFuse(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.2, M.metal, 0.5);
  for (const sx of [-10.0, 10.0]) {
    addBox(g, bag, 3.0, 6.2, 6.0, M.metal, sx, 3.1, 0);
  }
  const glassMat = bag.mat(new THREE.MeshPhysicalMaterial({ color: '#eef6ff', transparent: true, opacity: 0.45, roughness: 0.08 }));
  const tube = addCyl(g, bag, 2.5, 2.5, 16.0, glassMat, 0, 3.8, 0, 20);
  tube.rotation.z = Math.PI / 2;
  for (const sx of [-7.5, 7.5]) {
    const cap = addCyl(g, bag, 2.6, 2.6, 3.6, M.metal, sx, 3.8, 0, 20);
    cap.rotation.z = Math.PI / 2;
  }
  const wire = addCyl(g, bag, 0.14, 0.14, 13.0, M.brass, 0, 3.8, 0, 8);
  wire.rotation.z = Math.PI / 2;
}

function buildBattery18650(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.2, M.metal, 0.6);
  addBox(g, bag, 76.0, 3.0, 20.6, M.blackPlastic, 0, 1.5, 0);
  addBox(g, bag, 3.0, 18.0, 20.6, M.blackPlastic, -36.5, 10.0, 0);
  addBox(g, bag, 3.0, 18.0, 20.6, M.blackPlastic, 36.5, 10.0, 0);
  const cellMat = bag.mat(new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.34, metalness: 0.12 }));
  const cell = addCyl(g, bag, 9.0, 9.0, 65.0, cellMat, 0, 11.8, 0, 28);
  cell.rotation.z = Math.PI / 2;
  const posCap = addCyl(g, bag, 3.5, 3.5, 2.0, M.metal, -33.2, 11.8, 0, 16);
  posCap.rotation.z = Math.PI / 2;
  const negSpring = addCyl(g, bag, 4.0, 2.5, 4.0, M.metal, 33.8, 11.8, 0, 14);
  negSpring.rotation.z = Math.PI / 2;
}

function buildDualRowBoard(
  g: THREE.Group,
  bag: ResourceBag,
  M: SharedMaterials,
  pads: Pad[],
  opts: { w: number; h: number; pcbColor: string; label: string; sub?: string; usb?: boolean; usbEnd?: 'top' | 'bottom'; antennaTop?: boolean; heatsink?: boolean },
) {
  buildPinHeader(g, bag, M, pads, false);
  const pcbMat = bag.mat(new THREE.MeshStandardMaterial({ color: opts.pcbColor, roughness: 0.4, metalness: 0.06 }));
  addBox(g, bag, opts.w, 1.6, opts.h, pcbMat, 0, 4.6, 0);
  const chipW = Math.min(opts.w * 0.48, 8.5);
  addBox(g, bag, chipW, 1.4, chipW, M.icBody, 0, 6.1, 0);
  if (opts.usb) {
    const usbZ = opts.usbEnd === 'bottom' ? opts.h / 2 - 2.8 : -opts.h / 2 + 2.8;
    addBox(g, bag, 7.6, 2.8, 6.0, M.metal, 0, 6.8, usbZ);
  }
  if (opts.antennaTop) {
    for (let i = 0; i < 3; i++) {
      addBox(g, bag, 0.85, 0.12, 3.6, M.gold, -3.2 + i * 3.2, 5.46, -opts.h / 2 + 2.2);
    }
  }
  if (opts.heatsink) {
    const hsMat = bag.mat(new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.3, metalness: 0.78 }));
    addBox(g, bag, 8.8, 5.2, 8.8, hsMat, 0, 8.2, 0);
  }
  const tex = bag.tex(makeLabelTexture(opts.sub ? [opts.label, opts.sub] : [opts.label], { bg: opts.pcbColor, fg: '#e5edf7', fontSize: 24, subFontSize: 18 }));
  const lblMat = bag.mat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
  const lblZ = opts.usbEnd === 'bottom' ? -opts.h * 0.12 : opts.h * 0.25;
  addBox(g, bag, Math.min(opts.w - 3, 12), 0.08, 5.0, lblMat, 0, 5.45, lblZ);
}

function buildToggleSwitch(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.2, M.metal, 0.5);
  addBox(g, bag, 13.0, 9.0, 7.4, M.blueModule, 0, 5.2, 0);
  addCyl(g, bag, 3.0, 3.0, 5.0, M.metal, 0, 12.2, 0, 18);
  const lever = addCyl(g, bag, 1.1, 1.4, 11.0, M.metal, 1.5, 19.2, 0, 14);
  lever.rotation.z = -0.28;
}

function buildLimitSwitch(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.2, M.metal, 0.45);
  addBox(g, bag, 16.0, 8.5, 6.2, M.blackPlastic, 0, 5.0, 0);
  const redMat = bag.mat(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 }));
  addBox(g, bag, 2.2, 2.0, 2.6, redMat, -4.0, 10.0, 0);
  const arm = addBox(g, bag, 15.0, 0.5, 3.8, M.metal, 0.8, 11.6, 0);
  arm.rotation.z = 0.16;
}

function buildReedSwitch(g: THREE.Group, bag: ResourceBag, M: SharedMaterials) {
  const y = 2.0;
  const glassMat = bag.mat(new THREE.MeshPhysicalMaterial({ color: '#e6f7f2', transparent: true, opacity: 0.48, roughness: 0.08 }));
  const tube = addCyl(g, bag, 1.2, 1.2, 14.0, glassMat, 0, y, 0, 16);
  tube.rotation.z = Math.PI / 2;
  const lead = addCyl(g, bag, 0.28, 0.28, 17.78, M.gold, 0, y, 0, 8);
  lead.rotation.z = Math.PI / 2;
  for (const sx of [-8.89, 8.89]) addCyl(g, bag, 0.28, 0.28, y + 1.6, M.metal, sx, (y - 1.6) / 2, 0, 8);
}

function buildIrReceiver(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 2.2, M.metal, 0.36);
  addBox(g, bag, 7.2, 7.2, 4.6, M.icBody, 0, 5.8, -0.4);
  const dome = new THREE.Mesh(bag.geo(new THREE.SphereGeometry(2.3, 18, 14)), M.icBody);
  dome.position.set(0, 6.0, 1.8);
  g.add(dome);
}

function buildRoundCan(
  g: THREE.Group,
  bag: ResourceBag,
  M: SharedMaterials,
  pads: Pad[],
  r: number,
  h: number,
  bodyMat: THREE.Material,
  topMat?: THREE.Material,
) {
  addVerticalLeads(g, bag, pads, 1.0, M.metal, 0.36);
  addCyl(g, bag, r, r, h, bodyMat, 0, 0.8 + h / 2, 0, 24);
  if (topMat) addCyl(g, bag, r * 0.84, r * 0.84, 0.25, topMat, 0, 0.8 + h + 0.1, 0, 20);
}

function buildLedBar10(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.0, M.metal, 0.34);
  addBox(g, bag, 25.4, 7.2, 10.0, M.darkGrey, 0, 4.0, 0);
  for (let i = 0; i < 10; i++) {
    const color = i < 6 ? '#22c55e' : i < 8 ? '#eab308' : '#ef4444';
    const segMat = bag.mat(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.4, roughness: 0.3 }));
    addBox(g, bag, 1.7, 0.3, 5.4, segMat, (i - 4.5) * 2.54, 7.65, 0);
  }
}

function buildSsrMod(part: Part, g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.0, M.metal, 0.45);
  addBox(g, bag, 24.5, 20.0, 5.4, M.icBody, 0, 10.5, 0);
  const tex = bag.tex(makeLabelTexture([part.value || 'G3MB-202P', 'SSR 5V→240VAC'], { bg: '#181a1f', fg: '#e2e8f0', fontSize: 22, subFontSize: 16 }));
  const mat = bag.mat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
  addBox(g, bag, 23.0, 0.08, 4.6, mat, 0, 20.55, 0);
}

function buildUsbB(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.2, M.metal, 0.4);
  addBox(g, bag, 12.0, 10.8, 16.0, M.metal, 0, 5.4, 0);
  addBox(g, bag, 8.4, 7.6, 1.0, M.icBody, 0, 5.6, -7.8);
  addBox(g, bag, 4.0, 3.2, 2.0, M.whitePlastic, 0, 5.6, -7.2);
}

function buildMidiDin5(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.2, M.metal, 0.45);
  addBox(g, bag, 19.6, 19.6, 16.5, M.blackPlastic, 0, 9.8, 0);
  const ring = addCyl(g, bag, 7.0, 7.0, 2.0, M.metalDark, 0, 9.8, -8.4, 24);
  ring.rotation.x = Math.PI / 2;
  const inner = addCyl(g, bag, 5.8, 5.8, 2.2, M.icBody, 0, 9.8, -8.5, 20);
  inner.rotation.x = Math.PI / 2;
}

function buildRcaJack(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.2, M.metal, 0.5);
  addBox(g, bag, 10.0, 10.0, 13.0, M.blackPlastic, 0, 5.0, 0.5);
  const barrel = addCyl(g, bag, 4.2, 4.2, 6.2, M.metal, 0, 5.2, -8.6, 20);
  barrel.rotation.x = Math.PI / 2;
  const redMat = bag.mat(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 }));
  const core = addCyl(g, bag, 3.0, 3.0, 6.4, redMat, 0, 5.2, -8.7, 16);
  core.rotation.x = Math.PI / 2;
}

function buildBncConn(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.2, M.metal, 0.48);
  addBox(g, bag, 14.0, 14.0, 14.0, M.whitePlastic, 0, 7.0, 0.5);
  const barrel = addCyl(g, bag, 4.8, 4.8, 11.0, M.metal, 0, 7.2, -11.5, 24);
  barrel.rotation.x = Math.PI / 2;
  const hole = addCyl(g, bag, 3.2, 3.2, 11.2, M.icBody, 0, 7.2, -11.6, 18);
  hole.rotation.x = Math.PI / 2;
  const pin = addCyl(g, bag, 0.8, 0.8, 10.0, M.gold, 0, 7.2, -11.4, 12);
  pin.rotation.x = Math.PI / 2;
}

function buildRj45Jack(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.2, M.metal, 0.38);
  addBox(g, bag, 15.4, 13.4, 20.4, M.metalDark, 0, 6.7, 0);
  addBox(g, bag, 11.8, 8.2, 1.6, M.icBody, 0, 6.2, -9.8);
}

function buildDb9Conn(g: THREE.Group, bag: ResourceBag, M: SharedMaterials, pads: Pad[]) {
  addVerticalLeads(g, bag, pads, 1.2, M.metal, 0.42);
  addBox(g, bag, 30.4, 12.2, 12.2, M.blackPlastic, 0, 6.1, 0.6);
  addBox(g, bag, 30.8, 12.6, 1.8, M.metal, 0, 6.3, -5.6);
  addBox(g, bag, 18.0, 8.2, 4.0, M.metal, 0, 6.3, -7.8);
  addBox(g, bag, 16.2, 6.6, 4.2, M.blueModule, 0, 6.3, -7.9);
}

function buildTestPoint(g: THREE.Group, bag: ResourceBag, M: SharedMaterials) {
  addCyl(g, bag, 0.45, 0.45, 4.2, M.gold, 0, 2.1, 0, 12);
  const ring = new THREE.Mesh(bag.geo(new THREE.TorusGeometry(1.1, 0.32, 10, 18)), M.gold);
  ring.position.set(0, 4.6, 0);
  g.add(ring);
}

const TO92_TYPES = new Set(['npn', 'pnp', 'nmos', 'pmos', 'jfet', 'tl431', 'ds18b20', 'hall_sensor']);
const TO220_TYPES = new Set([
  'nmos_power', 'pmos_power', 'darlington_npn', 'triac', 'scr', 'bjt_power_npn', 'bjt_power_pnp', 'igbt',
  'regulator_5v', 'regulator_3v3', 'regulator_12v', 'regulator_neg5v', 'regulator_neg12v', 'lm317', 'tda2030',
]);
const TERMINAL_TYPES = new Set([
  'power_in', 'terminal2', 'terminal3', 'terminal4', 'battery_aa2', 'battery_9v', 'solar_in', 'ac_in', 'speaker', 'dc_motor',
]);
const DIP_IC_TYPES = new Set([
  'ne555', 'lm358', 'lm324', 'lm393', 'tl072', 'ne5532', 'hc595', 'hc00', 'hc04', 'hc08', 'hc14', 'hc32', 'hc86',
  'hc74', 'hc138', 'hc165', 'cd4017', 'cd4051', 'uln2003', 'uln2803', 'l293d', 'optocoupler', 'opto_triac',
  'attiny85', 'atmega328p', 'lm386', 'pcf8574', 'mcp3008', 'mcp4921', 'mcp23017', 'ds1307', 'eeprom_24c',
  'max232', 'max485', 'mcp2515', 'max7219', 'pt2399',
]);
const FEMALE_SOCKET_TYPES = new Set([
  'oled_i2c', 'hcsr04', 'usb_power', 'bme280', 'mpu6050', 'ams1117_mod', 'nrf24l01', 'hc05_bt', 'lora_rfm95',
  'gps_neo6m', 'rtc_ds3231_mod', 'sd_card_mod', 'ina219_mod', 'joystick', 'pir_sensor', 'mq_gas',
  'soil_moisture', 'hx711_mod', 'vl53l0x', 'bh1750', 'lcd_1602_i2c', 'tft_spi',
]);

/** 부품 하나에 대한 3D 그룹 생성 (로컬 원점 = 보드 윗면 중심) */
export function buildPart3D(part: Part, bag: ResourceBag, M: SharedMaterials): THREE.Group {
  const g = new THREE.Group();
  g.userData.ref = part.ref;
  const def = getDef(part.type);
  const pads = def?.footprint.pads ?? [];
  const t = part.type;

  if (t === 'resistor') {
    buildResistor(part, g, bag, M);
  } else if (t === 'resistor_power') {
    buildPowerResistor(part, g, bag, M);
  } else if (t === 'inductor') {
    buildInductor(g, bag, M);
  } else if (t === 'ferrite_bead') {
    buildFerriteBead(g, bag, M);
  } else if (t === 'capacitor' || t === 'thermistor' || t === 'varistor') {
    buildCeramicCap(g, bag, M);
  } else if (t === 'capacitor_film') {
    buildFilmCap(g, bag, M, pads);
  } else if (t === 'capacitor_pol') {
    buildElectrolyticCap(g, bag, M, pads);
  } else if (t === 'supercap') {
    const sub = new THREE.Group();
    buildElectrolyticCap(sub, bag, M, pads);
    sub.scale.set(1.5, 0.85, 1.5);
    g.add(sub);
  } else if (t === 'trimmer_pot') {
    buildTrimmerPot(g, bag, M, pads);
  } else if (t === 'led' || t === 'ir_led' || t === 'photodiode') {
    buildLed(part, g, bag, M, pads, false);
  } else if (t === 'led_3mm') {
    const sub = new THREE.Group();
    buildLed(part, sub, bag, M, pads, false);
    sub.scale.set(0.68, 0.72, 0.68);
    g.add(sub);
  } else if (t === 'rgb_led' || t === 'led_bicolor') {
    buildLed(part, g, bag, M, pads, true);
  } else if (t === 'diode' || t === 'schottky' || t === 'tvs_diode') {
    buildDiode(g, bag, M, false);
  } else if (t === 'zener' || t === 'diode_fast') {
    buildDiode(g, bag, M, true);
  } else if (TO92_TYPES.has(t)) {
    buildTo92(g, bag, M, pads);
  } else if (TO220_TYPES.has(t)) {
    buildTo220(g, bag, M, pads);
  } else if (TERMINAL_TYPES.has(t)) {
    buildTerminalBlock(g, bag, M, pads);
  } else if (DIP_IC_TYPES.has(t) || t.startsWith('ic_dip')) {
    buildDipIc(part, g, bag, M, pads);
  } else if (t === 'bridge_rect') {
    buildBridgeRect(g, bag, M, pads);
  } else if (t === 'battery_cr2032') {
    buildCoinBattery(g, bag, M, pads);
  } else if (t === 'battery_18650') {
    buildBattery18650(g, bag, M, pads);
  } else if (t === 'fuse_5x20') {
    buildGlassFuse(g, bag, M, pads);
  } else if (t === 'tp4056_mod') {
    buildTp4056(g, bag, M, pads);
  } else if (t === 'boost_mod') {
    buildBoostModule(g, bag, M, pads);
  } else if (t === 'arduino_nano') {
    buildArduinoNano(g, bag, M, pads);
  } else if (t === 'arduino_pro_mini') {
    buildDualRowBoard(g, bag, M, pads, { w: 18.2, h: 33.5, pcbColor: '#12498a', label: 'PRO MINI' });
  } else if (t === 'esp32_devkit') {
    buildEsp32Devkit(g, bag, M, pads);
  } else if (t === 'esp32_s3_mini') {
    buildDualRowBoard(g, bag, M, pads, { w: 18.2, h: 26.0, pcbColor: '#1f2937', label: 'ESP32-S3', usb: true, usbEnd: 'bottom', antennaTop: true });
  } else if (t === 'stm32_bluepill') {
    buildDualRowBoard(g, bag, M, pads, { w: 22.8, h: 53.4, pcbColor: '#14529a', label: 'STM32', sub: 'F103C8T6', usb: true, usbEnd: 'bottom' });
  } else if (t === 'teensy40') {
    buildDualRowBoard(g, bag, M, pads, { w: 18.0, h: 36.0, pcbColor: '#166534', label: 'TEENSY 4.0', usb: true });
  } else if (t === 'a4988') {
    buildDualRowBoard(g, bag, M, pads, { w: 15.4, h: 21.0, pcbColor: '#b91c1c', label: 'A4988', heatsink: true });
  } else if (t === 'dfplayer') {
    buildDualRowBoard(g, bag, M, pads, { w: 20.6, h: 21.2, pcbColor: '#1e293b', label: 'DFPlayer', sub: 'MP3' });
  } else if (t === 'level_shifter') {
    buildDualRowBoard(g, bag, M, pads, { w: 13.2, h: 16.0, pcbColor: '#2563eb', label: '3.3↔5V' });
  } else if (t === 'pico') {
    buildPico(g, bag, M, pads);
  } else if (t === 'd1_mini') {
    buildD1Mini(g, bag, M, pads);
  } else if (t === 'xiao_esp32c3') {
    buildXiao(g, bag, M, pads);
  } else if (t.startsWith('header') || t === 'servo' || t === 'ws2812_hdr' || t === 'l298n_hdr' || t === 'lcd_1602') {
    buildPinHeader(g, bag, M, pads, false);
  } else if (FEMALE_SOCKET_TYPES.has(t)) {
    buildPinHeader(g, bag, M, pads, true);
  } else if (t.startsWith('jst_xh') || t === 'stepper_28byj') {
    buildJstXh(g, bag, M, pads);
  } else if (t === 'button') {
    buildTactileButton(g, bag, M, pads);
  } else if (t === 'button_big') {
    const sub = new THREE.Group();
    buildTactileButton(sub, bag, M, pads);
    sub.scale.set(1.7, 1.3, 1.7);
    g.add(sub);
  } else if (t === 'switch') {
    buildSlideSwitch(g, bag, M, pads);
  } else if (t === 'toggle_sw') {
    buildToggleSwitch(g, bag, M, pads);
  } else if (t === 'limit_sw') {
    buildLimitSwitch(g, bag, M, pads);
  } else if (t === 'reed_sw') {
    buildReedSwitch(g, bag, M);
  } else if (t === 'tilt_sw') {
    buildRoundCan(g, bag, M, pads, 2.6, 10.5, M.gold, M.blackPlastic);
  } else if (t === 'ir_rx') {
    buildIrReceiver(g, bag, M, pads);
  } else if (t === 'electret_mic') {
    buildRoundCan(g, bag, M, pads, 4.8, 6.7, M.metal, M.blackPlastic);
  } else if (t === 'piezo_disc') {
    buildRoundCan(g, bag, M, pads, 6.4, 1.6, M.brass, M.whitePlastic);
  } else if (t === 'vib_motor') {
    buildRoundCan(g, bag, M, pads, 5.0, 2.8, M.metal);
  } else if (t === 'rotary_enc') {
    buildRotaryEncoder(g, bag, M, pads);
  } else if (t === 'dip_sw4') {
    buildDipSwitch(g, bag, M, pads);
  } else if (t === 'potentiometer') {
    buildPotentiometer(g, bag, M, pads);
  } else if (t === 'ldr') {
    buildLdr(g, bag, M, pads);
  } else if (t === 'buzzer') {
    buildBuzzer(g, bag, M, pads);
  } else if (t === 'crystal') {
    buildCrystal(g, bag, M, pads);
  } else if (t === 'crystal_32k') {
    buildRoundCan(g, bag, M, pads, 1.5, 8.0, M.metal);
  } else if (t === 'dht22') {
    buildDht22(g, bag, M, pads);
  } else if (t === 'dc_jack') {
    buildDcJack(g, bag, M, pads);
  } else if (t === 'polyfuse') {
    buildPolyfuse(g, bag, M, pads);
  } else if (t === 'relay_5v') {
    buildRelay5v(g, bag, M, pads);
  } else if (t === 'ssr_mod') {
    buildSsrMod(part, g, bag, M, pads);
  } else if (t === 'buck_mod') {
    buildBuckModule(g, bag, M, pads);
  } else if (t === 'seg7') {
    buildSeg7(g, bag, M, pads);
  } else if (t === 'led_bar10') {
    buildLedBar10(g, bag, M, pads);
  } else if (t === 'audio_jack') {
    buildAudioJack(g, bag, M, pads);
  } else if (t === 'usb_type_b') {
    buildUsbB(g, bag, M, pads);
  } else if (t === 'midi_din5') {
    buildMidiDin5(g, bag, M, pads);
  } else if (t === 'rca_jack') {
    buildRcaJack(g, bag, M, pads);
  } else if (t === 'bnc_conn') {
    buildBncConn(g, bag, M, pads);
  } else if (t === 'rj45_jack') {
    buildRj45Jack(g, bag, M, pads);
  } else if (t === 'db9_conn') {
    buildDb9Conn(g, bag, M, pads);
  } else if (t === 'test_point') {
    buildTestPoint(g, bag, M);
  } else {
    // 알 수 없는 커스텀 부품 폴백 3D 박스
    const fw = Math.max(2, (def?.footprint.w ?? 6) - 1);
    const fh = Math.max(2, (def?.footprint.h ?? 6) - 1);
    addBox(g, bag, fw, 4.0, fh, M.darkGrey, 0, 2.0, 0);
  }

  // 뒷면 납땜 필렛(원뿔형 주석 납 + 잘린 리드 끝) 추가
  if (pads.length) {
    const filletH = 0.72;
    const tipH = 0.95;
    for (const p of pads) {
      if (p.drill <= 0) continue;
      const rBase = Math.min(p.w, p.h) * 0.44;
      const fillet = new THREE.Mesh(
        bag.geo(new THREE.CylinderGeometry(rBase, Math.max(0.26, p.drill * 0.34), filletH, 12)),
        M.solder,
      );
      fillet.position.set(p.x, -PCB_THICKNESS - filletH / 2, p.y);
      g.add(fillet);

      const tip = new THREE.Mesh(
        bag.geo(new THREE.CylinderGeometry(0.22, 0.18, tipH, 8)),
        M.metal,
      );
      tip.position.set(p.x, -PCB_THICKNESS - tipH / 2, p.y);
      g.add(tip);
    }
  }

  // 모든 하위 메시에 part.ref 태그 (레이캐스트 클릭 선택용)
  g.traverse((obj) => {
    obj.userData.ref = part.ref;
  });

  return g;
}
