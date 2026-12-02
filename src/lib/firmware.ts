// 보드 넷리스트 기반 MCU 맞춤형 예제 펌웨어(.ino / MicroPython) 생성기
import type { Part, Project } from '../types';
import type { Lang } from '../i18n';
import { isPowerNet } from './router';

export type McuKind = 'arduino_nano' | 'esp32_devkit' | 'pico';

export interface McuPinMapping {
  pin: string;
  gpio: string;
  net: string;
  target: string;
  role: 'led' | 'button' | 'buzzer' | 'servo' | 'dht' | 'i2c_sda' | 'i2c_scl' | 'relay' | 'other';
}

const MCU_TYPES = new Set<string>(['arduino_nano', 'esp32_devkit', 'pico']);

export function detectMcu(project: Project): Part | null {
  return project.parts.find((p) => MCU_TYPES.has(p.type)) ?? null;
}

function pinToGpio(mcuType: McuKind, pin: string): string {
  const u = pin.toUpperCase();
  if (mcuType === 'pico') {
    const m = u.match(/^GP(\d+)$/);
    return m ? m[1] : u;
  }
  if (mcuType === 'esp32_devkit') {
    if (u === 'VP') return '36';
    if (u === 'VN') return '39';
    if (u === 'TX2') return '17';
    if (u === 'RX2') return '16';
    const m = u.match(/^D(\d+)$/);
    return m ? m[1] : u;
  }
  // arduino_nano
  const m = u.match(/^D(\d+)$/);
  return m ? m[1] : u;
}

function isGpioPin(pin: string): boolean {
  const u = pin.toUpperCase();
  return /^(?:D\d+|A\d+|GP\d+|VP|VN|TX2|RX2)$/.test(u);
}

/** 넷리스트를 한 단계(직렬 저항·트랜지스터 너머까지) 추적해 MCU 핀별 연결 장치 파악 */
export function analyzeMcuPins(project: Project, mcu: Part): McuPinMapping[] {
  const partMap = new Map(project.parts.map((p) => [p.ref.toLowerCase(), p]));
  const parseRefPin = (s: string) => {
    const dot = s.lastIndexOf('.');
    if (dot < 0) return null;
    return { ref: s.slice(0, dot).trim(), pin: s.slice(dot + 1).trim() };
  };

  // 부품별 연결된 다른 넷 목록 (저항/트랜지스터를 건너 LED/릴레이 탐지)
  const netsByPart = new Map<string, string[]>();
  for (const n of project.nets) {
    for (const raw of n.pins) {
      const rp = parseRefPin(raw);
      if (!rp) continue;
      const key = rp.ref.toLowerCase();
      const arr = netsByPart.get(key) ?? [];
      if (!arr.includes(n.name)) arr.push(n.name);
      netsByPart.set(key, arr);
    }
  }
  const netByName = new Map(project.nets.map((n) => [n.name, n]));

  const out: McuPinMapping[] = [];
  const seen = new Set<string>();
  const mcuLower = mcu.ref.toLowerCase();

  for (const net of project.nets) {
    if (isPowerNet(net.name)) continue;
    const mcuPins = net.pins.map(parseRefPin).filter((x): x is { ref: string; pin: string } => !!x && x.ref.toLowerCase() === mcuLower);
    if (!mcuPins.length) continue;

    // 1차·2차 연결 부품 수집
    const neighbors = new Set<Part>();
    for (const raw of net.pins) {
      const rp = parseRefPin(raw);
      if (!rp || rp.ref.toLowerCase() === mcuLower) continue;
      const p = partMap.get(rp.ref.toLowerCase());
      if (!p) continue;
      neighbors.add(p);
      // 직렬 저항·트랜지스터 건너편 부품 추적
      if (p.type === 'resistor' || p.type === 'npn' || p.type === 'nmos') {
        for (const nextNetName of netsByPart.get(p.ref.toLowerCase()) ?? []) {
          if (nextNetName === net.name || isPowerNet(nextNetName)) continue;
          const nn = netByName.get(nextNetName);
          if (!nn) continue;
          for (const raw2 of nn.pins) {
            const rp2 = parseRefPin(raw2);
            const p2 = rp2 ? partMap.get(rp2.ref.toLowerCase()) : undefined;
            if (p2 && p2.ref.toLowerCase() !== mcuLower && p2.ref !== p.ref) neighbors.add(p2);
          }
        }
      }
    }

    const list = [...neighbors];
    const hasType = (t: string) => list.find((p) => p.type === t);
    let role: McuPinMapping['role'] = 'other';
    let target = list.map((p) => `${p.ref}(${p.value || p.type})`).join(', ') || net.name;
    if (/^sda$/i.test(net.name) || list.some((p) => p.type === 'oled_i2c') && /sda|d21|a4/i.test(net.name + mcuPins[0].pin)) {
      role = 'i2c_sda';
      target = hasType('oled_i2c')?.ref ?? 'I2C SDA';
    } else if (/^scl$/i.test(net.name) || list.some((p) => p.type === 'oled_i2c') && /scl|d22|a5/i.test(net.name + mcuPins[0].pin)) {
      role = 'i2c_scl';
      target = hasType('oled_i2c')?.ref ?? 'I2C SCL';
    } else if (hasType('led') || hasType('rgb_led')) {
      role = 'led';
      const led = hasType('led') ?? hasType('rgb_led')!;
      target = `${led.ref} (${led.value || 'LED'})`;
    } else if (hasType('button') || hasType('switch_spdt')) {
      role = 'button';
      target = (hasType('button') ?? hasType('switch_spdt'))!.ref;
    } else if (hasType('buzzer')) {
      role = 'buzzer';
      target = hasType('buzzer')!.ref;
    } else if (hasType('servo')) {
      role = 'servo';
      target = hasType('servo')!.ref;
    } else if (hasType('dht22')) {
      role = 'dht';
      target = hasType('dht22')!.ref;
    } else if (hasType('relay_5v')) {
      role = 'relay';
      target = hasType('relay_5v')!.ref;
    }

    for (const mp of mcuPins) {
      if (!isGpioPin(mp.pin) || seen.has(mp.pin)) continue;
      seen.add(mp.pin);
      out.push({
        pin: mp.pin,
        gpio: pinToGpio(mcu.type as McuKind, mp.pin),
        net: net.name,
        target,
        role,
      });
    }
  }
  return out;
}

