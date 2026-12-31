import { create } from 'zustand';
import { t } from './i18n';
import type { AiSettings, ChatMessage, Layer, Net, Part, Project, SchPos, SilkText, Track, Via } from './types';
import { layoutSchematic } from './lib/schematic';
import { symbolFor } from './lib/symbols';
import { autoPlace, findFreeSpot, GRID, snap } from './lib/geometry';
import { autoRoute, routeSingleNet, type RouteResult } from './lib/router';
import { PROVIDERS, type AiCircuit } from './lib/ai';
import { buildFromCircuit } from './lib/build';
import { forLocalStorage, loadKeys, saveKeys } from './lib/secureKeys';
import { connectPins, disconnectPin, type PinId } from './lib/connect';
import { hitsHole, mountingHoles } from './lib/features';
import { getDef, nextRef, partBox } from './lib/library';
import { computeFitBoard } from './lib/pcb3dHelpers';

const emptyProject = (): Project => ({ name: t('app.newProject'), board: { width: 50, height: 40 }, parts: [], nets: [], tracks: [], vias: [], pour: true });

export function compactMessagesForStorage(messages: ChatMessage[], maxMsgs = 60, keepSnapshots = 10): ChatMessage[] {
  const sliced = messages.slice(-maxMsgs);
  let remaining = keepSnapshots;
  const out = new Array<ChatMessage>(sliced.length);
  for (let i = sliced.length - 1; i >= 0; i--) {
    const m = sliced[i];
    if (m.circuit) {
      if (remaining > 0) {
        remaining--;
        out[i] = m;
      } else {
        const { circuit: _drop, ...rest } = m;
        void _drop;
        out[i] = rest;
      }
    } else {
      out[i] = m;
    }
  }
  return out;
}

function saveChatSafe(messages: ChatMessage[]) {
  try {
    localStorage.setItem('ezboard.chat', JSON.stringify(compactMessagesForStorage(messages, 60, 10)));
  } catch {
    try {
      localStorage.setItem('ezboard.chat', JSON.stringify(compactMessagesForStorage(messages, 24, 0)));
    } catch { /* 저장 공간 초과 시 무시 */ }
  }
}

function save(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    if (key === 'ezboard.project') {
      try {
        const cur = JSON.parse(localStorage.getItem('ezboard.chat') ?? '[]');
        if (Array.isArray(cur)) {
          localStorage.setItem('ezboard.chat', JSON.stringify(compactMessagesForStorage(cur as ChatMessage[], 20, 0)));
        }
        localStorage.setItem(key, JSON.stringify(v));
      } catch { /* 저장 실패는 무시 */ }
    }
  }
}

const defaultSettings: AiSettings = {
  provider: 'claude',
  keys: { claude: '', gemini: '', openai: '' },
  models: { claude: PROVIDERS.claude.defaultModel, gemini: PROVIDERS.gemini.defaultModel, openai: PROVIDERS.openai.defaultModel },
  auth: { claude: 'key', gemini: 'key', openai: 'key' },
  cliModels: { claude: '', gemini: '', openai: '' },
};

function loadSettings(): AiSettings {
  try {
    const raw = localStorage.getItem('ezboard.settings');
    if (!raw) return defaultSettings;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return defaultSettings;
    const prov = p.provider === 'gemini' || p.provider === 'openai' || p.provider === 'claude' ? p.provider : defaultSettings.provider;
    return {
      provider: prov,
      keys: { ...defaultSettings.keys, ...(p.keys && typeof p.keys === 'object' ? p.keys : {}) },
      models: { ...defaultSettings.models, ...(p.models && typeof p.models === 'object' ? p.models : {}) },
      auth: { ...defaultSettings.auth, ...(p.auth && typeof p.auth === 'object' ? p.auth : {}) },
      cliModels: { ...defaultSettings.cliModels, ...(p.cliModels && typeof p.cliModels === 'object' ? p.cliModels : {}) },
    };
  } catch {
    return defaultSettings;
  }
}

