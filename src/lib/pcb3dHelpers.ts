// 3D PCB 시각화를 위한 순수 계산 헬퍼 (저항 색띠, LED 색상, 솔더마스크 테마, 보드 자동 맞춤)
import type { Project } from '../types';
import { partBox } from './library';
import { GRID, snap, suggestBoardSize } from './geometry';
import { HOLE_INSET, HOLE_D, HOLE_KEEP } from './features';

export type SoldermaskThemeId = 'green' | 'black' | 'blue' | 'red' | 'white';

export interface SoldermaskTheme {
  id: SoldermaskThemeId;
  swatch: string;
  mask: string;
  copper: string;
  pour: string;
  silk: string;
  edge: string;
  roughness: number;
}

export const SOLDERMASK_THEMES: Record<SoldermaskThemeId, SoldermaskTheme> = {
  green: {
    id: 'green',
    swatch: '#1c6e3b',
    mask: '#185e32',
    copper: '#2da35a',
    pour: '#238247',
    silk: '#f4f6f2',
    edge: '#b8a878',
    roughness: 0.34,
  },
  black: {
    id: 'black',
    swatch: '#22262c',
    mask: '#1b1e23',
    copper: '#343a44',
    pour: '#272c34',
    silk: '#eef1f5',
    edge: '#9e926d',
    roughness: 0.45,
  },
  blue: {
    id: 'blue',
    swatch: '#164d8f',
    mask: '#13427a',
    copper: '#2672c7',
    pour: '#1c5ba3',
    silk: '#f5f8fc',
    edge: '#b8a878',
    roughness: 0.34,
  },
  red: {
    id: 'red',
    swatch: '#962229',
    mask: '#821c22',
    copper: '#c43b43',
    pour: '#a62c34',
    silk: '#f8f5f2',
    edge: '#b8a878',
    roughness: 0.34,
  },
  white: {
    id: 'white',
    swatch: '#e5e7eb',
    mask: '#e4e6ea',
    copper: '#cfd4dc',
    pour: '#d8dce3',
    silk: '#1f2328',
    edge: '#b8a878',
    roughness: 0.38,
  },
};

const BAND_COLORS = [
  '#1b1b1b', // 0 black
  '#7c3f1c', // 1 brown
  '#d12c2c', // 2 red
  '#ea6c15', // 3 orange
  '#e6c822', // 4 yellow
  '#238c43', // 5 green
  '#2563c9', // 6 blue
  '#7c3aed', // 7 violet
  '#7a828c', // 8 grey
  '#f1f3f5', // 9 white
];
const GOLD = '#d4af37';
const SILVER = '#c0c5ce';

/** "330Ω", "4.7k", "10kΩ", "1M", "2R2" 같은 저항 값 문자열을 옴(Ω) 숫자로 파싱 */
export function parseResistanceOhms(value: string): number | null {
  const s = value.trim().toLowerCase().replace(/ω|ohm|ohms|Ω/g, '').replace(/,/g, '');
  if (!s) return null;
  // R/K/M 소수점 표기 (예: 4k7, 2r2, 1m5)
  const embedded = s.match(/(\d+)\s*([rkm])\s*(\d+)/);
  if (embedded) {
    const base = Number(`${embedded[1]}.${embedded[3]}`);
    const mult = embedded[2] === 'k' ? 1e3 : embedded[2] === 'm' ? 1e6 : 1;
    return Number.isFinite(base) && base > 0 ? base * mult : null;
  }
  const m = s.match(/(\d+(?:\.\d+)?)\s*([kmg])?/);
  if (!m) return null;
  const num = Number(m[1]);
  if (!Number.isFinite(num) || num <= 0) return null;
  const u = m[2];
  const mult = u === 'k' ? 1e3 : u === 'm' ? 1e6 : u === 'g' ? 1e9 : 1;
  return num * mult;
}

