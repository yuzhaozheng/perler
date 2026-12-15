import { useState } from 'react';
import { useCrochet, getPartAnalysis } from '../store/crochet';
import { COUNT_ERRORS } from '../engine/tutorial';

/** 检查点自检卡：每 5~10 圈在跟练中弹出，用户数针后反馈 */
export default function CheckpointCard() {
  const round = useCrochet((s) => s.checkpointRound);
  const setCheckpoint = useCrochet((s) => s.setCheckpoint);
  const doc = useCrochet((s) => s.doc);
  const partIndex = useCrochet((s) => s.partIndex);
  const [showErrors, setShowErrors] = useState(false);

  if (round === null) return null;
  const analysis = getPartAnalysis(doc, partIndex);
  const r = analysis.parsed.byRound[round];
  if (!r) return null;
  const nextR = analysis.parsed.byRound[round + 1];

  return (
    <div className="cr-modal-backdrop" onClick={() => setCheckpoint(null)}>
      <div className="cr-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="检查点自检">
        <div className="cr-modal-head">
          <span className="cr-checkpoint-badge">检查点</span>
          <h3>第 {round} 圈钩完了？数一数</h3>
        </div>
        <div className="cr-checkpoint-body">
          <p className="cr-checkpoint-count">
            本圈应该正好是 <strong>{r.total}</strong> 针
          </p>
          <p className="cr-checkpoint-hint">数本圈顶部的辫子（V 算 2 针；起立针不计入），从记号扣那一针开始绕一圈数。</p>
          {nextR && <p className="cr-checkpoint-hint">接下来：第 {nextR.n} 圈是 {nextR.total} 针。</p>}
          <div className="cr-checkpoint-actions">
            <button
              className="cr-btn cr-btn-primary"
              onClick={() => {
                setShowErrors(false);
                setCheckpoint(null);
              }}
            >
              针数对上了，继续
            </button>
            <button className="cr-btn" onClick={() => setShowErrors((v) => !v)}>
              {showErrors ? '收起排查' : '针数不对，怎么办？'}
            </button>
          </div>
          {showErrors && (
            <ul className="cr-mistakes cr-checkpoint-errors">
              {COUNT_ERRORS.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="cr-modal-foot">
          <button className="cr-link" onClick={() => setCheckpoint(null)}>
            跳过检查点
          </button>
        </div>
      </div>
    </div>
  );
}
