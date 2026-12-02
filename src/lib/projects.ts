// 다중 프로젝트 로컬 보관함 + 서버 없는 URL 해시(#p=...) 압축 공유
import type { Project } from '../types';
import { sanitizeProject } from '../store';

const LIB_KEY = 'ezboard.library.v1';
const MAX_SAVED = 20;

export interface SavedProjectEntry {
  id: string;
  name: string;
  updatedAt: number;
  partsCount: number;
  board: { width: number; height: number };
  project: Project;
}

export function listSavedProjects(): SavedProjectEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(LIB_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((x): x is SavedProjectEntry => !!x && typeof x === 'object' && typeof x.id === 'string' && !!x.project)
      .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  } catch {
    return [];
  }
}

function writeLibrary(entries: SavedProjectEntry[]) {
  try {
    localStorage.setItem(LIB_KEY, JSON.stringify(entries.slice(0, MAX_SAVED)));
  } catch { /* 저장 공간 초과 시 무시 */ }
}

/** 프로젝트를 보관함에 저장(같은 id 또는 같은 이름 덮어쓰기, forceNew면 새 항목 생성) */
export function saveProjectToLibrary(project: Project, opts?: { id?: string; forceNew?: boolean }): SavedProjectEntry {
  const list = listSavedProjects();
  const now = Date.now();
  const id = !opts?.forceNew && opts?.id ? opts.id : `p_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const entry: SavedProjectEntry = {
    id,
    name: project.name || 'Untitled',
    updatedAt: now,
    partsCount: project.parts.length,
    board: { ...project.board },
    project,
  };
  const next = [entry, ...list.filter((e) => e.id !== id)];
  writeLibrary(next);
  return entry;
}

export function deleteProjectFromLibrary(id: string): SavedProjectEntry[] {
  const next = listSavedProjects().filter((e) => e.id !== id);
  writeLibrary(next);
  return next;
}

// ── 서버 없는 URL 해시 공유 (#p=...) ──

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function compressDeflate(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    await writer.write(new Uint8Array(data));
    await writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function decompressDeflate(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    await writer.write(new Uint8Array(data));
    await writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

/** 프로젝트를 URL 해시 문자열(#p=...)로 압축 인코딩 (트랙은 로드 시 자동 배선 가능하므로 생략해 링크 길이 최소화) */
export async function encodeProjectHash(project: Project): Promise<string> {
  const compact = {
    name: project.name,
    board: project.board,
    parts: project.parts,
    nets: project.nets,
    pour: project.pour,
    holes: project.holes,
    sch: project.sch,
  };
  const raw = new TextEncoder().encode(JSON.stringify(compact));
  const compressed = await compressDeflate(raw);
  if (compressed && compressed.length < raw.length) {
    return `#p=z:${bytesToBase64Url(compressed)}`;
  }
  return `#p=j:${bytesToBase64Url(raw)}`;
}

/** URL 해시(#p=...)에서 프로젝트 복원 */
export async function decodeProjectHash(hash: string): Promise<Project | null> {
  const m = hash.match(/^#?p=([zj]):([A-Za-z0-9_-]+)$/);
  if (!m) return null;
  try {
    const bytes = base64UrlToBytes(m[2]);
    const raw = m[1] === 'z' ? await decompressDeflate(bytes) : bytes;
    if (!raw) return null;
    const json = JSON.parse(new TextDecoder().decode(raw));
    return sanitizeProject(json);
  } catch {
    return null;
  }
}
