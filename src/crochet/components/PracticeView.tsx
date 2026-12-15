import { useEffect, useRef } from 'react';
import { useCrochet, getPartAnalysis, getStats, getSteps } from '../store/crochet';
import { STITCHES } from '../engine/stitch';
import { describeStep, roundIntro } from '../engine/steps';
import Preview3D from './Preview3D';
import { Icon } from '../../components/Icon';

/** 跟练模式：一次只聚焦当前一针 */
export default function PracticeView() {
  const doc = useCrochet((s) => s.doc);
  const partIndex = useCrochet((s) => s.partIndex);
  const stepIndex = useCrochet((s) => s.stepIndex);
  const seenStitches = useCrochet((s) => s.seenStitches);
  const enterEdit = useCrochet((s) => s.enterEdit);
  const nextStep = useCrochet((s) => s.nextStep);
  const prevStep = useCrochet((s) => s.prevStep);
  const setStep = useCrochet((s) => s.setStep);
  const restartRound = useCrochet((s) => s.restartRound);
  const openCard = useCrochet((s) => s.openCard);
  const markStitchSeen = useCrochet((s) => s.markStitchSeen);
  const setCheckpoint = useCrochet((s) => s.setCheckpoint);
  const setViewPreset = useCrochet((s) => s.setViewPreset);
  const toast = useCrochet((s) => s.toast);

  const part = doc.parts[partIndex];
  const analysis = getPartAnalysis(doc, partIndex);
  const steps = getSteps(analysis);
  const step = steps[Math.max(0, Math.min(stepIndex, steps.length - 1))];
  const lastAutoShown = useRef(-1);

  // 新针法第一次出现 → 自动弹针法卡（每个步骤最多弹一次）
  useEffect(() => {
    if (!step) return;
    if (step.isNewStitch && !seenStitches.includes(step.key) && lastAutoShown.current !== step.stepIndex) {
      lastAutoShown.current = step.stepIndex;
      openCard(step.key);
      markStitchSeen(step.key);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step?.stepIndex]);

  // 每进入新的一圈：视角回正 + 每 5 圈弹检查点（且不是最后一圈）+ 自动保存进度
  const lastRound = useRef(-1);
  useEffect(() => {
    if (!step) return;
    setViewPreset('front-right');
    if (step.isRoundStart && step.round !== lastRound.current) {
      if (step.round > 1 && step.round % 5 === 0 && analysis.parsed.byRound[step.round + 1]) {
        setCheckpoint(step.round - 1);
      }
    }
    lastRound.current = step.round;
    useCrochet.getState().persist();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step?.round]);

  // 文本变化/切换部件后步骤数可能变少，做一下夹取
  useEffect(() => {
    if (steps.length && stepIndex > steps.length - 1) setStep(steps.length - 1);
  }, [steps.length, stepIndex, setStep]);

  if (!part || !step) {
    return (
      <div className="cr-practice cr-practice-empty">
        <p>这个部件的图解还是空的，没有可以跟练的步骤。</p>
        <button className="cr-btn" onClick={enterEdit}>
          回到编辑
        </button>
      </div>
    );
  }

  const r = analysis.parsed.byRound[step.round];
  const intro = roundIntro(analysis.parsed, step.round);
  const desc = describeStep(step);
  const def = STITCHES[step.key];
  const roundSteps = steps.filter((s) => s.round === step.round);
  const doneInRound = roundSteps.filter((s) => s.stepIndex < step.stepIndex).length;
  const totalSteps = steps.length;
  const overallPct = Math.round(((step.stepIndex + 1) / totalSteps) * 100);
  const isLastStep = step.stepIndex >= totalSteps - 1;
  const isLastRound = !analysis.parsed.byRound[step.round + 1];

  const goNextRound = () => {
    if (isLastRound) {
      toast('已经是最后一步啦！记得按备注收口、塞棉、缝合～', 'ok');
      return;
    }
    const first = steps.find((s) => s.round === step.round + 1);
    if (first) setStep(first.stepIndex);
  };

  const stats = getStats(doc);
  const colorName = doc.colors.find((c) => c.hex.toLowerCase() === step.color.toLowerCase())?.name ?? step.colorName;

  return (
    <div className="cr-practice">
      <aside className="cr-practice-step">
        <div className="cr-practice-head">
          <span className="cr-practice-part">{part.name}</span>
          <span className="cr-practice-progress">
            第 {step.round} 圈 · 第 {step.index + 1}/{step.roundTotal} 针
          </span>
          <span className="cr-practice-total">
            全作品已完成 {overallPct}%（{step.stepIndex + 1}/{totalSteps} 步）
          </span>
        </div>

        <div className="cr-practice-card">
          <div className="cr-step-badge" style={{ background: def.color }}>
            {def.symbol.length > 2 ? def.symbol.slice(0, 2) : def.symbol}
          </div>
          <div className="cr-step-text">
            <h2>
              第 {step.index + 1} 针 · {desc.title}
            </h2>
            <div className="cr-tags">
              {step.repeat && (
                <span className="cr-repeat-tag">
                  重复段：第 {step.repeat.index} 组 / 共 {step.repeat.total} 组
                </span>
              )}
              {colorName && (
                <span className="cr-color-tag">
                  <i style={{ background: step.color }} />
                  {colorName}
                </span>
              )}
            </div>
            <ul className="cr-step-lines">
              {desc.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
            <button
              className="cr-link"
              onClick={() => {
                openCard(step.key);
                markStitchSeen(step.key);
              }}
            >
              打开「{def.zh}」针法卡：分步动作 + 常见钩错 →
            </button>
          </div>
        </div>

        {step.isRoundStart && intro.hints.length > 0 && (
          <div className="cr-round-intro">
            <strong>本圈开工提示</strong>
            {intro.hints.map((h, i) => (
              <p key={i}>{h}</p>
            ))}
            <button className="cr-link" onClick={() => useCrochet.getState().setGuideOpen(true)}>
              看起头教学图文 →
            </button>
          </div>
        )}

        <div className="cr-practice-actions">
          <button className="cr-btn cr-btn-ghost" onClick={prevStep} disabled={step.stepIndex === 0}>
            <Icon name="arrowLeft" size={16} /> 上一针
          </button>
          {isLastStep ? (
            <button className="cr-btn cr-btn-primary cr-btn-big" onClick={goNextRound}>
              全部钩完啦 ✓
            </button>
          ) : (
            <button className="cr-btn cr-btn-primary cr-btn-big" onClick={nextStep}>
              ✓ 钩好了，下一针
            </button>
          )}
        </div>

        <div className="cr-practice-tools">
          <button className="cr-link" onClick={restartRound}>
            重来本圈
          </button>
          <span className="cr-dot-sep">·</span>
          <button className="cr-link" onClick={enterEdit}>
            回编辑
          </button>
          <span className="cr-dot-sep">·</span>
          <button className="cr-link" onClick={() => setCheckpoint(step.round)}>
            数一数本圈针数
          </button>
        </div>
      </aside>

      <section className="cr-practice-stage">
        <div className="cr-3d-wrap">
          <Preview3D parsed={analysis.parsed} partIndex={partIndex} practice onPickStitch={(rr, ii) => useCrochet.getState().selectStitch(rr, ii)} />
          <div className="cr-3d-legend">
            <span>
              <i className="cr-dot-green" /> 入针孔（上一圈）
            </span>
            <span>
              <i className="cr-dot-orange" /> 当前针位置
            </span>
            <span className="cr-3d-hint">拖动可旋转，看看这一针在立体里的位置</span>
          </div>
        </div>
        <div className="cr-view-presets">
          {[
            ['front', '正面'],
            ['front-right', '右前'],
            ['right', '右侧'],
            ['back', '背面'],
            ['left', '左侧'],
            ['top', '顶面'],
            ['bottom', '底面'],
          ].map(([id, label]) => (
            <button key={id} className="cr-chip" onClick={() => setViewPreset(id)}>
              {label}
            </button>
          ))}
        </div>
      </section>

      <aside className="cr-practice-round">
        <div className="cr-round-nav">
          <button
            className="cr-chip"
            disabled={!analysis.parsed.byRound[step.round - 1]}
            onClick={() => {
              const first = steps.find((s) => s.round === step.round - 1);
              if (first) setStep(first.stepIndex);
            }}
          >
            ◀ 上一圈
          </button>
          <strong>第 {step.round} 圈</strong>
          <button className="cr-chip" disabled={isLastRound} onClick={goNextRound}>
            下一圈 ▶
          </button>
        </div>

        <div className="cr-round-summary">
          <span>共 {r?.total ?? 0} 针</span>
          {analysis.parsed.byRound[step.round - 1] && <span>· 上一圈 {analysis.parsed.byRound[step.round - 1]!.total} 针</span>}
          <span className="cr-round-raw" title={r?.raw}>
            {r?.raw}
          </span>
        </div>

        <div className="cr-round-progress">
          <div className="cr-progress-bar">
            <i style={{ width: `${(doneInRound / Math.max(1, roundSteps.length)) * 100}%` }} />
          </div>
          <span>
            本圈 {doneInRound}/{roundSteps.length}
          </span>
        </div>

        <div className="cr-stitchtrack" aria-label="本圈逐针进度">
          {roundSteps.map((s) => {
            const d = STITCHES[s.key];
            const state = s.stepIndex < step.stepIndex ? 'done' : s.stepIndex === step.stepIndex ? 'now' : 'todo';
            return (
              <button
                key={s.stepIndex}
                className={`cr-stitchtrack-cell is-${state}`}
                style={{ background: state === 'todo' ? undefined : d.color }}
                onClick={() => setStep(s.stepIndex)}
                title={`第 ${s.index + 1} 针 ${d.zh}`}
              >
                <span>{s.index + 1}</span>
                <b>{d.symbol.length > 2 ? d.symbol.slice(0, 2) : d.symbol}</b>
              </button>
            );
          })}
        </div>

        <div className="cr-round-legend">
          {[...new Set(roundSteps.map((s) => s.key))].map((k) => (
            <button key={k} className="cr-legend-item" onClick={() => openCard(k)}>
              <i style={{ background: STITCHES[k].color }}>{STITCHES[k].symbol.length > 2 ? STITCHES[k].symbol.slice(0, 2) : STITCHES[k].symbol}</i>
              <span>{STITCHES[k].zh}</span>
            </button>
          ))}
        </div>

        {doc.notes && (
          <div className="cr-round-notes">
            <strong>收尾备注</strong>
            <p>{doc.notes}</p>
          </div>
        )}

        <div className="cr-round-foot">
          <span>{stats.stitches} 针 · 约 {Math.round(stats.stitches * 0.1)} g 线</span>
        </div>
      </aside>
    </div>
  );
}
