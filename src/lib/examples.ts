// API 키 없이도 바로 체험할 수 있는 예제 회로 (한국어/영어)
import type { AiCircuit } from './ai';
import type { Lang } from '../i18n';

type L = { ko: string; en: string };
type ExPart = { ref: string; type: string; value: L | string; note?: L };
type Ex = { title: L; desc: L; prompt: L; name: string; board: { width: number; height: number }; parts: ExPart[]; nets: AiCircuit['nets'] };

const RAW: Ex[] = [
  {
    title: { ko: 'LED 켜기', en: 'Light an LED' },
    desc: { ko: '가장 간단한 회로: 전원 + 저항 + LED', en: 'The simplest circuit: power + resistor + LED' },
    prompt: { ko: '5V 전원으로 LED 하나 켜는 회로 만들어줘', en: 'Make a circuit that lights one LED from 5V' },
    name: 'LED ON',
    board: { width: 40, height: 30 },
    parts: [
      { ref: 'J1', type: 'power_in', value: { ko: '5V 입력', en: '5V input' }, note: { ko: '5V 전원 연결', en: '5V power input' } },
      { ref: 'R1', type: 'resistor', value: '330Ω', note: { ko: '(5V-2V)/330Ω ≈ 9mA로 LED 보호', en: '(5V-2V)/330Ω ≈ 9mA protects the LED' } },
      { ref: 'LED1', type: 'led', value: { ko: '빨강', en: 'Red' } },
    ],
    nets: [
      { name: 'VCC', pins: ['J1.+', 'R1.1'] },
      { name: 'LED_A', pins: ['R1.2', 'LED1.A'] },
      { name: 'GND', pins: ['LED1.K', 'J1.-'] },
    ],
  },
  {
    title: { ko: '555 LED 깜빡이', en: '555 LED blinker' },
    desc: { ko: '555 타이머로 LED가 약 1초마다 깜빡여요', en: 'A 555 timer blinks an LED about once per second' },
    prompt: { ko: '555 타이머로 LED 깜빡이는 회로 만들어줘', en: 'Make an LED blinker with a 555 timer' },
    name: '555 BLINKER',
    board: { width: 50, height: 40 },
    parts: [
      { ref: 'J1', type: 'power_in', value: { ko: '5~9V 입력', en: '5–9V input' } },
      { ref: 'U1', type: 'ne555', value: 'NE555', note: { ko: '비안정 멀티바이브레이터', en: 'astable multivibrator' } },
      { ref: 'R1', type: 'resistor', value: '10kΩ', note: { ko: 'RA', en: 'RA' } },
      { ref: 'R2', type: 'resistor', value: '68kΩ', note: { ko: 'RB — 깜빡임 속도 결정', en: 'RB — sets the blink rate' } },
      { ref: 'C1', type: 'capacitor_pol', value: '10uF', note: { ko: '타이밍 커패시터 (약 1Hz)', en: 'timing capacitor (about 1 Hz)' } },
      { ref: 'C2', type: 'capacitor', value: '10nF', note: { ko: 'CTRL 핀 안정화', en: 'stabilizes the CTRL pin' } },
      { ref: 'C3', type: 'capacitor', value: '100nF', note: { ko: '전원 노이즈 제거', en: 'removes power noise' } },
      { ref: 'R3', type: 'resistor', value: '470Ω', note: { ko: 'LED 전류 제한', en: 'limits LED current' } },
      { ref: 'LED1', type: 'led', value: { ko: '빨강', en: 'Red' } },
    ],
    nets: [
      { name: 'VCC', pins: ['J1.+', 'U1.VCC', 'U1.RESET', 'R1.1', 'C3.1'] },
      { name: 'GND', pins: ['J1.-', 'U1.GND', 'C1.-', 'C2.2', 'C3.2', 'LED1.K'] },
      { name: 'DIS', pins: ['R1.2', 'R2.1', 'U1.DIS'] },
      { name: 'TIMING', pins: ['R2.2', 'U1.THR', 'U1.TRIG', 'C1.+'] },
      { name: 'CTRL', pins: ['U1.CTRL', 'C2.1'] },
      { name: 'OUT', pins: ['U1.OUT', 'R3.1'] },
      { name: 'LED_A', pins: ['R3.2', 'LED1.A'] },
    ],
  },
  {
    title: { ko: '아두이노 신호등', en: 'Arduino traffic light' },
    desc: { ko: '아두이노 나노 + LED 3개 + 버튼', en: 'Arduino Nano + 3 LEDs + a button' },
    prompt: { ko: '아두이노 나노로 빨강/노랑/초록 신호등이랑 버튼 하나 만들어줘', en: 'Make a red/yellow/green traffic light with a button on an Arduino Nano' },
    name: 'NANO TRAFFIC',
    board: { width: 60, height: 60 },
    parts: [
      { ref: 'A1', type: 'arduino_nano', value: 'Arduino Nano', note: { ko: 'USB로 전원·코드 업로드', en: 'power and code over USB' } },
      { ref: 'R1', type: 'resistor', value: '220Ω' },
      { ref: 'R2', type: 'resistor', value: '220Ω' },
      { ref: 'R3', type: 'resistor', value: '220Ω' },
      { ref: 'LED1', type: 'led', value: { ko: '빨강', en: 'Red' } },
      { ref: 'LED2', type: 'led', value: { ko: '노랑', en: 'Yellow' } },
      { ref: 'LED3', type: 'led', value: { ko: '초록', en: 'Green' } },
      { ref: 'SW1', type: 'button', value: { ko: '6mm 택트', en: '6mm tactile' }, note: { ko: 'D2, 내부 풀업 사용 (INPUT_PULLUP)', en: 'D2, uses the internal pull-up (INPUT_PULLUP)' } },
    ],
    nets: [
      { name: 'D5', pins: ['A1.D5', 'R1.1'] },
      { name: 'D6', pins: ['A1.D6', 'R2.1'] },
      { name: 'D7', pins: ['A1.D7', 'R3.1'] },
      { name: 'LED1_A', pins: ['R1.2', 'LED1.A'] },
      { name: 'LED2_A', pins: ['R2.2', 'LED2.A'] },
      { name: 'LED3_A', pins: ['R3.2', 'LED3.A'] },
      { name: 'BTN', pins: ['A1.D2', 'SW1.1'] },
      { name: 'GND', pins: ['A1.GND', 'LED1.K', 'LED2.K', 'LED3.K', 'SW1.2'] },
    ],
  },
  {
    title: { ko: 'ESP32 온습도 · OLED 모니터', en: 'ESP32 DHT22 + OLED monitor' },
    desc: { ko: 'ESP32 + DHT22 + I2C OLED (안테나 금지 구역 자동 보호)', en: 'ESP32 + DHT22 + I2C OLED with antenna keep-out' },
    prompt: { ko: 'ESP32에 DHT22 온습도 센서랑 I2C OLED 화면을 연결한 미니 기상 모니터 만들어줘', en: 'Build an ESP32 mini weather monitor with a DHT22 sensor and I2C OLED' },
    name: 'ESP32 WEATHER',
    board: { width: 80, height: 65 },
    parts: [
      { ref: 'A1', type: 'esp32_devkit', value: 'ESP32 DevKit', note: { ko: '상단 안테나 영역 자동 보호', en: 'Top antenna keep-out protected' } },
      { ref: 'J1', type: 'usb_power', value: 'USB-C 5V', note: { ko: '외부 5V 전원 입력', en: 'External 5V power input' } },
      { ref: 'U1', type: 'dht22', value: 'DHT22', note: { ko: '온습도 센서 (3.3V)', en: 'Temp & humidity sensor (3.3V)' } },
      { ref: 'R1', type: 'resistor', value: '10kΩ', note: { ko: 'DHT22 DATA 풀업 저항', en: 'DHT22 DATA pull-up' } },
      { ref: 'J2', type: 'oled_i2c', value: '0.96" OLED', note: { ko: 'I2C 화면 (SDA=D21, SCL=D22)', en: 'I2C display (SDA=D21, SCL=D22)' } },
      { ref: 'C1', type: 'capacitor_pol', value: '100uF', note: { ko: '5V 전원 안정화', en: '5V bulk decoupling' } },
    ],
    nets: [
      { name: '5V', pins: ['J1.VBUS', 'A1.VIN', 'C1.+'], width: 1.2 },
      { name: '3V3', pins: ['A1.3V3', 'U1.VCC', 'R1.1', 'J2.VCC'] },
      { name: 'GND', pins: ['J1.GND', 'A1.GND', 'U1.GND', 'J2.GND', 'C1.-'], width: 1.2 },
      { name: 'DHT_DATA', pins: ['A1.D4', 'U1.DATA', 'R1.2'] },
      { name: 'SDA', pins: ['A1.D21', 'J2.SDA'] },
      { name: 'SCL', pins: ['A1.D22', 'J2.SCL'] },
    ],
  },
  {
    title: { ko: '12V 벅 컨버터 · 릴레이 제어', en: '12V buck + 5V relay driver' },
    desc: { ko: 'DC 배럴잭 + 퓨즈 + 벅 모듈 + 5V 릴레이 + JST 커넥터', en: 'Barrel jack + PTC fuse + buck module + 5V relay + JST' },
    prompt: { ko: '12V 어댑터로 퓨즈와 벅 컨버터를 거쳐 5V 릴레이를 제어하는 보드 만들어줘', en: 'Make a 12V barrel-jack board with PTC fuse, 5V buck converter, and transistor-driven relay' },
    name: 'RELAY CTRL',
    board: { width: 85, height: 65 },
    parts: [
      { ref: 'J1', type: 'dc_jack', value: 'DC 12V', note: { ko: '5.5×2.1mm 어댑터 입력', en: '5.5×2.1mm adapter input' } },
      { ref: 'F1', type: 'polyfuse', value: '1A PTC', note: { ko: '과전류 보호 퓨즈', en: 'Resettable overcurrent fuse' } },
      { ref: 'U1', type: 'buck_mod', value: '12V→5V Buck', note: { ko: '5V 강압 모듈', en: '5V step-down module' } },
      { ref: 'K1', type: 'relay_5v', value: 'SRD-05VDC', note: { ko: '5V 릴레이', en: '5V SPDT relay' } },
      { ref: 'D1', type: 'diode', value: '1N4007', note: { ko: '코일 역기전력 보호 다이오드', en: 'Flyback protection diode' } },
      { ref: 'Q1', type: 'npn', value: '2N2222', note: { ko: '릴레이 구동 트랜지스터', en: 'Relay driver NPN' } },
      { ref: 'R1', type: 'resistor', value: '1kΩ', note: { ko: '베이스 전류 제한', en: 'Base resistor' } },
      { ref: 'J2', type: 'jst_xh3', value: 'CTRL IN', note: { ko: '5V / 제어 신호 / GND', en: '5V / CTRL / GND' } },
      { ref: 'J3', type: 'jst_xh3', value: 'RELAY OUT', note: { ko: 'COM / NO / NC 출력', en: 'COM / NO / NC output' } },
    ],
    nets: [
      { name: '12V_IN', pins: ['J1.VIN', 'F1.1'], width: 1.5 },
      { name: '12V', pins: ['F1.2', 'U1.IN+'], width: 1.5 },
      { name: '5V', pins: ['U1.OUT+', 'K1.COIL1', 'D1.K', 'J2.1'], width: 1.2 },
      { name: 'GND', pins: ['J1.GND', 'U1.IN-', 'U1.OUT-', 'Q1.E', 'J2.3'], width: 1.2 },
      { name: 'CTRL', pins: ['J2.2', 'R1.1'] },
      { name: 'Q_BASE', pins: ['R1.2', 'Q1.B'] },
      { name: 'COIL_LOW', pins: ['K1.COIL2', 'D1.A', 'Q1.C'] },
      { name: 'RLY_COM', pins: ['K1.COM', 'J3.1'], width: 1.5 },
      { name: 'RLY_NO', pins: ['K1.NO', 'J3.2'], width: 1.5 },
      { name: 'RLY_NC', pins: ['K1.NC', 'J3.3'], width: 1.5 },
    ],
  },
];

export interface Example { title: string; desc: string; prompt: string; circuit: AiCircuit }

export function getExamples(lang: Lang): Example[] {
  const pick = (v: L | string | undefined) => (v === undefined ? undefined : typeof v === 'string' ? v : v[lang]);
  return RAW.map((e) => ({
    title: e.title[lang],
    desc: e.desc[lang],
    prompt: e.prompt[lang],
    circuit: {
      name: e.name,
      board: e.board,
      parts: e.parts.map((p) => ({ ref: p.ref, type: p.type, value: pick(p.value), note: pick(p.note) })),
      nets: e.nets,
    },
  }));
}

/** 이전 코드 호환용 (한국어) */
export const EXAMPLES = getExamples('ko');
