import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { useT } from '../i18n';
import { partName } from '../lib/library.i18n';
import { usePinchZoom } from './usePinchZoom';
import { useRefitOnShow } from './useRefitOnShow';
import { getDef, partBox, placedPads, rotatePoint, resolvePin, type PlacedPad } from '../lib/library';
import { netConnections, snap } from '../lib/geometry';
import { textStrokes, textWidth } from '../lib/font';
import { customSilkTextStrokes, partPinSilkLabels, refLabelPosForPart } from '../lib/gerber';
import { keepoutRects } from '../lib/features';
import { PITCH, VIA_D, VIA_DRILL, netTrackWidth, simplify } from '../lib/router';
import { connectPins } from '../lib/connect';
import { clearanceViolations, type DrcIssue } from '../lib/drc';
import type { Layer, Track, Via } from '../types';
import PinMenu from './PinMenu';
import { MountingHoles, PourLayer } from './PourLayer';
import CanvasHud from './CanvasHud';
import Icon from './Icon';

type Drag =
  | { kind: 'part'; ref: string; dx: number; dy: number; x: number; y: number }
  | { kind: 'parts'; anchorRef: string; sx: number; sy: number; dx: number; dy: number; origins: Record<string, { x: number; y: number }> }
  | { kind: 'text'; id: string; dx: number; dy: number; x: number; y: number }
  | { kind: 'marquee'; x1: number; y1: number; x2: number; y2: number; additive: boolean }
  | { kind: 'pan'; sx: number; sy: number; vx: number; vy: number }
  | { kind: 'wire'; from: PlacedPad; x: number; y: number; sx: number; sy: number }
  | { kind: 'resize'; edge: 'e' | 's' | 'se'; w: number; h: number };

interface TraceSession {
  startPad: PlacedPad;
  segments: { layer: Layer; points: [number, number][] }[];
  vias: [number, number][];
}

interface RulerMeasure {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** true이면 첫 클릭 후 두 번째 클릭 대기 중 */
  active: boolean;
}

/** 패드를 놓을 때 인정하는 거리 (mm, 패드 크기에 더함) */
const PAD_SNAP = 0.8;
/** 이만큼(화면 px) 안 움직이고 떼면 탭으로 본다 */
const TAP_PX = 8;

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** 45° 대각선 + 직각 2세그먼트 경로 생성 (from 제외, 도착점 포함) */
function build45Path(from: [number, number], to: [number, number]): [number, number][] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  if (Math.hypot(dx, dy) < 0.01) return [];
  const adx = Math.abs(dx), ady = Math.abs(dy);
  if (adx < 0.01 || ady < 0.01 || Math.abs(adx - ady) < 0.01) {
    return [[round3(to[0]), round3(to[1])]];
  }
  const diag = Math.min(adx, ady);
  const mid: [number, number] = [
    round3(from[0] + Math.sign(dx) * diag),
    round3(from[1] + Math.sign(dy) * diag),
  ];
  return [mid, [round3(to[0]), round3(to[1])]];
}

