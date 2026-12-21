// 공통 풋프린트 타입 및 스루홀(THT) 패키지 빌더 헬퍼
export interface Pad {
  num: number;
  pin: string;            // 핀 이름. 같은 이름의 패드는 내부적으로 연결된 것으로 취급
  x: number;
  y: number;
  w: number;
  h: number;
  shape: 'circle' | 'rect' | 'oval';
  drill: number;          // 스루홀 드릴 지름 (mm)
}

export type SilkShape =
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'circle'; x: number; y: number; r: number };

export interface KeepoutZone {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  reason: string;
}

export interface Footprint {
  name: string;
  pads: Pad[];
  silk: SilkShape[];
  w: number;              // 점유 영역 (courtyard) 크기
  h: number;
  /** 보드 실크스크린에 핀 이름(VCC, GND 등)을 함께 인쇄 */
  pinLabels?: boolean;
  /** 구리 채우기·배선 금지 영역 (예: ESP32 Wi-Fi 안테나) */
  keepout?: KeepoutZone[];
}

export interface PartDef {
  type: string;
  name: string;           // 한국어 이름
  category: string;
  prefix: string;         // 기본 참조 접두사
  defaultValue: string;
  desc: string;           // 초보자용 설명
  pinHelp?: string;       // 핀 설명
  footprint: Footprint;
}

export const PAD = 1.8;
export const DRILL = 0.9;

export function line(x1: number, y1: number, x2: number, y2: number): SilkShape {
  return { kind: 'line', x1, y1, x2, y2 };
}

export function rect(cx: number, cy: number, w: number, h: number): SilkShape[] {
  const l = cx - w / 2, r = cx + w / 2, t = cy - h / 2, b = cy + h / 2;
  return [line(l, t, r, t), line(r, t, r, b), line(r, b, l, b), line(l, b, l, t)];
}

/** 일렬로 늘어선 스루홀 패드 (가로 방향, 중심 정렬) */
export function inline(pins: string[], pitch: number, pad = PAD, drill = DRILL): Pad[] {
  const n = pins.length;
  return pins.map((pin, i) => ({
    num: i + 1,
    pin,
    x: (i - (n - 1) / 2) * pitch,
    y: 0,
    w: pad,
    h: pad,
    shape: i === 0 ? 'rect' : 'circle',
    drill,
  }));
}

/** DIP 패키지 (300mil 기본). 1번 핀은 왼쪽 아래, 반시계 방향 */
export function dip(pins: string[], rowSpacing = 7.62): Footprint {
  const n = pins.length;
  const half = n / 2;
  const pads: Pad[] = pins.map((pin, i) => {
    const bottom = i < half;
    const idx = bottom ? i : n - 1 - i;
    return {
      num: i + 1,
      pin,
      x: (idx - (half - 1) / 2) * 2.54,
      y: bottom ? rowSpacing / 2 : -rowSpacing / 2,
      w: 1.6,
      h: 2.0,
      shape: i === 0 ? 'rect' : 'oval',
      drill: 0.8,
    };
  });
  const bw = half * 2.54 + 0.4;
  const bh = rowSpacing - 2.6;
  const silk = [...rect(0, 0, bw, bh), { kind: 'circle', x: -bw / 2, y: 0, r: 0.8 } as SilkShape];
  return { name: `DIP-${n}`, pads, silk, w: bw + 1, h: rowSpacing + 2.4 };
}

export function twoPinAxial(a: string, b: string, pitch: number, bodyW: number, bodyH: number, band = false): Footprint {
  const pads = inline([a, b], pitch);
  const silk = [
    ...rect(0, 0, bodyW, bodyH),
    line(-pitch / 2 + 1.1, 0, -bodyW / 2, 0),
    line(bodyW / 2, 0, pitch / 2 - 1.1, 0),
  ];
  if (band) silk.push(line(-bodyW / 2 + 0.8, -bodyH / 2, -bodyW / 2 + 0.8, bodyH / 2));
  return { name: `Axial_P${pitch}`, pads, silk, w: pitch + PAD + 0.6, h: Math.max(bodyH, PAD) + 0.8 };
}

