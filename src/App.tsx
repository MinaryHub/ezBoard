import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { sanitizeProject, useStore } from './store';
import PcbCanvas from './components/PcbCanvas';
import SchematicCanvas from './components/SchematicCanvas';
import BoardSizeControl from './components/BoardSizeControl';
import ChatPanel from './components/ChatPanel';
import SidePanel, { type Tab } from './components/SidePanel';
import SettingsModal from './components/SettingsModal';
import ProjectsModal from './components/ProjectsModal';
import Tooltip from './components/Tooltip';
import Icon, { type IconName } from './components/Icon';
import { AboutDialog, UpdateDialog } from './components/HelpDialogs';
import { autoCheck, type UpdateInfo } from './lib/update';
import { initAutoUpdate, useAutoUpdate } from './lib/autoupdate';
import { APP_VERSION, DISCUSSIONS_URL, newIssueUrl, openExternal, shareBaseUrl } from './lib/meta';
import { runDrc } from './lib/drc';
import { autoRoute } from './lib/router';
import { decodeProjectHash, encodeProjectHash } from './lib/projects';
import { isNative, saveFile } from './lib/platform';
import { exportCanvasPng, exportCanvasSvg, exportMarkupPng, exportWebGlCanvasPng } from './lib/exportImage';
import { renderPcbSvg, renderSchematicSvg } from './lib/renderSvg';
import { useLang, useT, type TKey } from './i18n';

const Pcb3DView = lazy(() => import('./components/Pcb3DView'));

class Pcb3DErrorBoundary extends Component<{ fallbackLabel: string; onBack: () => void; backLabel: string; children: ReactNode }, { error: string | null }> {
  state: { error: string | null } = { error: null };
  static getDerivedStateFromError(err: unknown) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
  componentDidCatch(err: unknown) {
    console.error('[ezBoard 3D] Render error:', err);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="canvas-empty" style={{ pointerEvents: 'auto' }}>
          <div>{this.props.fallbackLabel}</div>
          <div className="muted small">{this.state.error}</div>
          <button type="button" onClick={this.props.onBack}>{this.props.backLabel}</button>
        </div>
      );
    }
    return this.props.children;
  }
}

type StepKey = 'circuit' | 'place' | 'route' | 'check' | 'order';

function readNum(key: string, fallback: number, min: number, max: number) {
  try {
    const v = Number(localStorage.getItem(key));
    if (Number.isFinite(v)) return Math.min(max, Math.max(min, v));
  } catch { /* 무시 */ }
  return fallback;
}

function Toast() {
  const toast = useStore((s) => s.toast);
  if (!toast) return null;
  return <div className="toast" role="status" aria-live="polite">{toast}</div>;
}

