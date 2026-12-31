// 부품 검색 (한·영 초보자 동의어 + 다중 토큰 AND 검색) 및 즐겨찾기·최근 사용 로컬 저장
import type { PartDef } from './library';
import { catName, partDefaultValue, partDesc, partName } from './library.i18n';

const FAV_KEY = 'ezboard.favParts';
const RECENT_KEY = 'ezboard.recentParts';

/** 초보자 한국어·영어 동의어 그룹 (토큰이 어느 항목과 일치해도 같은 그룹 키워드로 매칭) */
const SYNONYM_GROUPS: string[][] = [
  ['콘덴서', '커패시터', '캐패시터', '바이패스', '디커플링', '전해', '세라믹', 'cap', 'capacitor', 'electrolytic', 'ceramic'],
  ['네오픽셀', 'ws2812', 'ws2812b', '주소지정', 'rgb', 'neopixel', 'addressable', '풀컬러'],
  ['마이컴', '아두이노', '보드', '컨트롤러', 'mcu', 'microcontroller', 'arduino', 'esp32', 'pico', 'stm32', 'attiny', 'atmega', 'teensy', 'xiao', 'wemos'],
  ['초음파', '거리', 'hc-sr04', 'hcsr04', 'ultrasonic', 'distance', 'sonar'],
  ['온습도', '온도', '습도', '기압', 'dht', 'bme', 'bmp', 'ds18b20', 'thermistor', 'ntc', 'temp', 'humidity', 'pressure'],
  ['모터', '드라이버', '스텝', '스테퍼', '서보', 'motor', 'driver', 'stepper', 'servo', 'l298', 'l293', 'a4988', 'drv8825', 'uln2003'],
  ['충전', '배터리', '리튬', '18650', '건전지', 'battery', 'charger', 'tp4056', 'lipo', 'li-ion', 'cell', 'aa', '9v'],
  ['승압', '강압', '레귤레이터', '정전압', '전원', '벅', '부스트', 'regulator', 'buck', 'boost', 'ldo', '7805', 'ams1117', 'lm2596', 'mt3608', 'power'],
  ['화면', '디스플레이', '액정', '모니터', 'oled', 'lcd', 'ssd1306', 'tft', 'display', 'screen', '7seg', 'seg7', '세그먼트'],
  ['오디오', '스피커', '앰프', '부저', '피에조', '소리', '마이크', 'audio', 'speaker', 'amp', 'buzzer', 'piezo', 'pam8403', 'mic', 'sound'],
  ['무선', '와이파이', '블루투스', 'wifi', 'ble', 'bluetooth', 'rf', 'nrf24', 'lora', 'hc-05', 'esp', 'wireless'],
  ['포토커플러', '옵토', '절연', 'opto', 'optocoupler', 'pc817', 'moc3021', 'triac', 'isolator'],
  ['가변저항', '볼륨', '포텐셔미터', '트리머', 'pot', 'potentiometer', 'trimpot', 'knob', '다이얼'],
  ['릴레이', '계전기', 'relay', 'srd'],
  ['퓨즈', '보호', '과전류', '과전압', 'fuse', 'polyfuse', 'ptc', 'tvs', 'varistor'],
  ['크리스탈', '발진자', '클럭', 'crystal', 'oscillator', 'xtal', 'rtc', 'ds3231'],
  ['스위치', '버튼', '푸시', '토글', '택트', 'switch', 'button', 'tact', 'toggle', 'slide', 'dip', 'encoder', '로터리'],
  ['커넥터', '단자', '핀헤더', '터미널', '잭', 'usb', 'jst', 'header', 'terminal', 'jack', 'connector', 'barrel', 'dc'],
  ['트랜지스터', '모스펫', '스위칭', 'transistor', 'mosfet', 'npn', 'pnp', 'fet', 'bjt', '2n2222', 'irlz44', 'irfz44'],
  ['저항', 'resistor', 'ohm', '옴'],
  ['다이오드', '정류', '제너', '쇼트키', 'diode', 'zener', 'schottky', 'rectifier', 'bridge', '1n4148', '1n4007'],
  ['센서', '감지', '조도', '빛', '적외선', '동작', '홀', '자석', 'sensor', 'ldr', 'pir', 'ir', 'hall', 'mpu6050', 'imu', 'gas', 'mq'],
];

function expandSynonyms(hayLower: string): string {
  const extra: string[] = [];
  for (const group of SYNONYM_GROUPS) {
    if (group.some((kw) => hayLower.includes(kw))) {
      extra.push(...group);
    }
  }
  return extra.length ? `${hayLower} ${extra.join(' ')}` : hayLower;
}

/** 다중 토큰 AND 매칭 (한·영 동의어 포함) */
export function matchesPartQuery(def: PartDef, query: string): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;

  const pins = [...new Set(def.footprint.pads.map((p) => p.pin))].join(' ');
  const baseHay = [
    def.type,
    def.name,
    partName(def),
    def.category,
    catName(def.category),
    def.defaultValue,
    partDefaultValue(def),
    def.desc,
    partDesc(def),
    def.footprint.name,
    pins,
  ].join(' ').toLowerCase();

  const fullHay = expandSynonyms(baseHay);
  return tokens.every((tok) => fullHay.includes(tok));
}

export function readFavParts(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(FAV_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleFavPart(type: string): string[] {
  const cur = readFavParts();
  const next = cur.includes(type) ? cur.filter((x) => x !== type) : [type, ...cur];
  try { localStorage.setItem(FAV_KEY, JSON.stringify(next)); } catch { /* 무시 */ }
  return next;
}

export function readRecentParts(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function pushRecentPart(type: string, max = 8): string[] {
  const cur = readRecentParts();
  const next = [type, ...cur.filter((x) => x !== type)].slice(0, max);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* 무시 */ }
  return next;
}