export function radial(a: string, b: string, pitch: number, r: number, plusMark = false): Footprint {
  const pads = inline([a, b], pitch);
  const silk: SilkShape[] = [{ kind: 'circle', x: 0, y: 0, r }];
  if (plusMark) {
    const px = -r - 0.9, py = -r + 0.6;
    silk.push(line(px - 0.5, py, px + 0.5, py), line(px, py - 0.5, px, py + 0.5));
  }
  return { name: `Radial_D${r * 2}`, pads, silk, w: r * 2 + (plusMark ? 3.0 : 1), h: r * 2 + 1 };
}

export function header(n: number): Footprint {
  const pins = Array.from({ length: n }, (_, i) => String(i + 1));
  const pads = inline(pins, 2.54, 1.7, 1.0);
  const w = n * 2.54;
  return { name: `PinHeader_1x${n}`, pads, silk: rect(0, 0, w, 2.54), w: w + 0.6, h: 3.2 };
}

export function to92(pins: string[]): Footprint {
  const pads = inline(pins, 2.54, 1.6, 0.8);
  const silk: SilkShape[] = [line(-2.4, 1.6, 2.4, 1.6), { kind: 'circle', x: 0, y: 0, r: 2.6 }];
  return { name: 'TO-92', pads, silk, w: 7, h: 6 };
}

export function to220(pins: string[]): Footprint {
  const pads = inline(pins, 2.54, 1.9, 1.1);
  return { name: 'TO-220', pads, silk: [...rect(0, 0, 10.2, 4.6), line(-5.1, -1.3, 5.1, -1.3)], w: 11, h: 5.4 };
}

/** TO-220-5 스태거드(지그재그) 5핀 전력 IC 패키지 (예: TDA2030) */
export function to220_5(pins: string[]): Footprint {
  const pads: Pad[] = pins.map((pin, i) => ({
    num: i + 1,
    pin,
    x: (i - 2) * 1.7,
    y: i % 2 === 0 ? 1.27 : -1.27,
    w: 1.4,
    h: 1.4,
    shape: i === 0 ? 'rect' : 'circle',
    drill: 0.9,
  }));
  return {
    name: 'TO-220-5',
    pads,
    silk: [...rect(0, 0, 10.4, 5.2), line(-5.2, -1.8, 5.2, -1.8)],
    w: 11.4,
    h: 6.2,
  };
}

export function tactile(size = 6, pitchX = 6.5, pitchY = 4.5): Footprint {
  const p = (num: number, pin: string, x: number, y: number): Pad => ({
    num, pin, x, y, w: 2, h: 2, shape: num === 1 ? 'rect' : 'circle', drill: 1.0,
  });
  const hx = pitchX / 2, hy = pitchY / 2;
  return {
    name: `SW_Tactile_${size}mm`,
    pads: [p(1, '1', -hx, -hy), p(2, '1', hx, -hy), p(3, '2', -hx, hy), p(4, '2', hx, hy)],
    silk: [...rect(0, 0, size, size), { kind: 'circle', x: 0, y: 0, r: size * 0.3 }],
    w: Math.max(size, pitchX + 2) + 0.8,
    h: Math.max(size, pitchY + 2) + 0.8,
  };
}

