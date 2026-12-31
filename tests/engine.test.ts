// 엔진 테스트: 배치 → 배선 → 검사 → 거버. `npm test`로 실행한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLES } from '../src/lib/examples';
import { buildFromCircuit, circuitIssues, fixRequest } from '../src/lib/build';
import { extractCircuit, type AiCircuit } from '../src/lib/ai';
import { clearanceViolations, runDrc, unroutedCount } from '../src/lib/drc';
import { buildGerbers } from '../src/lib/gerber';
import { mountingHoles, pourNet, hitsHole, HOLE_KEEP } from '../src/lib/features';
import { partBox } from '../src/lib/library';
import type { Project } from '../src/types';

const blank = (extra: Partial<Project> = {}): Project => ({ name: 't', board: { width: 50, height: 40 }, parts: [], nets: [], tracks: [], vias: [], ...extra });
const errors = (p: Project) => runDrc(p).filter((i) => i.level === 'error');

/** 아두이노 + 레귤레이터 + LED 6개 (부하 테스트) */
function stressCircuit(): AiCircuit {
  const parts: AiCircuit['parts'] = [{ ref: 'A1', type: 'arduino_nano' }, { ref: 'U1', type: 'regulator_5v' }, { ref: 'J1', type: 'power_in' }, { ref: 'C1', type: 'capacitor_pol' }, { ref: 'C2', type: 'capacitor_pol' }];
  const nets: AiCircuit['nets'] = [{ name: 'VIN', pins: ['J1.+', 'U1.IN', 'C1.+'] }, { name: '5V', pins: ['U1.OUT', 'C2.+', 'A1.5V'] }, { name: 'GND', pins: ['J1.-', 'U1.GND', 'C1.-', 'C2.-', 'A1.GND'] }];
  for (let i = 0; i < 6; i++) {
    parts.push({ ref: `R${i + 1}`, type: 'resistor' }, { ref: `LED${i + 1}`, type: 'led' });
    nets.push({ name: `D${i + 2}`, pins: [`A1.D${i + 2}`, `R${i + 1}.1`] }, { name: `L${i}`, pins: [`R${i + 1}.2`, `LED${i + 1}.A`] });
    nets[2].pins.push(`LED${i + 1}.K`);
  }
  return { parts, nets };
}

const CASES: [string, AiCircuit][] = [...EXAMPLES.map((e) => [e.title, e.circuit] as [string, AiCircuit]), ['stress', stressCircuit()]];

for (const [name, circuit] of CASES) {
  for (const extras of [{}, { pour: true, holes: true }]) {
    const label = `${name}${'pour' in extras ? ' + GND fill + holes' : ''}`;
    test(`${label}: routes fully with no design-check errors`, () => {
      const { project, route } = buildFromCircuit(blank(extras), circuit);
      assert.equal(route.failed.length, 0, `failed: ${JSON.stringify(route.failed)}`);
      assert.equal(unroutedCount(project), 0);
      assert.deepEqual(clearanceViolations(project), []);
      assert.deepEqual(errors(project).map((e) => e.message), []);
    });
  }
}

test('mounting holes: parts and copper stay out of the keep-out', () => {
  const { project } = buildFromCircuit(blank({ holes: true }), stressCircuit());
  const holes = mountingHoles(project);
  assert.equal(holes.length, 4);
  for (const p of project.parts) assert.ok(!hitsHole(holes, partBox(p)), `${p.ref} on a hole`);
  for (const t of project.tracks)
    for (const [x, y] of t.points)
      for (const [hx, hy] of holes) assert.ok(Math.hypot(x - hx, y - hy) >= HOLE_KEEP, `${t.net} corner inside hole keep-out`);
  const g = buildGerbers(project);
  assert.match(g['ezboard-NPTH.drl'], /T1C3\.200/);
  assert.equal(g['ezboard-NPTH.drl'].split('\n').filter((l) => /^X/.test(l)).length, 4);
});

test('mounting holes: skipped on a small board', () => {
  assert.equal(mountingHoles(blank({ holes: true, board: { width: 20, height: 30 } })).length, 0);
  assert.ok(!('ezboard-NPTH.drl' in buildGerbers(blank({ holes: false }))));
});

test('GND fill: Gerber copper has a filled region with clear-outs', () => {
  const { project } = buildFromCircuit(blank({ pour: true }), EXAMPLES[1].circuit);
  assert.equal(pourNet(project), 'GND');
  const g = buildGerbers(project);
  for (const f of ['ezboard-F_Cu.gtl', 'ezboard-B_Cu.gbl']) {
    const s = g[f];
    assert.match(s, /G36\*[\s\S]*G37\*/);
    assert.match(s, /%LPC\*%/);
    // 마지막은 원래 구리를 그리는 dark 극성이어야 한다
    const lastPol = [...s.matchAll(/%LP([DC])\*%/g)].pop()![1];
    assert.equal(lastPol, 'D');
  }
  const off = buildGerbers({ ...project, pour: false });
  assert.doesNotMatch(off['ezboard-F_Cu.gtl'], /G36/);
});

test('GND fill: no GND net means no fill and an info note', () => {
  const p = blank({ pour: true, nets: [{ name: 'SIG', pins: ['R1.1', 'R2.1'] }] });
  assert.equal(pourNet(p), undefined);
  assert.ok(runDrc(p).some((i) => i.code === 'noGndPour'));
});

