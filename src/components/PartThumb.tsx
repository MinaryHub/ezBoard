// 부품 라이브러리·속성창용 실물 기반 벡터 일러스트 컴포넌트 (190종 전 부품 전용)
import { memo, type ReactNode } from 'react';
import { getDef } from '../lib/library';
import {
  DEV_BOARDS, DIP_LABELS, MINI_BREAKOUTS, TO220_LABELS, TO92_LABELS,
} from '../lib/partThumbData';
import { parseLedColor, resistorColorBands } from '../lib/pcb3dHelpers';

export interface PartThumbProps {
  type: string;
  value?: string;
  className?: string;
}

const LEAD = '#c4cbd4';
const LEAD_DARK = '#8b95a5';
const GOLD = '#eab308';
const GOLD_HI = '#fde047';

function renderDipIc(pinCount: number, label: string, lightBody = false): ReactNode {
  const half = Math.max(2, Math.round(pinCount / 2));
  const bw = Math.min(72, Math.max(28, half * 6.4 + 8));
  const x0 = 44 - bw / 2;
  const step = half > 1 ? (bw - 8) / (half - 1) : 0;
  const pins = Array.from({ length: half }, (_, i) => (half === 1 ? 44 : x0 + 4 + i * step));
  const bodyFill = lightBody ? '#e5e7eb' : '#252a33';
  const bodyStroke = lightBody ? '#9ca3af' : '#11141a';
  const txtFill = lightBody ? '#1f2937' : '#d8dee9';
  return (
    <g>
      {pins.map((px, i) => (
        <g key={i}>
          <rect x={px - 1.2} y={7} width={2.4} height={7} rx={0.5} fill={LEAD} stroke={LEAD_DARK} strokeWidth={0.4} />
          <rect x={px - 1.2} y={38} width={2.4} height={7} rx={0.5} fill={LEAD} stroke={LEAD_DARK} strokeWidth={0.4} />
        </g>
      ))}
      <rect x={x0} y={13} width={bw} height={26} rx={2.2} fill={bodyFill} stroke={bodyStroke} strokeWidth={1} />
      <rect x={x0 + 1.5} y={14.5} width={bw - 3} height={3} rx={1} fill="#ffffff" opacity={lightBody ? 0.45 : 0.08} />
      <path d={`M ${x0} 22 A 4 4 0 0 1 ${x0} 30`} fill={lightBody ? '#cbd5e1' : '#12151b'} />
      <circle cx={x0 + 5.5} cy={34} r={1.6} fill={lightBody ? '#94a3b8' : '#475569'} />
      <text x={44} y={28.5} textAnchor="middle" fontSize={label.length > 7 ? 6.4 : 7.6} fontWeight={700} fontFamily="monospace" fill={txtFill}>
        {label}
      </text>
    </g>
  );
}

function renderTerminal(poles: number, color = '#1f8a4c', labels?: string[]): ReactNode {
  const bw = Math.min(72, poles * 18 + 6);
  const x0 = 44 - bw / 2;
  const step = (bw - 6) / poles;
  return (
    <g>
      {Array.from({ length: poles }, (_, i) => {
        const cx = x0 + 3 + (i + 0.5) * step;
        return (
          <g key={i}>
            <rect x={cx - 1.4} y={39} width={2.8} height={9} rx={0.6} fill={LEAD} stroke={LEAD_DARK} strokeWidth={0.4} />
          </g>
        );
      })}
      <rect x={x0} y={9} width={bw} height={31} rx={2.5} fill={color} stroke="#0f4c29" strokeWidth={1} />
      <rect x={x0 + 1.5} y={10.5} width={bw - 3} height={4} rx={1} fill="#ffffff" opacity={0.18} />
      {Array.from({ length: poles }, (_, i) => {
        const cx = x0 + 3 + (i + 0.5) * step;
        return (
          <g key={i}>
            <circle cx={cx} cy={22} r={5.4} fill="#cbd5e1" stroke="#475569" strokeWidth={0.8} />
            <line x1={cx - 3.6} y1={22 - 2} x2={cx + 3.6} y2={22 + 2} stroke="#475569" strokeWidth={1.3} strokeLinecap="round" />
            <rect x={cx - 4.4} y={31} width={8.8} height={6} rx={1} fill="#14181f" />
            {labels?.[i] && (
              <text x={cx} y={14.5} textAnchor="middle" fontSize={5.8} fontWeight={700} fill="#ffffff">{labels[i]}</text>
            )}
          </g>
        );
      })}
    </g>
  );
}

function renderPinHeader(cols: number, rows: 1 | 2, female = false): ReactNode {
  const show = Math.min(cols, 12);
  const bw = Math.min(74, Math.max(18, show * 6.2 + 4));
  const x0 = 44 - bw / 2;
  const step = show > 1 ? (bw - 8) / (show - 1) : 0;
  const xs = Array.from({ length: show }, (_, i) => (show === 1 ? 44 : x0 + 4 + i * step));
  if (rows === 2) {
    return (
      <g>
        <rect x={x0} y={14} width={bw} height={24} rx={2} fill="#1f242b" stroke="#0d1015" strokeWidth={1} />
        {xs.map((px, i) => (
          <g key={i}>
            <rect x={px - 1.5} y={19} width={3} height={3} rx={0.4} fill={female ? '#0f1217' : GOLD} stroke={female ? '#64748b' : '#b45309'} strokeWidth={0.5} />
            <rect x={px - 1.5} y={30} width={3} height={3} rx={0.4} fill={female ? '#0f1217' : GOLD} stroke={female ? '#64748b' : '#b45309'} strokeWidth={0.5} />
          </g>
        ))}
      </g>
    );
  }
  return (
    <g>
      {xs.map((px, i) => (
        <g key={i}>
          {!female && <rect x={px - 1.1} y={7} width={2.2} height={16} rx={0.5} fill={GOLD} stroke="#a16207" strokeWidth={0.4} />}
          <rect x={px - 1.0} y={33} width={2.0} height={13} rx={0.5} fill={female ? LEAD : GOLD} stroke={female ? LEAD_DARK : '#a16207'} strokeWidth={0.4} />
        </g>
      ))}
      <rect x={x0} y={female ? 14 : 22} width={bw} height={female ? 20 : 11} rx={1.6} fill="#232830" stroke="#0d1015" strokeWidth={1} />
      {female && xs.map((px, i) => (
        <rect key={i} x={px - 1.3} y={17} width={2.6} height={4} rx={0.4} fill="#0b0d11" />
      ))}
    </g>
  );
}

function renderJstXh(pins: number): ReactNode {
  const bw = Math.min(72, pins * 10 + 12);
  const x0 = 44 - bw / 2;
  const step = pins > 1 ? (bw - 16) / (pins - 1) : 0;
  return (
    <g>
      {Array.from({ length: pins }, (_, i) => {
        const px = pins === 1 ? 44 : x0 + 8 + i * step;
        return <rect key={i} x={px - 1} y={37} width={2} height={10} rx={0.5} fill={LEAD} stroke={LEAD_DARK} strokeWidth={0.4} />;
      })}
      <rect x={x0} y={10} width={bw} height={28} rx={2.5} fill="#f1f5f9" stroke="#94a3b8" strokeWidth={1} />
      <rect x={x0 + 3.5} y={13.5} width={bw - 7} height={19} rx={1.5} fill="#cbd5e1" />
      <rect x={44 - bw * 0.22} y={10} width={bw * 0.44} height={4} fill="#f1f5f9" />
      {Array.from({ length: pins }, (_, i) => {
        const px = pins === 1 ? 44 : x0 + 8 + i * step;
        return <rect key={i} x={px - 1.1} y={18} width={2.2} height={10} rx={0.4} fill="#94a3b8" />;
      })}
    </g>
  );
}

