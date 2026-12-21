// 부품 라이브러리: 초보자가 손으로 납땜하기 쉬운 스루홀(THT) 부품 위주.
import type { Part } from '../types';
import {
  dip, header, header2x, inline, jstXh, line, module2, namedHeader, nano,
  radial, rect, tactile, to220, to92, twoPinAxial,
  type Footprint, type KeepoutZone, type Pad, type PartDef, type SilkShape,
} from './footprints';
import { EXTRA_PARTS } from './libraryCatalog';

export type { Footprint, KeepoutZone, Pad, PartDef, SilkShape };

const defs: PartDef[] = [
  {
    type: 'resistor', name: '저항', category: '기본 부품', prefix: 'R', defaultValue: '1kΩ',
    desc: '전류의 흐름을 제한합니다. LED를 보호하거나 전압을 나눌 때 사용해요. 방향이 없어서 어느 쪽으로 꽂아도 됩니다.',
    pinHelp: '1, 2 (방향 없음)',
    footprint: twoPinAxial('1', '2', 10.16, 6.4, 2.4),
  },
  {
    type: 'capacitor', name: '세라믹 커패시터', category: '기본 부품', prefix: 'C', defaultValue: '100nF',
    desc: '전기를 잠깐 저장했다가 내보냅니다. IC 전원 핀 옆에 100nF를 달면 노이즈를 줄여줘요. 방향이 없습니다.',
    pinHelp: '1, 2 (방향 없음)',
    footprint: { ...twoPinAxial('1', '2', 5.08, 4.6, 2.6), name: 'C_Disc_P5.08' },
  },
  {
    type: 'capacitor_pol', name: '전해 커패시터', category: '기본 부품', prefix: 'C', defaultValue: '10uF',
    desc: '용량이 큰 커패시터로 전원을 안정시킵니다. 극성(+/-)이 있으니 방향에 주의하세요! 다리가 긴 쪽이 +입니다.',
    pinHelp: '+ (긴 다리), - (짧은 다리, 띠 표시)',
    footprint: radial('+', '-', 2.54, 3.2, true),
  },
  {
    type: 'led', name: 'LED (5mm)', category: '기본 부품', prefix: 'LED', defaultValue: '빨강',
    desc: '빛을 내는 다이오드입니다. 반드시 저항과 함께 써야 타지 않아요. 다리가 긴 쪽이 A(+), 짧은 쪽이 K(-)입니다.',
    pinHelp: 'A = 애노드(+, 긴 다리), K = 캐소드(-, 짧은 다리)',
    footprint: {
      name: 'LED_D5.0mm',
      pads: inline(['K', 'A'], 2.54),
      silk: [
        { kind: 'circle', x: 0, y: 0, r: 2.9 },
        // 캐소드(K) 평면(flat) 및 애노드(+) 표시
        line(-2.3, -1.7, -2.3, 1.7),
        line(3.2, -2.2, 4.0, -2.2),
        line(3.6, -2.6, 3.6, -1.8),
      ],
      w: 8.8,
      h: 6.8,
    },
  },
  {
    type: 'diode', name: '다이오드', category: '기본 부품', prefix: 'D', defaultValue: '1N4007',
    desc: '전류를 한 방향으로만 흐르게 합니다. 전원을 거꾸로 꽂았을 때 회로를 보호해요. 띠가 있는 쪽이 K입니다.',
    pinHelp: 'A = 애노드, K = 캐소드(띠 표시)',
    footprint: twoPinAxial('K', 'A', 10.16, 5.6, 2.8, true),
  },
  {
    type: 'npn', name: 'NPN 트랜지스터', category: '반도체', prefix: 'Q', defaultValue: '2N3904',
    desc: '작은 신호로 큰 전류를 켜고 끄는 스위치입니다. 아두이노로 모터나 많은 LED를 켤 때 사용해요.',
    pinHelp: 'E = 이미터(GND 쪽), B = 베이스(제어, 저항 거쳐서), C = 컬렉터(부하 쪽)',
    footprint: to92(['E', 'B', 'C']),
  },
  {
    type: 'pnp', name: 'PNP 트랜지스터', category: '반도체', prefix: 'Q', defaultValue: '2N3906',
    desc: 'NPN과 반대로 동작하는 트랜지스터입니다. 전원(+) 쪽을 스위칭할 때 씁니다.',
    pinHelp: 'E = 이미터(+ 쪽), B = 베이스, C = 컬렉터',
    footprint: to92(['E', 'B', 'C']),
  },
  {
    type: 'nmos', name: 'N-MOSFET (소형)', category: '반도체', prefix: 'Q', defaultValue: '2N7000',
    desc: '전압으로 제어하는 스위치입니다. 게이트(G)에 전압을 주면 D-S 사이가 연결돼요.',
    pinHelp: 'S = 소스(GND), G = 게이트(제어), D = 드레인(부하)',
    footprint: to92(['S', 'G', 'D']),
  },
  {
    type: 'nmos_power', name: 'N-MOSFET (전력용)', category: '반도체', prefix: 'Q', defaultValue: 'IRLZ44N',
    desc: '모터, LED 스트립처럼 큰 전류를 제어하는 스위치입니다. 5V 로직으로 바로 켤 수 있어요.',
    pinHelp: 'G = 게이트, D = 드레인, S = 소스',
    footprint: to220(['G', 'D', 'S']),
  },
  {
    type: 'regulator_5v', name: '5V 레귤레이터', category: '전원', prefix: 'U', defaultValue: 'LM7805',
    desc: '7~12V 입력을 일정한 5V로 바꿔줍니다. 입력·출력에 커패시터를 함께 달아주세요.',
    pinHelp: 'IN = 입력, GND = 접지, OUT = 5V 출력',
    footprint: to220(['IN', 'GND', 'OUT']),
  },
  {
    type: 'regulator_3v3', name: '3.3V 레귤레이터', category: '전원', prefix: 'U', defaultValue: 'LD1117V33',
    desc: '5V 등을 3.3V로 바꿔줍니다. ESP32나 센서 전원에 사용해요. 출력에 10uF 커패시터가 필요합니다.',
    pinHelp: 'GND = 접지, OUT = 3.3V 출력, IN = 입력',
    footprint: to220(['GND', 'OUT', 'IN']),
  },
  {
    type: 'power_in', name: '전원 단자', category: '전원', prefix: 'J', defaultValue: '5V 입력',
    desc: '나사로 전선을 고정하는 전원 입력 단자입니다. 배터리나 어댑터 선을 연결해요.',
    pinHelp: '+ = 전원 플러스, - = GND',
    footprint: { ...header(2), name: 'TerminalBlock_P5.08', pads: inline(['+', '-'], 5.08, 2.4, 1.3), silk: rect(0, 0, 10.2, 7.6), w: 10.8, h: 8.2, pinLabels: true },
  },
  {
    type: 'ne555', name: '555 타이머', category: 'IC', prefix: 'U', defaultValue: 'NE555',
    desc: '깜빡임(발진), 타이머를 만드는 유명한 IC입니다. 저항 2개와 커패시터 1개로 LED를 깜빡일 수 있어요.',
    pinHelp: '1 GND, 2 TRIG, 3 OUT, 4 RESET, 5 CTRL, 6 THR, 7 DIS, 8 VCC',
    footprint: dip(['GND', 'TRIG', 'OUT', 'RESET', 'CTRL', 'THR', 'DIS', 'VCC']),
  },
  {
    type: 'lm358', name: '연산 증폭기', category: 'IC', prefix: 'U', defaultValue: 'LM358',
    desc: '작은 신호를 키우거나 두 전압을 비교하는 IC입니다. 앰프 2개가 들어있어요.',
    pinHelp: '1 OUT1, 2 IN1-, 3 IN1+, 4 GND, 5 IN2+, 6 IN2-, 7 OUT2, 8 VCC',
    footprint: dip(['OUT1', 'IN1-', 'IN1+', 'GND', 'IN2+', 'IN2-', 'OUT2', 'VCC']),
  },
  ...[8, 14, 16].map((n) => ({
    type: `ic_dip${n}`, name: `범용 IC (DIP-${n})`, category: 'IC', prefix: 'U', defaultValue: `IC`,
    desc: `${n}핀 DIP 패키지 IC입니다. 핀 번호(1~${n})로 연결해요. 1번 핀은 동그라미 표시가 있는 쪽입니다.`,
    pinHelp: `1 ~ ${n}`,
    footprint: dip(Array.from({ length: n }, (_, i) => String(i + 1))),
  })),
  {
    type: 'arduino_nano', name: '아두이노 나노', category: '모듈', prefix: 'A', defaultValue: 'Arduino Nano',
    desc: '프로그래밍할 수 있는 작은 컴퓨터입니다. 핀 헤더 소켓에 꽂아서 사용해요. USB로 전원과 코드를 넣을 수 있습니다.',
    pinHelp: 'D0~D13 디지털, A0~A7 아날로그, 5V, 3V3, VIN, GND, RST, AREF',
    footprint: nano(),
  },
  ...[2, 3, 4, 5, 6, 8].map((n) => ({
    type: `header${n}`, name: `핀 헤더 ${n}핀`, category: '연결', prefix: 'J', defaultValue: `${n}P`,
    desc: `외부 센서·모듈·전선을 연결하는 ${n}핀 커넥터입니다.`,
    pinHelp: `1 ~ ${n}`,
    footprint: header(n),
  })),
  {
    type: 'button', name: '푸시 버튼', category: '입력', prefix: 'SW', defaultValue: '6mm 택트',
    desc: '누르는 동안만 연결되는 버튼입니다. 다리가 4개지만 2개씩 내부에서 연결되어 있어요.',
    pinHelp: '1, 2 (누르면 1-2가 연결됨)',
    footprint: tactile(),
  },
  {
    type: 'switch', name: '슬라이드 스위치', category: '입력', prefix: 'SW', defaultValue: 'SPDT',
    desc: '밀어서 켜고 끄는 스위치입니다. 전원 ON/OFF에 많이 써요.',
    pinHelp: 'A, COM(가운데), B — COM이 A 또는 B와 연결됨',
    footprint: { ...to92(['A', 'COM', 'B']), name: 'SW_Slide_SPDT', silk: rect(0, 0, 8.6, 3.6), w: 9.2, h: 4.2 },
  },
  {
    type: 'potentiometer', name: '가변저항', category: '입력', prefix: 'RV', defaultValue: '10kΩ',
    desc: '손잡이를 돌려 저항값을 바꿉니다. 밝기·볼륨 조절에 쓰고, 가운데 핀(W)에서 전압이 나와요.',
    pinHelp: '1, W(가운데, 와이퍼), 3',
    footprint: { ...to92(['1', 'W', '3']), name: 'Potentiometer_Trimmer', silk: rect(0, -1, 9.6, 6.4), w: 10.2, h: 9.0 },
  },
  {
    type: 'ldr', name: '조도 센서 (CdS)', category: '입력', prefix: 'R', defaultValue: 'GL5528',
    desc: '빛이 밝으면 저항이 작아지는 센서입니다. 저항 하나와 함께 전압 분배기로 써요.',
    pinHelp: '1, 2 (방향 없음)',
    footprint: { ...radial('1', '2', 5.08, 2.6), name: 'LDR_5mm', w: 7.2 },
  },
  {
    type: 'buzzer', name: '부저', category: '출력', prefix: 'BZ', defaultValue: '능동 5V',
    desc: '소리를 내는 부품입니다. 능동 부저는 전원만 주면 삐- 소리가 나요. +/- 극성이 있습니다.',
    pinHelp: '+ (긴 다리), -',
    footprint: { ...radial('+', '-', 7.62, 6, true), name: 'Buzzer_12mm' },
  },
  // ── 모듈 · IC · 연결 부품 ──
  {
    type: 'zener', name: '제너 다이오드', category: '기본 부품', prefix: 'D', defaultValue: '5.1V',
    desc: '거꾸로 연결하면 일정한 전압(예: 5.1V)을 넘지 않게 잡아 줍니다. 입력 보호나 간단한 기준 전압에 써요. 띠가 있는 쪽이 K입니다.',
    pinHelp: 'A = 애노드, K = 캐소드(띠 표시)',
    footprint: twoPinAxial('K', 'A', 10.16, 5.6, 2.8, true),
  },
  {
    type: 'crystal', name: '크리스털 (수정 진동자)', category: '기본 부품', prefix: 'Y', defaultValue: '16MHz',
    desc: 'IC에 정확한 박자(클럭)를 줍니다. 양쪽 핀을 각각 22pF 커패시터로 GND에 연결해요. 방향이 없습니다.',
    pinHelp: '1, 2 (방향 없음)',
    footprint: { name: 'Crystal_HC49-U', pads: inline(['1', '2'], 4.88, 1.5, 0.8), silk: rect(0, 0, 11, 4.6), w: 11.6, h: 5.2 },
  },
  {
    type: 'rgb_led', name: 'RGB LED (공통 캐소드)', category: '기본 부품', prefix: 'LED', defaultValue: '5mm RGB',
    desc: '빨강·초록·파랑을 섞어 여러 색을 내는 LED입니다. 색마다 저항을 따로 달아야 해요. 가장 긴 다리가 공통 K(-)입니다.',
    pinHelp: 'R, K(가장 긴 다리, 공통 -), G, B',
    footprint: { name: 'LED_RGB_D5.0mm', pads: inline(['R', 'K', 'G', 'B'], 2.54, 1.6, 0.8), silk: [{ kind: 'circle', x: 0, y: 0, r: 2.9 }, line(-1.8, -2.2, -1.8, 2.2)], w: 9.4, h: 6.4, pinLabels: true },
  },
  {
    type: 'lm317', name: '가변 레귤레이터', category: '전원', prefix: 'U', defaultValue: 'LM317',
    desc: '저항 2개로 출력 전압을 정하는 레귤레이터입니다 (1.25V~). Vout = 1.25 × (1 + R2/R1). 입력·출력에 커패시터를 달아 주세요.',
    pinHelp: 'ADJ = 조정, OUT = 출력, IN = 입력',
    footprint: to220(['ADJ', 'OUT', 'IN']),
  },
  {
    type: 'hc595', name: '시프트 레지스터', category: 'IC', prefix: 'U', defaultValue: '74HC595',
    desc: '아두이노 핀 3개로 출력 8개를 늘려 줍니다. LED 여러 개를 켤 때 좋아요. 출력마다 LED 저항을 달아 주세요.',
    pinHelp: 'SER 데이터, SRCLK 시프트 클럭, RCLK 래치, OE(GND에), SRCLR(VCC에), QA~QH 출력, QH\' 다음 칩으로',
    footprint: dip(['QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH', 'GND', "QH'", 'SRCLR', 'SRCLK', 'RCLK', 'OE', 'SER', 'QA', 'VCC']),
  },
  {
    type: 'uln2003', name: '달링턴 드라이버', category: 'IC', prefix: 'U', defaultValue: 'ULN2003A',
    desc: '작은 신호로 릴레이·스테핑 모터·부저처럼 전류가 큰 부하 7개를 켜 줍니다. 부하는 + 전원과 OUT 사이에 연결하고, 코일 부하면 COM을 + 전원에 이어요.',
    pinHelp: 'IN1~IN7 입력, OUT1~OUT7 출력(GND 쪽으로 당김), GND, COM(보호 다이오드 공통)',
    footprint: dip(['IN1', 'IN2', 'IN3', 'IN4', 'IN5', 'IN6', 'IN7', 'GND', 'COM', 'OUT7', 'OUT6', 'OUT5', 'OUT4', 'OUT3', 'OUT2', 'OUT1']),
  },
  {
    type: 'l293d', name: '모터 드라이버', category: 'IC', prefix: 'U', defaultValue: 'L293D',
    desc: 'DC 모터 2개를 앞뒤로 돌려 줍니다. VCC1은 5V 로직 전원, VCC2는 모터 전원이에요. GND 핀 4개는 모두 GND에 연결하세요.',
    pinHelp: 'EN1/EN2 켜기, IN1~IN4 방향 입력, OUT1~OUT4 모터, VCC1 로직 5V, VCC2 모터 전원, GND',
    footprint: dip(['EN1', 'IN1', 'OUT1', 'GND', 'GND', 'OUT2', 'IN2', 'VCC2', 'EN2', 'IN3', 'OUT3', 'GND', 'GND', 'OUT4', 'IN4', 'VCC1']),
  },
  {
    type: 'esp32_devkit', name: 'ESP32 개발 보드', category: '모듈', prefix: 'A', defaultValue: 'ESP32 DevKit V1 (30핀)',
    desc: 'Wi-Fi와 블루투스가 되는 작은 컴퓨터입니다. 3.3V로 동작하니 5V 신호를 바로 넣지 마세요. 핀 소켓(암 헤더)에 꽂아 써요. 30핀 DOIT DevKit V1 기준이에요.',
    pinHelp: 'D2~D35 GPIO, VP=GPIO36, VN=GPIO39 (입력 전용), TX2=GPIO17, RX2=GPIO16, TX0/RX0 (USB 시리얼), EN 리셋, VIN 5V 입력, 3V3, GND',
    footprint: (() => {
      const fp = module2('ESP32_DevKit_V1_30pin',
        ['EN', 'VP', 'VN', 'D34', 'D35', 'D32', 'D33', 'D25', 'D26', 'D27', 'D14', 'D12', 'D13', 'GND', 'VIN'],
        ['D23', 'D22', 'TX0', 'RX0', 'D21', 'D19', 'D18', 'D5', 'TX2', 'RX2', 'D4', 'D2', 'D15', 'GND', '3V3'],
        25.4, 28.4, 51.6, 4);
      fp.silk.push(line(-14.2, -15.5, 14.2, -15.5));
      fp.keepout = [{ x1: -14.2, y1: -25.8, x2: 14.2, y2: -15.5, reason: 'antenna' }];
      return fp;
    })(),
  },
  {
    type: 'pico', name: '라즈베리 파이 피코', category: '모듈', prefix: 'A', defaultValue: 'Raspberry Pi Pico',
    desc: 'MicroPython이나 C로 프로그래밍하는 작은 보드입니다. 3.3V로 동작해요. USB(VBUS 5V)나 VSYS로 전원을 넣고, 핀 소켓에 꽂아 써요.',
    pinHelp: 'GP0~GP22, GP26~GP28 (GP26~28은 아날로그 입력), VBUS 5V(USB), VSYS 전원 입력, 3V3 출력, 3V3_EN, RUN 리셋, ADC_VREF, AGND, GND',
    footprint: module2('RaspberryPi_Pico',
      ['GP0', 'GP1', 'GND', 'GP2', 'GP3', 'GP4', 'GP5', 'GND', 'GP6', 'GP7', 'GP8', 'GP9', 'GND', 'GP10', 'GP11', 'GP12', 'GP13', 'GND', 'GP14', 'GP15'],
      ['VBUS', 'VSYS', 'GND', '3V3_EN', '3V3', 'ADC_VREF', 'GP28', 'AGND', 'GP27', 'GP26', 'RUN', 'GP22', 'GND', 'GP21', 'GP20', 'GP19', 'GP18', 'GND', 'GP17', 'GP16'],
      17.78, 21.6, 51.6),
  },
  {
    type: 'dht22', name: '온습도 센서', category: '입력', prefix: 'U', defaultValue: 'DHT22',
    desc: '온도와 습도를 재는 센서입니다. DATA와 VCC 사이에 10kΩ 풀업 저항을 달아 주세요. 3번 핀(NC)은 연결하지 않아요. DHT11도 핀이 같아요.',
    pinHelp: 'VCC(1), DATA(2), NC(3, 연결 안 함), GND(4)',
    footprint: { name: 'DHT22_4pin', pads: inline(['VCC', 'DATA', 'NC', 'GND'], 2.54, 1.7, 1.0), silk: rect(0, 0, 15.5, 7.9), w: 16.1, h: 8.5, pinLabels: true },
  },
  {
    type: 'oled_i2c', name: 'OLED 화면 연결 (I2C)', category: '연결', prefix: 'J', defaultValue: '0.96" SSD1306',
    desc: '0.96인치 OLED 화면 모듈을 꽂는 4핀 소켓입니다. 모듈마다 GND와 VCC 순서가 바뀐 것이 있으니 모듈 뒷면 글씨를 꼭 확인하세요.',
    pinHelp: 'GND, VCC(3.3~5V), SCL(클럭), SDA(데이터) — 이 순서',
    footprint: namedHeader(['GND', 'VCC', 'SCL', 'SDA'], 'OLED_I2C_1x4'),
  },
  {
    type: 'hcsr04', name: '초음파 거리 센서 연결', category: '연결', prefix: 'J', defaultValue: 'HC-SR04',
    desc: 'HC-SR04 초음파 센서를 꽂는 4핀 소켓입니다. 5V로 동작하고, 3.3V 보드(ESP32·피코)에는 ECHO를 저항 분배로 낮춰서 연결해요.',
    pinHelp: 'VCC(5V), TRIG(보내기), ECHO(받기), GND',
    footprint: namedHeader(['VCC', 'TRIG', 'ECHO', 'GND'], 'HC-SR04_1x4'),
  },
  {
    type: 'servo', name: '서보 모터 연결', category: '연결', prefix: 'J', defaultValue: 'SG90',
    desc: '서보 모터 커넥터(3핀)를 꽂는 자리입니다. 갈색=GND, 빨강=VCC(5V), 주황=SIG(신호)예요. 서보가 여러 개면 전원을 넉넉히 주세요.',
    pinHelp: 'GND(갈색), VCC(빨강, 5V), SIG(주황, PWM 신호)',
    footprint: namedHeader(['GND', 'VCC', 'SIG'], 'Servo_1x3'),
  },
  {
    type: 'usb_power', name: 'USB-C 전원 모듈 연결', category: '전원', prefix: 'J', defaultValue: 'USB-C 5V',
    desc: 'USB-C 전원 보드(브레이크아웃)의 + / - 핀을 연결하는 자리입니다. 휴대폰 충전기로 5V를 쓸 수 있어요.',
    pinHelp: 'VBUS = 5V(+), GND = -',
    footprint: namedHeader(['VBUS', 'GND'], 'USB_C_Power_1x2'),
  },
  {
    type: 'terminal3', name: '나사 단자 3핀', category: '연결', prefix: 'J', defaultValue: '3P 5.08mm',
    desc: '전선을 나사로 고정하는 3핀 단자입니다. 모터, 릴레이 출력, 센서 선을 연결할 때 써요.',
    pinHelp: '1, 2, 3',
    footprint: { name: 'TerminalBlock_1x3_P5.08', pads: inline(['1', '2', '3'], 5.08, 2.4, 1.3), silk: rect(0, 0, 15.3, 7.6), w: 15.9, h: 8.2 },
  },
  // ── 실전 확장 부품 ──
  {
    type: 'dc_jack', name: 'DC 배럴잭 (5.5×2.1)', category: '전원', prefix: 'J', defaultValue: 'DC 12V',
    desc: '일반 원형 전원 어댑터(5.5×2.1mm, 센터 플러스)를 꽂는 소켓입니다. PJ-002A 표준 규격이에요.',
    pinHelp: 'VIN(중앙 +), GND(바깥 -), SW(플러그 감지 스위치, 미사용 시 비움)',
    footprint: {
      name: 'BarrelJack_PJ002A',
      pads: [
        { num: 1, pin: 'VIN', x: 0, y: -4.5, w: 2.6, h: 2.6, shape: 'rect', drill: 1.5 },
        { num: 2, pin: 'GND', x: 0, y: 1.5, w: 2.6, h: 2.6, shape: 'circle', drill: 1.5 },
        { num: 3, pin: 'SW', x: -4.7, y: -1.5, w: 2.4, h: 2.4, shape: 'circle', drill: 1.4 },
      ],
      silk: [...rect(0, 0, 9.0, 14.4), line(-4.5, 5.5, 4.5, 5.5)],
      w: 12.6,
      h: 15.0,
      pinLabels: true,
    },
  },
  {
    type: 'polyfuse', name: '복구형 퓨즈 (PTC)', category: '전원', prefix: 'F', defaultValue: '500mA',
    desc: '과전류가 흐르면 자동으로 차단되고, 식으면 다시 복구되는 안전 퓨즈입니다. 전원 입력 직후에 직렬로 달아 보드를 보호해요.',
    pinHelp: '1, 2 (방향 없음)',
    footprint: { name: 'Fuse_PTC_P5.08', pads: inline(['1', '2'], 5.08, 1.8, 0.9), silk: rect(0, 0, 6.6, 2.8), w: 7.4, h: 3.6 },
  },
  {
    type: 'buck_mod', name: 'DC-DC 벅 컨버터 모듈', category: '전원', prefix: 'U', defaultValue: 'LM2596/MP1584',
    desc: '높은 전압(12~24V)을 열 손실 적게 5V/3.3V로 낮춰주는 모듈 소켓입니다. 리니어 레귤레이터보다 큰 전류에 적합해요.',
    pinHelp: 'IN+, IN- (입력), OUT+, OUT- (강압 출력)',
    footprint: {
      name: 'BuckModule_4pin',
      pads: [
        { num: 1, pin: 'IN+', x: -16.5, y: -6.5, w: 2.6, h: 2.6, shape: 'rect', drill: 1.3 },
        { num: 2, pin: 'IN-', x: -16.5, y: 6.5, w: 2.6, h: 2.6, shape: 'circle', drill: 1.3 },
        { num: 3, pin: 'OUT+', x: 16.5, y: -6.5, w: 2.6, h: 2.6, shape: 'circle', drill: 1.3 },
        { num: 4, pin: 'OUT-', x: 16.5, y: 6.5, w: 2.6, h: 2.6, shape: 'circle', drill: 1.3 },
      ],
      silk: rect(0, 0, 38.0, 19.0),
      w: 39.0,
      h: 20.0,
      pinLabels: true,
    },
  },
  {
    type: 'relay_5v', name: '5V 릴레이 (SRD-05VDC)', category: '출력', prefix: 'K', defaultValue: 'SRD-05VDC',
    desc: '작은 제어 신호로 큰 전력 부하를 켜고 끄는 기계식 스위치입니다. 코일은 트랜지스터(NPN/ULN2003)로 구동하고, 코일 양단에 보호 다이오드(1N4007)를 역방향으로 달아 주세요.',
    pinHelp: 'COIL1/COIL2(코일), COM(공통), NO(평소 열림), NC(평소 닫힘)',
    footprint: {
      name: 'Relay_SPDT_SRD',
      pads: [
        { num: 1, pin: 'COIL1', x: -6.0, y: -6.0, w: 2.2, h: 2.2, shape: 'rect', drill: 1.2 },
        { num: 2, pin: 'COM', x: -6.0, y: 0, w: 2.2, h: 2.2, shape: 'circle', drill: 1.2 },
        { num: 3, pin: 'COIL2', x: -6.0, y: 6.0, w: 2.2, h: 2.2, shape: 'circle', drill: 1.2 },
        { num: 4, pin: 'NO', x: 6.2, y: 6.0, w: 2.2, h: 2.2, shape: 'circle', drill: 1.2 },
        { num: 5, pin: 'NC', x: 6.2, y: -6.0, w: 2.2, h: 2.2, shape: 'circle', drill: 1.2 },
      ],
      silk: [...rect(0, 0, 19.0, 15.5), line(-1.5, -7.75, -1.5, 7.75)],
      w: 19.6,
      h: 16.2,
      pinLabels: true,
    },
  },
  ...[2, 3, 4].map((n) => ({
    type: `jst_xh${n}`, name: `JST-XH ${n}핀 커넥터`, category: '연결', prefix: 'J', defaultValue: `XH-${n}P`,
    desc: `거꾸로 꽂히지 않는 잠금형 2.5mm 와이어 커넥터(${n}핀)입니다. 배터리·센서·팬 연결에 많이 써요.`,
    pinHelp: `1 ~ ${n} (상단 노치 기준으로 방향 확인)`,
    footprint: jstXh(n),
  })),
  {
    type: 'header2x4', name: '2열 핀 헤더 2×4 (8핀)', category: '연결', prefix: 'J', defaultValue: '2x4P',
    desc: 'NRF24L01 무선 모듈, ISP 프로그래머, SPI 확장 등에 쓰는 2열 8핀 헤더입니다.',
    pinHelp: '1~8 (윗줄 1,3,5,7 / 아랫줄 2,4,6,8)',
    footprint: header2x(4),
  },
  // ── v1.11 확장 부품 (22종: 총 74종) ──
  {
    type: 'inductor', name: '인덕터 (코일)', category: '기본 부품', prefix: 'L', defaultValue: '100uH',
    desc: '전류 변화를 부드럽게 만들고 노이즈 필터나 DC-DC 회로에 쓰이는 코일 부품입니다. 방향이 없습니다.',
    pinHelp: '1, 2 (방향 없음)',
    footprint: { ...twoPinAxial('1', '2', 10.16, 6.8, 3.0), name: 'L_Axial_P10.16' },
  },
  {
    type: 'schottky', name: '쇼트키 다이오드', category: '기본 부품', prefix: 'D', defaultValue: '1N5819',
    desc: '일반 다이오드보다 전압 강하(약 0.3V)가 작고 반응이 빨라 전원 역류 방지·스위칭 회로에 좋아요. 띠 쪽이 K입니다.',
    pinHelp: 'A = 애노드, K = 캐소드(띠 표시)',
    footprint: { ...twoPinAxial('K', 'A', 10.16, 5.6, 2.8, true), name: 'D_Schottky_P10.16' },
  },
  {
    type: 'led_3mm', name: 'LED (3mm 소형)', category: '기본 부품', prefix: 'LED', defaultValue: '초록',
    desc: '공간을 적게 차지하는 3mm 상태 표시용 LED입니다. 반드시 직렬 저항과 함께 연결하세요.',
    pinHelp: 'A = 애노드(+, 긴 다리), K = 캐소드(-, 짧은 다리)',
    footprint: {
      name: 'LED_D3.0mm',
      pads: inline(['K', 'A'], 2.54, 1.6, 0.8),
      silk: [
        { kind: 'circle', x: 0, y: 0, r: 2.0 },
        line(-1.6, -1.1, -1.6, 1.1),
        line(2.2, -1.6, 2.8, -1.6),
        line(2.5, -1.9, 2.5, -1.3),
      ],
      w: 6.8,
      h: 5.4,
    },
  },
  {
    type: 'pmos_power', name: 'P-MOSFET (전력용)', category: '반도체', prefix: 'Q', defaultValue: 'IRF9540',
    desc: '전원(+) 쪽(하이사이드)을 스위칭하거나 역전압 보호 회로에 쓰는 전력용 P채널 MOSFET입니다.',
    pinHelp: 'G = 게이트, D = 드레인(부하 쪽), S = 소스(+ 전원 쪽)',
    footprint: to220(['G', 'D', 'S']),
  },
  {
    type: 'optocoupler', name: '포토커플러 (절연)', category: '반도체', prefix: 'U', defaultValue: 'PC817',
    desc: '내부 LED와 포토트랜지스터로 두 회로를 전기적으로 안전하게 분리(절연)해 신호를 전달합니다.',
    pinHelp: '1 A(LED +), 2 K(LED -), 3 E(출력 이미터), 4 C(출력 컬렉터)',
    footprint: { ...dip(['A', 'K', 'E', 'C']), name: 'DIP-4_Optocoupler' },
  },
  {
    type: 'bridge_rect', name: '브리지 정류기', category: '반도체', prefix: 'D', defaultValue: 'W04G',
    desc: '교류(AC)나 극성 구분 없는 입력을 일정한 직류(+/-)로 바꿔 주는 4핀 정류 다이오드 패키지입니다.',
    pinHelp: 'AC1, AC2(교류 입력), +(직류 출력 +), -(직류 출력 -)',
    footprint: {
      name: 'Bridge_WOB',
      pads: [
        { num: 1, pin: '+', x: -2.54, y: -2.54, w: 2.0, h: 2.0, shape: 'rect', drill: 1.0 },
        { num: 2, pin: 'AC1', x: 2.54, y: -2.54, w: 2.0, h: 2.0, shape: 'circle', drill: 1.0 },
        { num: 3, pin: '-', x: 2.54, y: 2.54, w: 2.0, h: 2.0, shape: 'circle', drill: 1.0 },
        { num: 4, pin: 'AC2', x: -2.54, y: 2.54, w: 2.0, h: 2.0, shape: 'circle', drill: 1.0 },
      ],
      silk: [{ kind: 'circle', x: 0, y: 0, r: 4.3 }],
      w: 9.6,
      h: 9.6,
      pinLabels: true,
    },
  },
  {
    type: 'battery_cr2032', name: '코인 배터리 홀더 (CR2032)', category: '전원', prefix: 'BT', defaultValue: '3V CR2032',
    desc: '3V CR2032 동전 전지를 꽂는 스루홀 홀더입니다. 저전력 센서·시계·소형 LED 보드에 적합해요.',
    pinHelp: '+ = 배터리 양극(3V), - = 배터리 음극(GND)',
    footprint: {
      name: 'BatteryHolder_CR2032',
      pads: [
        { num: 1, pin: '+', x: -10.0, y: 0, w: 2.8, h: 2.8, shape: 'rect', drill: 1.4 },
        { num: 2, pin: '-', x: 10.0, y: 0, w: 2.8, h: 2.8, shape: 'circle', drill: 1.4 },
      ],
      silk: [{ kind: 'circle', x: 0, y: 0, r: 10.5 }, line(-11.4, -3.5, -10.2, -3.5), line(-10.8, -4.1, -10.8, -2.9)],
      w: 24.4,
      h: 22.0,
      pinLabels: true,
    },
  },
  {
    type: 'tp4056_mod', name: '리튬 충전 모듈 (TP4056)', category: '전원', prefix: 'U', defaultValue: 'TP4056 1A',
    desc: 'USB-C로 3.7V 리튬이온(18650/Li-Po) 배터리를 안전하게 충전하고 보호 출력까지 제공하는 모듈입니다.',
    pinHelp: 'IN+/IN-(5V 입력), B+/B-(배터리), OUT+/OUT-(보호된 부하 출력)',
    footprint: {
      name: 'TP4056_Module_6pin',
      pads: [
        { num: 1, pin: 'IN+', x: -11.43, y: -5.08, w: 2.0, h: 2.0, shape: 'rect', drill: 1.1 },
        { num: 2, pin: 'IN-', x: -11.43, y: 5.08, w: 2.0, h: 2.0, shape: 'circle', drill: 1.1 },
        { num: 3, pin: 'OUT+', x: 11.43, y: -6.35, w: 2.0, h: 2.0, shape: 'circle', drill: 1.1 },
        { num: 4, pin: 'B+', x: 11.43, y: -2.54, w: 2.0, h: 2.0, shape: 'circle', drill: 1.1 },
        { num: 5, pin: 'B-', x: 11.43, y: 2.54, w: 2.0, h: 2.0, shape: 'circle', drill: 1.1 },
        { num: 6, pin: 'OUT-', x: 11.43, y: 6.35, w: 2.0, h: 2.0, shape: 'circle', drill: 1.1 },
      ],
      silk: [...rect(0, 0, 26.0, 17.0), ...rect(-10.0, 0, 6.0, 8.8)],
      w: 27.0,
      h: 18.0,
      pinLabels: true,
    },
  },
  {
    type: 'boost_mod', name: 'DC-DC 부스트 모듈 (승압)', category: '전원', prefix: 'U', defaultValue: 'MT3608',
    desc: '3.7V 배터리나 5V 전원을 5V·9V·12V 등 더 높은 전압으로 올려 주는 승압 컨버터 모듈 소켓입니다.',
    pinHelp: 'IN+, IN-(입력), OUT+, OUT-(승압 출력)',
    footprint: {
      name: 'BoostModule_MT3608',
      pads: [
        { num: 1, pin: 'IN+', x: -13.5, y: -5.5, w: 2.4, h: 2.4, shape: 'rect', drill: 1.2 },
        { num: 2, pin: 'IN-', x: -13.5, y: 5.5, w: 2.4, h: 2.4, shape: 'circle', drill: 1.2 },
        { num: 3, pin: 'OUT+', x: 13.5, y: -5.5, w: 2.4, h: 2.4, shape: 'circle', drill: 1.2 },
        { num: 4, pin: 'OUT-', x: 13.5, y: 5.5, w: 2.4, h: 2.4, shape: 'circle', drill: 1.2 },
      ],
      silk: rect(0, 0, 31.0, 16.0),
      w: 32.0,
      h: 17.0,
      pinLabels: true,
    },
  },
  {
    type: 'attiny85', name: 'ATtiny85 마이크로컨트롤러', category: 'IC', prefix: 'U', defaultValue: 'ATtiny85',
    desc: '8핀짜리 초소형 아두이노 호환 MCU입니다. 간단한 LED 제어·타이머·센서 보드를 아주 작게 만들 수 있어요.',
    pinHelp: '1 PB5(RST), 2 PB3, 3 PB4, 4 GND, 5 PB0(SDA), 6 PB1, 7 PB2(SCL), 8 VCC',
    footprint: dip(['PB5', 'PB3', 'PB4', 'GND', 'PB0', 'PB1', 'PB2', 'VCC']),
  },
  {
    type: 'atmega328p', name: 'ATmega328P (DIP-28)', category: 'IC', prefix: 'U', defaultValue: 'ATmega328P',
    desc: '아두이노 우노·나노의 핵심 칩을 보드에 직접 올리는 28핀 DIP MCU입니다. 16MHz 크리스털과 100nF 커패시터를 함께 달아 주세요.',
    pinHelp: 'PC6(RST), PD0~PD7, PB0~PB7(PB6/7=크리스털), PC0~PC5(A0~A5), VCC, AVCC, AREF, GND',
    footprint: dip([
      'PC6', 'PD0', 'PD1', 'PD2', 'PD3', 'PD4', 'VCC', 'GND', 'PB6', 'PB7', 'PD5', 'PD6', 'PD7', 'PB0',
      'PB1', 'PB2', 'PB3', 'PB4', 'PB5', 'AVCC', 'AREF', 'GND', 'PC0', 'PC1', 'PC2', 'PC3', 'PC4', 'PC5',
    ]),
  },
  {
    type: 'lm386', name: '오디오 앰프 IC', category: 'IC', prefix: 'U', defaultValue: 'LM386',
    desc: '작은 소리 신호를 키워 8Ω 스피커를 바로 울려 주는 저전압 오디오 증폭기입니다.',
    pinHelp: '1 GAIN1, 2 IN-, 3 IN+, 4 GND, 5 OUT(출력 커패시터 경유), 6 VCC, 7 BYP, 8 GAIN8',
    footprint: dip(['GAIN1', 'IN-', 'IN+', 'GND', 'OUT', 'VCC', 'BYP', 'GAIN8']),
  },
  {
    type: 'pcf8574', name: 'I2C GPIO 확장 IC', category: 'IC', prefix: 'U', defaultValue: 'PCF8574',
    desc: 'I2C 두 선(SDA/SCL)만으로 입출력 핀 8개(P0~P7)를 늘려 주는 확장 칩입니다. A0~A2로 주소를 정해요.',
    pinHelp: 'A0~A2(주소), P0~P7(8비트 I/O), INT(인터럽트), SCL, SDA, VCC, GND',
    footprint: dip(['A0', 'A1', 'A2', 'P0', 'P1', 'P2', 'P3', 'GND', 'P4', 'P5', 'P6', 'P7', 'INT', 'SCL', 'SDA', 'VCC']),
  },
  {
    type: 'd1_mini', name: 'Wemos D1 Mini (ESP8266)', category: '모듈', prefix: 'A', defaultValue: 'D1 Mini',
    desc: '작고 저렴한 Wi-Fi 개발 보드입니다. GPIO는 3.3V 전용이며, 5V 핀이나 USB로 전원을 공급해요.',
    pinHelp: 'D0~D8(3.3V GPIO, D1=SCL, D2=SDA), A0(아날로그), TX/RX, RST, 3V3, 5V, GND',
    footprint: (() => {
      const fp = module2('Wemos_D1_Mini',
        ['RST', 'A0', 'D0', 'D5', 'D6', 'D7', 'D8', '3V3'],
        ['TX', 'RX', 'D1', 'D2', 'D3', 'D4', 'GND', '5V'],
        22.86, 25.6, 34.2, 4.5);
      fp.silk.push(line(-12.8, -9.5, 12.8, -9.5));
      fp.keepout = [{ x1: -12.8, y1: -17.1, x2: 12.8, y2: -9.5, reason: 'antenna' }];
      return fp;
    })(),
  },
  {
    type: 'xiao_esp32c3', name: 'Seeed XIAO ESP32-C3', category: '모듈', prefix: 'A', defaultValue: 'XIAO ESP32C3',
    desc: '엄지손톱 크기의 초소형 USB-C Wi-Fi/BLE 개발 보드입니다. 3.3V 로직으로 동작하고 14핀 소켓에 꽂아 써요.',
    pinHelp: 'D0~D10(D4=SDA, D5=SCL, D6=TX, D7=RX), 3V3, GND, 5V',
    footprint: module2('Seeed_XIAO',
      ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6'],
      ['5V', 'GND', '3V3', 'D10', 'D9', 'D8', 'D7'],
      15.24, 18.0, 21.0),
  },
  {
    type: 'rotary_enc', name: '로터리 엔코더 (EC11)', category: '입력', prefix: 'SW', defaultValue: 'EC11',
    desc: '무한 회전 노브와 누름 버튼이 합쳐진 입력 부품입니다. 볼륨 조절, 메뉴 탐색, 값 설정에 많이 써요.',
    pinHelp: 'CLK/DT(회전 신호), GND(가운데 공통), SW1/SW2(누름 스위치)',
    footprint: {
      name: 'RotaryEncoder_EC11',
      pads: [
        { num: 1, pin: 'CLK', x: -2.5, y: 6.2, w: 1.8, h: 1.8, shape: 'rect', drill: 1.0 },
        { num: 2, pin: 'GND', x: 0, y: 6.2, w: 1.8, h: 1.8, shape: 'circle', drill: 1.0 },
        { num: 3, pin: 'DT', x: 2.5, y: 6.2, w: 1.8, h: 1.8, shape: 'circle', drill: 1.0 },
        { num: 4, pin: 'SW1', x: -2.5, y: -6.2, w: 1.8, h: 1.8, shape: 'circle', drill: 1.0 },
        { num: 5, pin: 'SW2', x: 2.5, y: -6.2, w: 1.8, h: 1.8, shape: 'circle', drill: 1.0 },
      ],
      silk: [...rect(0, 0, 12.0, 12.0), { kind: 'circle', x: 0, y: 0, r: 3.2 }],
      w: 13.4,
      h: 15.4,
      pinLabels: true,
    },
  },
  {
    type: 'dip_sw4', name: '4핀 DIP 스위치', category: '입력', prefix: 'SW', defaultValue: '4P DIP',
    desc: '보드 위에서 모드나 I2C 주소를 손으로 ON/OFF 설정하는 4채널 초소형 스위치 묶음입니다.',
    pinHelp: '1A-1B, 2A-2B, 3A-3B, 4A-4B (각 스위치 양단)',
    footprint: { ...dip(['1A', '2A', '3A', '4A', '4B', '3B', '2B', '1B']), name: 'SW_DIP_x4' },
  },
  {
    type: 'bme280', name: '온습도·기압 센서 (BME280)', category: '입력', prefix: 'U', defaultValue: 'BME280 I2C',
    desc: '온도·습도·기압을 정밀하게 측정하는 3.3V I2C 센서 모듈 소켓입니다. I2C 풀업 저항을 함께 확인하세요.',
    pinHelp: 'VCC(3.3V), GND, SCL(클럭), SDA(데이터)',
    footprint: namedHeader(['VCC', 'GND', 'SCL', 'SDA'], 'BME280_I2C_1x4'),
  },
  {
    type: 'mpu6050', name: '자이로·가속도 센서 (MPU6050)', category: '입력', prefix: 'U', defaultValue: 'MPU6050',
    desc: '기울기·움직임·진동을 감지하는 6축 IMU 모듈(GY-521) 소켓입니다. I2C로 연결해 드론·로봇·제스처에 써요.',
    pinHelp: 'VCC, GND, SCL, SDA, XDA, XCL, AD0(주소 선택), INT',
    footprint: namedHeader(['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT'], 'MPU6050_1x8'),
  },
  {
    type: 'seg7', name: '7세그먼트 LED (1자리)', category: '출력', prefix: 'DSP', defaultValue: '0.56" CC',
    desc: '숫자 0~9를 표시하는 1자리 7세그먼트 LED입니다(표준 5161AS 공통 캐소드). 각 세그먼트(A~G, DP)에 저항을 달아 주세요.',
    pinHelp: 'A~G(각 획), DP(소수점), COM(공통 캐소드 GND, 3번·8번 내부 연결)',
    footprint: { ...dip(['E', 'D', 'COM', 'C', 'DP', 'B', 'A', 'COM', 'F', 'G'], 15.24), name: 'Display_7Seg_1Digit', pinLabels: true },
  },
  {
    type: 'ws2812_hdr', name: '네오픽셀 LED 연결 (WS2812B)', category: '출력', prefix: 'J', defaultValue: 'WS2812B 3P',
    desc: '주소 지정 풀컬러 LED 스트립(WS2812B / NeoPixel)을 연결하는 3핀 헤더입니다. DIN에 330Ω 저항, 5V에 대용량 커패시터를 권장해요.',
    pinHelp: '5V(전원 +), DIN(데이터 신호), GND',
    footprint: namedHeader(['5V', 'DIN', 'GND'], 'WS2812B_1x3'),
  },
  {
    type: 'audio_jack', name: '3.5mm 오디오 잭 (TRS)', category: '연결', prefix: 'J', defaultValue: 'PJ-320A',
    desc: '이어폰·스피커·오디오 입력 케이블을 꽂는 3.5mm 스테레오 잭입니다.',
    pinHelp: 'SLEEVE(접지 GND), RING(오른쪽 R), TIP(왼쪽 L / 모노)',
    footprint: {
      name: 'AudioJack_3.5mm_TRS',
      pads: [
        { num: 1, pin: 'SLEEVE', x: 0, y: -4.5, w: 2.0, h: 2.0, shape: 'rect', drill: 1.2 },
        { num: 2, pin: 'RING', x: -3.5, y: 2.5, w: 2.0, h: 2.0, shape: 'circle', drill: 1.2 },
        { num: 3, pin: 'TIP', x: 3.5, y: 2.5, w: 2.0, h: 2.0, shape: 'circle', drill: 1.2 },
      ],
      silk: [...rect(0, 0, 10.0, 12.0), line(-3.2, -6.0, 3.2, -6.0)],
      w: 11.4,
      h: 13.4,
      pinLabels: true,
    },
  },
  ...EXTRA_PARTS,
];

