#!/usr/bin/env tsx
// ezBoard MCP (Model Context Protocol) Server — stdio JSON-RPC 2.0
// Claude Code, Claude Desktop, Cursor 등 MCP 클라이언트에서 ezBoard PCB 엔진을 직접 호출할 수 있다.
// 주의: stdout은 JSON-RPC 프로토콜 전용이므로 로그/오류는 반드시 stderr로만 출력한다.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import type { Net, Part, Project, SilkText, Track, Via } from '../src/types';
import type { AiCircuit } from '../src/lib/ai';
import { buildFromCircuit } from '../src/lib/build';
import { runDrc } from '../src/lib/drc';
import { EXAMPLES } from '../src/lib/examples';
import { autoPlace } from '../src/lib/geometry';
import { bomItems, buildBom, buildGerbers } from '../src/lib/gerber';
import { exportKicadPcb } from '../src/lib/kicad';
import { LIBRARY, LIBRARY_LIST, librarySummary } from '../src/lib/library';
import { renderPcbSvg, renderSchematicSvg, renderTrueScaleSvg } from '../src/lib/renderSvg';
import { autoRoute, routeSingleNet } from '../src/lib/router';
import { analyzeMcuPins, detectMcu, generateStarterFirmware } from '../src/lib/firmware';

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

type ToolContent =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mimeType: string };

interface ToolResponse {
  content: ToolContent[];
}

const PKG_VERSION = (() => {
  try {
    const dir = dirname(fileURLToPath(import.meta.url));
    const pkg = JSON.parse(readFileSync(join(dir, '..', 'package.json'), 'utf8')) as { version?: string };
    return pkg.version || '1.0.0';
  } catch {
    return '1.0.0';
  }
})();

const SERVER_INFO = { name: 'ezboard-mcp', version: PKG_VERSION };
const DEFAULT_PROTOCOL = '2024-11-05';

function normalizeProject(raw: unknown): Project {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid project object');
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.parts)) throw new Error('Project is missing "parts" array');
  const bw = Number((r.board as { width?: unknown } | undefined)?.width);
  const bh = Number((r.board as { height?: unknown } | undefined)?.height);
  const board = {
    width: Number.isFinite(bw) ? Math.min(200, Math.max(10, bw)) : 50,
    height: Number.isFinite(bh) ? Math.min(200, Math.max(10, bh)) : 40,
  };
  const parts: Part[] = r.parts
    .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object' && typeof (p as Record<string, unknown>).ref === 'string' && typeof (p as Record<string, unknown>).type === 'string')
    .map((p) => ({
      ref: String(p.ref),
      type: String(p.type),
      value: typeof p.value === 'string' ? p.value : (LIBRARY[String(p.type)]?.defaultValue ?? ''),
      x: Number.isFinite(Number(p.x)) ? Number(p.x) : 0,
      y: Number.isFinite(Number(p.y)) ? Number(p.y) : 0,
      rot: Number.isFinite(Number(p.rot)) ? (((Math.round(Number(p.rot) / 90) * 90) % 360) + 360) % 360 : 0,
      note: typeof p.note === 'string' ? p.note : undefined,
      locked: p.locked === true ? true : undefined,
    }));
  const nets: Net[] = Array.isArray(r.nets)
    ? r.nets
      .filter((n): n is { name: string; pins: unknown[]; width?: unknown } => !!n && typeof n === 'object' && typeof (n as { name?: unknown }).name === 'string' && Array.isArray((n as { pins?: unknown }).pins))
      .map((n) => {
        const w = Number(n.width);
        const out: Net = { name: n.name, pins: n.pins.map(String) };
        if (Number.isFinite(w) && w >= 0.25 && w <= 3.0) out.width = Math.round(w * 100) / 100;
        return out;
      })
    : [];
  const tracks: Track[] = Array.isArray(r.tracks)
    ? (r.tracks as unknown[])
      .filter((tr): tr is Record<string, unknown> => !!tr && typeof tr === 'object')
      .map((tr) => {
        const pts: [number, number][] = Array.isArray(tr.points)
          ? (tr.points as unknown[])
            .filter((pt): pt is [unknown, unknown] => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(Number(pt[0])) && Number.isFinite(Number(pt[1])))
            .map((pt) => [Number(pt[0]), Number(pt[1])] as [number, number])
          : [];
        const w = Number(tr.width);
        return {
          net: typeof tr.net === 'string' ? tr.net : '',
          layer: tr.layer === 'bottom' ? 'bottom' as const : 'top' as const,
          width: Number.isFinite(w) ? Math.min(3.0, Math.max(0.25, w)) : 0.4,
          points: pts,
        };
      })
      .filter((tr) => tr.net.length > 0 && tr.points.length >= 2)
    : [];
  const vias: Via[] = Array.isArray(r.vias)
    ? (r.vias as unknown[])
      .filter((v): v is Record<string, unknown> => !!v && typeof v === 'object' && typeof (v as Record<string, unknown>).net === 'string' && Number.isFinite(Number((v as Record<string, unknown>).x)) && Number.isFinite(Number((v as Record<string, unknown>).y)))
      .map((v) => ({ net: String(v.net), x: Number(v.x), y: Number(v.y) }))
      .filter((v) => v.net.length > 0)
    : [];
  let sch: Project['sch'];
  if (r.sch && typeof r.sch === 'object' && !Array.isArray(r.sch)) {
    const cleanSch: Record<string, { x: number; y: number; rot: number }> = {};
    for (const [ref, entry] of Object.entries(r.sch as Record<string, unknown>)) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      const sx = Number(e.x), sy = Number(e.y), sr = Number(e.rot);
      if (!Number.isFinite(sx) || !Number.isFinite(sy)) continue;
      cleanSch[ref] = {
        x: sx,
        y: sy,
        rot: Number.isFinite(sr) ? (((Math.round(sr / 90) * 90) % 360) + 360) % 360 : 0,
      };
    }
    if (Object.keys(cleanSch).length) sch = cleanSch;
  }
  const texts: SilkText[] | undefined = Array.isArray(r.texts)
    ? (r.texts as unknown[])
      .filter((t): t is Record<string, unknown> => !!t && typeof t === 'object' && typeof (t as Record<string, unknown>).text === 'string' && Number.isFinite(Number((t as Record<string, unknown>).x)) && Number.isFinite(Number((t as Record<string, unknown>).y)))
      .map((t, idx) => {
        const sz = Number(t.size);
        const text = String(t.text).trim().slice(0, 40);
        return {
          id: typeof t.id === 'string' && t.id ? t.id : `txt-${idx + 1}`,
          text,
          x: Number(t.x),
          y: Number(t.y),
          size: Number.isFinite(sz) ? Math.min(6, Math.max(0.8, sz)) : 1.5,
          layer: t.layer === 'bottom' ? 'bottom' as const : 'top' as const,
        };
      })
      .filter((t) => t.text.length > 0)
    : undefined;
  return {
    name: typeof r.name === 'string' && r.name.trim() ? r.name.trim() : 'ezBoard Project',
    board,
    parts,
    nets,
    tracks,
    vias,
    sch,
    texts: texts?.length ? texts : undefined,
    pour: typeof r.pour === 'boolean' ? r.pour : true,
    holes: typeof r.holes === 'boolean' ? r.holes : false,
  };
}

