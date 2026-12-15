import { useCrochet, getPartAnalysis } from '../store/crochet';
import { STITCHES } from '../engine/stitch';
import { describeStep } from '../engine/steps';
import type { PracticeStep } from '../engine/steps';
import { placeLabel } from '../engine/attach';

/** 右侧：圈导航 + 逐针网格 + 当前针详情（复刻截图右栏的信息密度） */
export default function RoundPanel() {
  const doc = useCrochet((s) => s.doc);
  const partIndex = useCrochet((s) => s.partIndex);
  const round = useCrochet((s) => s.round);
  const selected = useCrochet((s) => s.selected);
  const selectRound = useCrochet((s) => s.selectRound);
  const selectStitch = useCrochet((s) => s.selectStitch);
  const enterPractice = useCrochet((s) => s.enterPractice);
  const openCard = useCrochet((s) => s.openCard);

  const analysis = getPartAnalysis(doc, partIndex);
  const parsed = analysis.parsed;
  const rounds = parsed.rounds;
  const r = parsed.byRound[round] ?? rounds[0];
  const prev = r ? parsed.byRound[r.n - 1] : undefined;
  const next = r ? parsed.byRound[r.n + 1] : undefined;
  const stitch = r && selected !== null ? r.stitches[selected] : undefined;

  if (!r) {
    return (
      <div className="cr-right cr-right-empty">
        <p>这个部件还没有圈，先在左边写图解，例如：</p>
        <pre className="cr-empty-code">{'R1: 6X (6)\nR2: 6V (12)\nR3: (X, V)*6 (18)'}</pre>
      </div>
    );
  }

  const curIdx = rounds.findIndex((x) => x.n === r.n);
  const go = (d: number) => {
    const t = rounds[curIdx + d];
    if (t) selectRound(t.n);
  };

  const detailStep: PracticeStep | null = stitch
    ? {
        stepIndex: 0,
        round: r.n,
        index: selected!,
        key: stitch.key,
        color: stitch.color,
        colorName: stitch.colorName,
        targetStart: stitch.targetStart,
        targetEnd: stitch.targetEnd,
        sourceRound: stitch.targetStart >= 0 ? r.n - 1 : null,
        sourceLabel: stitch.sourceLabel,
        repeat: stitch.repeat,
        roundTotal: r.total,
        isRoundStart: selected === 0,
        isRoundEnd: selected === r.total - 1,
        isNewStitch: false,
        flat: r.flat,
      }
    : null;
  const desc = detailStep ? describeStep(detailStep) : null;
  const def = stitch ? STITCHES[stitch.key] : null;

  // 来源针高亮：上一圈里被这一针吃进的针
  const sourceStitches = stitch && stitch.targetStart >= 0 && prev ? prev.stitches.slice(stitch.targetStart, stitch.targetEnd + 1) : [];

  return (
    <div className="cr-right">
      <div className="cr-right-head">
        <h3>逐针查看</h3>
        <span className="cr-right-sub">{analysis.part.name}</span>
      </div>

      <div className="cr-round-nav">
        <button className="cr-chip" disabled={curIdx <= 0} onClick={() => go(-1)}>
          ◀ 上一圈
        </button>
        <div className="cr-round-picker">
          <strong>第 {r.n} 圈</strong>
          <span>
            {r.total} 针{r.flat ? ' · 片钩' : ''}
          </span>
          <select
            value={r.n}
            onChange={(e) => selectRound(Number(e.target.value))}
            aria-label="选择圈"
            className="cr-round-select"
          >
            {rounds.map((x) => (
              <option key={x.n} value={x.n}>
                第 {x.n} 圈 · {x.total} 针
              </option>
            ))}
          </select>
        </div>
        <button className="cr-chip" disabled={curIdx >= rounds.length - 1} onClick={() => go(1)}>
          下一圈 ▶
        </button>
      </div>

      <div className="cr-round-meta">
        <span>
          旧 {prev ? prev.total : '起针'} 针 → 成 {r.total} 针
        </span>
        <code className="cr-round-rawline">{r.raw}</code>
      </div>

      {(() => {
        const joins = (doc.attaches ?? []).filter((a) => a.toPartId === analysis.part.id && a.toRound === r.n);
        if (!joins.length) return null;
        const selectPart = useCrochet.getState().selectPart;
        return (
          <div className="cr-round-attaches">
            <span className="cr-round-attaches-label">✂ 缝合点</span>
            {joins.map((a) => {
              const idx = doc.parts.findIndex((p) => p.id === a.partId);
              const name = doc.parts[idx]?.name ?? a.partId;
              return (
                <button key={a.partId} className="cr-chip cr-chip-join" onClick={() => idx >= 0 && selectPart(idx)} title="跳到这个部件">
                  {name} 缝在{r.n === 1 ? '顶部' : `第 ${r.n} 圈`}的{placeLabel(a.place)}
                </button>
              );
            })}
          </div>
        );
      })()}

      <div className="cr-grid-head">
        <span>逐针查看</span>
        <button
          className="cr-link"
          onClick={() => enterPractice(selected !== null ? { round: r.n, index: selected } : undefined)}
        >
          {selected !== null ? '从这一针开始跟练' : '从本圈开始跟练'} →
        </button>
      </div>

      <div className="cr-stitchgrid" role="grid" aria-label={`第 ${r.n} 圈逐针列表`}>
        {r.stitches.map((s, i) => {
          const d = STITCHES[s.key];
          const isSel = selected === i;
          const isSrc = sourceStitches.includes(s);
          const isFromNext = next && selected !== null && next.stitches[selected] && next.stitches[selected].targetStart <= i && i <= next.stitches[selected].targetEnd;
          return (
            <button
              key={i}
              className={`cr-stitchcell ${isSel ? 'is-selected' : ''} ${isSrc ? 'is-source' : ''} ${isFromNext ? 'is-source' : ''}`}
              onClick={() => selectStitch(r.n, isSel ? null : i)}
              title={`第 ${i + 1} 针 ${d.zh}${s.sourceLabel ? ` ← ${s.sourceLabel}` : ''}`}
              aria-pressed={isSel}
            >
              <span className="cr-cell-no">{String(i + 1).padStart(2, '0')}</span>
              <span className="cr-cell-sym" style={{ background: s.color }}>
                {d.symbol.length > 2 ? d.symbol.slice(0, 2) : d.symbol}
              </span>
              {s.colorName && <span className="cr-cell-color" style={{ background: s.color }} title={s.colorName} />}
            </button>
          );
        })}
      </div>

      <div className="cr-stitchdetail">
        {!stitch || !desc || !def ? (
          <div className="cr-detail-empty">
            <p>点上面任意一针，查看它在上一圈从哪里入针、怎么钩。</p>
            <div className="cr-legend-row">
              {[...new Map(r.stitches.map((s) => [s.key, STITCHES[s.key]])).values()].map((d) => (
                <button key={d.key} className="cr-legend-item" onClick={() => openCard(d.key)} title="打开针法卡">
                  <i style={{ background: d.color }}>{d.symbol.length > 2 ? d.symbol.slice(0, 2) : d.symbol}</i>
                  <span>{d.zh}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="cr-detail-head">
              <span className="cr-symbol-badge" style={{ background: def.color }}>
                {def.symbol.length > 2 ? def.symbol.slice(0, 2) : def.symbol}
              </span>
              <div>
                <strong>
                  第 {r.n} 圈 · 第 {(selected ?? 0) + 1} 针 · {def.zh}
                </strong>
                <span className="cr-detail-sub">
                  {def.en} · US {def.us}
                  {stitch.colorName ? ` · 颜色 ${stitch.colorName}` : ''}
                </span>
              </div>
              <button className="cr-btn cr-btn-sm" onClick={() => openCard(stitch.key)}>
                针法卡
              </button>
            </div>

            <div className="cr-detail-flow">
              {stitch.targetStart >= 0 && prev ? (
                <div className="cr-flow-row">
                  <span className="cr-flow-label cr-flow-in">入针</span>
                  <span>
                    R{prev.n}-{stitch.targetStart + 1}
                    {stitch.targetEnd > stitch.targetStart ? ` ～ ${stitch.targetEnd + 1}` : ''}（上一圈）
                  </span>
                </div>
              ) : (
                <div className="cr-flow-row">
                  <span className="cr-flow-label cr-flow-in">入针</span>
                  <span>{r.n === 1 ? '起针的线圈里' : '上一圈'}</span>
                </div>
              )}
              <div className="cr-flow-row">
                <span className="cr-flow-label cr-flow-out">出针</span>
                <span>
                  R{r.n}-{(selected ?? 0) + 1}
                </span>
              </div>
              <ul className="cr-step-lines">
                {desc.lines.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
              {r.flat && <span className="cr-tag-flat">片钩行</span>}
            </div>

            <div className="cr-detail-actions">
              <button
                className="cr-btn cr-btn-primary"
                onClick={() => enterPractice({ round: r.n, index: selected! })}
              >
                从这里开始跟练
              </button>
              {stitch.repeat && (
                <span className="cr-repeat-tag">
                  属于重复段：第 {stitch.repeat.index} 组 / 共 {stitch.repeat.total} 组
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