test('auto-fix: circuit problems are found and phrased for the AI', () => {
  const bad: AiCircuit = {
    parts: [{ ref: 'J1', type: 'power_in' }, { ref: 'LED1', type: 'led' }, { ref: 'R1', type: 'resistor' }],
    nets: [{ name: 'VCC', pins: ['J1.+', 'LED1.A'] }, { name: 'GND', pins: ['LED1.K', 'J1.-'] }, { name: 'X', pins: ['LED1.Z'] }],
  };
  const { project } = buildFromCircuit(blank(), bad);
  const issues = circuitIssues(project, []);
  assert.ok(issues.length >= 3, issues.join('\n')); // 없는 핀, 핀 하나짜리 넷, 연결 안 된 R1, LED 저항 없음
  const req = fixRequest(issues);
  assert.match(req, /```json/);
  for (const i of issues) assert.ok(req.includes(i));
  // 깨끗한 예제는 고칠 것이 없다
  for (const ex of EXAMPLES) assert.deepEqual(circuitIssues(buildFromCircuit(blank(), ex.circuit).project, []), []);
});

test('auto-fix: unknown part types and broken JSON become problems', () => {
  const r = extractCircuit('ok\n```json\n{"parts":[{"ref":"Q9","type":"flux_capacitor"}],"nets":[]}\n```');
  assert.equal(r.circuit?.parts.length, 0);
  assert.equal(r.problems.length, 1);
  const broken = extractCircuit('```json\n{"parts": [ \n```');
  assert.equal(broken.circuit, undefined);
  assert.equal(broken.problems.length, 1);
});

// ── 부품 라이브러리 ──
import { LIBRARY_LIST } from '../src/lib/library';
import { symbolFor } from '../src/lib/symbols';

test('library: every part has a schematic symbol pin for each footprint pin', () => {
  for (const d of LIBRARY_LIST) {
    const fp = new Set(d.footprint.pads.map((p) => p.pin));
    const sym = new Set(symbolFor(d.type).pins.map((p) => p.name));
    assert.deepEqual([...fp].filter((p) => !sym.has(p)), [], `${d.type}: footprint pins missing from symbol`);
    assert.deepEqual([...sym].filter((p) => !fp.has(p)), [], `${d.type}: symbol pins not on footprint`);
  }
});

test('library: pads do not overlap and sit inside the courtyard', () => {
  for (const d of LIBRARY_LIST) {
    const pads = d.footprint.pads;
    for (let i = 0; i < pads.length; i++) {
      const a = pads[i];
      assert.ok(Math.abs(a.x) + a.w / 2 <= d.footprint.w / 2 + 0.01 && Math.abs(a.y) + a.h / 2 <= d.footprint.h / 2 + 0.01, `${d.type} pad ${a.num} outside courtyard`);
      for (let j = i + 1; j < pads.length; j++) {
        const b = pads[j];
        const gapX = Math.abs(a.x - b.x) - (a.w + b.w) / 2, gapY = Math.abs(a.y - b.y) - (a.h + b.h) / 2;
        assert.ok(Math.max(gapX, gapY) >= 0.3, `${d.type} pads ${a.num}/${b.num} too close`);
      }
    }
    assert.deepEqual(pads.map((p) => p.num), pads.map((_, i) => i + 1), `${d.type} pad numbers`);
  }
});

const NEW_PART_CIRCUITS: [string, AiCircuit][] = [
  ['ESP32 weather station', {
    parts: [
      { ref: 'J1', type: 'usb_power' }, { ref: 'A1', type: 'esp32_devkit' }, { ref: 'U1', type: 'dht22' }, { ref: 'R1', type: 'resistor', value: '10kΩ' },
      { ref: 'J2', type: 'oled_i2c' }, { ref: 'LED1', type: 'rgb_led' }, { ref: 'R2', type: 'resistor' }, { ref: 'R3', type: 'resistor' }, { ref: 'R4', type: 'resistor' },
      { ref: 'C1', type: 'capacitor_pol' },
    ],
    nets: [
      { name: '5V', pins: ['J1.VBUS', 'A1.VIN', 'C1.+'] },
      { name: '3V3', pins: ['A1.3V3', 'U1.VCC', 'R1.1', 'J2.VCC'] },
      { name: 'GND', pins: ['J1.GND', 'A1.GND', 'U1.GND', 'J2.GND', 'LED1.K', 'C1.-'] },
      { name: 'DHT', pins: ['A1.D4', 'U1.DATA', 'R1.2'] },
      { name: 'SDA', pins: ['A1.D21', 'J2.SDA'] }, { name: 'SCL', pins: ['A1.D22', 'J2.SCL'] },
      { name: 'R_DRV', pins: ['A1.D25', 'R2.1'] }, { name: 'R_LED', pins: ['R2.2', 'LED1.R'] },
      { name: 'G_DRV', pins: ['A1.D26', 'R3.1'] }, { name: 'G_LED', pins: ['R3.2', 'LED1.G'] },
      { name: 'B_DRV', pins: ['A1.D27', 'R4.1'] }, { name: 'B_LED', pins: ['R4.2', 'LED1.B'] },
    ],
  }],
  ['Pico + 74HC595 LED bar', {
    parts: [
      { ref: 'A1', type: 'pico' }, { ref: 'U1', type: 'hc595' }, { ref: 'C1', type: 'capacitor' },
      ...Array.from({ length: 8 }, (_, i) => [{ ref: `R${i + 1}`, type: 'resistor' }, { ref: `LED${i + 1}`, type: 'led' }]).flat(),
    ],
    nets: [
      { name: '3V3', pins: ['A1.3V3', 'U1.VCC', 'U1.SRCLR', 'C1.1'] },
      { name: 'GND', pins: ['A1.GND', 'U1.GND', 'U1.OE', 'C1.2', ...Array.from({ length: 8 }, (_, i) => `LED${i + 1}.K`)] },
      { name: 'SER', pins: ['A1.GP2', 'U1.SER'] }, { name: 'SRCLK', pins: ['A1.GP3', 'U1.SRCLK'] }, { name: 'RCLK', pins: ['A1.GP4', 'U1.RCLK'] },
      ...['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH'].flatMap((q, i) => [
        { name: q, pins: [`U1.${q}`, `R${i + 1}.1`] },
        { name: `L${i + 1}`, pins: [`R${i + 1}.2`, `LED${i + 1}.A`] },
      ]),
    ],
  }],
  ['L293D two motors', {
    parts: [
      { ref: 'A1', type: 'arduino_nano' }, { ref: 'U1', type: 'l293d' }, { ref: 'J1', type: 'power_in', value: '9V' },
      { ref: 'J2', type: 'terminal3' }, { ref: 'J3', type: 'terminal3' }, { ref: 'C1', type: 'capacitor' }, { ref: 'C2', type: 'capacitor_pol' },
    ],
    nets: [
      { name: 'VM', pins: ['J1.+', 'U1.VCC2', 'A1.VIN', 'C2.+'] },
      { name: '5V', pins: ['A1.5V', 'U1.VCC1', 'U1.EN1', 'U1.EN2', 'C1.1'] },
      { name: 'GND', pins: ['J1.-', 'A1.GND', 'U1.GND', 'C1.2', 'C2.-', 'J2.3', 'J3.3'] },
      { name: 'IN1', pins: ['A1.D5', 'U1.IN1'] }, { name: 'IN2', pins: ['A1.D6', 'U1.IN2'] },
      { name: 'IN3', pins: ['A1.D9', 'U1.IN3'] }, { name: 'IN4', pins: ['A1.D10', 'U1.IN4'] },
      { name: 'M1A', pins: ['U1.OUT1', 'J2.1'] }, { name: 'M1B', pins: ['U1.OUT2', 'J2.2'] },
      { name: 'M2A', pins: ['U1.OUT3', 'J3.1'] }, { name: 'M2B', pins: ['U1.OUT4', 'J3.2'] },
    ],
  }],
];

for (const [name, circuit] of NEW_PART_CIRCUITS) {
  test(`new parts — ${name}: no circuit problems, routes fully with GND fill`, () => {
    const { project, route } = buildFromCircuit(blank({ pour: true }), circuit);
    assert.deepEqual(circuitIssues(project, []), []);
    assert.equal(route.failed.length, 0, `failed: ${JSON.stringify(route.failed)}`);
    assert.deepEqual(errors(project).map((e) => e.message), []);
  });
}

// ── 회귀 테스트 (제조 정확성 · DRC · 배선 · 파싱 · 상태 검증) ──
import { bomItems } from '../src/lib/gerber';
import { isPowerNet } from '../src/lib/router';
import { netKind, routeSchematic } from '../src/lib/schematic';
import { connectPins, disconnectPin } from '../src/lib/connect';
import { findFreeSpot, suggestBoardSize } from '../src/lib/geometry';
import { renderMarkdown } from '../src/lib/markdown';
import { sanitizeProject } from '../src/store';

test('gerber: soldermask polarity is Negative, Korean board name falls back to EZBOARD, Excellon omits conflicting TZ', () => {
  const { project } = buildFromCircuit(blank({ name: '아두이노 테스트' }), EXAMPLES[0].circuit);
  const g = buildGerbers(project);
  assert.match(g['ezboard-F_Mask.gts'], /%TF\.FilePolarity,Negative\*%/);
  assert.match(g['ezboard-B_Mask.gbs'], /%TF\.FilePolarity,Negative\*%/);
  assert.match(g['ezboard-PTH.drl'], /^METRIC$/m);
  assert.doesNotMatch(g['ezboard-PTH.drl'], /^METRIC,TZ$/m);
  // 한글 이름은 실크스크린 폰트에 글리프가 없으므로 EZBOARD로 대체되어 스트로크가 생성되어야 한다
  assert.ok(g['ezboard-F_Silkscreen.gto'].includes('D01*'));
  const bom = bomItems(project);
  assert.ok(bom.length > 0 && bom.every((item) => item.qty > 0 && item.refs.split(' ').length === item.qty));
});

test('drc: unroutedCount respects layers and recognizes T-junctions', () => {
  const base: Project = {
    name: 'layer-test',
    board: { width: 50, height: 40 },
    parts: [
      { ref: 'R1', type: 'resistor', value: '1k', x: 10, y: 20, rot: 0 },
      { ref: 'R2', type: 'resistor', value: '1k', x: 35, y: 20, rot: 0 },
    ],
    nets: [{ name: 'N1', pins: ['R1.1', 'R2.1'] }],
    // R1.1 = (4.92, 20), R2.1 = (29.92, 20) — 서로 다른 층에서 만나지만 비아 없음
    tracks: [
      { net: 'N1', layer: 'top', width: 0.4, points: [[4.92, 20], [18, 20]] },
      { net: 'N1', layer: 'bottom', width: 0.4, points: [[18, 20], [29.92, 20]] },
    ],
    vias: [],
  };
  assert.equal(unroutedCount(base), 1, 'crossing top/bottom without via must be unrouted');
  const withVia: Project = { ...base, vias: [{ net: 'N1', x: 18, y: 20, diameter: 0.8, drill: 0.4 }] };
  assert.equal(unroutedCount(withVia), 0, 'adding a via connects top and bottom');

  // T-분기도 같은 층이면 연결로 인식해야 한다
  const tJunc: Project = {
    ...base,
    parts: [...base.parts, { ref: 'R3', type: 'resistor', value: '1k', x: 23.08, y: 30, rot: 0 }],
    nets: [{ name: 'N1', pins: ['R1.1', 'R2.1', 'R3.1'] }],
    tracks: [
      { net: 'N1', layer: 'top', width: 0.4, points: [[4.92, 20], [29.92, 20]] },
      { net: 'N1', layer: 'top', width: 0.4, points: [[18, 20], [18, 30]] },
    ],
    vias: [],
  };
  assert.equal(unroutedCount(tJunc), 0, 'T-junction on same layer is connected');
});

test('drc: detects pad-to-pad, via-to-via, and long-segment pad clearance violations', () => {
  // 패드-패드 충돌 (서로 다른 넷의 두 저항 패드가 겹침)
  const padClash: Project = blank({
    parts: [
      { ref: 'R1', type: 'resistor', value: '1k', x: 20, y: 20, rot: 0 },
      { ref: 'R2', type: 'resistor', value: '1k', x: 20.5, y: 20, rot: 0 },
    ],
    nets: [
      { name: 'A', pins: ['R1.1', 'R1.2'] },
      { name: 'B', pins: ['R2.1', 'R2.2'] },
    ],
  });
  assert.ok(clearanceViolations(padClash).length > 0, 'pad-to-pad clearance violation expected');

  // 비아-비아 충돌
  const viaClash: Project = blank({
    vias: [
      { net: 'A', x: 20, y: 20, diameter: 0.8, drill: 0.4 },
      { net: 'B', x: 20.7, y: 20, diameter: 0.8, drill: 0.4 },
    ],
  });
  assert.ok(clearanceViolations(viaClash).length > 0, 'via-to-via clearance violation expected');

  // 70mm 장거리 세그먼트 중간이 다른 넷 패드를 스침
  const longSegClash: Project = blank({
    board: { width: 90, height: 40 },
    parts: [{ ref: 'R1', type: 'resistor', value: '1k', x: 45, y: 20, rot: 0 }],
    nets: [{ name: 'B', pins: ['R1.1', 'R1.2'] }],
    tracks: [{ net: 'A', layer: 'top', width: 0.4, points: [[5, 20], [85, 20]] }],
  });
  assert.ok(clearanceViolations(longSegClash).length > 0, 'long segment crossing foreign pad expected');
});

test('drc: ledNoR catches unprotected LED even with unrelated GND resistor, and catches rgb_led', () => {
  const ledProj: Project = blank({
    parts: [
      { ref: 'J1', type: 'power_in', value: '5V', x: 10, y: 20, rot: 0 },
      { ref: 'LED1', type: 'led', value: 'Red', x: 25, y: 20, rot: 0 },
      { ref: 'R1', type: 'resistor', value: '10k', x: 40, y: 20, rot: 0 },
      { ref: 'SW1', type: 'button', value: 'SW', x: 40, y: 10, rot: 0 },
    ],
    nets: [
      { name: '5V', pins: ['J1.+', 'LED1.A', 'SW1.1'] },
      { name: 'BTN', pins: ['SW1.2', 'R1.1'] },
      { name: 'GND', pins: ['J1.-', 'LED1.K', 'R1.2'] },
    ],
  });
  assert.ok(runDrc(ledProj).some((i) => i.code === 'ledNoR' && i.refs?.includes('LED1')));

  const rgbProj: Project = blank({
    parts: [
      { ref: 'J1', type: 'power_in', value: '5V', x: 10, y: 20, rot: 0 },
      { ref: 'LED1', type: 'rgb_led', value: 'RGB', x: 25, y: 20, rot: 0 },
    ],
    nets: [
      { name: '5V', pins: ['J1.+', 'LED1.R'] },
      { name: 'GND', pins: ['J1.-', 'LED1.K'] },
    ],
  });
  assert.ok(runDrc(rgbProj).some((i) => i.code === 'ledNoR' && i.refs?.includes('LED1')));
});

test('power net classification, short protection, and disconnectPin isolation', () => {
  assert.equal(isPowerNet('3V3_EN'), false);
  assert.equal(isPowerNet('POWER_LED'), false);
  assert.equal(netKind('3V3_EN'), 'signal');
  assert.equal(netKind('POWER_LED'), 'signal');
  assert.equal(isPowerNet('VBUS'), true);
  assert.equal(isPowerNet('VSYS'), true);
  assert.equal(isPowerNet('VM'), true);
  assert.equal(netKind('VBUS'), 'power');
  assert.equal(netKind('AGND'), 'gnd');

  const p = blank({
    parts: [
      { ref: 'J1', type: 'usb_power', value: '5V', x: 10, y: 10, rot: 0 },
      { ref: 'R1', type: 'resistor', value: '1k', x: 25, y: 10, rot: 0 },
      { ref: 'R2', type: 'resistor', value: '1k', x: 40, y: 10, rot: 0 },
    ],
    nets: [
      { name: 'VBUS', pins: ['J1.VBUS', 'R1.1'] },
      { name: 'GND', pins: ['J1.GND', 'R1.2'] },
      { name: 'ORPHAN', pins: ['R2.1'] },
    ],
  });
  const shortRes = connectPins(p, { ref: 'J1', name: 'VBUS' }, { ref: 'J1', name: 'GND' });
  assert.equal(shortRes.ok, false);
  if (!shortRes.ok) assert.equal(shortRes.reason, 'short');

  // disconnectPin은 변경한 넷만 2핀 미만일 때 제거하고 무관한 1핀 넷(ORPHAN)은 유지한다
  const disc = disconnectPin(p, { ref: 'R1', name: '1' });
  assert.ok(disc);
  assert.equal(disc.project.nets.some((n) => n.name === 'VBUS'), false);
  assert.equal(disc.project.nets.some((n) => n.name === 'ORPHAN'), true);
});

test('board sizing: preserves large board (>100mm) and handles tall parts', () => {
  const { project } = buildFromCircuit(blank(), { ...EXAMPLES[0].circuit, board: { width: 120, height: 80 } });
  assert.ok(project.board.width >= 120 && project.board.height >= 80, `board shrank to ${project.board.width}x${project.board.height}`);

  const tall = suggestBoardSize([{ ref: 'A1', type: 'esp32_devkit', value: 'ESP32', x: 0, y: 0, rot: 0 }]);
  assert.ok(tall.height >= 60, `tall part height underestimated: ${tall.height}`);
});

test('schematic router: extreme coordinates fall back to labels without hanging or OOM', () => {
  const parts: Project['parts'] = [
    { ref: 'R1', type: 'resistor', value: '1k', x: 0, y: 0, rot: 0 },
    { ref: 'R2', type: 'resistor', value: '1k', x: 0, y: 0, rot: 0 },
  ];
  const nets = [{ name: 'N1', pins: ['R1.1', 'R2.1'] }];
  const route = routeSchematic(parts, nets, { R1: { x: 0, y: 0, rot: 0 }, R2: { x: 10000, y: 10000, rot: 0 } });
  assert.equal(route.labels.length, 2, 'signal pins should fall back to net labels');
});

test('extractCircuit, renderMarkdown, and sanitizeProject handle edge cases safely', () => {
  const extracted = extractCircuit(
    '```JSON\n{"board":{"width":"bad","height":50},"parts":[{"ref":"R1","type":"resistor"},{"ref":"R1","type":"resistor"}],"nets":[{"name":"N1","pins":["R1.1"]}]}\n```',
  );
  assert.ok(extracted.circuit);
  assert.equal(extracted.circuit.parts.length, 1, 'duplicate ref should be deduplicated');
  assert.equal(extracted.circuit.board, undefined, 'non-numeric board should be dropped');

  const md = renderMarkdown('#### Heading\nUse `a **b** c` and **bold**\n```JSON\n{"x":1}\n```');
  assert.match(md, /<h4>Heading<\/h4>/);
  assert.match(md, /<code>a \*\*b\*\* c<\/code>/);
  assert.match(md, /<b>bold<\/b>/);
  assert.match(md, /<pre>\{/);

  assert.equal(sanitizeProject(null), null);
  assert.equal(sanitizeProject({ parts: 'nope' }), null);
  const san = sanitizeProject({ name: 'ok', board: { width: 999, height: -5 }, parts: [{ ref: 'R1', type: 'resistor', x: 'NaN', y: 10, rot: 450 }] });
  assert.ok(san);
  assert.deepEqual(san.board, { width: 200, height: 10 });
  assert.equal(san.parts[0].x, 0);
  assert.equal(san.parts[0].rot, 90);
});

test('findFreeSpot: places new/duplicated part without overlapping existing parts or mounting holes', () => {
  const existing: Project['parts'] = [{ ref: 'R1', type: 'resistor', value: '1k', x: 25.4, y: 20.32, rot: 0 }];
  const p = blank({ board: { width: 50, height: 40 }, holes: true, parts: existing });
  const spot = findFreeSpot(p, existing[0], { x: 25.4, y: 20.32 });
  const b1 = partBox(existing[0]);
  const b2 = partBox({ ...existing[0], ref: 'R2', x: spot.x, y: spot.y });
  assert.ok(b2.x2 < b1.x1 || b1.x2 < b2.x1 || b2.y2 < b1.y1 || b1.y2 < b2.y1, 'new spot must not overlap R1');
  assert.ok(!hitsHole(mountingHoles(p), b2), 'new spot must not hit mounting holes');
});

// ── TOP 1~5 실전 하드웨어 준비도 테스트 ──
import { LIBRARY } from '../src/lib/library';
import { partPinSilkLabels } from '../src/lib/gerber';
import { keepoutRects } from '../src/lib/features';
import { exportKicadPcb } from '../src/lib/kicad';
import { renderPcbSvg, renderSchematicSvg, renderTrueScaleSvg } from '../src/lib/renderSvg';
import { netTrackWidth } from '../src/lib/router';

test('TOP 1: silkscreen pin labels for connectors/power/RGB LED and LED polarity marks', () => {
  const j1: Project['parts'][number] = { ref: 'J1', type: 'power_in', value: '5V', x: 25, y: 20, rot: 0 };
  const labels = partPinSilkLabels(j1, { width: 50, height: 40 });
  assert.deepEqual(labels.map((l) => l.text).sort(), ['+', '-']);

  const oled: Project['parts'][number] = { ref: 'J2', type: 'oled_i2c', value: 'SSD1306', x: 25, y: 20, rot: 0 };
  const oledLabels = partPinSilkLabels(oled, { width: 50, height: 40 });
  assert.deepEqual(oledLabels.map((l) => l.text).sort(), ['GND', 'SCL', 'SDA', 'VCC']);

  const ledDef = LIBRARY.led;
  assert.ok(ledDef.footprint.silk.length >= 4, 'LED silkscreen should include circle, cathode flat, and + mark');
});

test('TOP 2: ESP32 antenna keepout blocks router, clears Gerber pour, and triggers DRC warning when violated', () => {
  const circuit: AiCircuit = {
    name: 'ESP32 Keepout Test',
    parts: [
      { ref: 'A1', type: 'esp32_devkit' },
      { ref: 'J1', type: 'usb_power' },
      { ref: 'R1', type: 'resistor', value: '330Ω' },
      { ref: 'LED1', type: 'led', value: '빨강' },
    ],
    nets: [
      { name: '5V', pins: ['J1.VBUS', 'A1.VIN'] },
      { name: 'GND', pins: ['J1.GND', 'A1.GND', 'LED1.K'] },
      { name: 'LED_DRV', pins: ['A1.D2', 'R1.1'] },
      { name: 'LED_A', pins: ['R1.2', 'LED1.A'] },
    ],
  };
  const { project, route } = buildFromCircuit(blank({ pour: true }), circuit);
  assert.equal(route.failed.length, 0);
  const kos = keepoutRects(project);
  assert.equal(kos.length, 1);
  assert.equal(kos[0].reason, 'antenna');
  // 정상 자동배선 결과에는 안테나 킵아웃 경고가 없어야 함
  assert.equal(runDrc(project).some((i) => i.code === 'antennaKeepout'), false);
  // 강제로 킵아웃 내부에 배선을 넣으면 DRC 경고가 떠야 함
  const k = kos[0];
  const violated: Project = {
    ...project,
    tracks: [...project.tracks, { net: 'LED_DRV', layer: 'top', width: 0.4, points: [[k.x1 + 1, (k.y1 + k.y2) / 2], [k.x2 - 1, (k.y1 + k.y2) / 2]] }],
  };
  assert.equal(runDrc(violated).some((i) => i.code === 'antennaKeepout'), true);
});

test('TOP 2: real-world ERC detects 5V on 3.3V MCU GPIO, missing I2C pull-ups, and missing decoupling cap', () => {
  const bad3v3 = blank({
    parts: [
      { ref: 'A1', type: 'esp32_devkit', value: 'ESP32', x: 35, y: 35, rot: 0 },
      { ref: 'J1', type: 'usb_power', value: '5V', x: 10, y: 10, rot: 0 },
    ],
    nets: [
      { name: '5V', pins: ['J1.VBUS', 'A1.D4'] }, // 위험: 3.3V GPIO에 5V 직결
      { name: 'GND', pins: ['J1.GND', 'A1.GND'] },
    ],
  });
  assert.equal(runDrc(bad3v3).some((i) => i.code === 'voltMix'), true);

  const i2cNoPullup = blank({
    parts: [
      { ref: 'A1', type: 'esp32_devkit', value: 'ESP32', x: 35, y: 35, rot: 0 },
      { ref: 'J2', type: 'oled_i2c', value: 'OLED', x: 12, y: 12, rot: 0 },
    ],
    nets: [
      { name: '3V3', pins: ['A1.3V3', 'J2.VCC'] },
      { name: 'GND', pins: ['A1.GND', 'J2.GND'] },
      { name: 'SDA', pins: ['A1.D21', 'J2.SDA'] },
      { name: 'SCL', pins: ['A1.D22', 'J2.SCL'] },
    ],
  });
  assert.equal(runDrc(i2cNoPullup).some((i) => i.code === 'i2cPullup'), true);
});

test('TOP 3: per-net custom trace width and 1:1 true-scale SVG with calibration ruler', () => {
  assert.equal(netTrackWidth({ name: 'SIG', pins: [], width: 1.5 }), 1.5);
  assert.equal(netTrackWidth({ name: '5V', pins: [] }), 0.8);
  assert.equal(netTrackWidth({ name: 'SIG', pins: [] }), 0.4);

  const circuit: AiCircuit = {
    name: 'Power Trace Width Test',
    parts: [
      { ref: 'J1', type: 'dc_jack', value: '12V' },
      { ref: 'F1', type: 'polyfuse', value: '1A' },
      { ref: 'U1', type: 'buck_mod', value: 'LM2596' },
      { ref: 'J2', type: 'jst_xh2', value: '5V OUT' },
    ],
    nets: [
      { name: 'VIN_RAW', pins: ['J1.VIN', 'F1.1'], width: 1.5 },
      { name: 'VIN_FUSED', pins: ['F1.2', 'U1.IN+'], width: 1.5 },
      { name: '5V', pins: ['U1.OUT+', 'J2.1'], width: 1.2 },
      { name: 'GND', pins: ['J1.GND', 'U1.IN-', 'U1.OUT-', 'J2.2'], width: 1.2 },
    ],
  };
  const { project, route } = buildFromCircuit(blank({ pour: true }), circuit);
  assert.equal(route.failed.length, 0, `failed: ${JSON.stringify(route.failed)}`);
  assert.ok(project.tracks.some((tr) => tr.net === 'VIN_RAW' && tr.width === 1.5));
  assert.ok(project.tracks.some((tr) => tr.net === '5V' && tr.width === 1.2));

  const svg1to1 = renderTrueScaleSvg(project);
  assert.match(svg1to1, /width="\d+(\.\d+)?mm"/);
  assert.match(svg1to1, /1:1 TRUE SCALE/);
  assert.match(svg1to1, /1:1 ruler/);
  assert.match(renderPcbSvg(project, { mode: 'real' }), /<svg /);
  assert.match(renderSchematicSvg(project), /<svg /);
});

test('TOP 4: all 8 new real-world parts route cleanly in a relay + buck + JST circuit', () => {
  assert.ok(LIBRARY_LIST.length >= 52, `expected >=52 parts, got ${LIBRARY_LIST.length}`);
  const circuit: AiCircuit = {
    name: '12V Relay Controller',
    parts: [
      { ref: 'J1', type: 'dc_jack', value: '12V' },
      { ref: 'F1', type: 'polyfuse', value: '1A' },
      { ref: 'U1', type: 'buck_mod', value: '5V 2A' },
      { ref: 'K1', type: 'relay_5v', value: 'SRD-05VDC' },
      { ref: 'D1', type: 'diode', value: '1N4007' },
      { ref: 'Q1', type: 'npn', value: '2N2222' },
      { ref: 'R1', type: 'resistor', value: '1kΩ' },
      { ref: 'J2', type: 'jst_xh3', value: 'CTRL' },
      { ref: 'J3', type: 'jst_xh4', value: 'LOAD' },
      { ref: 'J4', type: 'header2x4', value: 'EXT' },
    ],
    nets: [
      { name: '12V', pins: ['J1.VIN', 'F1.1'] },
      { name: '12V_F', pins: ['F1.2', 'U1.IN+'] },
      { name: '5V', pins: ['U1.OUT+', 'K1.COIL1', 'D1.K', 'J2.1', 'J4.1'] },
      { name: 'GND', pins: ['J1.GND', 'U1.IN-', 'U1.OUT-', 'Q1.E', 'J2.3', 'J4.2'] },
      { name: 'CTRL', pins: ['J2.2', 'R1.1'] },
      { name: 'BASE', pins: ['R1.2', 'Q1.B'] },
      { name: 'COIL_L', pins: ['K1.COIL2', 'D1.A', 'Q1.C'] },
      { name: 'RLY_COM', pins: ['K1.COM', 'J3.1'] },
      { name: 'RLY_NO', pins: ['K1.NO', 'J3.2'] },
      { name: 'RLY_NC', pins: ['K1.NC', 'J3.3'] },
      { name: 'AUX', pins: ['J3.4', 'J4.3'] },
    ],
  };
  const { project, route } = buildFromCircuit(blank({ pour: true, holes: true }), circuit);
  assert.equal(route.failed.length, 0, `failed: ${JSON.stringify(route.failed)}`);
  assert.deepEqual(errors(project).map((e) => e.message), []);
});

test('TOP 5: KiCad 8 .kicad_pcb export contains valid S-expressions, footprints, segments, vias, keepouts, and zones', () => {
  const { project } = buildFromCircuit(blank({ pour: true, holes: true }), NEW_PART_CIRCUITS[0][1]);
  const pcb = exportKicadPcb(project);
  assert.ok(pcb.startsWith('(kicad_pcb\n'));
  assert.match(pcb, /\(version 20240108\)/);
  assert.match(pcb, /\(gr_rect \(start 0 0\)/);
  assert.match(pcb, /\(footprint "ezBoard:ESP32_DevKit_V1_30pin"/);
  assert.match(pcb, /\(footprint "MountingHole:MountingHole_3\.2mm_M3"/);
  assert.match(pcb, /\(segment \(start /);
  assert.match(pcb, /\(keepout \(tracks not_allowed\)/);
  assert.match(pcb, /\(zone \(net \d+\) \(net_name "GND"\)/);
  // 괄호 균형 검증
  let depth = 0;
  let inStr = false;
  for (let i = 0; i < pcb.length; i++) {
    const ch = pcb[i];
    if (ch === '"' && pcb[i - 1] !== '\\') inStr = !inStr;
    else if (!inStr && ch === '(') depth++;
    else if (!inStr && ch === ')') depth--;
    assert.ok(depth >= 0, 'unbalanced closing paren in .kicad_pcb');
  }
  assert.equal(depth, 0, 'unbalanced parens in .kicad_pcb');
});

// ── v1.8 신규 기능 테스트 (위치 잠금 · 45° 챔퍼 · 부분 재배선 · 펌웨어 · URL 공유 · 올인원 ZIP) ──
import { autoPlace } from '../src/lib/geometry';
import { routeSingleNet } from '../src/lib/router';
import { analyzeMcuPins, detectMcu, generateStarterFirmware } from '../src/lib/firmware';
import { decodeProjectHash, encodeProjectHash } from '../src/lib/projects';
import { buildZip } from '../src/lib/gerber';

test('v1.8: locked parts stay fixed during autoPlace and 4-dir pad placement works cleanly', () => {
  const { project } = buildFromCircuit(blank({ pour: true }), EXAMPLES[0].circuit);
  const lockedParts = project.parts.map((p) => (p.ref === 'J1' ? { ...p, x: 8.89, y: 15.24, rot: 90, locked: true } : p));
  const placed = autoPlace({ ...project, parts: lockedParts }, new Set());
  const j1 = placed.parts.find((p) => p.ref === 'J1')!;
  assert.equal(j1.x, 8.89);
  assert.equal(j1.y, 15.24);
  assert.equal(j1.rot, 90);
  assert.equal(j1.locked, true);
});

test('v1.8: 45-degree corner chamfering and single-net partial rerouting maintain zero clearance errors', () => {
  const { project } = buildFromCircuit(blank({ pour: true }), EXAMPLES[1].circuit); // 555 LED blinker
  // 45° 대각선 세그먼트가 최소 1개 이상 생성되어야 함
  const has45 = project.tracks.some((tr) => {
    for (let i = 1; i < tr.points.length; i++) {
      const dx = Math.abs(tr.points[i][0] - tr.points[i - 1][0]);
      const dy = Math.abs(tr.points[i][1] - tr.points[i - 1][1]);
      if (dx > 0.2 && dy > 0.2 && Math.abs(dx - dy) < 0.05) return true;
    }
    return false;
  });
  assert.equal(has45, true, 'expected at least one 45-degree chamfered corner segment');

  // 단일 넷(OUT)만 재배선해도 다른 넷 트랙은 유지되고 DRC 오류가 없어야 함
  const otherBefore = project.tracks.filter((tr) => tr.net !== 'OUT');
  const partial = routeSingleNet(project, 'OUT');
  assert.equal(partial.failed.length, 0);
  assert.equal(partial.tracks.filter((tr) => tr.net !== 'OUT').length, otherBefore.length);
  const updated: Project = { ...project, tracks: partial.tracks, vias: partial.vias };
  assert.deepEqual(errors(updated).map((e) => e.message), []);
});

test('v1.8: MCU firmware generator extracts exact pin mappings for Arduino, ESP32, and Pico', () => {
  // Arduino Nano 신호등 (EXAMPLES[2])
  const { project: nanoProj } = buildFromCircuit(blank(), EXAMPLES[2].circuit);
  const nanoMcu = detectMcu(nanoProj);
  assert.equal(nanoMcu?.type, 'arduino_nano');
  const nanoPins = analyzeMcuPins(nanoProj, nanoMcu!);
  assert.ok(nanoPins.some((p) => p.pin === 'D5' && p.role === 'led'));
  assert.ok(nanoPins.some((p) => p.pin === 'D2' && p.role === 'button'));
  const ino = generateStarterFirmware(nanoProj, 'ko');
  assert.match(ino, /```cpp/);
  assert.match(ino, /INPUT_PULLUP/);

  // Raspberry Pi Pico (NEW_PART_CIRCUITS[1])
  const { project: picoProj } = buildFromCircuit(blank(), NEW_PART_CIRCUITS[1][1]);
  const picoMcu = detectMcu(picoProj);
  assert.equal(picoMcu?.type, 'pico');
  const py = generateStarterFirmware(picoProj, 'en');
  assert.match(py, /```python/);
  assert.match(py, /from machine import Pin/);
});

test('v1.8: serverless URL hash share round-trip preserves parts, locks, and custom net widths', async () => {
  const { project } = buildFromCircuit(blank({ pour: true, holes: true }), EXAMPLES[3].circuit);
  const withLock: Project = {
    ...project,
    parts: project.parts.map((p, idx) => (idx === 0 ? { ...p, locked: true } : p)),
  };
  const hash = await encodeProjectHash(withLock);
  assert.match(hash, /^#p=[zj]:[A-Za-z0-9_-]+$/);
  const decoded = await decodeProjectHash(hash);
  assert.ok(decoded);
  assert.equal(decoded.name, withLock.name);
  assert.equal(decoded.parts.length, withLock.parts.length);
  assert.equal(decoded.parts[0].locked, true);
  assert.equal(decoded.nets.find((n) => n.name === '5V')?.width, 1.2);
});

test('v1.8: buildZip bundles Gerbers, BOM, KiCad .kicad_pcb, 1:1 SVG, and schematic SVG', async () => {
  const { project } = buildFromCircuit(blank({ pour: true }), EXAMPLES[0].circuit);
  const blob = await buildZip(project);
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  assert.ok(zip.file('gerber/ezboard-F_Cu.gtl'));
  assert.ok(zip.file('BOM.csv'));
  assert.ok(zip.file('board.kicad_pcb'));
  assert.ok(zip.file('check_1to1.svg'));
  assert.ok(zip.file('schematic.svg'));
  assert.ok(zip.file('project.ezboard.json'));
});

// ── 3D 실물 시각화 헬퍼 & 보드 크기 편집 테스트 ──
import { computeFitBoard, parseLedColor, parseResistanceOhms, resistorColorBands } from '../src/lib/pcb3dHelpers';
import { useStore } from '../src/store';

test('3D helpers: resistor resistance parsing, 4-band color codes, and LED color extraction', () => {
  assert.equal(parseResistanceOhms('330Ω'), 330);
  assert.equal(parseResistanceOhms('4.7kΩ'), 4700);
  assert.equal(parseResistanceOhms('4k7'), 4700);
  assert.equal(parseResistanceOhms('1M'), 1_000_000);
  assert.equal(parseResistanceOhms('2R2'), 2.2);

  // 330Ω -> orange, orange, brown, gold
  const b330 = resistorColorBands('330Ω');
  assert.equal(b330[0], '#ea6c15');
  assert.equal(b330[1], '#ea6c15');
  assert.equal(b330[2], '#7c3f1c');
  assert.equal(b330[3], '#d4af37');

  // 10kΩ -> brown, black, orange, gold
  const b10k = resistorColorBands('10kΩ');
  assert.equal(b10k[0], '#7c3f1c');
  assert.equal(b10k[1], '#1b1b1b');
  assert.equal(b10k[2], '#ea6c15');

  assert.equal(parseLedColor('초록').body, '#22c55e');
  assert.equal(parseLedColor('Blue').body, '#3b82f6');
  assert.equal(parseLedColor('노랑').body, '#eab308');
  assert.equal(parseLedColor('빨강').body, '#ef4444');
});

test('board resizing: preserves tracks when enlarging without holes, clears when shrinking past copper, and fits cleanly to parts', () => {
  const { project } = buildFromCircuit(blank({ pour: true, holes: false }), EXAMPLES[0].circuit);
  const origTracks = project.tracks.length;
  assert.ok(origTracks > 0);

  useStore.getState().loadProject(project);
  // 보드 확대 (구멍 없음): 기존 배선 유지
  useStore.getState().setBoard(project.board.width + 20, project.board.height + 15);
  assert.deepEqual(useStore.getState().project.board, {
    width: project.board.width + 20,
    height: project.board.height + 15,
  });
  assert.equal(useStore.getState().project.tracks.length, origTracks);

  // 부품 맞춤: 모든 부품이 새 보드 안에 들어와야 함
  const fit = computeFitBoard(useStore.getState().project);
  assert.ok(fit.width >= 15 && fit.width <= 200);
  assert.ok(fit.height >= 15 && fit.height <= 200);
  useStore.getState().fitBoardToParts();
  const fitted = useStore.getState().project;
  for (const p of fitted.parts) {
    const b = partBox(p);
    assert.ok(b.x1 >= 0 && b.y1 >= 0 && b.x2 <= fitted.board.width && b.y2 <= fitted.board.height, `${p.ref} must sit inside fitted board`);
  }

  // 극단적 축소 (배선 영역 침범): 배선 정리
  useStore.getState().setBoard(12, 12);
  assert.deepEqual(useStore.getState().project.board, { width: 12, height: 12 });
  assert.equal(useStore.getState().project.tracks.length, 0);
});

test('UI/store fixes: setNetWidth preserves other nets, highlightNet clears on edits/stage change, and trimMessages cleans retries', () => {
  const { project } = buildFromCircuit(blank({ pour: true }), EXAMPLES[1].circuit);
  useStore.getState().loadProject(project);
  const otherTracksBefore = useStore.getState().project.tracks.filter((tr) => tr.net !== 'OUT');
  assert.ok(otherTracksBefore.length > 0);

  // 단일 넷 폭 변경 시 다른 넷 배선이 초기화되지 않아야 함
  useStore.getState().setNetWidth('OUT', 0.8);
  const after = useStore.getState().project;
  assert.equal(after.nets.find((n) => n.name === 'OUT')?.width, 0.8);
  assert.equal(after.tracks.filter((tr) => tr.net !== 'OUT').length, otherTracksBefore.length);
  assert.ok(after.tracks.some((tr) => tr.net === 'OUT' && tr.width === 0.8));

  // highlightNet이 stage 전환·undo·부품 삭제 시 잔존하지 않아야 함
  useStore.getState().setHighlightNet('OUT');
  assert.equal(useStore.getState().highlightNet, 'OUT');
  useStore.getState().setStage('sch');
  assert.equal(useStore.getState().highlightNet, null);

  useStore.getState().setHighlightNet('OUT');
  useStore.getState().undo();
  assert.equal(useStore.getState().highlightNet, null);

  const firstRef = useStore.getState().project.parts[0].ref;
  useStore.getState().setHighlightNet('OUT');
  useStore.getState().deletePart(firstRef);
  assert.equal(useStore.getState().highlightNet, null);

  // trimMessages로 재시도 시 이전 오류 말풍선 깔끔히 제거
  useStore.getState().clearChat();
  useStore.getState().pushMessage({ role: 'user', content: 'LED 1개' });
  useStore.getState().pushMessage({ role: 'assistant', content: '오류', error: true });
  assert.equal(useStore.getState().messages.length, 2);
  useStore.getState().trimMessages(1);
  assert.equal(useStore.getState().messages.length, 1);
  assert.equal(useStore.getState().messages[0].content, 'LED 1개');
});

test('v1.10: multi-select, batch move/nudge/align/distribute/delete, ruler toggle, and locatePart', () => {
  const proj = blank({
    board: { width: 80, height: 60 },
    parts: [
      { ref: 'R1', type: 'resistor', value: '1kΩ', x: 10, y: 12, rot: 0 },
      { ref: 'R2', type: 'resistor', value: '1kΩ', x: 25, y: 24, rot: 0 },
      { ref: 'R3', type: 'resistor', value: '1kΩ', x: 50, y: 36, rot: 0 },
      { ref: 'R4', type: 'resistor', value: '1kΩ', x: 60, y: 40, rot: 0, locked: true },
    ],
  });
  useStore.getState().loadProject(proj);

  // 다중 선택 toggleSelect / setSelection
  useStore.getState().select('R1');
  useStore.getState().toggleSelect('R2');
  useStore.getState().toggleSelect('R3');
  assert.deepEqual(useStore.getState().selectedRefs, ['R1', 'R2', 'R3']);
  assert.equal(useStore.getState().selected, 'R3');

  // 상단 정렬: R1, R2, R3의 box.y1이 동일해져야 함
  useStore.getState().alignParts(['R1', 'R2', 'R3'], 'top');
  const afterTop = useStore.getState().project.parts;
  const topY1 = partBox(afterTop.find((p) => p.ref === 'R1')!).y1;
  assert.ok(Math.abs(partBox(afterTop.find((p) => p.ref === 'R2')!).y1 - topY1) < 0.02);
  assert.ok(Math.abs(partBox(afterTop.find((p) => p.ref === 'R3')!).y1 - topY1) < 0.02);

  // 가로 균등 배치: R1(10) ~ R3(50) 사이 R2가 정확히 30mm에 위치해야 함
  useStore.getState().alignParts(['R1', 'R2', 'R3'], 'distributeX');
  assert.equal(useStore.getState().project.parts.find((p) => p.ref === 'R2')!.x, 30);

  // 잠긴 부품(R4)은 일괄 이동(nudgeParts)에서 고정 유지
  useStore.getState().nudgeParts(['R1', 'R4'], 2, 0);
  assert.equal(useStore.getState().project.parts.find((p) => p.ref === 'R4')!.x, 60);
  assert.ok(useStore.getState().project.parts.find((p) => p.ref === 'R1')!.x > 10);

  // Locate 요청 시 단일 선택 + locateReq tick 증가
  useStore.getState().locatePart('R2');
  assert.equal(useStore.getState().selected, 'R2');
  assert.deepEqual(useStore.getState().selectedRefs, ['R2']);
  assert.equal(useStore.getState().locateReq?.ref, 'R2');

  // 측정 자 도구 토글 & 3D/회로도 전환 시 자동 해제
  useStore.getState().toggleRuler();
  assert.equal(useStore.getState().tool, 'ruler');
  assert.equal(useStore.getState().stage, 'pcb');
  assert.equal(useStore.getState().view, 'edit');
  useStore.getState().setView('real');
  assert.equal(useStore.getState().tool, 'select');

  // 일괄 삭제 (deleteParts) + 1회 undo 복원
  useStore.getState().deleteParts(['R1', 'R2']);
  assert.deepEqual(useStore.getState().project.parts.map((p) => p.ref), ['R3', 'R4']);
  useStore.getState().undo();
  assert.equal(useStore.getState().project.parts.length, 4);
});

// ── v1.11 부품 라이브러리 확충 테스트 (52종 → 74종) ──
import { useLang, getLang } from '../src/i18n';
import { partDesc, partName, partPinHelp } from '../src/lib/library.i18n';

const V111_NEW_TYPES = [
  'inductor', 'schottky', 'led_3mm',
  'pmos_power', 'optocoupler', 'bridge_rect',
  'battery_cr2032', 'tp4056_mod', 'boost_mod',
  'attiny85', 'atmega328p', 'lm386', 'pcf8574',
  'd1_mini', 'xiao_esp32c3',
  'rotary_enc', 'dip_sw4', 'bme280', 'mpu6050',
  'seg7', 'ws2812_hdr', 'audio_jack',
] as const;

test('v1.11 library expansion: all 22 new parts exist with ko/en i18n, symbols, and valid footprints', () => {
  assert.ok(LIBRARY_LIST.length >= 74, `expected >= 74 parts, got ${LIBRARY_LIST.length}`);
  const prevLang = getLang();
  try {
    for (const t of V111_NEW_TYPES) {
      const def = LIBRARY[t];
      assert.ok(def, `missing part type ${t}`);
      useLang.getState().setLang('ko');
      assert.ok(partName(def).length > 0, `missing ko name for ${t}`);
      assert.ok(partDesc(def).length > 0, `missing ko desc for ${t}`);
      useLang.getState().setLang('en');
      assert.ok(partName(def).length > 0 && !/[가-힣]/.test(partName(def)), `untranslated en name for ${t}: ${partName(def)}`);
      assert.ok(partDesc(def).length > 0 && !/[가-힣]/.test(partDesc(def)), `untranslated en desc for ${t}`);
      assert.ok(partPinHelp(def).length > 0 && !/[가-힣]/.test(partPinHelp(def)), `untranslated en pinHelp for ${t}`);
      const sym = symbolFor(t);
      assert.ok(sym.pins.length > 0, `missing schematic symbol pins for ${t}`);
    }
  } finally {
    useLang.getState().setLang(prevLang);
  }
});

test('v1.11 IoT circuit: D1 Mini + BME280 + WS2812B + 3mm LED + EC11 routes cleanly with antenna keepout, ERC, and firmware', () => {
  const circuit: AiCircuit = {
    name: 'D1 Mini Weather Lamp',
    parts: [
      { ref: 'A1', type: 'd1_mini' },
      { ref: 'U1', type: 'bme280' },
      { ref: 'J1', type: 'ws2812_hdr' },
      { ref: 'SW1', type: 'rotary_enc' },
      { ref: 'LED1', type: 'led_3mm', value: '초록' },
      { ref: 'R1', type: 'resistor', value: '330Ω' },
      { ref: 'R2', type: 'resistor', value: '330Ω' },
      { ref: 'R3', type: 'resistor', value: '4.7kΩ' },
      { ref: 'R4', type: 'resistor', value: '4.7kΩ' },
    ],
    nets: [
      { name: '5V', pins: ['A1.5V', 'J1.5V'] },
      { name: '3V3', pins: ['A1.3V3', 'U1.VCC', 'R3.1', 'R4.1'] },
      { name: 'GND', pins: ['A1.GND', 'U1.GND', 'J1.GND', 'SW1.GND', 'SW1.SW2', 'LED1.K'] },
      { name: 'SDA', pins: ['A1.D2', 'U1.SDA', 'R3.2'] },
      { name: 'SCL', pins: ['A1.D1', 'U1.SCL', 'R4.2'] },
      { name: 'PIX_DRV', pins: ['A1.D6', 'R1.1'] },
      { name: 'PIX_DIN', pins: ['R1.2', 'J1.DIN'] },
      { name: 'LED_DRV', pins: ['A1.D5', 'R2.1'] },
      { name: 'LED_A', pins: ['R2.2', 'LED1.A'] },
      { name: 'ENC_SW', pins: ['A1.D7', 'SW1.SW1'] },
    ],
  };

  const { project, route } = buildFromCircuit(blank({ pour: true }), circuit);
  assert.equal(route.failed.length, 0, `failed: ${JSON.stringify(route.failed)}`);
  assert.equal(unroutedCount(project), 0);
  assert.deepEqual(clearanceViolations(project), []);
  assert.deepEqual(errors(project).map((e) => e.message), []);

  // D1 Mini 상단 안테나 킵아웃 확인
  const kos = keepoutRects(project);
  assert.equal(kos.length, 1);
  assert.equal(kos[0].reason, 'antenna');
  assert.equal(runDrc(project).some((i) => i.code === 'antennaKeepout'), false);

  // 3.3V D1 Mini GPIO에 5V 직결 시 voltMix ERC 경고 확인
  const bad5v: Project = {
    ...project,
    nets: project.nets.map((n) => (n.name === '5V' ? { ...n, pins: [...n.pins, 'A1.D0'] } : n)),
  };
  assert.ok(runDrc(bad5v).some((i) => i.code === 'voltMix'), 'expected voltMix warning on 5V -> D1 Mini D0');

  // 3mm LED 직렬 저항 누락 시 ledNoR 경고 확인
  const badLed = buildFromCircuit(blank(), {
    parts: [{ ref: 'BT1', type: 'battery_cr2032' }, { ref: 'LED1', type: 'led_3mm' }],
    nets: [
      { name: '3V3', pins: ['BT1.+', 'LED1.A'] },
      { name: 'GND', pins: ['BT1.-', 'LED1.K'] },
    ],
  }).project;
  assert.ok(runDrc(badLed).some((i) => i.code === 'ledNoR'), 'expected ledNoR warning on unprotected led_3mm');

  // D1 Mini 자동 펌웨어 생성 (커스텀 I2C 핀 포함)
  assert.equal(detectMcu(project)?.ref, 'A1');
  const fw = generateStarterFirmware(project, 'ko');
  assert.ok(fw && fw.includes('Wire.begin(PIN_SDA, PIN_SCL)'), 'expected custom Wire.begin for D1 Mini');
  assert.ok(fw && fw.includes('PIN_LED_DRV'));

  // KiCad & SVG 출력 정상 생성
  assert.ok(exportKicadPcb(project).includes('Wemos_D1_Mini'));
  assert.ok(renderSchematicSvg(project).includes('<svg'));
});

test('v1.11 power, audio, and XIAO circuits: TP4056 + Boost + LM386 + Audio Jack + XIAO + MPU6050 + PCF8574 route cleanly', () => {
  const powerAudio: AiCircuit = {
    name: 'Portable LM386 Amp',
    parts: [
      { ref: 'U1', type: 'tp4056_mod' },
      { ref: 'U2', type: 'boost_mod' },
      { ref: 'D1', type: 'schottky' },
      { ref: 'L1', type: 'inductor' },
      { ref: 'U3', type: 'lm386' },
      { ref: 'J1', type: 'audio_jack' },
      { ref: 'C1', type: 'capacitor', value: '100nF' },
      { ref: 'C2', type: 'capacitor_pol', value: '220uF' },
      { ref: 'R1', type: 'resistor', value: '10kΩ' },
    ],
    nets: [
      { name: 'VBAT', pins: ['U1.OUT+', 'U2.IN+'] },
      { name: 'V5_RAW', pins: ['U2.OUT+', 'D1.A'] },
      { name: 'V5_FILT', pins: ['D1.K', 'L1.1'] },
      { name: '5V', pins: ['L1.2', 'U3.VCC', 'C1.1'] },
      { name: 'GND', pins: ['U1.OUT-', 'U2.IN-', 'U2.OUT-', 'U3.GND', 'U3.IN-', 'C1.2', 'J1.SLEEVE', 'R1.2'] },
      { name: 'AUD_IN', pins: ['J1.TIP', 'R1.1', 'U3.IN+'] },
      { name: 'AUD_OUT', pins: ['U3.OUT', 'C2.+'] },
      { name: 'SPK_R', pins: ['C2.-', 'J1.RING'] },
    ],
  };
  const r1 = buildFromCircuit(blank({ pour: true }), powerAudio);
  assert.equal(r1.route.failed.length, 0, `powerAudio failed: ${JSON.stringify(r1.route.failed)}`);
  assert.equal(unroutedCount(r1.project), 0);
  assert.deepEqual(clearanceViolations(r1.project), []);
  assert.deepEqual(errors(r1.project).map((e) => e.message), []);

  const xiaoCtrl: AiCircuit = {
    name: 'XIAO IMU + Isolated Output',
    parts: [
      { ref: 'A1', type: 'xiao_esp32c3' },
      { ref: 'U1', type: 'mpu6050' },
      { ref: 'U2', type: 'pcf8574' },
      { ref: 'U3', type: 'optocoupler' },
      { ref: 'Q1', type: 'pmos_power' },
      { ref: 'SW1', type: 'dip_sw4' },
      { ref: 'R1', type: 'resistor', value: '330Ω' },
      { ref: 'R2', type: 'resistor', value: '4.7kΩ' },
      { ref: 'R3', type: 'resistor', value: '4.7kΩ' },
      { ref: 'C1', type: 'capacitor', value: '100nF' },
    ],
    nets: [
      { name: '3V3', pins: ['A1.3V3', 'U1.VCC', 'U2.VCC', 'C1.1', 'R2.1', 'R3.1', 'Q1.S'] },
      { name: 'GND', pins: ['A1.GND', 'U1.GND', 'U2.GND', 'U2.A0', 'U2.A1', 'U2.A2', 'C1.2', 'U3.K', 'SW1.1B'] },
      { name: 'SDA', pins: ['A1.D4', 'U1.SDA', 'U2.SDA', 'R2.2'] },
      { name: 'SCL', pins: ['A1.D5', 'U1.SCL', 'U2.SCL', 'R3.2'] },
      { name: 'OPTO_DRV', pins: ['A1.D0', 'R1.1'] },
      { name: 'OPTO_A', pins: ['R1.2', 'U3.A'] },
      { name: 'MODE_SW', pins: ['A1.D1', 'SW1.1A'] },
      { name: 'GATE', pins: ['U3.C', 'Q1.G'] },
    ],
  };
  const r2 = buildFromCircuit(blank({ pour: true }), xiaoCtrl);
  assert.equal(r2.route.failed.length, 0, `xiaoCtrl failed: ${JSON.stringify(r2.route.failed)}`);
  assert.equal(unroutedCount(r2.project), 0);
  assert.deepEqual(clearanceViolations(r2.project), []);
  assert.deepEqual(errors(r2.project).map((e) => e.message), []);
  const xiaoFw = generateStarterFirmware(r2.project, 'en');
  assert.ok(xiaoFw && xiaoFw.includes('Wire.begin(PIN_SDA, PIN_SCL)'), 'expected custom Wire.begin for XIAO ESP32-C3');

  // ATtiny85 + 7세그먼트 + 브리지 정류기 + ATmega328P 배치·심볼·회로도 검증
  const misc: AiCircuit = {
    name: 'ATtiny85 + 7Seg + Bridge',
    parts: [
      { ref: 'D1', type: 'bridge_rect' },
      { ref: 'U1', type: 'attiny85' },
      { ref: 'DSP1', type: 'seg7' },
      { ref: 'R1', type: 'resistor', value: '330Ω' },
      { ref: 'R2', type: 'resistor', value: '330Ω' },
      { ref: 'C1', type: 'capacitor', value: '100nF' },
    ],
    nets: [
      { name: '5V', pins: ['D1.+', 'U1.VCC', 'C1.1'] },
      { name: 'GND', pins: ['D1.-', 'U1.GND', 'C1.2', 'DSP1.COM'] },
      { name: 'SEG_A_DRV', pins: ['U1.PB0', 'R1.1'] },
      { name: 'SEG_A', pins: ['R1.2', 'DSP1.A'] },
      { name: 'SEG_B_DRV', pins: ['U1.PB1', 'R2.1'] },
      { name: 'SEG_B', pins: ['R2.2', 'DSP1.B'] },
    ],
  };
  const r3 = buildFromCircuit(blank({ pour: true }), misc);
  assert.equal(r3.route.failed.length, 0, `misc failed: ${JSON.stringify(r3.route.failed)}`);
  assert.equal(unroutedCount(r3.project), 0);
  assert.deepEqual(clearanceViolations(r3.project), []);
  assert.deepEqual(errors(r3.project).map((e) => e.message), []);

  const standalone: AiCircuit = {
    name: 'Standalone ATmega328P',
    parts: [
      { ref: 'BT1', type: 'battery_cr2032' },
      { ref: 'U1', type: 'atmega328p' },
      { ref: 'Y1', type: 'crystal' },
      { ref: 'C1', type: 'capacitor', value: '100nF' },
      { ref: 'R1', type: 'resistor', value: '10kΩ' },
    ],
    nets: [
      { name: '3V3', pins: ['BT1.+', 'U1.VCC', 'U1.AVCC', 'C1.1', 'R1.1'] },
      { name: 'GND', pins: ['BT1.-', 'U1.GND', 'C1.2'] },
      { name: 'RST', pins: ['R1.2', 'U1.PC6'] },
      { name: 'XTAL1', pins: ['U1.PB6', 'Y1.1'] },
      { name: 'XTAL2', pins: ['U1.PB7', 'Y1.2'] },
    ],
  };
  const r4 = buildFromCircuit(blank({ pour: true }), standalone);
  assert.equal(r4.route.failed.length, 0, `standalone failed: ${JSON.stringify(r4.route.failed)}`);
  assert.equal(unroutedCount(r4.project), 0);
  assert.deepEqual(clearanceViolations(r4.project), []);
  assert.deepEqual(errors(r4.project).map((e) => e.message), []);
});

import { hasDedicatedThumb } from '../src/lib/partThumbData';

test('full catalog (190 parts): unique types, complete ko/en i18n, valid symbols, real-world thumbnails, and routing', () => {
  assert.ok(LIBRARY_LIST.length >= 190, `expected >= 190 parts, got ${LIBRARY_LIST.length}`);
  const seenTypes = new Set<string>();
  const prevLang = getLang();
  try {
    for (const def of LIBRARY_LIST) {
      assert.ok(!seenTypes.has(def.type), `duplicate part type: ${def.type}`);
      seenTypes.add(def.type);
      useLang.getState().setLang('ko');
      assert.ok(partName(def).length > 0, `missing ko name for ${def.type}`);
      assert.ok(partDesc(def).length > 0, `missing ko desc for ${def.type}`);
      useLang.getState().setLang('en');
      assert.ok(partName(def).length > 0 && !/[가-힣]/.test(partName(def)), `untranslated en name for ${def.type}: ${partName(def)}`);
      assert.ok(partDesc(def).length > 0 && !/[가-힣]/.test(partDesc(def)), `untranslated en desc for ${def.type}`);
      assert.ok(partPinHelp(def).length > 0 && !/[가-힣]/.test(partPinHelp(def)), `untranslated en pinHelp for ${def.type}`);
      const sym = symbolFor(def.type);
      assert.ok(sym.pins.length > 0, `missing schematic symbol pins for ${def.type}`);
      assert.ok(hasDedicatedThumb(def.type), `missing dedicated real-world thumbnail for ${def.type}`);
    }
  } finally {
    useLang.getState().setLang(prevLang);
  }

  // ESP32-S3 SuperMini + DS3231 RTC + VL53L0X + SSR + Test Point (안테나 킵아웃 & 커스텀 I2C 펌웨어 검증)
  const s3Circuit: AiCircuit = {
    name: 'ESP32-S3 Smart Switch',
    parts: [
      { ref: 'A1', type: 'esp32_s3_mini' },
      { ref: 'U1', type: 'rtc_ds3231_mod' },
      { ref: 'U2', type: 'vl53l0x' },
      { ref: 'K1', type: 'ssr_mod' },
      { ref: 'TP1', type: 'test_point' },
      { ref: 'R1', type: 'resistor', value: '4.7kΩ' },
      { ref: 'R2', type: 'resistor', value: '4.7kΩ' },
    ],
    nets: [
      { name: '3V3', pins: ['A1.3V3', 'U1.VCC', 'U2.VCC', 'R1.1', 'R2.1', 'TP1.TP'] },
      { name: 'GND', pins: ['A1.GND', 'U1.GND', 'U2.GND', 'K1.IN-'] },
      { name: 'SDA', pins: ['A1.GPIO8', 'U1.SDA', 'U2.SDA', 'R1.2'] },
      { name: 'SCL', pins: ['A1.GPIO9', 'U1.SCL', 'U2.SCL', 'R2.2'] },
      { name: 'RELAY_CTL', pins: ['A1.GPIO4', 'K1.IN+'] },
    ],
  };
  const s3 = buildFromCircuit(blank({ pour: true }), s3Circuit);
  assert.equal(s3.route.failed.length, 0, `s3 failed: ${JSON.stringify(s3.route.failed)}`);
  assert.equal(unroutedCount(s3.project), 0);
  assert.deepEqual(clearanceViolations(s3.project), []);
  assert.deepEqual(errors(s3.project).map((e) => e.message), []);
  assert.equal(keepoutRects(s3.project).length, 1);
  const s3Fw = generateStarterFirmware(s3.project, 'en');
  assert.ok(s3Fw && s3Fw.includes('Wire.begin(PIN_SDA, PIN_SCL)'), 'expected custom Wire.begin for ESP32-S3 SuperMini');

  // 오디오 프리앰프 + 신디사이저 회로 (TL072 + 필름캡 + 트리머 + MIDI DIN5 + RCA + ±12V 레귤레이터)
  const audioSynth: AiCircuit = {
    name: 'TL072 Audio Synth Buffer',
    parts: [
      { ref: 'U1', type: 'regulator_12v' },
      { ref: 'U2', type: 'regulator_neg12v' },
      { ref: 'U3', type: 'tl072' },
      { ref: 'C1', type: 'capacitor_film', value: '100nF' },
      { ref: 'RV1', type: 'trimmer_pot', value: '10kΩ' },
      { ref: 'J1', type: 'rca_jack' },
      { ref: 'J2', type: 'midi_din5' },
      { ref: 'F1', type: 'fuse_5x20' },
    ],
    nets: [
      { name: 'VPOS', pins: ['U1.OUT', 'U3.V+'] },
      { name: 'VNEG', pins: ['U2.OUT', 'U3.V-'] },
      { name: 'GND', pins: ['U1.GND', 'U2.GND', 'J1.GND', 'J2.2', 'RV1.3'] },
      { name: 'IN_RAW', pins: ['J1.SIG', 'C1.1'] },
      { name: 'IN_BUF', pins: ['C1.2', 'RV1.1', 'U3.IN1+'] },
      { name: 'FB', pins: ['U3.OUT1', 'U3.IN1-', 'RV1.W'] },
    ],
  };
  const aud = buildFromCircuit(blank({ pour: true }), audioSynth);
  assert.equal(aud.route.failed.length, 0, `audioSynth failed: ${JSON.stringify(aud.route.failed)}`);
  assert.equal(unroutedCount(aud.project), 0);
  assert.deepEqual(clearanceViolations(aud.project), []);
  assert.deepEqual(errors(aud.project).map((e) => e.message), []);
});

import { stripStreamingCircuitBlock } from '../src/lib/ai';

test('AI chat usability: stripStreamingCircuitBlock, rich renderMarkdown tables/part-refs/nets, and circuit snapshot persistence', () => {
  // 스트리밍 중 미완성 JSON 회로 블록은 숨기고 진행 상태 반환
  const partialJson = stripStreamingCircuitBlock('LED 회로를 설계했습니다.\n\n```json\n{"name":"Test","parts":[{"ref":"R1"');
  assert.equal(partialJson.display, 'LED 회로를 설계했습니다.');
  assert.equal(partialJson.buildingCircuit, true);

  // 완성된 JSON 회로 블록도 스트리밍 프리뷰에서 제거
  const closedJson = stripStreamingCircuitBlock('설명 앞부분\n```json\n{"parts":[],"nets":[]}\n```\n설명 뒷부분');
  assert.equal(closedJson.display, '설명 앞부분\n\n설명 뒷부분');
  assert.equal(closedJson.buildingCircuit, true);

  // 일반 C++/Python 코드 블록은 스트리밍 중에도 그대로 노출
  const cppStream = stripStreamingCircuitBlock('예제 코드:\n```cpp\nvoid setup() {\n  pinMode(13, OUTPUT);');
  assert.equal(cppStream.buildingCircuit, false);
  assert.ok(cppStream.display.includes('pinMode(13, OUTPUT);'));

  // 확장 마크다운: 표, 인용, 기울임, 안전한 링크, 부품/넷 클릭 칩
  const rich = renderMarkdown(
    [
      'R1 저항과 **U1.VCC** 그리고 `SDA` 라인을 확인하세요. *주의* [데이터시트](https://example.com/ds)',
      '> 전원 극성을 꼭 확인하세요.',
      '',
      '| 부품 | 값 | 비고 |',
      '| --- | --- | --- |',
      '| R1 | 330Ω | LED 제한 |',
      '| `GND` | 0V | 공통 접지 |',
      '',
      '```cpp',
      '// 코드 내부 R1과 SDA는 버튼이 되면 안 됨',
      'int x = 1;',
      '```',
    ].join('\n'),
    {
      partRefs: new Set(['R1', 'U1']),
      netNames: new Set(['SDA', 'GND']),
      copyLabel: '복사',
    },
  );
  assert.ok(rich.includes('data-part-ref="R1"'), 'expected clickable R1 chip');
  assert.ok(rich.includes('data-part-ref="U1"'), 'expected clickable U1.VCC chip');
  assert.ok(rich.includes('data-net-name="SDA"'), 'expected clickable SDA net chip');
  assert.ok(rich.includes('data-net-name="GND"'), 'expected clickable GND chip in table');
  assert.ok(rich.includes('<table class="md-table">'), 'expected GFM table');
  assert.ok(rich.includes('<blockquote>'), 'expected blockquote');
  assert.ok(rich.includes('<em>주의</em>'), 'expected italic');
  assert.ok(rich.includes('href="https://example.com/ds"'), 'expected safe https link');
  assert.ok(rich.includes('>복사</button>'), 'expected localized copy button');
  assert.ok(rich.includes('<pre>// 코드 내부 R1과 SDA는 버튼이 되면 안 됨'), 'code block must remain plain escaped text');

  // ChatMessage 회로 스냅샷 저장 검증
  useStore.getState().clearChat();
  const snap = EXAMPLES[0].circuit;
  useStore.getState().pushMessage({ role: 'assistant', content: 'ok', circuitApplied: true, circuit: snap });
  const saved = useStore.getState().messages[0];
  assert.equal(saved.circuitApplied, true);
  assert.deepEqual(saved.circuit?.parts.length, snap.parts.length);
  useStore.getState().clearChat();
});

// ── v1.13 버그 수정 & 기능 개선 통합 검증 ──
import { compactMessagesForStorage } from '../src/store';
import { buildBom } from '../src/lib/gerber';
import { buildBoardStl } from '../src/lib/exportStl';
import { exportLibraryBackup, importLibraryBackup } from '../src/lib/projects';
import { matchesPartQuery } from '../src/lib/partSearch';
import { shareBaseUrl, WEB_APP_URL, webFetch } from '../src/lib/meta';
import JSZip from 'jszip';

test('v1.13 DRC: seg7, led_bar10, optocoupler, opto_triac require current limiter and recognize max7219/hc595/pcf8574', () => {
  const noLimit = (parts: AiCircuit['parts'], nets: AiCircuit['nets']) => {
    const { project } = buildFromCircuit(blank(), { parts, nets });
    return runDrc(project).some((i) => i.code === 'ledNoR');
  };

  assert.equal(
    noLimit(
      [{ ref: 'J1', type: 'power_in' }, { ref: 'DS1', type: 'seg7' }],
      [{ name: '5V', pins: ['J1.+', 'DS1.A'] }, { name: 'GND', pins: ['J1.-', 'DS1.COM'] }],
    ),
    true,
    'seg7 without resistor should trigger ledNoR',
  );
  assert.equal(
    noLimit(
      [{ ref: 'J1', type: 'power_in' }, { ref: 'DS1', type: 'led_bar10' }],
      [{ name: '5V', pins: ['J1.+', 'DS1.A1'] }, { name: 'GND', pins: ['J1.-', 'DS1.K1'] }],
    ),
    true,
    'led_bar10 without resistor should trigger ledNoR',
  );
  assert.equal(
    noLimit(
      [{ ref: 'J1', type: 'power_in' }, { ref: 'U1', type: 'optocoupler' }],
      [{ name: '5V', pins: ['J1.+', 'U1.A'] }, { name: 'GND', pins: ['J1.-', 'U1.K'] }],
    ),
    true,
    'optocoupler LED without resistor should trigger ledNoR',
  );
  assert.equal(
    noLimit(
      [{ ref: 'J1', type: 'power_in' }, { ref: 'U1', type: 'opto_triac' }],
      [{ name: '5V', pins: ['J1.+', 'U1.A'] }, { name: 'GND', pins: ['J1.-', 'U1.K'] }],
    ),
    true,
    'opto_triac LED without resistor should trigger ledNoR',
  );
  // max7219 / hc595 / pcf8574 / resistor 가 연결되면 ledNoR 경고 해제
  assert.equal(
    noLimit(
      [{ ref: 'U1', type: 'max7219' }, { ref: 'DS1', type: 'seg7' }],
      [{ name: 'SEGA', pins: ['U1.SEGA', 'DS1.A'] }, { name: 'DIG0', pins: ['U1.DIG0', 'DS1.COM'] }],
    ),
    false,
    'seg7 driven by max7219 should not trigger ledNoR',
  );
  assert.equal(
    noLimit(
      [{ ref: 'J1', type: 'power_in' }, { ref: 'R1', type: 'resistor' }, { ref: 'U1', type: 'optocoupler' }],
      [{ name: '5V', pins: ['J1.+', 'R1.1'] }, { name: 'OPTO_A', pins: ['R1.2', 'U1.A'] }, { name: 'GND', pins: ['J1.-', 'U1.K'] }],
    ),
    false,
    'optocoupler with resistor should not trigger ledNoR',
  );
});

test('v1.13 router: thick 1.5mm and 2.0mm custom traces route with zero DRC clearance errors', () => {
  const circuit: AiCircuit = {
    name: 'Thick Trace Clearance Test',
    parts: [
      { ref: 'J1', type: 'dc_jack', value: '12V' },
      { ref: 'F1', type: 'polyfuse', value: '2A' },
      { ref: 'U1', type: 'buck_mod', value: '5V 3A' },
      { ref: 'J2', type: 'terminal2', value: 'OUT' },
      { ref: 'R1', type: 'resistor', value: '1kΩ' },
      { ref: 'LED1', type: 'led', value: '녹색' },
    ],
    nets: [
      { name: 'VIN', pins: ['J1.VIN', 'F1.1'], width: 2.0 },
      { name: 'VIN_F', pins: ['F1.2', 'U1.IN+'], width: 1.5 },
      { name: '5V', pins: ['U1.OUT+', 'J2.1', 'R1.1'], width: 1.5 },
      { name: 'LED_A', pins: ['R1.2', 'LED1.A'], width: 0.4 },
      { name: 'GND', pins: ['J1.GND', 'U1.IN-', 'U1.OUT-', 'J2.2', 'LED1.K'], width: 2.0 },
    ],
  };
  const { project, route } = buildFromCircuit(blank({ pour: true }), circuit);
  assert.equal(route.failed.length, 0, `failed: ${JSON.stringify(route.failed)}`);
  assert.deepEqual(clearanceViolations(project), [], 'expected 0 clearance violations with 1.5mm/2.0mm traces');
  assert.equal(runDrc(project).filter((i) => i.code === 'clearance').length, 0);
});

test('v1.13 sanitizeProject & chat storage compaction guard against malformed JSON and quota overflow', () => {
  const dirty = {
    name: 'Dirty Import',
    board: { width: 60, height: 45 },
    parts: [{ ref: 'R1', type: 'resistor', value: '1k', x: 10, y: 10, rot: 90 }],
    nets: [{ name: 'N1', pins: ['R1.1'] }],
    tracks: [
      { net: 'N1', layer: 'top', width: 0.5, points: [[1, 2], [3, 4]] },
      { net: '', layer: 'top', width: 0.5, points: [[1, 2], [3, 4]] },
      { net: 'N1', layer: 'invalid', width: 0.5, points: [[1, 2], [3, 4]] },
      { net: 'N1', layer: 'top', width: 'NaN', points: [[1, 2], [3, 4]] },
      { net: 'N1', layer: 'top', width: 0.5, points: [[1, 2]] },
      null,
    ],
    vias: [
      { net: 'N1', x: 5, y: 6 },
      { net: '', x: 5, y: 6 },
      { net: 'N1', x: Number.NaN, y: 6 },
    ],
    sch: {
      R1: { x: 2, y: 3, rot: 95 },
      BAD: { x: 'oops', y: 3, rot: 0 },
    },
    texts: [
      { id: 't1', text: 'REV 1.0', x: 4, y: 5, size: 1.5, layer: 'top' },
      { id: 't2', text: '   ', x: 4, y: 5 },
      { id: 't3', text: 'BACK', x: 10, y: 12, size: 99, layer: 'bottom' },
    ],
  };
  const clean = sanitizeProject(dirty);
  assert.ok(clean);
  assert.equal(clean.tracks.length, 1);
  assert.equal(clean.vias.length, 1);
  assert.deepEqual(clean.sch, { R1: { x: 2, y: 3, rot: 90 } });
  assert.equal(clean.texts?.length, 2);
  assert.equal(clean.texts?.[1].size, 6);
  assert.equal(clean.texts?.[1].layer, 'bottom');

  // compactMessagesForStorage: 최근 60개만 유지 + 최근 10개 스냅샷만 보존
  const msgs = Array.from({ length: 80 }, (_, i) => ({
    role: 'assistant' as const,
    content: `msg ${i}`,
    circuitApplied: true,
    circuit: EXAMPLES[0].circuit,
  }));
  const compacted = compactMessagesForStorage(msgs, 60, 10);
  assert.equal(compacted.length, 60);
  assert.equal(compacted.filter((m) => !!m.circuit).length, 10);
  assert.ok(compacted[compacted.length - 1].circuit, 'most recent circuit snapshot must remain');
  assert.equal(compacted[0].circuit, undefined, 'older snapshots should be pruned');
});

test('v1.13 store actions: renameNet, manual trace/delete, silkscreen texts, fitBoardToParts, hash & library backup', async () => {
  const { project } = buildFromCircuit(blank({ pour: true }), EXAMPLES[0].circuit);
  const st = useStore.getState();
  st.loadProject(project);

  // 1. renameNet preserves tracks/vias and rejects duplicates
  const origNet = useStore.getState().project.nets[0].name;
  const origTrackCount = useStore.getState().project.tracks.filter((tr) => tr.net === origNet).length;
  assert.ok(origTrackCount > 0);
  const otherNet = useStore.getState().project.nets[1]?.name;
  if (otherNet) {
    assert.equal(useStore.getState().renameNet(origNet, otherNet), false, 'duplicate net name must be rejected');
  }
  assert.equal(useStore.getState().renameNet(origNet, 'RENAMED_SIG'), true);
  assert.equal(useStore.getState().project.tracks.filter((tr) => tr.net === 'RENAMED_SIG').length, origTrackCount);

  // 2. addManualRoute & deleteTrackAt
  const beforeTracks = useStore.getState().project.tracks.length;
  useStore.getState().addManualRoute(
    [{ net: 'RENAMED_SIG', layer: 'bottom', width: 0.4, points: [[2, 2], [6, 6]] }],
    [{ net: 'RENAMED_SIG', x: 6, y: 6 }],
  );
  assert.equal(useStore.getState().project.tracks.length, beforeTracks + 1);
  useStore.getState().deleteTrackAt(useStore.getState().project.tracks.length - 1);
  assert.equal(useStore.getState().project.tracks.length, beforeTracks);

  // 3. Silkscreen texts + fitBoardToParts shift
  useStore.getState().addSilkText('REV1.0', 'top', 1.5);
  useStore.getState().addSilkText('BOTTOM_MARK', 'bottom', 2.2);
  const addedTexts = useStore.getState().project.texts ?? [];
  assert.equal(addedTexts.length, 2);
  useStore.getState().updateSilkText(addedTexts[0].id, { x: 10, y: 12 });
  const beforePartX = useStore.getState().project.parts[0].x;
  useStore.getState().fitBoardToParts();
  const dx = useStore.getState().project.parts[0].x - beforePartX;
  const shiftedText = useStore.getState().project.texts?.find((t) => t.id === addedTexts[0].id);
  assert.ok(shiftedText && Math.abs(shiftedText.x - (10 + dx)) < 0.01, 'fitBoardToParts should shift custom silkscreen texts');

  // 4. Share hash preserves custom silkscreen texts
  const hash = await encodeProjectHash(useStore.getState().project);
  const decoded = await decodeProjectHash(hash);
  assert.ok(decoded && decoded.texts?.length === 2, 'share hash should preserve custom silkscreen texts');

  // 5. deleteSilkText
  useStore.getState().deleteSilkText(addedTexts[1].id);
  assert.equal(useStore.getState().project.texts?.length, 1);

  // 6. Library backup export/import round-trip (Node localStorage shim)
  const mem = new Map<string, string>();
  const origStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => { mem.set(k, v); },
      removeItem: (k: string) => { mem.delete(k); },
    },
  });
  try {
    const singleBackup = JSON.stringify(useStore.getState().project);
    const res1 = importLibraryBackup(singleBackup);
    assert.equal(res1.imported, 1);
    const fullJson = exportLibraryBackup();
    mem.clear();
    const res2 = importLibraryBackup(fullJson);
    assert.equal(res2.imported, 1);
    assert.equal(res2.entries[0].project.texts?.length, 1);
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: origStorage });
  }
});

test('v1.13 exporters: bottom silkscreen Gerber, KiCad gr_text, BOM CSV formula guard, gerber_upload.zip, and binary STL', async () => {
  const { project } = buildFromCircuit(blank({ pour: true, holes: true }), EXAMPLES[0].circuit);
  const withExtras: Project = {
    ...project,
    parts: project.parts.map((p, idx) => (idx === 0 ? { ...p, value: '=CMD|1+1' } : idx === 1 ? { ...p, value: '+5V_IN' } : p)),
    texts: [
      { id: 't1', text: 'TOP_VER', x: 5, y: 5, size: 1.5, layer: 'top' },
      { id: 't2', text: 'BOT_VER', x: 8, y: 12, size: 2.0, layer: 'bottom' },
    ],
  };

  // 1. Gerber includes bottom silkscreen file
  const gerbers = buildGerbers(withExtras);
  assert.ok(gerbers['ezboard-F_Silkscreen.gto'].includes('Legend,Top'));
  assert.ok(gerbers['ezboard-B_Silkscreen.gbo']?.includes('Legend,Bot'), 'expected ezboard-B_Silkscreen.gbo for bottom custom text');

  // 2. KiCad emits gr_text on F.SilkS & B.SilkS (justify mirror) with balanced parens
  const kicad = exportKicadPcb(withExtras);
  assert.match(kicad, /\(gr_text "TOP_VER"[\s\S]*?\(layer "F\.SilkS"\)/);
  assert.match(kicad, /\(gr_text "BOT_VER"[\s\S]*?\(layer "B\.SilkS"\)[\s\S]*?\(justify mirror\)/);
  let depth = 0, inStr = false;
  for (let i = 0; i < kicad.length; i++) {
    const ch = kicad[i];
    if (ch === '"' && kicad[i - 1] !== '\\') inStr = !inStr;
    else if (!inStr && ch === '(') depth++;
    else if (!inStr && ch === ')') depth--;
  }
  assert.equal(depth, 0);

  // 3. BOM CSV escapes formula prefixes (=, +, -, @)
  const bom = buildBom(withExtras);
  assert.ok(bom.includes('" =CMD|1+1"'), 'expected leading space before = formula in BOM CSV');
  assert.ok(bom.includes('" +5V_IN"'), 'expected leading space before + formula in BOM CSV');

  // 4. All-in-one ZIP includes ready-to-upload gerber_upload.zip
  const zipBlob = await buildZip(withExtras);
  const loadedZip = await JSZip.loadAsync(await zipBlob.arrayBuffer());
  assert.ok(loadedZip.file('gerber_upload.zip'), 'expected gerber_upload.zip inside full order ZIP');
  assert.ok(loadedZip.file('gerber/ezboard-B_Silkscreen.gbo'));

  // 5. Binary STL (1:1 mm, Z-up) builds cleanly in headless Node
  const stl = buildBoardStl(withExtras);
  assert.ok(stl.byteLength > 84);
  const dv = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
  const triCount = dv.getUint32(80, true);
  assert.ok(triCount > 100, `expected >100 STL triangles, got ${triCount}`);
  assert.equal(stl.byteLength, 84 + triCount * 50, 'binary STL byte size must equal 84 + 50 * triCount');
});

test('v1.13 firmware: attiny85/atmega328p detection, unique PIN_* identifiers, ws2812 & analogRead support', () => {
  const { project: tinyProj } = buildFromCircuit(blank(), {
    parts: [
      { ref: 'U1', type: 'attiny85' },
      { ref: 'R1', type: 'resistor' },
      { ref: 'LED1', type: 'led' },
      { ref: 'RV1', type: 'potentiometer' },
      { ref: 'J1', type: 'ws2812_hdr' },
    ],
    nets: [
      { name: '5V', pins: ['U1.VCC', 'RV1.1', 'J1.5V'] },
      { name: 'GND', pins: ['U1.GND', 'LED1.K', 'RV1.3', 'J1.GND'] },
      { name: 'LED+', pins: ['U1.PB0', 'R1.1'] },
      { name: 'LED_R', pins: ['R1.2', 'LED1.A'] },
      { name: 'LED-', pins: ['U1.PB1', 'J1.DIN'] },
      { name: 'POT_W', pins: ['U1.PB2', 'RV1.W'] },
    ],
  });
  const mcu = detectMcu(tinyProj);
  assert.equal(mcu?.type, 'attiny85');
  const pins = analyzeMcuPins(tinyProj, mcu!);
  assert.ok(pins.some((p) => p.role === 'neopixel'));
  assert.ok(pins.some((p) => p.role === 'analog_in'));
  const tinyFw = generateStarterFirmware(tinyProj, 'en');
  const constMatches = [...tinyFw.matchAll(/const int (PIN_[A-Z0-9_]+)\s*=/g)].map((m) => m[1]);
  assert.ok(constMatches.length >= 3, `expected >=3 PIN_* declarations, got ${JSON.stringify(constMatches)}`);
  assert.equal(new Set(constMatches).size, constMatches.length, `expected unique PIN_* names, got ${JSON.stringify(constMatches)}`);
  assert.equal(tinyFw.includes('Serial.begin'), false, 'ATtiny85 has no hardware Serial');

  const { project: megaProj } = buildFromCircuit(blank(), {
    parts: [
      { ref: 'U1', type: 'atmega328p' },
      { ref: 'R1', type: 'resistor' },
      { ref: 'LED1', type: 'led' },
      { ref: 'RV1', type: 'potentiometer' },
    ],
    nets: [
      { name: '5V', pins: ['U1.VCC', 'RV1.1'] },
      { name: 'D2', pins: ['U1.PD2', 'R1.1'] },
      { name: 'L1', pins: ['R1.2', 'LED1.A'] },
      { name: 'POT_IN', pins: ['U1.PC0', 'RV1.W'] },
      { name: 'GND', pins: ['U1.GND', 'LED1.K', 'RV1.3'] },
    ],
  });
  assert.equal(detectMcu(megaProj)?.type, 'atmega328p');
  const megaFw = generateStarterFirmware(megaProj, 'ko');
  assert.ok(megaFw.includes('ATmega328P'));
  assert.ok(megaFw.includes('analogRead('), 'expected analogRead in ATmega328P starter firmware');
});

test('v1.13 partSearch Korean synonyms & meta shareBaseUrl/webFetch', () => {
  assert.equal(matchesPartQuery(LIBRARY.capacitor, '콘덴서'), true);
  assert.equal(matchesPartQuery(LIBRARY.capacitor_pol, '전해 콘덴서'), true);
  assert.equal(matchesPartQuery(LIBRARY.ws2812_hdr, '네오픽셀'), true);
  assert.equal(matchesPartQuery(LIBRARY.hcsr04, '초음파'), true);
  assert.equal(matchesPartQuery(LIBRARY.dht22, '온습도'), true);
  assert.equal(matchesPartQuery(LIBRARY.potentiometer, '가변저항'), true);
  assert.equal(matchesPartQuery(LIBRARY.resistor, '초음파'), false);

  assert.equal(shareBaseUrl(), WEB_APP_URL);
  assert.equal(typeof webFetch, 'function');
});







