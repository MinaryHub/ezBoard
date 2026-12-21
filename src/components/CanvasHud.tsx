// 캔버스 플로팅 HUD: 우하단 줌 컨트롤 + 하단 중앙 선택 부품 빠른 액션 바
import { useT } from '../i18n';
import type { AlignMode } from '../store';
import type { Part } from '../types';
import Icon from './Icon';

interface Props {
  zoomPct: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
  selectedPart?: Part;
  selectedCount?: number;
  onAlign?: (mode: AlignMode) => void;
  onDeleteAll?: () => void;
  onClearSel?: () => void;
  onRotate?: () => void;
  onToggleLock?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  /** 실물 보기 뒷면일 때 배지 안내 */
  realBack?: boolean;
  onFlipBack?: () => void;
}

export default function CanvasHud({
  zoomPct,
  onZoomIn,
  onZoomOut,
  onFit,
  selectedPart,
  selectedCount = 0,
  onAlign,
  onDeleteAll,
  onClearSel,
  onRotate,
  onToggleLock,
  onDuplicate,
  onDelete,
  realBack,
  onFlipBack,
}: Props) {
  const t = useT();
  const isMulti = selectedCount > 1;
  return (
    <>
      {realBack && onFlipBack && (
        <button type="button" className="flip-pill" onClick={onFlipBack} data-tip={t('tip.flip')}>
          <Icon name="flip" size={13} />{t('rb.flipBack')}
        </button>
      )}
      {isMulti ? (
        <div className="sel-bar sel-bar-multi" role="toolbar" aria-label={t('multi.selected', { n: selectedCount })}>
          <span className="sel-ref">
            <b>{t('multi.selected', { n: selectedCount })}</b>
          </span>
          {onAlign && (
            <>
              <button type="button" className="ghost small" onClick={() => onAlign('left')} data-tip={t('multi.alignLeft')} aria-label={t('multi.alignLeft')}>
                <Icon name="alignLeft" size={14} />
              </button>
              <button type="button" className="ghost small" onClick={() => onAlign('centerX')} data-tip={t('multi.alignCenterX')} aria-label={t('multi.alignCenterX')}>
                <Icon name="alignCenterX" size={14} />
              </button>
              <button type="button" className="ghost small" onClick={() => onAlign('right')} data-tip={t('multi.alignRight')} aria-label={t('multi.alignRight')}>
                <Icon name="alignRight" size={14} />
              </button>
              <span className="sel-sep" />
              <button type="button" className="ghost small" onClick={() => onAlign('top')} data-tip={t('multi.alignTop')} aria-label={t('multi.alignTop')}>
                <Icon name="alignTop" size={14} />
              </button>
              <button type="button" className="ghost small" onClick={() => onAlign('centerY')} data-tip={t('multi.alignCenterY')} aria-label={t('multi.alignCenterY')}>
                <Icon name="alignCenterY" size={14} />
              </button>
              <button type="button" className="ghost small" onClick={() => onAlign('bottom')} data-tip={t('multi.alignBottom')} aria-label={t('multi.alignBottom')}>
                <Icon name="alignBottom" size={14} />
              </button>
              {selectedCount >= 3 && (
                <>
                  <span className="sel-sep" />
                  <button type="button" className="ghost small" onClick={() => onAlign('distributeX')} data-tip={t('multi.distX')} aria-label={t('multi.distX')}>
                    <Icon name="distributeX" size={14} />
                  </button>
                  <button type="button" className="ghost small" onClick={() => onAlign('distributeY')} data-tip={t('multi.distY')} aria-label={t('multi.distY')}>
                    <Icon name="distributeY" size={14} />
                  </button>
                </>
              )}
            </>
          )}
          {onDeleteAll && (
            <>
              <span className="sel-sep" />
              <button type="button" className="ghost small danger" onClick={onDeleteAll} data-tip={t('multi.deleteAll')} aria-label={t('multi.deleteAll')}>
                <Icon name="trash" size={14} />
              </button>
            </>
          )}
          {onClearSel && (
            <button type="button" className="ghost small" onClick={onClearSel} aria-label={t('common.close')}>
              <Icon name="close" size={13} />
            </button>
          )}
        </div>
      ) : selectedPart && (
        <div className="sel-bar" role="toolbar" aria-label={selectedPart.ref}>
          <span className="sel-ref">
            <b>{selectedPart.ref}</b>
            {selectedPart.value && <em>{selectedPart.value}</em>}
          </span>
          {onToggleLock && (
            <button
              type="button"
              className={`ghost small ${selectedPart.locked ? 'engaged' : ''}`}
              onClick={onToggleLock}
              data-tip={t('tip.lock')}
              aria-label={selectedPart.locked ? t('part.unlock') : t('part.lock')}
              aria-pressed={!!selectedPart.locked}
            >
              <Icon name={selectedPart.locked ? 'lock' : 'unlock'} size={14} />
              <span>{selectedPart.locked ? t('part.unlock') : t('part.lock')}</span>
            </button>
          )}
          {onRotate && !selectedPart.locked && (
            <button type="button" className="ghost small" onClick={onRotate} data-tip={t('tip.rotate')} aria-label={t('tip.rotate')}>
              <Icon name="rotate" size={14} /><span>{t('sb.rotate')}</span>
            </button>
          )}
          {onDuplicate && (
            <button type="button" className="ghost small" onClick={onDuplicate} data-tip={t('tip.duplicate')} aria-label={t('tip.duplicate')}>
              <Icon name="copy" size={14} /><span>{t('part.duplicate')}</span>
            </button>
          )}
          {onDelete && (
            <button type="button" className="ghost small danger" onClick={onDelete} data-tip={t('tip.delete')} aria-label={t('tip.delete')}>
              <Icon name="trash" size={14} /><span>{t('part.delete')}</span>
            </button>
          )}
        </div>
      )}
      <div className="zoom-hud" role="group" aria-label="Zoom">
        <button type="button" className="ghost small" onClick={onZoomOut} data-tip={t('zoom.out')} aria-label={t('zoom.out')}>
          <Icon name="zoomOut" size={14} />
        </button>
        <button type="button" className="ghost small zoom-pct num" onClick={onFit} data-tip={t('zoom.fit')} aria-label={t('zoom.fit')}>
          {zoomPct}%
        </button>
        <button type="button" className="ghost small" onClick={onZoomIn} data-tip={t('zoom.in')} aria-label={t('zoom.in')}>
          <Icon name="zoomIn" size={14} />
        </button>
      </div>
    </>
  );
}
