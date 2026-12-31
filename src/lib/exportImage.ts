// 회로도 / PCB 캔버스 SVG → SVG 파일 또는 고해상도 PNG 파일 + 1:1 실寸 인쇄/SVG 내보내기
import type { Project } from '../types';
import { saveFile } from './platform';
import { renderTrueScaleSvg } from './renderSvg';

const EXPORT_CSS = `
text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
.sch-text { font-family: "IBM Plex Mono", ui-monospace, Menlo, monospace; }
.sch-text.bold { font-weight: 600; }
.sch-pin .dot { opacity: 0; }
.part-value { fill: #e6e7ea; font-family: "IBM Plex Mono", ui-monospace, Menlo, monospace; paint-order: stroke; stroke: #0d2b22; stroke-width: 0.35px; stroke-linejoin: round; }
.pad-label { fill: #ffffff; font-family: "IBM Plex Mono", ui-monospace, Menlo, monospace; font-weight: 600; paint-order: stroke; stroke: #111; stroke-width: 0.2px; }
.dim-label { fill: #8a8f98; font-family: "IBM Plex Mono", ui-monospace, Menlo, monospace; }
.keepout-label { fill: #f59e0b; font-family: "IBM Plex Mono", ui-monospace, Menlo, monospace; font-weight: 700; }
`;

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildStandaloneSvg(svg: SVGSVGElement, bg: string): { markup: string; width: number; height: number } {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll('.sch-pin, .board-resize-handle, .ruler-overlay, .trace-preview, .locate-ring').forEach((el) => el.remove());
  const vb = (svg.getAttribute('viewBox') || '0 0 100 100').trim().split(/\s+/).map(Number);
  const [vx, vy, vw, vh] = vb.length === 4 && vb.every(Number.isFinite) ? vb : [0, 0, 100, 100];
  const rect = svg.getBoundingClientRect();
  const ratio = vw / Math.max(1e-3, vh);
  const targetW = Math.min(2400, Math.max(1200, Math.round(rect.width * 2) || 1600));
  const targetH = Math.max(400, Math.round(targetW / ratio));

  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(targetW));
  clone.setAttribute('height', String(targetH));
  clone.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);

  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = EXPORT_CSS;
  clone.insertBefore(style, clone.firstChild);

  const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bgRect.setAttribute('x', String(vx));
  bgRect.setAttribute('y', String(vy));
  bgRect.setAttribute('width', String(vw));
  bgRect.setAttribute('height', String(vh));
  bgRect.setAttribute('fill', bg);
  clone.insertBefore(bgRect, style.nextSibling);

  const markup = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
  return { markup, width: targetW, height: targetH };
}

export async function exportCanvasSvg(svg: SVGSVGElement, fileName: string, bg: string): Promise<void> {
  const { markup } = buildStandaloneSvg(svg, bg);
  await saveFile(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }), fileName);
}

async function renderMarkupToPng(markup: string, width: number, height: number, bg: string, fileName: string): Promise<void> {
  const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('SVG image render failed'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png');
    });
    await saveFile(png, fileName);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportCanvasPng(svg: SVGSVGElement, fileName: string, bg: string): Promise<void> {
  const { markup, width, height } = buildStandaloneSvg(svg, bg);
  await renderMarkupToPng(markup, width, height, bg, fileName);
}

/** SVG 마크업 문자열에서 직접 고해상도 PNG 생성 (모바일 숨김 캔버스 폴백용) */
export async function exportMarkupPng(svgMarkup: string, fileName: string, bg: string, targetW = 1800): Promise<void> {
  const vbMatch = svgMarkup.match(/viewBox="([^"]+)"/);
  const parts = vbMatch ? vbMatch[1].trim().split(/\s+/).map(Number) : [];
  const ratio = parts.length === 4 && parts[2] > 0 && parts[3] > 0 ? parts[2] / parts[3] : 4 / 3;
  const width = Math.min(2400, Math.max(800, Math.round(targetW)));
  const height = Math.max(400, Math.round(width / Math.max(0.2, ratio)));
  await renderMarkupToPng(svgMarkup, width, height, bg, fileName);
}

export async function exportWebGlCanvasPng(canvas: HTMLCanvasElement, fileName: string): Promise<void> {
  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png');
  });
  await saveFile(png, fileName);
}

/** 1:1 실寸(mm) 검증용 SVG 파일 저장 */
export async function exportTrueScaleSvg(project: Project, fileName: string): Promise<void> {
  const svg = renderTrueScaleSvg(project);
  await saveFile(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), fileName);
}

/** 1:1 실寸(mm) 브라우저 인쇄 창 열기 (인쇄 배율 100% 권장) */
export function printTrueScale(project: Project): boolean {
  const svg = renderTrueScaleSvg(project);
  const safeTitle = escapeHtml(project.name);
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle} (1:1)</title><style>@page{margin:8mm;}body{margin:0;background:#fff;display:flex;justify-content:center;align-items:flex-start;}svg{display:block;}</style></head><body>${svg}<script>window.onload=function(){window.focus();window.print();};</script></body></html>`;
  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
