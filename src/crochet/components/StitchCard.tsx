import { STITCHES, type StitchKey } from '../engine/stitch';
import { TUTORIALS, START_GUIDES, loopStateCaption } from '../engine/tutorial';
import { useCrochet } from '../store/crochet';

const LOOP_KEYS: StitchKey[] = ['X', 'V', 'A', 'W', 'M', 'T', 'F', 'E', 'SS', 'CH', 'PUFF', 'POP', 'BOB'];

/** 简易线圈状态图：钩针上一排圆点表示线圈数 */
function LoopDiagram({ states, color }: { states: number[]; color: string }) {
  return (
    <div className="cr-loopdiagram" aria-label="钩针上的线圈变化">
      {states.map((n, i) => (
        <div key={i} className="cr-loopstate">
          <div className="cr-loopstate-dots">
            {Array.from({ length: Math.max(1, n) }).map((_, k) => (
              <i key={k} style={{ background: color }} />
            ))}
          </div>
          <span>{loopStateCaption(n)}</span>
          {i < states.length - 1 && <em>→</em>}
        </div>
      ))}
    </div>
  );
}

export default function StitchCard() {
  const cardKey = useCrochet((s) => s.cardKey);
  const close = useCrochet((s) => s.closeCard);
  const markSeen = useCrochet((s) => s.markStitchSeen);
  if (!cardKey) return null;
  const key = cardKey as StitchKey;
  const def = STITCHES[key];
  const tut = TUTORIALS[key];
  if (!def || !tut) return null;

  return (
    <div className="cr-drawer-backdrop" onClick={close}>
      <aside className="cr-drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`${def.zh} 针法卡`}>
        <header className="cr-drawer-head">
          <span className="cr-symbol-badge" style={{ background: def.color }}>
            {def.symbol}
          </span>
          <div className="cr-drawer-title">
            <h3>{def.zh}</h3>
            <p>
              {def.en} · US: {def.us} · 中文圈记法：{def.symbol}
            </p>
          </div>
          <button className="icon-btn" onClick={close} aria-label="关闭针法卡">
            ✕
          </button>
        </header>
        <div className="cr-drawer-body">
          <p className="cr-mantra">口诀：{def.mantra}</p>
          {tut.loopStates && (
            <div className="cr-card-block">
              <h4>钩针上的线圈</h4>
              <LoopDiagram states={tut.loopStates} color={def.color} />
            </div>
          )}
          <div className="cr-card-block">
            <h4>一步一步</h4>
            <ol className="cr-steps-list">
              {tut.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>
          <div className="cr-card-block">
            <h4>常见钩错</h4>
            <ul className="cr-mistakes">
              {tut.mistakes.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>
          <div className="cr-card-block">
            <h4>全部针法对照</h4>
            <div className="cr-stitch-index">
              {LOOP_KEYS.map((k) => {
                const d = STITCHES[k];
                return (
                  <button
                    key={k}
                    className={`cr-stitch-chip ${k === key ? 'is-active' : ''}`}
                    onClick={() => {
                      useCrochet.setState({ cardKey: k });
                      markSeen(k);
                    }}
                  >
                    <i style={{ background: d.color }}>{d.symbol.length > 2 ? d.symbol.slice(0, 2) : d.symbol}</i>
                    {d.zh}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="cr-card-block cr-start-guide">
            <h4>起针教学</h4>
            <details>
              <summary>{START_GUIDES['magic-ring'].title}</summary>
              <ol className="cr-steps-list">
                {START_GUIDES['magic-ring'].steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
              <p className="cr-tip">{START_GUIDES['magic-ring'].tip}</p>
            </details>
            <details>
              <summary>{START_GUIDES['chain-start'].title}</summary>
              <ol className="cr-steps-list">
                {START_GUIDES['chain-start'].steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
              <p className="cr-tip">{START_GUIDES['chain-start'].tip}</p>
            </details>
            <details>
              <summary>{START_GUIDES['chain-turn'].title}</summary>
              <ol className="cr-steps-list">
                {START_GUIDES['chain-turn'].steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
              <p className="cr-tip">{START_GUIDES['chain-turn'].tip}</p>
            </details>
          </div>
        </div>
      </aside>
    </div>
  );
}