function renderDevBoard(cfg: (typeof DEV_BOARDS)[string]): ReactNode {
  const bw = cfg.pins >= 18 ? 72 : cfg.pins >= 12 ? 66 : 56;
  const bh = 32;
  const x0 = 44 - bw / 2;
  const y0 = 26 - bh / 2;
  const showPins = Math.min(cfg.pins, 15);
  const pxStart = x0 + (cfg.usb === 'left' ? 11 : 6);
  const pxEnd = x0 + bw - (cfg.ant ? 14 : 6);
  const step = showPins > 1 ? (pxEnd - pxStart) / (showPins - 1) : 0;
  return (
    <g>
      <rect x={x0} y={y0} width={bw} height={bh} rx={2.5} fill={cfg.pcb} stroke="#0f172a" strokeWidth={0.9} />
      {cfg.usb === 'left' && (
        <rect x={x0 - 3} y={20} width={10} height={12} rx={1.5} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.8} />
      )}
      {cfg.ant && (
        <g>
          <rect x={x0 + bw - 12} y={y0 + 3} width={10} height={bh - 6} rx={1} fill="#111827" opacity={0.45} />
          <path d={`M ${x0 + bw - 10} ${y0 + 7} h 6 v 4 h -6 v 4 h 6 v 4 h -6 v 4 h 6`} fill="none" stroke={GOLD} strokeWidth={1.2} />
        </g>
      )}
      {cfg.shield && (
        <rect x={44 - 11} y={17} width={20} height={18} rx={1.5} fill="#d1d5db" stroke="#6b7280" strokeWidth={0.8} />
      )}
      {cfg.qfp && (
        <g transform="translate(44, 26) rotate(45)">
          <rect x={-7} y={-7} width={14} height={14} rx={1} fill="#1f2937" stroke="#64748b" strokeWidth={0.7} />
        </g>
      )}
      {cfg.chip && (
        <rect x={44 - 7} y={19} width={14} height={14} rx={1} fill="#181b20" stroke="#64748b" strokeWidth={0.7} />
      )}
      {Array.from({ length: showPins }, (_, i) => {
        const px = pxStart + i * step;
        return (
          <g key={i}>
            <circle cx={px} cy={y0 + 3} r={1.35} fill={GOLD} />
            <circle cx={px} cy={y0 + bh - 3} r={1.35} fill={GOLD} />
          </g>
        );
      })}
      <text x={44} y={cfg.shield ? 28 : 28.5} textAnchor="middle" fontSize={6.2} fontWeight={700} fontFamily="monospace" fill={cfg.shield ? '#374151' : '#e2e8f0'}>
        {cfg.label}
      </text>
    </g>
  );
}

function renderMiniBreakout(cfg: (typeof MINI_BREAKOUTS)[string]): ReactNode {
  return (
    <g>
      <rect x={16} y={9} width={56} height={32} rx={3} fill={cfg.pcb} stroke="#0f172a" strokeWidth={0.9} />
      {[28, 38, 48, 58].map((px) => (
        <g key={px}>
          <circle cx={px} cy={36} r={2} fill={GOLD} />
          <circle cx={px} cy={36} r={0.9} fill="#1e293b" />
        </g>
      ))}
      <circle cx={21} cy={14} r={2.2} fill="#e2e8f0" stroke={GOLD} strokeWidth={0.9} />
      <circle cx={67} cy={14} r={2.2} fill="#e2e8f0" stroke={GOLD} strokeWidth={0.9} />
      {cfg.sensor === 'metal' && <rect x={39} y={15} width={10} height={10} rx={1.2} fill="#d1d5db" stroke="#64748b" strokeWidth={0.8} />}
      {cfg.sensor === 'imu' && (
        <g>
          <rect x={39} y={15} width={10} height={10} rx={1} fill="#181b20" stroke="#94a3b8" strokeWidth={0.6} />
          <path d="M 27 24 h 6 m -2 -2 l 2 2 l -2 2 M 27 24 v -6 m -2 2 l 2 -2 l 2 2" fill="none" stroke="#e2e8f0" strokeWidth={0.9} />
        </g>
      )}
      {cfg.sensor === 'tof' && (
        <g>
          <rect x={37} y={15} width={14} height={9} rx={1.5} fill="#1f2937" stroke="#94a3b8" strokeWidth={0.6} />
          <circle cx={41.5} cy={19.5} r={1.8} fill="#7c3aed" />
          <circle cx={46.5} cy={19.5} r={1.8} fill="#4c1d95" />
        </g>
      )}
      {cfg.sensor === 'lux' && (
        <rect x={38} y={15} width={12} height={9} rx={1.5} fill="#fef3c7" stroke="#d97706" strokeWidth={0.9} />
      )}
      {cfg.sensor === 'ldo' && (
        <g>
          <rect x={37} y={14} width={14} height={11} rx={1} fill="#181b20" />
          <rect x={40} y={11} width={8} height={3} fill={LEAD} />
        </g>
      )}
      {cfg.sensor === 'hx' && <rect x={35} y={15} width={18} height={10} rx={1} fill="#181b20" stroke={LEAD} strokeWidth={0.7} />}
      {cfg.sensor === 'sd' && <rect x={30} y={10} width={28} height={21} rx={1.5} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.9} />}
      {cfg.sensor === 'ina' && (
        <g>
          <rect x={35} y={14} width={18} height={9} rx={1} fill="#181b20" stroke={LEAD} strokeWidth={0.8} />
          <text x={44} y={20.5} textAnchor="middle" fontSize={5.8} fontWeight={700} fill="#e2e8f0">R100</text>
        </g>
      )}
      <text x={44} y={31.5} textAnchor="middle" fontSize={6.2} fontWeight={700} fontFamily="monospace" fill="#f8fafc">
        {cfg.label}
      </text>
    </g>
  );
}

