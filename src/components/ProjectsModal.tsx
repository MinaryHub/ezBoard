// 다중 프로젝트 로컬 보관함 모달
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { useT } from '../i18n';
import {
  decodeProjectHash,
  deleteProjectFromLibrary,
  exportLibraryBackup,
  importLibraryBackup,
  listSavedProjects,
  saveProjectToLibrary,
  type SavedProjectEntry,
} from '../lib/projects';
import { autoRoute } from '../lib/router';
import { saveFile } from '../lib/platform';
import Icon from './Icon';

export default function ProjectsModal({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project);
  const { loadProject, markSaved, notify } = useStore.getState();
  const t = useT();
  const [items, setItems] = useState<SavedProjectEntry[]>(() => listSavedProjects());
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [shareInput, setShareInput] = useState('');
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!confirmId) return;
    const id = setTimeout(() => setConfirmId(null), 3500);
    return () => clearTimeout(id);
  }, [confirmId]);

  const saveCurrent = (forceNew: boolean) => {
    const existing = !forceNew ? items.find((x) => x.name === project.name) : undefined;
    saveProjectToLibrary(project, { id: existing?.id, forceNew });
    markSaved();
    setItems(listSavedProjects());
    notify(t('toast.libSaved', { name: project.name }));
  };

  const openEntry = (e: SavedProjectEntry) => {
    loadProject(e.project);
    notify(t('toast.opened', { name: e.name }));
    onClose();
  };

  const removeEntry = (id: string) => {
    if (confirmId !== id) {
      setConfirmId(id);
      return;
    }
    setConfirmId(null);
    setItems(deleteProjectFromLibrary(id));
  };

  const handleExportBackup = async () => {
    try {
      const json = exportLibraryBackup();
      await saveFile(new Blob([json], { type: 'application/json' }), 'ezboard-library-backup.json');
    } catch (e) {
      notify(t('toast.saveFail', { msg: (e as Error).message }));
    }
  };

  const handleImportBackup = async (file: File) => {
    try {
      const res = importLibraryBackup(await file.text());
      setItems(res.entries);
      notify(t('toast.libImported', { n: res.imported }));
    } catch {
      notify(t('toast.notProject'));
    }
  };

  const handleOpenShare = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = shareInput.trim();
    if (!raw) return;
    const idx = raw.indexOf('#p=');
    const hash = idx >= 0 ? raw.slice(idx) : raw;
    const loaded = await decodeProjectHash(hash);
    if (!loaded) {
      notify(t('toast.badShareLink'));
      return;
    }
    const routed = loaded.nets.length && !loaded.tracks.length ? autoRoute(loaded) : null;
    const ready = routed ? { ...loaded, tracks: routed.tracks, vias: routed.vias } : loaded;
    loadProject(ready);
    notify(t('toast.shareLoaded', { name: ready.name }));
    onClose();
  };

  const fmtDate = (ts: number) => {
    try { return new Date(ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch { return ''; }
  };

  return (
    <div className="modal-bg" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={t('lib.title')}>
        <div className="modal-head">
          <h2><Icon name="folder" size={16} />{t('lib.title')}</h2>
          <button type="button" className="ghost small" onClick={onClose} aria-label={t('common.close')}><Icon name="close" size={15} /></button>
        </div>
        <div className="row" style={{ marginBottom: 8 }}>
          <button type="button" className="primary" style={{ flex: 1 }} onClick={() => saveCurrent(false)}>
            <Icon name="save" size={14} />{t('lib.saveCurrent')}
          </button>
          <button type="button" style={{ flex: 1 }} onClick={() => saveCurrent(true)}>
            <Icon name="copy" size={14} />{t('lib.saveCopy')}
          </button>
        </div>
        <div className="lib-backup-row">
          <button type="button" className="small" disabled={items.length === 0} onClick={() => void handleExportBackup()}>
            <Icon name="download" size={13} />{t('lib.exportBackup')}
          </button>
          <button type="button" className="small" onClick={() => importRef.current?.click()}>
            <Icon name="open" size={13} />{t('lib.importBackup')}
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json,application/json,text/plain"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportBackup(f);
              e.target.value = '';
            }}
          />
        </div>
        <form className="lib-share-row" onSubmit={(e) => void handleOpenShare(e)}>
          <input
            value={shareInput}
            onChange={(e) => setShareInput(e.target.value)}
            placeholder={t('lib.sharePlaceholder')}
            aria-label={t('lib.sharePlaceholder')}
          />
          <button type="submit" className="small" disabled={!shareInput.trim()}>{t('lib.openShare')}</button>
        </form>
        {items.length === 0 ? (
          <div className="empty" style={{ padding: '24px 8px' }}>{t('lib.empty')}</div>
        ) : (
          <div className="lib-list">
            {items.map((e) => (
              <div key={e.id} className="lib-row">
                <button type="button" className="lib-open" onClick={() => openEntry(e)}>
                  <b>{e.name}</b>
                  <span>{t('lib.meta', { parts: e.partsCount, w: e.board.width, h: e.board.height })} · {fmtDate(e.updatedAt)}</span>
                </button>
                <button
                  type="button"
                  className={confirmId === e.id ? 'small danger lib-confirm' : 'ghost small danger'}
                  onClick={() => removeEntry(e.id)}
                  aria-label={confirmId === e.id ? t('lib.confirmDelete') : t('lib.delete')}
                  data-tip={confirmId === e.id ? undefined : t('lib.delete')}
                >
                  <Icon name="trash" size={14} />
                  {confirmId === e.id && <span>{t('lib.confirmDelete')}</span>}
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="modal-actions">
          <button type="button" onClick={onClose}>{t('common.close')}</button>
        </div>
      </div>
    </div>
  );
}
