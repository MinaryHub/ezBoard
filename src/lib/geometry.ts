import type { Net, Part, Project } from '../types';
import { getDef, partBox, placedPads, resolvePin, rotatePoint, type PlacedPad } from './library';
import { hitsHole, mountingHoles } from './features';

export const GRID = 1.27;
export const snap = (v: number, g = GRID) => Math.round(v / g) * g;

/** 각 넷을 이루는 핀 목록 (핀 하나 = 내부 연결된 패드 묶음) */
export function netPinGroups(parts: Part[], net: Net): PlacedPad[][] {
  return net.pins.map((p) => resolvePin(parts, p)).filter((g) => g.length > 0);
}

/** 넷 안의 핀들을 최소 신장 트리로 잇는 연결 목록 (래츠네스트) */
export function netConnections(parts: Part[], net: Net): [PlacedPad, PlacedPad][] {
  const groups = netPinGroups(parts, net);
  if (groups.length < 2) return [];
  const inTree = [0];
  const out: [PlacedPad, PlacedPad][] = [];
  const rest = new Set(groups.map((_, i) => i).slice(1));
  while (rest.size) {
    let best: [number, PlacedPad, PlacedPad, number] | null = null;
    for (const i of inTree)
      for (const j of rest)
        for (const a of groups[i])
          for (const b of groups[j]) {
            const d = Math.hypot(a.ax - b.ax, a.ay - b.ay);
            if (!best || d < best[3]) best = [j, a, b, d];
          }
    if (!best) break;
    out.push([best[1], best[2]]);
    inTree.push(best[0]);
    rest.delete(best[0]);
  }
  return out;
}