function loadProjectArg(args: Record<string, unknown>): Project {
  if (args.project && typeof args.project === 'object') {
    return normalizeProject(args.project);
  }
  if (typeof args.projectPath === 'string' && args.projectPath.trim()) {
    const abs = resolve(args.projectPath);
    const raw = JSON.parse(readFileSync(abs, 'utf8'));
    return normalizeProject(raw);
  }
  throw new Error('Provide either "project" (JSON object) or "projectPath" (path to .ezboard.json)');
}

function writeTextFile(filePath: string, content: string): string {
  const abs = resolve(filePath);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content, 'utf8');
  return abs;
}

const TOOLS = [
  {
    name: 'ezboard_list_parts',
    description: `Search and list available through-hole (THT) components in the ezBoard library (${LIBRARY_LIST.length} parts) with pin names, footprints, default values, and antenna keepout info.`,
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional search substring matching type, name, description, or footprint (e.g. "esp32", "jst", "relay", "led")' },
        category: { type: 'string', description: 'Optional category filter' },
      },
    },
  },
  {
    name: 'ezboard_build_circuit',
    description: 'Build a complete ezBoard PCB project from a circuit spec (parts + nets). Automatically places parts, auto-routes 2-layer tracks/vias (respecting custom net widths and ESP32 antenna keepouts), runs DRC/ERC, and optionally saves .ezboard.json.',
    inputSchema: {
      type: 'object',
      required: ['parts', 'nets'],
      properties: {
        name: { type: 'string', description: 'Project title (printed on silkscreen)' },
        board: {
          type: 'object',
          properties: {
            width: { type: 'number', description: 'Board width in mm (10..200)' },
            height: { type: 'number', description: 'Board height in mm (10..200)' },
          },
        },
        parts: {
          type: 'array',
          description: 'List of parts using types from ezboard_list_parts',
          items: {
            type: 'object',
            required: ['ref', 'type'],
            properties: {
              ref: { type: 'string' },
              type: { type: 'string' },
              value: { type: 'string' },
              note: { type: 'string' },
            },
          },
        },
        nets: {
          type: 'array',
          description: 'List of electrical nets with "REF.PIN" strings and optional custom trace width (mm)',
          items: {
            type: 'object',
            required: ['name', 'pins'],
            properties: {
              name: { type: 'string' },
              pins: { type: 'array', items: { type: 'string' } },
              width: { type: 'number', description: 'Optional custom trace width in mm (0.25..3.0)' },
            },
          },
        },
        pour: { type: 'boolean', description: 'Enable GND copper pour (default true)' },
        holes: { type: 'boolean', description: 'Add M3 corner mounting holes (default false)' },
        outputPath: { type: 'string', description: 'Optional file path to save the resulting .ezboard.json project' },
      },
    },
  },
  {
    name: 'ezboard_run_drc',
    description: 'Run full Design Rule Check (DRC) & Electrical Rule Check (ERC) on an ezBoard project — checks overlaps, board bounds, clearance, unrouted nets, shorts, LED series resistors, capacitor polarity, 3.3V/5V voltage mix, I2C pull-ups, decoupling caps, and antenna keepouts.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'object', description: 'ezBoard Project JSON object' },
        projectPath: { type: 'string', description: 'Path to an .ezboard.json file' },
      },
    },
  },
  {
    name: 'ezboard_reroute',
    description: 'Re-place (optional) and re-route all nets or a single net (`netName`) of a PCB project, optionally updating board size, GND pour, or M3 mounting holes.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'object', description: 'ezBoard Project JSON object' },
        projectPath: { type: 'string', description: 'Path to an .ezboard.json file' },
        netName: { type: 'string', description: 'Optional: re-route ONLY this net while preserving all other nets tracks/vias' },
        autoPlace: { type: 'boolean', description: 'Re-run auto placement before routing (respects locked parts; default false)' },
        board: {
          type: 'object',
          properties: {
            width: { type: 'number' },
            height: { type: 'number' },
          },
        },
        pour: { type: 'boolean' },
        holes: { type: 'boolean' },
        outputPath: { type: 'string', description: 'Optional path to save updated .ezboard.json' },
      },
    },
  },
  {
    name: 'ezboard_patch_project',
    description: 'Incrementally edit an existing ezBoard project (add/update/remove parts or nets, move/lock parts) while preserving manual placements and locked components, then re-route and run DRC.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'object', description: 'ezBoard Project JSON object' },
        projectPath: { type: 'string', description: 'Path to an .ezboard.json file' },
        removeParts: { type: 'array', items: { type: 'string' }, description: 'Part refs to remove (also pruned from nets)' },
        upsertParts: {
          type: 'array',
          description: 'Parts to add or update in place (preserves existing coordinates/lock unless specified)',
          items: {
            type: 'object',
            required: ['ref'],
            properties: {
              ref: { type: 'string' },
              type: { type: 'string' },
              value: { type: 'string' },
              note: { type: 'string' },
              x: { type: 'number' },
              y: { type: 'number' },
              rot: { type: 'number' },
              locked: { type: 'boolean' },
            },
          },
        },
        removeNets: { type: 'array', items: { type: 'string' }, description: 'Net names to remove' },
        upsertNets: {
          type: 'array',
          description: 'Nets to add or replace by name',
          items: {
            type: 'object',
            required: ['name', 'pins'],
            properties: {
              name: { type: 'string' },
              pins: { type: 'array', items: { type: 'string' } },
              width: { type: 'number' },
            },
          },
        },
        autoPlaceNew: { type: 'boolean', description: 'Auto-place newly added parts without moving existing parts (default true)' },
        reroute: { type: 'boolean', description: 'Re-route after applying patch (default true)' },
        outputPath: { type: 'string', description: 'Optional path to save updated .ezboard.json' },
      },
    },
  },
  {
    name: 'ezboard_export_gerber',
    description: 'Generate JLCPCB / PCBWay manufacturing files (RS-274X Gerbers, Excellon PTH/NPTH drill files, and BOM.csv) from an ezBoard project. Optionally writes files + gerber.zip to outputDir.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'object', description: 'ezBoard Project JSON object' },
        projectPath: { type: 'string', description: 'Path to an .ezboard.json file' },
        outputDir: { type: 'string', description: 'Optional directory path to write Gerber files, BOM.csv, and gerber.zip' },
        includeContent: { type: 'boolean', description: 'Include full Gerber file text inline in JSON response (default: true if outputDir is omitted, false otherwise)' },
      },
    },
  },
  {
    name: 'ezboard_export_kicad',
    description: 'Export an ezBoard project to a KiCad 8 (.kicad_pcb) S-expression board file with footprints, pads, tracks, vias, mounting holes, antenna keepouts, and GND pour zones.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'object', description: 'ezBoard Project JSON object' },
        projectPath: { type: 'string', description: 'Path to an .ezboard.json file' },
        outputPath: { type: 'string', description: 'Optional path to save .kicad_pcb file' },
      },
    },
  },
  {
    name: 'ezboard_render_svg',
    description: 'Render standalone SVG artwork of the PCB (edit view, realistic front/back, or 1:1 true-scale print verification with calibration ruler) or the schematic.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'object', description: 'ezBoard Project JSON object' },
        projectPath: { type: 'string', description: 'Path to an .ezboard.json file' },
        kind: {
          type: 'string',
          enum: ['pcb_edit', 'pcb_real', 'pcb_real_back', 'schematic', 'true_scale'],
          description: 'Render mode (default: pcb_edit)',
        },
        outputPath: { type: 'string', description: 'Optional path to save the .svg file' },
      },
    },
  },
  {
    name: 'ezboard_render_png',
    description: 'Render a rasterized PNG image of the PCB or schematic and return it as a multimodal MCP image block so AI agents can visually inspect layout, silkscreen, and routing quality.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'object', description: 'ezBoard Project JSON object' },
        projectPath: { type: 'string', description: 'Path to an .ezboard.json file' },
        kind: {
          type: 'string',
          enum: ['pcb_edit', 'pcb_real', 'pcb_real_back', 'schematic', 'true_scale'],
          description: 'Render mode (default: pcb_real)',
        },
        width: { type: 'number', description: 'Output PNG width in pixels (400..2400, default 1200)' },
        outputPath: { type: 'string', description: 'Optional path to save the .png file' },
      },
    },
  },
  {
    name: 'ezboard_generate_firmware',
    description: 'Analyze MCU (Arduino Nano, Pro Mini, ESP32 DevKit, ESP32-S3 SuperMini, Wemos D1 Mini, Seeed XIAO ESP32C3, Raspberry Pi Pico, STM32 Blue Pill, Teensy 4.0, ATtiny85, ATmega328P) pin connections in an ezBoard project and generate a pin-mapped starter sketch (.ino or MicroPython).',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'object', description: 'ezBoard Project JSON object' },
        projectPath: { type: 'string', description: 'Path to an .ezboard.json file' },
        lang: { type: 'string', enum: ['ko', 'en'], description: 'Explanation language (default: en)' },
      },
    },
  },
];

