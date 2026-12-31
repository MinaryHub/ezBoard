// 3D PCB 표면 텍스처(솔더마스크·구리 채우기·배선·비아·패드·실크스크린·범프맵) 및 부품 라벨 텍스처 생성기
import * as THREE from 'three';
import type { Project } from '../types';
import { getDef, placedPads, resolvePin, rotatePoint, type PlacedPad } from './library';
import { HOLE_D, HOLE_KEEP, POUR_CLEAR, POUR_EDGE, SPOKE_W, keepoutRects, mountingHoles, pourNet, thermalSpokes } from './features';
import { VIA_D, VIA_DRILL } from './router';
import { textStrokes, textWidth } from './font';
import { partPinSilkLabels, refLabelPosForPart } from './gerber';
import { SOLDERMASK_THEMES, type SoldermaskThemeId } from './pcb3dHelpers';

export interface BoardTextureSet {
  topMap: THREE.CanvasTexture;
  topBump: THREE.CanvasTexture;
  bottomMap: THREE.CanvasTexture;
  bottomBump: THREE.CanvasTexture;
  dispose: () => void;
}

export interface BoardTextureOpts {
  theme: SoldermaskThemeId;
  showTop: boolean;
  showBottom: boolean;
  showSilk: boolean;
}

function drawRoundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawPadShape(ctx: CanvasRenderingContext2D, p: PlacedPad, exp: number) {
  const w = p.aw + exp * 2;
  const h = p.ah + exp * 2;
  if (p.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(p.ax, p.ay, w / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const rx = p.shape === 'oval' ? Math.min(w, h) / 2 : Math.max(0.12, exp);
  drawRoundedRectPath(ctx, p.ax - w / 2, p.ay - h / 2, w, h, rx);
  ctx.fill();
}

function buildSideTextures(
  project: Project,
  side: 'top' | 'bottom',
  opts: BoardTextureOpts,
  pads: PlacedPad[],
  padNet: Map<string, string>,
  holes: [number, number][],
  keepouts: ReturnType<typeof keepoutRects>,
  gndNet: string | undefined,
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const { width: bw, height: bh } = project.board;
  const maxDim = Math.max(bw, bh, 1);
  const pxPerMm = Math.min(24, Math.max(10, Math.floor(2048 / maxDim)));
  const cw = Math.max(64, Math.round(bw * pxPerMm));
  const ch = Math.max(64, Math.round(bh * pxPerMm));
  const theme = SOLDERMASK_THEMES[opts.theme];
  const showCopper = side === 'top' ? opts.showTop : opts.showBottom;

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = cw;
  bumpCanvas.height = ch;
  const bctx = bumpCanvas.getContext('2d')!;

  const setupTransform = (c: CanvasRenderingContext2D) => {
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (side === 'bottom') {
      // PlaneGeometry rotated +PI/2 around X maps canvas top-left -> (bx=0, by=bh)
      // Flipping Y aligns board coordinates (bx, by) 1:1 with the top side.
      c.translate(0, ch);
      c.scale(cw / bw, -ch / bh);
    } else {
      c.scale(cw / bw, ch / bh);
    }
  };

  setupTransform(ctx);
  setupTransform(bctx);

  // 1. 솔더마스크 바탕 + 미세 유리섬유(FR-4) 직조 질감
  ctx.fillStyle = theme.mask;
  ctx.fillRect(0, 0, bw, bh);
  bctx.fillStyle = '#505050';
  bctx.fillRect(0, 0, bw, bh);

  ctx.save();
  ctx.globalAlpha = opts.theme === 'white' ? 0.045 : 0.06;
  ctx.strokeStyle = opts.theme === 'white' ? '#64748b' : '#ffffff';
  ctx.lineWidth = 0.08;
  const weaveStep = 1.2;
  for (let x = 0; x <= bw; x += weaveStep) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, bh);
    ctx.stroke();
  }
  for (let y = 0; y <= bh; y += weaveStep) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(bw, y);
    ctx.stroke();
  }
  ctx.restore();

  // 2. GND 구리 채우기 (PourLayer/gerber.ts와 동일한 절연·열차단 규칙)
  if (showCopper && gndNet && bw > POUR_EDGE * 2 && bh > POUR_EDGE * 2) {
    const pourCanvas = document.createElement('canvas');
    pourCanvas.width = cw;
    pourCanvas.height = ch;
    const pctx = pourCanvas.getContext('2d')!;
    setupTransform(pctx);

    const isGnd = (p: PlacedPad) => padNet.get(`${p.ref}#${p.num}`) === gndNet;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

    const clearNonGnd = () => {
      pctx.globalCompositeOperation = 'destination-out';
      pctx.fillStyle = '#000';
      pctx.strokeStyle = '#000';
      pctx.lineCap = 'round';
      pctx.lineJoin = 'round';
      for (const p of pads) {
        if (!isGnd(p)) drawPadShape(pctx, p, POUR_CLEAR);
      }
      for (const tr of project.tracks) {
        if (tr.layer !== side || tr.net === gndNet || tr.points.length < 2) continue;
        pctx.lineWidth = tr.width + POUR_CLEAR * 2;
        pctx.beginPath();
        pctx.moveTo(tr.points[0][0], tr.points[0][1]);
        for (let i = 1; i < tr.points.length; i++) pctx.lineTo(tr.points[i][0], tr.points[i][1]);
        pctx.stroke();
      }
      for (const v of project.vias) {
        if (v.net === gndNet) continue;
        pctx.beginPath();
        pctx.arc(v.x, v.y, VIA_D / 2 + POUR_CLEAR, 0, Math.PI * 2);
        pctx.fill();
      }
      for (const [hx, hy] of holes) {
        pctx.beginPath();
        pctx.arc(hx, hy, HOLE_KEEP, 0, Math.PI * 2);
        pctx.fill();
      }
      for (const k of keepouts) {
        pctx.fillRect(k.x1, k.y1, k.x2 - k.x1, k.y2 - k.y1);
      }
    };

    pctx.fillStyle = theme.pour;
    pctx.fillRect(POUR_EDGE, POUR_EDGE, bw - POUR_EDGE * 2, bh - POUR_EDGE * 2);

    // 1차 절연 제거: 모든 패드 + 다른 넷 트랙·비아·나사 구멍·안테나 킵아웃
    clearNonGnd();
    for (const p of pads) {
      if (isGnd(p)) drawPadShape(pctx, p, POUR_CLEAR);
    }

    // GND 패드 열 차단(thermal) 다리 복원
    pctx.globalCompositeOperation = 'source-over';
    pctx.strokeStyle = theme.pour;
    pctx.lineWidth = SPOKE_W;
    for (const p of pads) {
      if (!isGnd(p)) continue;
      for (const [a, b] of thermalSpokes(p)) {
        pctx.beginPath();
        pctx.moveTo(clamp(a[0], POUR_EDGE, bw - POUR_EDGE), clamp(a[1], POUR_EDGE, bh - POUR_EDGE));
        pctx.lineTo(clamp(b[0], POUR_EDGE, bw - POUR_EDGE), clamp(b[1], POUR_EDGE, bh - POUR_EDGE));
        pctx.stroke();
      }
    }

    // 열 차단 다리가 인접 다른 넷·킵아웃 절연 영역을 침범하지 않도록 2차 절연 정리
    clearNonGnd();
    pctx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(pourCanvas, 0, 0);
    ctx.restore();

    // 범프맵에도 구리 채우기 영역을 살짝 올린다
    bctx.save();
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.globalAlpha = 0.25;
    bctx.drawImage(pourCanvas, 0, 0);
    bctx.restore();
  }

  // 3. 구리 배선 (트랙)
  if (showCopper) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    bctx.lineCap = 'round';
    bctx.lineJoin = 'round';
    for (const tr of project.tracks) {
      if (tr.layer !== side || tr.points.length < 2) continue;
      ctx.strokeStyle = theme.copper;
      ctx.lineWidth = tr.width;
      ctx.beginPath();
      ctx.moveTo(tr.points[0][0], tr.points[0][1]);
      for (let i = 1; i < tr.points.length; i++) ctx.lineTo(tr.points[i][0], tr.points[i][1]);
      ctx.stroke();

      // 미세한 구리 하이라이트 (트랙 입체감)
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = Math.max(0.08, tr.width * 0.28);
      ctx.stroke();

      bctx.strokeStyle = '#c8c8c8';
      bctx.lineWidth = tr.width;
      bctx.beginPath();
      bctx.moveTo(tr.points[0][0], tr.points[0][1]);
      for (let i = 1; i < tr.points.length; i++) bctx.lineTo(tr.points[i][0], tr.points[i][1]);
      bctx.stroke();
    }
  }

  // 4. 비아
  for (const v of project.vias) {
    ctx.fillStyle = '#c8a84a';
    ctx.beginPath();
    ctx.arc(v.x, v.y, VIA_D / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111417';
    ctx.beginPath();
    ctx.arc(v.x, v.y, VIA_DRILL / 2, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = '#e0e0e0';
    bctx.beginPath();
    bctx.arc(v.x, v.y, VIA_D / 2, 0, Math.PI * 2);
    bctx.fill();
  }

  // 5. 앞면·뒷면 실크스크린 (앞면: 외곽선, 참조명, 핀 라벨, 보드 이름 + 커스텀 문구 / 뒷면: 커스텀 문구 좌우 반전)
  if (opts.showSilk) {
    ctx.strokeStyle = theme.silk;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawPolylines = (strokes: [number, number][][], width: number) => {
      ctx.lineWidth = width;
      for (const st of strokes) {
        if (st.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(st[0][0], st[0][1]);
        for (let i = 1; i < st.length; i++) ctx.lineTo(st[i][0], st[i][1]);
        ctx.stroke();
      }
    };

    if (side === 'top') {
      for (const part of project.parts) {
        const def = getDef(part.type);
        if (!def) continue;
        ctx.lineWidth = 0.16;
        for (const s of def.footprint.silk) {
          if (s.kind === 'line') {
            const [x1, y1] = rotatePoint(s.x1, s.y1, part.rot);
            const [x2, y2] = rotatePoint(s.x2, s.y2, part.rot);
            ctx.beginPath();
            ctx.moveTo(part.x + x1, part.y + y1);
            ctx.lineTo(part.x + x2, part.y + y2);
            ctx.stroke();
          } else {
            const [cx, cy] = rotatePoint(s.x, s.y, part.rot);
            ctx.beginPath();
            ctx.arc(part.x + cx, part.y + cy, s.r, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        const lp = refLabelPosForPart(part, project.board);
        drawPolylines(textStrokes(part.ref, lp.x, lp.y, lp.h), 0.16);
        for (const pl of partPinSilkLabels(part, project.board)) {
          drawPolylines(textStrokes(pl.text, pl.x, pl.y, pl.h), 0.14);
        }
      }

      // 보드 좌하단 프로젝트 이름 실크스크린 (gerber.ts와 일치)
      const cleanName = project.name.replace(/[^A-Za-z0-9 _.\-+/]/g, '').trim().slice(0, 24) || 'EZBOARD';
      const nh = 1.2;
      drawPolylines(textStrokes(cleanName, 1.2, bh - nh - 0.8, nh), 0.16);
    }

    // 사용자 커스텀 실크스크린 문구
    for (const item of project.texts ?? []) {
      const layer = item.layer === 'bottom' ? 'bottom' : 'top';
      if (layer !== side) continue;
      const th = item.size ?? 1.5;
      const rawStrokes = textStrokes(item.text, item.x, item.y, th);
      if (side === 'bottom') {
        const cx = item.x + textWidth(item.text, th) / 2;
        const mirrored = rawStrokes.map((st) => st.map(([x, y]): [number, number] => [2 * cx - x, y]));
        drawPolylines(mirrored, Math.max(0.15, th * 0.11));
      } else {
        drawPolylines(rawStrokes, Math.max(0.15, th * 0.11));
      }
    }
  }

  // 6. 패드 (ENIG 금도금 패드 + 드릴 홀)
  for (const p of pads) {
    // 솔더마스크 개구부 링
    ctx.fillStyle = '#d8b24c';
    drawPadShape(ctx, p, 0);
    // 패드 내부 밝은 금빛 하이라이트
    ctx.fillStyle = '#ebd07a';
    drawPadShape(ctx, p, -0.14);
    if (p.drill > 0) {
      ctx.fillStyle = '#0e1114';
      ctx.beginPath();
      ctx.arc(p.ax, p.ay, p.drill / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    bctx.fillStyle = '#f0f0f0';
    drawPadShape(bctx, p, 0);
  }

  // 7. 마운팅 홀 금속 테두리 + 둥근 모서리 & M3 구멍 알파 절삭
  for (const [hx, hy] of holes) {
    ctx.strokeStyle = '#c9b372';
    ctx.lineWidth = 0.25;
    ctx.beginPath();
    ctx.arc(hx, hy, HOLE_D / 2 + 0.12, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 둥근 모서리 클리핑 (보드 반지름 1.0mm) + M3 마운팅 홀 완전 관통 알파
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = '#fff';
  drawRoundedRectPath(ctx, 0, 0, bw, bh, 1.0);
  ctx.fill();
  ctx.restore();

  if (holes.length) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    for (const [hx, hy] of holes) {
      ctx.beginPath();
      ctx.arc(hx, hy, HOLE_D / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.anisotropy = 4;
  bump.needsUpdate = true;

  return { map, bump };
}

/** 보드 앞면·뒷면 고해상도 텍스처 세트 생성 */
export function buildBoardTextures(project: Project, opts: BoardTextureOpts): BoardTextureSet {
  const pads = project.parts.flatMap(placedPads);
  const padNet = new Map<string, string>();
  for (const n of project.nets) {
    for (const pin of n.pins) {
      for (const pad of resolvePin(project.parts, pin)) {
        padNet.set(`${pad.ref}#${pad.num}`, n.name);
      }
    }
  }
  const holes = mountingHoles(project);
  const keepouts = keepoutRects(project);
  const gndNet = pourNet(project);

  const top = buildSideTextures(project, 'top', opts, pads, padNet, holes, keepouts, gndNet);
  const bottom = buildSideTextures(project, 'bottom', opts, pads, padNet, holes, keepouts, gndNet);

  return {
    topMap: top.map,
    topBump: top.bump,
    bottomMap: bottom.map,
    bottomBump: bottom.bump,
    dispose: () => {
      top.map.dispose();
      top.bump.dispose();
      bottom.map.dispose();
      bottom.bump.dispose();
    },
  };
}

/** IC / 릴레이 / 모듈 상단 레이저 마킹 텍스처 */
export function makeLabelTexture(
  lines: string[],
  opts: { bg: string; fg: string; width?: number; height?: number; fontSize?: number; subFontSize?: number; border?: string },
): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const w = opts.width ?? 256;
  const h = opts.height ?? 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = opts.bg;
  ctx.fillRect(0, 0, w, h);
  if (opts.border) {
    ctx.strokeStyle = opts.border;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  }
  ctx.fillStyle = opts.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const mainSize = opts.fontSize ?? Math.round(h * 0.28);
  const subSize = opts.subFontSize ?? Math.round(h * 0.19);
  const count = lines.length;
  lines.forEach((line, i) => {
    ctx.font = `${i === 0 ? '700' : '500'} ${i === 0 ? mainSize : subSize}px "IBM Plex Mono", ui-monospace, monospace`;
    const y = h * ((i + 1) / (count + 1));
    ctx.fillText(line.slice(0, 18), w / 2, y, w - 20);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 조도 센서(CdS) 상단 구불구불한 감광 패턴 텍스처 */
export function makeLdrTexture(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e7decb';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#b4432c';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const rows = 5;
  ctx.beginPath();
  for (let i = 0; i < rows; i++) {
    const y = 44 + i * ((s - 88) / (rows - 1));
    const inset = Math.abs(i - (rows - 1) / 2) * 18 + 38;
    if (i === 0) ctx.moveTo(inset, y);
    else ctx.lineTo(i % 2 === 0 ? inset : s - inset, y);
    ctx.lineTo(i % 2 === 0 ? s - inset : inset, y);
  }
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** DHT22 앞면 통풍 격자 텍스처 */
export function makeDhtGrilleTexture(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const w = 256, h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f2f4f7';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#c5ccd6';
  const cols = 4, rows = 6;
  const padX = 28, padY = 30;
  const gw = (w - padX * 2) / cols;
  const gh = (h - padY * 2) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillRect(padX + c * gw + 6, padY + r * gh + 5, gw - 12, gh - 10);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
