import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { askAi, isConnected, PROVIDERS, stripStreamingCircuitBlock, usesAccount } from '../lib/ai';
import { getExamples } from '../lib/examples';
import { detectMcu, firmwarePrompt, generateStarterFirmware } from '../lib/firmware';
import { getDef } from '../lib/library';
import { partName } from '../lib/library.i18n';
import { runDrc } from '../lib/drc';
import { useLang, useT, type TKey } from '../i18n';
import { renderMarkdown } from '../lib/markdown';
import { circuitIssuesFromDraft, fixRequest } from '../lib/build';
import type { AiCircuitSnapshot, ChatMessage, Provider } from '../types';
import Icon from './Icon';

const SUGGESTIONS: TKey[] = ['chat.s1', 'chat.s2', 'chat.s3', 'chat.s4', 'chat.s5', 'chat.s6'];
const CIRCUIT_FIX_CODES = new Set(['badPin', 'short', 'singlePin', 'unused', 'ledNoR', 'unknownType', 'voltMix']);
/** AI 초안에서 문제가 나오면 고쳐 달라고 다시 묻는 최대 횟수 */
const MAX_FIX_ROUNDS = 2;
const DRAFT_KEY = 'ezboard.chatDraft';
const isPhone = () => window.matchMedia('(max-width: 760px)').matches;

function readDraft(): string {
  try { return localStorage.getItem(DRAFT_KEY) ?? ''; } catch { return ''; }
}
function writeDraft(val: string) {
  try {
    if (val) localStorage.setItem(DRAFT_KEY, val);
    else localStorage.removeItem(DRAFT_KEY);
  } catch { /* 무시 */ }
}

interface MessageItemProps {
  m: ChatMessage;
  partRefs: ReadonlySet<string>;
  netNames: ReadonlySet<string>;
  copyLabel: string;
  isLatestCircuit: boolean;
  canUndo: boolean;
  isLast: boolean;
  busy: boolean;
  editing: boolean;
  editDraft: string;
  onEditDraft: (v: string) => void;
  onStartEdit?: () => void;
  onCancelEdit: () => void;
  onSubmitEdit: () => void;
  onCopy: () => void;
  onRetry?: () => void;
  onJumpView: (mode: 'sch' | 'pcb' | '3d') => void;
  onUndo: () => void;
  onRestore: (c: AiCircuitSnapshot) => void;
  labels: {
    copy: string;
    edit: string;
    resend: string;
    cancel: string;
    retry: string;
    regenerate: string;
    restoreCircuit: string;
    undoCircuit: string;
    viewSch: string;
    viewPcb: string;
    view3d: string;
    circuitBadge: (c: AiCircuitSnapshot) => string;
  };
}

