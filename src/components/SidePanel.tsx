import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { getDef, LIBRARY_LIST, nextRef, placedPads, resolvePin } from '../lib/library';
import { catName, partDefaultValue, partDesc, partName, partPinHelp } from '../lib/library.i18n';
import type { DrcIssue } from '../lib/drc';
import { bomItems, buildBom, buildGerberOnlyZip, buildZip } from '../lib/gerber';
import { exportKicadPcb } from '../lib/kicad';
import { exportTrueScaleSvg, printTrueScale } from '../lib/exportImage';
import { exportProjectStl } from '../lib/exportStl';
import { matchesPartQuery, pushRecentPart, readFavParts, readRecentParts, toggleFavPart } from '../lib/partSearch';
import { saveFile } from '../lib/platform';
import type { Layer } from '../types';
import { t as tt, useLang, useT, type TKey } from '../i18n';
import Icon, { type IconName } from './Icon';
import { PartThumb } from './PartThumb';

export type Tab = 'part' | 'add' | 'nets' | 'check' | 'order';
const TABS: Tab[] = ['part', 'add', 'nets', 'check', 'order'];
const CIRCUIT_FIX_CODES = new Set(['badPin', 'short', 'singlePin', 'unused', 'ledNoR', 'unknownType', 'voltMix']);
const LAYOUT_FIX_CODES = new Set(['overlap', 'offboard', 'hole', 'holeCopper', 'antennaKeepout', 'unrouted', 'clearance', 'noTracks']);
const NET_WIDTH_OPTIONS = [0.4, 0.8, 1.2, 1.5, 2.0];
const BOARD_PRESETS: [number, number][] = [[50, 40], [70, 50], [100, 100]];

async function download(blob: Blob, name: string) {
  try { await saveFile(blob, name); } catch (e) { useStore.getState().notify(tt('toast.saveFail', { msg: (e as Error).message })); }
}