export const LIBRARY: Record<string, PartDef> = Object.fromEntries(defs.map((d) => [d.type, d]));
export const LIBRARY_LIST = defs;

export function getDef(type: string): PartDef | undefined {
  return LIBRARY[type];
}

/** 부품의 회전/위치를 적용한 패드 절대 좌표 */
export function rotatePoint(x: number, y: number, rot: number): [number, number] {
  switch (((rot % 360) + 360) % 360) {
    case 90: return [-y, x];
    case 180: return [-x, -y];
    case 270: return [y, -x];
    default: return [x, y];
  }
}

export interface PlacedPad extends Pad {
  ref: string;
  ax: number;
  ay: number;
  aw: number;
  ah: number;
}

export function placedPads(part: Part): PlacedPad[] {
  const def = getDef(part.type);
  if (!def) return [];
  const swap = part.rot % 180 !== 0;
  return def.footprint.pads.map((p) => {
    const [dx, dy] = rotatePoint(p.x, p.y, part.rot);
    return { ...p, ref: part.ref, ax: part.x + dx, ay: part.y + dy, aw: swap ? p.h : p.w, ah: swap ? p.w : p.h };
  });
}

/** 부품 점유 영역 (절대 좌표 사각형) */
export function partBox(part: Part): { x1: number; y1: number; x2: number; y2: number } {
  const def = getDef(part.type);
  const fw = def?.footprint.w ?? 4, fh = def?.footprint.h ?? 4;
  const swap = part.rot % 180 !== 0;
  const w = swap ? fh : fw, h = swap ? fw : fh;
  return { x1: part.x - w / 2, y1: part.y - h / 2, x2: part.x + w / 2, y2: part.y + h / 2 };
}

