// PCB 리본용 보드 크기 인라인 편집 + 프리셋 / 부품 맞춤 팝오버
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useStore } from '../store';
import { useT } from '../i18n';
import Icon from './Icon';

const PRESETS: [number, number][] = [
  [40, 30],
  [50, 40],
  [70, 50],
  [100, 80],
  [100, 100],
];

export default function BoardSizeControl({ widthInputRef }: { widthInputRef?: RefObject<HTMLInputElement | null> }) {
  const board = useStore((s) => s.project.board);
  const hasParts = useStore((s) => s.project.parts.length > 0);
  const { setBoard, fitBoardToParts } = useStore.getState();
  const t = useT();

  const [draft, setDraft] = useState<{ origW: number; origH: number; w: string; h: string } | null>(null);
  const [popPos, setPopPos] = useState<{ left: number; top: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const open = popPos !== null;

  const wStr = draft && draft.origW === board.width && draft.origH === board.height ? draft.w : String(board.width);
  const hStr = draft && draft.origW === board.width && draft.origH === board.height ? draft.h : String(board.height);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: Event) => {
      if (!wrapRef.current?.contains(e.target as Node)) setPopPos(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopPos(null);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggleOpen = () => {
    if (open) {
      setPopPos(null);
      return;
    }
    const r = wrapRef.current?.getBoundingClientRect();
    if (!r) return;
    const popW = 228;
    const left = Math.max(8, Math.min(window.innerWidth - popW - 8, r.left));
    setPopPos({ left, top: r.bottom + 6 });
  };

  const commit = (nextW = wStr, nextH = hStr) => {
    const pw = Number(nextW);
    const ph = Number(nextH);
    const nw = Number.isFinite(pw) && pw > 0 ? Math.min(200, Math.max(10, Math.round(pw))) : board.width;
    const nh = Number.isFinite(ph) && ph > 0 ? Math.min(200, Math.max(10, Math.round(ph))) : board.height;
    setDraft(null);
    if (nw !== board.width || nh !== board.height) setBoard(nw, nh);
  };

  const cheapOk = board.width <= 100 && board.height <= 100;

  return (
    <div className="bsize-wrap" ref={wrapRef}>
      <div className="bsize-inputs">
        <label className="bsize-field" data-tip={t('tip.boardWidth')}>
          <span>W</span>
          <input
            ref={widthInputRef}
            type="number"
            min={10}
            max={200}
            step={1}
            value={wStr}
            aria-label={t('board.width')}
            onChange={(e) => setDraft({ origW: board.width, origH: board.height, w: e.target.value, h: hStr })}
            onBlur={() => commit()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                commit();
                (e.target as HTMLInputElement).blur();
              }
            }}
          />
        </label>
        <span className="bsize-x">×</span>
        <label className="bsize-field" data-tip={t('tip.boardHeight')}>
          <span>H</span>
          <input
            type="number"
            min={10}
            max={200}
            step={1}
            value={hStr}
            aria-label={t('board.height')}
            onChange={(e) => setDraft({ origW: board.width, origH: board.height, w: wStr, h: e.target.value })}
            onBlur={() => commit()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                commit();
                (e.target as HTMLInputElement).blur();
              }
            }}
          />
        </label>
        <span className="bsize-unit">mm</span>
      </div>
      <div className="bsize-actions">
        <button
          type="button"
          className="ghost small"
          disabled={!hasParts}
          onClick={() => { fitBoardToParts(); setPopPos(null); }}
          data-tip={t('tip.boardFit')}
        >
          <Icon name="fit" size={12} />{t('board.fitParts')}
        </button>
        <button
          type="button"
          className={`ghost small ${open ? 'engaged' : ''}`}
          onClick={toggleOpen}
          data-tip={open ? undefined : t('tip.boardPresets')}
          aria-expanded={open}
          aria-haspopup="menu"
        >
          {t('board.presets')}<Icon name="chevron" size={12} />
        </button>
      </div>
      {popPos && (
        <div className="bsize-pop" style={{ left: popPos.left, top: popPos.top }} role="dialog" aria-label={t('order.boardSize')}>
          <div className="bsize-pop-title">{t('order.boardSize')}</div>
          <div className="bsize-preset-grid">
            {PRESETS.map(([pw, ph]) => (
              <button
                key={`${pw}x${ph}`}
                type="button"
                className={`small num ${board.width === pw && board.height === ph ? 'engaged' : ''}`}
                onClick={() => { setDraft(null); setBoard(pw, ph); setPopPos(null); }}
              >
                {pw}×{ph}
              </button>
            ))}
          </div>
          <div className="bsize-pop-foot">
            <span className={`tier-badge ${cheapOk ? 'ok' : 'over'}`}>{cheapOk ? t('order.cheapOk') : t('order.cheapOver')}</span>
          </div>
          <div className="bsize-pop-hint">{t('board.dragHint')}</div>
        </div>
      )}
    </div>
  );
}