const fileBase = (name: string) => name.replace(/[\\/:*?"<>|\s]+/g, '_') || 'ezboard';
const Html = ({ html, className }: { html: string; className?: string }) => <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;

const TAB_ICON: Record<Tab, IconName> = { part: 'part', add: 'add', nets: 'nets', check: 'shield', order: 'order' };

export default function SidePanel({
  tab,
  setTab,
  issues,
  errorCount = 0,
  onAskAiFix,
  onAutoFixLayout,
  onExportImage,
  onLocatePart,
}: {
  tab: Tab;
  setTab: (t: Tab) => void;
  issues: DrcIssue[];
  errorCount?: number;
  onAskAiFix?: (msgs: string[]) => void;
  onAutoFixLayout?: () => void;
  onExportImage?: (fmt: 'png' | 'svg') => void;
  onLocatePart?: (ref: string, isLayout: boolean) => void;
}) {
  const t = useT();
  return (
    <aside className="side">
      {/* 세로 아이콘 탭 (Kreate 속성 패널처럼) */}
      <nav className="vtabs">
        {TABS.map((id) => (
          <button
            key={id}
            className={tab === id ? 'active' : ''}
            onClick={() => setTab(id)}
            data-tip={`${t(`tab.${id}` as TKey)} — ${t(`tip.tab.${id}` as TKey)}`}
            aria-label={t(`tab.${id}` as TKey)}
            aria-pressed={tab === id}
          >
            <Icon name={TAB_ICON[id]} />
            {id === 'check' && errorCount > 0 && <span className="badge" />}
          </button>
        ))}
      </nav>
      <div className="side-main">
        <div className="area-head"><div className="area-title"><Icon name={TAB_ICON[tab]} size={14} />{t(`tab.${tab}` as TKey)}</div></div>
        <div className="side-body" key={tab}>
          {tab === 'part' && <PartTab />}
          {tab === 'add' && <AddTab />}
          {tab === 'nets' && <NetsTab />}
          {tab === 'check' && <CheckTab issues={issues} onAskAiFix={onAskAiFix} onAutoFixLayout={onAutoFixLayout} onLocatePart={onLocatePart} />}
          {tab === 'order' && <OrderTab issues={issues} onExportImage={onExportImage} />}
        </div>
      </div>
    </aside>
  );
}

function PartTab() {
  const project = useStore((s) => s.project);
  const selected = useStore((s) => s.selected);
  const selectedRefs = useStore((s) => s.selectedRefs);
  const stage = useStore((s) => s.stage);
  const { select, toggleSelect, locatePart, updatePart, movePart, rotatePart, rotateSchPart, toggleLockPart, duplicatePart, deletePart, deleteParts, alignParts } = useStore.getState();
  const t = useT();
  const multiRefs = selectedRefs.length > 1 ? selectedRefs : [];
  const part = !multiRefs.length ? project.parts.find((p) => p.ref === selected) : undefined;
  const [partQuery, setPartQuery] = useState('');
  const [valEdit, setValEdit] = useState<{ ref: string; orig: string; draft: string } | null>(null);
  const [posEdit, setPosEdit] = useState<{ ref: string; ox: number; oy: number; x: string; y: string } | null>(null);
  const valDraft = part && valEdit && valEdit.ref === part.ref && valEdit.orig === part.value ? valEdit.draft : (part?.value ?? '');
  const xDraft = part && posEdit && posEdit.ref === part.ref && posEdit.ox === part.x && posEdit.oy === part.y
    ? posEdit.x
    : (part ? String(Math.round(part.x * 100) / 100) : '');
  const yDraft = part && posEdit && posEdit.ref === part.ref && posEdit.ox === part.x && posEdit.oy === part.y
    ? posEdit.y
    : (part ? String(Math.round(part.y * 100) / 100) : '');

  if (multiRefs.length > 1) {
    const selectedParts = project.parts.filter((p) => multiRefs.includes(p.ref));
    return (
      <div className="inspector">
        <div className="insp-head">
          <div>
            <div className="ref">{t('multi.selected', { n: selectedParts.length })}</div>
            <div className="muted">{selectedParts.map((p) => p.ref).join(', ')}</div>
          </div>
          <button className="ghost small" onClick={() => select(null)} aria-label={t('common.close')}><Icon name="close" size={14} /></button>
        </div>
        <div className="section-label">{t('multi.align')}</div>
        <div className="align-grid">
          <button type="button" onClick={() => alignParts(multiRefs, 'left')} data-tip={t('multi.alignLeft')} aria-label={t('multi.alignLeft')}><Icon name="alignLeft" size={15} /></button>
          <button type="button" onClick={() => alignParts(multiRefs, 'centerX')} data-tip={t('multi.alignCenterX')} aria-label={t('multi.alignCenterX')}><Icon name="alignCenterX" size={15} /></button>
          <button type="button" onClick={() => alignParts(multiRefs, 'right')} data-tip={t('multi.alignRight')} aria-label={t('multi.alignRight')}><Icon name="alignRight" size={15} /></button>
          <button type="button" onClick={() => alignParts(multiRefs, 'top')} data-tip={t('multi.alignTop')} aria-label={t('multi.alignTop')}><Icon name="alignTop" size={15} /></button>
          <button type="button" onClick={() => alignParts(multiRefs, 'centerY')} data-tip={t('multi.alignCenterY')} aria-label={t('multi.alignCenterY')}><Icon name="alignCenterY" size={15} /></button>
          <button type="button" onClick={() => alignParts(multiRefs, 'bottom')} data-tip={t('multi.alignBottom')} aria-label={t('multi.alignBottom')}><Icon name="alignBottom" size={15} /></button>
        </div>
        {selectedParts.length >= 3 && (
          <div className="row" style={{ marginTop: 6 }}>
            <button type="button" style={{ flex: 1 }} onClick={() => alignParts(multiRefs, 'distributeX')} data-tip={t('multi.distX')}>
              <Icon name="distributeX" size={14} />{t('multi.distX')}
            </button>
            <button type="button" style={{ flex: 1 }} onClick={() => alignParts(multiRefs, 'distributeY')} data-tip={t('multi.distY')}>
              <Icon name="distributeY" size={14} />{t('multi.distY')}
            </button>
          </div>
        )}
        <button type="button" className="danger block" style={{ marginTop: 10 }} onClick={() => deleteParts(multiRefs)}>
          <Icon name="trash" size={14} />{t('multi.deleteAll')}
        </button>
        <div className="tip">{t('multi.tip')}</div>
      </div>
    );
  }

  if (!part) {
    if (!project.parts.length) return <Html className="empty" html={t('part.empty')} />;
    const q = partQuery.trim().toLowerCase();
    const filteredParts = q
      ? project.parts.filter((p) => {
          const def = getDef(p.type);
          const hay = `${p.ref} ${p.type} ${p.value} ${def ? partName(def) : ''}`.toLowerCase();
          return hay.includes(q);
        })
      : project.parts;
    return (
      <>
        <div className="section-label">{t('part.list', { n: project.parts.length })}</div>
        {project.parts.length >= 6 && (
          <input
            className="search part-search"
            placeholder={t('part.search')}
            value={partQuery}
            onChange={(e) => setPartQuery(e.target.value)}
            aria-label={t('part.search')}
          />
        )}
        <div className="part-list">
          {filteredParts.map((p) => {
            const def = getDef(p.type);
            return (
              <button
                key={p.ref}
                onClick={(e) => (e.shiftKey ? toggleSelect(p.ref) : locatePart(p.ref))}
                data-tip={def ? partDesc(def) : undefined}
              >
                <b>{p.ref}{p.locked ? ' 🔒' : ''}</b><span>{def ? partName(def) : p.type}</span><em>{p.value}</em>
              </button>
            );
          })}
        </div>
        <Html className="tip" html={t('part.tip')} />
      </>
    );
  }
  const def = getDef(part.type);
  const pins = placedPads(part);
  const pinNames = [...new Set(pins.map((p) => p.pin))];
  const pinHelp = def ? partPinHelp(def) : undefined;
  const rotDeg = stage === 'sch' ? (project.sch?.[part.ref]?.rot ?? 0) : part.rot;
  const commitValue = () => {
    if (valDraft !== part.value) updatePart(part.ref, { value: valDraft }, true);
    setValEdit(null);
  };
  const commitPos = () => {
    const nx = Number(xDraft);
    const ny = Number(yDraft);
    if (Number.isFinite(nx) && Number.isFinite(ny)) {
      const rx = Math.round(nx * 100) / 100;
      const ry = Math.round(ny * 100) / 100;
      if (rx !== part.x || ry !== part.y) movePart(part.ref, rx, ry, true);
    }
    setPosEdit(null);
  };
  return (
    <div className="inspector">
      <div className="insp-head">
        <div>
          <div className="ref">{part.ref}</div>
          <div className="muted">{def ? partName(def) : part.type} · {def?.footprint.name}</div>
        </div>
        <div className="insp-head-actions">
          <button className="ghost small" onClick={() => locatePart(part.ref)} data-tip={t('part.locate')} aria-label={t('part.locate')}>
            <Icon name="locate" size={14} />
          </button>
          <button className="ghost small" onClick={() => select(null)} aria-label={t('common.close')}>
            <Icon name="close" size={14} />
          </button>
        </div>
      </div>
      <div className="insp-thumb-wrap">
        <PartThumb type={part.type} value={valDraft} className="insp-thumb" />
      </div>
      <p className="desc">{def ? partDesc(def) : ''}</p>
      {part.note && <p className="note">📝 {part.note}</p>}
      <label className="field">{t('part.value')}
        <input
          value={valDraft}
          onChange={(e) => setValEdit({ ref: part.ref, orig: part.value, draft: e.target.value })}
          onBlur={commitValue}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) (e.target as HTMLInputElement).blur(); }}
        />
      </label>
      {stage === 'pcb' && (
        <div className="field-pos">
          <span>{t('part.pos')}</span>
          <div className="pos-row">
            <label className="pos-field">
              <span>X</span>
              <input
                type="number"
                step={0.5}
                disabled={!!part.locked}
                value={xDraft}
                onChange={(e) => setPosEdit({ ref: part.ref, ox: part.x, oy: part.y, x: e.target.value, y: yDraft })}
                onBlur={commitPos}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                aria-label="X mm"
              />
            </label>
            <label className="pos-field">
              <span>Y</span>
              <input
                type="number"
                step={0.5}
                disabled={!!part.locked}
                value={yDraft}
                onChange={(e) => setPosEdit({ ref: part.ref, ox: part.x, oy: part.y, x: xDraft, y: e.target.value })}
                onBlur={commitPos}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                aria-label="Y mm"
              />
            </label>
          </div>
        </div>
      )}
      <div className="row wrap-row">
        <button
          className={part.locked ? 'engaged' : ''}
          onClick={() => toggleLockPart(part.ref)}
          data-tip={t('tip.lock')}
          aria-pressed={!!part.locked}
        >
          <Icon name={part.locked ? 'lock' : 'unlock'} size={14} />{part.locked ? t('part.unlock') : t('part.lock')}
        </button>
        <button
          disabled={stage === 'pcb' && !!part.locked}
          onClick={() => (stage === 'sch' ? rotateSchPart(part.ref) : rotatePart(part.ref))}
          data-tip={t('tip.rotate')}
        >
          <Icon name="rotate" size={14} />{t('part.rotate', { deg: rotDeg })}
        </button>
        <button onClick={() => duplicatePart(part.ref)} data-tip={t('tip.duplicate')}>
          <Icon name="copy" size={14} />{t('part.duplicate')}
        </button>
        <button className="danger" onClick={() => deletePart(part.ref)} data-tip={t('tip.delete')}>{t('part.delete')}</button>
      </div>
      {pinHelp && <div className="tip">{t('part.pins', { help: pinHelp })}</div>}
      <div className="section-label">{t('part.pinConn')}</div>
      <table className="pins">
        <tbody>
          {pinNames.map((pin) => {
            const matchedNets = project.nets.filter((n) => n.pins.some((x) => {
              const dot = x.lastIndexOf('.');
              if (dot < 0) return false;
              const r = x.slice(0, dot).trim(), pn = x.slice(dot + 1).trim();
              if (r.toLowerCase() !== part.ref.toLowerCase()) return false;
              return pn.toLowerCase() === pin.toLowerCase() || pins.find((p) => p.num === Number(pn))?.pin === pin;
            }));
            return (
              <tr key={pin}>
                <td>{pin}</td>
                <td>
                  {matchedNets.length
                    ? matchedNets.map((n) => <span key={n.name} className="net-tag">{n.name} </span>)
                    : <span className="muted">{t('part.notConnected')}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function AddTab() {
  const { addPart, notify } = useStore.getState();
  const lang = useLang((s) => s.lang);
  const t = useT();
  const [q, setQ] = useState('');
  const [activeCat, setActiveCat] = useState<string>('all');
  const [favs, setFavs] = useState<string[]>(() => readFavParts());
  const [recents, setRecents] = useState<string[]>(() => readRecentParts());
  const favSet = useMemo(() => new Set(favs), [favs]);

  const allCats = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of LIBRARY_LIST) m.set(d.category, (m.get(d.category) ?? 0) + 1);
    return [...m.entries()];
  }, []);

  const recentDefs = useMemo(
    () => recents.map((type) => getDef(type)).filter((d): d is NonNullable<typeof d> => !!d),
    [recents],
  );

  const cats = useMemo(() => {
    const m = new Map<string, typeof LIBRARY_LIST>();
    const needle = q.trim();
    for (const d of LIBRARY_LIST) {
      if (!needle) {
        if (activeCat === 'favs' && !favSet.has(d.type)) continue;
        if (activeCat !== 'all' && activeCat !== 'favs' && d.category !== activeCat) continue;
      } else if (!matchesPartQuery(d, needle)) {
        continue;
      }
      if (!m.has(d.category)) m.set(d.category, []);
      m.get(d.category)!.push(d);
    }
    return [...m.entries()];
  }, [q, activeCat, favSet, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const placePart = (d: (typeof LIBRARY_LIST)[number]) => {
    const parts = useStore.getState().project.parts;
    const ref = nextRef(parts, d.prefix);
    addPart({ ref, type: d.type, value: partDefaultValue(d), x: 0, y: 0, rot: 0 });
    setRecents(pushRecentPart(d.type));
    notify(t('toast.added', { ref }));
  };

  return (
    <>
      <input className="search" placeholder={t('add.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('add.search')} />
      {!q.trim() && (
        <div className="lib-cats" role="tablist" aria-label="Categories">
          <button
            type="button"
            className={`lib-cat${activeCat === 'all' ? ' active' : ''}`}
            onClick={() => setActiveCat('all')}
          >
            {t('add.all')} <em>{LIBRARY_LIST.length}</em>
          </button>
          <button
            type="button"
            className={`lib-cat${activeCat === 'favs' ? ' active' : ''}`}
            onClick={() => setActiveCat('favs')}
          >
            ★ {t('add.favs')} <em>{favs.length}</em>
          </button>
          {allCats.map(([cat, count]) => (
            <button
              key={cat}
              type="button"
              className={`lib-cat${activeCat === cat ? ' active' : ''}`}
              onClick={() => setActiveCat(cat)}
            >
              {catName(cat)} <em>{count}</em>
            </button>
          ))}
        </div>
      )}
      {!q.trim() && activeCat === 'all' && recentDefs.length > 0 && (
        <div className="lib-recent">
          <div className="section-label">{t('add.recent')} ({recentDefs.length})</div>
          <div className="lib-recent-row">
            {recentDefs.map((d) => (
              <button
                key={`rec-${d.type}`}
                type="button"
                className="lib-recent-chip"
                data-tip={partDesc(d)}
                onClick={() => placePart(d)}
              >
                <PartThumb type={d.type} value={partDefaultValue(d)} className="lib-recent-thumb" />
                <span>{partName(d)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <Html className="tip" html={t('add.tip')} />
      {cats.length === 0 ? (
        <div className="empty" style={{ padding: '20px 8px' }}>{t('add.noResults')}</div>
      ) : cats.map(([cat, list]) => (
        <div key={cat}>
          <div className="section-label">{catName(cat)} ({list.length})</div>
          <div className="lib-grid">
            {list.map((d) => {
              const isFav = favSet.has(d.type);
              return (
                <div key={d.type} className="lib-card">
                  <button
                    type="button"
                    className="lib-item"
                    data-tip={partDesc(d)}
                    onClick={() => placePart(d)}
                  >
                    <PartThumb type={d.type} value={partDefaultValue(d)} />
                    <b>{partName(d)}</b>
                    <span>{partDefaultValue(d)}</span>
                  </button>
                  <button
                    type="button"
                    className={`lib-fav${isFav ? ' on' : ''}`}
                    aria-label={t('add.favToggle')}
                    aria-pressed={isFav}
                    data-tip={t('add.favToggle')}
                    onClick={() => setFavs(toggleFavPart(d.type))}
                  >
                    ★
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}

function NetsTab() {
  const project = useStore((s) => s.project);
  const highlightNet = useStore((s) => s.highlightNet);
  const { commit, setHighlightNet, setNetWidth, renameNet, rerouteNet, clearNetTracks, notify } = useStore.getState();
  const t = useT();
  const [newPins, setNewPins] = useState('');
  const [newName, setNewName] = useState('');
  const [editingNet, setEditingNet] = useState<{ orig: string; draft: string } | null>(null);
  const setNets = (nets: typeof project.nets) => commit({ ...project, nets: nets.filter((n) => n.pins.length > 0), tracks: [], vias: [] });

  const allPins = useMemo(() => {
    const out: string[] = [];
    for (const part of project.parts) {
      const seen = new Set<string>();
      for (const pad of placedPads(part)) {
        if (seen.has(pad.pin)) continue;
        seen.add(pad.pin);
        out.push(`${part.ref}.${pad.pin}`);
      }
    }
    return out;
  }, [project.parts]);

  const addNet = (e: React.FormEvent) => {
    e.preventDefault();
    const seen = new Set<string>();
    const pins = newPins.split(/[,\s]+/).map((s) => s.trim()).filter((p) => {
      if (!p) return false;
      const key = p.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (!pins.length) return;
    let name = newName.trim() || `NET${project.nets.length + 1}`;
    while (project.nets.some((n) => n.name === name)) name += '_';
    setNets([...project.nets, { name, pins }]);
    setNewPins(''); setNewName('');
  };

  const commitRename = () => {
    if (!editingNet) return;
    const { orig, draft } = editingNet;
    setEditingNet(null);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== orig) renameNet(orig, trimmed);
  };

  return (
    <>
      <datalist id="ezboard-pins">
        {allPins.map((p) => <option key={p} value={p} />)}
      </datalist>
      <Html className="tip" html={t('nets.tip')} />
      {project.nets.length === 0 && <div className="empty">{t('nets.empty')}</div>}
      {project.nets.map((n, i) => {
        const hasTracks = project.tracks.some((tr) => tr.net === n.name);
        const isEditing = editingNet?.orig === n.name;
        return (
        <div
          key={n.name + i}
          className={`net ${highlightNet === n.name ? 'active' : ''}`}
          onPointerEnter={() => setHighlightNet(n.name)}
          onPointerLeave={() => setHighlightNet(null)}
        >
          <div className="net-head">
            {isEditing ? (
              <input
                className="net-rename-input"
                autoFocus
                value={editingNet.draft}
                onChange={(e) => setEditingNet({ orig: n.name, draft: e.target.value })}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === 'Enter') { e.preventDefault(); commitRename(); }
                  else if (e.key === 'Escape') { e.preventDefault(); setEditingNet(null); }
                }}
                aria-label={t('nets.renameTip')}
              />
            ) : (
              <button
                type="button"
                className="net-tag editable"
                data-tip={t('nets.renameTip')}
                onClick={() => setEditingNet({ orig: n.name, draft: n.name })}
              >
                {n.name}
              </button>
            )}
            <div className="net-head-actions">
              <select
                className="net-width"
                aria-label={`${n.name} ${t('nets.width')}`}
                data-tip={t('nets.width')}
                value={n.width ?? ''}
                onChange={(e) => {
                  const v = e.target.value ? Number(e.target.value) : undefined;
                  setNetWidth(n.name, v);
                }}
              >
                <option value="">{t('nets.widthAuto')}</option>
                {NET_WIDTH_OPTIONS.map((w) => (
                  <option key={w} value={w}>{w}mm</option>
                ))}
              </select>
              <button className="ghost small" data-tip={t('nets.reroute')} aria-label={t('nets.reroute')} onClick={() => rerouteNet(n.name)}>
                <Icon name="route" size={13} />
              </button>
              {hasTracks && (
                <button className="ghost small" data-tip={t('nets.clearTrack')} aria-label={t('nets.clearTrack')} onClick={() => clearNetTracks(n.name)}>
                  <Icon name="clear" size={13} />
                </button>
              )}
              <button className="ghost small" data-tip={t('nets.delete')} aria-label={t('nets.delete')} onClick={() => setNets(project.nets.filter((_, j) => j !== i))}>
                <Icon name="close" size={13} />
              </button>
            </div>
          </div>
          <div className="pin-chips">
            {n.pins.map((p, k) => {
              const bad = resolvePin(project.parts, p).length === 0;
              return (
                <span key={p + k} className={`pin-chip ${bad ? 'bad' : ''}`} title={bad ? p : undefined}>
                  {p}
                  <button
                    aria-label={`${p} ${t('part.delete')}`}
                    onClick={() => setNets(project.nets.map((x, j) => (j === i ? { ...x, pins: x.pins.filter((_, kk) => kk !== k) } : x)))}
                  >
                    <Icon name="close" size={11} />
                  </button>
                </span>
              );
            })}
            <input
              className="pin-add"
              list="ezboard-pins"
              placeholder={t('nets.addPin')}
              aria-label={t('nets.addPin')}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                const v = (e.target as HTMLInputElement).value.trim();
                if (e.key === 'Enter' && v) {
                  if (n.pins.some((p) => p.toLowerCase() === v.toLowerCase())) {
                    notify(t('nets.dupPin'));
                  } else {
                    setNets(project.nets.map((x, j) => (j === i ? { ...x, pins: [...x.pins, v] } : x)));
                  }
                  (e.target as HTMLInputElement).value = '';
                }
              }}
            />
          </div>
        </div>
        );
      })}
      <div className="section-label">{t('nets.new')}</div>
      <form className="new-net" onSubmit={addNet}>
        <input placeholder={t('nets.name')} value={newName} onChange={(e) => setNewName(e.target.value)} aria-label={t('nets.name')} />
        <input list="ezboard-pins" placeholder={t('nets.pins')} value={newPins} onChange={(e) => setNewPins(e.target.value)} aria-label={t('nets.pins')} />
        <button type="submit" className="primary" disabled={!newPins.trim()}>{t('nets.add')}</button>
      </form>
    </>
  );
}

function CheckTab({
  issues,
  onAskAiFix,
  onAutoFixLayout,
  onLocatePart,
}: {
  issues: DrcIssue[];
  onAskAiFix?: (msgs: string[]) => void;
  onAutoFixLayout?: () => void;
  onLocatePart?: (ref: string, isLayout: boolean) => void;
}) {
  const hasParts = useStore((s) => s.project.parts.length > 0);
  const select = useStore((s) => s.select);
  const t = useT();

  if (!hasParts) return <div className="empty">{t('check.empty')}</div>;
  const circuitErrs = issues.filter((i) => CIRCUIT_FIX_CODES.has(i.code));
  const layoutErrs = issues.filter((i) => LAYOUT_FIX_CODES.has(i.code));

  return (
    <>
      <div className="section-label">{t('check.title')}</div>
      {issues.map((it, i) => (
        it.refs?.[0] ? (
          <button
            key={i}
            className={`issue ${it.level}`}
            onClick={() => (onLocatePart ? onLocatePart(it.refs![0], LAYOUT_FIX_CODES.has(it.code)) : select(it.refs![0]))}
          >
            <span>{it.message}</span>
          </button>
        ) : (
          <div key={i} className={`issue ${it.level} static`}>
            <span>{it.message}</span>
          </div>
        )
      ))}
      {circuitErrs.length > 0 && onAskAiFix && (
        <button className="primary block" onClick={() => onAskAiFix(circuitErrs.map((i) => i.message))}>
          <Icon name="sparkles" size={14} />{t('check.askAiFix')}
        </button>
      )}
      {layoutErrs.length > 0 && onAutoFixLayout && (
        <button className="block" onClick={onAutoFixLayout}>
          <Icon name="route" size={14} />{t('check.autoFixLayout')}
        </button>
      )}
      {issues.some((i) => i.level === 'error') && <div className="tip">{t('check.fixTip')}</div>}
    </>
  );
}

function OrderTab({ issues, onExportImage }: { issues: DrcIssue[]; onExportImage?: (fmt: 'png' | 'svg') => void }) {
  const project = useStore((s) => s.project);
  const setBoard = useStore((s) => s.setBoard);
  const fitBoardToParts = useStore((s) => s.fitBoardToParts);
  const addSilkText = useStore((s) => s.addSilkText);
  const updateSilkText = useStore((s) => s.updateSilkText);
  const deleteSilkText = useStore((s) => s.deleteSilkText);
  const notify = useStore((s) => s.notify);
  const lang = useLang((s) => s.lang);
  const t = useT();
  const errors = issues.filter((i) => i.level === 'error');
  const [sizeDraft, setSizeDraft] = useState<{ ow: number; oh: number; w: string; h: string } | null>(null);
  const [newText, setNewText] = useState('');
  const [newTextLayer, setNewTextLayer] = useState<Layer>('top');
  const w = sizeDraft && sizeDraft.ow === project.board.width && sizeDraft.oh === project.board.height ? sizeDraft.w : String(project.board.width);
  const h = sizeDraft && sizeDraft.ow === project.board.width && sizeDraft.oh === project.board.height ? sizeDraft.h : String(project.board.height);
  const rows = useMemo(() => bomItems(project), [project, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const nw = Math.min(200, Math.max(10, Math.round(Number(w) || 0)));
  const nh = Math.min(200, Math.max(10, Math.round(Number(h) || 0)));
  const validSize = Number.isFinite(Number(w)) && Number.isFinite(Number(h)) && Number(w) >= 10 && Number(h) >= 10 && Number(w) <= 200 && Number(h) <= 200;
  const cheapOk = project.board.width <= 100 && project.board.height <= 100;
  const applySize = (e: React.FormEvent) => {
    e.preventDefault();
    setSizeDraft(null);
    if (nw !== project.board.width || nh !== project.board.height) setBoard(nw, nh);
  };
  const submitSilkText = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newText.trim();
    if (!trimmed) return;
    addSilkText(trimmed, newTextLayer, 1.5);
    setNewText('');
  };

  return (
    <>
      <div className="section-label">{t('order.boardSize')}</div>
      <form className="row" onSubmit={applySize}>
        <input type="number" min={10} max={200} value={w} onChange={(e) => setSizeDraft({ ow: project.board.width, oh: project.board.height, w: e.target.value, h })} aria-label="board width mm" />
        <span>×</span>
        <input type="number" min={10} max={200} value={h} onChange={(e) => setSizeDraft({ ow: project.board.width, oh: project.board.height, w, h: e.target.value })} aria-label="board height mm" />
        <button type="submit" disabled={!validSize || (nw === project.board.width && nh === project.board.height)} data-tip={t('tip.boardApply')}>{t('order.apply')}</button>
      </form>
      <div className="presets">
        {BOARD_PRESETS.map(([pw, ph]) => (
          <button
            key={`${pw}x${ph}`}
            type="button"
            className={`small num ${project.board.width === pw && project.board.height === ph ? 'engaged' : ''}`}
            onClick={() => { setSizeDraft(null); setBoard(pw, ph); }}
          >
            {pw}×{ph}
          </button>
        ))}
        <button
          type="button"
          className="small"
          disabled={!project.parts.length}
          onClick={() => { setSizeDraft(null); fitBoardToParts(); }}
          data-tip={t('tip.boardFit')}
        >
          <Icon name="fit" size={12} />{t('board.fitParts')}
        </button>
        <span className={`tier-badge ${cheapOk ? 'ok' : 'over'}`}>{cheapOk ? t('order.cheapOk') : t('order.cheapOver')}</span>
      </div>
      <div className="tip">{t('order.sizeTip')}</div>

      <div className="section-label">{t('order.extras')}</div>
      <label className="check-row" data-tip={t('tip.pour')}>
        <input type="checkbox" checked={!!project.pour} onChange={(e) => useStore.getState().setPour(e.target.checked)} />{t('order.pour')}
      </label>
      <label className="check-row" data-tip={t('tip.holes')}>
        <input type="checkbox" checked={!!project.holes} onChange={(e) => useStore.getState().setHoles(e.target.checked)} />{t('order.holes')}
      </label>

      <div className="section-label">{t('order.texts')}</div>
      <form className="silk-text-form" onSubmit={submitSilkText}>
        <input
          maxLength={40}
          placeholder={t('order.textPlaceholder')}
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          aria-label={t('order.texts')}
        />
        <select
          value={newTextLayer}
          onChange={(e) => setNewTextLayer(e.target.value === 'bottom' ? 'bottom' : 'top')}
          aria-label="Silkscreen layer"
        >
          <option value="top">{t('order.textTop')}</option>
          <option value="bottom">{t('order.textBottom')}</option>
        </select>
        <button type="submit" className="small" disabled={!newText.trim()}>{t('order.textAdd')}</button>
      </form>
      {(project.texts ?? []).length > 0 && (
        <div className="silk-text-list">
          {(project.texts ?? []).map((item) => (
            <div key={item.id} className="silk-text-row">
              <div className="silk-text-head">
                <span className="silk-text-label" title={item.text}>{item.text}</span>
                <button
                  type="button"
                  className="ghost small danger"
                  onClick={() => deleteSilkText(item.id)}
                  aria-label={t('part.delete')}
                >
                  <Icon name="close" size={12} />
                </button>
              </div>
              <div className="silk-text-controls">
                <select
                  value={item.layer ?? 'top'}
                  onChange={(e) => updateSilkText(item.id, { layer: e.target.value === 'bottom' ? 'bottom' : 'top' })}
                  aria-label="Layer"
                >
                  <option value="top">{t('order.textTop')}</option>
                  <option value="bottom">{t('order.textBottom')}</option>
                </select>
                <select
                  value={String(item.size ?? 1.5)}
                  onChange={(e) => updateSilkText(item.id, { size: Number(e.target.value) })}
                  aria-label="Text size mm"
                >
                  <option value="1">1.0mm</option>
                  <option value="1.5">1.5mm</option>
                  <option value="2.2">2.2mm</option>
                  <option value="3">3.0mm</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="section-label">{t('order.make')}</div>
      {errors.length > 0 && <div className="issue error static">{t('order.hasErrors', { n: errors.length })}</div>}
      <button
        className="primary block"
        disabled={!project.parts.length}
        data-tip={t('tip.orderAll')}
        onClick={async () => { await download(await buildZip(project), `${fileBase(project.name)}_${t('order.fileAll')}.zip`); notify(t('toast.orderDone')); }}
      ><Icon name="order" size={15} />{t('order.all')}</button>
      <button className="block" disabled={!project.parts.length} data-tip={t('tip.orderGerber')} onClick={async () => download(await buildGerberOnlyZip(project), `${fileBase(project.name)}_gerber.zip`)}>
        {t('order.gerber')}
      </button>
      <button className="block" disabled={!project.parts.length} data-tip={t('tip.orderBom')} onClick={() => download(new Blob([buildBom(project)], { type: 'text/csv' }), `${fileBase(project.name)}_BOM.csv`)}>
        {t('order.bom')}
      </button>
      <button
        className="block"
        disabled={!project.parts.length}
        data-tip={t('tip.orderKicad')}
        onClick={() => download(new Blob([exportKicadPcb(project)], { type: 'text/plain;charset=utf-8' }), `${fileBase(project.name)}.kicad_pcb`)}
      >
        {t('order.kicad')}
      </button>
      <button
        className="block"
        disabled={!project.parts.length}
        data-tip={t('tip.orderStl')}
        onClick={async () => {
          const fn = `${fileBase(project.name)}_3d.stl`;
          try {
            await exportProjectStl(project, fn);
            notify(t('toast.stlSaved', { name: fn }));
          } catch (e) {
            notify(t('toast.saveFail', { msg: (e as Error).message }));
          }
        }}
      >
        {t('order.stl')}
      </button>

      <div className="section-label">{t('order.exportImg')}</div>
      {onExportImage && (
        <div className="row">
          <button type="button" style={{ flex: 1 }} disabled={!project.parts.length} onClick={() => onExportImage('png')}>
            <Icon name="image" size={14} />{t('order.exportPng')}
          </button>
          <button type="button" style={{ flex: 1 }} disabled={!project.parts.length} onClick={() => onExportImage('svg')}>
            <Icon name="image" size={14} />{t('order.exportSvg')}
          </button>
        </div>
      )}
      <div className="row">
        <button
          type="button"
          style={{ flex: 1 }}
          disabled={!project.parts.length}
          data-tip={t('tip.print1to1')}
          onClick={() => {
            if (!printTrueScale(project)) void exportTrueScaleSvg(project, `${fileBase(project.name)}_1to1.svg`);
          }}
        >
          {t('order.print1to1')}
        </button>
        <button
          type="button"
          style={{ flex: 1 }}
          disabled={!project.parts.length}
          data-tip={t('tip.print1to1')}
          onClick={() => void exportTrueScaleSvg(project, `${fileBase(project.name)}_1to1.svg`)}
        >
          {t('order.svg1to1')}
        </button>
      </div>

      <div className="section-label">{t('order.how')}</div>
      <ol className="steps-guide">
        <li dangerouslySetInnerHTML={{ __html: t('order.h1') }} />
        <li>{t('order.h2')}</li>
        <li>{t('order.h3')}</li>
        <li>{t('order.h4')}</li>
      </ol>

      {rows.length > 0 && (
        <>
          <div className="section-label">{t('order.needed')}</div>
          <div className="bom-wrap">
            <table className="bom">
              <thead><tr><th>{t('bom.part')}</th><th>{t('bom.value')}</th><th>{t('bom.qty')}</th><th>{t('bom.refs')}</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.no}><td>{r.name}</td><td>{r.value}</td><td>{r.qty}</td><td>{r.refs}</td></tr>)}</tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
