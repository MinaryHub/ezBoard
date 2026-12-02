// 아주 작은 마크다운 렌더러 (AI 답변, 릴리스 노트)
function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatInline(escaped: string): string {
  // 인라인 코드를 먼저 분리해 코드 내부의 **가 <b>로 깨지지 않게 한다
  const parts = escaped.split(/`([^`]+)`/);
  return parts
    .map((seg, idx) => (idx % 2 === 1 ? `<code>${seg}</code>` : seg.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')))
    .join('');
}

export function renderMarkdown(src: string): string {
  const normalized = src.replace(/\r\n/g, '\n');
  const out: string[] = [];
  const re = /```([A-Za-z0-9_+#.-]*)[ \t]*\n?([\s\S]*?)```/g;
  let last = 0;
  let m: RegExpExecArray | null;

  const renderProse = (chunk: string) => {
    const lines = escapeHtml(chunk).split('\n');
    const html: string[] = [];
    let list: 'ul' | 'ol' | null = null;
    const close = () => { if (list) { html.push(`</${list}>`); list = null; } };
    for (const raw of lines) {
      const line = formatInline(raw);
      const ul = line.match(/^\s*[-*•]\s+(.*)/);
      const ol = line.match(/^\s*\d+[.)]\s+(.*)/);
      const h = line.match(/^#{1,6}\s+(.*)/);
      if (ul) { if (list !== 'ul') { close(); html.push('<ul>'); list = 'ul'; } html.push(`<li>${ul[1]}</li>`); }
      else if (ol) { if (list !== 'ol') { close(); html.push('<ol>'); list = 'ol'; } html.push(`<li>${ol[1]}</li>`); }
      else if (h) { close(); html.push(`<h4>${h[1]}</h4>`); }
      else if (line.trim() === '') { close(); html.push('<div class="gap"></div>'); }
      else { close(); html.push(`<p>${line}</p>`); }
    }
    close();
    return html.join('');
  };

  while ((m = re.exec(normalized))) {
    if (m.index > last) out.push(renderProse(normalized.slice(last, m.index)));
    const lang = escapeHtml((m[1] || 'code').trim());
    const code = escapeHtml(m[2].replace(/\n$/, ''));
    out.push(`<div class="code-wrap"><div class="code-head"><span>${lang}</span><button type="button" class="code-copy" data-code-copy>Copy</button></div><pre>${code}</pre></div>`);
    last = m.index + m[0].length;
  }
  if (last < normalized.length) out.push(renderProse(normalized.slice(last)));
  return out.join('');
}

