// 190종 전 부품 실물 일러스트 메타데이터 & 단일 분류기 (PartThumb.tsx 및 단위 테스트 공용)
export const TO92_LABELS: Record<string, string> = {
  npn: '2N2222', pnp: '2N3906', nmos: '2N7000', pmos: 'BS250',
  jfet: '2N5457', tl431: 'TL431', ds18b20: 'DS18B20', hall_sensor: 'A3144',
};

export const TO220_LABELS: Record<string, string> = {
  nmos_power: 'IRLZ44N', pmos_power: 'IRF9540', darlington_npn: 'TIP120',
  triac: 'BT136', scr: 'BT151', bjt_power_npn: 'TIP31C', bjt_power_pnp: 'TIP32C',
  igbt: 'IGBT', regulator_5v: '7805', regulator_3v3: '1117-33',
  regulator_12v: '7812', regulator_neg5v: '7905', regulator_neg12v: '7912', lm317: 'LM317',
};

export const DIP_LABELS: Record<string, string> = {
  ne555: 'NE555', lm358: 'LM358', lm324: 'LM324', lm393: 'LM393', tl072: 'TL072', ne5532: 'NE5532',
  hc595: '74HC595', hc00: '74HC00', hc04: '74HC04', hc08: '74HC08', hc14: '74HC14', hc32: '74HC32',
  hc86: '74HC86', hc74: '74HC74', hc138: '74HC138', hc165: '74HC165', cd4017: 'CD4017', cd4051: 'CD4051',
  uln2003: 'ULN2003', uln2803: 'ULN2803', l293d: 'L293D', attiny85: 'ATtiny85', atmega328p: 'ATmega328P',
  lm386: 'LM386', pcf8574: 'PCF8574', mcp3008: 'MCP3008', mcp4921: 'MCP4921', mcp23017: 'MCP23017',
  ds1307: 'DS1307', eeprom_24c: '24LC256', max232: 'MAX232', max485: 'MAX485', mcp2515: 'MCP2515',
  max7219: 'MAX7219', pt2399: 'PT2399', optocoupler: 'PC817', opto_triac: 'MOC3021',
};

export interface DevBoardThumbCfg {
  pcb: string;
  label: string;
  pins: number;
  usb?: 'top' | 'left';
  shield?: boolean;
  ant?: boolean;
  qfp?: boolean;
  chip?: string;
}

export const DEV_BOARDS: Record<string, DevBoardThumbCfg> = {
  arduino_nano: { pcb: '#0e5a8a', label: 'NANO', pins: 15, usb: 'left', qfp: true },
  arduino_pro_mini: { pcb: '#155fa0', label: 'PRO MINI', pins: 12, qfp: true },
  esp32_devkit: { pcb: '#1e242b', label: 'ESP32', pins: 15, usb: 'left', shield: true, ant: true },
  esp32_s3_mini: { pcb: '#23272e', label: 'ESP32-S3', pins: 8, usb: 'left', ant: true, chip: 'S3' },
  d1_mini: { pcb: '#1458a8', label: 'D1 Mini', pins: 8, usb: 'left', shield: true, ant: true },
  xiao_esp32c3: { pcb: '#181c22', label: 'XIAO', pins: 7, usb: 'left', shield: true },
  pico: { pcb: '#1b7a46', label: 'PICO', pins: 20, usb: 'left', chip: 'RP2040' },
  stm32_bluepill: { pcb: '#1462b8', label: 'STM32', pins: 20, usb: 'left', qfp: true },
  teensy40: { pcb: '#17663a', label: 'TEENSY 4.0', pins: 14, usb: 'left', chip: 'RT1062' },
};

export interface MiniBreakoutThumbCfg {
  pcb: string;
  label: string;
  sensor: 'metal' | 'imu' | 'tof' | 'lux' | 'ldo' | 'hx' | 'sd' | 'ina';
}

export const MINI_BREAKOUTS: Record<string, MiniBreakoutThumbCfg> = {
  bme280: { pcb: '#5b2d82', label: 'BME280', sensor: 'metal' },
  mpu6050: { pcb: '#155fa0', label: 'MPU6050', sensor: 'imu' },
  vl53l0x: { pcb: '#6d28d9', label: 'VL53L0X', sensor: 'tof' },
  bh1750: { pcb: '#1d4ed8', label: 'BH1750', sensor: 'lux' },
  ams1117_mod: { pcb: '#b91c1c', label: 'AMS1117', sensor: 'ldo' },
  hx711_mod: { pcb: '#16794a', label: 'HX711', sensor: 'hx' },
  sd_card_mod: { pcb: '#1d4ed8', label: 'microSD', sensor: 'sd' },
  ina219_mod: { pcb: '#1e40af', label: 'INA219', sensor: 'ina' },
};

const DIRECT_THUMB_TYPES = new Set([
  'resistor', 'resistor_power', 'inductor', 'ferrite_bead',
  'capacitor', 'thermistor', 'varistor', 'polyfuse', 'capacitor_film', 'capacitor_pol', 'supercap',
  'led', 'led_3mm', 'ir_led', 'photodiode', 'rgb_led', 'led_bicolor',
  'diode', 'schottky', 'tvs_diode', 'zener', 'diode_fast',
  'crystal', 'crystal_32k', 'trimmer_pot', 'tda2030', 'bridge_rect',
  'usb_power', 'dc_jack', 'fuse_5x20', 'buck_mod', 'boost_mod', 'tp4056_mod',
  'battery_cr2032', 'battery_18650', 'battery_aa2', 'battery_9v',
  'nrf24l01', 'hc05_bt', 'lora_rfm95', 'gps_neo6m', 'a4988', 'l298n_hdr',
  'dfplayer', 'rtc_ds3231_mod', 'level_shifter',
  'button', 'button_big', 'switch', 'toggle_sw', 'limit_sw', 'reed_sw', 'tilt_sw', 'dip_sw4',
  'potentiometer', 'rotary_enc', 'joystick', 'ldr', 'dht22', 'hcsr04', 'ir_rx', 'pir_sensor',
  'mq_gas', 'soil_moisture', 'electret_mic',
  'buzzer', 'piezo_disc', 'speaker', 'dc_motor', 'stepper_28byj', 'vib_motor', 'servo',
  'relay_5v', 'ssr_mod', 'seg7', 'led_bar10', 'ws2812_hdr', 'oled_i2c', 'lcd_1602_i2c', 'lcd_1602', 'tft_spi',
  'power_in', 'terminal2', 'terminal3', 'terminal4', 'solar_in', 'ac_in',
  'audio_jack', 'usb_type_b', 'midi_din5', 'rca_jack', 'bnc_conn', 'rj45_jack', 'db9_conn', 'test_point',
]);

/** 해당 부품 타입에 전용 실물 일러스트가 매핑되어 있는지 확인 */
export function hasDedicatedThumb(type: string): boolean {
  return (
    DIRECT_THUMB_TYPES.has(type)
    || Boolean(TO92_LABELS[type] || TO220_LABELS[type] || DIP_LABELS[type] || DEV_BOARDS[type] || MINI_BREAKOUTS[type])
    || /^ic_dip\d+$/.test(type)
    || /^header(?:2x)?\d+$/.test(type)
    || /^jst_xh\d+$/.test(type)
  );
}