const MessageItem = memo(function MessageItem({
  m,
  partRefs,
  netNames,
  copyLabel,
  isLatestCircuit,
  canUndo,
  isLast,
  busy,
  editing,
  editDraft,
  onEditDraft,
  onStartEdit,
  onCancelEdit,
  onSubmitEdit,
  onCopy,
  onRetry,
  onJumpView,
  onUndo,
  onRestore,
  labels,
}: MessageItemProps) {
  const html = useMemo(
    () => (m.role === 'assistant' ? renderMarkdown(m.content, { partRefs, netNames, copyLabel }) : ''),
    [m.role, m.content, partRefs, netNames, copyLabel],
  );

  if (m.role === 'user' && editing) {
    return (
      <div className="msg user editing">
        <textarea
          className="msg-edit-ta"
          value={editDraft}
          onChange={(e) => onEditDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { e.preventDefault(); onCancelEdit(); }
            else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSubmitEdit(); }
          }}
          rows={Math.min(6, Math.max(2, editDraft.split('\n').length))}
          autoFocus
        />
        <div className="msg-edit-actions">
          <button type="button" className="ghost small" onClick={onCancelEdit}>{labels.cancel}</button>
          <button type="button" className="primary small" disabled={!editDraft.trim()} onClick={onSubmitEdit}>{labels.resend}</button>
        </div>
      </div>
    );
  }

  return (
    <div className={`msg ${m.role} ${m.error ? 'error' : ''}`}>
      {m.role === 'assistant' ? <div className="md" dangerouslySetInnerHTML={{ __html: html }} /> : <div>{m.content}</div>}

      {m.role === 'assistant' && m.circuitApplied && (
        <div className="circuit-card">
          {m.circuit && <span className="circuit-badge">{labels.circuitBadge(m.circuit)}</span>}
          <div className="circuit-card-actions">
            <button type="button" className="ghost small" onClick={() => onJumpView('sch')}>
              <Icon name="schematic" size={12} />{labels.viewSch}
            </button>
            <button type="button" className="ghost small" onClick={() => onJumpView('pcb')}>
              <Icon name="pcb" size={12} />{labels.viewPcb}
            </button>
            <button type="button" className="ghost small" onClick={() => onJumpView('3d')}>
              <Icon name="real" size={12} />{labels.view3d}
            </button>
            {isLatestCircuit && canUndo ? (
              <button type="button" className="ghost small" disabled={busy} onClick={onUndo}>
                <Icon name="undo" size={12} />{labels.undoCircuit}
              </button>
            ) : m.circuit && !isLatestCircuit ? (
              <button type="button" className="ghost small" disabled={busy} onClick={() => onRestore(m.circuit!)}>
                <Icon name="retry" size={12} />{labels.restoreCircuit}
              </button>
            ) : null}
          </div>
        </div>
      )}

      {m.error && onRetry && (
        <button type="button" className="ghost small msg-retry" onClick={onRetry}>
          <Icon name="retry" size={12} />{labels.retry}
        </button>
      )}

      {!busy && (
        <div className="msg-actions">
          {m.role === 'user' && onStartEdit && (
            <button type="button" className="msg-act" onClick={onStartEdit} title={labels.edit} aria-label={labels.edit}>
              <Icon name="pencil" size={11} /><span>{labels.edit}</span>
            </button>
          )}
          <button type="button" className="msg-act" onClick={onCopy} title={labels.copy} aria-label={labels.copy}>
            <Icon name="copy" size={11} /><span>{labels.copy}</span>
          </button>
          {m.role === 'assistant' && !m.error && isLast && onRetry && (
            <button type="button" className="msg-act" onClick={onRetry} title={labels.regenerate} aria-label={labels.regenerate}>
              <Icon name="retry" size={11} /><span>{labels.regenerate}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
});

export default function ChatPanel({ onOpenSettings, onCircuit }: { onOpenSettings: () => void; onCircuit?: () => void }) {
  const messages = useStore((s) => s.messages);
  const settings = useStore((s) => s.settings);
  const project = useStore((s) => s.project);
  const selectedRefs = useStore((s) => s.selectedRefs);
  const canUndo = useStore((s) => s.past.length > 0);
  const hasParts = project.parts.length > 0;
  const hasMcu = useMemo(() => !!detectMcu(project), [project]);
  const pendingPrompt = useStore((s) => s.pendingPrompt);
  const { pushMessage, trimMessages, applyCircuit, setSettings, clearChat, requestAiPrompt, notify, select, undo } = useStore.getState();
  const lang = useLang((s) => s.lang);
  const t = useT();
  const examples = useMemo(() => getExamples(lang), [lang]);
  const partRefs = useMemo(() => new Set(project.parts.map((p) => p.ref)), [project.parts]);
  const netNames = useMemo(() => new Set(project.nets.map((n) => n.name)), [project.nets]);
  const fixableIssues = useMemo(
    () => (project.parts.length ? runDrc(project).filter((i) => CIRCUIT_FIX_CODES.has(i.code)) : []),
    [project, lang], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const [input, setInput] = useState<string>(readDraft);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<string | null>(null);
  const [streamRaw, setStreamRaw] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [atBottom, setAtBottom] = useState(true);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [mention, setMention] = useState<{ start: number; end: number; query: string; active: number } | null>(null);
  const [histIdx, setHistIdx] = useState(-1);
  const [histDraft, setHistDraft] = useState('');
  const [exPos, setExPos] = useState<{ left: number; top: number } | null>(null);
  const exOpen = exPos !== null;

  const listRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const exRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const userPrompts = useMemo(
    () => messages.filter((m) => m.role === 'user').map((m) => m.content),
    [messages],
  );

  const latestCircuitIdx = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant' && messages[i].circuitApplied) return i;
    }
    return -1;
  }, [messages]);

  const mentionCandidates = useMemo(() => {
    if (!mention || !project.parts.length) return [];
    const q = mention.query.toLowerCase();
    return project.parts
      .filter((p) => {
        if (!q) return true;
        const def = getDef(p.type);
        const name = def ? partName(def) : p.type;
        return `${p.ref} ${p.type} ${name} ${p.value}`.toLowerCase().includes(q);
      })
      .slice(0, 8);
  }, [mention, project.parts, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const streamView = useMemo(
    () => (busy && streamRaw ? stripStreamingCircuitBlock(streamRaw) : null),
    [busy, streamRaw],
  );
  const streamHtml = useMemo(
    () => (streamView?.display ? renderMarkdown(streamView.display, { copyLabel: t('chat.copy') }) : ''),
    [streamView?.display, t],
  );

  const updateInput = useCallback((val: string) => {
    setInput(val);
    writeDraft(val);
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    atBottomRef.current = true;
    setAtBottom(true);
  }, []);

  const handleScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
    atBottomRef.current = near;
    setAtBottom(near);
  }, []);

  useEffect(() => {
    if (!atBottomRef.current) return;
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: streamRaw ? 'auto' : 'smooth' });
  }, [messages, busy, streamRaw]);

  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [busy]);

  useEffect(() => () => {
    abortRef.current?.abort();
    clearTimeout(navTimerRef.current);
  }, []);

  useEffect(() => {
    if (!exOpen) return;
    const close = (e: Event) => { if (!exRef.current?.contains(e.target as Node)) setExPos(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setExPos(null); };
    const onResize = () => setExPos(null);
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', esc);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('keydown', esc);
      window.removeEventListener('resize', onResize);
    };
  }, [exOpen]);

  const toggleExamples = () => {
    if (exOpen) { setExPos(null); return; }
    const r = exRef.current?.getBoundingClientRect();
    if (!r) return;
    const menuW = 260;
    const left = Math.max(8, Math.min(window.innerWidth - menuW - 8, r.left));
    setExPos({ left, top: r.bottom + 4 });
  };

  // 입력창 자동 높이 조절
  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(130, Math.max(46, el.scrollHeight))}px`;
  }, [input]);

  const hasKey = isConnected(settings);

  const stop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  const handleClearChat = () => {
    if (messages.length >= 2 && !window.confirm(t('chat.confirmClear'))) return;
    clearChat();
    setEditingIdx(null);
    updateInput('');
    setHistIdx(-1);
  };

  const send = useCallback(async (text: string, opts?: { skipPushUser?: boolean }) => {
    const content = text.trim();
    if (!content || busy) return;
    const curSettings = useStore.getState().settings;
    if (!isConnected(curSettings)) { onOpenSettings(); notify(t('toast.needKey')); return; }
    atBottomRef.current = true;
    setAtBottom(true);
    setEditingIdx(null);
    setMention(null);
    setHistIdx(-1);
    if (!opts?.skipPushUser) {
      updateInput('');
      pushMessage({ role: 'user', content });
    }
    const startGen = useStore.getState().sessionGen;
    setStreamRaw('');
    setElapsed(0);
    setBusy(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const base = useStore.getState().project;
      const selRefs = useStore.getState().selectedRefs;
      let convo = [...useStore.getState().messages];
      let res = await askAi(curSettings, base, convo, ctrl.signal, {
        selectedRefs: selRefs,
        onDelta: (raw) => {
          if (!ctrl.signal.aborted && useStore.getState().sessionGen === startGen) setStreamRaw(raw);
        },
      });
      if (ctrl.signal.aborted || useStore.getState().sessionGen !== startGen) return;
      const display0 = res.display;
      // 자동 점검: 배치·배선 없이 넷리스트 규칙만 고속 검사하고, 고칠 수 있는 문제는 AI에게 돌려보낸다
      const issuesOf = (r: typeof res) => (r.circuit ? circuitIssuesFromDraft(base, r.circuit, r.problems) : r.problems);
      const firstIssues = issuesOf(res);
      let issues = firstIssues;
      for (let round = 1; round <= MAX_FIX_ROUNDS && issues.length; round++) {
        setStreamRaw('');
        setPhase(t('chat.fixing', { round, n: issues.length }));
        convo = [...convo, { role: 'assistant', content: res.raw }, { role: 'user', content: fixRequest(issues) }];
        const next = await askAi(curSettings, base, convo, ctrl.signal, { selectedRefs: selRefs });
        if (ctrl.signal.aborted || useStore.getState().sessionGen !== startGen) return;
        if (!next.circuit) break;
        const nextIssues = issuesOf(next);
        if (nextIssues.length > issues.length) break;
        res = next;
        issues = nextIssues;
      }
      if (ctrl.signal.aborted || useStore.getState().sessionGen !== startGen) return;
      const fixed = firstIssues.filter((i) => !issues.includes(i)).length;
      let display = display0 || res.display || t('chat.made');
      if (fixed) display += '\n\n' + t('chat.autoFixed', { n: fixed });
      if (res.problems.length) display += '\n\n' + res.problems.map((p) => `- ⚠️ ${p}`).join('\n');
      if (res.circuit) {
        applyCircuit(res.circuit);
        const r = useStore.getState().lastRoute;
        display += '\n\n' + t('chat.applied', { n: res.circuit.parts.length }) + (r ? (r.failed.length ? t('chat.routePartial', { n: r.failed.length }) : t('chat.routeOk')) : '');
      }
      pushMessage({
        role: 'assistant',
        content: display,
        circuitApplied: !!res.circuit,
        circuit: res.circuit,
      });
      if (res.circuit && isPhone()) {
        clearTimeout(navTimerRef.current);
        navTimerRef.current = setTimeout(() => onCircuit?.(), 1200);
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError' || ctrl.signal.aborted || useStore.getState().sessionGen !== startGen) return;
      const msg = (e as Error).message;
      const hint = /fetch/i.test(msg) ? t('chat.netHint') : '';
      pushMessage({ role: 'assistant', content: t('chat.error', { msg }) + hint, error: true });
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
      setBusy(false);
      setPhase(null);
      setStreamRaw('');
    }
  }, [busy, onOpenSettings, onCircuit, pushMessage, applyCircuit, notify, t, updateInput]);

  // 검사 탭 등에서 AI 수정 요청이 들어오면 즉시 전송
  useEffect(() => {
    if (!pendingPrompt || busy) return;
    const prompt = pendingPrompt;
    const id = setTimeout(() => {
      requestAiPrompt(null);
      void send(prompt);
    }, 0);
    return () => clearTimeout(id);
  }, [pendingPrompt, busy, requestAiPrompt, send]);

  const loadExample = (i: number) => {
    setExPos(null);
    if (busy) stop();
    atBottomRef.current = true;
    setAtBottom(true);
    const ex = examples[i];
    pushMessage({ role: 'user', content: ex.prompt });
    applyCircuit(ex.circuit);
    const parts = ex.circuit.parts.map((p) => `- **${p.ref}** ${p.value}${p.note ? ` — ${p.note}` : ''}`).join('\n');
    pushMessage({
      role: 'assistant',
      circuitApplied: true,
      circuit: ex.circuit,
      content: t('chat.exampleLoaded', { title: ex.title, desc: ex.desc, parts }),
    });
    if (isPhone()) {
      clearTimeout(navTimerRef.current);
      navTimerRef.current = setTimeout(() => onCircuit?.(), 600);
    }
  };

  const requestFirmware = () => {
    const cur = useStore.getState().project;
    if (!detectMcu(cur)) return;
    if (isConnected(useStore.getState().settings)) {
      void send(firmwarePrompt(cur, lang));
      return;
    }
    atBottomRef.current = true;
    setAtBottom(true);
    pushMessage({ role: 'user', content: t('chat.firmware') });
    pushMessage({ role: 'assistant', content: generateStarterFirmware(cur, lang) });
  };

  const jumpView = useCallback((mode: 'sch' | 'pcb' | '3d') => {
    const st = useStore.getState();
    if (mode === 'sch') { st.setStage('sch'); }
    else if (mode === 'pcb') { st.setStage('pcb'); st.setView('edit'); }
    else { st.setStage('pcb'); st.setView('real'); }
    onCircuit?.();
  }, [onCircuit]);

  const handleListClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const copyBtn = target.closest<HTMLButtonElement>('[data-code-copy]');
    if (copyBtn) {
      const pre = copyBtn.closest('.code-wrap')?.querySelector('pre');
      if (!pre?.textContent) return;
      void navigator.clipboard?.writeText(pre.textContent).then(() => {
        const orig = copyBtn.textContent;
        copyBtn.textContent = `✓ ${t('chat.copied')}`;
        copyBtn.classList.add('copied');
        setTimeout(() => {
          copyBtn.textContent = orig || t('chat.copy');
          copyBtn.classList.remove('copied');
        }, 1400);
        notify(t('toast.codeCopied'));
      });
      return;
    }

    const refBtn = target.closest<HTMLButtonElement>('[data-part-ref]');
    if (refBtn) {
      const ref = refBtn.dataset.partRef;
      if (!ref) return;
      useStore.getState().locatePart(ref);
      if (isPhone()) onCircuit?.();
      return;
    }

    const netBtn = target.closest<HTMLButtonElement>('[data-net-name]');
    if (netBtn) {
      const net = netBtn.dataset.netName;
      if (!net) return;
      const st = useStore.getState();
      st.setStage('pcb');
      if (st.view === 'real') st.setView('edit');
      const next = st.highlightNet === net ? null : net;
      st.setHighlightNet(next);
      if (next) notify(t('toast.netHighlighted', { net }));
      if (isPhone()) onCircuit?.();
    }
  };

  const retryAt = useCallback((idx: number) => {
    for (let j = idx - 1; j >= 0; j--) {
      if (messages[j].role === 'user') {
        const prompt = messages[j].content;
        // 직전 오류/마지막 답변을 제거하고 기존 사용자 메시지로 재시도 (중복 전송 방지)
        if (idx === messages.length - 1) {
          trimMessages(j + 1);
          void send(prompt, { skipPushUser: true });
        } else {
          void send(prompt);
        }
        return;
      }
    }
  }, [messages, trimMessages, send]);

  const submitEdit = useCallback((idx: number) => {
    const trimmed = editDraft.trim();
    if (!trimmed || busy) return;
    setEditingIdx(null);
    trimMessages(idx);
    void send(trimmed);
  }, [editDraft, busy, trimMessages, send]);

  const updateMentionFromCursor = (val: string, cursor: number) => {
    const before = val.slice(0, cursor);
    const m = before.match(/(?:^|\s)@([A-Za-z0-9_]*)$/);
    if (m && project.parts.length > 0) {
      const query = m[1];
      setMention({ start: cursor - query.length - 1, end: cursor, query, active: 0 });
    } else {
      setMention(null);
    }
  };

  const insertMention = (ref: string) => {
    if (!mention) return;
    const next = `${input.slice(0, mention.start)}${ref} ${input.slice(mention.end)}`;
    const pos = mention.start + ref.length + 1;
    updateInput(next);
    setMention(null);
    requestAnimationFrame(() => {
      taRef.current?.focus();
      taRef.current?.setSelectionRange(pos, pos);
    });
  };

  const insertSelectedRefs = () => {
    if (!selectedRefs.length) return;
    const snippet = selectedRefs.join(', ') + ' ';
    const sep = input && !/\s$/.test(input) ? ' ' : '';
    updateInput(`${input}${sep}${snippet}`);
    requestAnimationFrame(() => taRef.current?.focus());
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    updateInput(val);
    setHistIdx(-1);
    updateMentionFromCursor(val, e.target.selectionStart ?? val.length);
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;

    // @ 부품 자동완성 키보드 탐색
    if (mention && mentionCandidates.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMention((m) => (m ? { ...m, active: (m.active + 1) % mentionCandidates.length } : null));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMention((m) => (m ? { ...m, active: (m.active - 1 + mentionCandidates.length) % mentionCandidates.length } : null));
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const picked = mentionCandidates[mention.active] ?? mentionCandidates[0];
        if (picked) insertMention(picked.ref);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMention(null);
        return;
      }
    }

    // ↑ / ↓ 이전 질문 히스토리 탐색
    if (e.key === 'ArrowUp' && userPrompts.length > 0) {
      const ta = e.currentTarget;
      const onFirstLine = !ta.value.slice(0, ta.selectionStart ?? 0).includes('\n');
      if (onFirstLine && (input === '' || histIdx >= 0)) {
        e.preventDefault();
        if (histIdx < 0) setHistDraft(input);
        const nextIdx = histIdx < 0 ? userPrompts.length - 1 : Math.max(0, histIdx - 1);
        setHistIdx(nextIdx);
        updateInput(userPrompts[nextIdx]);
        return;
      }
    }
    if (e.key === 'ArrowDown' && histIdx >= 0) {
      const ta = e.currentTarget;
      const onLastLine = !ta.value.slice(ta.selectionStart ?? 0).includes('\n');
      if (onLastLine) {
        e.preventDefault();
        if (histIdx >= userPrompts.length - 1) {
          setHistIdx(-1);
          updateInput(histDraft);
        } else {
          const nextIdx = histIdx + 1;
          setHistIdx(nextIdx);
          updateInput(userPrompts[nextIdx]);
        }
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void send(input);
    }
  };

  const msgLabels = useMemo(() => ({
    copy: t('chat.copy'),
    edit: t('chat.edit'),
    resend: t('chat.resend'),
    cancel: t('set.cancel'),
    retry: t('chat.retry'),
    regenerate: t('chat.regenerate'),
    restoreCircuit: t('chat.restoreCircuit'),
    undoCircuit: t('chat.undoCircuit'),
    viewSch: t('chat.viewSch'),
    viewPcb: t('chat.viewPcb'),
    view3d: t('chat.view3d'),
    circuitBadge: (c: AiCircuitSnapshot) => t('chat.circuitBadge', { parts: c.parts.length, nets: c.nets.length }),
  }), [t]);

  const statusText = phase ?? (streamView?.buildingCircuit ? t('chat.streamingCircuit') : t('chat.thinking'));

  return (
    <aside className="chat">
      <div className="area-head">
        <div className="area-title"><Icon name="chat" size={14} />{t('area.chat')}</div>
        <div className="spacer" />
        <div className="menu-wrap" ref={exRef}>
          <button
            type="button"
            className={`ghost small ${exOpen ? 'open' : ''}`}
            onClick={toggleExamples}
            data-tip={exOpen ? undefined : t('tip.examples')}
            aria-label={t('chat.examples')}
            aria-haspopup="menu"
            aria-expanded={exOpen}
          >
            <Icon name="examples" size={13} /><span>{t('chat.examples')}</span>
          </button>
          {exPos && (
            <div className="menu ex-menu" style={{ left: exPos.left, top: exPos.top }} role="menu">
              {examples.map((ex, i) => (
                <button key={ex.title} role="menuitem" onClick={() => loadExample(i)}>
                  <div className="ex-item">
                    <b>{ex.title}</b>
                    <span>{ex.desc}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
        <select
          value={settings.provider}
          onChange={(e) => setSettings({ ...settings, provider: e.target.value as Provider })}
          data-tip={t('tip.provider')}
          aria-label={t('tip.provider')}
        >
          {(Object.keys(PROVIDERS) as Provider[]).map((p) => (
            <option key={p} value={p}>{PROVIDERS[p].short}{usesAccount(settings, p) ? t('chat.account') : isConnected(settings, p) ? '' : t('chat.noKey')}</option>
          ))}
        </select>
        {messages.length > 0 && (
          <button className="ghost small" disabled={busy} onClick={handleClearChat} data-tip={t('tip.clearChat')} aria-label={t('tip.clearChat')}>
            <Icon name="trash" size={14} />
          </button>
        )}
      </div>

      <div className="chat-list-wrap">
        <div className="chat-list" ref={listRef} onScroll={handleScroll} onClick={handleListClick}>
          {messages.length === 0 && (
            <div className="welcome">
              <h3>{t('chat.welcome')}</h3>
              <p>{t('chat.welcomeText')}</p>
              {!hasKey && <button className="primary block" onClick={onOpenSettings} data-tip={t('tip.settings')}><Icon name="key" size={15} />{t('chat.connect')}</button>}
              <div className="section-label">{t('chat.tryExamples')}</div>
              {examples.map((ex, i) => (
                <button key={ex.title} className="example" onClick={() => loadExample(i)} data-tip={t('tip.example')}>
                  <b>{ex.title}</b>
                  <span>{ex.desc}</span>
                </button>
              ))}
              <div className="section-label">{t('chat.askLike')}</div>
              <div className="chips">
                {SUGGESTIONS.map((k) => (
                  <button
                    key={k}
                    className="chip"
                    onClick={() => {
                      updateInput(t(k));
                      requestAnimationFrame(() => taRef.current?.focus());
                    }}
                    data-tip={t('tip.suggest')}
                  >
                    {t(k)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <MessageItem
              key={i}
              m={m}
              partRefs={partRefs}
              netNames={netNames}
              copyLabel={msgLabels.copy}
              isLatestCircuit={i === latestCircuitIdx}
              canUndo={canUndo}
              isLast={i === messages.length - 1}
              busy={busy}
              editing={editingIdx === i}
              editDraft={editingIdx === i ? editDraft : ''}
              onEditDraft={setEditDraft}
              onStartEdit={m.role === 'user' ? () => { setEditingIdx(i); setEditDraft(m.content); } : undefined}
              onCancelEdit={() => setEditingIdx(null)}
              onSubmitEdit={() => submitEdit(i)}
              onCopy={() => {
                void navigator.clipboard?.writeText(m.content).then(() => notify(t('toast.msgCopied')));
              }}
              onRetry={m.error || (m.role === 'assistant' && i === messages.length - 1) ? () => retryAt(i) : undefined}
              onJumpView={jumpView}
              onUndo={undo}
              onRestore={(c) => {
                applyCircuit(c);
                notify(t('toast.circuitRestored'));
              }}
              labels={msgLabels}
            />
          ))}
          {busy && streamHtml && (
            <div className="msg assistant streaming">
              <div className="md" dangerouslySetInnerHTML={{ __html: streamHtml }} />
            </div>
          )}
          {busy && (
            <div className="msg assistant thinking">
              <span className="dots"><i /><i /><i /></span>
              <span>{statusText}{elapsed > 0 ? ` (${elapsed}s)` : ''}</span>
              <button type="button" className="ghost small chat-stop" onClick={stop} aria-label={t('set.cancel')}>
                <Icon name="close" size={13} />{t('set.cancel')}
              </button>
            </div>
          )}
        </div>
        {!atBottom && (
          <button
            type="button"
            className="chat-scroll-btn"
            onClick={() => scrollToBottom('smooth')}
            aria-label={t('chat.scrollBottom')}
          >
            <Icon name="arrowDown" size={12} />{t('chat.scrollBottom')}
          </button>
        )}
      </div>

      {selectedRefs.length > 0 && !busy && (
        <div className="chat-sel-bar">
          <span className="chat-sel-label">
            <Icon name="part" size={12} />
            {t('chat.selContext')} <b>{selectedRefs.slice(0, 4).join(', ')}{selectedRefs.length > 4 ? ` +${selectedRefs.length - 4}` : ''}</b>
          </span>
          <div className="chat-sel-actions">
            <button type="button" className="chip" onClick={insertSelectedRefs}>
              <Icon name="at" size={11} />{t('chat.mentionInsert')}
            </button>
            <button
              type="button"
              className="chip"
              onClick={() => void send(t('chat.askPartRolePrompt', { refs: selectedRefs.join(', ') }))}
            >
              {t('chat.askPartRole')}
            </button>
            <button type="button" className="ghost small" onClick={() => select(null)} aria-label={t('common.close')}>
              <Icon name="close" size={12} />
            </button>
          </div>
        </div>
      )}

      {hasParts && !busy && (
        <div className="chips quick">
          {fixableIssues.length > 0 && (
            <button
              className="chip warn"
              onClick={() => void send(t('check.fixPrompt', { issues: fixableIssues.map((i) => `- ${i.message}`).join('\n') }))}
            >
              <Icon name="sparkles" size={12} />{t('chat.fixIssuesChip', { n: fixableIssues.length })}
            </button>
          )}
          <button className="chip" onClick={() => send(t('chat.reviewPrompt'))} data-tip={t('tip.review')}>{t('chat.review')}</button>
          <button className="chip" onClick={() => send(t('chat.solderPrompt'))} data-tip={t('tip.solder')}>{t('chat.solder')}</button>
          <button className="chip" onClick={() => send(t('chat.howPrompt'))} data-tip={t('tip.how')}>{t('chat.how')}</button>
          <button className="chip" onClick={() => send(t('chat.bomPrompt'))}>{t('chat.bomChip')}</button>
          {hasMcu && (
            <button className="chip" onClick={requestFirmware} data-tip={t('tip.firmware')}>
              <Icon name="code" size={12} /> {t('chat.firmware')}
            </button>
          )}
        </div>
      )}

      <div className="chat-composer">
        {mention && mentionCandidates.length > 0 && (
          <div className="mention-menu" role="listbox">
            {mentionCandidates.map((p, idx) => {
              const def = getDef(p.type);
              return (
                <button
                  key={p.ref}
                  type="button"
                  role="option"
                  aria-selected={idx === mention.active}
                  className={idx === mention.active ? 'active' : ''}
                  onMouseDown={(e) => { e.preventDefault(); insertMention(p.ref); }}
                >
                  <b>{p.ref}</b>
                  <span>{def ? partName(def) : p.type}</span>
                  <em>{p.value}</em>
                </button>
              );
            })}
          </div>
        )}
        <form className="chat-input" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
          <textarea
            id="ezboard-chat-input"
            ref={taRef}
            value={input}
            placeholder={hasParts ? t('chat.placeholderEdit') : t('chat.placeholderNew')}
            onChange={handleTextareaChange}
            onClick={(e) => updateMentionFromCursor(e.currentTarget.value, e.currentTarget.selectionStart ?? 0)}
            onKeyDown={handleTextareaKeyDown}
            rows={2}
          />
          {input.length > 0 && !busy && (
            <button
              type="button"
              className="chat-clear-btn"
              onClick={() => { updateInput(''); setMention(null); taRef.current?.focus(); }}
              title={t('chat.clearInput')}
              aria-label={t('chat.clearInput')}
            >
              <Icon name="close" size={13} />
            </button>
          )}
          <button className={input.trim() ? 'has-text' : ''} type="submit" disabled={busy || !input.trim()} data-tip={t('tip.send')} aria-label={t('chat.send')}><Icon name="send" size={15} /></button>
        </form>
        <div className="chat-input-hint">{t('chat.inputHint')}</div>
      </div>
    </aside>
  );
}