function renderPartGraphic(type: string, value: string): ReactNode {
  const def = getDef(type);
  const val = value || def?.defaultValue || '';

  // ── 저항 / 인덕터 / 페라이트 / 축형 ──
  if (type === 'resistor') {
    const bands = resistorColorBands(val);
    return (
      <g>
        <line x1={6} y1={26} x2={82} y2={26} stroke={LEAD} strokeWidth={3} strokeLinecap="round" />
        <rect x={22} y={16} width={44} height={20} rx={7} fill="#dfc296" stroke="#9a7b4f" strokeWidth={1} />
        <rect x={25} y={18} width={38} height={4} rx={2} fill="#fff7ed" opacity={0.45} />
        <rect x={29} y={16.5} width={4.2} height={19} fill={bands[0]} />
        <rect x={37} y={16.5} width={4.2} height={19} fill={bands[1]} />
        <rect x={45} y={16.5} width={4.2} height={19} fill={bands[2]} />
        <rect x={55} y={16.5} width={4.2} height={19} fill={bands[3]} />
      </g>
    );
  }
  if (type === 'resistor_power') {
    return (
      <g>
        <line x1={5} y1={26} x2={83} y2={26} stroke={LEAD} strokeWidth={3.4} strokeLinecap="round" />
        <rect x={16} y={13} width={56} height={26} rx={2.5} fill="#f1f5f9" stroke="#94a3b8" strokeWidth={1.1} />
        <text x={44} y={29} textAnchor="middle" fontSize={8.5} fontWeight={700} fontFamily="monospace" fill="#334155">5W 10Ω</text>
      </g>
    );
  }
  if (type === 'inductor') {
    return (
      <g>
        <line x1={6} y1={26} x2={82} y2={26} stroke={LEAD} strokeWidth={3} strokeLinecap="round" />
        <rect x={22} y={15} width={44} height={22} rx={8} fill="#3d9970" stroke="#1e6b4a" strokeWidth={1} />
        <rect x={25} y={17} width={38} height={4} rx={2} fill="#a7f3d0" opacity={0.35} />
        <rect x={30} y={15.5} width={4} height={21} fill="#7c3f1c" />
        <rect x={38} y={15.5} width={4} height={21} fill="#1b1b1b" />
        <rect x={46} y={15.5} width={4} height={21} fill="#7c3f1c" />
        <rect x={55} y={15.5} width={3.5} height={21} fill="#cbd5e1" />
      </g>
    );
  }
  if (type === 'ferrite_bead') {
    return (
      <g>
        <line x1={6} y1={26} x2={82} y2={26} stroke={LEAD} strokeWidth={3} strokeLinecap="round" />
        <rect x={25} y={16} width={38} height={20} rx={4} fill="#374151" stroke="#111827" strokeWidth={1} />
        <rect x={27} y={18} width={34} height={3.5} rx={1.5} fill="#9ca3af" opacity={0.28} />
      </g>
    );
  }

  // ── 커패시터 / 디스크 소자 ──
  if (type === 'capacitor' || type === 'thermistor' || type === 'varistor' || type === 'polyfuse') {
    const fill = type === 'thermistor' ? '#166534' : type === 'varistor' ? '#2563eb' : type === 'polyfuse' ? '#eab308' : '#e08e36';
    const stroke = type === 'thermistor' ? '#14532d' : type === 'varistor' ? '#1e40af' : type === 'polyfuse' ? '#a16207' : '#9a5815';
    const txt = type === 'thermistor' ? 'NTC' : type === 'varistor' ? '471K' : type === 'polyfuse' ? 'PTC' : '104';
    const txtColor = type === 'polyfuse' || type === 'capacitor' ? '#422006' : '#f8fafc';
    return (
      <g>
        <line x1={37} y1={31} x2={37} y2={48} stroke={LEAD} strokeWidth={2.5} strokeLinecap="round" />
        <line x1={51} y1={31} x2={51} y2={48} stroke={LEAD} strokeWidth={2.5} strokeLinecap="round" />
        <circle cx={44} cy={20} r={14.5} fill={fill} stroke={stroke} strokeWidth={1.1} />
        <ellipse cx={39.5} cy={14} rx={4.5} ry={2.4} fill="#ffffff" opacity={0.28} transform="rotate(-25 39.5 14)" />
        <text x={44} y={23} textAnchor="middle" fontSize={7.6} fontWeight={700} fontFamily="monospace" fill={txtColor}>{txt}</text>
      </g>
    );
  }
  if (type === 'capacitor_film') {
    return (
      <g>
        <line x1={31} y1={32} x2={31} y2={48} stroke={LEAD} strokeWidth={2.5} strokeLinecap="round" />
        <line x1={57} y1={32} x2={57} y2={48} stroke={LEAD} strokeWidth={2.5} strokeLinecap="round" />
        <rect x={22} y={8} width={44} height={26} rx={3.5} fill="#dc2626" stroke="#7f1d1d" strokeWidth={1} />
        <rect x={24} y={10} width={40} height={4} rx={1.5} fill="#fecaca" opacity={0.35} />
        <text x={44} y={24.5} textAnchor="middle" fontSize={7.8} fontWeight={700} fontFamily="monospace" fill="#fef2f2">104K</text>
      </g>
    );
  }
  if (type === 'capacitor_pol' || type === 'supercap') {
    const wide = type === 'supercap';
    const w = wide ? 36 : 24;
    const x0 = 44 - w / 2;
    return (
      <g>
        <line x1={38} y1={34} x2={38} y2={49} stroke={LEAD} strokeWidth={2.4} strokeLinecap="round" />
        <line x1={50} y1={34} x2={50} y2={45} stroke={LEAD} strokeWidth={2.4} strokeLinecap="round" />
        <rect x={x0} y={9} width={w} height={27} rx={3} fill={wide ? '#1e3a5f' : '#1b263b'} stroke="#0f172a" strokeWidth={1} />
        <rect x={x0 + w - 7} y={9.5} width={6} height={26} fill={wide ? '#60a5fa' : '#94a3b8'} opacity={0.85} />
        <ellipse cx={44} cy={9.5} rx={w / 2} ry={3.2} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.8} />
        <text x={x0 + w - 4} y={25} textAnchor="middle" fontSize={9} fontWeight={800} fill="#0f172a">-</text>
        {wide && <text x={x0 + 13} y={25} textAnchor="middle" fontSize={7} fontWeight={700} fill="#e2e8f0">1F</text>}
      </g>
    );
  }

  // ── LED / 광소자 ──
  if (type === 'led' || type === 'led_3mm' || type === 'ir_led' || type === 'photodiode' || type === 'rgb_led' || type === 'led_bicolor') {
    const slim = type === 'led_3mm';
    const ledColor =
      type === 'ir_led' ? { body: '#312e81', glow: '#6366f1' }
      : type === 'photodiode' ? { body: '#1f2937', glow: '#6b7280' }
      : type === 'rgb_led' ? { body: '#e2e8f0', glow: '#38bdf8' }
      : type === 'led_bicolor' ? { body: '#ef4444', glow: '#22c55e' }
      : parseLedColor(val);
    const legs = type === 'rgb_led' ? [34, 41, 47, 54] : type === 'led_bicolor' ? [36, 44, 52] : [39, 49];
    const rx = slim ? 8 : 11;
    return (
      <g>
        {legs.map((lx, idx) => (
          <line key={lx} x1={lx} y1={31} x2={lx} y2={idx === (type === 'rgb_led' ? 1 : type === 'led_bicolor' ? 1 : 1) ? 49 : 44} stroke={LEAD} strokeWidth={2.1} strokeLinecap="round" />
        ))}
        <path
          d={`M ${44 - rx} 30 V 18 A ${rx} ${rx} 0 0 1 ${44 + rx} 18 V 30 Z`}
          fill={ledColor.body}
          stroke="#1e293b"
          strokeWidth={0.9}
          opacity={0.92}
        />
        {type === 'led_bicolor' && (
          <path d={`M 44 7 A ${rx} ${rx} 0 0 1 ${44 + rx} 18 V 30 H 44 Z`} fill="#22c55e" opacity={0.9} />
        )}
        {type === 'rgb_led' && (
          <g opacity={0.75}>
            <circle cx={40} cy={19} r={3.5} fill="#ef4444" />
            <circle cx={44} cy={16} r={3.5} fill="#22c55e" />
            <circle cx={48} cy={19} r={3.5} fill="#3b82f6" />
          </g>
        )}
        <rect x={44 - rx - 2} y={29} width={(rx + 2) * 2} height={4} rx={1.5} fill={ledColor.body} stroke="#1e293b" strokeWidth={0.8} />
        <ellipse cx={44 - rx * 0.35} cy={15} rx={2.5} ry={4.2} fill="#ffffff" opacity={0.42} transform={`rotate(-18 ${44 - rx * 0.35} 15)`} />
      </g>
    );
  }

  // ── 다이오드 ──
  if (type === 'diode' || type === 'schottky' || type === 'tvs_diode' || type === 'zener' || type === 'diode_fast') {
    const glass = type === 'zener' || type === 'diode_fast';
    return (
      <g>
        <line x1={6} y1={26} x2={82} y2={26} stroke={LEAD} strokeWidth={3} strokeLinecap="round" />
        <rect x={24} y={17} width={40} height={18} rx={glass ? 5 : 3} fill={glass ? '#f97316' : '#1f242c'} stroke={glass ? '#9a3412' : '#0f1318'} strokeWidth={1} />
        <rect x={28} y={17.5} width={5.5} height={17} fill={glass ? '#111827' : '#cbd5e1'} />
        <rect x={26} y={19} width={36} height={3} rx={1} fill="#ffffff" opacity={glass ? 0.35 : 0.12} />
      </g>
    );
  }

  // ── 크리스털 ──
  if (type === 'crystal' || type === 'crystal_32k') {
    if (type === 'crystal_32k') {
      return (
        <g>
          <line x1={40} y1={32} x2={40} y2={48} stroke={LEAD} strokeWidth={1.8} strokeLinecap="round" />
          <line x1={48} y1={32} x2={48} y2={48} stroke={LEAD} strokeWidth={1.8} strokeLinecap="round" />
          <rect x={37} y={8} width={14} height={26} rx={5} fill="#cbd5e1" stroke="#64748b" strokeWidth={1} />
          <rect x={40} y={10} width={3} height={22} rx={1} fill="#ffffff" opacity={0.55} />
        </g>
      );
    }
    return (
      <g>
        <line x1={35} y1={31} x2={35} y2={48} stroke={LEAD} strokeWidth={2.4} strokeLinecap="round" />
        <line x1={53} y1={31} x2={53} y2={48} stroke={LEAD} strokeWidth={2.4} strokeLinecap="round" />
        <rect x={23} y={11} width={42} height={21} rx={9} fill="#d1d5db" stroke="#64748b" strokeWidth={1} />
        <rect x={20} y={30} width={48} height={3.5} rx={1.2} fill="#94a3b8" />
        <text x={44} y={24} textAnchor="middle" fontSize={7.2} fontWeight={700} fontFamily="monospace" fill="#334155">16MHz</text>
      </g>
    );
  }

  // ── 트리머 가변저항 ──
  if (type === 'trimmer_pot') {
    return (
      <g>
        {[34, 44, 54].map((lx) => (
          <line key={lx} x1={lx} y1={35} x2={lx} y2={48} stroke={LEAD} strokeWidth={2.2} strokeLinecap="round" />
        ))}
        <rect x={26} y={10} width={36} height={26} rx={2} fill="#1d6bc2" stroke="#1e3a8a" strokeWidth={1} />
        <circle cx={33} cy={17} r={4.2} fill={GOLD} stroke="#a16207" strokeWidth={0.8} />
        <line x1={30} y1={17} x2={36} y2={17} stroke="#78350f" strokeWidth={1.3} />
        <text x={50} y={26} textAnchor="middle" fontSize={6.5} fontWeight={700} fontFamily="monospace" fill="#dbeafe">3296</text>
      </g>
    );
  }

  // ── TO-92 반도체/센서 ──
  if (TO92_LABELS[type]) {
    return (
      <g>
        {[35, 44, 53].map((lx) => (
          <line key={lx} x1={lx} y1={31} x2={lx} y2={48} stroke={LEAD} strokeWidth={2.2} strokeLinecap="round" />
        ))}
        <path d="M 30 32 V 16 C 30 9 58 9 58 16 V 32 Z" fill="#232830" stroke="#0f1318" strokeWidth={1} />
        <text x={44} y={24} textAnchor="middle" fontSize={6.2} fontWeight={700} fontFamily="monospace" fill="#cbd5e1">
          {TO92_LABELS[type]}
        </text>
      </g>
    );
  }

  // ── TO-220 / TO-220-5 전력 반도체·레귤레이터 ──
  if (TO220_LABELS[type] || type === 'tda2030') {
    const label = type === 'tda2030' ? 'TDA2030' : TO220_LABELS[type];
    const legs = type === 'tda2030' ? [34, 39, 44, 49, 54] : [35, 44, 53];
    return (
      <g>
        {legs.map((lx) => (
          <line key={lx} x1={lx} y1={35} x2={lx} y2={49} stroke={LEAD} strokeWidth={type === 'tda2030' ? 1.7 : 2.5} strokeLinecap="round" />
        ))}
        <rect x={28} y={5} width={32} height={13} rx={1.5} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.9} />
        <circle cx={44} cy={11.5} r={3.4} fill="#334155" />
        <rect x={27} y={17} width={34} height={20} rx={1.5} fill="#1f242c" stroke="#0f1318" strokeWidth={1} />
        <text x={44} y={29.5} textAnchor="middle" fontSize={6.8} fontWeight={700} fontFamily="monospace" fill="#e2e8f0">{label}</text>
      </g>
    );
  }

  // ── 브리지 정류기 ──
  if (type === 'bridge_rect') {
    return (
      <g>
        {[32, 40, 48, 56].map((lx) => (
          <line key={lx} x1={lx} y1={34} x2={lx} y2={48} stroke={LEAD} strokeWidth={2.2} strokeLinecap="round" />
        ))}
        <circle cx={44} cy={22} r={14} fill="#232830" stroke="#0f1318" strokeWidth={1} />
        <text x={44} y={20} textAnchor="middle" fontSize={7.2} fontWeight={700} fill="#e2e8f0">+ ~ -</text>
        <text x={44} y={29} textAnchor="middle" fontSize={6.2} fontFamily="monospace" fill="#94a3b8">W04G</text>
      </g>
    );
  }

  // ── DIP IC 전체 (포토커플러 포함) ──
  if (DIP_LABELS[type] || type.startsWith('ic_dip')) {
    const pinCount = def?.footprint.pads.length ?? 8;
    const label = DIP_LABELS[type] ?? `DIP-${pinCount}`;
    return renderDipIc(pinCount, label, type === 'optocoupler' || type === 'opto_triac');
  }

  // ── MCU 개발 보드 ──
  if (DEV_BOARDS[type]) return renderDevBoard(DEV_BOARDS[type]);

  // ── 소형 센서/기능 브레이크아웃 모듈 ──
  if (MINI_BREAKOUTS[type]) return renderMiniBreakout(MINI_BREAKOUTS[type]);

  // ── 전원 모듈 / 퓨즈 / 배터리 / DC잭 ──
  if (type === 'usb_power') {
    return (
      <g>
        <rect x={20} y={10} width={48} height={32} rx={3} fill="#1d4ed8" stroke="#1e3a8a" strokeWidth={1} />
        <rect x={14} y={17} width={18} height={18} rx={3} fill="#cbd5e1" stroke="#64748b" strokeWidth={1} />
        <rect x={16} y={22} width={10} height={8} rx={2} fill="#1e293b" />
        {[46, 56].map((px) => <circle key={px} cx={px} cy={26} r={3} fill={GOLD} />)}
        <text x={51} y={17.5} textAnchor="middle" fontSize={6} fontWeight={700} fill="#dbeafe">USB-C</text>
      </g>
    );
  }
  if (type === 'dc_jack') {
    return (
      <g>
        <rect x={24} y={10} width={42} height={32} rx={2.5} fill="#20252d" stroke="#0d1015" strokeWidth={1} />
        <circle cx={34} cy={26} r={10} fill="#334155" stroke="#94a3b8" strokeWidth={1.2} />
        <circle cx={34} cy={26} r={6.5} fill="#0b0d11" />
        <circle cx={34} cy={26} r={2.4} fill={LEAD} />
        <rect x={65} y={18} width={6} height={4} fill={LEAD} />
        <rect x={65} y={30} width={6} height={4} fill={LEAD} />
      </g>
    );
  }
  if (type === 'fuse_5x20') {
    return (
      <g>
        <rect x={12} y={16} width={10} height={20} rx={1.5} fill="#94a3b8" stroke="#475569" strokeWidth={0.9} />
        <rect x={66} y={16} width={10} height={20} rx={1.5} fill="#94a3b8" stroke="#475569" strokeWidth={0.9} />
        <rect x={18} y={18} width={52} height={16} rx={7} fill="#dbeafe" fillOpacity={0.5} stroke="#93c5fd" strokeWidth={1} />
        <rect x={18} y={18} width={11} height={16} rx={2} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.8} />
        <rect x={59} y={18} width={11} height={16} rx={2} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.8} />
        <line x1={29} y1={26} x2={59} y2={26} stroke={GOLD} strokeWidth={1.2} />
      </g>
    );
  }
  if (type === 'buck_mod' || type === 'boost_mod') {
    const label = type === 'buck_mod' ? 'BUCK' : 'BOOST';
    return (
      <g>
        <rect x={11} y={10} width={66} height={32} rx={2.5} fill="#16529c" stroke="#0f2f5c" strokeWidth={1} />
        <rect x={36} y={15} width={15} height={15} rx={2} fill="#1f242c" stroke="#64748b" strokeWidth={0.8} />
        <text x={43.5} y={24.5} textAnchor="middle" fontSize={6} fontWeight={700} fill="#cbd5e1">{type === 'buck_mod' ? '470' : '220'}</text>
        <rect x={55} y={14} width={11} height={17} rx={1.5} fill="#1d6bc2" stroke="#93c5fd" strokeWidth={0.7} />
        <circle cx={60.5} cy={18} r={2.2} fill={GOLD} />
        <circle cx={23} cy={22} r={5.5} fill="#cbd5e1" stroke="#475569" strokeWidth={0.8} />
        {[15, 73].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy={15} r={2} fill={GOLD} />
            <circle cx={cx} cy={37} r={2} fill={GOLD} />
          </g>
        ))}
        <text x={44} y={38.5} textAnchor="middle" fontSize={6.2} fontWeight={700} fill="#e0f2fe">{label}</text>
      </g>
    );
  }
  if (type === 'tp4056_mod') {
    return (
      <g>
        <rect x={14} y={11} width={60} height={30} rx={2.5} fill="#1458a8" stroke="#0f2f5c" strokeWidth={1} />
        <rect x={10} y={19} width={12} height={14} rx={2} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.9} />
        <rect x={38} y={18} width={13} height={11} rx={1} fill="#181b20" />
        <circle cx={29} cy={17} r={2} fill="#ef4444" />
        <circle cx={29} cy={35} r={2} fill="#38bdf8" />
        {[17, 23, 29, 35].map((cy) => <circle key={cy} cx={70} cy={cy} r={1.8} fill={GOLD} />)}
        <text x={45} y={37} textAnchor="middle" fontSize={6.2} fontWeight={700} fill="#e0f2fe">TP4056</text>
      </g>
    );
  }
  if (type === 'battery_cr2032') {
    return (
      <g>
        <circle cx={44} cy={26} r={19} fill="#232830" stroke="#0f1318" strokeWidth={1} />
        <circle cx={44} cy={26} r={15.5} fill="#d1d5db" stroke="#94a3b8" strokeWidth={1} />
        <text x={44} y={24} textAnchor="middle" fontSize={7} fontWeight={700} fontFamily="monospace" fill="#334155">CR2032</text>
        <text x={44} y={33} textAnchor="middle" fontSize={6.5} fontWeight={700} fill="#475569">3V +</text>
      </g>
    );
  }
  if (type === 'battery_18650') {
    return (
      <g>
        <rect x={9} y={13} width={70} height={26} rx={3} fill="#1f242c" stroke="#0d1015" strokeWidth={1} />
        <rect x={15} y={16} width={56} height={20} rx={5} fill="#0d9488" stroke="#115e59" strokeWidth={0.9} />
        <rect x={11} y={21} width={4} height={10} rx={1} fill={LEAD} />
        <rect x={17} y={18} width={52} height={3.5} rx={1.5} fill="#99f6e4" opacity={0.35} />
        <text x={43} y={29} textAnchor="middle" fontSize={7.8} fontWeight={700} fontFamily="monospace" fill="#f0fdfa">18650 3.7V</text>
      </g>
    );
  }
  if (type === 'battery_aa2') {
    return (
      <g>
        <rect x={14} y={9} width={60} height={34} rx={3} fill="#1f242c" stroke="#0d1015" strokeWidth={1} />
        {[12, 27].map((by) => (
          <g key={by}>
            <rect x={18} y={by} width={50} height={13} rx={3} fill="#111827" stroke="#475569" strokeWidth={0.7} />
            <rect x={18} y={by} width={15} height={13} rx={2} fill="#d97706" />
            <text x={48} y={by + 9} textAnchor="middle" fontSize={6.5} fontWeight={700} fill="#e2e8f0">AA 1.5V</text>
          </g>
        ))}
      </g>
    );
  }
  if (type === 'battery_9v') {
    return (
      <g>
        <rect x={24} y={13} width={40} height={31} rx={3} fill="#1e293b" stroke="#0f172a" strokeWidth={1} />
        <rect x={24} y={13} width={40} height={9} rx={2} fill="#b45309" />
        <circle cx={36} cy={10} r={3.2} fill={LEAD} stroke="#475569" strokeWidth={0.8} />
        <polygon points="52,7 55,9 55,12 52,14 49,12 49,9" fill={LEAD} stroke="#475569" strokeWidth={0.8} />
        <text x={44} y={34} textAnchor="middle" fontSize={10} fontWeight={800} fill="#f8fafc">9V</text>
      </g>
    );
  }

  // ── 무선/드라이버/기능 모듈 ──
  if (type === 'nrf24l01') {
    return (
      <g>
        <rect x={12} y={11} width={64} height={30} rx={2} fill="#1a1f26" stroke="#0b0e12" strokeWidth={1} />
        <path d="M 16 16 h 10 v 4 h -8 v 4 h 8 v 4 h -8 v 4 h 10" fill="none" stroke={GOLD} strokeWidth={1.4} />
        <rect x={36} y={19} width={12} height={12} rx={1} fill="#111317" stroke="#64748b" strokeWidth={0.7} />
        {[58, 63, 68, 73].map((px) => (
          <g key={px}>
            <circle cx={px} cy={21} r={1.4} fill={GOLD} />
            <circle cx={px} cy={31} r={1.4} fill={GOLD} />
          </g>
        ))}
      </g>
    );
  }
  if (type === 'hc05_bt' || type === 'lora_rfm95' || type === 'gps_neo6m') {
    const bg = type === 'lora_rfm95' ? '#4c1d95' : '#1458a8';
    const label = type === 'hc05_bt' ? 'HC-05' : type === 'lora_rfm95' ? 'LoRa' : 'NEO-6M';
    return (
      <g>
        <rect x={14} y={10} width={60} height={32} rx={2.5} fill={bg} stroke="#0f172a" strokeWidth={1} />
        {type === 'gps_neo6m' ? (
          <g>
            <rect x={28} y={14} width={24} height={24} rx={2} fill="#d6c7a1" stroke="#8c7a52" strokeWidth={0.9} />
            <circle cx={40} cy={26} r={3} fill={LEAD} />
          </g>
        ) : type === 'lora_rfm95' ? (
          <rect x={26} y={14} width={28} height={24} rx={1.5} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.9} />
        ) : (
          <rect x={20} y={13} width={36} height={26} rx={1.5} fill="#166534" stroke="#86efac" strokeWidth={0.6} />
        )}
        {[16, 22, 28, 34].map((cy) => <rect key={cy} x={72} y={cy} width={6} height={2} fill={GOLD} />)}
        <text x={type === 'lora_rfm95' ? 40 : 38} y={28} textAnchor="middle" fontSize={6.8} fontWeight={700} fill={type === 'lora_rfm95' ? '#334155' : '#f8fafc'}>{label}</text>
      </g>
    );
  }
  if (type === 'a4988') {
    return (
      <g>
        <rect x={18} y={10} width={52} height={32} rx={2} fill="#b91c1c" stroke="#7f1d1d" strokeWidth={1} />
        <rect x={32} y={16} width={22} height={20} rx={1.5} fill="#2563eb" stroke="#93c5fd" strokeWidth={0.8} />
        {[36, 40, 44, 48].map((x) => <line key={x} x1={x} y1={16} x2={x} y2={36} stroke="#1d4ed8" strokeWidth={1.2} />)}
        <circle cx={61} cy={26} r={3} fill={LEAD} />
        {[24, 30, 36, 42, 48, 54, 60, 66].map((px) => (
          <g key={px}>
            <circle cx={px} cy={13} r={1.3} fill={GOLD} />
            <circle cx={px} cy={39} r={1.3} fill={GOLD} />
          </g>
        ))}
      </g>
    );
  }
  if (type === 'l298n_hdr') {
    return (
      <g>
        <rect x={16} y={9} width={56} height={34} rx={2.5} fill="#b91c1c" stroke="#7f1d1d" strokeWidth={1} />
        <rect x={28} y={12} width={32} height={15} rx={1} fill="#1e293b" />
        {[33, 39, 45, 51, 57].map((x) => <line key={x} x1={x} y1={12} x2={x} y2={27} stroke="#475569" strokeWidth={1.4} />)}
        {[26, 33, 40, 47, 54, 61].map((px) => <rect key={px} x={px} y={32} width={2.4} height={7} fill={GOLD} />)}
      </g>
    );
  }
  if (type === 'dfplayer') {
    return (
      <g>
        <rect x={18} y={9} width={52} height={34} rx={2.5} fill="#1e293b" stroke="#0f172a" strokeWidth={1} />
        <rect x={26} y={13} width={36} height={24} rx={1.5} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.9} />
        <text x={44} y={27.5} textAnchor="middle" fontSize={7.2} fontWeight={700} fill="#334155">MP3 SD</text>
        {[24, 30, 36, 42, 48, 54, 60, 66].map((px) => (
          <g key={px}>
            <circle cx={px} cy={11} r={1.1} fill={GOLD} />
            <circle cx={px} cy={41} r={1.1} fill={GOLD} />
          </g>
        ))}
      </g>
    );
  }
  if (type === 'rtc_ds3231_mod') {
    return (
      <g>
        <rect x={15} y={9} width={58} height={34} rx={2.5} fill="#1458a8" stroke="#0f2f5c" strokeWidth={1} />
        <circle cx={34} cy={26} r={12} fill="#cbd5e1" stroke="#475569" strokeWidth={1} />
        <text x={34} y={28.5} textAnchor="middle" fontSize={6.2} fontWeight={700} fill="#334155">RTC</text>
        <rect x={51} y={15} width={14} height={14} rx={1} fill="#181b20" />
        {[15, 20, 25, 30, 35].map((cy) => <circle key={cy} cx={70} cy={cy} r={1.4} fill={GOLD} />)}
      </g>
    );
  }
  if (type === 'level_shifter') {
    return (
      <g>
        <rect x={20} y={11} width={48} height={30} rx={2.5} fill="#2563eb" stroke="#1e3a8a" strokeWidth={1} />
        {[28, 36, 44, 52, 60].map((px) => (
          <g key={px}>
            <circle cx={px} cy={14} r={1.5} fill={GOLD} />
            <circle cx={px} cy={38} r={1.5} fill={GOLD} />
          </g>
        ))}
        {[31, 40, 49, 58].map((px) => <rect key={px} x={px - 2.5} y={23} width={5} height={5} rx={0.8} fill="#181b20" />)}
      </g>
    );
  }

  // ── 입력 / 스위치 / 센서 ──
  if (type === 'button' || type === 'button_big') {
    const big = type === 'button_big';
    const s = big ? 32 : 24;
    const x0 = 44 - s / 2;
    const y0 = 26 - s / 2;
    return (
      <g>
        {[y0 + 3, y0 + s - 6].map((py) => (
          <g key={py}>
            <rect x={x0 - 5} y={py} width={6} height={3} rx={0.7} fill={LEAD} />
            <rect x={x0 + s - 1} y={py} width={6} height={3} rx={0.7} fill={LEAD} />
          </g>
        ))}
        <rect x={x0} y={y0} width={s} height={s} rx={2.5} fill="#cbd5e1" stroke="#64748b" strokeWidth={1} />
        <circle cx={44} cy={26} r={big ? 9.5 : 6.8} fill="#1f242c" stroke="#0b0e12" strokeWidth={1} />
        <circle cx={42} cy={23.5} r={big ? 2.8 : 2} fill="#64748b" opacity={0.45} />
      </g>
    );
  }
  if (type === 'switch') {
    return (
      <g>
        {[35, 44, 53].map((lx) => <line key={lx} x1={lx} y1={34} x2={lx} y2={47} stroke={LEAD} strokeWidth={2.2} strokeLinecap="round" />)}
        <rect x={23} y={17} width={42} height={18} rx={2} fill="#94a3b8" stroke="#475569" strokeWidth={1} />
        <rect x={29} y={8} width={12} height={10} rx={1.5} fill="#1f242c" stroke="#0d1015" strokeWidth={0.9} />
      </g>
    );
  }
  if (type === 'toggle_sw') {
    return (
      <g>
        {[35, 44, 53].map((lx) => <line key={lx} x1={lx} y1={37} x2={lx} y2={48} stroke={LEAD} strokeWidth={2.2} strokeLinecap="round" />)}
        <rect x={28} y={24} width={32} height={14} rx={2} fill="#1d4ed8" stroke="#1e3a8a" strokeWidth={1} />
        <rect x={39} y={18} width={10} height={6} rx={1} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.8} />
        <line x1={44} y1={19} x2={52} y2={6} stroke="#e2e8f0" strokeWidth={3.6} strokeLinecap="round" />
        <circle cx={52} cy={6} r={2.2} fill="#cbd5e1" />
      </g>
    );
  }
  if (type === 'limit_sw') {
    return (
      <g>
        {[30, 44, 58].map((lx) => <line key={lx} x1={lx} y1={38} x2={lx} y2={48} stroke={LEAD} strokeWidth={2.3} strokeLinecap="round" />)}
        <rect x={20} y={19} width={48} height={20} rx={2} fill="#232830" stroke="#0d1015" strokeWidth={1} />
        <rect x={27} y={15} width={6} height={5} rx={1} fill="#dc2626" />
        <line x1={64} y1={18} x2={22} y2={10} stroke="#cbd5e1" strokeWidth={2.4} strokeLinecap="round" />
      </g>
    );
  }
  if (type === 'reed_sw') {
    return (
      <g>
        <line x1={6} y1={26} x2={82} y2={26} stroke={GOLD} strokeWidth={2} strokeLinecap="round" />
        <rect x={20} y={19} width={48} height={14} rx={7} fill="#ccfbf1" fillOpacity={0.45} stroke="#5eead4" strokeWidth={1} />
        <line x1={28} y1={24.5} x2={48} y2={24.5} stroke={GOLD_HI} strokeWidth={1.6} />
        <line x1={40} y1={27.5} x2={60} y2={27.5} stroke={GOLD_HI} strokeWidth={1.6} />
      </g>
    );
  }
  if (type === 'tilt_sw') {
    return (
      <g>
        <line x1={39} y1={34} x2={39} y2={48} stroke={LEAD} strokeWidth={2.2} strokeLinecap="round" />
        <line x1={49} y1={34} x2={49} y2={48} stroke={LEAD} strokeWidth={2.2} strokeLinecap="round" />
        <rect x={34} y={9} width={20} height={26} rx={6} fill={GOLD} stroke="#a16207" strokeWidth={1} />
        <rect x={34} y={29} width={20} height={6} rx={1.5} fill="#1f242c" />
      </g>
    );
  }
  if (type === 'dip_sw4') {
    return (
      <g>
        <rect x={16} y={12} width={56} height={28} rx={2.5} fill="#dc2626" stroke="#7f1d1d" strokeWidth={1} />
        {[25, 37, 49, 61].map((sx, i) => (
          <g key={sx}>
            <rect x={sx - 3.5} y={17} width={7} height={15} rx={1} fill="#7f1d1d" />
            <rect x={sx - 3} y={i % 2 === 0 ? 18 : 25} width={6} height={6} rx={0.8} fill="#f8fafc" />
          </g>
        ))}
      </g>
    );
  }
  if (type === 'potentiometer' || type === 'rotary_enc') {
    const isEnc = type === 'rotary_enc';
    return (
      <g>
        {[34, 44, 54].map((lx) => <line key={lx} x1={lx} y1={37} x2={lx} y2={48} stroke={LEAD} strokeWidth={2.2} strokeLinecap="round" />)}
        {isEnc ? (
          <rect x={27} y={13} width={34} height={26} rx={3} fill="#1d4ed8" stroke="#1e3a8a" strokeWidth={1} />
        ) : (
          <circle cx={44} cy={26} r={16} fill="#94a3b8" stroke="#475569" strokeWidth={1} />
        )}
        <circle cx={44} cy={26} r={9.5} fill="#cbd5e1" stroke="#475569" strokeWidth={1} />
        <circle cx={44} cy={26} r={6} fill={isEnc ? '#e2e8f0' : '#334155'} />
        <line x1={44} y1={26} x2={44} y2={19} stroke={isEnc ? '#475569' : '#f8fafc'} strokeWidth={1.6} strokeLinecap="round" />
      </g>
    );
  }
  if (type === 'joystick') {
    return (
      <g>
        <rect x={19} y={8} width={50} height={36} rx={3} fill="#1e242b" stroke="#0b0e12" strokeWidth={1} />
        <circle cx={44} cy={26} r={14} fill="#334155" stroke="#64748b" strokeWidth={1} />
        <circle cx={44} cy={26} r={9.5} fill="#181c22" stroke="#475569" strokeWidth={0.8} />
        {[15, 21, 27, 33, 39].map((py) => <rect key={py} x={68} y={py} width={6} height={2} fill={GOLD} />)}
      </g>
    );
  }
  if (type === 'ldr') {
    return (
      <g>
        <line x1={38} y1={35} x2={38} y2={48} stroke={LEAD} strokeWidth={2.2} strokeLinecap="round" />
        <line x1={50} y1={35} x2={50} y2={48} stroke={LEAD} strokeWidth={2.2} strokeLinecap="round" />
        <circle cx={44} cy={22} r={14.5} fill="#f3e5cc" stroke="#b08d57" strokeWidth={1.1} />
        <path d="M 33 17 h 22 v 3.5 h -22 v 3.5 h 22 v 3.5 h -22" fill="none" stroke="#c8372d" strokeWidth={1.7} strokeLinecap="round" />
      </g>
    );
  }
  if (type === 'dht22') {
    return (
      <g>
        {[34, 41, 47, 54].map((lx) => <line key={lx} x1={lx} y1={37} x2={lx} y2={48} stroke={LEAD} strokeWidth={2} strokeLinecap="round" />)}
        <rect x={28} y={7} width={32} height={31} rx={2.5} fill="#f1f5f9" stroke="#94a3b8" strokeWidth={1} />
        {[13, 19, 25, 31].map((y) => (
          <g key={y}>
            {[33, 40, 47, 54].map((x) => <rect key={x} x={x} y={y} width={4} height={3.5} rx={0.6} fill="#cbd5e1" />)}
          </g>
        ))}
      </g>
    );
  }
  if (type === 'hcsr04') {
    return (
      <g>
        <rect x={11} y={10} width={66} height={30} rx={2.5} fill="#1458a8" stroke="#0f2f5c" strokeWidth={1} />
        {[27, 61].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy={25} r={11.5} fill="#cbd5e1" stroke="#475569" strokeWidth={1.2} />
            <circle cx={cx} cy={25} r={8.2} fill="#475569" />
            <circle cx={cx} cy={25} r={3.5} fill="#94a3b8" />
          </g>
        ))}
        {[38, 42, 46, 50].map((px) => <rect key={px} x={px - 0.8} y={40} width={1.6} height={7} fill={LEAD} />)}
      </g>
    );
  }
  if (type === 'ir_rx') {
    return (
      <g>
        {[35, 44, 53].map((lx) => <line key={lx} x1={lx} y1={34} x2={lx} y2={48} stroke={LEAD} strokeWidth={2.2} strokeLinecap="round" />)}
        <rect x={30} y={11} width={28} height={24} rx={2.5} fill="#1f242c" stroke="#0b0e12" strokeWidth={1} />
        <circle cx={44} cy={23} r={8.5} fill="#111419" stroke="#475569" strokeWidth={1} />
        <line x1={33} y1={14} x2={55} y2={32} stroke="#94a3b8" strokeWidth={1.3} opacity={0.7} />
        <line x1={55} y1={14} x2={33} y2={32} stroke="#94a3b8" strokeWidth={1.3} opacity={0.7} />
      </g>
    );
  }
  if (type === 'pir_sensor') {
    return (
      <g>
        <rect x={18} y={10} width={52} height={32} rx={2.5} fill="#16794a" stroke="#14532d" strokeWidth={1} />
        <circle cx={44} cy={26} r={14} fill="#f8fafc" stroke="#cbd5e1" strokeWidth={1} />
        <circle cx={44} cy={26} r={9} fill="none" stroke="#cbd5e1" strokeWidth={0.9} />
        <line x1={30} y1={26} x2={58} y2={26} stroke="#cbd5e1" strokeWidth={0.8} />
        <line x1={44} y1={12} x2={44} y2={40} stroke="#cbd5e1" strokeWidth={0.8} />
      </g>
    );
  }
  if (type === 'mq_gas') {
    return (
      <g>
        <rect x={15} y={11} width={58} height={30} rx={2.5} fill="#1458a8" stroke="#0f2f5c" strokeWidth={1} />
        <circle cx={38} cy={26} r={12} fill="#94a3b8" stroke="#475569" strokeWidth={1.2} />
        <circle cx={38} cy={26} r={8.5} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.8} strokeDasharray="2 1.5" />
        {[17, 23, 29, 35].map((py) => <rect key={py} x={72} y={py} width={6} height={2} fill={GOLD} />)}
      </g>
    );
  }
  if (type === 'soil_moisture') {
    return (
      <g>
        <path d="M 14 14 H 56 L 76 22 V 30 L 56 38 H 14 Z" fill="#181c22" stroke="#0b0e12" strokeWidth={1} />
        <line x1={26} y1={21} x2={66} y2={21} stroke={GOLD} strokeWidth={2.6} strokeLinecap="round" />
        <line x1={26} y1={31} x2={66} y2={31} stroke={GOLD} strokeWidth={2.6} strokeLinecap="round" />
      </g>
    );
  }
  if (type === 'electret_mic') {
    return (
      <g>
        <line x1={39} y1={37} x2={39} y2={48} stroke={LEAD} strokeWidth={2.2} strokeLinecap="round" />
        <line x1={49} y1={37} x2={49} y2={48} stroke={LEAD} strokeWidth={2.2} strokeLinecap="round" />
        <circle cx={44} cy={23} r={14.5} fill="#cbd5e1" stroke="#64748b" strokeWidth={1.2} />
        <circle cx={44} cy={23} r={11.5} fill="#1e242b" />
        <circle cx={44} cy={23} r={3} fill="#334155" />
      </g>
    );
  }

  // ── 출력 / 액추에이터 / 디스플레이 ──
  if (type === 'buzzer') {
    return (
      <g>
        <circle cx={44} cy={26} r={17} fill="#1f242c" stroke="#0b0e12" strokeWidth={1.1} />
        <circle cx={44} cy={26} r={4.5} fill="#0b0d11" stroke="#475569" strokeWidth={1} />
        <text x={33} y={20} fontSize={8} fontWeight={800} fill="#e2e8f0">+</text>
      </g>
    );
  }
  if (type === 'piezo_disc') {
    return (
      <g>
        <circle cx={44} cy={26} r={18} fill="#eab308" stroke="#a16207" strokeWidth={1.1} />
        <circle cx={44} cy={26} r={12.5} fill="#f8fafc" stroke="#cbd5e1" strokeWidth={0.9} />
        <line x1={55} y1={36} x2={72} y2={44} stroke="#dc2626" strokeWidth={2} />
        <line x1={58} y1={32} x2={74} y2={38} stroke="#1f2937" strokeWidth={2} />
      </g>
    );
  }
  if (type === 'speaker') {
    return (
      <g>
        <circle cx={44} cy={26} r={18} fill="#262c36" stroke="#0f1318" strokeWidth={1.2} />
        <circle cx={44} cy={26} r={13} fill="#181c22" stroke="#475569" strokeWidth={1} />
        <circle cx={44} cy={26} r={6} fill="#334155" stroke="#64748b" strokeWidth={0.9} />
      </g>
    );
  }
  if (type === 'dc_motor') {
    return (
      <g>
        <rect x={14} y={23} width={14} height={6} rx={1.5} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.8} />
        <rect x={26} y={13} width={40} height={26} rx={4} fill="#cbd5e1" stroke="#64748b" strokeWidth={1} />
        <rect x={63} y={14} width={9} height={24} rx={2} fill="#f1f5f9" stroke="#94a3b8" strokeWidth={0.9} />
        <rect x={28} y={16} width={34} height={4} rx={1.5} fill="#ffffff" opacity={0.5} />
      </g>
    );
  }
  if (type === 'stepper_28byj') {
    return (
      <g>
        <rect x={18} y={22} width={52} height={8} rx={3} fill="#94a3b8" stroke="#475569" strokeWidth={0.8} />
        <circle cx={44} cy={26} r={16} fill="#cbd5e1" stroke="#475569" strokeWidth={1} />
        <rect x={34} y={37} width={20} height={7} rx={1.5} fill="#2563eb" />
        <circle cx={44} cy={21} r={4.2} fill={GOLD} stroke="#a16207" strokeWidth={0.9} />
      </g>
    );
  }
  if (type === 'vib_motor') {
    return (
      <g>
        <circle cx={40} cy={26} r={15} fill="#cbd5e1" stroke="#64748b" strokeWidth={1.1} />
        <circle cx={40} cy={26} r={10.5} fill="none" stroke="#94a3b8" strokeWidth={0.8} />
        <line x1={54} y1={22} x2={72} y2={19} stroke="#dc2626" strokeWidth={2.2} strokeLinecap="round" />
        <line x1={54} y1={30} x2={72} y2={33} stroke="#2563eb" strokeWidth={2.2} strokeLinecap="round" />
      </g>
    );
  }
  if (type === 'servo') {
    return (
      <g>
        <rect x={20} y={16} width={44} height={24} rx={2} fill="#2563eb" stroke="#1e3a8a" strokeWidth={1} />
        <rect x={14} y={20} width={56} height={5} rx={1} fill="#3b82f6" />
        <rect x={27} y={9} width={18} height={7} rx={3} fill="#f8fafc" stroke="#94a3b8" strokeWidth={0.9} />
        <circle cx={33} cy={12.5} r={2} fill="#cbd5e1" />
        <path d="M 64 34 H 78" stroke="#f97316" strokeWidth={2} />
        <path d="M 64 37 H 78" stroke="#dc2626" strokeWidth={2} />
        <path d="M 64 40 H 78" stroke="#78350f" strokeWidth={2} />
      </g>
    );
  }
  if (type === 'relay_5v') {
    return (
      <g>
        <rect x={20} y={8} width={48} height={36} rx={2.5} fill="#1d85d6" stroke="#155e99" strokeWidth={1} />
        <text x={44} y={24} textAnchor="middle" fontSize={7.6} fontWeight={700} fontFamily="monospace" fill="#eff6ff">SRD-05V</text>
        <text x={44} y={34} textAnchor="middle" fontSize={6.2} fontFamily="monospace" fill="#bfdbfe">10A 250VAC</text>
      </g>
    );
  }
  if (type === 'ssr_mod') {
    return (
      <g>
        <rect x={14} y={11} width={60} height={30} rx={2.5} fill="#1f242c" stroke="#0b0e12" strokeWidth={1} />
        <text x={44} y={25} textAnchor="middle" fontSize={7.5} fontWeight={700} fontFamily="monospace" fill="#f1f5f9">G3MB-202P</text>
        <text x={44} y={35} textAnchor="middle" fontSize={6.2} fill="#94a3b8">SSR 5V→AC</text>
      </g>
    );
  }
  if (type === 'seg7') {
    return (
      <g>
        <rect x={26} y={6} width={36} height={40} rx={2.5} fill="#262c36" stroke="#0f1318" strokeWidth={1} />
        <rect x={29} y={9} width={30} height={34} rx={1.5} fill="#111419" />
        <g stroke="#ef4444" strokeWidth={2.6} strokeLinecap="round">
          <line x1={37} y1={14} x2={49} y2={14} />
          <line x1={37} y1={26} x2={49} y2={26} />
          <line x1={37} y1={38} x2={49} y2={38} />
          <line x1={35} y1={16} x2={35} y2={24} />
          <line x1={51} y1={16} x2={51} y2={24} />
          <line x1={35} y1={28} x2={35} y2={36} />
          <line x1={51} y1={28} x2={51} y2={36} />
        </g>
        <circle cx={55} cy={38} r={1.8} fill="#ef4444" />
      </g>
    );
  }
  if (type === 'led_bar10') {
    return (
      <g>
        <rect x={12} y={15} width={64} height={22} rx={2} fill="#262c36" stroke="#0f1318" strokeWidth={1} />
        {Array.from({ length: 10 }, (_, i) => {
          const fill = i < 6 ? '#22c55e' : i < 8 ? '#eab308' : '#ef4444';
          return <rect key={i} x={15 + i * 5.9} y={19} width={4.2} height={14} rx={0.7} fill={fill} />;
        })}
      </g>
    );
  }
  if (type === 'ws2812_hdr') {
    return (
      <g>
        <rect x={10} y={16} width={68} height={20} rx={2} fill="#181c22" stroke="#334155" strokeWidth={0.9} />
        {[24, 44, 64].map((cx, i) => {
          const col = ['#ef4444', '#22c55e', '#3b82f6'][i];
          return (
            <g key={cx}>
              <rect x={cx - 6} y={20} width={12} height={12} rx={1.5} fill="#f8fafc" />
              <circle cx={cx} cy={26} r={4.2} fill={col} />
            </g>
          );
        })}
      </g>
    );
  }
  if (type === 'oled_i2c') {
    return (
      <g>
        <rect x={15} y={8} width={58} height={36} rx={2.5} fill="#1458a8" stroke="#0f2f5c" strokeWidth={1} />
        <rect x={19} y={14} width={50} height={26} rx={1.5} fill="#090c12" stroke="#334155" strokeWidth={0.8} />
        <line x1={23} y1={19} x2={45} y2={19} stroke="#facc15" strokeWidth={1.6} />
        <polyline points="23,34 31,27 39,31 48,23 57,28 65,24" fill="none" stroke="#38bdf8" strokeWidth={1.6} />
      </g>
    );
  }
  if (type === 'lcd_1602_i2c' || type === 'lcd_1602') {
    return (
      <g>
        <rect x={9} y={10} width={70} height={32} rx={2.5} fill="#166534" stroke="#14532d" strokeWidth={1} />
        <rect x={13} y={14} width={62} height={24} rx={1.5} fill="#181c22" />
        <rect x={16} y={17} width={56} height={18} rx={1} fill="#84cc16" />
        <text x={44} y={25} textAnchor="middle" fontSize={6.2} fontWeight={700} fontFamily="monospace" fill="#1a2e05">16x2 LCD</text>
        <text x={44} y={32} textAnchor="middle" fontSize={5.5} fontFamily="monospace" fill="#365314">{type === 'lcd_1602_i2c' ? 'I2C 4-PIN' : 'HD44780 16P'}</text>
      </g>
    );
  }
  if (type === 'tft_spi') {
    return (
      <g>
        <rect x={16} y={8} width={56} height={36} rx={2.5} fill="#b91c1c" stroke="#7f1d1d" strokeWidth={1} />
        <rect x={21} y={12} width={46} height={28} rx={1.5} fill="#0f172a" />
        <rect x={24} y={15} width={18} height={10} rx={1} fill="#38bdf8" />
        <rect x={45} y={15} width={19} height={10} rx={1} fill="#f43f5e" />
        <rect x={24} y={28} width={40} height={9} rx={1} fill="#22c55e" />
      </g>
    );
  }

  // ── 연결 / 터미널 / 헤더 / JST / 특수 커넥터 ──
  if (type === 'power_in' || type === 'terminal2') return renderTerminal(2);
  if (type === 'terminal3') return renderTerminal(3);
  if (type === 'terminal4') return renderTerminal(4);
  if (type === 'solar_in') return renderTerminal(2, '#1d4ed8', ['+', '-']);
  if (type === 'ac_in') return renderTerminal(3, '#334155', ['L', 'N', 'PE']);
  if (type === 'header2x4' || /^header2x(\d+)$/.test(type)) {
    const m = type.match(/^header2x(\d+)$/);
    return renderPinHeader(m ? Number(m[1]) : 4, 2, false);
  }
  if (/^header(\d+)$/.test(type)) {
    const m = type.match(/^header(\d+)$/);
    return renderPinHeader(m ? Number(m[1]) : 4, 1, false);
  }
  if (/^jst_xh(\d+)$/.test(type)) {
    const m = type.match(/^jst_xh(\d+)$/);
    return renderJstXh(m ? Number(m[1]) : 2);
  }
  if (type === 'audio_jack') {
    return (
      <g>
        <rect x={26} y={11} width={40} height={30} rx={2.5} fill="#20252d" stroke="#0b0e12" strokeWidth={1} />
        <rect x={16} y={18} width={11} height={16} rx={2} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.9} />
        <circle cx={21} cy={26} r={4.5} fill="#0b0d11" />
        <text x={47} y={29} textAnchor="middle" fontSize={7.2} fontWeight={700} fill="#94a3b8">3.5mm</text>
      </g>
    );
  }
  if (type === 'usb_type_b') {
    return (
      <g>
        <rect x={26} y={9} width={36} height={34} rx={3} fill="#cbd5e1" stroke="#64748b" strokeWidth={1.1} />
        <polygon points="34,15 54,15 57,19 57,36 31,36 31,19" fill="#181c22" />
        <rect x={38} y={23} width={12} height={6} rx={1} fill="#f8fafc" />
      </g>
    );
  }
  if (type === 'midi_din5') {
    return (
      <g>
        <rect x={24} y={8} width={40} height={36} rx={4} fill="#1f242c" stroke="#0b0e12" strokeWidth={1} />
        <circle cx={44} cy={26} r={14} fill="#0f1318" stroke="#64748b" strokeWidth={1.2} />
        {[180, 135, 90, 45, 0].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          return <circle key={deg} cx={44 + Math.cos(rad) * 8} cy={28 - Math.sin(rad) * 8} r={1.8} fill={LEAD} />;
        })}
      </g>
    );
  }
  if (type === 'rca_jack') {
    return (
      <g>
        <rect x={30} y={11} width={36} height={30} rx={2.5} fill="#20252d" stroke="#0b0e12" strokeWidth={1} />
        <circle cx={34} cy={26} r={12} fill="#cbd5e1" stroke="#64748b" strokeWidth={1} />
        <circle cx={34} cy={26} r={8.5} fill="#dc2626" />
        <circle cx={34} cy={26} r={4} fill="#111419" />
      </g>
    );
  }
  if (type === 'bnc_conn') {
    return (
      <g>
        <rect x={38} y={11} width={30} height={30} rx={2.5} fill="#f1f5f9" stroke="#94a3b8" strokeWidth={1} />
        <rect x={16} y={17} width={24} height={18} rx={2.5} fill="#cbd5e1" stroke="#64748b" strokeWidth={1} />
        <circle cx={26} cy={15.5} r={2} fill="#94a3b8" />
        <circle cx={26} cy={36.5} r={2} fill="#94a3b8" />
        <circle cx={20} cy={26} r={5} fill="#111419" />
        <circle cx={20} cy={26} r={1.8} fill={GOLD} />
      </g>
    );
  }
  if (type === 'rj45_jack') {
    return (
      <g>
        <rect x={24} y={8} width={40} height={36} rx={2.5} fill="#94a3b8" stroke="#475569" strokeWidth={1.1} />
        <path d="M 31 15 H 57 V 31 H 51 V 35 H 48 V 38 H 40 V 35 H 37 V 31 H 31 Z" fill="#0f1318" />
        {[34, 37, 40, 43, 46, 49, 52, 55].map((x) => (
          <line key={x} x1={x} y1={16} x2={x} y2={22} stroke={GOLD} strokeWidth={1.2} />
        ))}
      </g>
    );
  }
  if (type === 'db9_conn') {
    return (
      <g>
        <rect x={10} y={13} width={68} height={26} rx={3} fill="#cbd5e1" stroke="#64748b" strokeWidth={1} />
        <circle cx={17} cy={26} r={3.2} fill="#334155" />
        <circle cx={71} cy={26} r={3.2} fill="#334155" />
        <polygon points="24,17 64,17 60,35 28,35" fill="#1d4ed8" stroke="#1e3a8a" strokeWidth={0.9} />
        {[30, 37, 44, 51, 58].map((x) => <circle key={x} cx={x} cy={22.5} r={1.6} fill={GOLD} />)}
        {[33.5, 40.5, 47.5, 54.5].map((x) => <circle key={x} cx={x} cy={30} r={1.6} fill={GOLD} />)}
      </g>
    );
  }
  if (type === 'test_point') {
    return (
      <g>
        <ellipse cx={44} cy={38} rx={12} ry={4.5} fill="#d97706" stroke="#92400e" strokeWidth={0.9} />
        <line x1={44} y1={37} x2={44} y2={23} stroke={GOLD} strokeWidth={3} />
        <circle cx={44} cy={17} r={7} fill="none" stroke={GOLD} strokeWidth={3} />
        <text x={64} y={24} fontSize={7.5} fontWeight={700} fontFamily="monospace" fill="#94a3b8">TP</text>
      </g>
    );
  }

  return null;
}

export const PartThumb = memo(function PartThumb({ type, value, className }: PartThumbProps) {
  const graphic = renderPartGraphic(type, value ?? '');
  return (
    <svg
      className={className ? `part-thumb ${className}` : 'part-thumb'}
      viewBox="0 0 88 52"
      aria-hidden="true"
    >
      {graphic ?? (
        <g>
          <rect x={22} y={14} width={44} height={24} rx={3} fill="#334155" stroke="#64748b" strokeWidth={1} />
          <text x={44} y={29} textAnchor="middle" fontSize={7.5} fontFamily="monospace" fill="#cbd5e1">{type}</text>
        </g>
      )}
    </svg>
  );
});