export function sanitizeProject(raw: unknown): Project | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.parts)) return null;
  const base = emptyProject();
  const bw = Number((r.board as { width?: unknown } | undefined)?.width);
  const bh = Number((r.board as { height?: unknown } | undefined)?.height);
  const board = {
    width: Number.isFinite(bw) ? Math.min(200, Math.max(10, bw)) : base.board.width,
    height: Number.isFinite(bh) ? Math.min(200, Math.max(10, bh)) : base.board.height,
  };
  const parts: Part[] = r.parts
    .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object' && typeof (p as Record<string, unknown>).ref === 'string' && typeof (p as Record<string, unknown>).type === 'string')
    .map((p) => ({
      ref: String(p.ref),
      type: String(p.type),
      value: typeof p.value === 'string' ? p.value : '',
      x: Number.isFinite(Number(p.x)) ? Number(p.x) : 0,
      y: Number.isFinite(Number(p.y)) ? Number(p.y) : 0,
      rot: Number.isFinite(Number(p.rot)) ? (((Math.round(Number(p.rot) / 90) * 90) % 360) + 360) % 360 : 0,
      note: typeof p.note === 'string' ? p.note : undefined,
      locked: p.locked === true ? true : undefined,
    }));
  const nets: Net[] = Array.isArray(r.nets)
    ? r.nets
      .filter((n): n is { name: string; pins: unknown[]; width?: unknown } => !!n && typeof n === 'object' && typeof (n as { name?: unknown }).name === 'string' && Array.isArray((n as { pins?: unknown }).pins))
      .map((n) => {
        const w = Number(n.width);
        return Number.isFinite(w) && w >= 0.25 && w <= 3.0
          ? { name: n.name, pins: n.pins.map(String), width: Math.round(w * 100) / 100 }
          : { name: n.name, pins: n.pins.map(String) };
      })
    : [];
  const tracks: Track[] = [];
  if (Array.isArray(r.tracks)) {
    for (const rawTr of r.tracks) {
      if (!rawTr || typeof rawTr !== 'object') continue;
      const tr = rawTr as Record<string, unknown>;
      const net = typeof tr.net === 'string' ? tr.net.trim() : '';
      const layer = tr.layer === 'top' || tr.layer === 'bottom' ? tr.layer : null;
      const width = Number(tr.width);
      if (!net || !layer || !Number.isFinite(width) || !Array.isArray(tr.points)) continue;
      const points: [number, number][] = [];
      for (const pt of tr.points) {
        if (!Array.isArray(pt) || pt.length < 2) continue;
        const px = Number(pt[0]), py = Number(pt[1]);
        if (Number.isFinite(px) && Number.isFinite(py)) points.push([px, py]);
      }
      if (points.length >= 2) {
        tracks.push({ net, layer, width: Math.min(5, Math.max(0.15, width)), points });
      }
    }
  }
  const vias: Via[] = [];
  if (Array.isArray(r.vias)) {
    for (const rawV of r.vias) {
      if (!rawV || typeof rawV !== 'object') continue;
      const v = rawV as Record<string, unknown>;
      const net = typeof v.net === 'string' ? v.net.trim() : '';
      const vx = Number(v.x), vy = Number(v.y);
      if (net && Number.isFinite(vx) && Number.isFinite(vy)) {
        vias.push({ net, x: vx, y: vy });
      }
    }
  }
  let sch: Record<string, SchPos> | undefined;
  if (r.sch && typeof r.sch === 'object' && !Array.isArray(r.sch)) {
    const cleanSch: Record<string, SchPos> = {};
    for (const [k, v] of Object.entries(r.sch as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const pos = v as Record<string, unknown>;
      const sx = Number(pos.x), sy = Number(pos.y), sr = Number(pos.rot);
      if (!Number.isFinite(sx) || !Number.isFinite(sy)) continue;
      cleanSch[k] = {
        x: sx,
        y: sy,
        rot: Number.isFinite(sr) ? (((Math.round(sr / 90) * 90) % 360) + 360) % 360 : 0,
      };
    }
    if (Object.keys(cleanSch).length) sch = cleanSch;
  }
  let texts: SilkText[] | undefined;
  if (Array.isArray(r.texts)) {
    const cleanTexts: SilkText[] = [];
    r.texts.forEach((rawT, idx) => {
      if (!rawT || typeof rawT !== 'object') return;
      const item = rawT as Record<string, unknown>;
      const text = typeof item.text === 'string' ? item.text.trim().slice(0, 48) : '';
      const tx = Number(item.x), ty = Number(item.y);
      if (!text || !Number.isFinite(tx) || !Number.isFinite(ty)) return;
      const sz = Number(item.size);
      cleanTexts.push({
        id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `txt_${idx}`,
        text,
        x: tx,
        y: ty,
        size: Number.isFinite(sz) ? Math.min(6, Math.max(0.8, sz)) : 1.5,
        layer: item.layer === 'bottom' ? 'bottom' : 'top',
      });
    });
    if (cleanTexts.length) texts = cleanTexts;
  }
  return {
    name: typeof r.name === 'string' ? r.name : base.name,
    board,
    parts,
    nets,
    tracks,
    vias,
    sch,
    pour: typeof r.pour === 'boolean' ? r.pour : base.pour,
    holes: typeof r.holes === 'boolean' ? r.holes : false,
    ...(texts ? { texts } : {}),
  };
}

function loadProjectStorage(): Project {
  try {
    const raw = localStorage.getItem('ezboard.project');
    if (!raw) return emptyProject();
    return sanitizeProject(JSON.parse(raw)) ?? emptyProject();
  } catch {
    return emptyProject();
  }
}

