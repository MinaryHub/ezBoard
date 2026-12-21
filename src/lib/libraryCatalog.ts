// 확장 부품 카탈로그 (116종: 기본 부품 74종 + 확장 116종 = 총 190종)
import {
  dip, header2x, inline, jstXh, line, module2, namedHeader, radial, rect,
  screwTerminal, tactile, to220, to220_5, to92, twoPinAxial,
  type Pad, type PartDef, type SilkShape,
} from './footprints';

export const EXTRA_PARTS: PartDef[] = [
  // ── 기본 부품 (+12) ──
  {
    type: 'resistor_power', name: '시멘트 전력 저항 (5W)', category: '기본 부품', prefix: 'R', defaultValue: '5W 10Ω',
    desc: '큰 전류가 흐르는 전원·스피커·부하 회로에 쓰는 5W 대용량 세라믹 저항입니다. 방향이 없습니다.',
    pinHelp: '1, 2 (방향 없음)',
    footprint: { ...twoPinAxial('1', '2', 20.32, 16.0, 6.4), name: 'R_Power_5W_P20.32' },
  },
  {
    type: 'capacitor_film', name: '필름 커패시터', category: '기본 부품', prefix: 'C', defaultValue: '100nF 250V',
    desc: '오디오 신호 커플링·필터·고전압 회로에 쓰는 무극성 필름(MKP/MKT) 커패시터입니다.',
    pinHelp: '1, 2 (방향 없음)',
    footprint: { ...twoPinAxial('1', '2', 10.16, 11.4, 5.2), name: 'C_Film_P10.16', w: 13.0, h: 6.2 },
  },
  {
    type: 'supercap', name: '슈퍼 커패시터', category: '기본 부품', prefix: 'C', defaultValue: '1F 5.5V',
    desc: '배터리처럼 큰 용량을 저장해 RTC 백업이나 순간 정전 보호에 쓰는 초고용량 커패시터입니다. 극성(+/-)을 확인하세요.',
    pinHelp: '+ (양극), - (음극)',
    footprint: { ...radial('+', '-', 5.08, 6.2, true), name: 'C_Supercap_D12' },
  },
  {
    type: 'trimmer_pot', name: '반고정 가변저항 (트리머)', category: '기본 부품', prefix: 'RV', defaultValue: '10kΩ 3296W',
    desc: '드라이버로 정밀하게 저항값을 한 번 맞춰 고정하는 다회전 트리머(3296W)입니다.',
    pinHelp: '1, 3 (양끝), W (가운데 와이퍼 출력)',
    footprint: {
      name: 'Potentiometer_Trimmer_3296W',
      pads: inline(['1', 'W', '3'], 2.54, 1.7, 0.9),
      silk: [...rect(0, 0, 9.5, 4.8), { kind: 'circle', x: -3.2, y: -1.1, r: 0.9 }],
      w: 10.6, h: 5.8, pinLabels: true,
    },
  },
  {
    type: 'thermistor', name: '서미스터 (NTC 온도 센서)', category: '기본 부품', prefix: 'TH', defaultValue: 'NTC 10kΩ',
    desc: '온도가 올라가면 저항값이 줄어드는 NTC 온도 감지 소자입니다. 10kΩ 저항과 분압해 ADC로 읽어요.',
    pinHelp: '1, 2 (방향 없음)',
    footprint: { ...twoPinAxial('1', '2', 5.08, 4.4, 3.0), name: 'Thermistor_NTC_P5.08' },
  },
  {
    type: 'varistor', name: '바리스터 (MOV 서지 보호)', category: '기본 부품', prefix: 'RV', defaultValue: '14D471K',
    desc: 'AC 전원 입력에 낙뢰나 순간 과전압(서지)이 들어오면 흡수해 회로를 보호합니다. 퓨즈 뒤에 병렬로 연결하세요.',
    pinHelp: '1, 2 (방향 없음)',
    footprint: { ...twoPinAxial('1', '2', 7.62, 7.0, 4.4), name: 'Varistor_MOV_P7.62', w: 10.6, h: 5.4 },
  },
  {
    type: 'ferrite_bead', name: '페라이트 비드 (EMI 필터)', category: '기본 부품', prefix: 'FB', defaultValue: '600Ω@100MHz',
    desc: '전원선이나 아날로그/디지털 경계의 고주파 노이즈(EMI)를 막아 주는 축형 페라이트 비드입니다.',
    pinHelp: '1, 2 (방향 없음)',
    footprint: { ...twoPinAxial('1', '2', 7.62, 5.2, 2.8), name: 'FerriteBead_P7.62' },
  },
  {
    type: 'tvs_diode', name: 'TVS 다이오드 (과전압 보호)', category: '기본 부품', prefix: 'D', defaultValue: 'P6KE6.8A',
    desc: '정전기(ESD)나 순간 스파이크 전압을 빠르게 차단해 민감한 MCU·통신 포트를 보호합니다.',
    pinHelp: 'A = 애노드(GND 쪽), K = 캐소드(띠 표시, + 전원 쪽)',
    footprint: { ...twoPinAxial('K', 'A', 12.7, 7.2, 3.4, true), name: 'D_TVS_DO15' },
  },
  {
    type: 'ir_led', name: '적외선 LED (IR 940nm)', category: '기본 부품', prefix: 'LED', defaultValue: 'IR 940nm',
    desc: 'TV 리모컨·적외선 통신·근접 감지에 쓰는 5mm 적외선 발광 다이오드입니다. 반드시 직렬 저항과 함께 쓰세요.',
    pinHelp: 'A = 애노드(+, 긴 다리), K = 캐소드(-, 짧은 다리)',
    footprint: {
      name: 'LED_IR_5mm',
      pads: inline(['K', 'A'], 2.54),
      silk: [{ kind: 'circle', x: 0, y: 0, r: 2.8 }, line(-2.3, -1.5, -2.3, 1.5), line(3.1, -2.2, 3.9, -2.2), line(3.5, -2.6, 3.5, -1.8)],
      w: 8.6, h: 6.6,
    },
  },
  {
    type: 'photodiode', name: '포토다이오드 (광검출기)', category: '기본 부품', prefix: 'D', defaultValue: '5mm IR/광',
    desc: '빛(가시광/적외선)의 세기에 비례해 미세 전류를 흘리는 광센서입니다. 보통 역바이어스나 Op-Amp와 함께 씁니다.',
    pinHelp: 'A = 애노드, K = 캐소드(평평한 면)',
    footprint: {
      name: 'Photodiode_5mm',
      pads: inline(['K', 'A'], 2.54),
      silk: [{ kind: 'circle', x: 0, y: 0, r: 2.8 }, line(-2.3, -1.5, -2.3, 1.5)],
      w: 7.4, h: 6.6,
    },
  },
  {
    type: 'led_bicolor', name: '2색 LED (적/녹 3핀)', category: '기본 부품', prefix: 'LED', defaultValue: 'Red/Green CC',
    desc: '한 개 패키지에 빨강·초록 LED가 함께 들어 있는 3핀 공통 캐소드 LED입니다. 각 색에 저항을 달아 주세요.',
    pinHelp: 'R(빨강 +), K(가운데 공통 -), G(초록 +)',
    footprint: {
      name: 'LED_BiColor_5mm',
      pads: inline(['R', 'K', 'G'], 2.54, 1.6, 0.8),
      silk: [{ kind: 'circle', x: 0, y: 0, r: 2.9 }],
      w: 8.4, h: 6.8, pinLabels: true,
    },
  },
  {
    type: 'crystal_32k', name: 'RTC 크리스털 (32.768kHz)', category: '기본 부품', prefix: 'Y', defaultValue: '32.768kHz',
    desc: 'DS1307 같은 실시간 시계(RTC) IC나 저전력 타이머에 정확한 1초 클럭을 만들어 주는 원통형 수정 진동자입니다.',
    pinHelp: '1, 2 (방향 없음)',
    footprint: { ...radial('1', '2', 2.54, 1.8), name: 'Crystal_Cylinder_32k', w: 5.4, h: 4.8 },
  },

  // ── 반도체 (+11) ──
  {
    type: 'pmos', name: 'P-MOSFET (소형)', category: '반도체', prefix: 'Q', defaultValue: 'BS250',
    desc: '소전류 하이사이드(+) 스위칭이나 로드 스위치에 쓰는 소형 TO-92 P채널 MOSFET입니다.',
    pinHelp: 'D = 드레인, G = 게이트, S = 소스(+ 전원)',
    footprint: to92(['D', 'G', 'S']),
  },
  {
    type: 'jfet', name: 'N-JFET 트랜지스터', category: '반도체', prefix: 'Q', defaultValue: '2N5457',
    desc: '기타 이펙터·오디오 프리앰프·고임피던스 버퍼에 널리 쓰이는 N채널 JFET(2N5457/J201)입니다.',
    pinHelp: 'D = 드레인, S = 소스, G = 게이트',
    footprint: to92(['D', 'S', 'G']),
  },
  {
    type: 'darlington_npn', name: '전력 달링턴 TR (TIP120)', category: '반도체', prefix: 'Q', defaultValue: 'TIP120',
    desc: '전류 증폭률이 매우 높아(1000배) 아두이노 핀으로 모터·솔레노이드·고전류 램프를 쉽게 제어하는 TO-220 달링턴 TR입니다.',
    pinHelp: 'B = 베이스(1kΩ 저항 경유), C = 컬렉터(부하), E = 이미터(GND)',
    footprint: to220(['B', 'C', 'E']),
  },
  {
    type: 'triac', name: '트라이악 (AC 제어)', category: '반도체', prefix: 'Q', defaultValue: 'BT136',
    desc: '교류(AC) 전등 조광기(디머)·히터·AC 모터 전원을 양방향으로 켜고 끄는 전력 반도체입니다.',
    pinHelp: 'MT1 = 주단자1, MT2 = 주단자2, G = 게이트',
    footprint: to220(['MT1', 'MT2', 'G']),
  },
  {
    type: 'scr', name: '사이리스터 / SCR', category: '반도체', prefix: 'Q', defaultValue: 'BT151',
    desc: '게이트에 한 번 트리거 신호를 주면 전류가 끊길 때까지 켜짐 상태를 유지하는 단방향 전력 스위치입니다.',
    pinHelp: 'K = 캐소드, A = 애노드, G = 게이트',
    footprint: to220(['K', 'A', 'G']),
  },
  {
    type: 'opto_triac', name: '포토 트라이악 (AC 절연)', category: '반도체', prefix: 'U', defaultValue: 'MOC3021',
    desc: '저전압 MCU와 고전압 AC 트라이악(BT136) 사이를 광학적으로 절연해 안전하게 구동하는 6핀 옵토트라이악입니다.',
    pinHelp: '1 A(LED+), 2 K(LED-), 3 NC, 4 MT1, 5 NC, 6 MT2',
    footprint: { ...dip(['A', 'K', 'NC1', 'MT1', 'NC2', 'MT2']), name: 'DIP-6_OptoTriac' },
  },
  {
    type: 'tl431', name: '정밀 전압 기준원 (TL431)', category: '반도체', prefix: 'U', defaultValue: 'TL431',
    desc: '저항 2개로 2.5V~36V 사이의 정밀한 기준 전압을 만드는 프로그래머블 션트 레귤레이터입니다.',
    pinHelp: 'REF = 기준 입력(2.5V), A = 애노드(GND), K = 캐소드(출력)',
    footprint: to92(['REF', 'A', 'K']),
  },
  {
    type: 'diode_fast', name: '고속 스위칭 다이오드', category: '기본 부품', prefix: 'D', defaultValue: '1N4148',
    desc: '신호 정류·키보드 매트릭스 고스트 방지·고속 스위칭에 가장 많이 쓰이는 소형 유리 다이오드(1N4148)입니다.',
    pinHelp: 'A = 애노드, K = 캐소드(검은 띠)',
    footprint: { ...twoPinAxial('K', 'A', 7.62, 4.2, 2.0, true), name: 'D_DO35_P7.62' },
  },
  {
    type: 'bjt_power_npn', name: '전력용 NPN TR (TIP31C)', category: '반도체', prefix: 'Q', defaultValue: 'TIP31C',
    desc: '오디오 출력단(푸시풀)이나 중전류 스위칭에 쓰는 전력용 NPN 트랜지스터(TO-220)입니다.',
    pinHelp: 'B = 베이스, C = 컬렉터, E = 이미터',
    footprint: to220(['B', 'C', 'E']),
  },
  {
    type: 'bjt_power_pnp', name: '전력용 PNP TR (TIP32C)', category: '반도체', prefix: 'Q', defaultValue: 'TIP32C',
    desc: 'TIP31C와 쌍을 이뤄 오디오 출력단이나 하이사이드 스위칭에 쓰는 전력용 PNP 트랜지스터(TO-220)입니다.',
    pinHelp: 'B = 베이스, C = 컬렉터, E = 이미터',
    footprint: to220(['B', 'C', 'E']),
  },
  {
    type: 'igbt', name: 'IGBT 전력 스위치', category: '반도체', prefix: 'Q', defaultValue: 'IRG4BC20U',
    desc: 'MOSFET의 쉬운 게이트 구동과 BJT의 고전압·대전류 능력을 결합한 인버터·유도가열용 스위치입니다.',
    pinHelp: 'G = 게이트, C = 컬렉터, E = 이미터',
    footprint: to220(['G', 'C', 'E']),
  },

  // ── 전원 (+10) ──
  {
    type: 'regulator_12v', name: '12V 레귤레이터', category: '전원', prefix: 'U', defaultValue: 'LM7812',
    desc: '15V~24V 입력 전압을 안정적인 12V로 내려 주는 선형 레귤레이터입니다. 입출력 커패시터를 함께 달아 주세요.',
    pinHelp: 'IN = 입력(15~24V), GND = 접지, OUT = 12V 출력',
    footprint: to220(['IN', 'GND', 'OUT']),
  },
  {
    type: 'regulator_neg5v', name: '-5V 음전압 레귤레이터', category: '전원', prefix: 'U', defaultValue: 'LM7905',
    desc: '양전원 오디오/Op-Amp 회로에 필요한 안정적인 -5V를 만듭니다. 핀 순서(GND-IN-OUT)가 7805와 다릅니다!',
    pinHelp: 'GND = 접지(1번), IN = 음전압 입력(2번), OUT = -5V 출력(3번)',
    footprint: to220(['GND', 'IN', 'OUT']),
  },
  {
    type: 'regulator_neg12v', name: '-12V 음전압 레귤레이터', category: '전원', prefix: 'U', defaultValue: 'LM7912',
    desc: '신디사이저·오디오 믹서·Op-Amp 양전원(±12V)용 음전압 레귤레이터입니다. 핀 순서(GND-IN-OUT)에 주의하세요.',
    pinHelp: 'GND = 접지(1번), IN = 음전압 입력(2번), OUT = -12V 출력(3번)',
    footprint: to220(['GND', 'IN', 'OUT']),
  },
  {
    type: 'ams1117_mod', name: '3.3V LDO 모듈 (AMS1117)', category: '전원', prefix: 'U', defaultValue: 'AMS1117-3.3',
    desc: '5V 전원에서 3.3V(최대 800mA)를 깔끔하게 만들어 주는 3핀 브레이크아웃 모듈 소켓입니다.',
    pinHelp: 'VIN(5V 입력), GND, VOUT(3.3V 출력)',
    footprint: namedHeader(['VIN', 'GND', 'VOUT'], 'AMS1117_Mod_1x3'),
  },
  {
    type: 'fuse_5x20', name: '유리관 퓨즈 홀더 (5×20)', category: '전원', prefix: 'F', defaultValue: '2A 250V',
    desc: '표준 5×20mm 유리관 퓨즈를 꽂는 PCB 퓨즈 클립 홀더입니다. 과전류 시 퓨즈만 교체해 보드를 보호합니다.',
    pinHelp: '1, 2 (전원 입력 직렬 연결)',
    footprint: {
      name: 'Fuseholder_5x20mm',
      pads: inline(['1', '2'], 22.0, 2.4, 1.3),
      silk: rect(0, 0, 22.5, 6.8),
      w: 26.0, h: 8.0,
    },
  },
  {
    type: 'battery_aa2', name: 'AA 배터리 홀더 단자 (3V)', category: '전원', prefix: 'BT', defaultValue: '2xAA 3V',
    desc: 'AA 건전지 2구 홀더(3V) 배선을 연결하는 2핀 스루홀 전원 단자입니다.',
    pinHelp: '+ (3V 양극), - (GND 음극)',
    footprint: screwTerminal(['+', '-'], 'Battery_AA_2P'),
  },
  {
    type: 'battery_9v', name: '9V 배터리 스냅 단자', category: '전원', prefix: 'BT', defaultValue: '9V Battery',
    desc: '9V 사각 건전지 스냅 커넥터(빨강/검정 선)를 연결하는 전원 단자입니다.',
    pinHelp: '+ (9V 빨강), - (GND 검정)',
    footprint: screwTerminal(['+', '-'], 'Battery_9V_2P'),
  },
  {
    type: 'battery_18650', name: '18650 배터리 홀더 (3.7V)', category: '전원', prefix: 'BT', defaultValue: '18650 3.7V',
    desc: '18650 리튬이온 충전지를 보드에 직접 장착하는 PCB 스루홀 홀더입니다. TP4056과 함께 쓰기 좋아요.',
    pinHelp: '+ (양극 3.7V), - (음극)',
    footprint: {
      name: 'BatteryHolder_18650',
      pads: [
        { num: 1, pin: '+', x: -36.5, y: 0, w: 3.0, h: 3.0, shape: 'rect', drill: 1.5 },
        { num: 2, pin: '-', x: 36.5, y: 0, w: 3.0, h: 3.0, shape: 'circle', drill: 1.5 },
      ],
      silk: [...rect(0, 0, 76.0, 20.6), line(-32.0, 0, -29.0, 0), line(-30.5, -1.5, -30.5, 1.5)],
      w: 78.0, h: 22.0, pinLabels: true,
    },
  },
  {
    type: 'solar_in', name: '태양광 패널 입력 단자', category: '전원', prefix: 'J', defaultValue: 'Solar 6V',
    desc: '소형 태양광 패널(+/-)을 연결하는 2핀 나사 단자입니다. 역류 방지를 위해 쇼트키 다이오드와 함께 쓰세요.',
    pinHelp: '+ (태양광 +), - (GND)',
    footprint: screwTerminal(['+', '-'], 'Solar_In_2P'),
  },
  {
    type: 'ac_in', name: 'AC 전원 입력 단자 (3핀)', category: '전원', prefix: 'J', defaultValue: 'AC 220V',
    desc: '교류 전원(활선 L, 중성선 N, 접지 PE)을 연결하는 5.08mm 3핀 단자대입니다. 고전압 이격거리에 각별히 주의하세요.',
    pinHelp: 'L(활선), N(중성선), PE(보호 접지)',
    footprint: screwTerminal(['L', 'N', 'PE'], 'AC_In_3P_5.08'),
  },

  // ── IC (+28) ──
  {
    type: 'tl072', name: '저잡음 오디오 Op-Amp (TL072)', category: 'IC', prefix: 'U', defaultValue: 'TL072',
    desc: 'JFET 입력 방식의 저잡음 듀얼 연산 증폭기입니다. 기타 이펙터·신디사이저·오디오 믹서의 표준 칩이에요.',
    pinHelp: '1 OUT1, 2 IN1-, 3 IN1+, 4 V-, 5 IN2+, 6 IN2-, 7 OUT2, 8 V+',
    footprint: dip(['OUT1', 'IN1-', 'IN1+', 'V-', 'IN2+', 'IN2-', 'OUT2', 'V+']),
  },
  {
    type: 'ne5532', name: '하이파이 오디오 Op-Amp (NE5532)', category: 'IC', prefix: 'U', defaultValue: 'NE5532',
    desc: '초저잡음·고출력 구동 능력을 갖춘 하이파이 오디오용 듀얼 Op-Amp입니다. TL072와 핀 배열이 호환됩니다.',
    pinHelp: '1 OUT1, 2 IN1-, 3 IN1+, 4 V-, 5 IN2+, 6 IN2-, 7 OUT2, 8 V+',
    footprint: dip(['OUT1', 'IN1-', 'IN1+', 'V-', 'IN2+', 'IN2-', 'OUT2', 'V+']),
  },
  {
    type: 'lm324', name: '쿼드 연산 증폭기 (LM324)', category: 'IC', prefix: 'U', defaultValue: 'LM324',
    desc: '단일 전원(5V 등)에서 동작하는 4채널 범용 Op-Amp(DIP-14)입니다. 센서 신호 증폭·다중 필터에 편리해요.',
    pinHelp: 'OUT1~4, IN1±~IN4±, 4 VCC, 11 GND',
    footprint: dip(['OUT1', 'IN1-', 'IN1+', 'VCC', 'IN2+', 'IN2-', 'OUT2', 'OUT3', 'IN3-', 'IN3+', 'GND', 'IN4+', 'IN4-', 'OUT4']),
  },
  {
    type: 'lm393', name: '듀얼 전압 비교기 (LM393)', category: 'IC', prefix: 'U', defaultValue: 'LM393',
    desc: '두 전압의 크기를 비교해 HIGH/LOW로 출력하는 2채널 비교기입니다. 오픈 컬렉터이므로 출력에 풀업 저항이 필요해요.',
    pinHelp: '1 OUT1, 2 IN1-, 3 IN1+, 4 GND, 5 IN2+, 6 IN2-, 7 OUT2, 8 VCC',
    footprint: dip(['OUT1', 'IN1-', 'IN1+', 'GND', 'IN2+', 'IN2-', 'OUT2', 'VCC']),
  },
  {
    type: 'hc00', name: '74HC00 쿼드 NAND 게이트', category: 'IC', prefix: 'U', defaultValue: '74HC00',
    desc: '2입력 NAND 논리 게이트 4개가 들어 있는 대표 디지털 로직 IC(DIP-14)입니다.',
    pinHelp: '1A/1B→1Y, 2A/2B→2Y, 3A/3B→3Y, 4A/4B→4Y, 7 GND, 14 VCC',
    footprint: dip(['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND', '3Y', '3A', '3B', '4Y', '4A', '4B', 'VCC']),
  },
  {
    type: 'hc04', name: '74HC04 헥스 인버터 (NOT)', category: 'IC', prefix: 'U', defaultValue: '74HC04',
    desc: '신호를 반전(HIGH↔LOW)시키는 NOT 게이트 6개가 들어 있는 디지털 로직 IC입니다.',
    pinHelp: '1A→1Y ~ 6A→6Y, 7 GND, 14 VCC',
    footprint: dip(['1A', '1Y', '2A', '2Y', '3A', '3Y', 'GND', '4Y', '4A', '5Y', '5A', '6Y', '6A', 'VCC']),
  },
  {
    type: 'hc08', name: '74HC08 쿼드 AND 게이트', category: 'IC', prefix: 'U', defaultValue: '74HC08',
    desc: '두 입력이 모두 HIGH일 때만 HIGH를 출력하는 AND 게이트 4개 패키지입니다.',
    pinHelp: '1A/1B→1Y ~ 4A/4B→4Y, 7 GND, 14 VCC',
    footprint: dip(['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND', '3Y', '3A', '3B', '4Y', '4A', '4B', 'VCC']),
  },
  {
    type: 'hc14', name: '74HC14 슈미트 인버터', category: 'IC', prefix: 'U', defaultValue: '74HC14',
    desc: '히스테리시스가 있는 6채널 슈미트 트리거 인버터입니다. 버튼 채터링(디바운싱) 제거와 RC 발진기에 최고예요.',
    pinHelp: '1A→1Y ~ 6A→6Y, 7 GND, 14 VCC',
    footprint: dip(['1A', '1Y', '2A', '2Y', '3A', '3Y', 'GND', '4Y', '4A', '5Y', '5A', '6Y', '6A', 'VCC']),
  },
  {
    type: 'hc32', name: '74HC32 쿼드 OR 게이트', category: 'IC', prefix: 'U', defaultValue: '74HC32',
    desc: '두 입력 중 하나라도 HIGH이면 HIGH를 출력하는 OR 게이트 4개 패키지입니다.',
    pinHelp: '1A/1B→1Y ~ 4A/4B→4Y, 7 GND, 14 VCC',
    footprint: dip(['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND', '3Y', '3A', '3B', '4Y', '4A', '4B', 'VCC']),
  },
  {
    type: 'hc86', name: '74HC86 쿼드 XOR 게이트', category: 'IC', prefix: 'U', defaultValue: '74HC86',
    desc: '두 입력이 서로 다를 때 HIGH를 출력하는 XOR 게이트 4개 패키지입니다. 비교기·패리티·가산기에 씁니다.',
    pinHelp: '1A/1B→1Y ~ 4A/4B→4Y, 7 GND, 14 VCC',
    footprint: dip(['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND', '3Y', '3A', '3B', '4Y', '4A', '4B', 'VCC']),
  },
  {
    type: 'hc74', name: '74HC74 듀얼 D 플립플롭', category: 'IC', prefix: 'U', defaultValue: '74HC74',
    desc: '클럭 상승 엣지에 1비트 상태를 저장하거나 주파수를 절반으로 나누는 2채널 D 플립플롭입니다.',
    pinHelp: '1CLR, 1D, 1CLK, 1PRE, 1Q, 1Q#, 2CLR, 2D, 2CLK, 2PRE, 2Q, 2Q#, GND, VCC',
    footprint: dip(['1CLR', '1D', '1CLK', '1PRE', '1Q', '1Q#', 'GND', '2Q#', '2Q', '2PRE', '2CLK', '2D', '2CLR', 'VCC']),
  },
  {
    type: 'hc138', name: '74HC138 3-to-8 디코더', category: 'IC', prefix: 'U', defaultValue: '74HC138',
    desc: '3비트 입력(A/B/C)으로 8개 출력(Y0~Y7) 중 하나를 선택하는 주소 디코더·멀티플렉싱 IC입니다.',
    pinHelp: 'A, B, C(선택), G1/G2A/G2B(활성), Y0~Y7(출력), 8 GND, 16 VCC',
    footprint: dip(['A', 'B', 'C', 'G2A', 'G2B', 'G1', 'Y7', 'GND', 'Y6', 'Y5', 'Y4', 'Y3', 'Y2', 'Y1', 'Y0', 'VCC']),
  },
  {
    type: 'hc165', name: '74HC165 입력 시프트 레지스터', category: 'IC', prefix: 'U', defaultValue: '74HC165',
    desc: 'MCU 핀 3개만으로 버튼·스위치 8개(D0~D7) 상태를 읽어 들이는 병렬→직렬 입력 확장 칩입니다.',
    pinHelp: 'SH/LD, CLK, CLK_INH, QH, QH#, SER, D0~D7, 8 GND, 16 VCC',
    footprint: dip(['SH_LD', 'CLK', 'D4', 'D5', 'D6', 'D7', 'QH#', 'GND', 'QH', 'SER', 'D0', 'D1', 'D2', 'D3', 'CLK_INH', 'VCC']),
  },
  {
    type: 'cd4017', name: 'CD4017 10진 카운터 IC', category: 'IC', prefix: 'U', defaultValue: 'CD4017',
    desc: '클럭이 들어올 때마다 Q0~Q9 출력이 순서대로 켜지는 CMOS 카운터입니다. 555 타이머와 LED 체이서를 만들기 좋아요.',
    pinHelp: 'Q0~Q9(10개 순차 출력), CLK, EN, RST, CO(캐리), 8 GND, 16 VCC',
    footprint: dip(['Q5', 'Q1', 'Q0', 'Q2', 'Q6', 'Q7', 'Q3', 'GND', 'Q8', 'Q4', 'Q9', 'CO', 'EN', 'CLK', 'RST', 'VCC']),
  },
  {
    type: 'cd4051', name: 'CD4051 8채널 아날로그 먹스', category: 'IC', prefix: 'U', defaultValue: 'CD4051',
    desc: '선택 핀 3개(A/B/C)로 8개의 아날로그 센서·신호(CH0~CH7) 중 하나를 COM 핀으로 연결하는 양방향 스위치입니다.',
    pinHelp: 'CH0~CH7, COM(공통), A/B/C(선택), INH(활성), VEE, GND, VCC',
    footprint: dip(['CH4', 'CH6', 'COM', 'CH7', 'CH5', 'INH', 'VEE', 'GND', 'C', 'B', 'A', 'CH3', 'CH0', 'CH1', 'CH2', 'VCC']),
  },
  {
    type: 'mcp3008', name: 'MCP3008 8채널 SPI ADC', category: 'IC', prefix: 'U', defaultValue: 'MCP3008',
    desc: '라즈베리 파이·MCU에 10비트 아날로그 입력 8채널(CH0~CH7)을 추가해 주는 SPI ADC 칩입니다.',
    pinHelp: 'CH0~CH7(입력), CLK/DOUT/DIN/CS(SPI), VDD/VREF/AGND/DGND',
    footprint: dip(['CH0', 'CH1', 'CH2', 'CH3', 'CH4', 'CH5', 'CH6', 'CH7', 'DGND', 'CS', 'DIN', 'DOUT', 'CLK', 'AGND', 'VREF', 'VDD']),
  },
  {
    type: 'mcp4921', name: 'MCP4921 12비트 SPI DAC', category: 'IC', prefix: 'U', defaultValue: 'MCP4921',
    desc: '디지털 SPI 신호를 정밀한 12비트 아날로그 전압(VOUT)으로 변환하는 신디사이저·파형 생성용 DAC 칩입니다.',
    pinHelp: '1 VDD, 2 CS, 3 SCK, 4 SDI, 5 LDAC, 6 VREF, 7 VSS(GND), 8 VOUT',
    footprint: dip(['VDD', 'CS', 'SCK', 'SDI', 'LDAC', 'VREF', 'GND', 'VOUT']),
  },
  {
    type: 'mcp23017', name: 'MCP23017 16비트 I2C 확장기', category: 'IC', prefix: 'U', defaultValue: 'MCP23017',
    desc: 'I2C 두 선으로 입출력 핀 16개(GPA0~7, GPB0~7)를 늘려 주는 고성능 GPIO 확장 IC(DIP-28)입니다.',
    pinHelp: 'GPA0~7, GPB0~7, SDA, SCL, A0~A2, RST, INTA/INTB, VDD, GND',
    footprint: dip([
      'GPB0', 'GPB1', 'GPB2', 'GPB3', 'GPB4', 'GPB5', 'GPB6', 'GPB7', 'VDD', 'GND', 'NC1', 'SCL', 'SDA', 'NC2',
      'A0', 'A1', 'A2', 'RST', 'INTB', 'INTA', 'GPA0', 'GPA1', 'GPA2', 'GPA3', 'GPA4', 'GPA5', 'GPA6', 'GPA7',
    ]),
  },
  {
    type: 'ds1307', name: 'DS1307 실시간 시계 (RTC)', category: 'IC', prefix: 'U', defaultValue: 'DS1307',
    desc: '32.768kHz 크리스털과 CR2032 배터리를 연결해 전원이 꺼져도 년/월/일/시/분/초를 유지하는 I2C 시계 칩입니다.',
    pinHelp: '1 X1, 2 X2(크리스털), 3 VBAT(3V), 4 GND, 5 SDA, 6 SCL, 7 SQW, 8 VCC',
    footprint: dip(['X1', 'X2', 'VBAT', 'GND', 'SDA', 'SCL', 'SQW', 'VCC']),
  },
  {
    type: 'eeprom_24c', name: '24LC256 I2C EEPROM 메모리', category: 'IC', prefix: 'U', defaultValue: '24LC256',
    desc: '전원이 꺼져도 설정값·로그 데이터를 보관하는 32KB(256Kbit) 비휘발성 I2C 메모리 IC입니다.',
    pinHelp: '1~3 A0~A2(주소), 4 GND, 5 SDA, 6 SCL, 7 WP(쓰기보호), 8 VCC',
    footprint: dip(['A0', 'A1', 'A2', 'GND', 'SDA', 'SCL', 'WP', 'VCC']),
  },
  {
    type: 'max232', name: 'MAX232 RS-232 레벨 변환기', category: 'IC', prefix: 'U', defaultValue: 'MAX232',
    desc: 'MCU의 5V UART(TTL) 신호를 PC/장비용 RS-232(±12V) 시리얼 신호로 변환해 주는 통신 IC입니다.',
    pinHelp: 'T1IN/T1OUT, R1IN/R1OUT, T2IN/T2OUT, R2IN/R2OUT, C1±/C2±/V+/V-, GND, VCC',
    footprint: dip(['C1+', 'V+', 'C1-', 'C2+', 'C2-', 'V-', 'T2OUT', 'R2IN', 'R2OUT', 'T2IN', 'T1IN', 'R1OUT', 'R1IN', 'T1OUT', 'GND', 'VCC']),
  },
  {
    type: 'max485', name: 'MAX485 RS-485 통신 IC', category: 'IC', prefix: 'U', defaultValue: 'MAX485',
    desc: '산업용 Modbus·DMX512 조명·장거리(최대 1.2km) 노이즈 강한 차동 시리얼 통신용 RS-485 트랜시버입니다.',
    pinHelp: '1 RO(RX), 2 RE, 3 DE, 4 DI(TX), 5 GND, 6 A(+), 7 B(-), 8 VCC',
    footprint: dip(['RO', 'RE', 'DE', 'DI', 'GND', 'A', 'B', 'VCC']),
  },
  {
    type: 'mcp2515', name: 'MCP2515 CAN 버스 컨트롤러', category: 'IC', prefix: 'U', defaultValue: 'MCP2515',
    desc: '자동차·로봇·산업용 CAN 통신을 SPI로 구현하는 대표 컨트롤러(DIP-18)입니다. CAN 트랜시버와 함께 씁니다.',
    pinHelp: 'TXCAN/RXCAN, SI/SO/SCK/CS(SPI), OSC1/OSC2, INT, RST, TX0~2RTS, RX0~1BF, GND, VDD',
    footprint: dip(['TXCAN', 'RXCAN', 'CLKOUT', 'TX0RTS', 'TX1RTS', 'TX2RTS', 'OSC2', 'OSC1', 'GND', 'RX1BF', 'RX0BF', 'INT', 'SCK', 'SI', 'SO', 'CS', 'RST', 'VDD']),
  },
  {
    type: 'max7219', name: 'MAX7219 LED 매트릭스 드라이버', category: 'IC', prefix: 'U', defaultValue: 'MAX7219',
    desc: 'SPI 3선만으로 8×8 LED 도트 매트릭스나 8자리 7세그먼트 디스플레이를 밝기 조절까지 구동하는 24핀 IC입니다.',
    pinHelp: 'DIN/CLK/LOAD(SPI), DIG0~7, SEGA~G/DP, ISET(전류 저항), DOUT, VCC, GND',
    footprint: dip([
      'DIN', 'DIG0', 'DIG4', 'GND', 'DIG6', 'DIG2', 'DIG3', 'DIG7', 'GND', 'DIG5', 'DIG1', 'LOAD',
      'CLK', 'SEGA', 'SEGF', 'SEGB', 'SEGG', 'ISET', 'VCC', 'SEGC', 'SEGE', 'SEGDP', 'SEGD', 'DOUT',
    ]),
  },
  {
    type: 'uln2803', name: 'ULN2803A 8채널 달링턴', category: 'IC', prefix: 'U', defaultValue: 'ULN2803A',
    desc: 'ULN2003의 8채널 확장판(DIP-18)입니다. 릴레이·솔레노이드·스테퍼·LED 8개를 내장 보호 다이오드와 함께 구동해요.',
    pinHelp: '1~8 IN1~8, 9 GND, 10 COM(+전원 보호), 11~18 OUT8~1',
    footprint: dip(['IN1', 'IN2', 'IN3', 'IN4', 'IN5', 'IN6', 'IN7', 'IN8', 'GND', 'COM', 'OUT8', 'OUT7', 'OUT6', 'OUT5', 'OUT4', 'OUT3', 'OUT2', 'OUT1']),
  },
  {
    type: 'tda2030', name: 'TDA2030 14W 오디오 앰프', category: 'IC', prefix: 'U', defaultValue: 'TDA2030A',
    desc: '스피커를 힘있게 울리는 14W급 하이파이 모노 파워 오디오 앰프 IC(TO-220-5)입니다. 방열판을 함께 달아 주세요.',
    pinHelp: '1 IN+(비반전), 2 IN-(반전), 3 VS-(음전원/GND), 4 OUT(스피커), 5 VS+(양전원)',
    footprint: to220_5(['IN+', 'IN-', 'VS-', 'OUT', 'VS+']),
  },
  {
    type: 'pt2399', name: 'PT2399 에코·딜레이 오디오 IC', category: 'IC', prefix: 'U', defaultValue: 'PT2399',
    desc: '기타 딜레이 이펙터·노래방 에코·신디사이저에 널리 쓰이는 5V 디지털 에코 오디오 프로세서(DIP-16)입니다.',
    pinHelp: '1 VCC(5V), 2 REF, 3 AGND, 4 DGND, 6 DELAY(저항), 12~16 LPF/IN/OUT',
    footprint: dip(['VCC', 'REF', 'AGND', 'DGND', 'CLK_O', 'DELAY', 'CC1', 'CC0', 'OP1O', 'OP1I', 'OP2O', 'OP2I', 'LPF2O', 'LPF2I', 'LPF1O', 'LPF1I']),
  },
  {
    type: 'ic_dip6', name: '범용 IC (DIP-6)', category: 'IC', prefix: 'U', defaultValue: 'IC',
    desc: '6핀 DIP 패키지 범용 IC(옵토커플러·트라이악 드라이버 등)입니다. 핀 번호(1~6)로 연결하세요.',
    pinHelp: '1 ~ 6',
    footprint: dip(['1', '2', '3', '4', '5', '6']),
  },

  // ── 모듈 (+15) ──
  {
    type: 'arduino_pro_mini', name: '아두이노 프로 미니', category: '모듈', prefix: 'A', defaultValue: 'Pro Mini 5V',
    desc: 'USB 칩을 빼고 초소형으로 만든 ATmega328P 아두이노 보드(24핀)입니다. 외장 FTDI로 업로드하고 보드에 콤팩트하게 심어요.',
    pinHelp: 'D2~D13, A0~A3, TXO/RXI, RAW(비정규 입력), VCC, RST, GND',
    footprint: module2('Arduino_Pro_Mini',
      ['TXO', 'RXI', 'RST', 'GND', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9'],
      ['RAW', 'GND', 'RST', 'VCC', 'A3', 'A2', 'A1', 'A0', 'D13', 'D12', 'D11', 'D10'],
      15.24, 18.2, 33.5),
  },
  {
    type: 'esp32_s3_mini', name: 'ESP32-S3 SuperMini', category: '모듈', prefix: 'A', defaultValue: 'ESP32-S3 Mini',
    desc: 'USB-C 내장 초소형 Wi-Fi/BLE 5.0 개발 보드입니다. 3.3V 로직이며 상단 안테나 영역은 자동으로 보호됩니다.',
    pinHelp: 'GPIO0~10, GPIO20/21, 5V, 3V3, GND (3.3V 전용 GPIO)',
    footprint: (() => {
      const fp = module2('ESP32_S3_SuperMini',
        ['GPIO5', 'GPIO6', 'GPIO7', 'GPIO8', 'GPIO9', 'GPIO10', 'GPIO20', 'GPIO21'],
        ['5V', 'GND', '3V3', 'GPIO4', 'GPIO3', 'GPIO2', 'GPIO1', 'GPIO0'],
        15.24, 18.2, 26.0, 2.2);
      fp.silk.push(line(-9.1, -8.0, 9.1, -8.0));
      fp.keepout = [{ x1: -9.1, y1: -13.0, x2: 9.1, y2: -8.0, reason: 'antenna' }];
      return fp;
    })(),
  },
  {
    type: 'stm32_bluepill', name: 'STM32 Blue Pill (F103)', category: '모듈', prefix: 'A', defaultValue: 'STM32F103C8T6',
    desc: '72MHz ARM Cortex-M3 32비트 개발 보드(40핀)입니다. 다수의 타이머·PWM·CAN·USB·I2C/SPI를 갖춘 고성능 MCU예요.',
    pinHelp: 'PA0~15, PB0~15, PC13~15, 5V, 3V3, VBAT, RST, GND',
    footprint: module2('STM32_BluePill',
      ['VBAT', 'PC13', 'PC14', 'PC15', 'PA0', 'PA1', 'PA2', 'PA3', 'PA4', 'PA5', 'PA6', 'PA7', 'PB0', 'PB1', 'PB10', 'PB11', 'RST', '3V3', 'GND', 'GND'],
      ['PB12', 'PB13', 'PB14', 'PB15', 'PA8', 'PA9', 'PA10', 'PA11', 'PA12', 'PA15', 'PB3', 'PB4', 'PB5', 'PB6', 'PB7', 'PB8', 'PB9', '5V', 'GND', '3V3'],
      15.24, 22.8, 53.4),
  },
  {
    type: 'teensy40', name: 'Teensy 4.0 (ARM 600MHz)', category: '모듈', prefix: 'A', defaultValue: 'Teensy 4.0',
    desc: '600MHz 초고속 ARM Cortex-M7 개발 보드(28핀)입니다. 실시간 신디사이저·오디오 DSP·고속 제어에 최강이에요(3.3V 전용).',
    pinHelp: 'D0~D23(14~23 아날로그 겸용), VIN(5V), 3V3, GND',
    footprint: module2('Teensy_4_0',
      ['GND', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10', 'D11', 'D12'],
      ['VIN', 'GND', '3V3', 'D23', 'D22', 'D21', 'D20', 'D19', 'D18', 'D17', 'D16', 'D15', 'D14', 'D13'],
      15.24, 18.0, 36.0),
  },
  {
    type: 'nrf24l01', name: 'NRF24L01 무선 모듈 소켓', category: '모듈', prefix: 'U', defaultValue: 'NRF24L01+',
    desc: '2.4GHz 저전력 무선 송수신 모듈(SPI 2×4핀) 소켓입니다. 반드시 3.3V 전원과 10uF 디커플링 커패시터를 연결하세요.',
    pinHelp: '1 GND, 2 VCC(3.3V), 3 CE, 4 CSN, 5 SCK, 6 MOSI, 7 MISO, 8 IRQ',
    footprint: header2x(4, ['GND', 'VCC', 'CE', 'CSN', 'SCK', 'MOSI', 'MISO', 'IRQ'], 'NRF24L01_2x4'),
  },
  {
    type: 'hc05_bt', name: 'HC-05 블루투스 모듈 소켓', category: '모듈', prefix: 'U', defaultValue: 'HC-05 BT',
    desc: '스마트폰·PC와 무선 시리얼(UART) 통신하는 클래식 블루투스 모듈(HC-05/HC-06) 6핀 소켓입니다.',
    pinHelp: 'STATE, RXD(3.3V 주의), TXD, GND, VCC(5V), EN',
    footprint: namedHeader(['STATE', 'RXD', 'TXD', 'GND', 'VCC', 'EN'], 'HC05_BT_1x6'),
  },
  {
    type: 'lora_rfm95', name: 'LoRa 무선 모듈 (RFM95)', category: '모듈', prefix: 'U', defaultValue: 'LoRa SX1278',
    desc: '수 km 장거리 저전력 IoT 무선 통신을 지원하는 LoRa(SPI) 브레이크아웃 모듈 소켓입니다. 3.3V 전용입니다.',
    pinHelp: 'VCC(3.3V), GND, SCK, MISO, MOSI, CS, RST, DIO0',
    footprint: namedHeader(['VCC', 'GND', 'SCK', 'MISO', 'MOSI', 'CS', 'RST', 'DIO0'], 'LoRa_SPI_1x8'),
  },
  {
    type: 'gps_neo6m', name: 'GPS 수신 모듈 (NEO-6M)', category: '모듈', prefix: 'U', defaultValue: 'NEO-6M GPS',
    desc: '위도·경도·고도·정확한 UTC 시각을 UART 시리얼로 출력하는 GPS 모듈 연결 4핀 소켓입니다.',
    pinHelp: 'VCC(3.3~5V), RX, TX, GND',
    footprint: namedHeader(['VCC', 'RX', 'TX', 'GND'], 'GPS_NEO6M_1x4'),
  },
  {
    type: 'a4988', name: '스테퍼 드라이버 (A4988/TMC)', category: '모듈', prefix: 'U', defaultValue: 'A4988/TMC2209',
    desc: '3D 프린터·CNC·로봇의 바이폴라 스테퍼 모터를 STEP/DIR 2선으로 정밀 구동하는 표준 16핀 StepStick 소켓입니다.',
    pinHelp: 'EN/MS1~3/RST/SLP/STEP/DIR(제어), VMOT(8~35V)/GND/1A·1B·2A·2B(모터)/VDD',
    footprint: module2('StepStick_A4988',
      ['EN', 'MS1', 'MS2', 'MS3', 'RST', 'SLP', 'STEP', 'DIR'],
      ['VMOT', 'GND', '2B', '2A', '1A', '1B', 'VDD', 'GND'],
      12.7, 15.4, 21.0),
  },
  {
    type: 'l298n_hdr', name: 'L298N 모터 모듈 제어 헤더', category: '모듈', prefix: 'J', defaultValue: 'L298N 6P',
    desc: '외장 L298N 듀얼 H-브리지 모터 드라이버 보드로 PWM·방향 제어 신호를 보내는 6핀 헤더입니다.',
    pinHelp: 'ENA, IN1, IN2, IN3, IN4, ENB',
    footprint: namedHeader(['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB'], 'L298N_Ctrl_1x6'),
  },
  {
    type: 'dfplayer', name: 'DFPlayer Mini MP3 모듈', category: '모듈', prefix: 'U', defaultValue: 'DFPlayer Mini',
    desc: 'microSD 카드의 MP3/WAV 음원을 UART 명령으로 재생하고 3W 스피커를 바로 울리는 초인기 사운드 모듈(16핀)입니다.',
    pinHelp: 'VCC(5V), RX/TX(UART), SPK1/SPK2(스피커), DAC_L/R, BUSY, GND',
    footprint: module2('DFPlayer_Mini',
      ['VCC', 'RX', 'TX', 'DAC_R', 'DAC_L', 'SPK1', 'GND', 'SPK2'],
      ['BUSY', 'USB-', 'USB+', 'ADKEY2', 'ADKEY1', 'IO2', 'GND', 'IO1'],
      15.24, 20.6, 21.2),
  },
  {
    type: 'rtc_ds3231_mod', name: 'DS3231 고정밀 RTC 모듈', category: '모듈', prefix: 'U', defaultValue: 'DS3231 I2C',
    desc: '온도 보상 크리스털이 내장되어 1년 오차가 수 초 이내인 초정밀 실시간 시계(I2C) 모듈 소켓입니다.',
    pinHelp: '32K, SQW, SCL, SDA, VCC, GND',
    footprint: namedHeader(['32K', 'SQW', 'SCL', 'SDA', 'VCC', 'GND'], 'DS3231_Mod_1x6'),
  },
  {
    type: 'sd_card_mod', name: 'microSD 카드 모듈 (SPI)', category: '모듈', prefix: 'J', defaultValue: 'microSD SPI',
    desc: '데이터 로깅·설정 파일·이미지 저장용 microSD 카드 리더 모듈을 연결하는 6핀 SPI 소켓입니다.',
    pinHelp: 'GND, VCC, MISO, MOSI, SCK, CS',
    footprint: namedHeader(['GND', 'VCC', 'MISO', 'MOSI', 'SCK', 'CS'], 'MicroSD_SPI_1x6'),
  },
  {
    type: 'level_shifter', name: '4채널 로직 레벨 시프터', category: '모듈', prefix: 'U', defaultValue: '3.3V↔5V 4CH',
    desc: '3.3V MCU(ESP32/Pico)와 5V 센서/아두이노 사이의 I2C·UART·디지털 신호를 안전하게 양방향 변환합니다.',
    pinHelp: 'LV1~4/LV(3.3V)/GND ↔ HV1~4/HV(5V)/GND',
    footprint: module2('LevelShifter_4CH',
      ['LV1', 'LV2', 'LV', 'GND', 'LV3', 'LV4'],
      ['HV1', 'HV2', 'HV', 'GND', 'HV3', 'HV4'],
      10.16, 13.2, 16.0),
  },
  {
    type: 'ina219_mod', name: 'INA219 전류·전압 센서 모듈', category: '모듈', prefix: 'U', defaultValue: 'INA219 I2C',
    desc: '배터리·태양광·모터 회로의 전압(최대 26V)과 전류·소비 전력을 I2C로 정밀 계측하는 모듈 소켓입니다.',
    pinHelp: 'VCC, GND, SCL, SDA, VIN+(전원쪽), VIN-(부하쪽)',
    footprint: namedHeader(['VCC', 'GND', 'SCL', 'SDA', 'VIN+', 'VIN-'], 'INA219_1x6'),
  },

  // ── 입력 (+16) ──
  {
    type: 'button_big', name: '대형 푸시 버튼 (12mm)', category: '입력', prefix: 'SW', defaultValue: '12mm 택트',
    desc: '손가락으로 누르기 편하고 클릭감이 좋은 12×12mm 대형 택트 스위치입니다. 키캡을 씌울 수도 있어요.',
    pinHelp: '1, 2 (누르면 연결, 위 2핀·아래 2핀은 각각 내부 연결)',
    footprint: tactile(12, 12.5, 5.0),
  },
  {
    type: 'toggle_sw', name: '토글 스위치 (SPDT)', category: '입력', prefix: 'SW', defaultValue: 'SPDT 토글',
    desc: '금속 레버를 딸깍 젖혀 전원이나 모드를 확실하게 전환하는 3핀 미니 토글 스위치입니다.',
    pinHelp: '1, 3 = 양쪽 접점, COM = 가운데 공통',
    footprint: {
      name: 'SW_Toggle_SPDT',
      pads: inline(['1', 'COM', '3'], 4.7, 2.2, 1.2),
      silk: [...rect(0, 0, 13.0, 7.6), { kind: 'circle', x: 0, y: 0, r: 2.2 }],
      w: 14.0, h: 8.6, pinLabels: true,
    },
  },
  {
    type: 'limit_sw', name: '리미트 / 마이크로스위치', category: '입력', prefix: 'SW', defaultValue: 'SPDT 리미트',
    desc: '3D 프린터 원점 감지·도어 열림 감지·기계 끝단 정지에 쓰는 3핀 마이크로스위치(COM/NO/NC)입니다.',
    pinHelp: 'COM(공통), NO(누르면 닫힘), NC(평소 닫힘)',
    footprint: {
      name: 'SW_MicroLimit_3P',
      pads: inline(['COM', 'NO', 'NC'], 5.08, 2.2, 1.2),
      silk: rect(0, 0, 16.0, 6.4),
      w: 17.0, h: 7.4, pinLabels: true,
    },
  },
  {
    type: 'reed_sw', name: '리드 스위치 (자석 감지)', category: '입력', prefix: 'SW', defaultValue: 'Reed 14mm',
    desc: '자석이 가까이 오면 내부 접점이 붙는 유리관 자기 스위치입니다. 문열림 센서·회전수 계측에 써요.',
    pinHelp: '1, 2 (자석 접근 시 연결, 방향 없음)',
    footprint: { ...twoPinAxial('1', '2', 17.78, 14.0, 2.6), name: 'SW_Reed_P17.78' },
  },
  {
    type: 'tilt_sw', name: '기울기 / 진동 스위치', category: '입력', prefix: 'SW', defaultValue: 'SW-520D',
    desc: '보드가 기울어지거나 흔들리면 내부 금속 볼이 굴러 접점을 연결하는 무전력 기울기/진동 센서입니다.',
    pinHelp: '1, 2 (방향 없음)',
    footprint: { ...radial('1', '2', 2.54, 2.8), name: 'SW_Tilt_SW520D' },
  },
  {
    type: 'joystick', name: '2축 조이스틱 모듈 (KY-023)', category: '입력', prefix: 'SW', defaultValue: 'XY+SW 5P',
    desc: '게임패드·로봇 조종용 X/Y 아날로그 2축 + 누름 버튼 조이스틱 모듈을 연결하는 5핀 소켓입니다.',
    pinHelp: 'GND, 5V, VRX(X축 아날로그), VRY(Y축 아날로그), SW(누름 버튼)',
    footprint: namedHeader(['GND', '5V', 'VRX', 'VRY', 'SW'], 'Joystick_1x5'),
  },
  {
    type: 'ir_rx', name: '적외선 리모컨 수신기', category: '입력', prefix: 'U', defaultValue: 'VS1838B 38kHz',
    desc: 'TV·에어컨 리모컨의 38kHz 적외선 신호를 디지털 데이터로 복조해 주는 3핀 수신기(VS1838B/TSOP)입니다.',
    pinHelp: 'OUT(신호 출력), GND, VCC(3.3~5V)',
    footprint: {
      name: 'IR_Receiver_VS1838B',
      pads: inline(['OUT', 'GND', 'VCC'], 2.54, 1.7, 0.9),
      silk: [...rect(0, 0, 7.6, 5.2), { kind: 'circle', x: 0, y: 2.0, r: 1.8 }],
      w: 8.6, h: 6.8, pinLabels: true,
    },
  },
  {
    type: 'pir_sensor', name: '인체 감지 센서 (PIR)', category: '입력', prefix: 'U', defaultValue: 'HC-SR501',
    desc: '사람이나 동물의 움직임(적외선 변화)을 감지해 HIGH 신호를 출력하는 모션 센서 연결 3핀 헤더입니다.',
    pinHelp: 'VCC(5V), OUT(감지 신호), GND',
    footprint: namedHeader(['VCC', 'OUT', 'GND'], 'PIR_HCSR501_1x3'),
  },
  {
    type: 'ds18b20', name: '디지털 온도 센서 (DS18B20)', category: '입력', prefix: 'U', defaultValue: 'DS18B20',
    desc: '1-Wire 한 선으로 ±0.5°C 정밀 온도를 읽고 여러 개를 병렬 연결할 수 있는 TO-92 디지털 온도 센서입니다. DQ에 4.7kΩ 풀업을 달아 주세요.',
    pinHelp: 'GND, DQ(데이터 + 4.7kΩ 풀업), VDD(3.3~5V)',
    footprint: { ...to92(['GND', 'DQ', 'VDD']), pinLabels: true },
  },
  {
    type: 'hall_sensor', name: '홀 효과 자기장 센서', category: '입력', prefix: 'U', defaultValue: 'A3144 / SS49E',
    desc: '자석의 접근이나 모터 회전 속도(RPM)를 비접촉으로 감지하는 TO-92 3핀 자기장 센서입니다.',
    pinHelp: 'VCC, GND, OUT(신호 출력)',
    footprint: { ...to92(['VCC', 'GND', 'OUT']), pinLabels: true },
  },
  {
    type: 'mq_gas', name: '가스/연기 센서 모듈 (MQ-2)', category: '입력', prefix: 'U', defaultValue: 'MQ-2/MQ-135',
    desc: 'LPG·연기·일산화탄소·공기질을 감지하는 MQ 시리즈 가스 센서 모듈 연결 4핀 소켓입니다.',
    pinHelp: 'VCC(5V), GND, DO(디지털 임계치), AO(아날로그 농도)',
    footprint: namedHeader(['VCC', 'GND', 'DO', 'AO'], 'MQ_Gas_1x4'),
  },
  {
    type: 'soil_moisture', name: '토양 수분 센서 연결', category: '입력', prefix: 'J', defaultValue: 'Capacitive 3P',
    desc: '스마트 화분·자동 급수 프로젝트에 쓰는 정전식 토양 수분 센서 모듈 연결 3핀 헤더입니다.',
    pinHelp: 'VCC(3.3~5V), GND, AOUT(수분 아날로그)',
    footprint: namedHeader(['VCC', 'GND', 'AOUT'], 'SoilMoisture_1x3'),
  },
  {
    type: 'hx711_mod', name: '무게 센서 앰프 (HX711)', category: '입력', prefix: 'U', defaultValue: 'HX711 24-bit',
    desc: '전자저울 로드셀의 미세 신호를 24비트 정밀도로 증폭해 MCU에 전달하는 HX711 모듈 제어 4핀 소켓입니다.',
    pinHelp: 'VCC, GND, DT(데이터), SCK(클럭)',
    footprint: namedHeader(['VCC', 'GND', 'DT', 'SCK'], 'HX711_1x4'),
  },
  {
    type: 'vl53l0x', name: '레이저 거리 센서 (VL53L0X)', category: '입력', prefix: 'U', defaultValue: 'VL53L0X ToF',
    desc: '적외선 레이저(ToF)로 3cm~2m 거리를 mm 단위로 정밀 측정하는 초소형 I2C 센서 모듈 소켓입니다.',
    pinHelp: 'VCC(3.3~5V), GND, SCL, SDA',
    footprint: namedHeader(['VCC', 'GND', 'SCL', 'SDA'], 'VL53L0X_1x4'),
  },
  {
    type: 'bh1750', name: '디지털 조도 센서 (BH1750)', category: '입력', prefix: 'U', defaultValue: 'BH1750 Lux',
    desc: '주변 밝기를 정확한 Lux(럭스) 단위로 측정하는 16비트 I2C 디지털 조도 센서 모듈(GY-302) 소켓입니다.',
    pinHelp: 'VCC(3.3~5V), GND, SCL, SDA, ADDR(주소)',
    footprint: namedHeader(['VCC', 'GND', 'SCL', 'SDA', 'ADDR'], 'BH1750_1x5'),
  },
  {
    type: 'electret_mic', name: '콘덴서 마이크 (일렉트렛)', category: '입력', prefix: 'MK', defaultValue: '9.7mm Mic',
    desc: '소리 감지·음성 녹음·오디오 리액티브 LED에 쓰는 9.7mm 원형 일렉트렛 콘덴서 마이크입니다. + 핀에 바이어스 저항이 필요해요.',
    pinHelp: '+ (신호/바이어스), - (케이스 연결 GND)',
    footprint: { ...radial('+', '-', 2.54, 4.9, true), name: 'Mic_Electret_9.7mm' },
  },

  // ── 출력 (+10) ──
  {
    type: 'speaker', name: '스피커 연결 단자 (8Ω)', category: '출력', prefix: 'LS', defaultValue: '8Ω 1W',
    desc: '오디오 앰프(LM386/TDA2030/DFPlayer) 출력에 8Ω 스피커 선을 연결하는 2핀 단자입니다.',
    pinHelp: '+ (스피커 +), - (스피커 -)',
    footprint: screwTerminal(['+', '-'], 'Speaker_2P'),
  },
  {
    type: 'piezo_disc', name: '피에조 압전 부저 (수동)', category: '출력', prefix: 'BZ', defaultValue: 'Piezo 20mm',
    desc: 'PWM/톤 신호로 멜로디를 연주하거나 노크(충격) 센서로도 쓸 수 있는 수동 압전 피에조 디스크입니다.',
    pinHelp: '1, 2 (PWM/GND 연결)',
    footprint: { ...radial('1', '2', 5.08, 6.5), name: 'Piezo_Disc_P5.08' },
  },
  {
    type: 'dc_motor', name: 'DC 모터 연결 단자', category: '출력', prefix: 'M', defaultValue: 'DC 6-12V',
    desc: 'DC 기어드 모터·펌프·팬을 연결하는 2핀 나사 단자입니다. MOSFET이나 H-브리지(L293D)와 보호 다이오드를 함께 쓰세요.',
    pinHelp: '+, - (전원 극성 반전 시 역회전)',
    footprint: screwTerminal(['+', '-'], 'Motor_DC_2P'),
  },
  {
    type: 'stepper_28byj', name: '28BYJ-48 스테퍼 커넥터', category: '출력', prefix: 'M', defaultValue: '28BYJ-48 5P',
    desc: 'ULN2003 드라이버와 짝을 이뤄 바로 꽂아 쓰는 5V 28BYJ-48 감속 스테퍼 모터 전용 5핀 JST-XH 커넥터입니다.',
    pinHelp: 'IN1, IN2, IN3, IN4(코일 4상), VCC(5V 공통)',
    footprint: jstXh(5, ['IN1', 'IN2', 'IN3', 'IN4', 'VCC']),
  },
  {
    type: 'vib_motor', name: '진동 모터 (코인형)', category: '출력', prefix: 'M', defaultValue: '3V 10mm',
    desc: '스마트워치·알람·햅틱 피드백에 쓰는 3V 초소형 진동 모터 연결 패드입니다. 트랜지스터와 보호 다이오드로 구동하세요.',
    pinHelp: '+ (3V), - (GND)',
    footprint: { ...radial('+', '-', 2.54, 5.0, true), name: 'Motor_Vib_10mm' },
  },
  {
    type: 'lcd_1602_i2c', name: '16×2 LCD 연결 (I2C)', category: '출력', prefix: 'J', defaultValue: '1602 I2C',
    desc: 'PCF8574 I2C 백팩이 달린 16×2 / 20×4 캐릭터 LCD를 단 4선으로 연결하는 헤더입니다.',
    pinHelp: 'GND, VCC(5V), SDA, SCL',
    footprint: namedHeader(['GND', 'VCC', 'SDA', 'SCL'], 'LCD1602_I2C_1x4'),
  },
  {
    type: 'lcd_1602', name: '16×2 LCD 병렬 헤더 (16핀)', category: '출력', prefix: 'J', defaultValue: 'HD44780 16P',
    desc: '표준 HD44780 16×2 캐릭터 LCD를 보드에 직접 꽂는 16핀 일렬 헤더입니다. VO 핀에 10kΩ 대비 조절 가변저항을 연결해요.',
    pinHelp: 'VSS, VDD, VO(대비), RS, RW, E, D0~D7, A(백라이트+), K(백라이트-)',
    footprint: namedHeader(['VSS', 'VDD', 'VO', 'RS', 'RW', 'E', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'A', 'K'], 'LCD1602_1x16'),
  },
  {
    type: 'tft_spi', name: '컬러 TFT LCD 연결 (SPI)', category: '출력', prefix: 'J', defaultValue: 'ILI9341/ST7789',
    desc: '고해상도 컬러 그래픽 화면(ILI9341 / ST7735 / ST7789)을 연결하는 8핀 SPI 디스플레이 소켓입니다.',
    pinHelp: 'VCC, GND, CS, RST, DC, MOSI, SCK, BL(백라이트)',
    footprint: namedHeader(['VCC', 'GND', 'CS', 'RST', 'DC', 'MOSI', 'SCK', 'BL'], 'TFT_SPI_1x8'),
  },
  {
    type: 'led_bar10', name: '10단 LED 바 그래프', category: '출력', prefix: 'DSP', defaultValue: '10-Seg Bar',
    desc: '배터리 잔량·오디오 레벨 미터(VU)·온도 게이지를 직관적으로 표시하는 10칸 LED 막대(20핀 DIP)입니다.',
    pinHelp: 'A1~A10(각 칸 애노드 +), K1~K10(각 칸 캐소드 -, 저항 필수)',
    footprint: {
      ...dip(['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'K10', 'K9', 'K8', 'K7', 'K6', 'K5', 'K4', 'K3', 'K2', 'K1'], 7.62),
      name: 'LED_BarGraph_10',
    },
  },
  {
    type: 'ssr_mod', name: '무접점 릴레이 (SSR)', category: '출력', prefix: 'K', defaultValue: 'G3MB-202P',
    desc: '딸깍 소음과 접점 마모 없이 5V 신호로 AC 220V(2A) 부하를 조용히 제어하는 PCB 실장형 솔리드 스테이트 릴레이입니다.',
    pinHelp: 'IN+(5V 제어+), IN-(제어-), LOAD1/LOAD2(AC 부하 직렬)',
    footprint: {
      name: 'SSR_G3MB_202P',
      pads: [
        { num: 1, pin: 'LOAD1', x: -10.16, y: 0, w: 2.2, h: 2.2, shape: 'rect', drill: 1.2 },
        { num: 2, pin: 'LOAD2', x: -2.54, y: 0, w: 2.2, h: 2.2, shape: 'circle', drill: 1.2 },
        { num: 3, pin: 'IN+', x: 5.08, y: 0, w: 2.0, h: 2.0, shape: 'circle', drill: 1.0 },
        { num: 4, pin: 'IN-', x: 10.16, y: 0, w: 2.0, h: 2.0, shape: 'circle', drill: 1.0 },
      ],
      silk: rect(0, 0, 24.5, 5.6),
      w: 25.5, h: 6.8, pinLabels: true,
    },
  },

  // ── 연결 (+14) ──
  {
    type: 'terminal2', name: '나사 단자 2핀', category: '연결', prefix: 'J', defaultValue: '2P 5.08mm',
    desc: '전원이나 센서·모터 전선 2가닥을 드라이버로 단단히 조이는 5.08mm 피치 스크류 터미널입니다.',
    pinHelp: '1, 2',
    footprint: screwTerminal(['1', '2']),
  },
  {
    type: 'terminal4', name: '나사 단자 4핀', category: '연결', prefix: 'J', defaultValue: '4P 5.08mm',
    desc: '스테퍼 모터 4선, RS-485+전원, 외부 센서 배선 4가닥을 깔끔하게 연결하는 5.08mm 터미널 블록입니다.',
    pinHelp: '1, 2, 3, 4',
    footprint: screwTerminal(['1', '2', '3', '4']),
  },
  ...([3, 5, 6, 8, 10] as const).map((cols): PartDef => ({
    type: `header2x${cols}`,
    name: `2열 핀 헤더 2×${cols} (${cols * 2}핀)`,
    category: '연결',
    prefix: 'J',
    defaultValue: `2x${cols}P`,
    desc: cols === 3
      ? 'AVR ISP 6핀 펌웨어 다운로드나 리본 케이블 연결에 쓰는 2×3 2열 핀 헤더입니다.'
      : cols === 5
        ? 'JTAG/SWD 디버거, 유로랙 신스 전원, 10핀 IDC 리본 케이블에 쓰는 2×5 2열 헤더입니다.'
        : `확장 보드·리본 케이블·다채널 입출력 연결에 쓰는 2×${cols} (${cols * 2}핀) 2열 헤더입니다.`,
    pinHelp: `1~${cols * 2} (윗줄 홀수 / 아랫줄 짝수)`,
    footprint: header2x(cols),
  })),
  {
    type: 'usb_type_b', name: 'USB-B 커넥터 (스루홀)', category: '연결', prefix: 'J', defaultValue: 'USB-B',
    desc: '아두이노 우노·오디오 인터페이스·프린터처럼 튼튼하게 고정되는 스루홀 USB-B 소켓입니다.',
    pinHelp: 'VBUS(5V), D-, D+, GND',
    footprint: {
      name: 'USB_B_THT',
      pads: [
        { num: 1, pin: 'VBUS', x: -1.25, y: -2.0, w: 1.6, h: 1.6, shape: 'rect', drill: 0.9 },
        { num: 2, pin: 'D-', x: 1.25, y: -2.0, w: 1.6, h: 1.6, shape: 'circle', drill: 0.9 },
        { num: 3, pin: 'D+', x: 1.25, y: 0.5, w: 1.6, h: 1.6, shape: 'circle', drill: 0.9 },
        { num: 4, pin: 'GND', x: -1.25, y: 0.5, w: 1.6, h: 1.6, shape: 'circle', drill: 0.9 },
      ],
      silk: rect(0, 0, 12.0, 16.0),
      w: 13.0, h: 17.0, pinLabels: true,
    },
  },
  {
    type: 'midi_din5', name: 'MIDI 5핀 DIN 커넥터', category: '연결', prefix: 'J', defaultValue: 'DIN-5 MIDI',
    desc: '신디사이저·전자악기·오디오 컨트롤러 MIDI IN/OUT 표준 5핀 원형 DIN 소켓입니다(주로 4·5·2번 핀 사용).',
    pinHelp: '1, 2(실드 GND), 3, 4(MIDI+), 5(MIDI-)',
    footprint: (() => {
      // 180도 반원 배치 (반지름 5.0mm, 각도 0/45/90/135/180도)
      const spec: [number, string, number][] = [
        [1, '1', 180], [2, '4', 135], [3, '2', 90], [4, '5', 45], [5, '3', 0],
      ];
      const pads: Pad[] = spec.map(([num, pin, deg]) => {
        const rad = (deg * Math.PI) / 180;
        return {
          num, pin,
          x: Math.round(Math.cos(rad) * 5.0 * 100) / 100,
          y: Math.round(-Math.sin(rad) * 5.0 * 100) / 100,
          w: 2.0, h: 2.0, shape: num === 1 ? 'rect' : 'circle', drill: 1.2,
        };
      });
      const silk: SilkShape[] = [...rect(0, 0, 19.6, 17.0), { kind: 'circle', x: 0, y: -1.5, r: 6.5 }];
      return { name: 'DIN_5_MIDI', pads, silk, w: 20.6, h: 18.2, pinLabels: true };
    })(),
  },
  {
    type: 'rca_jack', name: 'RCA 포노 잭 (오디오/비디오)', category: '연결', prefix: 'J', defaultValue: 'RCA Jack',
    desc: '홈 오디오 앰프·턴테이블·컴포지트 영상 케이블을 꽂는 스루홀 RCA 소켓입니다.',
    pinHelp: 'SIG(중심 신호), GND(바깥 실드)',
    footprint: {
      name: 'RCA_Jack_THT',
      pads: [
        { num: 1, pin: 'SIG', x: 0, y: 3.5, w: 2.4, h: 2.4, shape: 'rect', drill: 1.3 },
        { num: 2, pin: 'GND', x: 0, y: -3.5, w: 2.4, h: 2.4, shape: 'circle', drill: 1.3 },
      ],
      silk: [...rect(0, 0, 10.0, 13.6), { kind: 'circle', x: 0, y: -6.8, r: 3.8 }],
      w: 11.2, h: 15.0, pinLabels: true,
    },
  },
  {
    type: 'bnc_conn', name: 'BNC 동축 커넥터 (계측/RF)', category: '연결', prefix: 'J', defaultValue: 'BNC 50Ω',
    desc: '오실로스코프 프로브·함수발생기·RF 안테나 케이블을 돌려 잠그는 표준 BNC 스루홀 커넥터입니다.',
    pinHelp: 'SIG(중심 신호), GND(실드 접지)',
    footprint: {
      name: 'BNC_THT',
      pads: [
        { num: 1, pin: 'SIG', x: 0, y: 2.54, w: 2.0, h: 2.0, shape: 'rect', drill: 1.0 },
        { num: 2, pin: 'GND', x: -2.54, y: -2.54, w: 2.2, h: 2.2, shape: 'circle', drill: 1.2 },
        { num: 3, pin: 'GND', x: 2.54, y: -2.54, w: 2.2, h: 2.2, shape: 'circle', drill: 1.2 },
      ],
      silk: [...rect(0, 0, 14.0, 14.6), { kind: 'circle', x: 0, y: -5.0, r: 4.5 }],
      w: 15.2, h: 16.0, pinLabels: true,
    },
  },
  {
    type: 'rj45_jack', name: 'RJ45 이더넷/LAN 잭 (8핀)', category: '연결', prefix: 'J', defaultValue: 'RJ45 8P8C',
    desc: '이더넷 네트워크나 장거리 센서·RS-485·DMX 배선용 LAN 케이블을 꽂는 8P8C 모듈러 잭입니다.',
    pinHelp: '1~8 (T568B 표준 LAN 8선)',
    footprint: {
      name: 'RJ45_8P8C_THT',
      pads: Array.from({ length: 8 }, (_, i): Pad => ({
        num: i + 1,
        pin: String(i + 1),
        x: (i - 3.5) * 1.27,
        y: i % 2 === 0 ? -1.27 : 1.27,
        w: 1.4,
        h: 1.4,
        shape: i === 0 ? 'rect' : 'circle',
        drill: 0.9,
      })),
      silk: rect(0, 0, 15.4, 20.6),
      w: 16.4, h: 21.6,
    },
  },
  {
    type: 'db9_conn', name: 'D-Sub 9핀 커넥터 (RS-232)', category: '연결', prefix: 'J', defaultValue: 'DB9',
    desc: 'RS-232 시리얼 통신·산업용 CAN 버스·계측 장비 연결에 쓰는 9핀 D-Sub 커넥터입니다.',
    pinHelp: '1~9 (RS-232: 2 RXD, 3 TXD, 5 GND / CAN: 2 CANL, 7 CANH)',
    footprint: {
      name: 'DSUB_9_THT',
      pads: [
        ...[1, 2, 3, 4, 5].map((n, i): Pad => ({
          num: n, pin: String(n), x: (i - 2) * 2.77, y: -1.42,
          w: 1.6, h: 1.6, shape: n === 1 ? 'rect' : 'circle', drill: 1.0,
        })),
        ...[6, 7, 8, 9].map((n, i): Pad => ({
          num: n, pin: String(n), x: (i - 1.5) * 2.77, y: 1.42,
          w: 1.6, h: 1.6, shape: 'circle', drill: 1.0,
        })),
      ],
      silk: rect(0, 0, 30.4, 12.6),
      w: 31.4, h: 13.6,
    },
  },
  {
    type: 'test_point', name: '테스트 포인트 (측정 패드)', category: '연결', prefix: 'TP', defaultValue: 'TP 1mm',
    desc: '멀티미터나 오실로스코프 프로브를 쉽게 찍어 전압·파형을 측정할 수 있는 1핀 테스트 패드입니다.',
    pinHelp: 'TP (측정할 신호·전원·GND에 연결)',
    footprint: {
      name: 'TestPoint_1mm',
      pads: [{ num: 1, pin: 'TP', x: 0, y: 0, w: 2.4, h: 2.4, shape: 'circle', drill: 1.1 }],
      silk: [{ kind: 'circle', x: 0, y: 0, r: 1.8 }],
      w: 4.4, h: 4.4,
    },
  },
];