export default function App() {
  const project = useStore((s) => s.project);
  const view = useStore((s) => s.view);
  const realSide = useStore((s) => s.realSide);
  const stage = useStore((s) => s.stage);
  const tool = useStore((s) => s.tool);
  const show = useStore((s) => s.showLayer);
  const appearance = useStore((s) => s.appearance);
  const dirty = useStore((s) => s.dirty);
  const past = useStore((s) => s.past.length);
  const future = useStore((s) => s.future.length);
  const st = useStore.getState();
  const { lang, setLang } = useLang();
  const t = useT();
  const [tab, setTab] = useState<Tab>('part');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  // 휴대폰 화면에서는 한 번에 한 영역만 보여준다
  const [pane, setPane] = useState<'chat' | 'stage' | 'side'>('chat');
  // 데스크톱 패널 접기·너비 조절
  const [chatOpen, setChatOpen] = useState(true);
  const [sideOpen, setSideOpen] = useState(true);
  const [chatW, setChatW] = useState(() => readNum('ezboard.chatW', 340, 240, 480));
  const [sideW, setSideW] = useState(() => readNum('ezboard.sideW', 300, 240, 480));
  const [draggingFile, setDraggingFile] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const keysRef = useRef<HTMLDivElement>(null);
  const dragDepth = useRef(0);
  const lastMsg = useStore((s) => s.lastToast);
  const [helpOpen, setHelpOpen] = useState(false);
  const [dialog, setDialog] = useState<'update' | 'about' | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const auto = useAutoUpdate((s) => s.state);
  const helpRef = useRef<HTMLDivElement>(null);
  const boardWidthRef = useRef<HTMLInputElement>(null);

  // 시작하고 잠시 뒤, 하루에 한 번 조용히 새 버전을 확인한다
  useEffect(() => {
    const id = setTimeout(() => { autoCheck().then((info) => info && setUpdateInfo(info)); void initAutoUpdate(); }, 3000);
    return () => clearTimeout(id);
  }, []);

  // 공유 URL 해시(#p=...)로 열린 경우 회로를 복원하고 자동 배선
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith('#p=')) return;
    void decodeProjectHash(hash).then((loaded) => {
      if (!loaded) return;
      const routed = loaded.nets.length && !loaded.tracks.length ? autoRoute(loaded) : null;
      const ready = routed ? { ...loaded, tracks: routed.tracks, vias: routed.vias } : loaded;
      useStore.getState().loadProject(ready);
      useStore.getState().notify(t('toast.shareLoaded', { name: ready.name }));
      try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch { /* 무시 */ }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // 도움말·단축키 메뉴: 바깥을 누르거나 Esc로 닫기
  useEffect(() => {
    if (!helpOpen && !keysOpen) return;
    const close = (e: Event) => {
      if (helpOpen && !helpRef.current?.contains(e.target as Node)) setHelpOpen(false);
      if (keysOpen && !keysRef.current?.contains(e.target as Node)) setKeysOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setHelpOpen(false); setKeysOpen(false); } };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', close, true); window.removeEventListener('keydown', esc); };
  }, [helpOpen, keysOpen]);
  const openDialog = (d: 'update' | 'about') => { setHelpOpen(false); setDialog(d); };

  useEffect(() => { document.documentElement.dataset.appearance = appearance; }, [appearance]);

  // 안드로이드 하드웨어 뒤로가기 처리: 모달 → 팝오버 → 활성 도구 → 모바일 창 순서로 닫기
  useEffect(() => {
    window.__ezboardBack = () => {
      if (dialog) { setDialog(null); return true; }
      if (settingsOpen) { setSettingsOpen(false); return true; }
      if (libraryOpen) { setLibraryOpen(false); return true; }
      if (helpOpen || keysOpen) { setHelpOpen(false); setKeysOpen(false); return true; }
      if (useStore.getState().tool !== 'select') { useStore.getState().setTool('select'); return true; }
      if (window.innerWidth <= 920 && pane !== 'chat') { setPane('chat'); return true; }
      return false;
    };
    return () => { delete window.__ezboardBack; };
  }, [dialog, settingsOpen, libraryOpen, helpOpen, keysOpen, pane]);

  const issues = useMemo(() => runDrc(project), [project, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const status = useMemo(() => {
    const placeOk = project.parts.length > 0 && !issues.some((i) => i.code === 'overlap' || i.code === 'offboard');
    const routeOk = placeOk && project.tracks.length > 0 && !issues.some((i) => i.code === 'unrouted' || i.code === 'noTracks');
    const checkOk = routeOk && !issues.some((i) => i.level === 'error');
    return { circuit: project.parts.length > 0, place: placeOk, route: routeOk, check: checkOk };
  }, [project.parts.length, project.tracks.length, issues]);
  const errorCount = issues.filter((i) => i.level === 'error').length;

  const runRoute = () => {
    if (!project.nets.length) { st.notify(t('toast.noNets')); return; }
    const r = st.runAutoRoute();
    st.notify(r.failed.length ? t('toast.routeFail', { n: r.failed.length }) : t('toast.routeOk'));
  };

  const handleAutoFixLayout = () => {
    st.setStage('pcb');
    st.runAutoPlace();
    if (useStore.getState().project.nets.length) {
      const r = st.runAutoRoute();
      st.notify(r.failed.length ? t('toast.routeFail', { n: r.failed.length }) : t('toast.routeOk'));
    } else {
      st.notify(t('toast.placed'));
    }
  };

  const handleAskAiFix = (msgs: string[]) => {
    setChatOpen(true);
    setPane('chat');
    st.requestAiPrompt(t('check.fixPrompt', { issues: msgs.map((m) => `- ${m}`).join('\n') }));
  };

  const handleExportImage = async (fmt: 'png' | 'svg') => {
    const base = (project.name || 'ezboard').replace(/[\\/:*?"<>|\s]+/g, '_') || 'ezboard';
    const is3d = stage === 'pcb' && view === 'real';
    const suffix = stage === 'sch' ? 'schematic' : is3d ? (fmt === 'png' ? 'pcb_3d' : `pcb_${realSide}`) : 'pcb';
    const fileName = `${base}_${suffix}.${fmt}`;
    const bg = stage === 'sch' ? '#f7f5ee' : appearance === 'light' ? '#e4e6ea' : '#1c1c1e';
    try {
      if (is3d) {
        if (fmt === 'png') {
          const canvas = document.querySelector<HTMLCanvasElement>('.stage .canvas-wrap canvas');
          const visible = canvas && canvas.getBoundingClientRect().width >= 10;
          if (visible) {
            await exportWebGlCanvasPng(canvas, fileName);
          } else {
            const markup = renderPcbSvg(project, { mode: 'real', side: realSide });
            await exportMarkupPng(markup, fileName, '#161b18');
          }
        } else {
          const markup = renderPcbSvg(project, { mode: 'real', side: realSide });
          await saveFile(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }), fileName);
        }
      } else {
        const svg = document.querySelector<SVGSVGElement>('.stage .canvas-wrap svg');
        const visible = svg && svg.getBoundingClientRect().width >= 10;
        if (visible) {
          if (fmt === 'png') await exportCanvasPng(svg, fileName, bg);
          else await exportCanvasSvg(svg, fileName, bg);
        } else {
          const markup = stage === 'sch' ? renderSchematicSvg(project) : renderPcbSvg(project, { mode: 'edit' });
          if (fmt === 'png') await exportMarkupPng(markup, fileName, stage === 'sch' ? '#11161d' : '#0b1412');
          else await saveFile(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }), fileName);
        }
      }
      st.notify(t('toast.imgSaved', { name: fileName }));
    } catch (e) {
      st.notify(t('toast.saveFail', { msg: (e as Error).message }));
    }
  };

  const steps: { key: StepKey; done: boolean; action: () => void }[] = [
    { key: 'circuit', done: status.circuit, action: () => { st.setStage('sch'); setPane('stage'); } },
    { key: 'place', done: status.place, action: () => { st.setStage('pcb'); setTab('part'); setSideOpen(true); setPane('stage'); } },
    { key: 'route', done: status.route, action: () => { st.setStage('pcb'); setPane('stage'); if (!project.tracks.length) runRoute(); } },
    { key: 'check', done: status.check, action: () => { setTab('check'); setSideOpen(true); setPane('side'); } },
    { key: 'order', done: false, action: () => { setTab('order'); setSideOpen(true); setPane('side'); } },
  ];
  const current = steps.findIndex((s) => !s.done);

  const saveProject = useCallback(() => {
    const p = useStore.getState().project;
    const base = (p.name || 'ezboard').replace(/[\\/:*?"<>|\s]+/g, '_') || 'ezboard';
    const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' });
    saveFile(blob, `${base}.ezboard.json`)
      .then(() => useStore.getState().markSaved())
      .catch((e) => useStore.getState().notify(t('toast.saveFail', { msg: e.message })));
  }, [t]);

  // 전역 키보드 단축키: Ctrl/Cmd+S 저장, Ctrl/Cmd+Z/Y 되돌리기·다시 실행
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        saveProject();
        return;
      }
      if (key === '/' || key === 'k') {
        e.preventDefault();
        setChatOpen(true);
        setPane('chat');
        requestAnimationFrame(() => document.getElementById('ezboard-chat-input')?.focus());
        return;
      }
      if (document.querySelector('.modal-bg')) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) useStore.getState().redo();
        else useStore.getState().undo();
      } else if (key === 'y') {
        e.preventDefault();
        useStore.getState().redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saveProject]);

  const openFile = async (f: File) => {
    try {
      const clean = sanitizeProject(JSON.parse(await f.text()));
      if (!clean) throw new Error();
      st.loadProject(clean);
      st.notify(t('toast.opened', { name: clean.name }));
    } catch {
      st.notify(t('toast.notProject'));
    }
  };

  // 좌·우 패널 드래그 너비 조절
  const startResize = (which: 'chat' | 'side', e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = which === 'chat' ? chatW : sideW;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const next = Math.min(480, Math.max(240, Math.round(which === 'chat' ? startW + dx : startW - dx)));
      if (which === 'chat') setChatW(next);
      else setSideW(next);
    };
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      const dx = ev.clientX - startX;
      const next = Math.min(480, Math.max(240, Math.round(which === 'chat' ? startW + dx : startW - dx)));
      try { localStorage.setItem(which === 'chat' ? 'ezboard.chatW' : 'ezboard.sideW', String(next)); } catch { /* 무시 */ }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  /** 리본 버튼: 아이콘 위, 글자 아래 */
  const R = ({ icon, label, tip, onClick, engaged, disabled, primary }: { icon: IconName; label: TKey; tip: TKey; onClick: () => void; engaged?: boolean; disabled?: boolean; primary?: boolean }) => (
    <button
      className={`rbtn ${engaged ? 'engaged' : ''} ${primary ? 'primary-hint' : ''}`}
      onClick={onClick}
      disabled={disabled}
      data-tip={t(tip)}
      aria-pressed={engaged !== undefined ? engaged : undefined}
    >
      <Icon name={icon} />{t(label)}
    </button>
  );
  const L = ({ k, color, label, tip }: { k: 'top' | 'bottom' | 'silk' | 'ratsnest'; color: string; label: TKey; tip: TKey }) => (
    <button className={`rbtn ${show[k] ? '' : 'off'}`} onClick={() => st.toggleLayer(k)} data-tip={t(tip)} aria-pressed={show[k]}>
      <span className="swatch" style={{ color }}><i style={{ background: show[k] ? color : 'transparent' }} /></span>{t(label)}
    </button>
  );

  const realView = view === 'real';
  return (
    <div
      className={`app pane-${pane}`}
      onDragEnter={(e) => {
        if (!e.dataTransfer?.types.includes('Files')) return;
        e.preventDefault();
        dragDepth.current++;
        setDraggingFile(true);
      }}
      onDragOver={(e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); }}
      onDragLeave={(e) => {
        if (!e.dataTransfer?.types.includes('Files')) return;
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDraggingFile(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        dragDepth.current = 0;
        setDraggingFile(false);
        const f = e.dataTransfer?.files?.[0];
        if (f) void openFile(f);
      }}
    >
      {/* ── 메뉴 막대 ── */}
      <header className="menubar">
        <div className="brand">
          <img src="./logo-mark.svg" alt="" /><span className="name">ezBoard</span>
          <button className="ghost version" onClick={() => setDialog('about')} data-tip={t('tip.version', { v: APP_VERSION })} aria-label={t('help.about')}>v{APP_VERSION}</button>
        </div>
        <button className="ghost mi" onClick={() => { if (!project.parts.length || confirm(t('top.confirmNew'))) st.newProject(); }} data-tip={t('tip.new')} aria-label={t('top.new')}><Icon name="new" size={16} /><span className="lbl">{t('top.new')}</span></button>
        <button className="ghost mi" onClick={() => setLibraryOpen(true)} data-tip={t('tip.library')} aria-label={t('top.library')}><Icon name="folder" size={16} /><span className="lbl">{t('top.library')}</span></button>
        <button className="ghost mi" onClick={() => fileRef.current?.click()} data-tip={t('tip.open')} aria-label={t('top.open')}><Icon name="open" size={16} /><span className="lbl">{t('top.open')}</span></button>
        <button className="ghost mi" onClick={saveProject} data-tip={t('tip.save')} aria-label={t('top.save')}><Icon name="save" size={16} /><span className="lbl">{t('top.save')}</span></button>
        <button
          className="ghost mi"
          disabled={!project.parts.length}
          onClick={async () => {
            try {
              const cur = useStore.getState().project;
              const hash = await encodeProjectHash(cur);
              const url = `${shareBaseUrl()}${hash}`;
              if (isNative) {
                const { Share } = await import('@capacitor/share');
                try {
                  await Share.share({ title: cur.name, url });
                } catch (err) {
                  if (!/cancel/i.test((err as Error).message)) throw err;
                }
                return;
              }
              await navigator.clipboard.writeText(url);
              st.notify(t('toast.shareCopied'));
            } catch (e) {
              st.notify(t('toast.saveFail', { msg: (e as Error).message }));
            }
          }}
          data-tip={t('tip.share')}
          aria-label={t('top.share')}
        >
          <Icon name="share" size={15} /><span className="lbl">{t('top.share')}</span>
        </button>
        <div className="menu-wrap" ref={helpRef}>
          <button className={`ghost mi ${helpOpen ? 'open' : ''}`} onClick={() => setHelpOpen((o) => !o)} data-tip={helpOpen ? undefined : t('tip.help')} aria-label={t('help.menu')} aria-haspopup="menu" aria-expanded={helpOpen}>
            <Icon name="help" size={16} /><span className="lbl">{t('help.menu')}</span>
          </button>
          {helpOpen && (
            <div className="menu" role="menu">
              <button role="menuitem" onClick={() => openDialog('update')}><Icon name="download" size={15} />{t('help.update')}{updateInfo && <span className="menu-badge">{updateInfo.version}</span>}</button>
              <button role="menuitem" onClick={() => { setHelpOpen(false); void openExternal(newIssueUrl()); }}><Icon name="issue" size={15} />{t('help.issues')}</button>
              <button role="menuitem" onClick={() => { setHelpOpen(false); void openExternal(DISCUSSIONS_URL); }}><Icon name="chat" size={15} />{t('help.discussions')}</button>
              <div className="menu-sep" />
              <button role="menuitem" onClick={() => openDialog('about')}><Icon name="help" size={15} />{t('help.about')}<span className="menu-ver">v{APP_VERSION}</span></button>
            </div>
          )}
        </div>
        <button className="ghost" onClick={st.undo} disabled={!past} data-tip={t('tip.undo')} aria-label={t('tip.undo')}><Icon name="undo" size={15} /></button>
        <button className="ghost" onClick={st.redo} disabled={!future} data-tip={t('tip.redo')} aria-label={t('tip.redo')}><Icon name="redo" size={15} /></button>
        <div className="doc-tab" data-tip={t('tip.name')}>
          <input value={project.name} onChange={(e) => st.setName(e.target.value)} aria-label={t('tip.name')} />
          {dirty && <span className="dirty" />}
        </div>
        <div className="spacer" />
        <button
          className={`ghost desktop-only ${chatOpen ? 'engaged' : ''}`}
          onClick={() => setChatOpen((o) => !o)}
          data-tip={t('panel.toggleChat')}
          aria-label={t('panel.toggleChat')}
          aria-pressed={chatOpen}
        >
          <Icon name="panelLeft" size={15} />
        </button>
        <button
          className={`ghost desktop-only ${sideOpen ? 'engaged' : ''}`}
          onClick={() => setSideOpen((o) => !o)}
          data-tip={t('panel.toggleSide')}
          aria-label={t('panel.toggleSide')}
          aria-pressed={sideOpen}
        >
          <Icon name="panelRight" size={15} />
        </button>
        <button
          className="ghost"
          onClick={() => st.setAppearance(appearance === 'dark' ? 'light' : 'dark')}
          data-tip={t('tip.themeToggle')}
          aria-label={t('tip.themeToggle')}
        >
          <Icon name={appearance === 'dark' ? 'sun' : 'moon'} size={15} />
        </button>
        <button className="ghost" onClick={() => setLang(lang === 'ko' ? 'en' : 'ko')} data-tip={t('tip.lang')} aria-label={t('tip.lang')}><Icon name="globe" size={15} /><span className="lbl">{lang === 'ko' ? 'EN' : '한국어'}</span></button>
        <button className="ghost" onClick={() => setSettingsOpen(true)} data-tip={t('tip.settings')} aria-label={t('tip.settings')}><Icon name="settings" size={15} /></button>
        <input ref={fileRef} type="file" accept=".json,application/json,text/plain" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) openFile(f); e.target.value = ''; }} />
      </header>

      {/* ── 리본: 작업 단계 탭 + 도구 묶음 ── */}
      <div className="ribbon">
        <nav className="ribbon-tabs">
          {steps.map((s, i) => (
            <button
              key={s.key}
              className={`rtab ${s.done ? 'done' : ''} ${i === current ? 'current' : ''}`}
              onClick={s.action}
              data-tip={t(`tip.step.${s.key}` as TKey)}
              aria-current={i === current ? 'step' : undefined}
            >
              <span className="n">{s.done ? '✓' : i + 1}</span>{t(`step.${s.key}` as TKey)}
            </button>
          ))}
        </nav>
        <div className="ribbon-tools">
          <div className="rgroup">
            <div className="rgroup-items">
              {R({ icon: 'schematic', label: 'rb.sch', tip: 'tip.sch', engaged: stage === 'sch', onClick: () => st.setStage('sch') })}
              {R({ icon: 'pcb', label: 'rb.pcb', tip: 'tip.pcb', engaged: stage === 'pcb', onClick: () => st.setStage('pcb') })}
              {R({ icon: 'fit', label: 'rb.fit', tip: 'tip.fit', onClick: st.requestFit, disabled: !project.parts.length })}
              {R({ icon: 'image', label: 'rb.exportImg', tip: 'tip.exportImg', onClick: () => void handleExportImage('png'), disabled: !project.parts.length })}
            </div>
            <div className="rgroup-cap">{t('rib.view')}</div>
          </div>
          {stage === 'sch' ? (
            <>
              <div className="rgroup">
                <div className="rgroup-items">
                  {R({ icon: 'tidy', label: 'rb.tidy', tip: 'tip.tidy', disabled: !project.parts.length, onClick: () => { st.relayoutSchematic(); st.notify(t('toast.tidy')); } })}
                </div>
                <div className="rgroup-cap">{t('rib.tools')}</div>
              </div>
              <div className="rhint">{t('tb.schHint')}</div>
            </>
          ) : (
            <>
              <div className="rgroup">
                <div className="rgroup-items">
                  {R({ icon: 'place', label: 'rb.autoPlace', tip: 'tip.autoPlace', disabled: !project.parts.length, onClick: () => { st.runAutoPlace(); st.notify(t('toast.placed')); } })}
                  {R({ icon: 'route', label: 'rb.autoRoute', tip: 'tip.autoRoute', disabled: !project.nets.length, onClick: runRoute, primary: !status.route && project.nets.length > 0 })}
                  {!realView && R({ icon: 'trace', label: 'rb.trace', tip: 'tip.trace', engaged: tool === 'trace', onClick: st.toggleTraceTool })}
                  {R({ icon: 'clear', label: 'rb.clear', tip: 'tip.clearRoutes', disabled: !project.tracks.length, onClick: st.clearRoutes })}
                  {!realView && R({ icon: 'ruler', label: 'rb.ruler', tip: 'tip.ruler', engaged: tool === 'ruler', onClick: st.toggleRuler })}
                </div>
                <div className="rgroup-cap">{t('rib.tools')}</div>
              </div>
              <div className="rgroup">
                <div className="rgroup-items">
                  {R({ icon: 'edit', label: 'rb.edit', tip: 'tip.editView', engaged: !realView, onClick: () => st.setView('edit') })}
                  {R({ icon: 'real', label: 'rb.real', tip: 'tip.realView', engaged: realView, onClick: () => st.setView('real') })}
                  {realView && R({ icon: 'flip', label: realSide === 'bottom' ? 'rb.flipBack' : 'rb.flipFront', tip: 'tip.flip', engaged: realSide === 'bottom', onClick: st.toggleRealSide })}
                </div>
                <div className="rgroup-cap">{t('rib.display')}</div>
              </div>
              <div className="rgroup">
                <div className="rgroup-items">
                  <BoardSizeControl widthInputRef={boardWidthRef} />
                </div>
                <div className="rgroup-cap">{t('rib.board')}</div>
              </div>
              <div className="rgroup">
                <div className="rgroup-items">
                  {L({ k: 'top', color: '#d9483b', label: 'tb.top', tip: 'tip.top' })}
                  {L({ k: 'bottom', color: '#3b7dd9', label: 'tb.bottom', tip: 'tip.bottom' })}
                  {L({ k: 'silk', color: '#c9ccd2', label: 'tb.silk', tip: 'tip.silk' })}
                  {L({ k: 'ratsnest', color: '#facc15', label: 'tb.rats', tip: 'tip.rats' })}
                </div>
                <div className="rgroup-cap">{t('rib.layers')}</div>
              </div>
            </>
          )}
        </div>
      </div>

      <main className={`main pane-${pane} ${chatOpen ? '' : 'chat-closed'} ${sideOpen ? '' : 'side-closed'}`}>
        <div className="pane-slot chat-slot" style={{ width: chatW }}>
          <ChatPanel onOpenSettings={() => setSettingsOpen(true)} onCircuit={() => setPane('stage')} />
        </div>
        <div className="splitter desktop-only" role="separator" aria-orientation="vertical" onPointerDown={(e) => startResize('chat', e)} />
        <section className="stage">
          <div className={`canvas-wrap ${stage === 'sch' ? 'paper' : ''}`}>
            {stage === 'sch' ? (
              <SchematicCanvas />
            ) : realView ? (
              <Pcb3DErrorBoundary fallbackLabel={t('pcb3d.noWebgl')} backLabel={t('rb.edit')} onBack={() => st.setView('edit')}>
                <Suspense fallback={<div className="canvas-empty">{t('pcb3d.loading')}</div>}>
                  <Pcb3DView />
                </Suspense>
              </Pcb3DErrorBoundary>
            ) : (
              <PcbCanvas issues={issues} />
            )}
            {project.parts.length > 0 && (
              <div className="vp-overlay">
                <div className="l1">{stage === 'sch' ? t('vp.sch') : realView ? (realSide === 'bottom' ? t('vp.pcbRealBack') : t('vp.pcbReal')) : t('vp.pcbEdit')}</div>
                <div className="l2">
                  {stage === 'sch'
                    ? t('vp.schInfo', { parts: project.parts.length, nets: project.nets.length })
                    : t('vp.pcbInfo', { w: project.board.width, h: project.board.height, vias: project.vias.length })}
                </div>
              </div>
            )}
            {!project.parts.length && (
              <div className="canvas-empty">
                <div className="big"><Icon name={stage === 'sch' ? 'schematic' : 'pcb'} size={40} /></div>
                <div>{t('canvas.empty1')}</div>
                <div className="muted">{t('canvas.empty2')}</div>
              </div>
            )}
            {stage === 'sch' ? (
              <div className="legend">
                <span><i style={{ background: '#14804a' }} />{t('legend.wire')}</span>
                <span><i style={{ background: '#b91c1c' }} />{t('legend.power')}</span>
                <span><i style={{ background: '#2b2f36' }} />{t('legend.gnd')}</span>
                <span>{t('legend.dot')}</span>
              </div>
            ) : !realView ? (
              <div className="legend">
                <span><i style={{ background: '#d9483b' }} />{t('legend.topTrack')}</span>
                <span><i style={{ background: '#3b7dd9' }} />{t('legend.bottomTrack')}</span>
                <span><i style={{ background: '#facc15' }} />{t('legend.unrouted')}</span>
              </div>
            ) : (
              <div className="legend legend-3d">
                <span>{t('pcb3d.hint')}</span>
              </div>
            )}
          </div>
        </section>
        <div className="splitter desktop-only" role="separator" aria-orientation="vertical" onPointerDown={(e) => startResize('side', e)} />
        <div className="pane-slot side-slot" style={{ width: sideW }}>
          <SidePanel
            tab={tab}
            setTab={setTab}
            issues={issues}
            errorCount={errorCount}
            onAskAiFix={handleAskAiFix}
            onAutoFixLayout={handleAutoFixLayout}
            onExportImage={(fmt) => void handleExportImage(fmt)}
            onLocatePart={(ref, isLayout) => {
              if (isLayout) st.setStage('pcb');
              setPane('stage');
              requestAnimationFrame(() => st.locatePart(ref));
            }}
          />
        </div>
        <nav className="mobile-nav">
          <button className={pane === 'chat' ? 'active' : ''} onClick={() => setPane('chat')}><Icon name="chat" size={20} />{t('nav.chat')}</button>
          <button className={pane === 'stage' ? 'active' : ''} onClick={() => setPane('stage')}><Icon name={stage === 'sch' ? 'schematic' : 'pcb'} size={20} />{stage === 'sch' ? t('nav.sch') : t('nav.pcb')}</button>
          <button className={pane === 'side' ? 'active' : ''} onClick={() => setPane('side')}><Icon name="part" size={20} />{t('nav.side')}</button>
        </nav>
      </main>

      {/* ── 상태 막대 ── */}
      <footer className="statusbar">
        <span className={`mode-chip ${stage}`}>{stage === 'sch' ? t('rb.sch') : t('rb.pcb')}</span>
        <span className="keys">
          <span><kbd>R</kbd>{t('sb.rotate')}</span>
          <span><kbd>Del</kbd>{t('sb.delete')}</span>
          <span><kbd>{t('sb.wheel')}</kbd>{t('sb.zoom')}</span>
          <span><kbd>{t('sb.drag')}</kbd>{t('sb.pan')}</span>
        </span>
        <div className="keys-pop-wrap" ref={keysRef}>
          <button
            type="button"
            className={`ghost small ${keysOpen ? 'engaged' : ''}`}
            onClick={() => setKeysOpen((o) => !o)}
            data-tip={keysOpen ? undefined : t('keys.title')}
            aria-label={t('keys.title')}
            aria-expanded={keysOpen}
          >
            <Icon name="keyboard" size={13} />
          </button>
          {keysOpen && (
            <div className="keys-pop" role="dialog" aria-label={t('keys.title')}>
              <div className="keys-pop-title">{t('keys.title')}</div>
              <div className="keys-grid">
                <kbd>R</kbd><span>{t('keys.rotate')}</span>
                <kbd>W</kbd><span>{t('keys.trace')}</span>
                <kbd>V</kbd><span>{t('keys.traceLayer')}</span>
                <kbd>M</kbd><span>{t('keys.ruler')}</span>
                <kbd>Shift+Drag</kbd><span>{t('keys.multi')}</span>
                <kbd>Ctrl+D</kbd><span>{t('keys.duplicate')}</span>
                <kbd>Del</kbd><span>{t('keys.delete')}</span>
                <kbd>←↑↓→</kbd><span>{t('keys.nudge')}</span>
                <kbd>F / 0</kbd><span>{t('keys.fit')}</span>
                <kbd>Ctrl+Z / Y</kbd><span>{t('keys.undo')}</span>
                <kbd>Ctrl+S</kbd><span>{t('keys.save')}</span>
                <kbd>Ctrl+/</kbd><span>{t('keys.chat')}</span>
                <kbd>Alt+Click</kbd><span>{t('keys.altPin')}</span>
                <kbd>Esc</kbd><span>{t('keys.esc')}</span>
              </div>
            </div>
          )}
        </div>
        <span className="status-msg">{lastMsg || t('sb.ready')}</span>
        {auto.status === 'ready' ? (
          <button className="update-badge ready" onClick={() => setDialog('update')} data-tip={t('tip.updateReady')}>
            <Icon name="rotate" size={12} />{t('upd.badgeReady')}
          </button>
        ) : auto.status === 'downloading' ? (
          <button className="update-badge" onClick={() => setDialog('update')} data-tip={t('upd.autoGetting')}>
            <Icon name="download" size={12} />{t('upd.badgeGetting', { p: auto.total ? Math.floor(((auto.received ?? 0) / auto.total) * 100) : 0 })}
          </button>
        ) : updateInfo && (
          <button className="update-badge" onClick={() => setDialog('update')} data-tip={t('tip.updateBadge')}>
            <Icon name="download" size={12} />{t('upd.badge', { v: updateInfo.version })}
          </button>
        )}
        {project.parts.length > 0 && (
          <span className="status-sum">
            <span>{t('sb.parts', { n: project.parts.length })}</span>
            <button
              type="button"
              className="size-chip num"
              data-tip={t('tip.boardStatusEdit')}
              onClick={() => {
                st.setStage('pcb');
                setPane('stage');
                requestAnimationFrame(() => {
                  boardWidthRef.current?.focus();
                  boardWidthRef.current?.select();
                });
              }}
            >
              {project.board.width}×{project.board.height} mm
            </button>
            {errorCount ? (
              <button type="button" className="bad-btn" onClick={() => { setTab('check'); setSideOpen(true); setPane('side'); }}>
                {t('sb.errors', { n: errorCount })}
              </button>
            ) : (
              <span className="ok">{t('sb.ok')}</span>
            )}
          </span>
        )}
      </footer>

      {draggingFile && (
        <div className="drop-overlay" aria-live="polite">
          <div className="drop-card">
            <Icon name="open" size={32} />
            <div>{t('drop.hint')}</div>
          </div>
        </div>
      )}

      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      {libraryOpen && <ProjectsModal onClose={() => setLibraryOpen(false)} />}
      {dialog === 'update' && <UpdateDialog initial={updateInfo} onClose={() => setDialog(null)} />}
      {dialog === 'about' && <AboutDialog onClose={() => setDialog(null)} />}
      <Toast />
      <Tooltip />
    </div>
  );
}