function loadChatStorage(): ChatMessage[] {
  try {
    const raw = JSON.parse(localStorage.getItem('ezboard.chat') ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((m): m is ChatMessage => !!m && typeof m === 'object' && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string');
  } catch {
    return [];
  }
}

export type ViewMode = 'edit' | 'real';
export type Stage = 'sch' | 'pcb';
export type Appearance = 'dark' | 'light';
export type PcbTool = 'select' | 'ruler' | 'trace';
export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom' | 'distributeX' | 'distributeY';

interface State {
  project: Project;
  past: Project[];
  future: Project[];
  dirty: boolean;
  /** 새 프로젝트·열기·채팅 초기화 시 증가 — 진행 중 AI 응답 경합 차단 */
  sessionGen: number;
  selected: string | null;
  /** 다중 선택된 부품 참조 목록 (마지막 항목이 primary selected) */
  selectedRefs: string[];
  highlightNet: string | null;
  pendingPrompt: string | null;
  messages: ChatMessage[];
  settings: AiSettings;
  view: ViewMode;
  realSide: 'top' | 'bottom';
  stage: Stage;
  tool: PcbTool;
  traceLayer: Layer;
  appearance: Appearance;
  fitTick: number;
  locateReq: { ref: string; tick: number } | null;
  showLayer: { top: boolean; bottom: boolean; silk: boolean; ratsnest: boolean };
  lastRoute: RouteResult | null;
  toast: string | null;
  /** 상태 막대에 남겨 두는 마지막 알림 */
  lastToast: string;

  commit: (p: Project, label?: string) => void;
  markSaved: () => void;
  undo: () => void;
  redo: () => void;
  select: (ref: string | null) => void;
  toggleSelect: (ref: string) => void;
  setSelection: (refs: string[]) => void;
  locatePart: (ref: string) => void;
  setHighlightNet: (net: string | null) => void;
  requestAiPrompt: (text: string | null) => void;
  movePart: (ref: string, x: number, y: number, record: boolean) => void;
  moveParts: (positions: Record<string, { x: number; y: number }>, record: boolean) => void;
  nudgePart: (ref: string, dxSteps: number, dySteps: number) => void;
  nudgeParts: (refs: string[], dxSteps: number, dySteps: number) => void;
  alignParts: (refs: string[], mode: AlignMode) => void;
  nudgeSchPart: (ref: string, dx: number, dy: number) => void;
  nudgeSchParts: (refs: string[], dx: number, dy: number) => void;
  updatePart: (ref: string, patch: Partial<Part>, record?: boolean) => void;
  rotatePart: (ref: string) => void;
  toggleLockPart: (ref: string) => void;
  duplicatePart: (ref: string) => void;
  deletePart: (ref: string) => void;
  deleteParts: (refs: string[]) => void;
  addPart: (part: Part) => void;
  applyCircuit: (c: AiCircuit) => void;
  runAutoPlace: () => void;
  runAutoRoute: () => RouteResult;
  rerouteNet: (netName: string) => RouteResult;
  setNetWidth: (netName: string, width?: number) => void;
  renameNet: (oldName: string, newName: string) => boolean;
  clearNetTracks: (netName: string) => void;
  clearRoutes: () => void;
  addManualRoute: (tracks: Track[], vias: Via[], nextNets?: Net[], mergedFrom?: string) => void;
  deleteTrackAt: (index: number) => void;
  setBoard: (w: number, h: number) => void;
  fitBoardToParts: () => void;
  setPour: (on: boolean) => void;
  setHoles: (on: boolean) => void;
  addSilkText: (text: string, layer?: Layer, size?: number) => void;
  updateSilkText: (id: string, patch: Partial<SilkText>, record?: boolean) => void;
  deleteSilkText: (id: string) => void;
  setName: (name: string) => void;
  newProject: () => void;
  loadProject: (p: Project) => void;
  pushMessage: (m: ChatMessage) => void;
  trimMessages: (len: number) => void;
  clearChat: () => void;
  setSettings: (s: AiSettings) => void;
  setView: (v: ViewMode) => void;
  setRealSide: (side: 'top' | 'bottom') => void;
  toggleRealSide: () => void;
  setStage: (s: Stage) => void;
  setTool: (tool: PcbTool) => void;
  setTraceLayer: (layer: Layer) => void;
  toggleTraceLayer: () => void;
  toggleRuler: () => void;
  toggleTraceTool: () => void;
  setAppearance: (a: Appearance) => void;
  requestFit: () => void;
  moveSchPart: (ref: string, x: number, y: number, current: Record<string, SchPos>) => void;
  moveSchParts: (positions: Record<string, { x: number; y: number }>, current: Record<string, SchPos>) => void;
  rotateSchPart: (ref: string) => void;
  relayoutSchematic: () => void;
  connectSchPins: (a: PinId, b: PinId) => boolean;
  disconnectSchPin: (p: PinId) => void;
  toggleLayer: (k: keyof State['showLayer']) => void;
  notify: (msg: string) => void;
}

/** 부품들이 움직이면 해당 부품들에 연결된 넷의 배선은 지운다 */
function dropTracksOfMany(p: Project, refs: Iterable<string>): Project {
  const prefixes = [...refs].map((r) => r.toLowerCase() + '.');
  if (!prefixes.length) return p;
  const nets = new Set(
    p.nets
      .filter((n) => n.pins.some((x) => {
        const lx = x.trim().toLowerCase();
        return prefixes.some((pf) => lx.startsWith(pf));
      }))
      .map((n) => n.name),
  );
  if (!nets.size) return p;
  return { ...p, tracks: p.tracks.filter((tr) => !nets.has(tr.net)), vias: p.vias.filter((v) => !nets.has(v.net)) };
}

function dropTracksOf(p: Project, ref: string): Project {
  return dropTracksOfMany(p, [ref]);
}

function roundCoord(v: number): number {
  return Math.round(v * 100) / 100;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useStore = create<State>((set, get) => ({
  project: loadProjectStorage(),
  past: [],
  future: [],
  dirty: false,
  sessionGen: 0,
  selected: null,
  selectedRefs: [],
  highlightNet: null,
  pendingPrompt: null,
  messages: loadChatStorage(),
  settings: loadSettings(),
  view: 'edit',
  realSide: 'top',
  stage: 'sch',
  tool: 'select',
  traceLayer: 'top',
  appearance: (() => { try { return localStorage.getItem('ezboard.appearance') === 'light' ? 'light' : 'dark'; } catch { return 'dark'; } })(),
  fitTick: 0,
  locateReq: null,
  showLayer: { top: true, bottom: true, silk: true, ratsnest: true },
  lastRoute: null,
  toast: null,
  lastToast: '',

  commit: (p) => set((s) => {
    const valid = new Set(p.parts.map((pt) => pt.ref));
    const selectedRefs = s.selectedRefs.filter((r) => valid.has(r));
    const selected = s.selected && valid.has(s.selected) ? s.selected : (selectedRefs[selectedRefs.length - 1] ?? null);
    return {
      project: p,
      past: [...s.past.slice(-50), s.project],
      future: [],
      selected,
      selectedRefs,
      highlightNet: s.highlightNet && p.nets.some((n) => n.name === s.highlightNet) ? s.highlightNet : null,
      dirty: true,
    };
  }),
  markSaved: () => set({ dirty: false }),
  undo: () => set((s) => {
    if (!s.past.length) return {};
    const project = s.past[s.past.length - 1];
    const valid = new Set(project.parts.map((p) => p.ref));
    const selectedRefs = s.selectedRefs.filter((r) => valid.has(r));
    const selected = s.selected && valid.has(s.selected) ? s.selected : (selectedRefs[selectedRefs.length - 1] ?? null);
    return { project, past: s.past.slice(0, -1), future: [s.project, ...s.future], lastRoute: null, selected, selectedRefs, highlightNet: null, dirty: true };
  }),
  redo: () => set((s) => {
    if (!s.future.length) return {};
    const project = s.future[0];
    const valid = new Set(project.parts.map((p) => p.ref));
    const selectedRefs = s.selectedRefs.filter((r) => valid.has(r));
    const selected = s.selected && valid.has(s.selected) ? s.selected : (selectedRefs[selectedRefs.length - 1] ?? null);
    return { project, future: s.future.slice(1), past: [...s.past, s.project], lastRoute: null, selected, selectedRefs, highlightNet: null, dirty: true };
  }),
  select: (ref) => set({ selected: ref, selectedRefs: ref ? [ref] : [] }),
  toggleSelect: (ref) => set((s) => {
    const exists = s.selectedRefs.includes(ref);
    const next = exists ? s.selectedRefs.filter((r) => r !== ref) : [...s.selectedRefs, ref];
    return { selectedRefs: next, selected: next[next.length - 1] ?? null };
  }),
  setSelection: (refs) => set((s) => {
    const valid = new Set(s.project.parts.map((p) => p.ref));
    const uniq: string[] = [];
    for (const r of refs) if (valid.has(r) && !uniq.includes(r)) uniq.push(r);
    return { selectedRefs: uniq, selected: uniq[uniq.length - 1] ?? null };
  }),
  locatePart: (ref) => set((s) => {
    if (!s.project.parts.some((p) => p.ref === ref)) return {};
    return {
      selected: ref,
      selectedRefs: [ref],
      locateReq: { ref, tick: (s.locateReq?.tick ?? 0) + 1 },
    };
  }),
  setHighlightNet: (highlightNet) => set({ highlightNet }),
  requestAiPrompt: (pendingPrompt) => set({ pendingPrompt }),

  movePart: (ref, x, y, record) => {
    const s = get();
    const cur = s.project.parts.find((p) => p.ref === ref);
    if (!cur || cur.locked) return;
    const parts = s.project.parts.map((p) => (p.ref === ref ? { ...p, x, y } : p));
    const next = dropTracksOf({ ...s.project, parts }, ref);
    if (record) s.commit(next); else set({ project: next, dirty: true });
  },
  moveParts: (positions, record) => {
    const s = get();
    const movedRefs: string[] = [];
    const parts = s.project.parts.map((p) => {
      const target = positions[p.ref];
      if (!target || p.locked) return p;
      if (target.x === p.x && target.y === p.y) return p;
      movedRefs.push(p.ref);
      return { ...p, x: target.x, y: target.y };
    });
    if (!movedRefs.length) return;
    const next = dropTracksOfMany({ ...s.project, parts }, movedRefs);
    if (record) s.commit(next); else set({ project: next, dirty: true });
  },
  nudgePart: (ref, dxSteps, dySteps) => {
    const s = get();
    const cur = s.project.parts.find((p) => p.ref === ref);
    if (!cur || cur.locked) return;
    s.movePart(ref, snap(cur.x + dxSteps * GRID), snap(cur.y + dySteps * GRID), true);
  },
  nudgeParts: (refs, dxSteps, dySteps) => {
    const s = get();
    const setRefs = new Set(refs);
    const positions: Record<string, { x: number; y: number }> = {};
    for (const p of s.project.parts) {
      if (!setRefs.has(p.ref) || p.locked) continue;
      positions[p.ref] = { x: snap(p.x + dxSteps * GRID), y: snap(p.y + dySteps * GRID) };
    }
    s.moveParts(positions, true);
  },
  alignParts: (refs, mode) => {
    const s = get();
    const targets = s.project.parts.filter((p) => refs.includes(p.ref));
    if (targets.length < 2) return;
    const boxes = targets.map((p) => ({ part: p, box: partBox(p) }));
    const positions: Record<string, { x: number; y: number }> = {};

    if (mode === 'distributeX' || mode === 'distributeY') {
      if (targets.length < 3) return;
      const sorted = [...targets].sort((a, b) => (mode === 'distributeX' ? a.x - b.x : a.y - b.y));
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      const span = mode === 'distributeX' ? last.x - first.x : last.y - first.y;
      const step = span / (sorted.length - 1);
      for (let i = 1; i < sorted.length - 1; i++) {
        const p = sorted[i];
        if (p.locked) continue;
        positions[p.ref] = mode === 'distributeX'
          ? { x: roundCoord(first.x + step * i), y: p.y }
          : { x: p.x, y: roundCoord(first.y + step * i) };
      }
    } else {
      const minX = Math.min(...boxes.map((b) => b.box.x1));
      const maxX = Math.max(...boxes.map((b) => b.box.x2));
      const minY = Math.min(...boxes.map((b) => b.box.y1));
      const maxY = Math.max(...boxes.map((b) => b.box.y2));
      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;
      for (const { part, box } of boxes) {
        if (part.locked) continue;
        let nx = part.x;
        let ny = part.y;
        if (mode === 'left') nx = roundCoord(part.x + (minX - box.x1));
        else if (mode === 'right') nx = roundCoord(part.x + (maxX - box.x2));
        else if (mode === 'centerX') nx = roundCoord(part.x + (midX - (box.x1 + box.x2) / 2));
        else if (mode === 'top') ny = roundCoord(part.y + (minY - box.y1));
        else if (mode === 'bottom') ny = roundCoord(part.y + (maxY - box.y2));
        else if (mode === 'centerY') ny = roundCoord(part.y + (midY - (box.y1 + box.y2) / 2));
        if (nx !== part.x || ny !== part.y) positions[part.ref] = { x: nx, y: ny };
      }
    }
    const count = Object.keys(positions).length;
    if (!count) return;
    s.moveParts(positions, true);
    s.notify(t('toast.aligned', { n: targets.length }));
  },
  nudgeSchPart: (ref, dx, dy) => {
    const s = get();
    const cur = layoutSchematic(s.project.parts, s.project.nets, s.project.sch ?? {});
    const old = cur[ref];
    if (!old) return;
    s.commit({ ...s.project, sch: { ...cur, [ref]: { ...old, x: old.x + dx, y: old.y + dy } } });
  },
  nudgeSchParts: (refs, dx, dy) => {
    const s = get();
    const cur = layoutSchematic(s.project.parts, s.project.nets, s.project.sch ?? {});
    const nextSch = { ...cur };
    let moved = false;
    for (const ref of refs) {
      const old = nextSch[ref];
      if (!old) continue;
      nextSch[ref] = { ...old, x: old.x + dx, y: old.y + dy };
      moved = true;
    }
    if (moved) s.commit({ ...s.project, sch: nextSch });
  },
  updatePart: (ref, patch, record = true) => {
    const s = get();
    const next = { ...s.project, parts: s.project.parts.map((p) => (p.ref === ref ? { ...p, ...patch } : p)) };
    if (record) s.commit(next); else set({ project: next, dirty: true });
  },
  rotatePart: (ref) => {
    const s = get();
    const cur = s.project.parts.find((p) => p.ref === ref);
    if (!cur || cur.locked) return;
    const parts = s.project.parts.map((p) => (p.ref === ref ? { ...p, rot: (p.rot + 90) % 360 } : p));
    s.commit(dropTracksOf({ ...s.project, parts }, ref));
  },
  toggleLockPart: (ref) => {
    const s = get();
    const cur = s.project.parts.find((p) => p.ref === ref);
    if (!cur) return;
    const nextLocked = !cur.locked;
    const parts = s.project.parts.map((p) => (p.ref === ref ? (nextLocked ? { ...p, locked: true } : { ref: p.ref, type: p.type, value: p.value, x: p.x, y: p.y, rot: p.rot, note: p.note }) : p));
    s.commit({ ...s.project, parts });
    s.notify(t(nextLocked ? 'toast.locked' : 'toast.unlocked', { ref }));
  },
  duplicatePart: (ref) => {
    const s = get();
    const src = s.project.parts.find((p) => p.ref === ref);
    if (!src) return;
    const def = getDef(src.type);
    const prefix = def?.prefix ?? (ref.replace(/\d+$/, '') || 'U');
    const newRef = nextRef(s.project.parts, prefix);
    const spot = findFreeSpot(s.project, src, { x: src.x + GRID * 3, y: src.y + GRID * 2 });
    const clone: Part = { ref: newRef, type: src.type, value: src.value, x: spot.x, y: spot.y, rot: src.rot, note: src.note };
    const parts = [...s.project.parts, clone];
    const baseSch = layoutSchematic(s.project.parts, s.project.nets, s.project.sch ?? {});
    const srcSch = baseSch[src.ref];
    const sch = srcSch
      ? { ...baseSch, [newRef]: { x: srcSch.x + 6, y: srcSch.y + 4, rot: srcSch.rot } }
      : layoutSchematic(parts, s.project.nets, baseSch);
    const next: Project = { ...s.project, parts, sch };
    set((cur) => ({ project: next, past: [...cur.past.slice(-50), cur.project], future: [], selected: newRef, selectedRefs: [newRef], dirty: true }));
    get().notify(t('toast.duplicated', { ref: newRef }));
  },
  deletePart: (ref) => {
    const s = get();
    const p = dropTracksOf(s.project, ref);
    const lower = ref.toLowerCase() + '.';
    const sch = { ...(p.sch ?? {}) };
    delete sch[ref];
    const next: Project = {
      ...p,
      sch,
      parts: p.parts.filter((x) => x.ref !== ref),
      nets: p.nets.map((n) => ({ ...n, pins: n.pins.filter((x) => !x.trim().toLowerCase().startsWith(lower)) })).filter((n) => n.pins.length > 1),
    };
    set((cur) => ({ project: next, past: [...cur.past.slice(-50), cur.project], future: [], selected: null, selectedRefs: [], highlightNet: null, dirty: true }));
  },
  deleteParts: (refs) => {
    const s = get();
    const setRefs = new Set(refs);
    const existing = s.project.parts.filter((x) => setRefs.has(x.ref)).map((x) => x.ref);
    if (!existing.length) return;
    if (existing.length === 1) { s.deletePart(existing[0]); return; }
    const p = dropTracksOfMany(s.project, existing);
    const prefixes = existing.map((r) => r.toLowerCase() + '.');
    const sch = { ...(p.sch ?? {}) };
    for (const r of existing) delete sch[r];
    const next: Project = {
      ...p,
      sch,
      parts: p.parts.filter((x) => !setRefs.has(x.ref)),
      nets: p.nets
        .map((n) => ({
          ...n,
          pins: n.pins.filter((pin) => {
            const lp = pin.trim().toLowerCase();
            return !prefixes.some((pf) => lp.startsWith(pf));
          }),
        }))
        .filter((n) => n.pins.length > 1),
    };
    set((cur) => ({ project: next, past: [...cur.past.slice(-50), cur.project], future: [], selected: null, selectedRefs: [], highlightNet: null, dirty: true }));
    get().notify(t('toast.deletedMany', { n: existing.length }));
  },
  addPart: (part) => {
    const s = get();
    const spot = part.x === 0 && part.y === 0 ? findFreeSpot(s.project, part) : { x: part.x, y: part.y };
    const placed: Part = { ...part, x: spot.x, y: spot.y };
    const parts = [...s.project.parts, placed];
    const next: Project = { ...s.project, parts, sch: layoutSchematic(parts, s.project.nets, s.project.sch ?? {}) };
    set((cur) => ({ project: next, past: [...cur.past.slice(-50), cur.project], future: [], selected: placed.ref, selectedRefs: [placed.ref], dirty: true }));
  },

  applyCircuit: (c) => {
    const s = get();
    const { project, route, grown } = buildFromCircuit(s.project, c);
    set((cur) => ({ project, past: [...cur.past.slice(-50), cur.project], future: [], lastRoute: route, selected: null, selectedRefs: [], highlightNet: null, dirty: true }));
    if (grown) get().notify(t('toast.boardGrown', { w: project.board.width, h: project.board.height }));
  },
  runAutoPlace: () => {
    const s = get();
    const next = autoPlace({ ...s.project, tracks: [], vias: [] }, new Set());
    set((cur) => ({ project: next, past: [...cur.past.slice(-50), cur.project], future: [], lastRoute: null, dirty: true }));
  },
  runAutoRoute: () => {
    const s = get();
    const r = autoRoute({ ...s.project, tracks: [], vias: [] });
    const next = { ...s.project, tracks: r.tracks, vias: r.vias };
    set((cur) => ({ project: next, past: [...cur.past.slice(-50), cur.project], future: [], lastRoute: r, dirty: true }));
    return r;
  },
  rerouteNet: (netName) => {
    const s = get();
    const r = routeSingleNet(s.project, netName);
    const next = { ...s.project, tracks: r.tracks, vias: r.vias };
    set((cur) => ({ project: next, past: [...cur.past.slice(-50), cur.project], future: [], lastRoute: r, dirty: true }));
    s.notify(r.failed.length ? t('toast.netRouteFail', { net: netName }) : t('toast.netRouted', { net: netName }));
    return r;
  },
  setNetWidth: (netName, width) => {
    const s = get();
    const nets = s.project.nets.map((n) => (n.name === netName ? (width ? { ...n, width } : { name: n.name, pins: n.pins }) : n));
    const hadNetTracks = s.project.tracks.some((tr) => tr.net === netName);
    let next: Project = { ...s.project, nets };
    let route: RouteResult | null = s.lastRoute;
    if (hadNetTracks) {
      const r = routeSingleNet(next, netName);
      next = { ...next, tracks: r.tracks, vias: r.vias };
      route = r;
      if (r.failed.length) s.notify(t('toast.netRouteFail', { net: netName }));
    }
    set((cur) => ({ project: next, past: [...cur.past.slice(-50), cur.project], future: [], lastRoute: route, dirty: true }));
  },
  renameNet: (oldName, newName) => {
    const s = get();
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) return false;
    if (!s.project.nets.some((n) => n.name === oldName)) return false;
    if (s.project.nets.some((n) => n.name !== oldName && n.name.toLowerCase() === trimmed.toLowerCase())) {
      s.notify(t('toast.netNameDup', { name: trimmed }));
      return false;
    }
    const next: Project = {
      ...s.project,
      nets: s.project.nets.map((n) => (n.name === oldName ? { ...n, name: trimmed } : n)),
      tracks: s.project.tracks.map((tr) => (tr.net === oldName ? { ...tr, net: trimmed } : tr)),
      vias: s.project.vias.map((v) => (v.net === oldName ? { ...v, net: trimmed } : v)),
    };
    set((cur) => ({
      project: next,
      past: [...cur.past.slice(-50), cur.project],
      future: [],
      highlightNet: cur.highlightNet === oldName ? trimmed : cur.highlightNet,
      dirty: true,
    }));
    get().notify(t('toast.netRenamed', { old: oldName, name: trimmed }));
    return true;
  },
  clearNetTracks: (netName) => {
    const s = get();
    const next = {
      ...s.project,
      tracks: s.project.tracks.filter((tr) => tr.net !== netName),
      vias: s.project.vias.filter((v) => v.net !== netName),
    };
    set((cur) => ({ project: next, past: [...cur.past.slice(-50), cur.project], future: [], lastRoute: null, dirty: true }));
    s.notify(t('toast.netCleared', { net: netName }));
  },
  clearRoutes: () => {
    set((cur) => ({ project: { ...cur.project, tracks: [], vias: [] }, past: [...cur.past.slice(-50), cur.project], future: [], lastRoute: null, highlightNet: null, dirty: true }));
  },
  addManualRoute: (tracks, vias, nextNets, mergedFrom) => {
    if (!tracks.length && !vias.length) return;
    const s = get();
    const netLabel = tracks[0]?.net ?? vias[0]?.net ?? '';
    const existingTracks = mergedFrom && netLabel
      ? s.project.tracks.map((tr) => (tr.net === mergedFrom ? { ...tr, net: netLabel } : tr))
      : s.project.tracks;
    const existingVias = mergedFrom && netLabel
      ? s.project.vias.map((v) => (v.net === mergedFrom ? { ...v, net: netLabel } : v))
      : s.project.vias;
    const next: Project = {
      ...s.project,
      ...(nextNets ? { nets: nextNets } : {}),
      tracks: [...existingTracks, ...tracks],
      vias: [...existingVias, ...vias],
    };
    set((cur) => ({ project: next, past: [...cur.past.slice(-50), cur.project], future: [], lastRoute: null, dirty: true }));
    if (netLabel) get().notify(t('toast.traceAdded', { net: netLabel }));
  },
  deleteTrackAt: (index) => {
    const s = get();
    if (index < 0 || index >= s.project.tracks.length) return;
    const target = s.project.tracks[index];
    const tracks = s.project.tracks.filter((_, i) => i !== index);
    set((cur) => ({
      project: { ...cur.project, tracks },
      past: [...cur.past.slice(-50), cur.project],
      future: [],
      lastRoute: null,
      dirty: true,
    }));
    get().notify(t('toast.trackDeleted', { net: target.net }));
  },
  setBoard: (width, height) => {
    const s = get();
    const w = Math.min(200, Math.max(10, Number.isFinite(width) ? Math.round(width) : 50));
    const h = Math.min(200, Math.max(10, Number.isFinite(height) ? Math.round(height) : 40));
    if (w === s.project.board.width && h === s.project.board.height) return;
    const hadTracks = s.project.tracks.length > 0 || s.project.vias.length > 0;
    const margin = 0.4;
    const copperFits = !s.project.holes
      && s.project.tracks.every((tr) => tr.points.every(([x, y]) => x >= margin && y >= margin && x <= w - margin && y <= h - margin))
      && s.project.vias.every((v) => v.x >= margin && v.y >= margin && v.x <= w - margin && v.y <= h - margin);
    const keepCopper = hadTracks && copperFits;
    set((cur) => ({
      project: {
        ...cur.project,
        board: { width: w, height: h },
        tracks: keepCopper ? cur.project.tracks : [],
        vias: keepCopper ? cur.project.vias : [],
      },
      past: [...cur.past.slice(-50), cur.project],
      future: [],
      lastRoute: keepCopper ? cur.lastRoute : null,
      dirty: true,
    }));
    get().notify(t(hadTracks && !keepCopper ? 'toast.boardResizedReroute' : 'toast.boardResized', { w, h }));
  },
  fitBoardToParts: () => {
    const s = get();
    const { width: w, height: h, dx, dy } = computeFitBoard(s.project);
    const shiftedParts = s.project.parts.map((p) => ({
      ...p,
      x: Math.round((p.x + dx) * 1000) / 1000,
      y: Math.round((p.y + dy) * 1000) / 1000,
    }));
    const shiftedTracks = s.project.tracks.map((tr) => ({
      ...tr,
      points: tr.points.map(([x, y]): [number, number] => [Math.round((x + dx) * 1000) / 1000, Math.round((y + dy) * 1000) / 1000]),
    }));
    const shiftedVias = s.project.vias.map((v) => ({
      ...v,
      x: Math.round((v.x + dx) * 1000) / 1000,
      y: Math.round((v.y + dy) * 1000) / 1000,
    }));
    const shiftedTexts = s.project.texts?.map((tx) => ({
      ...tx,
      x: Math.round((tx.x + dx) * 1000) / 1000,
      y: Math.round((tx.y + dy) * 1000) / 1000,
    }));
    const margin = 0.4;
    const hadTracks = shiftedTracks.length > 0 || shiftedVias.length > 0;
    const copperFits = !s.project.holes
      && shiftedTracks.every((tr) => tr.points.every(([x, y]) => x >= margin && y >= margin && x <= w - margin && y <= h - margin))
      && shiftedVias.every((v) => v.x >= margin && v.y >= margin && v.x <= w - margin && v.y <= h - margin);
    const keepCopper = hadTracks && copperFits;
    set((cur) => ({
      project: {
        ...cur.project,
        board: { width: w, height: h },
        parts: shiftedParts,
        tracks: keepCopper ? shiftedTracks : [],
        vias: keepCopper ? shiftedVias : [],
        ...(shiftedTexts ? { texts: shiftedTexts } : {}),
      },
      past: [...cur.past.slice(-50), cur.project],
      future: [],
      lastRoute: keepCopper ? cur.lastRoute : null,
      dirty: true,
    }));
    get().notify(t(hadTracks && !keepCopper ? 'toast.boardResizedReroute' : 'toast.boardResized', { w, h }));
  },
  setPour: (on) => { const s = get(); s.commit({ ...s.project, pour: on }); },
  setHoles: (on) => {
    const s = get();
    const hadTracks = s.project.tracks.length > 0;
    let p: Project = { ...s.project, holes: on };
    let route: RouteResult | null = s.lastRoute;
    const holes = mountingHoles(p);
    if (on && !holes.length) s.notify(t('toast.holesSmall'));
    if (on && holes.length) {
      // 구멍 자리에 걸린 부품만 다시 배치하고, 배선이 있었다면 구멍을 피해 다시 배선
      const keep = new Set(p.parts.filter((x) => !hitsHole(holes, partBox(x), 0.5)).map((x) => x.ref));
      const moved = p.parts.length - keep.size;
      if (moved) p = autoPlace(p, keep);
      if (hadTracks) {
        const r = autoRoute({ ...p, tracks: [], vias: [] });
        p = { ...p, tracks: r.tracks, vias: r.vias };
        route = r;
      }
      if (moved) s.notify(t('toast.holesMoved', { n: moved }));
    }
    set((cur) => ({ project: p, past: [...cur.past.slice(-50), cur.project], future: [], lastRoute: route, dirty: true }));
  },
  addSilkText: (rawText, layer = 'top', size = 1.5) => {
    const text = rawText.trim().slice(0, 48);
    if (!text) return;
    const s = get();
    const cur = s.project.texts ?? [];
    const { width: bw, height: bh } = s.project.board;
    const clampedSize = Math.min(6, Math.max(0.8, Number(size) || 1.5));
    const entry: SilkText = {
      id: `txt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      text,
      x: roundCoord(Math.max(2, Math.min(bw - 10, 3 + (cur.length % 4) * 2))),
      y: roundCoord(Math.max(2, Math.min(bh - clampedSize - 2, 3 + cur.length * (clampedSize + 1.4)))),
      size: clampedSize,
      layer,
    };
    s.commit({ ...s.project, texts: [...cur, entry] });
  },
  updateSilkText: (id, patch, record = true) => {
    const s = get();
    const cur = s.project.texts ?? [];
    if (!cur.some((tx) => tx.id === id)) return;
    const texts = cur.map((tx) => {
      if (tx.id !== id) return tx;
      const next: SilkText = { ...tx, ...patch };
      if (typeof next.text === 'string') next.text = next.text.trim().slice(0, 48);
      if (next.size !== undefined) next.size = Math.min(6, Math.max(0.8, Number(next.size) || 1.5));
      return next;
    }).filter((tx) => tx.text.length > 0);
    const nextProj = { ...s.project, texts: texts.length ? texts : undefined };
    if (record) s.commit(nextProj);
    else set({ project: nextProj, dirty: true });
  },
  deleteSilkText: (id) => {
    const s = get();
    const cur = s.project.texts ?? [];
    const texts = cur.filter((tx) => tx.id !== id);
    if (texts.length === cur.length) return;
    s.commit({ ...s.project, texts: texts.length ? texts : undefined });
  },
  setName: (name) => set((s) => ({ project: { ...s.project, name }, dirty: true })),
  newProject: () => set((cur) => ({
    project: emptyProject(),
    past: [...cur.past.slice(-50), cur.project],
    future: [],
    dirty: false,
    sessionGen: cur.sessionGen + 1,
    messages: [],
    selected: null,
    selectedRefs: [],
    highlightNet: null,
    tool: 'select',
    lastRoute: null,
  })),
  loadProject: (p) => {
    const clean = sanitizeProject(p);
    if (!clean) return;
    set((cur) => ({
      project: clean,
      past: [...cur.past.slice(-50), cur.project],
      future: [],
      dirty: false,
      sessionGen: cur.sessionGen + 1,
      selected: null,
      selectedRefs: [],
      highlightNet: null,
      tool: 'select',
      lastRoute: null,
    }));
  },
  pushMessage: (m) => set((s) => ({ messages: [...s.messages, m] })),
  trimMessages: (len) => set((s) => ({ messages: s.messages.slice(0, Math.max(0, len)) })),
  clearChat: () => set((s) => ({ messages: [], sessionGen: s.sessionGen + 1 })),
  setSettings: (settings) => {
    save('ezboard.settings', forLocalStorage(settings));
    void saveKeys(settings.keys);
    set({ settings });
  },
  setView: (view) => set((s) => ({ view, highlightNet: null, tool: view === 'real' ? 'select' : s.tool })),
  setRealSide: (realSide) => set({ realSide }),
  toggleRealSide: () => set((s) => ({ realSide: s.realSide === 'top' ? 'bottom' : 'top' })),
  setStage: (stage) => set((s) => ({ stage, highlightNet: null, tool: stage === 'sch' ? 'select' : s.tool })),
  setTool: (tool) => set({ tool }),
  setTraceLayer: (traceLayer) => set({ traceLayer }),
  toggleTraceLayer: () => set((s) => ({ traceLayer: s.traceLayer === 'top' ? 'bottom' : 'top' })),
  toggleRuler: () => set((s) => ({ tool: s.tool === 'ruler' ? 'select' : 'ruler', stage: 'pcb', view: 'edit' })),
  toggleTraceTool: () => set((s) => ({ tool: s.tool === 'trace' ? 'select' : 'trace', stage: 'pcb', view: 'edit' })),
  setAppearance: (appearance) => { try { localStorage.setItem('ezboard.appearance', appearance); } catch { /* 무시 */ } set({ appearance }); },
  requestFit: () => set((s) => ({ fitTick: s.fitTick + 1 })),
  moveSchPart: (ref, x, y, current) => {
    const s = get();
    const old = current[ref] ?? { x, y, rot: 0 };
    s.commit({ ...s.project, sch: { ...current, [ref]: { ...old, x, y } } });
  },
  moveSchParts: (positions, current) => {
    const s = get();
    const nextSch = { ...current };
    let changed = false;
    for (const [ref, pos] of Object.entries(positions)) {
      const old = current[ref] ?? { x: pos.x, y: pos.y, rot: 0 };
      if (old.x !== pos.x || old.y !== pos.y) {
        nextSch[ref] = { ...old, x: pos.x, y: pos.y };
        changed = true;
      }
    }
    if (changed) s.commit({ ...s.project, sch: nextSch });
  },
  rotateSchPart: (ref) => {
    const s = get();
    const part = s.project.parts.find((p) => p.ref === ref);
    if (!part) return;
    const cur = layoutSchematic(s.project.parts, s.project.nets, s.project.sch ?? {});
    const box = !symbolFor(part.type).rotatable;
    const rot = box ? (cur[ref].rot === 180 ? 0 : 180) : (cur[ref].rot + 90) % 360;
    if (box) s.notify(t('toast.boxFlip'));
    s.commit({ ...s.project, sch: { ...cur, [ref]: { ...cur[ref], rot } } });
  },
  relayoutSchematic: () => {
    const s = get();
    s.commit({ ...s.project, sch: layoutSchematic(s.project.parts, s.project.nets, {}) });
  },
  connectSchPins: (a, b) => {
    const s = get();
    const r = connectPins(s.project, a, b);
    if (!r.ok) {
      if (r.reason === 'same') s.notify(t('toast.wireSame', { net: r.a! }));
      if (r.reason === 'short') s.notify(t('toast.wireShort', { a: r.a!, b: r.b! }));
      return false;
    }
    set((cur) => ({ project: r.project, past: [...cur.past.slice(-50), cur.project], future: [], lastRoute: null, dirty: true }));
    get().notify(r.merged ? t('toast.wireMerged', { a: r.merged, b: r.net }) : t('toast.wireAdded', { a: `${a.ref}.${a.name}`, b: `${b.ref}.${b.name}`, net: r.net }));
    return true;
  },
  disconnectSchPin: (pin) => {
    const s = get();
    const r = disconnectPin(s.project, pin);
    if (!r) return;
    set((cur) => ({ project: r.project, past: [...cur.past.slice(-50), cur.project], future: [], lastRoute: null, dirty: true }));
    get().notify(t('toast.wireRemoved', { pin: `${pin.ref}.${pin.name}`, net: r.net }));
  },
  toggleLayer: (k) => set((s) => ({ showLayer: { ...s.showLayer, [k]: !s.showLayer[k] } })),
  notify: (toast) => {
    clearTimeout(toastTimer);
    set({ toast, lastToast: toast });
    toastTimer = setTimeout(() => set({ toast: null }), 3500);
  },
}));

// 데스크톱: AI 키는 운영체제 보안 저장소에서 읽고, localStorage에 남은 예전 평문 키는 옮긴 뒤 지운다
void loadKeys(useStore.getState().settings.keys).then((r) => {
  if (!r) return;
  const settings = { ...useStore.getState().settings, keys: r.keys };
  useStore.setState({ settings });
  save('ezboard.settings', forLocalStorage(settings));
}).catch(() => { /* 보안 저장소를 못 쓰면 예전처럼 */ });

// 자동 저장 (프로젝트는 350ms 디바운스 + 창 닫힘 시 즉시 반영)
let projectSaveTimer: ReturnType<typeof setTimeout> | undefined;
function flushProjectSave() {
  if (projectSaveTimer) {
    clearTimeout(projectSaveTimer);
    projectSaveTimer = undefined;
    save('ezboard.project', useStore.getState().project);
  }
}
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', flushProjectSave);
  window.addEventListener('pagehide', flushProjectSave);
}
useStore.subscribe((s, prev) => {
  if (s.project !== prev.project) {
    clearTimeout(projectSaveTimer);
    projectSaveTimer = setTimeout(() => {
      projectSaveTimer = undefined;
      save('ezboard.project', useStore.getState().project);
    }, 350);
  }
  if (s.messages !== prev.messages) saveChatSafe(s.messages);
});