/** 부품을 그리드 위에 겹치지 않게 배치. keep 집합 또는 locked=true인 부품은 유지 */
export function autoPlace(project: Project, keep: Set<string>): Project {
  const { board } = project;
  const margin = 3;
  const isKept = (p: Part) => keep.has(p.ref) || !!p.locked;
  const placed: Part[] = project.parts.filter(isKept);
  const placedBoxes = placed.map(partBox);
  const toPlace = project.parts.filter((p) => !isKept(p));

  // 부품별 핀 -> 소속 넷 목록 (패드 좌표 기반 배선 길이 계산용)
  const padNetsByPart = new Map<string, Map<number, string[]>>();
  const adj = new Map<string, Set<string>>();
  for (const p of project.parts) {
    adj.set(p.ref.toLowerCase(), new Set());
    padNetsByPart.set(p.ref, new Map());
  }
  for (const net of project.nets) {
    const refs = [...new Set(net.pins.map((x) => x.slice(0, x.lastIndexOf('.')).trim().toLowerCase()).filter((r) => adj.has(r)))];
    for (const r of refs) for (const q of refs) if (r !== q) adj.get(r)!.add(q);
    for (const pin of net.pins) {
      for (const pad of resolvePin(project.parts, pin)) {
        const m = padNetsByPart.get(pad.ref);
        if (!m) continue;
        const arr = m.get(pad.num) ?? [];
        if (!arr.includes(net.name)) arr.push(net.name);
        m.set(pad.num, arr);
      }
    }
  }

  // 이미 배치된 패드들의 넷별 좌표 목록
  const placedNetPads = new Map<string, [number, number][]>();
  const registerPlacedPads = (part: Part) => {
    const m = padNetsByPart.get(part.ref);
    if (!m) return;
    for (const pad of placedPads(part)) {
      const nets = m.get(pad.num);
      if (!nets) continue;
      for (const n of nets) {
        let arr = placedNetPads.get(n);
        if (!arr) { arr = []; placedNetPads.set(n, arr); }
        arr.push([pad.ax, pad.ay]);
      }
    }
  };
  for (const p of placed) registerPlacedPads(p);

  const areaOf = new Map(toPlace.map((p) => { const b = partBox(p); return [p.ref, (b.x2 - b.x1) * (b.y2 - b.y1)]; }));
  toPlace.sort((a, b) => (areaOf.get(b.ref)! - areaOf.get(a.ref)!) || ((adj.get(b.ref.toLowerCase())?.size ?? 0) - (adj.get(a.ref.toLowerCase())?.size ?? 0)));

  const holes = mountingHoles(project);
  const overlaps = (b: { x1: number; y1: number; x2: number; y2: number }) => {
    if (b.x1 < margin || b.y1 < margin || b.x2 > board.width - margin || b.y2 > board.height - margin) return true;
    if (hitsHole(holes, b, 0.5)) return true;
    for (let i = 0; i < placedBoxes.length; i++) {
      const c = placedBoxes[i];
      if (b.x1 < c.x2 + 1.5 && b.x2 > c.x1 - 1.5 && b.y1 < c.y2 + 1.5 && b.y2 > c.y1 - 1.5) return true;
    }
    return false;
  };

  let overflowY = margin;
  for (const part of toPlace) {
    const def = getDef(part.type);
    const fp = def?.footprint;
    const baseBox = partBox({ ...part, x: 0, y: 0, rot: 0 });
    const hw0 = (baseBox.x2 - baseBox.x1) / 2, hh0 = (baseBox.y2 - baseBox.y1) / 2;
    const partPadMap = padNetsByPart.get(part.ref);

    // 이 부품의 각 패드와 이미 배치된 다른 부품 패드 사이의 연결 링크 사전 추출
    const activePads: { x: number; y: number; targets: [number, number][] }[] = [];
    if (fp && partPadMap) {
      for (const pad of fp.pads) {
        const nets = partPadMap.get(pad.num);
        if (!nets) continue;
        const targets: [number, number][] = [];
        for (const n of nets) {
          const pts = placedNetPads.get(n);
          if (pts) for (const pt of pts) targets.push(pt);
        }
        if (targets.length) activePads.push({ x: pad.x, y: pad.y, targets });
      }
    }

    // 안테나 금지 구역(예: ESP32)이 있으면 회전별 중심 오프셋을 계산해 보드 가장자리 쪽을 선호
    const ko = fp?.keepout?.[0];
    const koCx = ko ? (ko.x1 + ko.x2) / 2 : 0;
    const koCy = ko ? (ko.y1 + ko.y2) / 2 : 0;
    // 비대칭·다핀 부품과 무선 모듈은 4방향(0/90/180/270) 탐색, 무극성 대칭 소자는 0/90 탐색
    const rots = activePads.length > 0 || ko ? [0, 90, 180, 270] : [0, 90];

    let best: Part | null = null;
    let bestCost = Infinity;
    for (const rot of rots) {
      const swap = rot === 90 || rot === 270;
      const hw = swap ? hh0 : hw0;
      const hh = swap ? hw0 : hh0;
      const yMin = Math.max(margin, Math.ceil((margin + hh) / GRID) * GRID);
      const yMax = board.height - margin - hh;
      const xMin = Math.max(margin, Math.ceil((margin + hw) / GRID) * GRID);
      const xMax = board.width - margin - hw;
      const rotPads = activePads.map((ap) => {
        const [rx, ry] = rotatePoint(ap.x, ap.y, rot);
        return { rx, ry, targets: ap.targets };
      });
      const [rkx, rky] = ko ? rotatePoint(koCx, koCy, rot) : [0, 0];
      const rotPen = rot === 0 ? 0 : rot === 90 ? 0.35 : 0.5;

      for (let y = yMin; y <= yMax; y += GRID * 2) {
        const sy = snap(y);
        for (let x = xMin; x <= xMax; x += GRID * 2) {
          const sx = snap(x);
          const b = { x1: sx - hw, y1: sy - hh, x2: sx + hw, y2: sy + hh };
          if (overlaps(b)) continue;
          let c = rotPen;
          if (rotPads.length) {
            for (let k = 0; k < rotPads.length; k++) {
              const rp = rotPads[k];
              const px = sx + rp.rx, py = sy + rp.ry;
              let minD = Infinity;
              for (let t = 0; t < rp.targets.length; t++) {
                const d = Math.hypot(rp.targets[t][0] - px, rp.targets[t][1] - py);
                if (d < minD) minD = d;
              }
              c += minD;
            }
          } else {
            c += Math.hypot(sx - board.width / 2, sy - board.height / 2) * 0.1;
          }
          if (ko) {
            const ax = sx + rkx, ay = sy + rky;
            const edgeDist = Math.min(ax, board.width - ax, ay, board.height - ay);
            c += edgeDist * 0.45;
          }
          if (c < bestCost) { bestCost = c; best = { ...part, x: sx, y: sy, rot }; }
        }
      }
    }
    // 자리가 없으면 보드 밖 오른쪽에 겹치지 않게 둔다 (사용자가 보드를 키우도록 DRC가 알려줌)
    const chosen = best ?? { ...part, x: snap(board.width + 10 + hw0), y: snap(overflowY + hh0), rot: 0 };
    if (!best) overflowY += hh0 * 2 + 3;
    placed.push(chosen);
    placedBoxes.push(partBox(chosen));
    registerPlacedPads(chosen);
  }
  const order = new Map(project.parts.map((p, i) => [p.ref, i]));
  placed.sort((a, b) => order.get(a.ref)! - order.get(b.ref)!);
  return { ...project, parts: placed };
}

