// 회로/PCB 데이터 모델. 단위는 모두 mm.

export type Layer = 'top' | 'bottom';

export interface Part {
  ref: string;        // R1, LED1, U1 ...
  type: string;       // 부품 라이브러리 키 (resistor, led, ne555 ...)
  value: string;      // 330Ω, 10uF, 빨강 ...
  x: number;          // 보드 위 중심 좌표
  y: number;
  rot: number;        // 0 | 90 | 180 | 270
  note?: string;      // AI가 남긴 설명
  /** 위치 잠금: 드래그·자동 배치 시 현재 위치와 회전을 유지 */
  locked?: boolean;
}

export interface Net {
  name: string;       // GND, VCC, NET1 ...
  pins: string[];     // "R1.1", "U1.VCC" ...
  /** 수동 지정 배선 굵기 (mm). 비우면 신호 0.4mm / 전원 0.8mm 자동 적용 */
  width?: number;
}

export interface Track {
  net: string;
  layer: Layer;
  width: number;
  points: [number, number][];
}

export interface Via {
  net: string;
  x: number;
  y: number;
}

export interface Board {
  width: number;
  height: number;
}

/** 회로도에서 부품 기호의 위치 (그리드 단위) */
export interface SchPos {
  x: number;
  y: number;
  rot: number;
}

/** 보드 실크스크린 커스텀 텍스트 라벨 */
export interface SilkText {
  id: string;
  text: string;
  x: number;
  y: number;
  size?: number;   // 글자 높이 (mm, 기본 1.5, 0.8~6.0)
  layer?: Layer;   // 'top' (기본) | 'bottom'
}

export interface Project {
  name: string;
  board: Board;
  parts: Part[];
  nets: Net[];
  tracks: Track[];
  vias: Via[];
  sch?: Record<string, SchPos>;
  /** 빈 곳을 GND 구리로 채우기 (양면) */
  pour?: boolean;
  /** 네 귀퉁이에 M3 고정 나사 구멍 */
  holes?: boolean;
  /** 보드 위 커스텀 실크스크린 텍스트 */
  texts?: SilkText[];
}

export interface AiCircuitSnapshot {
  name?: string;
  board?: Board;
  parts: { ref: string; type: string; value?: string; note?: string }[];
  nets: Net[];
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  circuitApplied?: boolean;
  circuit?: AiCircuitSnapshot;
  error?: boolean;
}

export type Provider = 'claude' | 'gemini' | 'openai';

export interface AiSettings {
  provider: Provider;
  keys: Record<Provider, string>;
  models: Record<Provider, string>;
  /** 연결 방식: API 키 / 로그인한 계정(데스크톱 앱에서 공식 CLI 사용) */
  auth: Record<Provider, AuthMode>;
  /** 계정 연결 때 쓸 모델 (비우면 CLI 기본값) */
  cliModels: Record<Provider, string>;
}

export type AuthMode = 'key' | 'account';
