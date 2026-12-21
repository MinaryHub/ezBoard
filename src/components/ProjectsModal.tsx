// 다중 프로젝트 로컬 보관함 모달
import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { useT } from '../i18n';
import { deleteProjectFromLibrary, listSavedProjects, saveProjectToLibrary, type SavedProjectEntry } from '../lib/projects';
import Icon from './Icon';

export default function ProjectsModal({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project);
  const { loadProject, markSaved, notify } = useStore.getState();
  const t = useT();
  const [items, setItems] = useState<SavedProjectEntry[]>(() => listSavedProjects());
  const [confirmId, setConfirmId] = useState<string | null>(null);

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
        <div className="row" style={{ marginBottom: 10 }}>
          <button type="button" className="primary" style={{ flex: 1 }} onClick={() => saveCurrent(false)}>
            <Icon name="save" size={14} />{t('lib.saveCurrent')}
          </button>
          <button type="button" style={{ flex: 1 }} onClick={() => saveCurrent(true)}>
            <Icon name="copy" size={14} />{t('lib.saveCopy')}
          </button>
        </div>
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