const RESOURCES = [
  {
    uri: 'ezboard://library/summary',
    name: 'ezBoard THT Component Library Summary',
    description: 'Complete list of supported through-hole parts and exact pin names for circuit JSON generation',
    mimeType: 'text/plain',
  },
  {
    uri: 'ezboard://examples',
    name: 'ezBoard Example Circuits',
    description: 'Verified starter circuit definitions (LED, timer, Arduino, ESP32, 12V relay boards)',
    mimeType: 'application/json',
  },
];

const PROMPTS = [
  {
    name: 'design_tht_pcb',
    description: 'End-to-end guided workflow to design, verify (DRC + visual PNG), and export a JLCPCB-ready through-hole PCB',
    arguments: [
      { name: 'requirement', description: 'Plain-language hardware requirement (e.g. "ESP32 DHT22 + OLED monitor powered by USB-C")', required: true },
    ],
  },
  {
    name: 'review_and_fix_pcb',
    description: 'Audit an existing ezBoard project file via DRC/ERC and visual PNG inspection, then fix issues incrementally with ezboard_patch_project',
    arguments: [
      { name: 'projectPath', description: 'Path to an existing .ezboard.json file', required: true },
    ],
  },
];

async function callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case 'ezboard_list_parts': {
      const q = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
      const cat = typeof args.category === 'string' ? args.category.trim().toLowerCase() : '';
      const items = LIBRARY_LIST.filter((d) => {
        if (cat && d.category.toLowerCase() !== cat) return false;
        if (!q) return true;
        const hay = `${d.type} ${d.name} ${d.category} ${d.defaultValue} ${d.desc} ${d.footprint.name}`.toLowerCase();
        return hay.includes(q);
      }).map((d) => ({
        type: d.type,
        name: d.name,
        category: d.category,
        prefix: d.prefix,
        defaultValue: d.defaultValue,
        footprint: d.footprint.name,
        sizeMm: { w: d.footprint.w, h: d.footprint.h },
        pins: [...new Set(d.footprint.pads.map((p) => p.pin))],
        hasKeepout: Boolean(d.footprint.keepout?.length),
      }));
      return { count: items.length, totalLibrarySize: LIBRARY_LIST.length, parts: items };
    }

    case 'ezboard_build_circuit': {
      if (!Array.isArray(args.parts) || !Array.isArray(args.nets)) {
        throw new Error('"parts" and "nets" arrays are required');
      }
      const unknown: string[] = [];
      const parts = (args.parts as Record<string, unknown>[]).map((p) => {
        const ref = String(p.ref ?? '').trim();
        const type = String(p.type ?? '').trim();
        if (!ref || !type) throw new Error('Each part must have "ref" and "type"');
        if (!LIBRARY[type]) unknown.push(`${ref}:${type}`);
        return {
          ref,
          type,
          value: typeof p.value === 'string' ? p.value : undefined,
          note: typeof p.note === 'string' ? p.note : undefined,
        };
      });
      if (unknown.length) {
        throw new Error(`Unknown part type(s): ${unknown.join(', ')}. Call ezboard_list_parts first.`);
      }
      const nets: Net[] = (args.nets as Record<string, unknown>[]).map((n) => {
        const netName = String(n.name ?? '').trim();
        const pins = Array.isArray(n.pins) ? n.pins.map((x) => String(x).trim()).filter(Boolean) : [];
        if (!netName || !pins.length) throw new Error('Each net must have non-empty "name" and "pins"');
        const out: Net = { name: netName, pins };
        const w = Number(n.width);
        if (Number.isFinite(w) && w >= 0.25 && w <= 3.0) out.width = Math.round(w * 100) / 100;
        return out;
      });
      const bArg = args.board as { width?: unknown; height?: unknown } | undefined;
      const bw = Number(bArg?.width), bh = Number(bArg?.height);
      const board = Number.isFinite(bw) && Number.isFinite(bh) && bw > 0 && bh > 0 ? { width: bw, height: bh } : undefined;
      const circuit: AiCircuit = {
        name: typeof args.name === 'string' && args.name.trim() ? args.name.trim() : 'ezBoard Circuit',
        board,
        parts,
        nets,
      };
      const base: Project = {
        name: circuit.name!,
        board: board ?? { width: 50, height: 40 },
        parts: [],
        nets: [],
        tracks: [],
        vias: [],
        pour: typeof args.pour === 'boolean' ? args.pour : true,
        holes: typeof args.holes === 'boolean' ? args.holes : false,
      };
      const { project, route, grown } = buildFromCircuit(base, circuit);
      const issues = runDrc(project);
      const bom = bomItems(project);
      let savedPath: string | undefined;
      if (typeof args.outputPath === 'string' && args.outputPath.trim()) {
        savedPath = writeTextFile(args.outputPath, JSON.stringify(project, null, 2));
      }
      return {
        savedPath,
        grown,
        board: project.board,
        route: {
          routed: route.failed.length === 0,
          failedCount: route.failed.length,
          failed: route.failed,
          tracks: route.tracks.length,
          vias: route.vias.length,
        },
        drc: {
          ok: !issues.some((i) => i.level === 'error'),
          errors: issues.filter((i) => i.level === 'error').length,
          warnings: issues.filter((i) => i.level === 'warning').length,
          issues,
        },
        bom,
        project,
      };
    }

    case 'ezboard_run_drc': {
      const project = loadProjectArg(args);
      const issues = runDrc(project);
      const errors = issues.filter((i) => i.level === 'error');
      const warnings = issues.filter((i) => i.level === 'warning');
      const infos = issues.filter((i) => i.level === 'info');
      return {
        ok: errors.length === 0,
        errorCount: errors.length,
        warningCount: warnings.length,
        infoCount: infos.length,
        issues,
      };
    }

    case 'ezboard_reroute': {
      let project = loadProjectArg(args);
      const bArg = args.board as { width?: unknown; height?: unknown } | undefined;
      if (bArg && Number.isFinite(Number(bArg.width)) && Number.isFinite(Number(bArg.height))) {
        project = {
          ...project,
          board: {
            width: Math.min(200, Math.max(10, Math.round(Number(bArg.width)))),
            height: Math.min(200, Math.max(10, Math.round(Number(bArg.height)))),
          },
        };
      }
      if (typeof args.pour === 'boolean') project = { ...project, pour: args.pour };
      if (typeof args.holes === 'boolean') project = { ...project, holes: args.holes };
      const netName = typeof args.netName === 'string' && args.netName.trim() ? args.netName.trim() : '';
      if (args.autoPlace === true && !netName) {
        project = autoPlace({ ...project, tracks: [], vias: [] }, new Set());
      }
      const route = netName
        ? routeSingleNet(project, netName)
        : autoRoute({ ...project, tracks: [], vias: [] });
      project = { ...project, tracks: route.tracks, vias: route.vias };
      const issues = runDrc(project);
      let savedPath: string | undefined;
      if (typeof args.outputPath === 'string' && args.outputPath.trim()) {
        savedPath = writeTextFile(args.outputPath, JSON.stringify(project, null, 2));
      }
      return {
        savedPath,
        netName: netName || undefined,
        route: {
          failedCount: route.failed.length,
          failed: route.failed,
          tracks: route.tracks.length,
          vias: route.vias.length,
        },
        drc: {
          ok: !issues.some((i) => i.level === 'error'),
          errors: issues.filter((i) => i.level === 'error').length,
          warnings: issues.filter((i) => i.level === 'warning').length,
          issues,
        },
        project,
      };
    }

    case 'ezboard_patch_project': {
      let project = loadProjectArg(args);
      const addedParts: string[] = [];
      const updatedParts: string[] = [];
      const removedParts: string[] = [];
      const updatedNets: string[] = [];

      // 1. Remove parts (and prune their pins from nets)
      const rmParts = new Set(Array.isArray(args.removeParts) ? (args.removeParts as unknown[]).map((x) => String(x).trim().toLowerCase()).filter(Boolean) : []);
      let parts = project.parts.filter((p) => {
        if (rmParts.has(p.ref.toLowerCase())) { removedParts.push(p.ref); return false; }
        return true;
      });
      let nets = project.nets.map((n) => ({
        ...n,
        pins: n.pins.filter((pin) => {
          const dot = pin.lastIndexOf('.');
          const r = dot >= 0 ? pin.slice(0, dot).trim().toLowerCase() : '';
          return !rmParts.has(r);
        }),
      })).filter((n) => n.pins.length > 1);

      // 2. Upsert parts
      const keepRefs = new Set(parts.map((p) => p.ref));
      if (Array.isArray(args.upsertParts)) {
        for (const raw of args.upsertParts as Record<string, unknown>[]) {
          const ref = String(raw.ref ?? '').trim();
          if (!ref) throw new Error('Each upsertParts entry requires "ref"');
          const idx = parts.findIndex((p) => p.ref.toLowerCase() === ref.toLowerCase());
          if (idx >= 0) {
            const cur = parts[idx];
            const nextType = typeof raw.type === 'string' && raw.type.trim() ? raw.type.trim() : cur.type;
            if (!LIBRARY[nextType]) throw new Error(`Unknown part type "${nextType}" for ${ref}`);
            parts[idx] = {
              ...cur,
              type: nextType,
              value: typeof raw.value === 'string' ? raw.value : cur.value,
              note: typeof raw.note === 'string' ? raw.note : cur.note,
              x: Number.isFinite(Number(raw.x)) ? Number(raw.x) : cur.x,
              y: Number.isFinite(Number(raw.y)) ? Number(raw.y) : cur.y,
              rot: Number.isFinite(Number(raw.rot)) ? (((Math.round(Number(raw.rot) / 90) * 90) % 360) + 360) % 360 : cur.rot,
              locked: typeof raw.locked === 'boolean' ? (raw.locked ? true : undefined) : cur.locked,
            };
            updatedParts.push(ref);
          } else {
            const type = String(raw.type ?? '').trim();
            if (!type || !LIBRARY[type]) throw new Error(`Unknown or missing part type "${type}" for new part ${ref}`);
            const hasCoords = Number.isFinite(Number(raw.x)) && Number.isFinite(Number(raw.y));
            parts.push({
              ref,
              type,
              value: typeof raw.value === 'string' ? raw.value : LIBRARY[type].defaultValue,
              note: typeof raw.note === 'string' ? raw.note : undefined,
              x: hasCoords ? Number(raw.x) : 0,
              y: hasCoords ? Number(raw.y) : 0,
              rot: Number.isFinite(Number(raw.rot)) ? (((Math.round(Number(raw.rot) / 90) * 90) % 360) + 360) % 360 : 0,
              locked: raw.locked === true ? true : undefined,
            });
            if (hasCoords) keepRefs.add(ref);
            addedParts.push(ref);
          }
        }
      }

      // 3. Remove & upsert nets
      const rmNets = new Set(Array.isArray(args.removeNets) ? (args.removeNets as unknown[]).map((x) => String(x).trim()) : []);
      if (rmNets.size) nets = nets.filter((n) => !rmNets.has(n.name));
      if (Array.isArray(args.upsertNets)) {
        for (const raw of args.upsertNets as Record<string, unknown>[]) {
          const nName = String(raw.name ?? '').trim();
          const pins = Array.isArray(raw.pins) ? raw.pins.map((x) => String(x).trim()).filter(Boolean) : [];
          if (!nName || !pins.length) throw new Error('Each upsertNets entry requires non-empty "name" and "pins"');
          const nextNet: Net = { name: nName, pins };
          const w = Number(raw.width);
          if (Number.isFinite(w) && w >= 0.25 && w <= 3.0) nextNet.width = Math.round(w * 100) / 100;
          const idx = nets.findIndex((n) => n.name === nName);
          if (idx >= 0) nets[idx] = nextNet;
          else nets.push(nextNet);
          updatedNets.push(nName);
        }
      }

      project = { ...project, parts, nets, tracks: [], vias: [] };
      const autoPlaceNew = args.autoPlaceNew !== false;
      if (autoPlaceNew && addedParts.length) {
        project = autoPlace(project, keepRefs);
      }
      const doReroute = args.reroute !== false;
      const route = doReroute ? autoRoute(project) : { tracks: project.tracks, vias: project.vias, failed: [] };
      project = { ...project, tracks: route.tracks, vias: route.vias };
      const issues = runDrc(project);
      let savedPath: string | undefined;
      if (typeof args.outputPath === 'string' && args.outputPath.trim()) {
        savedPath = writeTextFile(args.outputPath, JSON.stringify(project, null, 2));
      }
      return {
        savedPath,
        diff: { addedParts, updatedParts, removedParts, updatedNets },
        route: {
          failedCount: route.failed.length,
          failed: route.failed,
          tracks: route.tracks.length,
          vias: route.vias.length,
        },
        drc: {
          ok: !issues.some((i) => i.level === 'error'),
          errors: issues.filter((i) => i.level === 'error').length,
          warnings: issues.filter((i) => i.level === 'warning').length,
          issues,
        },
        project,
      };
    }

    case 'ezboard_export_gerber': {
      const project = loadProjectArg(args);
      const gerbers = buildGerbers(project);
      const bomCsv = buildBom(project);
      const fileNames = Object.keys(gerbers);
      let outputDir: string | undefined;
      let zipPath: string | undefined;
      if (typeof args.outputDir === 'string' && args.outputDir.trim()) {
        outputDir = resolve(args.outputDir);
        mkdirSync(outputDir, { recursive: true });
        for (const [fn, content] of Object.entries(gerbers)) {
          writeFileSync(join(outputDir, fn), content, 'utf8');
        }
        writeFileSync(join(outputDir, 'BOM.csv'), bomCsv, 'utf8');
        const { default: JSZip } = await import('jszip');
        const zip = new JSZip();
        for (const [fn, content] of Object.entries(gerbers)) zip.file(fn, content);
        const buf = await zip.generateAsync({ type: 'nodebuffer' });
        zipPath = join(outputDir, 'gerber.zip');
        writeFileSync(zipPath, buf);
      }
      const includeContent = typeof args.includeContent === 'boolean' ? args.includeContent : !outputDir;
      return {
        board: project.board,
        files: fileNames,
        outputDir,
        zipPath,
        bomCsv,
        gerberFiles: includeContent ? gerbers : undefined,
      };
    }

    case 'ezboard_export_kicad': {
      const project = loadProjectArg(args);
      const kicadPcb = exportKicadPcb(project);
      let savedPath: string | undefined;
      if (typeof args.outputPath === 'string' && args.outputPath.trim()) {
        savedPath = writeTextFile(args.outputPath, kicadPcb);
      }
      return {
        savedPath,
        bytes: Buffer.byteLength(kicadPcb, 'utf8'),
        kicadPcb: savedPath ? undefined : kicadPcb,
      };
    }

    case 'ezboard_render_svg': {
      const project = loadProjectArg(args);
      const kind = typeof args.kind === 'string' ? args.kind : 'pcb_edit';
      let svg: string;
      if (kind === 'true_scale') svg = renderTrueScaleSvg(project);
      else if (kind === 'schematic') svg = renderSchematicSvg(project);
      else if (kind === 'pcb_real') svg = renderPcbSvg(project, { mode: 'real', side: 'top' });
      else if (kind === 'pcb_real_back') svg = renderPcbSvg(project, { mode: 'real', side: 'bottom' });
      else svg = renderPcbSvg(project, { mode: 'edit' });

      let savedPath: string | undefined;
      if (typeof args.outputPath === 'string' && args.outputPath.trim()) {
        savedPath = writeTextFile(args.outputPath, svg);
      }
      return {
        kind,
        savedPath,
        bytes: Buffer.byteLength(svg, 'utf8'),
        svg: savedPath ? undefined : svg,
      };
    }

    case 'ezboard_render_png': {
      const project = loadProjectArg(args);
      const kind = typeof args.kind === 'string' ? args.kind : 'pcb_real';
      const targetW = Number.isFinite(Number(args.width)) ? Math.min(2400, Math.max(400, Math.round(Number(args.width)))) : 1200;
      let svg: string;
      if (kind === 'true_scale') svg = renderTrueScaleSvg(project);
      else if (kind === 'schematic') svg = renderSchematicSvg(project);
      else if (kind === 'pcb_edit') svg = renderPcbSvg(project, { mode: 'edit' });
      else if (kind === 'pcb_real_back') svg = renderPcbSvg(project, { mode: 'real', side: 'bottom' });
      else svg = renderPcbSvg(project, { mode: 'real', side: 'top' });

      const { default: sharp } = await import('sharp');
      const pngBuf = await sharp(Buffer.from(svg, 'utf8')).resize({ width: targetW }).png().toBuffer();
      const meta = await sharp(pngBuf).metadata();
      let savedPath: string | undefined;
      if (typeof args.outputPath === 'string' && args.outputPath.trim()) {
        savedPath = resolve(args.outputPath);
        mkdirSync(dirname(savedPath), { recursive: true });
        writeFileSync(savedPath, pngBuf);
      }
      const resp: ToolResponse = {
        content: [
          { type: 'image', data: pngBuf.toString('base64'), mimeType: 'image/png' },
          {
            type: 'text',
            text: JSON.stringify({ kind, width: meta.width ?? targetW, height: meta.height ?? 0, bytes: pngBuf.length, savedPath }, null, 2),
          },
        ],
      };
      return resp;
    }

    case 'ezboard_generate_firmware': {
      const project = loadProjectArg(args);
      const lang = args.lang === 'ko' ? 'ko' : 'en';
      const mcu = detectMcu(project);
      if (!mcu) {
        throw new Error('No supported MCU (arduino_nano, arduino_pro_mini, esp32_devkit, esp32_s3_mini, d1_mini, xiao_esp32c3, pico, stm32_bluepill, teensy40, attiny85, atmega328p) found in this project.');
      }
      return {
        mcu: { ref: mcu.ref, type: mcu.type, value: mcu.value },
        pins: analyzeMcuPins(project, mcu),
        markdown: generateStarterFirmware(project, lang),
      };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function isToolResponse(v: unknown): v is ToolResponse {
  return !!v && typeof v === 'object' && Array.isArray((v as ToolResponse).content);
}

async function handleRequest(req: JsonRpcRequest): Promise<JsonRpcResponse | null> {
  const { id, method, params } = req;

  // Notifications have no id and require no response
  if (id === undefined) return null;

  try {
    switch (method) {
      case 'initialize': {
        const clientProto = typeof params?.protocolVersion === 'string' ? params.protocolVersion : DEFAULT_PROTOCOL;
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: clientProto,
            capabilities: { tools: {}, resources: {}, prompts: {} },
            serverInfo: SERVER_INFO,
          },
        };
      }

      case 'ping':
        return { jsonrpc: '2.0', id, result: {} };

      case 'tools/list':
        return { jsonrpc: '2.0', id, result: { tools: TOOLS } };

      case 'tools/call': {
        const toolName = typeof params?.name === 'string' ? params.name : '';
        const toolArgs = (params?.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<string, unknown>;
        try {
          const data = await callTool(toolName, toolArgs);
          const result = isToolResponse(data)
            ? data
            : { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
          return { jsonrpc: '2.0', id, result };
        } catch (err) {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: (err as Error).message || String(err) }],
            },
          };
        }
      }

      case 'resources/list':
        return { jsonrpc: '2.0', id, result: { resources: RESOURCES } };

      case 'resources/read': {
        const uri = typeof params?.uri === 'string' ? params.uri : '';
        if (uri === 'ezboard://library/summary') {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              contents: [{ uri, mimeType: 'text/plain', text: librarySummary() }],
            },
          };
        }
        if (uri === 'ezboard://examples') {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(EXAMPLES, null, 2) }],
            },
          };
        }
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32002, message: `Resource not found: ${uri}` },
        };
      }

      case 'prompts/list':
        return { jsonrpc: '2.0', id, result: { prompts: PROMPTS } };

      case 'prompts/get': {
        const name = typeof params?.name === 'string' ? params.name : '';
        const pArgs = (params?.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<string, string>;
        if (name === 'design_tht_pcb') {
          const reqText = pArgs.requirement || 'a beginner-friendly through-hole PCB';
          return {
            jsonrpc: '2.0',
            id,
            result: {
              description: 'Guided THT PCB design workflow using ezBoard MCP',
              messages: [
                {
                  role: 'user',
                  content: {
                    type: 'text',
                    text: [
                      `Design a complete, manufacturable through-hole PCB for: ${reqText}`,
                      '',
                      'Follow these steps with ezBoard MCP tools:',
                      '1. Read `ezboard://library/summary` (or call `ezboard_list_parts`) so every part type and pin name is exact.',
                      '2. Call `ezboard_build_circuit` with appropriate power trace widths (1.2-1.5mm for power/high-current nets), decoupling caps, and LED series resistors.',
                      '3. Inspect `drc.issues` — if any error or warning appears (like `voltMix`, `ledNoR`, `unrouted`), fix it with `ezboard_patch_project` until 0 errors.',
                      '4. Call `ezboard_render_png` (`kind: "pcb_real"`) to visually inspect silkscreen, polarity marks, and layout.',
                      '5. Export manufacturing files (`ezboard_export_gerber`, `ezboard_export_kicad`) and starter firmware (`ezboard_generate_firmware`) if an MCU is present.',
                    ].join('\n'),
                  },
                },
              ],
            },
          };
        }
        if (name === 'review_and_fix_pcb') {
          const path = pArgs.projectPath || './project.ezboard.json';
          return {
            jsonrpc: '2.0',
            id,
            result: {
              description: 'Audit and repair an existing ezBoard PCB project',
              messages: [
                {
                  role: 'user',
                  content: {
                    type: 'text',
                    text: [
                      `Audit the ezBoard project at "${path}":`,
                      '1. Run `ezboard_run_drc` and `ezboard_render_png` (`kind: "pcb_edit"`).',
                      '2. Report any electrical risks (3.3V/5V mix, missing LED resistor, antenna keepout, clearance, unrouted nets).',
                      '3. Apply targeted fixes with `ezboard_patch_project` while preserving locked part coordinates, then re-verify with `ezboard_run_drc`.',
                    ].join('\n'),
                  },
                },
              ],
            },
          };
        }
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `Unknown prompt: ${name}` },
        };
      }

      default:
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        };
    }
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: (err as Error).message || 'Internal error' },
    };
  }
}

function send(msg: JsonRpcResponse) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

// stdio JSON-RPC 루프 (줄 단위 JSON 메시지 처리)
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req: JsonRpcRequest;
  try {
    req = JSON.parse(trimmed) as JsonRpcRequest;
  } catch (err) {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: `Parse error: ${(err as Error).message}` } });
    return;
  }
  void handleRequest(req).then((res) => {
    if (res) send(res);
  });
});

rl.on('close', () => {
  process.exit(0);
});