/** "R1.2", "U1.VCC", "U1.8" 같은 핀 참조를 해당 패드들로 변환 */
export function resolvePin(parts: Part[], pinRef: string): PlacedPad[] {
  const dot = pinRef.lastIndexOf('.');
  if (dot < 0) return [];
  const ref = pinRef.slice(0, dot).trim();
  const pin = pinRef.slice(dot + 1).trim();
  const part = parts.find((p) => p.ref.toLowerCase() === ref.toLowerCase());
  if (!part) return [];
  const pads = placedPads(part);
  const byName = pads.filter((p) => p.pin.toLowerCase() === pin.toLowerCase());
  if (byName.length) return byName;
  const num = Number(pin);
  if (Number.isInteger(num)) {
    const pad = pads.find((p) => p.num === num);
    if (pad) return pads.filter((p) => p.pin === pad.pin);
  }
  return [];
}

export function nextRef(parts: Part[], prefix: string): string {
  let i = 1;
  const used = new Set(parts.map((p) => p.ref));
  while (used.has(`${prefix}${i}`)) i++;
  return `${prefix}${i}`;
}

/** AI 시스템 프롬프트에 넣을 라이브러리 요약 */
export function librarySummary(): string {
  return defs
    .map((d) => {
      const pins = [...new Set(d.footprint.pads.map((p) => p.pin))].join(', ');
      return `- ${d.type}: ${d.name} (기본값 ${d.defaultValue}) — 핀: ${pins}`;
    })
    .join('\n');
}