export default function PcbCanvas({ issues = [] }: { issues?: DrcIssue[] }) {
  const project = useStore((s) => s.project);
  const selected = useStore((s) => s.selected);
  const selectedRefs = useStore((s) => s.selectedRefs);
  const hoverNet = useStore((s) => s.highlightNet);
  const view = useStore((s) => s.view);
  const realSide = useStore((s) => s.realSide);
  const tool = useStore((s) => s.tool);
  const traceLayer = useStore((s) => s.traceLayer);
  const show = useStore((s) => s.showLayer);
  const lastRoute = useStore((s) => s.lastRoute);
  const locateReq = useStore((s) => s.locateReq);
  const {
    select, toggleSelect, setSelection, setHighlightNet, movePart, moveParts,
    nudgeParts, rotatePart, toggleLockPart, duplicatePart, deleteParts, alignParts,
    toggleRealSide, setBoard, setTool, toggleRuler, toggleTraceTool, toggleTraceLayer,
    deleteTrackAt, updateSilkText, deleteSilkText,
    connectSchPins, disconnectSchPin,
  } = useStore.getState();

  const svgRef = useRef<SVGSVGElement>(null);
  const tr = useT();
  const [vb, setVb] = useState({ x: -10, y: -10, w: 80, h: 60 });
  const [baseW, setBaseW] = useState(80);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; pad: PlacedPad } | null>(null);
  const [ruler, setRuler] = useState<RulerMeasure | null>(null);
  const [rulerHover, setRulerHover] = useState<{ x: number; y: number; snapped: boolean } | null>(null);
  const [traceSession, setTraceSession] = useState<TraceSession | null>(null);
  const [traceCursor, setTraceCursor] = useState<{ x: number; y: number; pad: PlacedPad | null } | null>(null);
  const [pulseRef, setPulseRef] = useState<string | null>(null);
  const vbRef = useRef(vb);
  vbRef.current = vb;
  const animRef = useRef<number>(0);
  const rulerDownPx = useRef<{ x: number; y: number } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const { board } = project;
  const real = view === 'real';
  const realBack = real && realSide === 'bottom';
  const isRuler = !real && tool === 'ruler';
  const isTrace = !real && tool === 'trace';

  const cancelAnim = useCallback(() => {
    if (animRef.current) { cancelAnimationFrame(animRef.current); animRef.current = 0; }
  }, []);
  useEffect(() => cancelAnim, [cancelAnim]);

  // 측정 자 모드를 끄면 표시 정리
  useEffect(() => {
    if (!isRuler) { setRuler(null); setRulerHover(null); }
  }, [isRuler]);
  const activeTrace = isTrace ? traceSession : null;
  const activeTraceCursor = isTrace ? traceCursor : null;

  // 보드 크기가 바뀌면 화면에 맞추기 (숨겨진 0 크기 상태에서는 건너뜀)
  const fit = useCallback(() => {
    cancelAnim();
    const el = svgRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    const pad = 8;
    const bw = board.width + pad * 2, bh = board.height + pad * 2;
    const aspect = r.width / r.height;
    const w = Math.max(bw, bh * aspect), h = w / aspect;
    setBaseW(w);
    setVb({ x: board.width / 2 - w / 2, y: board.height / 2 - h / 2, w, h });
  }, [board.width, board.height, cancelAnim]);
  const fitTick = useStore((s) => s.fitTick);
  useEffect(fit, [fit, fitTick]);
  useRefitOnShow(svgRef, fit);

  // Locate 요청: 선택 부품 중심으로 부드럽게 뷰포트 이동 + 펄스 강조
  const lastLocateTick = useRef(0);
  useEffect(() => {
    if (!locateReq || locateReq.tick === lastLocateTick.current) return;
    const part = project.parts.find((p) => p.ref === locateReq.ref);
    if (!part) return;
    const el = svgRef.current;
    if (!el || el.getBoundingClientRect().width < 10) return;
    lastLocateTick.current = locateReq.tick;
    const box = partBox(part);
    const px = (box.x1 + box.x2) / 2;
    const cx = realBack ? board.width - px : px;
    const cy = (box.y1 + box.y2) / 2;
    const start = vbRef.current;
    const aspect = start.w / Math.max(1, start.h);
    const partSpan = Math.max(box.x2 - box.x1, box.y2 - box.y1);
    const targetW = Math.min(start.w, Math.max(32, partSpan * 4.5));
    const targetH = targetW / aspect;
    const target = { x: cx - targetW / 2, y: cy - targetH / 2, w: targetW, h: targetH };
    cancelAnim();
    const t0 = performance.now();
    const dur = 220;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      setVb({
        x: start.x + (target.x - start.x) * e,
        y: start.y + (target.y - start.y) * e,
        w: start.w + (target.w - start.w) * e,
        h: start.h + (target.h - start.h) * e,
      });
      if (k < 1) animRef.current = requestAnimationFrame(step);
      else animRef.current = 0;
    };
    animRef.current = requestAnimationFrame(step);
    setPulseRef(part.ref);
    const tid = setTimeout(() => setPulseRef((cur) => (cur === part.ref ? null : cur)), 950);
    return () => clearTimeout(tid);
  }, [locateReq, project.parts, board.width, realBack, cancelAnim]);

  const zoomBy = useCallback((factor: number) => {
    cancelAnim();
    setVb((v) => {
      const cx = v.x + v.w / 2, cy = v.y + v.h / 2;
      const w = Math.min(500, Math.max(8, v.w * factor));
      const f = w / v.w;
      const h = v.h * f;
      return { x: cx - w / 2, y: cy - h / 2, w, h };
    });
  }, [cancelAnim]);

  // 드래그 중에는 로컬 좌표만 갱신해 전체 리렌더·DRC·저장 부하를 없애고, 놓을 때 한 번만 커밋
  const displayParts = useMemo(() => {
    if (drag?.kind === 'part') {
      return project.parts.map((p) => (p.ref === drag.ref ? { ...p, x: drag.x, y: drag.y } : p));
    }
    if (drag?.kind === 'parts') {
      return project.parts.map((p) => {
        const orig = drag.origins[p.ref];
        return orig ? { ...p, x: snap(orig.x + drag.dx), y: snap(orig.y + drag.dy) } : p;
      });
    }
    return project.parts;
  }, [project.parts, drag]);

  const displayTexts = useMemo(() => {
    const list = project.texts ?? [];
    if (drag?.kind === 'text') {
      return list.map((item) => (item.id === drag.id ? { ...item, x: drag.x, y: drag.y } : item));
    }
    return list;
  }, [project.texts, drag]);

  const pads = useMemo(() => displayParts.flatMap(placedPads), [displayParts]);

  const padAt = (x: number, y: number, except?: PlacedPad): PlacedPad | null => {
    let best: PlacedPad | null = null;
    let bd = Infinity;
    for (const p of pads) {
      if (except && p.ref === except.ref && p.num === except.num) continue;
      const reach = Math.max(p.aw, p.ah) / 2 + PAD_SNAP;
      const d = Math.hypot(p.ax - x, p.ay - y);
      if (d <= reach && d < bd) { bd = d; best = p; }
    }
    return best;
  };

  const snapTracePoint = (raw: { x: number; y: number }, free: boolean): { x: number; y: number; pad: PlacedPad | null } => {
    const hit = padAt(raw.x, raw.y, activeTrace?.startPad);
    if (hit) return { x: round3(hit.ax), y: round3(hit.ay), pad: hit };
    if (free) return { x: round3(raw.x), y: round3(raw.y), pad: null };
    return { x: round3(Math.round(raw.x / PITCH) * PITCH), y: round3(Math.round(raw.y / PITCH) * PITCH), pad: null };
  };

  const dropVia = () => {
    const st = useStore.getState();
    if (!activeTrace) { st.toggleTraceLayer(); return; }
    const lastSeg = activeTrace.segments[activeTrace.segments.length - 1];
    const lastPt = lastSeg.points[lastSeg.points.length - 1];
    const target: [number, number] = activeTraceCursor ? [activeTraceCursor.x, activeTraceCursor.y] : lastPt;
    const knee = build45Path(lastPt, target);
    const updatedLast = { ...lastSeg, points: [...lastSeg.points, ...knee] };
    const nextLayer: Layer = traceLayer === 'top' ? 'bottom' : 'top';
    setTraceSession({
      ...activeTrace,
      segments: [...activeTrace.segments.slice(0, -1), updatedLast, { layer: nextLayer, points: [target] }],
      vias: [...activeTrace.vias, target],
    });
    st.setTraceLayer(nextLayer);
  };

  const undoTracePoint = () => {
    if (!activeTrace) return;
    const segs = activeTrace.segments;
    const lastSeg = segs[segs.length - 1];
    if (lastSeg.points.length > 1) {
      const updated = { ...lastSeg, points: lastSeg.points.slice(0, -1) };
      setTraceSession({ ...activeTrace, segments: [...segs.slice(0, -1), updated] });
      return;
    }
    if (segs.length > 1) {
      const prevSeg = segs[segs.length - 2];
      setTraceSession({
        ...activeTrace,
        segments: segs.slice(0, -1),
        vias: activeTrace.vias.slice(0, -1),
      });
      useStore.getState().setTraceLayer(prevSeg.layer);
      return;
    }
    setTraceSession(null);
  };

  const handleTracePadClick = (pad: PlacedPad) => {
    if (!activeTrace) {
      setTraceSession({
        startPad: pad,
        segments: [{ layer: traceLayer, points: [[round3(pad.ax), round3(pad.ay)]] }],
        vias: [],
      });
      return;
    }
    if (pad.ref === activeTrace.startPad.ref && pad.num === activeTrace.startPad.num) {
      setTraceSession(null);
      return;
    }
    const res = connectPins(
      project,
      { ref: activeTrace.startPad.ref, name: activeTrace.startPad.pin },
      { ref: pad.ref, name: pad.pin },
    );
    if (!res.ok && res.reason === 'short') {
      useStore.getState().notify(tr('toast.wireShort', { a: res.a!, b: res.b! }));
      setTraceSession(null);
      return;
    }
    const netName = res.ok ? res.net : (res.a ?? '');
    if (!netName) { setTraceSession(null); return; }
    const nextNets = res.ok ? res.project.nets : undefined;
    const mergedFrom = res.ok ? res.merged : undefined;
    const netObj = (nextNets ?? project.nets).find((n) => n.name === netName) ?? { name: netName };
    const width = netTrackWidth(netObj);

    const lastSeg = activeTrace.segments[activeTrace.segments.length - 1];
    const lastPt = lastSeg.points[lastSeg.points.length - 1];
    const endPt: [number, number] = [round3(pad.ax), round3(pad.ay)];
    const finalSegs = [
      ...activeTrace.segments.slice(0, -1),
      { ...lastSeg, points: [...lastSeg.points, ...build45Path(lastPt, endPt)] },
    ];
    const tracks: Track[] = [];
    for (const seg of finalSegs) {
      const pts = simplify(seg.points);
      if (pts.length >= 2) tracks.push({ net: netName, layer: seg.layer, width, points: pts });
    }
    const vias: Via[] = activeTrace.vias.map(([x, y]) => ({ net: netName, x, y }));
    useStore.getState().addManualRoute(tracks, vias, nextNets, mergedFrom);
    setTraceSession(null);
  };

  // 키보드 단축키 (모달이 열려 있거나 캔버스가 숨겨져 있으면 무시, Ctrl/Cmd+R 등 브라우저 단축키 보존)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('.modal-bg')) return;
      const el = svgRef.current;
      if (!el || el.getBoundingClientRect().width < 10) return;
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        if (project.parts.length) { e.preventDefault(); setSelection(project.parts.map((p) => p.ref)); }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        if (selected) { e.preventDefault(); duplicatePart(selected); }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (activeTrace) { setTraceSession(null); return; }
        if (tool === 'trace') { setTool('select'); return; }
        if (ruler) { setRuler(null); return; }
        if (tool === 'ruler') { setTool('select'); return; }
        setDrag(null); select(null); return;
      }
      if (!real && (e.key === 'w' || e.key === 'W')) { toggleTraceTool(); return; }
      if (isTrace && (e.key === 'v' || e.key === 'V')) { dropVia(); return; }
      if (isTrace && e.key === 'Backspace' && activeTrace) { e.preventDefault(); undoTracePoint(); return; }
      if (!real && (e.key === 'm' || e.key === 'M')) { toggleRuler(); return; }
      if (e.key === 'f' || e.key === 'F' || e.key === '0') { fit(); return; }
      if (e.key === '=' || e.key === '+') { zoomBy(0.8); return; }
      if (e.key === '-') { zoomBy(1.25); return; }
      const refs = selectedRefs.length ? selectedRefs : (selected ? [selected] : []);
      if (!refs.length) return;
      const step = e.shiftKey ? 4 : 1;
      if (e.key === 'ArrowLeft') { e.preventDefault(); nudgeParts(refs, realBack ? step : -step, 0); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); nudgeParts(refs, realBack ? -step : step, 0); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); nudgeParts(refs, 0, -step); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); nudgeParts(refs, 0, step); return; }
      if ((e.key === 'r' || e.key === 'R') && refs.length === 1) rotatePart(refs[0]);
      if (e.key === 'Delete' || e.key === 'Backspace') deleteParts(refs);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, selectedRefs, project.parts, real, realBack, tool, isTrace, activeTrace, activeTraceCursor, traceLayer, ruler, rotatePart, duplicatePart, deleteParts, nudgeParts, select, setSelection, setTool, toggleRuler, toggleTraceTool, fit, zoomBy]); // eslint-disable-line react-hooks/exhaustive-deps

  const toSvg = (e: { clientX: number; clientY: number }) => {
    const el = svgRef.current;
    const ctm = el?.getScreenCTM();
    if (!el || !ctm) return { x: 0, y: 0 };
    const pt = el.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  };
  const toBoard = (e: { clientX: number; clientY: number }) => {
    const p = toSvg(e);
    return realBack ? { x: board.width - p.x, y: p.y } : p;
  };
  const pinch = usePinchZoom(toSvg, setVb, () => { cancelAnim(); setDrag(null); });

  const onWheel = (e: React.WheelEvent) => {
    cancelAnim();
    setMenu(null);
    const p = toSvg(e);
    const k = Math.exp(e.deltaY * 0.0015);
    setVb((v) => {
      const w = Math.min(500, Math.max(8, v.w * k));
      const f = w / v.w;
      return { x: p.x - (p.x - v.x) * f, y: p.y - (p.y - v.y) * f, w, h: v.h * f };
    });
  };

  /** 측정 자 스냅: 패드 중심 → 보드 꼭짓점 → 0.5mm 격자 (Alt 누르면 자유 측정) */
  const snapRulerPoint = (raw: { x: number; y: number }, free: boolean): { x: number; y: number; snapped: boolean } => {
    if (free) return { x: Math.round(raw.x * 100) / 100, y: Math.round(raw.y * 100) / 100, snapped: false };
    let best: { x: number; y: number } | null = null;
    let bd = 1.1;
    for (const pad of pads) {
      const d = Math.hypot(pad.ax - raw.x, pad.ay - raw.y);
      if (d < bd) { bd = d; best = { x: pad.ax, y: pad.ay }; }
    }
    if (best) return { x: Math.round(best.x * 100) / 100, y: Math.round(best.y * 100) / 100, snapped: true };
    const corners: [number, number][] = [[0, 0], [board.width, 0], [0, board.height], [board.width, board.height]];
    for (const [cx, cy] of corners) {
      if (Math.hypot(cx - raw.x, cy - raw.y) < 1.0) return { x: cx, y: cy, snapped: true };
    }
    return { x: Math.round(raw.x * 2) / 2, y: Math.round(raw.y * 2) / 2, snapped: false };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (isRuler && !drag) {
      const sp = snapRulerPoint(toBoard(e), e.altKey);
      setRulerHover(sp);
      if (ruler?.active) setRuler((r) => (r ? { ...r, x2: sp.x, y2: sp.y } : null));
      return;
    }
    if (isTrace && !drag) {
      setTraceCursor(snapTracePoint(toBoard(e), e.altKey));
      return;
    }
    if (!drag) return;
    if (drag.kind === 'resize') {
      const p = toBoard(e);
      const step = e.shiftKey ? 5 : 1;
      const clampDim = (v: number) => Math.min(200, Math.max(10, Math.round(v / step) * step));
      const nw = drag.edge === 's' ? drag.w : clampDim(p.x);
      const nh = drag.edge === 'e' ? drag.h : clampDim(p.y);
      if (nw !== drag.w || nh !== drag.h) setDrag({ ...drag, w: nw, h: nh });
      return;
    }
    if (drag.kind === 'text') {
      const p = toBoard(e);
      const nx = Math.round((p.x - drag.dx) * 4) / 4;
      const ny = Math.round((p.y - drag.dy) * 4) / 4;
      if (nx !== drag.x || ny !== drag.y) setDrag({ ...drag, x: nx, y: ny });
      return;
    }
    if (drag.kind === 'marquee') {
      const p = toBoard(e);
      setDrag({ ...drag, x2: p.x, y2: p.y });
      return;
    }
    if (drag.kind === 'wire') {
      const p = toBoard(e);
      setDrag({ ...drag, x: p.x, y: p.y });
      return;
    }
    if (drag.kind === 'pan') {
      const r = svgRef.current!.getBoundingClientRect();
      const scale = Math.max(vb.w / Math.max(1, r.width), vb.h / Math.max(1, r.height));
      setVb((v) => ({ ...v, x: drag.vx - (e.clientX - drag.sx) * scale, y: drag.vy - (e.clientY - drag.sy) * scale }));
    } else if (drag.kind === 'parts') {
      const p = toBoard(e);
      const anchorOrig = drag.origins[drag.anchorRef];
      if (!anchorOrig) return;
      const nx = snap(anchorOrig.x + (p.x - drag.sx));
      const ny = snap(anchorOrig.y + (p.y - drag.sy));
      const ndx = nx - anchorOrig.x;
      const ndy = ny - anchorOrig.y;
      if (ndx !== drag.dx || ndy !== drag.dy) setDrag({ ...drag, dx: ndx, dy: ndy });
    } else {
      const p = toBoard(e);
      const nx = snap(p.x - drag.dx), ny = snap(p.y - drag.dy);
      if (nx !== drag.x || ny !== drag.y) setDrag({ ...drag, x: nx, y: ny });
    }
  };

  const wireTarget = drag?.kind === 'wire' ? padAt(drag.x, drag.y, drag.from) : null;

  const onPointerUp = (e: React.PointerEvent) => {
    if (isRuler && ruler?.active && rulerDownPx.current) {
      const movedPx = Math.hypot(e.clientX - rulerDownPx.current.x, e.clientY - rulerDownPx.current.y);
      rulerDownPx.current = null;
      // 드래그로 뗐으면 즉시 측정 완료, 단순 클릭이었으면 두 번째 클릭까지 active 유지
      if (movedPx >= 6) {
        const sp = snapRulerPoint(toBoard(e), e.altKey);
        setRuler({ ...ruler, x2: sp.x, y2: sp.y, active: false });
      }
      return;
    }
    if (drag?.kind === 'resize') {
      if (drag.w !== board.width || drag.h !== board.height) setBoard(drag.w, drag.h);
    } else if (drag?.kind === 'text') {
      const orig = (project.texts ?? []).find((tx) => tx.id === drag.id);
      if (orig && (orig.x !== drag.x || orig.y !== drag.y)) updateSilkText(drag.id, { x: drag.x, y: drag.y }, true);
    } else if (drag?.kind === 'marquee') {
      const x1 = Math.min(drag.x1, drag.x2), x2 = Math.max(drag.x1, drag.x2);
      const y1 = Math.min(drag.y1, drag.y2), y2 = Math.max(drag.y1, drag.y2);
      const hit = project.parts
        .filter((part) => {
          const b = partBox(part);
          return b.x2 >= x1 && b.x1 <= x2 && b.y2 >= y1 && b.y1 <= y2;
        })
        .map((p) => p.ref);
      setSelection(drag.additive ? [...selectedRefs, ...hit] : hit);
    } else if (drag?.kind === 'wire') {
      const t = padAt(drag.x, drag.y, drag.from);
      if (t) connectSchPins({ ref: drag.from.ref, name: drag.from.pin }, { ref: t.ref, name: t.pin });
      // 끌지 않고 눌렀다 떼면(탭) 패드 메뉴 — 터치 화면에서 연결 끊기
      else if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < TAP_PX) setMenu({ x: e.clientX, y: e.clientY, pad: drag.from });
    } else if (drag?.kind === 'parts') {
      if (drag.dx !== 0 || drag.dy !== 0) {
        const positions: Record<string, { x: number; y: number }> = {};
        for (const [ref, orig] of Object.entries(drag.origins)) {
          positions[ref] = { x: snap(orig.x + drag.dx), y: snap(orig.y + drag.dy) };
        }
        moveParts(positions, true);
      }
    } else if (drag?.kind === 'part') {
      const orig = project.parts.find((p) => p.ref === drag.ref);
      if (orig && (orig.x !== drag.x || orig.y !== drag.y)) movePart(drag.ref, drag.x, drag.y, true);
    } else if (drag?.kind === 'pan') {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) select(null);
    }
    setDrag(null);
  };
  const cancelDrag = () => setDrag(null);

  const pinNet = useMemo(() => {
    const m = new Map<string, string>();
    for (const n of project.nets) for (const pin of n.pins) for (const pad of resolvePin(displayParts, pin)) m.set(`${pad.ref}.${pad.num}`, n.name);
    return m;
  }, [project.nets, displayParts]);

  // DRC 시각 강조: 겹침·보드 밖·구멍 충돌 부품 + 구리 간격 위반 좌표
  const errorRefs = useMemo(() => {
    const set = new Set<string>();
    for (const it of issues) {
      if (it.level === 'error' && it.refs) for (const r of it.refs) set.add(r);
    }
    return set;
  }, [issues]);
  const clearDots = useMemo(() => {
    if (real || !issues.some((i) => i.code === 'clearance')) return [];
    return clearanceViolations(project).slice(0, 30);
  }, [real, issues, project]);

  const keepouts = useMemo(
    () => keepoutRects({ ...project, parts: displayParts }),
    [project, displayParts],
  );

  // 부품 실크스크린·참조명·커넥터 핀 라벨·값 위치 사전 계산 (팬·줌·호버마다 O(N^2) 재계산 방지)
  const partRender = useMemo(() => displayParts.map((part) => {
    const def = getDef(part.type);
    const box = partBox(part);
    const lp = refLabelPosForPart(part, board);
    const refStrokes = textStrokes(part.ref, lp.x, lp.y, lp.h).map((st) => st.map((q) => q.join(',')).join(' '));
    const pinLabelStrokes = partPinSilkLabels(part, board).flatMap((pl) =>
      textStrokes(pl.text, pl.x, pl.y, pl.h).map((st) => st.map((q) => q.join(',')).join(' ')),
    );
    const silk = (def?.footprint.silk ?? []).map((s) => {
      if (s.kind === 'line') {
        const [x1, y1] = rotatePoint(s.x1, s.y1, part.rot);
        const [x2, y2] = rotatePoint(s.x2, s.y2, part.rot);
        return { kind: 'line' as const, x1: part.x + x1, y1: part.y + y1, x2: part.x + x2, y2: part.y + y2 };
      }
      const [cx, cy] = rotatePoint(s.x, s.y, part.rot);
      return { kind: 'circle' as const, cx: part.x + cx, cy: part.y + cy, r: s.r };
    });
    // 값(value)은 패드·드릴 구멍과 겹치지 않도록 부품 바깥쪽(참조명 반대편)에 배치
    const refAbove = lp.y < box.y1;
    const valY = refAbove ? box.y2 + 0.95 : box.y1 - 0.85;
    return { part, def, box, refStrokes, pinLabelStrokes, silk, valY };
  }), [displayParts, board]);

  // 래츠네스트: 배선이 없는 넷 + 자동배선 실패 연결
  const ratsnest = useMemo(() => {
    const routedNets = new Set(project.tracks.map((t) => t.net));
    const failed = new Set((lastRoute?.failed ?? []).map((f) => f.net));
    const lines: { net: string; x1: number; y1: number; x2: number; y2: number }[] = [];
    for (const net of project.nets) {
      if (routedNets.has(net.name) && !failed.has(net.name)) continue;
      for (const [a, b] of netConnections(displayParts, net)) lines.push({ net: net.name, x1: a.ax, y1: a.ay, x2: b.ax, y2: b.ay });
    }
    return lines;
  }, [project.nets, project.tracks, displayParts, lastRoute]);

  const colors = real
    ? { board: '#1d6b3c', edge: '#e8d9a8', top: '#2c8a50', bottom: '#2c8a50', pad: '#d9b44a', silk: '#f5f5f0', hole: '#111' }
    : { board: '#0d2b22', edge: '#e5c07b', top: '#d9483b', bottom: '#3b7dd9', pad: '#c8a24a', silk: '#e8e8e8', hole: '#0a0a0a' };

  const minor = 1.27;
  const gridStep = vb.w > 150 ? minor * 4 : minor * 2;
  const selectedSet = useMemo(() => new Set(selectedRefs.length ? selectedRefs : (selected ? [selected] : [])), [selectedRefs, selected]);
  const selectedPart = selectedSet.size === 1 && selected ? project.parts.find((p) => p.ref === selected) : undefined;
  const zoomPct = Math.round((baseW / Math.max(1, vb.w)) * 100);
  const trackLayers: ('top' | 'bottom')[] = real ? [realBack ? 'bottom' : 'top'] : ['bottom', 'top'];

  return (
    <>
    <svg
      ref={svgRef}
      className={`pcb-canvas ${isRuler ? 'ruler-mode' : ''} ${isTrace ? 'trace-mode' : ''}`}
      viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
      onWheel={onWheel}
      {...pinch}
      onPointerDown={(e) => {
        cancelAnim();
        if (isRuler && e.button === 0) {
          setMenu(null);
          const sp = snapRulerPoint(toBoard(e), e.altKey);
          if (ruler?.active) {
            setRuler({ ...ruler, x2: sp.x, y2: sp.y, active: false });
            rulerDownPx.current = null;
          } else {
            setRuler({ x1: sp.x, y1: sp.y, x2: sp.x, y2: sp.y, active: true });
            rulerDownPx.current = { x: e.clientX, y: e.clientY };
          }
          return;
        }
        if (isTrace && e.button === 0) {
          setMenu(null);
          const sp = snapTracePoint(toBoard(e), e.altKey);
          if (sp.pad) {
            handleTracePadClick(sp.pad);
          } else if (traceSession) {
            const lastSeg = traceSession.segments[traceSession.segments.length - 1];
            const lastPt = lastSeg.points[lastSeg.points.length - 1];
            const knee = build45Path(lastPt, [sp.x, sp.y]);
            if (knee.length) {
              const updatedLast = { ...lastSeg, points: [...lastSeg.points, ...knee] };
              setTraceSession({
                ...traceSession,
                segments: [...traceSession.segments.slice(0, -1), updatedLast],
              });
            }
          }
          return;
        }
        if (e.button !== 0 && e.button !== 1) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        setMenu(null);
        if (!real && e.button === 0 && e.shiftKey) {
          const p = toBoard(e);
          setDrag({ kind: 'marquee', x1: p.x, y1: p.y, x2: p.x, y2: p.y, additive: selectedSet.size > 0 });
          return;
        }
        setDrag({ kind: 'pan', sx: e.clientX, sy: e.clientY, vx: vb.x, vy: vb.y });
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancelDrag}
      onLostPointerCapture={cancelDrag}
      onDoubleClick={fit}
    >
      <defs>
        <pattern id="grid" width={gridStep} height={gridStep} patternUnits="userSpaceOnUse">
          <circle cx={0} cy={0} r={0.08} fill="#ffffff22" />
        </pattern>
        <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0.4" dy="0.6" stdDeviation="0.6" floodOpacity="0.5" />
        </filter>
      </defs>

      <g transform={realBack ? `translate(${board.width} 0) scale(-1 1)` : undefined}>
      {/* 보드 */}
      <rect x={0} y={0} width={board.width} height={board.height} rx={real ? 1 : 0} fill={colors.board} stroke={colors.edge} strokeWidth={0.2} filter={real ? 'url(#shadow)' : undefined} />
      {!real && <rect x={0} y={0} width={board.width} height={board.height} fill="url(#grid)" pointerEvents="none" />}

      {/* GND 구리 채우기 (실물 보기에서는 보고 있는 면만 렌더링) */}
      {trackLayers.map((layer) => {
        if (!show[layer]) return null;
        const opacity = real ? 0.6 : layer === 'top' ? 0.26 : 0.22;
        return <PourLayer key={`pour-${layer}`} project={project} side={layer} color={real ? '#2f9a5a' : colors[layer]} opacity={opacity} />;
      })}

      {/* 배선 (Alt+클릭으로 개별 세그먼트 삭제) */}
      {trackLayers.map((layer) =>
        show[layer] && project.tracks.map((t, idx) => ({ t, idx })).filter(({ t }) => t.layer === layer).map(({ t, idx }) => (
          <polyline
            key={`${layer}-${idx}`}
            points={t.points.map((p) => p.join(',')).join(' ')}
            fill="none"
            stroke={colors[layer]}
            strokeOpacity={real ? (hoverNet && hoverNet !== t.net ? 0.45 : 1) : hoverNet && hoverNet !== t.net ? 0.25 : layer === 'bottom' ? 0.75 : 0.9}
            strokeWidth={t.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="stroke"
            onPointerDown={(e) => {
              if (!real && e.button === 0 && e.altKey) {
                e.stopPropagation();
                deleteTrackAt(idx);
              }
            }}
            onPointerEnter={() => setHighlightNet(t.net)}
            onPointerLeave={() => setHighlightNet(null)}
          >
            <title>{tr('canvas.trackTitle', { net: t.net, layer: tr(layer === 'top' ? 'tb.top' : 'tb.bottom') })}</title>
          </polyline>
        )),
      )}
      {project.vias.map((v, i) => (
        <g key={`via${i}`}>
          <circle cx={v.x} cy={v.y} r={VIA_D / 2} fill={real ? colors.top : '#bbb'} />
          <circle cx={v.x} cy={v.y} r={VIA_DRILL / 2} fill={colors.hole} />
        </g>
      ))}

      <MountingHoles project={project} hole={colors.hole} real={real} label={tr('canvas.hole')} />

      {/* 무선 안테나 금지 구역 (편집 보기에서 표시) */}
      {!real && keepouts.map((k, i) => (
        <g key={`ko${i}`} pointerEvents="none">
          <rect
            x={k.x1}
            y={k.y1}
            width={k.x2 - k.x1}
            height={k.y2 - k.y1}
            fill="#f59e0b"
            fillOpacity={0.12}
            stroke="#f59e0b"
            strokeOpacity={0.75}
            strokeWidth={0.2}
            strokeDasharray="0.9 0.6"
          >
            <title>{tr('canvas.antennaKeepout')}</title>
          </rect>
          <text
            x={(k.x1 + k.x2) / 2}
            y={(k.y1 + k.y2) / 2}
            className="keepout-label"
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={1.4}
          >
            ANTENNA KEEPOUT
          </text>
        </g>
      ))}

      {/* 부품 (실물 뒷면에서는 앞면 실크스크린을 감춤) */}
      {partRender.map(({ part, def, box, refStrokes, pinLabelStrokes, silk, valY }) => {
        const isSel = selectedSet.has(part.ref);
        const hasErr = !real && errorRefs.has(part.ref);
        return (
          <g
            key={part.ref}
            className="part"
            onPointerDown={(e) => {
              if (isRuler || isTrace) return;
              e.stopPropagation();
              if (e.button !== 0) return;
              if (!real && e.shiftKey) {
                toggleSelect(part.ref);
                return;
              }
              const p = toBoard(e);
              // 이미 다중 선택된 부품 중 하나를 끌면 선택된 잠금 해제 부품 전체를 함께 이동
              if (!real && selectedSet.size > 1 && selectedSet.has(part.ref)) {
                const origins: Record<string, { x: number; y: number }> = {};
                for (const pt of project.parts) {
                  if (selectedSet.has(pt.ref) && !pt.locked) origins[pt.ref] = { x: pt.x, y: pt.y };
                }
                const anchorRef = origins[part.ref] ? part.ref : Object.keys(origins)[0];
                if (!anchorRef) return;
                e.currentTarget.setPointerCapture?.(e.pointerId);
                setDrag({ kind: 'parts', anchorRef, sx: p.x, sy: p.y, dx: 0, dy: 0, origins });
                return;
              }
              select(part.ref);
              if (part.locked) return;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              setDrag({ kind: 'part', ref: part.ref, dx: p.x - part.x, dy: p.y - part.y, x: part.x, y: part.y });
            }}
            onDoubleClick={(e) => {
              if (isRuler || isTrace) return;
              e.stopPropagation();
              if (!part.locked) rotatePart(part.ref);
            }}
          >
            {pulseRef === part.ref && (
              <rect
                className="locate-ring"
                x={box.x1 - 1.2}
                y={box.y1 - 1.2}
                width={box.x2 - box.x1 + 2.4}
                height={box.y2 - box.y1 + 2.4}
                rx={0.8}
                fill="none"
                stroke="#ff9e29"
                strokeWidth={0.35}
                pointerEvents="none"
              />
            )}
            <rect x={box.x1} y={box.y1} width={box.x2 - box.x1} height={box.y2 - box.y1}
              fill={isSel ? 'rgba(255,158,41,0.12)' : hasErr ? 'rgba(230,115,127,0.14)' : 'transparent'}
              stroke={isSel ? '#ff9e29' : hasErr ? '#e6737f' : !real && part.locked ? '#38bdf8' : 'none'}
              strokeWidth={hasErr ? 0.28 : 0.22}
              strokeDasharray={isSel || hasErr ? '0.6 0.4' : !real && part.locked ? '0.35 0.35' : undefined} />
            {show.silk && !realBack && silk.map((s, i) => (
              s.kind === 'line'
                ? <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={colors.silk} strokeWidth={0.15} strokeLinecap="round" />
                : <circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill="none" stroke={colors.silk} strokeWidth={0.15} />
            ))}
            {show.silk && !realBack && refStrokes.map((pts, i) => (
              <polyline key={`t${i}`} points={pts} fill="none" stroke={colors.silk} strokeWidth={0.15} strokeLinecap="round" strokeLinejoin="round" />
            ))}
            {show.silk && !realBack && pinLabelStrokes.map((pts, i) => (
              <polyline key={`p${i}`} points={pts} fill="none" stroke={colors.silk} strokeWidth={0.13} strokeLinecap="round" strokeLinejoin="round" />
            ))}
            {!real && part.value && (
              <text x={part.x} y={valY} className="part-value" textAnchor="middle" dominantBaseline="middle" fontSize={0.95}>
                {part.value}
              </text>
            )}
            <title>{tr('canvas.partTitle', { ref: part.ref, name: def ? partName(def) : part.type, value: part.value })}</title>
          </g>
        );
      })}

      {/* 사용자 커스텀 실크스크린 텍스트 (편집 보기에서 드래그 이동, Alt+클릭 삭제) */}
      {show.silk && displayTexts.map((item) => {
        const isBot = item.layer === 'bottom';
        if (real && ((realBack && !isBot) || (!realBack && isBot))) return null;
        const sz = item.size ?? 1.5;
        const tw = Math.max(2, textWidth(item.text, sz));
        const strokes = customSilkTextStrokes(item);
        const col = real ? colors.silk : isBot ? '#93c5fd' : colors.silk;
        return (
          <g
            key={item.id}
            className={!real && !isRuler && !isTrace ? 'silk-custom-text' : undefined}
            onPointerDown={(e) => {
              if (real || isRuler || isTrace) return;
              e.stopPropagation();
              if (e.button !== 0) return;
              if (e.altKey) { deleteSilkText(item.id); return; }
              const p = toBoard(e);
              e.currentTarget.setPointerCapture?.(e.pointerId);
              setDrag({ kind: 'text', id: item.id, dx: p.x - item.x, dy: p.y - item.y, x: item.x, y: item.y });
            }}
          >
            {!real && (
              <rect
                x={item.x - 0.35}
                y={item.y - 0.35}
                width={tw + 0.7}
                height={sz + 0.7}
                fill="transparent"
                stroke={drag?.kind === 'text' && drag.id === item.id ? '#ff9e29' : 'none'}
                strokeWidth={0.14}
                strokeDasharray="0.4 0.3"
              />
            )}
            {strokes.map((st, idx) => (
              <polyline
                key={idx}
                points={st.map((pt) => pt.join(',')).join(' ')}
                fill="none"
                stroke={col}
                strokeWidth={0.16}
                strokeLinecap="round"
                strokeLinejoin="round"
                pointerEvents="none"
              />
            ))}
            <title>{item.text} ({tr(isBot ? 'order.textBottom' : 'order.textTop')})</title>
          </g>
        );
      })}

      {/* 패드 (부품 위에 그려서 잘 보이게) */}
      {pads.map((p) => {
        const net = pinNet.get(`${p.ref}.${p.num}`);
        const dim = !real && hoverNet && net !== hoverNet;
        const isTraceStart = isTrace && traceSession?.startPad.ref === p.ref && traceSession?.startPad.num === p.num;
        const isTraceTarget = isTrace && traceCursor?.pad?.ref === p.ref && traceCursor?.pad?.num === p.num;
        const on = isTraceStart || isTraceTarget || (wireTarget && wireTarget.ref === p.ref && wireTarget.num === p.num) || (drag?.kind === 'wire' && drag.from.ref === p.ref && drag.from.num === p.num);
        const fill = dim ? '#6b5a2c' : on || (hoverNet && net === hoverNet) ? '#ffe28a' : colors.pad;
        return (
          <g
            key={`${p.ref}.${p.num}`}
            className="pcb-pad"
            onPointerDown={(e) => {
              if (isRuler) return;
              if (isTrace) {
                e.stopPropagation();
                if (e.button === 0) handleTracePadClick(p);
                return;
              }
              e.stopPropagation();
              if (e.button !== 0) return;
              if (e.altKey) { disconnectSchPin({ ref: p.ref, name: p.pin }); return; }
              e.currentTarget.setPointerCapture?.(e.pointerId);
              setMenu(null);
              setDrag({ kind: 'wire', from: p, x: p.ax, y: p.ay, sx: e.clientX, sy: e.clientY });
            }}
            onPointerEnter={() => !isRuler && net && setHighlightNet(net)}
            onPointerLeave={() => !isRuler && setHighlightNet(null)}
          >
            <title>{tr('canvas.pinTitle', { pin: `${p.ref}.${p.pin}`, net: net ? ` · ${net}` : '' })}</title>
            {p.shape === 'circle' ? (
              <circle cx={p.ax} cy={p.ay} r={p.aw / 2} fill={fill} />
            ) : (
              <rect x={p.ax - p.aw / 2} y={p.ay - p.ah / 2} width={p.aw} height={p.ah} rx={p.shape === 'oval' ? Math.min(p.aw, p.ah) / 2 : 0.1} fill={fill} />
            )}
            {p.drill > 0 && <circle cx={p.ax} cy={p.ay} r={p.drill / 2} fill={colors.hole} />}
            {!real && vb.w < 70 && (
              <text x={p.ax} y={p.ay} className="pad-label" textAnchor="middle" dominantBaseline="middle" fontSize={Math.min(0.62, 2.2 / Math.max(1, p.pin.length))}>{p.pin}</text>
            )}
          </g>
        );
      })}

      {/* 수동 배선 프리뷰 오버레이 */}
      {isTrace && (traceSession || traceCursor) && (() => {
        const startNet = traceSession ? pinNet.get(`${traceSession.startPad.ref}.${traceSession.startPad.num}`) : undefined;
        const netObj = startNet ? project.nets.find((n) => n.name === startNet) : undefined;
        const previewW = netObj ? netTrackWidth(netObj) : 0.4;
        const lastSeg = traceSession ? traceSession.segments[traceSession.segments.length - 1] : null;
        const lastPt = lastSeg ? lastSeg.points[lastSeg.points.length - 1] : null;
        const livePts = lastPt && traceCursor ? [lastPt, ...build45Path(lastPt, [traceCursor.x, traceCursor.y])] : [];
        return (
          <g className="trace-preview" pointerEvents="none">
            {traceSession?.segments.map((seg, i) => seg.points.length >= 2 && (
              <polyline
                key={`tseg-${i}`}
                points={seg.points.map((pt) => pt.join(',')).join(' ')}
                fill="none"
                stroke={colors[seg.layer]}
                strokeWidth={previewW}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.95}
              />
            ))}
            {livePts.length >= 2 && (
              <polyline
                points={livePts.map((pt) => pt.join(',')).join(' ')}
                fill="none"
                stroke={colors[traceLayer]}
                strokeWidth={previewW}
                strokeDasharray="0.7 0.45"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.85}
              />
            )}
            {traceSession?.vias.map(([vx, vy], i) => (
              <g key={`tvia-${i}`}>
                <circle cx={vx} cy={vy} r={VIA_D / 2} fill="#e5e7eb" />
                <circle cx={vx} cy={vy} r={VIA_DRILL / 2} fill={colors.hole} />
              </g>
            ))}
            {traceCursor && (
              <circle
                cx={traceCursor.x}
                cy={traceCursor.y}
                r={traceCursor.pad ? Math.max(traceCursor.pad.aw, traceCursor.pad.ah) / 2 + 0.35 : Math.max(0.4, vb.w * 0.007)}
                fill="none"
                stroke={traceCursor.pad ? '#ffe28a' : colors[traceLayer]}
                strokeWidth={Math.max(0.16, vb.w * 0.0024)}
              />
            )}
          </g>
        );
      })()}

      {/* 끌고 있는 새 연결 */}
      {drag?.kind === 'wire' && (
        <g pointerEvents="none">
          <line x1={drag.from.ax} y1={drag.from.ay} x2={wireTarget?.ax ?? drag.x} y2={wireTarget?.ay ?? drag.y}
            stroke={wireTarget ? '#ffe28a' : '#ff9e29'} strokeWidth={0.3} strokeDasharray={wireTarget ? undefined : '0.8 0.5'} strokeLinecap="round" />
          {wireTarget && <circle cx={wireTarget.ax} cy={wireTarget.ay} r={Math.max(wireTarget.aw, wireTarget.ah) / 2 + 0.35} fill="none" stroke="#ffe28a" strokeWidth={0.25} />}
        </g>
      )}

      {/* 다중 선택 드래그 박스 (Shift+드래그) */}
      {drag?.kind === 'marquee' && (
        <rect
          x={Math.min(drag.x1, drag.x2)}
          y={Math.min(drag.y1, drag.y2)}
          width={Math.abs(drag.x2 - drag.x1)}
          height={Math.abs(drag.y2 - drag.y1)}
          fill="rgba(255, 158, 41, 0.12)"
          stroke="#ff9e29"
          strokeWidth={Math.max(0.18, vb.w * 0.0025)}
          strokeDasharray="0.9 0.5"
          pointerEvents="none"
        />
      )}

      {/* 2D PCB 측정 자 (Ruler) 오버레이 */}
      {isRuler && rulerHover && (
        <g pointerEvents="none">
          <circle
            cx={rulerHover.x}
            cy={rulerHover.y}
            r={Math.max(0.45, vb.w * 0.008)}
            fill="none"
            stroke={rulerHover.snapped ? '#38bdf8' : '#94a3b8'}
            strokeWidth={Math.max(0.15, vb.w * 0.0022)}
          />
        </g>
      )}
      {isRuler && ruler && (() => {
        const dx = ruler.x2 - ruler.x1;
        const dy = ruler.y2 - ruler.y1;
        const dist = Math.hypot(dx, dy);
        const angle = ((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1);
        const mx = (ruler.x1 + ruler.x2) / 2;
        const my = (ruler.y1 + ruler.y2) / 2;
        const sw = Math.max(0.18, vb.w * 0.0028);
        const fs = Math.max(1.3, vb.w * 0.02);
        const ch = Math.max(0.6, vb.w * 0.01);
        const label = `${dist.toFixed(2)} mm (ΔX ${Math.abs(dx).toFixed(2)} · ΔY ${Math.abs(dy).toFixed(2)} · ${angle}°)`;
        const boxW = label.length * fs * 0.56 + fs * 1.1;
        const boxH = fs * 1.85;
        return (
          <g className="ruler-overlay" pointerEvents="none">
            {dist > 0.05 && (
              <>
                <line x1={ruler.x1} y1={ruler.y1} x2={ruler.x2} y2={ruler.y1} stroke="#38bdf8" strokeOpacity={0.5} strokeWidth={sw * 0.75} strokeDasharray={`${sw * 3} ${sw * 2.5}`} />
                <line x1={ruler.x2} y1={ruler.y1} x2={ruler.x2} y2={ruler.y2} stroke="#38bdf8" strokeOpacity={0.5} strokeWidth={sw * 0.75} strokeDasharray={`${sw * 3} ${sw * 2.5}`} />
                <line x1={ruler.x1} y1={ruler.y1} x2={ruler.x2} y2={ruler.y2} stroke="#38bdf8" strokeWidth={sw * 1.2} strokeLinecap="round" />
              </>
            )}
            <path d={`M${ruler.x1 - ch} ${ruler.y1}H${ruler.x1 + ch}M${ruler.x1} ${ruler.y1 - ch}V${ruler.y1 + ch}`} stroke="#38bdf8" strokeWidth={sw} />
            <circle cx={ruler.x1} cy={ruler.y1} r={sw * 1.7} fill="#38bdf8" />
            <path d={`M${ruler.x2 - ch} ${ruler.y2}H${ruler.x2 + ch}M${ruler.x2} ${ruler.y2 - ch}V${ruler.y2 + ch}`} stroke="#ff9e29" strokeWidth={sw} />
            <circle cx={ruler.x2} cy={ruler.y2} r={sw * 1.7} fill="#ff9e29" />
            <rect
              x={mx - boxW / 2}
              y={my - boxH - fs * 0.55}
              width={boxW}
              height={boxH}
              rx={fs * 0.35}
              fill="rgba(18, 20, 26, 0.9)"
              stroke="#38bdf8"
              strokeWidth={sw * 0.8}
            />
            <text
              x={mx}
              y={my - boxH / 2 - fs * 0.55}
              fill="#e2f3ff"
              fontSize={fs}
              fontFamily="var(--mono)"
              fontWeight={600}
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {label}
            </text>
          </g>
        );
      })()}

      {/* 래츠네스트 */}
      {show.ratsnest && ratsnest.map((l, i) => (
        <line key={`rn${i}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke="#facc15" strokeWidth={0.15} strokeDasharray="0.5 0.4" opacity={0.9} pointerEvents="none" />
      ))}

      {/* 구리 간격 위반 시각 마커 */}
      {clearDots.map((v, i) => (
        <g key={`cv${i}`} pointerEvents="none">
          <circle cx={v.x} cy={v.y} r={1.1} fill="rgba(230,115,127,0.22)" stroke="#e6737f" strokeWidth={0.22} />
        </g>
      ))}
      </g>

      {/* 보드 크기 드래그 조절 핸들 (편집 보기) */}
      {!real && !isRuler && !isTrace && (() => {
        const dispW = drag?.kind === 'resize' ? drag.w : board.width;
        const dispH = drag?.kind === 'resize' ? drag.h : board.height;
        const hs = Math.min(2.6, Math.max(1.1, vb.w * 0.018));
        const startEdge = (edge: 'e' | 's' | 'se') => (e: React.PointerEvent) => {
          e.stopPropagation();
          if (e.button !== 0) return;
          svgRef.current?.setPointerCapture?.(e.pointerId);
          setMenu(null);
          setDrag({ kind: 'resize', edge, w: board.width, h: board.height });
        };
        return (
          <g>
            {drag?.kind === 'resize' && (
              <g pointerEvents="none">
                <rect
                  x={0}
                  y={0}
                  width={dispW}
                  height={dispH}
                  fill="rgba(255, 158, 41, 0.08)"
                  stroke="#ff9e29"
                  strokeWidth={Math.max(0.22, vb.w * 0.003)}
                  strokeDasharray="1.1 0.7"
                />
                <text x={dispW + hs * 0.9} y={dispH + hs * 1.4} className="dim-label resize-dim" textAnchor="start" fontSize={Math.max(1.6, vb.w * 0.022)}>
                  {dispW} × {dispH} mm
                </text>
              </g>
            )}
            {/* 오른쪽 변 리사이즈 핸들 */}
            <g className="board-resize-handle ew" onPointerDown={startEdge('e')}>
              <title>{tr('canvas.resizeW')}</title>
              <rect x={dispW - hs * 0.75} y={hs} width={hs * 1.5} height={Math.max(2, dispH - hs * 2)} fill="transparent" />
              <rect className="grip" x={dispW - hs * 0.22} y={dispH / 2 - hs * 1.4} width={hs * 0.44} height={hs * 2.8} rx={hs * 0.22} />
            </g>
            {/* 아래쪽 변 리사이즈 핸들 */}
            <g className="board-resize-handle ns" onPointerDown={startEdge('s')}>
              <title>{tr('canvas.resizeH')}</title>
              <rect x={hs} y={dispH - hs * 0.75} width={Math.max(2, dispW - hs * 2)} height={hs * 1.5} fill="transparent" />
              <rect className="grip" x={dispW / 2 - hs * 1.4} y={dispH - hs * 0.22} width={hs * 2.8} height={hs * 0.44} rx={hs * 0.22} />
            </g>
            {/* 우하단 모서리 리사이즈 핸들 */}
            <g className="board-resize-handle nwse" onPointerDown={startEdge('se')}>
              <title>{tr('canvas.resizeCorner')}</title>
              <rect x={dispW - hs} y={dispH - hs} width={hs * 2} height={hs * 2} fill="transparent" />
              <rect className="grip corner" x={dispW - hs * 0.55} y={dispH - hs * 0.55} width={hs * 1.1} height={hs * 1.1} rx={hs * 0.22} />
            </g>
          </g>
        );
      })()}

      {/* 치수 표시 */}
      {(() => {
        const dispW = drag?.kind === 'resize' ? drag.w : board.width;
        const dispH = drag?.kind === 'resize' ? drag.h : board.height;
        const resizing = drag?.kind === 'resize';
        return (
          <>
            <text x={dispW / 2} y={-1.6} className={`dim-label ${resizing ? 'resize-dim' : ''}`} textAnchor="middle" fontSize={1.6}>{dispW} mm</text>
            <text x={-1.6} y={dispH / 2} className={`dim-label ${resizing ? 'resize-dim' : ''}`} textAnchor="middle" fontSize={1.6} transform={`rotate(-90 ${-1.6} ${dispH / 2})`}>{dispH} mm</text>
            {hoverNet && <text x={dispW} y={dispH + 3} className="dim-label" textAnchor="end" fontSize={1.6}>{tr('canvas.net', { net: hoverNet })}</text>}
          </>
        );
      })()}
    </svg>
    {isRuler && (
      <div className="ruler-banner" role="status">
        <Icon name="ruler" size={13} />
        <span>{tr('ruler.hint')}</span>
        <button type="button" className="ghost small" onClick={() => setTool('select')} aria-label={tr('common.close')}>
          <Icon name="close" size={12} />
        </button>
      </div>
    )}
    {isTrace && (
      <div className="trace-banner" role="status">
        <button
          type="button"
          className={`trace-layer-pill ${traceLayer}`}
          onClick={toggleTraceLayer}
          data-tip={tr('keys.traceLayer')}
        >
          <i />{tr(traceLayer === 'top' ? 'tb.top' : 'tb.bottom')}
        </button>
        {traceSession && (
          <button type="button" className="small" onClick={dropVia}>
            {tr('trace.viaBtn')}
          </button>
        )}
        <span>{tr('trace.hint')}</span>
        <button type="button" className="ghost small" onClick={() => setTool('select')} aria-label={tr('common.close')}>
          <Icon name="close" size={12} />
        </button>
      </div>
    )}
    <CanvasHud
      zoomPct={zoomPct}
      onZoomIn={() => zoomBy(0.8)}
      onZoomOut={() => zoomBy(1.25)}
      onFit={fit}
      selectedPart={selectedPart}
      selectedCount={selectedSet.size}
      onAlign={selectedSet.size > 1 ? (mode) => alignParts([...selectedSet], mode) : undefined}
      onDeleteAll={selectedSet.size > 1 ? () => deleteParts([...selectedSet]) : undefined}
      onClearSel={selectedSet.size > 1 ? () => select(null) : undefined}
      onRotate={selectedPart ? () => rotatePart(selectedPart.ref) : undefined}
      onToggleLock={selectedPart ? () => toggleLockPart(selectedPart.ref) : undefined}
      onDuplicate={selectedPart ? () => duplicatePart(selectedPart.ref) : undefined}
      onDelete={selectedPart ? () => deleteParts([selectedPart.ref]) : undefined}
      realBack={realBack}
      onFlipBack={toggleRealSide}
    />
    {menu && (
      <PinMenu
        x={menu.x} y={menu.y} pin={`${menu.pad.ref}.${menu.pad.pin}`} net={pinNet.get(`${menu.pad.ref}.${menu.pad.num}`)}
        onDisconnect={() => disconnectSchPin({ ref: menu.pad.ref, name: menu.pad.pin })}
        onClose={closeMenu}
      />
    )}
    </>
  );
}