/** 부품들이 들어가도록 보드 크기 추천 */
export function suggestBoardSize(parts: Part[]): { width: number; height: number } {
  const area = parts.reduce((s, p) => {
    const b = partBox(p);
    return s + (b.x2 - b.x1 + 4) * (b.y2 - b.y1 + 4);
  }, 0);
  const side = Math.max(30, Math.ceil(Math.sqrt(area * 2.2) / 5) * 5);
  let maxW = 0, maxH = 0;
  for (const p of parts) {
    const b = partBox(p);
    maxW = Math.max(maxW, b.x2 - b.x1);
    maxH = Math.max(maxH, b.y2 - b.y1);
  }
  return {
    width: Math.max(side, Math.ceil((maxW + 10) / 5) * 5),
    height: Math.max(side, Math.ceil((maxH + 10) / 5) * 5),
  };
}

/** 기존 부품·나사 구멍과 겹치지 않는 가장 가까운 격자 위치 찾기 (부품 복제·추가용) */
export function findFreeSpot(project: Project, part: Part, preferred?: { x: number; y: number }): { x: number; y: number } {
  const { board } = project;
  const margin = 2.5;
  const pad = 1.0;
  const holes = mountingHoles(project);
  const existingBoxes = project.parts.map((p) => partBox(p));
  const sample = partBox({ ...part, x: 0, y: 0 });
  const hw = (sample.x2 - sample.x1) / 2;
  const hh = (sample.y2 - sample.y1) / 2;
  const cx = preferred?.x ?? board.width / 2;
  const cy = preferred?.y ?? board.height / 2;

  const overlaps = (b: { x1: number; y1: number; x2: number; y2: number }) =>
    hitsHole(holes, b, 0.5) || existingBoxes.some((a) => !(a.x2 + pad < b.x1 || b.x2 + pad < a.x1 || a.y2 + pad < b.y1 || b.y2 + pad < a.y1));

  const xMin = Math.max(margin + hw, GRID);
  const xMax = board.width - margin - hw;
  const yMin = Math.max(margin + hh, GRID);
  const yMax = board.height - margin - hh;

  let best: { x: number; y: number } | null = null;
  let bestDist = Infinity;
  for (let y = yMin; y <= yMax; y += GRID) {
    const sy = snap(y);
    for (let x = xMin; x <= xMax; x += GRID) {
      const sx = snap(x);
      const b = { x1: sx - hw, y1: sy - hh, x2: sx + hw, y2: sy + hh };
      if (overlaps(b)) continue;
      const d = Math.hypot(sx - cx, sy - cy);
      if (d < bestDist) { bestDist = d; best = { x: sx, y: sy }; }
    }
  }
  return best ?? { x: snap(Math.min(board.width - margin, Math.max(margin, cx + GRID * 3))), y: snap(Math.min(board.height - margin, Math.max(margin, cy + GRID * 3))) };
}

