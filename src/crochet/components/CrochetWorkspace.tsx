import { useEffect, useState } from 'react';
import { useCrochet, getPartAnalysis, getStats } from '../store/crochet';
import PatternEditor from './PatternEditor';
import RoundPanel from './RoundPanel';
import PracticeView from './PracticeView';
import Preview3D from './Preview3D';
import StitchCard from './StitchCard';
import CheckpointCard from './CheckpointCard';
import ExportDialog from './ExportDialog';
import { Icon } from '../../components/Icon';
import { STITCHES, type StitchKey } from '../engine/stitch';
import { START_GUIDES } from '../engine/tutorial';
import ImageImportDialog from './ImageImportDialog';

/** 起头教学弹窗 */
function GuideDialog() {
  const open = useCrochet((s) => s.guideOpen);
  const setOpen = useCrochet((s) => s.setGuideOpen);
  if (!open) return null;
  const guides = [START_GUIDES['magic-ring'], START_GUIDES['chain-start'], START_GUIDES['chain-turn']];
  return (
    <div className="cr-modal-backdrop" onClick={() => setOpen(false)}>
      <div className="cr-modal cr-modal-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="起头教学">
        <div className="cr-modal-head">
          <h3>起头教学：怎么把第一针钩起来</h3>
          <button className="icon-btn" onClick={() => setOpen(false)} aria-label="关闭起头教学">
            ✕
          </button>
        </div>
        <div className="cr-guide-grid">
          {guides.map((g) => (
            <section key={g.id} className="cr-guide-card">
              <h4>{g.title}</h4>
              <ol className="cr-steps-list">
                {g.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
              <p className="cr-tip">{g.tip}</p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

function CrochetToasts() {
  const toasts = useCrochet((s) => s.toasts);
  const dismiss = useCrochet((s) => s.dismissToast);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`} role="status">
          <span className="toast-dot" />
          <span className="toast-text">{t.text}</span>
          <button className="toast-x" onClick={() => dismiss(t.id)} aria-label="关闭提示">
            <Icon name="close" size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

const LEGEND_KEYS: StitchKey[] = ['X', 'V', 'A', 'W', 'M', 'T', 'F', 'SS', 'CH'];

export default function CrochetWorkspace() {
  const doc = useCrochet((s) => s.doc);
  const screen = useCrochet((s) => s.screen);
  const partIndex = useCrochet((s) => s.partIndex);
  const viewPreset = useCrochet((s) => s.viewPreset);
  const goHome = useCrochet((s) => s.goHome);
  const enterEdit = useCrochet((s) => s.enterEdit);
  const enterPractice = useCrochet((s) => s.enterPractice);
  const setViewPreset = useCrochet((s) => s.setViewPreset);
  const selectStitch = useCrochet((s) => s.selectStitch);
  const openCard = useCrochet((s) => s.openCard);
  const setExportOpen = useCrochet((s) => s.setExportOpen);
  const [zoomSignal, setZoomSignal] = useState(0);
  const [imgOpen, setImgOpen] = useState(false);

  const analysis = getPartAnalysis(doc, partIndex);
  const stats = getStats(doc);

  // 自动保存（文档变化后 1.2 秒）
  useEffect(() => {
    const t = window.setTimeout(() => useCrochet.getState().persist(), 1200);
    return () => window.clearTimeout(t);
  }, [doc]);

  // 快捷键：跟练态方向键翻针
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useCrochet.getState();
      if (st.screen !== 'practice') return;
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        st.nextStep();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        st.prevStep();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const isPractice = screen === 'practice';

  return (
    <div className={`cr-app ${isPractice ? 'is-practice' : ''}`}>
      <header className="cr-topbar">
        <button className="cr-home-btn" onClick={goHome} title="回到钩织首页">
          <Icon name="arrowLeft" size={16} />
        </button>
        <div className="cr-brand">
          <span className="cr-brand-yarn" aria-hidden="true" />
          <span className="cr-brand-name">玉琦 · 毛线钩织</span>
        </div>
        <div className="cr-top-title">{doc.title}</div>
        <div className="cr-top-stats">
          <span>
            {stats.rounds} 圈 · {stats.stitches} 针
          </span>
          {stats.errors > 0 ? (
            <span className="cr-stat-err">{stats.errors} 处错误</span>
          ) : stats.warns > 0 ? (
            <span className="cr-stat-warn">{stats.warns} 条提醒</span>
          ) : (
            <span className="cr-stat-ok">✓ 图解无误</span>
          )}
        </div>
        <div className="cr-top-actions">
          <div className="cr-mode-switch" role="group" aria-label="模式切换">
            <button className={!isPractice ? 'is-active' : ''} onClick={enterEdit}>
              编辑
            </button>
            <button className={isPractice ? 'is-active' : ''} onClick={() => enterPractice()}>
              跟练
            </button>
          </div>
          <button className="cr-btn cr-btn-ghost cr-btn-sm cr-btn-img" onClick={() => setImgOpen(true)}>
            <Icon name="image" size={15} /> 图片转图解
          </button>
          <button className="cr-btn cr-btn-ghost cr-btn-sm" onClick={() => openCard('X')}>
            针法卡
          </button>
          <button className="cr-btn cr-btn-primary cr-btn-sm" onClick={() => setExportOpen(true)}>
            <Icon name="download" size={15} /> 导出 / 保存
          </button>
        </div>
      </header>

      {isPractice ? (
        <>
          {doc.parts.length > 1 && (
            <div className="cr-practice-parts">
              <span>部件：</span>
              {doc.parts.map((p, i) => (
                <button
                  key={p.id}
                  className={`cr-chip ${i === partIndex ? 'is-active' : ''}`}
                  onClick={() => useCrochet.getState().selectPart(i)}
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
          <PracticeView />
        </>
      ) : (
        <div className="cr-edit-grid">
          <PatternEditor />
          <main className="cr-center">
            <div className="cr-3d-wrap">
              <Preview3D
                parsed={analysis.parsed}
                partIndex={partIndex}
                practice={false}
                onPickStitch={(r, i) => selectStitch(r, i)}
                zoomSignal={zoomSignal}
              />
              <div className="cr-3d-badge">
                <strong>{doc.title}</strong>
                <span>
                  {analysis.part.name} · {analysis.parsed.rounds.length} 圈 · 最大 {Math.max(0, ...analysis.parsed.rounds.map((r) => r.total))} 针
                </span>
              </div>
              <div className="cr-3d-zoom">
                <button className="icon-btn icon-btn-sm" onClick={() => setZoomSignal(-1)} title="缩小视角" aria-label="缩小视角">
                  <Icon name="minus" size={15} />
                </button>
                <span>3D 线圈预览 · 可拖动旋转</span>
                <button className="icon-btn icon-btn-sm" onClick={() => setZoomSignal(1)} title="放大视角" aria-label="放大视角">
                  <Icon name="plus" size={15} />
                </button>
              </div>
            </div>
            <div className="cr-view-presets">
              {[
                ['front', '正面'],
                ['front-right', '右前'],
                ['right', '右侧'],
                ['back-right', '右后'],
                ['back', '背面'],
                ['back-left', '左后'],
                ['left', '左侧'],
                ['front-left', '左前'],
                ['top', '顶面'],
                ['bottom', '底面'],
              ].map(([id, label]) => (
                <button key={id} className={`cr-chip ${viewPreset === id ? 'is-active' : ''}`} onClick={() => setViewPreset(id)}>
                  {label}
                </button>
              ))}
            </div>
            <div className="cr-legend-bar">
              {LEGEND_KEYS.map((k) => (
                <button key={k} className="cr-legend-item" onClick={() => openCard(k)} title="打开针法卡">
                  <i style={{ background: STITCHES[k].color }}>{STITCHES[k].symbol}</i>
                  <span>{STITCHES[k].zh}</span>
                </button>
              ))}
            </div>
          </main>
          <RoundPanel />
        </div>
      )}

      <StitchCard />
      <CheckpointCard />
      <ExportDialog />
      <GuideDialog />
      <ImageImportDialog open={imgOpen} onClose={() => setImgOpen(false)} />
      <CrochetToasts />
    </div>
  );
}
