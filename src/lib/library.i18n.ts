// 부품 라이브러리의 영어 이름·설명
import { getLang } from '../i18n';
import type { PartDef } from './library';

const CATS: Record<string, string> = {
  '기본 부품': 'Basic parts',
  '반도체': 'Semiconductors',
  '전원': 'Power',
  IC: 'ICs',
  '모듈': 'Modules',
  '연결': 'Connectors',
  '입력': 'Input',
  '출력': 'Output',
};

type En = { name: string; desc: string; pinHelp?: string; value?: string };

const EN: Record<string, En> = {
  resistor: { name: 'Resistor', desc: 'Limits current. Use it to protect an LED or divide a voltage. It has no direction, so it can go in either way.', pinHelp: '1, 2 (no direction)' },
  capacitor: { name: 'Ceramic capacitor', desc: 'Stores a little charge and releases it. A 100nF next to an IC power pin reduces noise. No direction.', pinHelp: '1, 2 (no direction)' },
  capacitor_pol: { name: 'Electrolytic capacitor', desc: 'A large capacitor that smooths the power supply. It has polarity (+/-), so mind the direction! The longer leg is +.', pinHelp: '+ (long leg), - (short leg, striped side)' },
  led: { name: 'LED (5mm)', desc: 'A diode that emits light. Always use it with a resistor or it will burn out. The longer leg is A (+), the shorter is K (-).', pinHelp: 'A = anode (+, long leg), K = cathode (-, short leg)', value: 'Red' },
  diode: { name: 'Diode', desc: 'Lets current flow in only one direction. Protects the circuit if power is connected backwards. The banded side is K.', pinHelp: 'A = anode, K = cathode (band)' },
  npn: { name: 'NPN transistor', desc: 'A switch that turns a large current on and off with a small signal. Use it to drive motors or many LEDs from an Arduino.', pinHelp: 'E = emitter (to GND), B = base (control, through a resistor), C = collector (to the load)' },
  pnp: { name: 'PNP transistor', desc: 'Works the opposite way to an NPN. Used to switch the positive (+) side.', pinHelp: 'E = emitter (to +), B = base, C = collector' },
  nmos: { name: 'N-MOSFET (small)', desc: 'A voltage-controlled switch. Put a voltage on the gate (G) and D-S connects.', pinHelp: 'S = source (GND), G = gate (control), D = drain (load)' },
  nmos_power: { name: 'N-MOSFET (power)', desc: 'A switch for large currents such as motors or LED strips. Can be driven directly by 5V logic.', pinHelp: 'G = gate, D = drain, S = source' },
  regulator_5v: { name: '5V regulator', desc: 'Turns a 7–12V input into a steady 5V. Add capacitors on the input and output.', pinHelp: 'IN = input, GND = ground, OUT = 5V output' },
  regulator_3v3: { name: '3.3V regulator', desc: 'Turns 5V (etc.) into 3.3V for an ESP32 or sensors. Needs a 10uF capacitor on the output.', pinHelp: 'GND = ground, OUT = 3.3V output, IN = input' },
  power_in: { name: 'Power terminal', desc: 'A screw terminal for the power input. Connect battery or adapter wires here.', pinHelp: '+ = positive, - = GND', value: '5V input' },
  ne555: { name: '555 timer', desc: 'A famous IC for blinking (oscillating) and timing. Two resistors and one capacitor make an LED blink.', pinHelp: '1 GND, 2 TRIG, 3 OUT, 4 RESET, 5 CTRL, 6 THR, 7 DIS, 8 VCC' },
  lm358: { name: 'Op-amp', desc: 'Amplifies small signals or compares two voltages. Contains two amplifiers.', pinHelp: '1 OUT1, 2 IN1-, 3 IN1+, 4 GND, 5 IN2+, 6 IN2-, 7 OUT2, 8 VCC' },
  arduino_nano: { name: 'Arduino Nano', desc: 'A small programmable computer. Plug it into header sockets. USB gives it power and code.', pinHelp: 'D0–D13 digital, A0–A7 analog, 5V, 3V3, VIN, GND, RST, AREF' },
  button: { name: 'Push button', desc: 'Connects only while pressed. It has 4 legs, but they are connected in pairs inside.', pinHelp: '1, 2 (pressing connects 1-2)', value: '6mm tactile' },
  switch: { name: 'Slide switch', desc: 'Slide to turn on and off. Often used as a power switch.', pinHelp: 'A, COM (middle), B — COM connects to A or B' },
  potentiometer: { name: 'Potentiometer', desc: 'Turn the knob to change resistance. Used for brightness or volume; the middle pin (W) gives the voltage.', pinHelp: '1, W (middle, wiper), 3' },
  ldr: { name: 'Light sensor (LDR)', desc: 'Its resistance drops in bright light. Use it with a resistor as a voltage divider.', pinHelp: '1, 2 (no direction)' },
  zener: { name: 'Zener diode', desc: 'Connected in reverse, it holds the voltage at a set level (e.g. 5.1V). Used for input protection or a simple reference. The banded side is K.', pinHelp: 'A = anode, K = cathode (band)' },
  crystal: { name: 'Crystal', desc: 'Gives an IC an accurate clock. Connect each pin to GND through a 22pF capacitor. No direction.', pinHelp: '1, 2 (no direction)' },
  rgb_led: { name: 'RGB LED (common cathode)', desc: 'Mixes red, green and blue into many colors. Each color needs its own resistor. The longest leg is the common K (-).', pinHelp: 'R, K (longest leg, common -), G, B' },
  lm317: { name: 'Adjustable regulator', desc: 'Two resistors set the output voltage (from 1.25V). Vout = 1.25 × (1 + R2/R1). Add capacitors on the input and output.', pinHelp: 'ADJ = adjust, OUT = output, IN = input' },
  hc595: { name: 'Shift register', desc: 'Turns 3 Arduino pins into 8 outputs. Great for many LEDs. Give each output its own LED resistor.', pinHelp: "SER data, SRCLK shift clock, RCLK latch, OE (to GND), SRCLR (to VCC), QA–QH outputs, QH' to the next chip" },
  uln2003: { name: 'Darlington driver', desc: 'Lets small signals switch 7 high-current loads such as relays, stepper motors or buzzers. Connect each load between + and OUT; for coils, tie COM to +.', pinHelp: 'IN1–IN7 inputs, OUT1–OUT7 outputs (pull to GND), GND, COM (protection diode common)' },
  l293d: { name: 'Motor driver', desc: 'Drives two DC motors forward and backward. VCC1 is 5V logic power, VCC2 is motor power. Connect all four GND pins to GND.', pinHelp: 'EN1/EN2 enable, IN1–IN4 direction, OUT1–OUT4 motors, VCC1 logic 5V, VCC2 motor power, GND' },
  esp32_devkit: { name: 'ESP32 dev board', desc: 'A small computer with Wi-Fi and Bluetooth. It runs at 3.3V, so do not feed it 5V signals directly. Plug it into female headers. Based on the 30-pin DOIT DevKit V1.', pinHelp: 'D2–D35 GPIO, VP=GPIO36, VN=GPIO39 (input only), TX2=GPIO17, RX2=GPIO16, TX0/RX0 (USB serial), EN reset, VIN 5V in, 3V3, GND', value: 'ESP32 DevKit V1 (30-pin)' },
  pico: { name: 'Raspberry Pi Pico', desc: 'A small board you program in MicroPython or C. Runs at 3.3V. Power it from USB (VBUS 5V) or VSYS, and plug it into female headers.', pinHelp: 'GP0–GP22, GP26–GP28 (GP26–28 are analog inputs), VBUS 5V (USB), VSYS power in, 3V3 out, 3V3_EN, RUN reset, ADC_VREF, AGND, GND' },
  dht22: { name: 'Temperature & humidity sensor', desc: 'Measures temperature and humidity. Put a 10kΩ pull-up between DATA and VCC. Pin 3 (NC) is not connected. A DHT11 has the same pins.', pinHelp: 'VCC (1), DATA (2), NC (3, leave open), GND (4)' },
  oled_i2c: { name: 'OLED display socket (I2C)', desc: 'A 4-pin socket for a 0.96" OLED module. Some modules swap GND and VCC, so check the labels on the back of yours.', pinHelp: 'GND, VCC (3.3–5V), SCL (clock), SDA (data) — in this order' },
  hcsr04: { name: 'Ultrasonic distance sensor socket', desc: 'A 4-pin socket for an HC-SR04. It runs on 5V; with a 3.3V board (ESP32, Pico) bring ECHO down through a resistor divider.', pinHelp: 'VCC (5V), TRIG (send), ECHO (receive), GND' },
  servo: { name: 'Servo connector', desc: 'Where a servo plug (3 pins) goes. Brown = GND, red = VCC (5V), orange = SIG. With several servos, give them plenty of power.', pinHelp: 'GND (brown), VCC (red, 5V), SIG (orange, PWM)' },
  usb_power: { name: 'USB-C power module', desc: 'Connects the + / - pins of a USB-C power breakout so you can use a phone charger for 5V.', pinHelp: 'VBUS = 5V (+), GND = -', value: 'USB-C 5V' },
  terminal3: { name: '3-pin screw terminal', desc: 'A 3-pin terminal that clamps wires with screws. For motors, relay outputs or sensor wires.', pinHelp: '1, 2, 3' },
  buzzer: { name: 'Buzzer', desc: 'Makes sound. An active buzzer beeps as soon as it gets power. It has +/- polarity.', pinHelp: '+ (long leg), -', value: 'Active 5V' },
  dc_jack: { name: 'DC barrel jack (5.5×2.1)', desc: 'Standard round DC power socket (5.5×2.1mm, center positive, PJ-002A).', pinHelp: 'VIN (center +), GND (sleeve -), SW (plug detect switch, optional)' },
  polyfuse: { name: 'Resettable fuse (PTC)', desc: 'Trips on overcurrent and resets once cool. Place in series with power input to protect the board.', pinHelp: '1, 2 (no direction)' },
  buck_mod: { name: 'DC-DC buck module', desc: 'Step-down converter module (LM2596/MP1584) for efficient 12–24V to 5V/3.3V conversion at higher currents.', pinHelp: 'IN+, IN- (input), OUT+, OUT- (regulated output)' },
  relay_5v: { name: '5V relay (SRD-05VDC)', desc: 'Electromechanical switch for high-power loads. Drive the coil via a transistor/ULN2003 and add a reverse flyback diode (1N4007) across COIL1–COIL2.', pinHelp: 'COIL1/COIL2 (coil), COM (common), NO (normally open), NC (normally closed)' },
  header2x4: { name: '2×4 pin header (8-pin)', desc: 'Dual-row 8-pin header for NRF24L01 modules, ISP programmers, or SPI expansion.', pinHelp: '1–8 (top 1,3,5,7 / bottom 2,4,6,8)' },
  inductor: { name: 'Inductor (coil)', desc: 'Smooths current changes for noise filters and DC-DC circuits. No polarity.', pinHelp: '1, 2 (no direction)' },
  schottky: { name: 'Schottky diode', desc: 'Fast diode with low forward drop (~0.3V), great for reverse-polarity protection and switching circuits. Banded side is K.', pinHelp: 'A = anode, K = cathode (band)' },
  led_3mm: { name: 'LED (3mm compact)', desc: 'Compact 3mm indicator LED. Always use a series current-limiting resistor.', pinHelp: 'A = anode (+, long leg), K = cathode (-, short leg)', value: 'Green' },
  pmos_power: { name: 'P-MOSFET (power)', desc: 'Power P-channel MOSFET for high-side (+) power switching and reverse-polarity protection.', pinHelp: 'G = gate, D = drain (load), S = source (+ rail)' },
  optocoupler: { name: 'Optocoupler (isolated)', desc: 'Electrically isolates two circuits using an internal LED and phototransistor for safe signal transfer.', pinHelp: '1 A (LED +), 2 K (LED -), 3 E (emitter), 4 C (collector)' },
  bridge_rect: { name: 'Bridge rectifier', desc: '4-pin full-wave rectifier that converts AC or non-polarized input into DC (+/-).', pinHelp: 'AC1, AC2 (AC input), + (DC +), - (DC -)' },
  battery_cr2032: { name: 'Coin cell holder (CR2032)', desc: 'Through-hole 3V CR2032 coin battery holder for compact low-power boards.', pinHelp: '+ = battery positive (3V), - = negative (GND)' },
  tp4056_mod: { name: 'Li-Ion charger module (TP4056)', desc: 'USB-C 1A charger & protection module for 3.7V Li-Ion / Li-Po batteries (18650, etc.).', pinHelp: 'IN+/IN- (5V in), B+/B- (battery), OUT+/OUT- (protected load output)' },
  boost_mod: { name: 'DC-DC boost module (step-up)', desc: 'Step-up converter module (MT3608) that boosts 3.7V/5V input to 5V–12V+.', pinHelp: 'IN+, IN- (input), OUT+, OUT- (boosted output)' },
  attiny85: { name: 'ATtiny85 microcontroller', desc: 'Tiny 8-pin Arduino-compatible MCU for ultra-compact timers, LED controllers, and sensors.', pinHelp: '1 PB5(RST), 2 PB3, 3 PB4, 4 GND, 5 PB0(SDA), 6 PB1, 7 PB2(SCL), 8 VCC' },
  atmega328p: { name: 'ATmega328P (DIP-28)', desc: 'Standalone Arduino Uno/Nano 28-pin DIP MCU. Pair with a 16MHz crystal and 100nF decoupling capacitors.', pinHelp: 'PC6(RST), PD0–PD7, PB0–PB7 (PB6/7 crystal), PC0–PC5 (A0–A5), VCC, AVCC, AREF, GND' },
  lm386: { name: 'Audio amplifier IC', desc: 'Low-voltage audio amp that drives an 8Ω speaker directly from small signals.', pinHelp: '1 GAIN1, 2 IN-, 3 IN+, 4 GND, 5 OUT (via coupling cap), 6 VCC, 7 BYP, 8 GAIN8' },
  pcf8574: { name: 'I2C GPIO expander IC', desc: 'Adds 8 extra digital I/O pins (P0–P7) over just two I2C lines (SDA/SCL). Set address with A0–A2.', pinHelp: 'A0–A2 (address), P0–P7 (8-bit I/O), INT, SCL, SDA, VCC, GND' },
  d1_mini: { name: 'Wemos D1 Mini (ESP8266)', desc: 'Compact Wi-Fi dev board. GPIOs are 3.3V only; power via 5V pin or USB.', pinHelp: 'D0–D8 (3.3V GPIO, D1=SCL, D2=SDA), A0 (analog), TX/RX, RST, 3V3, 5V, GND' },
  xiao_esp32c3: { name: 'Seeed XIAO ESP32-C3', desc: 'Thumb-sized USB-C Wi-Fi/BLE dev board with 3.3V logic in a 14-pin footprint.', pinHelp: 'D0–D10 (D4=SDA, D5=SCL, D6=TX, D7=RX), 3V3, GND, 5V' },
  rotary_enc: { name: 'Rotary encoder (EC11)', desc: 'Endless rotary knob with integrated push switch for menus, volume, and parameter dialing.', pinHelp: 'CLK/DT (quadrature), GND (common), SW1/SW2 (push switch)' },
  dip_sw4: { name: '4-position DIP switch', desc: '4-channel mini toggle switch block for setting board modes or I2C addresses.', pinHelp: '1A–1B, 2A–2B, 3A–3B, 4A–4B (each switch pair)' },
  bme280: { name: 'Temp / Humidity / Pressure (BME280)', desc: 'Precision 3.3V I2C environmental sensor module socket (temperature, humidity, barometric pressure).', pinHelp: 'VCC (3.3V), GND, SCL (clock), SDA (data)' },
  mpu6050: { name: '6-axis Gyro / Accel (MPU6050)', desc: '6-axis IMU module (GY-521) socket for tilt, motion, and gesture sensing over I2C.', pinHelp: 'VCC, GND, SCL, SDA, XDA, XCL, AD0 (address), INT' },
  seg7: { name: '7-segment LED (1-digit)', desc: 'Single-digit 7-segment display (standard 5161AS common cathode). Add a resistor per segment (A–G, DP).', pinHelp: 'A–G (segments), DP (decimal point), COM (common cathode GND, pins 3 & 8)' },
  ws2812_hdr: { name: 'NeoPixel LED header (WS2812B)', desc: '3-pin header for addressable RGB LED strips (WS2812B). Add a 330Ω series resistor on DIN and a bulk cap on 5V.', pinHelp: '5V (power +), DIN (data), GND' },
  audio_jack: { name: '3.5mm audio jack (TRS)', desc: 'Standard 3.5mm stereo TRS jack for headphones, speakers, or line-in audio.', pinHelp: 'SLEEVE (GND), RING (Right), TIP (Left / mono)' },
};