export function nano(): Footprint {
  const left = ['D13', '3V3', 'AREF', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V', 'RST', 'GND', 'VIN'];
  const right = ['D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'GND', 'RST', 'D0', 'D1'];
  const pads: Pad[] = [];
  left.forEach((pin, i) => pads.push({ num: i + 1, pin, x: -7.62, y: (i - 7) * 2.54, w: 1.7, h: 1.7, shape: i === 0 ? 'rect' : 'circle', drill: 1.0 }));
  right.forEach((pin, i) => pads.push({ num: 16 + i, pin, x: 7.62, y: (i - 7) * 2.54, w: 1.7, h: 1.7, shape: 'circle', drill: 1.0 }));
  return {
    name: 'Arduino_Nano',
    pads,
    silk: [...rect(0, 0, 18, 43.2), ...rect(0, -20, 7.6, 6)],
    w: 18.6, h: 46.6,
  };
}

/** 두 줄 핀 모듈 (위에서 본 배치). left/right는 위→아래 순서 */
export function module2(name: string, left: string[], right: string[], rowSpacing: number, bodyW: number, bodyH: number, offsetY = 0): Footprint {
  const pads: Pad[] = [];
  const n = left.length;
  left.forEach((pin, i) => pads.push({ num: i + 1, pin, x: -rowSpacing / 2, y: (i - (n - 1) / 2) * 2.54 + offsetY, w: 1.7, h: 1.7, shape: i === 0 ? 'rect' : 'circle', drill: 1.0 }));
  const m = right.length;
  right.forEach((pin, i) => pads.push({ num: n + m - i, pin, x: rowSpacing / 2, y: (i - (m - 1) / 2) * 2.54 + offsetY, w: 1.7, h: 1.7, shape: 'circle', drill: 1.0 }));
  pads.sort((a, b) => a.num - b.num);
  return { name, pads, silk: rect(0, 0, bodyW, bodyH), w: bodyW + 0.6, h: bodyH + 0.6 };
}

/** 이름 붙은 핀 헤더 (모듈 연결용 — 보드 실크스크린에 핀 이름 인쇄) */
export function namedHeader(pins: string[], name: string): Footprint {
  return { ...header(pins.length), name, pads: inline(pins, 2.54, 1.7, 1.0), pinLabels: true };
}

/** 5.08mm 피치 나사 단자대 (2~4핀) */
export function screwTerminal(pins: string[], name?: string): Footprint {
  const n = pins.length;
  const bw = n * 5.08 + 0.4;
  return {
    name: name ?? `TerminalBlock_${n}P_5.08`,
    pads: inline(pins, 5.08, 2.6, 1.3),
    silk: rect(0, 0, bw, 7.6),
    w: bw + 1.0,
    h: 8.6,
    pinLabels: true,
  };
}

/** JST-XH 2.5mm 슈라우드 커넥터 (극성 노치 표시 포함) */
export function jstXh(n: number, pinNames?: string[]): Footprint {
  const pins = pinNames ?? Array.from({ length: n }, (_, i) => String(i + 1));
  const pads = inline(pins, 2.5, 1.7, 0.9);
  const bw = n * 2.5 + 2.4;
  const bh = 5.8;
  const silk: SilkShape[] = [
    ...rect(0, 0, bw, bh),
    line(-bw / 4, -bh / 2, -bw / 4, -bh / 2 + 1.1),
    line(bw / 4, -bh / 2, bw / 4, -bh / 2 + 1.1),
    line(-bw / 4, -bh / 2 + 1.1, bw / 4, -bh / 2 + 1.1),
  ];
  return { name: `JST_XH_1x${n}`, pads, silk, w: bw + 0.8, h: bh + 0.8, ...(pinNames ? { pinLabels: true } : {}) };
}

/** 2열 핀 헤더 (2×cols, 2.54mm 격자) */
export function header2x(cols: number, pinNames?: string[], name?: string): Footprint {
  const pads: Pad[] = [];
  for (let c = 0; c < cols; c++) {
    const x = (c - (cols - 1) / 2) * 2.54;
    const n1 = c * 2 + 1;
    const n2 = c * 2 + 2;
    pads.push({ num: n1, pin: pinNames?.[n1 - 1] ?? String(n1), x, y: -1.27, w: 1.7, h: 1.7, shape: n1 === 1 ? 'rect' : 'circle', drill: 1.0 });
    pads.push({ num: n2, pin: pinNames?.[n2 - 1] ?? String(n2), x, y: 1.27, w: 1.7, h: 1.7, shape: 'circle', drill: 1.0 });
  }
  const bw = cols * 2.54;
  const bh = 5.08;
  return { name: name ?? `PinHeader_2x${cols}`, pads, silk: rect(0, 0, bw, bh), w: bw + 0.6, h: bh + 0.8, ...(pinNames ? { pinLabels: true } : {}) };
}
