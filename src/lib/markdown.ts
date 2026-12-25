// 가벼운 마크다운 렌더러 (AI 답변, 릴리스 노트) — 표·인용·링크·부품/넷 클릭 칩 지원
export interface MarkdownOptions {
  partRefs?: ReadonlySet<string>;
  netNames?: ReadonlySet<string>;
  copyLabel?: string;
}

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(s: string) {
  return escapeHtml(s).replace(/"/g, '&quot;');
}

const TABLE_SEP_RE = /^\s*\|?\s*:?-{2,}:?(?:\s*\|\s*:?-{2,}:?)+\s*\|?\s*$/;

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((c) => c.trim());
}

export function renderMarkdown(src: string, opts?: MarkdownOptions): string {
  const normalized = src.replace(/\r\n/g, '\n');
  const out: string[] = [];
  const re = /```([A-Za-z0-9_+#.-]*)[ \t]*\n?([\s\S]*?)```/g;
  const copyLabel = escapeHtml(opts?.copyLabel || 'Copy');

  // 대소문자 무관 매칭용 맵 (인라인 코드 / 굵은 글씨용)
  const refLowerMap = new Map<string, string>();
  const refExactSet = opts?.partRefs;
  if (opts?.partRefs) {
    for (const r of opts.partRefs) refLowerMap.set(r.toLowerCase(), r);
  }
  const netLowerMap = new Map<string, string>();
  if (opts?.netNames) {
    for (const n of opts.netNames) netLowerMap.set(n.toLowerCase(), n);
  }

  const resolveRef = (raw: string): string | null => {
    const trimmed = raw.trim();
    if (!refLowerMap.size) return null;
    const base = trimmed.includes('.') ? trimmed.slice(0, trimmed.indexOf('.')) : trimmed;
    if (!/^[A-Za-z]{1,6}\d{1,3}$/.test(base)) return null;
    return refLowerMap.get(base.toLowerCase()) ?? null;
  };

  const resolveNet = (raw: string): string | null => {
    if (!netLowerMap.size) return null;
    return netLowerMap.get(raw.trim().toLowerCase()) ?? null;
  };

  const linkifyPlainText = (html: string): string => {
    if (!refExactSet || !refExactSet.size) return html;
    // 이미 생성된 버튼·링크·코드 태그 내부는 건드리지 않고 일반 텍스트 구간만 치환
    const tokens = html.split(/(<button\b[\s\S]*?<\/button>|<a\b[\s\S]*?<\/a>|<code\b[\s\S]*?<\/code>|<[^>]+>)/gi);
    return tokens
      .map((tok, i) => {
        if (i % 2 === 1) return tok;
        return tok.replace(/\b([A-Za-z]{1,5}\d{1,3})(?:\.[A-Za-z0-9+\-_/#']+)?\b/g, (full, base: string) => {
          if (!refExactSet.has(base)) return full;
          return `<button type="button" class="chat-ref" data-part-ref="${escapeAttr(base)}">${full}</button>`;
        });
      })
      .join('');
  };

  const formatInline = (escaped: string): string => {
    // 인라인 코드를 먼저 분리해 코드 내부의 **가 <b>로 깨지지 않게 한다
    const parts = escaped.split(/`([^`]+)`/);
    return parts
      .map((seg, idx) => {
        if (idx % 2 === 1) {
          const ref = resolveRef(seg);
          if (ref) return `<button type="button" class="chat-ref" data-part-ref="${escapeAttr(ref)}">${seg}</button>`;
          const net = resolveNet(seg);
          if (net) return `<button type="button" class="chat-net" data-net-name="${escapeAttr(net)}">${seg}</button>`;
          return `<code>${seg}</code>`;
        }
        let s = seg;
        // 안전한 http(s) 마크다운 링크
        s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)<"]+)\)/g, (_m, label: string, url: string) => (
          `<a href="${escapeAttr(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`
        ));
        // 굵은 글씨 (부품 참조 단독 강조 시 클릭 가능한 칩으로 승격)
        s = s.replace(/\*\*(.+?)\*\*/g, (_m, inner: string) => {
          const ref = resolveRef(inner);
          if (ref) return `<button type="button" class="chat-ref" data-part-ref="${escapeAttr(ref)}">${inner}</button>`;
          return `<b>${inner}</b>`;
        });
        // 기울임꼴 (*text*)
        s = s.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
        return linkifyPlainText(s);
      })
      .join('');
  };

  const renderProse = (chunk: string) => {
    const lines = escapeHtml(chunk).split('\n');
    const html: string[] = [];
    let list: 'ul' | 'ol' | null = null;
    let quoteLines: string[] = [];
    const closeList = () => { if (list) { html.push(`</${list}>`); list = null; } };
    const closeQuote = () => {
      if (quoteLines.length) {
        html.push(`<blockquote>${quoteLines.map((l) => `<p>${formatInline(l)}</p>`).join('')}</blockquote>`);
        quoteLines = [];
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];

      // GFM 표 블록 감지
      if (raw.includes('|') && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1])) {
        closeList();
        closeQuote();
        const headers = splitTableRow(raw);
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
          rows.push(splitTableRow(lines[i]));
          i++;
        }
        i--;
        const thead = `<thead><tr>${headers.map((h) => `<th>${formatInline(h)}</th>`).join('')}</tr></thead>`;
        const tbody = `<tbody>${rows.map((r) => `<tr>${headers.map((_, ci) => `<td>${formatInline(r[ci] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody>`;
        html.push(`<div class="md-table-wrap"><table class="md-table">${thead}${tbody}</table></div>`);
        continue;
      }

      // 인용구 (&gt; ...)
      const bq = raw.match(/^\s*&gt;\s?(.*)/);
      if (bq) {
        closeList();
        quoteLines.push(bq[1]);
        continue;
      }
      closeQuote();

      // 수평선
      if (/^\s*(?:---|\*\*\*)\s*$/.test(raw)) {
        closeList();
        html.push('<hr />');
        continue;
      }

      const line = formatInline(raw);
      const ul = line.match(/^\s*[-*•]\s+(.*)/);
      const ol = line.match(/^\s*\d+[.)]\s+(.*)/);
      const h = line.match(/^#{1,6}\s+(.*)/);
      if (ul) { if (list !== 'ul') { closeList(); html.push('<ul>'); list = 'ul'; } html.push(`<li>${ul[1]}</li>`); }
      else if (ol) { if (list !== 'ol') { closeList(); html.push('<ol>'); list = 'ol'; } html.push(`<li>${ol[1]}</li>`); }
      else if (h) { closeList(); html.push(`<h4>${h[1]}</h4>`); }
      else if (line.trim() === '') { closeList(); html.push('<div class="gap"></div>'); }
      else { closeList(); html.push(`<p>${line}</p>`); }
    }
    closeList();
    closeQuote();
    return html.join('');
  };

  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(normalized))) {
    if (m.index > last) out.push(renderProse(normalized.slice(last, m.index)));
    const lang = escapeHtml((m[1] || 'code').trim());
    const code = escapeHtml(m[2].replace(/\n$/, ''));
    out.push(`<div class="code-wrap"><div class="code-head"><span>${lang}</span><button type="button" class="code-copy" data-code-copy>${copyLabel}</button></div><pre>${code}</pre></div>`);
    last = m.index + m[0].length;
  }
  if (last < normalized.length) out.push(renderProse(normalized.slice(last)));
  return out.join('');
}