import { EXTRA_EN } from './libraryCatalog.i18n';

const en = (def: PartDef): En | undefined => {
  if (EN[def.type]) return EN[def.type];
  if (EXTRA_EN[def.type]) return EXTRA_EN[def.type];
  const dip = def.type.match(/^ic_dip(\d+)$/);
  if (dip) return { name: `Generic IC (DIP-${dip[1]})`, desc: `A ${dip[1]}-pin DIP IC. Connect by pin number (1–${dip[1]}). Pin 1 is next to the dot mark.`, pinHelp: `1 – ${dip[1]}` };
  const hdr2x = def.type.match(/^header2x(\d+)$/);
  if (hdr2x) {
    const cols = Number(hdr2x[1]);
    return {
      name: `2×${cols} pin header (${cols * 2}-pin)`,
      desc: `Dual-row ${cols * 2}-pin IDC/expansion header (2.54mm pitch) for ribbon cables, programmers, or shields.`,
      pinHelp: `1–${cols * 2} (odd pins top row / even pins bottom row)`,
    };
  }
  const hdr = def.type.match(/^header(\d+)$/);
  if (hdr) return { name: `Pin header, ${hdr[1]} pins`, desc: `A ${hdr[1]}-pin connector for external sensors, modules, or wires.`, pinHelp: `1 – ${hdr[1]}` };
  const jst = def.type.match(/^jst_xh(\d+)$/);
  if (jst) return { name: `JST-XH ${jst[1]}-pin connector`, desc: `Keyed 2.5mm locking wire connector (${jst[1]}-pin) that prevents reverse plugging. Great for batteries, fans, and sensors.`, pinHelp: `1 – ${jst[1]} (check top notch for orientation)` };
  return undefined;
};

const isEn = () => getLang() === 'en';
export const partName = (d: PartDef) => (isEn() ? en(d)?.name ?? d.name : d.name);
export const partDesc = (d: PartDef) => (isEn() ? en(d)?.desc ?? d.desc : d.desc);
export const partPinHelp = (d: PartDef) => (isEn() ? en(d)?.pinHelp ?? d.pinHelp : d.pinHelp);
export const partDefaultValue = (d: PartDef) => (isEn() ? en(d)?.value ?? d.defaultValue : d.defaultValue);
export const catName = (c: string) => (isEn() ? CATS[c] ?? c : c);
