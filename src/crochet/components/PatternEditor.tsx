import { useMemo, useRef } from 'react';
import { useCrochet, getPartAnalysis, getDiagnosticsByLine } from '../store/crochet';
import { STITCHES } from '../engine/stitch';
import { describeAttach, type Attach, type AttachPlace } from '../engine/attach';

/** 左侧：部件标签 + 作品信息 + 图解文本编辑器（带逐行诊断与当前针高亮） */
export default function PatternEditor() {
  const doc = useCrochet((s) => s.doc);
  const partIndex = useCrochet((s) => s.partIndex);
  const setPartText = useCrochet((s) => s.setPartText);
  const selectPart = useCrochet((s) => s.selectPart);
  const addPart = useCrochet((s) => s.addPart);
  const removePart = useCrochet((s) => s.removePart);
  const renamePart = useCrochet((s) => s.renamePart);
  const selectStitch = useCrochet((s) => s.selectStitch);
  const openCard = useCrochet((s) => s.openCard);
  const setTitle = useCrochet((s) => s.setTitle);
  const setNotes = useCrochet((s) => s.setNotes);
  const setPartFlatFrom = useCrochet((s) => s.setPartFlatFrom);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const part = doc.parts[partIndex];
  const analysis = getPartAnalysis(doc, partIndex);
  const diagByLine = useMemo(() => getDiagnosticsByLine(analysis), [analysis]);
  const lines = part.text.split('\n');
  const gutterRef = useRef<HTMLDivElement>(null);

  const jumpToLine = (line: number) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const before = lines.slice(0, line - 1).join('\n');
    const start = before.length + (line > 1 ? 1 : 0);
    ta.focus();
    ta.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
    const lineHeight = 22;
    ta.scrollTop = Math.max(0, (line - 1) * lineHeight - 60);
  };

  /** 点击编辑器里的某个针法 token，选中对应的针 */
  const handleCaret = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const pos = ta.selectionStart;
    const linesBefore = part.text.slice(0, pos).split('\n');
    const lineNo = linesBefore.length;
    const col = linesBefore[linesBefore.length - 1].length;
    const r = analysis.parsed.rounds.find((x) => x.line === lineNo);
    if (!r) return;
    // 找同一列（同一 token）的针
    const hit = r.stitches.find((s) => s.col <= col && col <= s.col + 4);
    if (hit) selectStitch(r.n, hit.index);
  };

  return (
    <div className="cr-left">
      <div className="cr-parts">
        {doc.parts.map((p, i) => {
          const a = getPartAnalysis(doc, i);
          const hasErr = a.parsed.diagnostics.some((d) => d.severity === 'error');
          return (
            <div key={p.id} className={`cr-part-tab ${i === partIndex ? 'is-active' : ''}`}>
              <button className="cr-part-tab-btn" onClick={() => selectPart(i)}>
                {hasErr && <i className="cr-dot-err" title="这个部件有错误" />}
                {p.name}
                <span className="cr-part-tab-meta">{a.parsed.rounds.length} 圈</span>
              </button>
              {doc.parts.length > 1 && (
                <button
                  className="cr-part-tab-x"
                  title="删除这个部件"
                  onClick={() => {
                    if (window.confirm(`删除部件「${p.name}」？`)) removePart(i);
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          );
        })}
        <button className="cr-part-add" onClick={addPart} title="添加部件（胳膊、腿、帽子…）">
          ＋ 部件
        </button>
      </div>

      <div className="cr-left-body">
        <div className="cr-title-row">
          <input className="cr-title-input" value={doc.title} onChange={(e) => setTitle(e.target.value)} aria-label="作品名" />
          <input
            className="cr-part-name-input"
            value={part.name}
            onChange={(e) => renamePart(partIndex, e.target.value)}
            aria-label="部件名"
            title="部件名（会显示在导出图里）"
          />
        </div>

        <div className="cr-editor-wrap">
          <div className="cr-gutter" ref={gutterRef} aria-hidden="true">
            {lines.map((_, i) => {
              const ds = diagByLine.get(i + 1);
              const worst = ds?.some((d) => d.severity === 'error') ? 'err' : ds?.length ? 'warn' : '';
              return (
                <div key={i} className={`cr-gutter-line ${worst}`} onClick={() => jumpToLine(i + 1)} title={ds?.map((d) => d.message).join('\n')}>
                  {ds?.length ? (worst === 'err' ? '✕' : '!') : i + 1}
                </div>
              );
            })}
          </div>
          <textarea
            ref={textareaRef}
            className="cr-editor"
            spellCheck={false}
            value={part.text}
            onChange={(e) => setPartText(partIndex, e.target.value)}
            onClick={handleCaret}
            onKeyUp={(e) => {
              if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) handleCaret();
            }}
            aria-label="图解文本"
            placeholder={'每一行写一圈，例如：\nR1: 6X (6)\nR2: 6V (12)\nR3: (X, V)*6 (18)'}
          />
        </div>

        <div className="cr-diagnostics">
          {analysis.parsed.diagnostics.length === 0 ? (
            <span className="cr-diag-ok">✓ 图解没有问题，共 {analysis.parsed.rounds.length} 圈 {analysis.parsed.totalStitches} 针</span>
          ) : (
            analysis.parsed.diagnostics.slice(0, 8).map((d, i) => (
              <button key={i} className={`cr-diag cr-diag-${d.severity}`} onClick={() => jumpToLine(d.line)}>
                <span className="cr-diag-loc">L{d.line}</span>
                {d.message}
              </button>
            ))
          )}
          {analysis.parsed.diagnostics.length > 8 && <span className="cr-diag-more">还有 {analysis.parsed.diagnostics.length - 8} 条…</span>}
        </div>

        <details className="cr-panel-fold">
          <summary>图解写法 / 针法速查</summary>
          <div className="cr-cheatsheet">
            <div className="cr-cheat-row">
              <code>R1: 6X (6)</code>
              <span>环起 6 个短针；括号里写本圈总针数，写错会标红</span>
            </div>
            <div className="cr-cheat-row">
              <code>(X, V)*6</code>
              <span>括号里的内容重复 6 次；也可以写 <code>3(X, V)</code>、<code>X*6</code></span>
            </div>
            <div className="cr-cheat-row">
              <code>X[奶黄]</code>
              <span>给这一针换颜色（颜色名见下「颜色表」）</span>
            </div>
            <div className="cr-cheat-row">
              <code>// 备注</code>
              <span>以 // 或 # 开头的行是注释，不参与解析</span>
            </div>
            <div className="cr-cheat-grid">
              {Object.values(STITCHES).map((d) => (
                <button key={d.key} className="cr-stitch-chip" onClick={() => openCard(d.key)} title="打开针法卡">
                  <i style={{ background: d.color }}>{d.symbol.length > 2 ? d.symbol.slice(0, 2) : d.symbol}</i>
                  {d.zh}
                </button>
              ))}
            </div>
          </div>
        </details>

        <details className="cr-panel-fold">
          <summary>颜色表（{doc.colors.length} 色）</summary>
          <ColorEditor />
        </details>

        <details className="cr-panel-fold">
          <summary>部件缝合摆位（3D 自动拼装）</summary>
          <AttachEditor />
        </details>

        <details className="cr-panel-fold">
          <summary>片钩与材料备注</summary>
          <div className="cr-flat-row">
            <label>
              <input
                type="checkbox"
                checked={part.flatFrom !== null && part.flatFrom !== undefined}
                onChange={(e) => setPartFlatFrom(partIndex, e.target.checked ? 1 : null)}
              />
              这个部件是往返片钩（平面作品：杯垫、贴花）
            </label>
            {part.flatFrom ? (
              <label className="cr-flat-from">
                从第
                <input
                  type="number"
                  min={1}
                  value={part.flatFrom}
                  onChange={(e) => setPartFlatFrom(partIndex, Math.max(1, Number(e.target.value) || 1))}
                />
                行开始
              </label>
            ) : null}
          </div>
          <MaterialEditor />
          <label className="cr-notes-label">
            备注（收尾说明：塞棉、缝合、装眼睛…）
            <textarea className="cr-notes" value={doc.notes ?? ''} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="例如：钩完塞棉，用缝合针把脑袋缝在身体顶部" />
          </label>
        </details>
      </div>
    </div>
  );
}

function ColorEditor() {
  const doc = useCrochet((s) => s.doc);
  const setColors = useCrochet((s) => s.setColors);
  const colors = doc.colors;
  const update = (i: number, patch: Partial<{ name: string; hex: string }>) => {
    setColors(colors.map((c, k) => (k === i ? { ...c, ...patch } : c)));
  };
  return (
    <div className="cr-color-editor">
      {colors.map((c, i) => (
        <div key={i} className="cr-color-row">
          <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(c.hex) ? c.hex : '#cccccc'} onChange={(e) => update(i, { hex: e.target.value.toUpperCase() })} aria-label={`${c.name} 颜色`} />
          <input className="cr-color-name" value={c.name} onChange={(e) => update(i, { name: e.target.value })} aria-label="颜色名" placeholder="如：奶黄" />
          <span className="cr-color-hex">{c.hex}</span>
          {colors.length > 1 && (
            <button className="cr-color-del" onClick={() => setColors(colors.filter((_, k) => k !== i))} title="删除这个颜色">
              ✕
            </button>
          )}
        </div>
      ))}
      <button className="cr-btn cr-btn-sm" onClick={() => setColors([...colors, { name: `新颜色${colors.length + 1}`, hex: '#C9A9A6' }])}>
        ＋ 添加颜色
      </button>
      <p className="cr-tip">第一行颜色是不标注颜色时默认用的线色。在文本里写 X[颜色名] 即可换色。</p>
    </div>
  );
}

function MaterialEditor() {
  const doc = useCrochet((s) => s.doc);
  const setMaterial = useCrochet((s) => s.setMaterial);
  return (
    <div className="cr-material-row">
      <label>
        钩针
        <input value={doc.hook ?? ''} onChange={(e) => setMaterial({ hook: e.target.value })} placeholder="2.5mm" />
      </label>
      <label>
        线材
        <input value={doc.yarnSpec ?? ''} onChange={(e) => setMaterial({ yarnSpec: e.target.value })} placeholder="4 股牛奶棉" />
      </label>
    </div>
  );
}

const ATTACH_PLACES: { value: AttachPlace; label: string }[] = [
  { value: 'top', label: '顶部（坐在上面）' },
  { value: 'bottom', label: '底部（挂在下面）' },
  { value: 'front', label: '正面' },
  { value: 'back', label: '背面' },
  { value: 'side-l', label: '左侧' },
  { value: 'side-r', label: '右侧' },
  { value: 'cover', label: '套在外面（帽子/外罩）' },
];

/** 缝合摆位编辑：把当前部件缝到另一个部件的某一圈上，3D 自动拼装 */
function AttachEditor() {
  const doc = useCrochet((s) => s.doc);
  const partIndex = useCrochet((s) => s.partIndex);
  const setAttach = useCrochet((s) => s.setAttach);
  const removeAttach = useCrochet((s) => s.removeAttach);
  const part = doc.parts[partIndex];
  const cur: Attach | undefined = doc.attaches?.find((a) => a.partId === part.id);
  const others = doc.parts.filter((p) => p.id !== part.id);
  const parentRounds = cur ? getPartAnalysis(doc, doc.parts.findIndex((p) => p.id === cur.toPartId)).parsed.rounds.length : 0;

  const num = (v: string) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const set = (patch: Partial<Attach>) => setAttach({ ...(cur ?? { partId: part.id, toPartId: others[0]?.id ?? part.id, toRound: 1, place: 'top' as AttachPlace }), ...patch });

  return (
    <div className="cr-attach-editor">
      {doc.parts.length <= 1 ? (
        <p className="cr-tip">只有一个部件时不用摆位。添加胳膊、腿、帽子等更多部件后，在这里把它们「缝」到主体上，3D 会自动摆好位置。</p>
      ) : !cur ? (
        <>
          <p className="cr-tip">「{part.name}」现在是独立部件（单独站在旁边）。选择它要缝到哪个部件上：</p>
          <div className="cr-attach-actions">
            <button
              className="cr-btn cr-btn-sm"
              disabled={!others.length}
              onClick={() => setAttach({ partId: part.id, toPartId: others[0].id, toRound: 1, place: 'top' })}
            >
              ＋ 把「{part.name}」缝到「{others[0]?.name ?? '…'}」
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="cr-attach-grid">
            <label>
              缝到
              <select value={cur.toPartId} onChange={(e) => set({ toPartId: e.target.value, toRound: 1 })} aria-label="缝到哪个部件">
                {others.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              第几圈
              <input
                type="number"
                min={1}
                max={Math.max(1, parentRounds)}
                value={cur.toRound}
                onChange={(e) => set({ toRound: Math.max(1, Math.min(Math.max(1, parentRounds), Math.round(num(e.target.value)))) })}
                aria-label="缝到第几圈"
              />
            </label>
            <label className="cr-attach-place">
              方位
              <select value={cur.place} onChange={(e) => set({ place: e.target.value as AttachPlace })} aria-label="缝合方位">
                {ATTACH_PLACES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="cr-attach-offsets">
            <span>微调</span>
            <label>
              X
              <input type="number" step={0.2} value={cur.dx ?? 0} onChange={(e) => set({ dx: num(e.target.value) || undefined })} aria-label="左右微调" />
            </label>
            <label>
              Y
              <input type="number" step={0.2} value={cur.dy ?? 0} onChange={(e) => set({ dy: num(e.target.value) || undefined })} aria-label="上下微调" />
            </label>
            <label>
              Z
              <input type="number" step={0.2} value={cur.dz ?? 0} onChange={(e) => set({ dz: num(e.target.value) || undefined })} aria-label="前后微调" />
            </label>
          </div>
          <p className="cr-attach-desc">{describeAttach(cur, doc.parts)}</p>
          <div className="cr-attach-actions">
            <button className="cr-btn cr-btn-sm" onClick={() => removeAttach(part.id)}>
              拆下来（恢复独立摆放）
            </button>
          </div>
        </>
      )}
    </div>
  );
}