/** 저항 값 문자열에서 4색띠 색상 배열 [d1, d2, mult, tol]을 반환 */
export function resistorColorBands(value: string): [string, string, string, string] {
  const ohms = parseResistanceOhms(value) ?? 1000;
  if (ohms < 1) {
    const scaled = Math.round(ohms * 100);
    const d1 = Math.floor(scaled / 10) % 10;
    const d2 = scaled % 10;
    return [BAND_COLORS[d1] ?? BAND_COLORS[1], BAND_COLORS[d2] ?? BAND_COLORS[0], SILVER, GOLD];
  }
  let v = ohms;
  let exp = 0;
  while (v >= 100) { v /= 10; exp++; }
  while (v < 10) { v *= 10; exp--; }
  const rounded = Math.round(v);
  let d1 = Math.floor(rounded / 10);
  let d2 = rounded % 10;
  if (d1 >= 10) {
    d1 = 1;
    d2 = 0;
    exp++;
  }
  const multColor = exp === -1 ? GOLD : exp === -2 ? SILVER : (BAND_COLORS[Math.max(0, Math.min(9, exp))] ?? BAND_COLORS[2]);
  return [BAND_COLORS[d1] ?? BAND_COLORS[1], BAND_COLORS[d2] ?? BAND_COLORS[0], multColor, GOLD];
}

/** LED 값 문자열(한국어/영어 색상명)에서 3D 돔/발광 색상을 추출 */
export function parseLedColor(value: string): { body: string; emissive: string } {
  const s = value.toLowerCase();
  if (/초록|녹색|green|grn/.test(s)) return { body: '#22c55e', emissive: '#16a34a' };
  if (/파랑|파란|청색|blue|blu/.test(s)) return { body: '#3b82f6', emissive: '#1d4ed8' };
  if (/노랑|노란|황색|yellow|yel/.test(s)) return { body: '#eab308', emissive: '#ca8a04' };
  if (/주황|오렌지|orange|amber/.test(s)) return { body: '#f97316', emissive: '#ea580c' };
  if (/흰|하양|백색|white|warm|cool/.test(s)) return { body: '#f1f5f9', emissive: '#cbd5e1' };
  if (/보라|자주|uv|purple|violet/.test(s)) return { body: '#a855f7', emissive: '#7e22ce' };
  if (/분홍|핑크|pink/.test(s)) return { body: '#ec4899', emissive: '#be185d' };
  if (/시안|하늘|청록|cyan/.test(s)) return { body: '#06b6d4', emissive: '#0891b2' };
  return { body: '#ef4444', emissive: '#dc2626' };
}

/** 현재 배치된 부품들을 감싸는 최적의 보드 크기와 부품 이동 오프셋 계산 */
export function computeFitBoard(project: Project): { width: number; height: number; dx: number; dy: number } {
  if (!project.parts.length) {
    return { width: 50, height: 40, dx: 0, dy: 0 };
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of project.parts) {
    const b = partBox(p);
    minX = Math.min(minX, b.x1);
    minY = Math.min(minY, b.y1);
    maxX = Math.max(maxX, b.x2);
    maxY = Math.max(maxY, b.y2);
  }
  // 나사 구멍이 켜져 있으면 네 귀퉁이 간섭을 피할 수 있게 여유를 조금 더 둔다
  const holeMargin = project.holes ? HOLE_INSET + HOLE_D / 2 + HOLE_KEEP + 0.5 : 3.5;
  const margin = project.holes ? Math.max(4, Math.min(9, holeMargin)) : 3.5;
  const contentW = maxX - minX;
  const contentH = maxY - minY;
  const rawW = Math.ceil((contentW + margin * 2) / 5) * 5;
  const rawH = Math.ceil((contentH + margin * 2) / 5) * 5;
  const width = Math.min(200, Math.max(15, rawW));
  const height = Math.min(200, Math.max(15, rawH));

  // 새 보드 중앙에 부품을 정렬하되 그리드(1.27mm) 단위로 이동해 핀 정렬 유지
  const targetMinX = (width - contentW) / 2;
  const targetMinY = (height - contentH) / 2;
  const dx = snap(targetMinX - minX, GRID);
  const dy = snap(targetMinY - minY, GRID);
  return { width, height, dx, dy };
}

/** 추천 보드 크기 (부품이 없으면 기본 50x40) */
export function recommendedBoardSize(project: Project): { width: number; height: number } {
  if (!project.parts.length) return { width: 50, height: 40 };
  const s = suggestBoardSize(project.parts);
  return {
    width: Math.min(200, Math.max(10, s.width)),
    height: Math.min(200, Math.max(10, s.height)),
  };
}