/** AI 채팅으로 보낼 펌웨어 생성 프롬프트 */
export function firmwarePrompt(project: Project, lang: Lang): string {
  const mcu = detectMcu(project);
  if (!mcu) return '';
  const pins = analyzeMcuPins(project, mcu);
  const pinSummary = pins.map((p) => `- ${mcu.ref}.${p.pin} (GPIO ${p.gpio}) → ${p.net} [${p.target}]`).join('\n');
  const fwKind = mcu.type === 'pico' ? 'MicroPython (main.py)' : 'Arduino C++ (.ino)';
  if (lang === 'en') {
    return `Generate a ready-to-upload ${fwKind} test sketch for this board (${mcu.value || mcu.type}) matching the exact pin connections below (do NOT modify the circuit):\n${pinSummary || '(use current circuit nets)'}`;
  }
  return `현재 보드(${mcu.value || mcu.type})의 실제 핀 연결에 딱 맞는 바로 업로드 가능한 ${fwKind} 테스트 코드를 작성해 주세요 (회로는 바꾸지 마세요):\n${pinSummary || '(현재 회로의 연결 기준)'}`;
}

/** API 키 없이도 즉시 동작하는 로컬 핀 매핑 펌웨어 초안 생성 */
export function generateStarterFirmware(project: Project, lang: Lang): string {
  const mcu = detectMcu(project);
  if (!mcu) return '';
  const mcuType = mcu.type as McuKind;
  const pins = analyzeMcuPins(project, mcu);
  const safeId = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'PIN';

  if (mcuType === 'pico') {
    const lines: string[] = [
      `# ${project.name} — Raspberry Pi Pico (MicroPython)`,
      `from machine import Pin${pins.some((p) => p.role === 'i2c_sda') ? ', I2C' : ''}`,
      `import time`,
      '',
    ];
    for (const p of pins) {
      const id = `PIN_${safeId(p.net)}`;
      if (p.role === 'button') lines.push(`${id} = Pin(${p.gpio}, Pin.IN, Pin.PULL_UP)  # ${p.pin} -> ${p.target}`);
      else if (p.role === 'led' || p.role === 'buzzer' || p.role === 'relay') lines.push(`${id} = Pin(${p.gpio}, Pin.OUT)  # ${p.pin} -> ${p.target}`);
      else lines.push(`${id} = ${p.gpio}  # ${p.pin} -> ${p.target}`);
    }
    const outs = pins.filter((p) => p.role === 'led' || p.role === 'buzzer' || p.role === 'relay');
    const btns = pins.filter((p) => p.role === 'button');
    lines.push('', 'while True:');
    if (btns.length && outs.length) {
      lines.push(`    pressed = PIN_${safeId(btns[0].net)}.value() == 0`);
      for (const o of outs) lines.push(`    PIN_${safeId(o.net)}.value(1 if pressed else 0)`);
      lines.push('    time.sleep_ms(50)');
    } else if (outs.length) {
      for (const o of outs) {
        lines.push(`    PIN_${safeId(o.net)}.value(1)`);
        lines.push('    time.sleep_ms(400)');
        lines.push(`    PIN_${safeId(o.net)}.value(0)`);
      }
      lines.push('    time.sleep_ms(400)');
    } else {
      lines.push('    time.sleep_ms(500)');
    }
    const header = lang === 'en'
      ? `Generated a **MicroPython** starter script matching the pinout of **${mcu.ref}** (${mcu.value}):`
      : `**${mcu.ref}** (${mcu.value})의 실제 핀 연결에 맞춘 **MicroPython** 테스트 코드를 만들었어요:`;
    return `${header}\n\n\`\`\`python\n${lines.join('\n')}\n\`\`\``;
  }

  // Arduino Nano / ESP32 (.ino)
  const hasI2c = pins.some((p) => p.role === 'i2c_sda' || p.role === 'i2c_scl');
  const lines: string[] = [
    `// ${project.name} — ${mcu.value || mcu.type} (Arduino C++)`,
    ...(hasI2c ? ['#include <Wire.h>'] : []),
    '',
  ];
  for (const p of pins) {
    lines.push(`const int PIN_${safeId(p.net)} = ${p.gpio}; // ${mcu.ref}.${p.pin} -> ${p.target}`);
  }
  lines.push('', 'void setup() {', '  Serial.begin(115200);');
  const sda = pins.find((p) => p.role === 'i2c_sda');
  const scl = pins.find((p) => p.role === 'i2c_scl');
  if (hasI2c) {
    lines.push(mcuType === 'esp32_devkit' && sda && scl ? `  Wire.begin(PIN_${safeId(sda.net)}, PIN_${safeId(scl.net)});` : '  Wire.begin();');
  }
  const outs = pins.filter((p) => p.role === 'led' || p.role === 'buzzer' || p.role === 'relay');
  const btns = pins.filter((p) => p.role === 'button');
  for (const o of outs) lines.push(`  pinMode(PIN_${safeId(o.net)}, OUTPUT);`);
  for (const b of btns) lines.push(`  pinMode(PIN_${safeId(b.net)}, INPUT_PULLUP);`);
  lines.push('}', '', 'void loop() {');
  if (btns.length && outs.length) {
    lines.push(`  bool pressed = digitalRead(PIN_${safeId(btns[0].net)}) == LOW;`);
    for (const o of outs) lines.push(`  digitalWrite(PIN_${safeId(o.net)}, pressed ? HIGH : LOW);`);
    lines.push('  delay(50);');
  } else if (outs.length) {
    for (const o of outs) {
      lines.push(`  digitalWrite(PIN_${safeId(o.net)}, HIGH);`);
      lines.push('  delay(400);');
      lines.push(`  digitalWrite(PIN_${safeId(o.net)}, LOW);`);
    }
    lines.push('  delay(400);');
  } else {
    lines.push('  delay(500);');
  }
  lines.push('}');

  const header = lang === 'en'
    ? `Generated an **Arduino (.ino)** starter sketch matching the pinout of **${mcu.ref}** (${mcu.value}):`
    : `**${mcu.ref}** (${mcu.value})의 실제 핀 연결에 맞춘 **Arduino (.ino)** 테스트 코드를 만들었어요:`;
  return `${header}\n\n\`\`\`cpp\n${lines.join('\n')}\n\`\`\``;
}
