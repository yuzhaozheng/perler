import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, getDocStats } from '../store/app';
import { listPalettes, paletteLabel } from '../engine/palette';
import { paletteOfDoc } from '../engine/pattern';
import { sortColorsByHue } from '../engine/export';
import { contrastInk, normalizeHex } from '../engine/color';
import { Icon } from './Icon';
import type { PaletteColor } from '../engine/palette';

type SortMode = 'code' | 'hue' | 'usage';
type Tab = 'palette' | 'stats' | 'adjust';

export default function SidePanel() {
  const [tab, setTab] = useState<Tab>('adjust');
  return (
    <aside className="side-panel">
      <div className="side-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'adjust'} className={`side-tab ${tab === 'adjust' ? 'is-active' : ''}`} onClick={() => setTab('adjust')}>
          <Icon name="sliders" size={16} /> 生成
        </button>
        <button role="tab" aria-selected={tab === 'palette'} className={`side-tab ${tab === 'palette' ? 'is-active' : ''}`} onClick={() => setTab('palette')}>
          <Icon name="palette" size={16} /> 调色盘
        </button>
        <button role="tab" aria-selected={tab === 'stats'} className={`side-tab ${tab === 'stats' ? 'is-active' : ''}`} onClick={() => setTab('stats')}>
          <Icon name="file" size={16} /> 清单
        </button>
      </div>
      <div className="side-body">
        {tab === 'adjust' && <AdjustTab />}
        {tab === 'palette' && <PaletteTab />}
        {tab === 'stats' && <StatsTab />}
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// 生成参数
// ---------------------------------------------------------------------------

function Slider({
  label,
  hint,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
  onCommit,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
  onCommit?: (v: number) => void;
}) {
  const [local, setLocal] = useState(value);
  const dragging = useRef(false);
  useEffect(() => {
    if (!dragging.current) setLocal(value);
  }, [value]);
  return (
    <label className="slider-row" title={hint}>
      <span className="slider-label">
        {label}
        <em>
          {local}
          {suffix}
        </em>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={local}
        onChange={(e) => {
          dragging.current = true;
          const v = Number(e.target.value);
          setLocal(v);
          onChange(v);
        }}
        onPointerUp={(e) => {
          dragging.current = false;
          onCommit?.(Number((e.target as HTMLInputElement).value));
        }}
        onKeyUp={(e) => {
          dragging.current = false;
          onCommit?.(Number((e.target as HTMLInputElement).value));
        }}
      />
    </label>
  );
}

function AdjustTab() {
  const opts = useApp((s) => s.opts);
  const source = useApp((s) => s.source);
  const staleOptions = useApp((s) => s.staleOptions);
  const manualEdits = useApp((s) => s.manualEdits);
  const doc = useApp((s) => s.doc);
  const updateOptions = useApp((s) => s.updateOptions);
  const regenerate = useApp((s) => s.regenerate);
  const resetOptions = useApp((s) => s.resetOptions);
  const resizeCanvas = useApp((s) => s.resizeCanvas);
  const [cols, setCols] = useState(doc.cols);
  const [rows, setRows] = useState(doc.rows);
  const [lockAspect, setLockAspect] = useState(true);
  const [advanced, setAdvanced] = useState(false);
  const aspectRef = useRef(doc.cols / doc.rows);

  useEffect(() => {
    setCols(doc.cols);
    setRows(doc.rows);
    aspectRef.current = doc.cols / doc.rows;
  }, [doc.cols, doc.rows]);

  // 直接改尺寸：立即重生成（若在手动编辑后则提示）
  const applySize = (c: number, r: number) => {
    const st = useApp.getState();
    if (c === st.doc.cols && r === st.doc.rows) return;
    if (st.manualEdits) {
      const ok = window.confirm('画布尺寸要改成 ' + c + ' × ' + r + '。你有手动修改过的内容，重新生成会覆盖它们，继续吗？');
      if (!ok) {
        setCols(st.doc.cols);
        setRows(st.doc.rows);
        return;
      }
    }
    resizeCanvas(c, r, 'tl');
  };

  const setColsSmart = (v: number) => {
    const c = Math.max(4, Math.min(150, Math.round(v || 4)));
    setCols(c);
    if (lockAspect) {
      const r = Math.max(4, Math.min(150, Math.round(c / aspectRef.current)));
      setRows(r);
      applySize(c, r);
    } else {
      applySize(c, rows);
    }
  };

  const setRowsSmart = (v: number) => {
    const r = Math.max(4, Math.min(300, Math.round(v || 4)));
    setRows(r);
    if (lockAspect) {
      const c = Math.max(4, Math.min(150, Math.round(r * aspectRef.current)));
      setCols(c);
      applySize(c, r);
    } else {
      applySize(cols, r);
    }
  };

  const presetSizes: [number, number][] = [
    [29, 29],
    [50, 50],
    [64, 64],
    [100, 100],
    [150, 150],
  ];

  return (
    <div className="panel-stack">
      {/* 画布尺寸 */}
      <section className="panel-card">
        <h3 className="panel-title">画布尺寸</h3>
        <div className="size-row">
          <label>
            <span>宽（列）</span>
            <input type="number" min={4} max={150} value={cols} onChange={(e) => setCols(Number(e.target.value) || 4)} onBlur={(e) => setColsSmart(Number(e.target.value))} onKeyDown={(e) => e.key === 'Enter' && setColsSmart(Number((e.target as HTMLInputElement).value))} />
          </label>
          <button className={`lock-btn ${lockAspect ? 'is-on' : ''}`} onClick={() => setLockAspect((v) => !v)} title={lockAspect ? '已锁定比例：改一边另一边跟着变' : '比例未锁定：可自由设定宽高'} aria-pressed={lockAspect}>
            {lockAspect ? '锁比例' : '自由'}
          </button>
          <label>
            <span>高（行）</span>
            <input type="number" min={4} max={150} value={rows} onChange={(e) => setRows(Number(e.target.value) || 4)} onBlur={(e) => setRowsSmart(Number(e.target.value))} onKeyDown={(e) => e.key === 'Enter' && setRowsSmart(Number((e.target as HTMLInputElement).value))} />
          </label>
        </div>
        <div className="preset-chips">
          {presetSizes.map(([c, r]) => (
            <button
              key={`${c}x${r}`}
              className={`chip-btn ${doc.cols === c && doc.rows === r ? 'is-active' : ''}`}
              onClick={() => {
                aspectRef.current = c / r;
                setCols(c);
                setRows(r);
                applySize(c, r);
              }}
            >
              {c}×{r}
            </button>
          ))}
        </div>
        <p className="panel-note">
          共 {(doc.cols * doc.rows).toLocaleString()} 格，支持 4–150 格。常用 30–64 格，100–150 格适合细节多的大图（豆子上万颗，可按比例分块拼）。
        </p>
      </section>

      {!source ? (
        <>
          <section className="panel-card panel-empty">
            <Icon name="image" size={22} />
            <p>当前是空白画布，没有原图可生成。</p>
            <p className="panel-note">可以上传一张图片自动生成，或用左侧工具在画布上直接画。</p>
          </section>
          <section className="panel-card">
            <h3 className="panel-title">色板</h3>
            <BlankPaletteSelect />
            <p className="panel-note">换色板后，已有颜色会自动换成新色板里最接近的色号。</p>
            <h3 className="panel-title" style={{ marginTop: 14 }}>
              画布方向
            </h3>
            <CanvasOrientButtons />
          </section>
        </>
      ) : (
        <>
          {staleOptions && (
            <div className="stale-banner">
              <span>参数已改，但画布上有你手动修改的内容，尚未重新生成。</span>
              <button className="btn btn-primary btn-sm" onClick={regenerate}>
                <Icon name="sparkle" size={15} /> 重新生成
              </button>
            </div>
          )}

          <section className="panel-card">
            <h3 className="panel-title">处理模式</h3>
            <div className="segmented">
              <button className={opts.sampleMode === 'clear' ? 'is-active' : ''} onClick={() => updateOptions({ sampleMode: 'clear' })} title="把每格覆盖的像素做面积平均：照片、插画最通用">
                清晰
              </button>
              <button className={opts.sampleMode === 'cartoon' ? 'is-active' : ''} onClick={() => updateOptions({ sampleMode: 'cartoon' })} title="取每格占比最高的颜色：卡通、线稿、像素画边缘更干净">
                卡通
              </button>
            </div>
            {opts.sampleMode === 'cartoon' && (
              <Slider label="主导色占比" hint="格子中面积最大的颜色占到多少就算纯色；越高，边缘越会按面积平均" value={Math.round(opts.cartoonDominance * 100)} min={30} max={90} suffix="%" onChange={(v) => updateOptions({ cartoonDominance: v / 100 })} />
            )}
            <div className="field-row">
              <span className="field-label" title="原图比例和画布不一致时怎么放">取景方式</span>
              <select value={opts.fit} onChange={(e) => updateOptions({ fit: e.target.value as typeof opts.fit })}>
                <option value="cover">居中裁切铺满</option>
                <option value="contain">完整放入（留白）</option>
                <option value="stretch">拉伸填满</option>
              </select>
            </div>
          </section>

          <section className="panel-card">
            <h3 className="panel-title">颜色</h3>
            <Slider label="颜色合并" hint="把很接近的颜色合并成一种（ΔE2000 阈值），越大颜色越少越好买" value={opts.mergeThreshold} min={0} max={25} onChange={(v) => updateOptions({ mergeThreshold: v })} />
            <Slider label="最多用色" hint="限制整张图最多用多少种颜色；0 表示不限制" value={opts.maxColors} min={0} max={60} onChange={(v) => updateOptions({ maxColors: v })} />
            <Slider label="饱和度" value={opts.saturation} min={0} max={200} suffix="%" onChange={(v) => updateOptions({ saturation: v })} />
            <Slider label="对比度" value={opts.contrast} min={50} max={180} suffix="%" onChange={(v) => updateOptions({ contrast: v })} />
            <Slider label="亮度" value={opts.brightness} min={-60} max={60} onChange={(v) => updateOptions({ brightness: v })} />
          </section>

          <section className="panel-card">
            <h3 className="panel-title">背景</h3>
            <label className="switch-row">
              <span>
                自动去除背景
                <small>去掉和画布边缘连通的纯色背景</small>
              </span>
              <input type="checkbox" className="switch" checked={opts.removeBackground} onChange={(e) => updateOptions({ removeBackground: e.target.checked })} />
            </label>
            {opts.removeBackground && (
              <>
                <Slider label="背景容差" hint="和背景色差多少以内算背景（ΔE2000）" value={opts.bgTolerance} min={1} max={40} onChange={(v) => updateOptions({ bgTolerance: v })} />
                {opts.bgColors.length > 0 && (
                  <div className="bg-list">
                    <span className="field-label">额外去掉的颜色</span>
                    {opts.bgColors.map((hex) => (
                      <button key={hex} className="bg-chip" onClick={() => updateOptions({ bgColors: opts.bgColors.filter((h) => h !== hex) })} title="点击移除">
                        <i style={{ background: hex }} /> {hex}
                        <Icon name="close" size={12} />
                      </button>
                    ))}
                  </div>
                )}
                <p className="panel-note">还可以用左侧「去背景」工具直接点掉多余的背景色。</p>
              </>
            )}
          </section>

          <section className="panel-card">
            <h3 className="panel-title">细节处理</h3>
            <div className="field-row">
              <span className="field-label" title="抖动会用邻近的几种颜色交错排列来表现渐变与过渡">抖动</span>
              <select value={opts.dither} onChange={(e) => updateOptions({ dither: e.target.value as typeof opts.dither })}>
                <option value="none">关闭（色块干净）</option>
                <option value="fs">Floyd–Steinberg（自然）</option>
                <option value="atkinson">Atkinson（对比强）</option>
              </select>
            </div>
            {opts.dither !== 'none' && <Slider label="抖动强度" value={Math.round(opts.ditherStrength * 100)} min={20} max={100} suffix="%" onChange={(v) => updateOptions({ ditherStrength: v / 100 })} />}
            <div className="field-row">
              <span className="field-label" title="把孤立的一两格杂色并入周围">平滑降噪</span>
              <div className="segmented segmented-sm">
                <button className={opts.smooth === 'off' ? 'is-active' : ''} onClick={() => updateOptions({ smooth: 'off' })}>
                  关
                </button>
                <button className={opts.smooth === 'light' ? 'is-active' : ''} onClick={() => updateOptions({ smooth: 'light' })}>
                  轻
                </button>
                <button className={opts.smooth === 'strong' ? 'is-active' : ''} onClick={() => updateOptions({ smooth: 'strong' })}>
                  强
                </button>
              </div>
            </div>
            <Slider label="清除小杂点" hint="面积小于多少格的同色小块会被并入周围；0 关闭" value={opts.minCluster} min={0} max={12} suffix=" 格" onChange={(v) => updateOptions({ minCluster: v })} />
          </section>

          <div className="panel-actions">
            <button className="btn btn-ghost btn-sm" onClick={resetOptions} title="恢复所有生成参数为默认值">
              <Icon name="undo" size={15} /> 恢复默认
            </button>
            <button className="btn btn-primary btn-sm" onClick={regenerate} title="按当前参数重新生成整张图纸">
              <Icon name="sparkle" size={15} /> 重新生成
            </button>
          </div>
          {manualEdits && <p className="panel-note">已手动编辑，调参后请点「重新生成」或右上角出现提示时确认。</p>}

          <button className="advanced-toggle" onClick={() => setAdvanced((v) => !v)} aria-expanded={advanced}>
            <Icon name={advanced ? 'chevronDown' : 'chevronRight'} size={14} /> 更多：换色板 / 调整画布方向
          </button>
          {advanced && <AdvancedActions />}
        </>
      )}
    </div>
  );
}

function BlankPaletteSelect() {
  const doc = useApp((s) => s.doc);
  const changePalette = useApp((s) => s.changePalette);
  const palettes = listPalettes();
  return (
    <select value={doc.paletteId} onChange={(e) => changePalette(e.target.value)} aria-label="切换色板">
      {palettes.map((p) => (
        <option key={p.id} value={p.id}>
          {paletteLabel(p)}
        </option>
      ))}
    </select>
  );
}

function CanvasOrientButtons() {
  const rotateCanvas = useApp((s) => s.rotateCanvas);
  const mirrorCanvas = useApp((s) => s.mirrorCanvas);
  const trimCanvas = useApp((s) => s.trimCanvas);
  return (
    <div className="btn-grid">
      <button className="btn btn-ghost btn-sm" onClick={() => rotateCanvas(false)}>
        <Icon name="rotateCcw" size={16} /> 左转 90°
      </button>
      <button className="btn btn-ghost btn-sm" onClick={() => rotateCanvas(true)}>
        <Icon name="rotateCw" size={16} /> 右转 90°
      </button>
      <button className="btn btn-ghost btn-sm" onClick={() => mirrorCanvas(true)}>
        <Icon name="flipH" size={16} /> 水平镜像
      </button>
      <button className="btn btn-ghost btn-sm" onClick={() => mirrorCanvas(false)}>
        <Icon name="flipV" size={16} /> 垂直镜像
      </button>
      <button className="btn btn-ghost btn-sm" onClick={trimCanvas} style={{ gridColumn: '1 / -1' }}>
        <Icon name="crop" size={16} /> 裁剪到内容大小
      </button>
    </div>
  );
}

function AdvancedActions() {
  return (
    <section className="panel-card">
      <h3 className="panel-title">色板</h3>
      <BlankPaletteSelect />
      <p className="panel-note">换色板后，已有颜色会自动换成新色板里最接近的色号。</p>
      <h3 className="panel-title" style={{ marginTop: 14 }}>
        画布方向
      </h3>
      <CanvasOrientButtons />
    </section>
  );
}

// ---------------------------------------------------------------------------
// 调色盘
// ---------------------------------------------------------------------------

function PaletteTab() {
  const doc = useApp((s) => s.doc);
  const colorIndex = useApp((s) => s.colorIndex);
  const setColorIndex = useApp((s) => s.setColorIndex);
  const addCustomColor = useApp((s) => s.addCustomColor);
  const removeCustomColor = useApp((s) => s.removeCustomColor);
  const replaceColor = useApp((s) => s.replaceColor);
  const eraseColorEverywhere = useApp((s) => s.eraseColorEverywhere);
  const toast = useApp((s) => s.toast);
  const [sort, setSort] = useState<SortMode>('code');
  const [onlyUsed, setOnlyUsed] = useState(false);
  const [query, setQuery] = useState('');
  const [customOpen, setCustomOpen] = useState(false);
  const [customHex, setCustomHex] = useState('#FF8A5B');
  const [customName, setCustomName] = useState('');
  const [pendingReplace, setPendingReplace] = useState(false);

  const palette = paletteOfDoc(doc);
  const stats = getDocStats(doc);
  const usageMap = useMemo(() => new Map(stats.usage.map((u) => [u.color.index, u.count])), [stats]);

  const colors = useMemo(() => {
    let list = palette.colors.slice();
    if (onlyUsed) list = list.filter((c) => usageMap.has(c.index));
    if (query.trim()) {
      const q = query.trim().toUpperCase();
      list = list.filter((c) => c.code.toUpperCase().includes(q) || c.name.toUpperCase().includes(q));
    }
    if (sort === 'hue') return sortColorsByHue(list);
    if (sort === 'usage') return list.sort((a, b) => (usageMap.get(b.index) ?? 0) - (usageMap.get(a.index) ?? 0));
    return list.sort((a, b) => a.index - b.index);
  }, [palette, sort, onlyUsed, query, usageMap]);

  const current = palette.colors[colorIndex];
  const currentCount = usageMap.get(colorIndex) ?? 0;

  const pick = (c: PaletteColor) => {
    if (pendingReplace) {
      if (c.index !== colorIndex) {
        replaceColor(colorIndex, c.index);
      }
      setPendingReplace(false);
      return;
    }
    setColorIndex(c.index);
  };

  const submitCustom = () => {
    const hex = normalizeHex(customHex);
    if (!hex) {
      toast('请输入正确的颜色，例如 #FF8A5B', 'warn');
      return;
    }
    const idx = addCustomColor(hex, customName.trim() || '自定义色');
    if (idx >= 0) {
      setCustomOpen(false);
      setCustomName('');
      toast(`已添加自定义色 ${hex}`, 'ok');
    }
  };

  const onEyedrop = async () => {
    try {
      const EyeDropperCtor = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
      if (!EyeDropperCtor) {
        toast('当前浏览器不支持屏幕吸管，请直接输入颜色值', 'info');
        return;
      }
      const res = await new EyeDropperCtor().open();
      setCustomHex(res.sRGBHex.toUpperCase());
    } catch {
      /* 用户取消 */
    }
  };

  return (
    <div className="panel-stack">
      {/* 当前颜色 */}
      <section className="panel-card current-card">
        <div className="current-bead" style={{ background: current?.hex ?? '#ccc' }}>
          {current && <span style={{ color: contrastInk(current.hex) }}>{current.code}</span>}
        </div>
        <div className="current-info">
          <strong>{current ? current.code : '—'}</strong>
          <span>
            {current?.hex} · {current?.custom ? '自定义色' : current?.finish === 'effect' ? '特殊效果色（示意）' : `本图已用 ${currentCount} 颗`}
          </span>
        </div>
      </section>

      {pendingReplace && (
        <div className="replace-banner">
          <span>
            在色板里点一个新颜色，把全部 <b>{current?.code}</b>（{currentCount} 颗）替换过去
          </span>
          <button className="btn btn-ghost btn-sm" onClick={() => setPendingReplace(false)}>
            取消
          </button>
        </div>
      )}

      <div className="palette-toolbar">
        <input className="palette-search" placeholder="搜索色号，如 A1 / H7" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="segmented segmented-sm">
          <button className={sort === 'code' ? 'is-active' : ''} onClick={() => setSort('code')} title="按色号排序">
            色号
          </button>
          <button className={sort === 'hue' ? 'is-active' : ''} onClick={() => setSort('hue')} title="按色相排序">
            色相
          </button>
          <button className={sort === 'usage' ? 'is-active' : ''} onClick={() => setSort('usage')} title="按本图用量排序">
            用量
          </button>
        </div>
        <label className="check-inline">
          <input type="checkbox" checked={onlyUsed} onChange={(e) => setOnlyUsed(e.target.checked)} /> 只看已用
        </label>
      </div>

      <div className="swatch-grid">
        {colors.map((c) => {
          const count = usageMap.get(c.index);
          const active = c.index === colorIndex;
          return (
            <button
              key={c.index}
              className={`swatch ${active ? 'is-active' : ''} ${c.finish === 'effect' ? 'is-effect' : ''}`}
              style={{ background: c.hex, color: contrastInk(c.hex) }}
              onClick={() => pick(c)}
              onContextMenu={(e) => {
                e.preventDefault();
                setColorIndex(c.index);
                setPendingReplace(true);
              }}
              title={`${c.code}${c.name !== c.code ? ' ' + c.name : ''} · ${c.hex}${count ? ` · 已用 ${count} 颗` : ''}\n右键：批量替换此颜色`}
            >
              <span className="swatch-code">{c.code}</span>
              {count ? <span className="swatch-count">{count}</span> : null}
              {active && <span className="swatch-check" style={{ background: contrastInk(c.hex) }} />}
            </button>
          );
        })}
        {colors.length === 0 && <p className="panel-note">没有符合条件的颜色。</p>}
      </div>

      <div className="palette-actions">
        <button className="btn btn-ghost btn-sm" onClick={() => setPendingReplace(true)} disabled={!current || currentCount === 0} title="把当前颜色在整张图里全部换成别的颜色">
          <Icon name="redo" size={15} /> 批量替换当前色
        </button>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => {
            if (!current) return;
            if (window.confirm(`把整张图里所有 ${current.code} 都擦成空白？`)) eraseColorEverywhere(current.index);
          }}
          disabled={!current || currentCount === 0}
        >
          <Icon name="eraser" size={15} /> 擦掉全部当前色
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => setCustomOpen((v) => !v)}>
          <Icon name="plus" size={15} /> 自定义色
        </button>
      </div>

      {customOpen && (
        <section className="panel-card custom-card">
          <h3 className="panel-title">添加自定义色</h3>
          <div className="custom-row">
            <input type="color" value={customHex.length === 7 ? customHex : '#FF8A5B'} onChange={(e) => setCustomHex(e.target.value.toUpperCase())} aria-label="选择颜色" />
            <input className="hex-input" value={customHex} onChange={(e) => setCustomHex(e.target.value.toUpperCase())} placeholder="#FF8A5B" maxLength={7} spellCheck={false} />
            <button className="btn btn-ghost btn-sm" onClick={onEyedrop} title="用屏幕吸管从屏幕任意位置取色">
              <Icon name="dropper" size={15} /> 吸管
            </button>
          </div>
          <div className="custom-row">
            <input className="name-input" value={customName} onChange={(e) => setCustomName(e.target.value.slice(0, 12))} placeholder="颜色名称（可选），如 家里剩的亮粉" />
            <button className="btn btn-primary btn-sm" onClick={submitCustom}>
              添加
            </button>
          </div>
          {doc.customColors.length > 0 && (
            <div className="custom-list">
              {doc.customColors.map((c) => (
                <span key={c.index} className="custom-item">
                  <i style={{ background: c.hex }} />
                  {c.code} {c.name}
                  <button onClick={() => removeCustomColor(c.index)} title="删除该自定义色（用到的格子换成最接近的内置色）" aria-label="删除自定义色">
                    <Icon name="close" size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <p className="panel-note">自定义色会保存在这个作品的工程文件里。</p>
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 清单
// ---------------------------------------------------------------------------

function StatsTab() {
  const doc = useApp((s) => s.doc);
  const setColorIndex = useApp((s) => s.setColorIndex);
  const setTool = useApp((s) => s.setTool);
  const colorIndex = useApp((s) => s.colorIndex);
  const stats = getDocStats(doc);
  const palette = paletteOfDoc(doc);
  const [checked, setChecked] = useState<Set<number>>(new Set());

  const toggle = (i: number) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };
  const checkedCount = stats.usage.filter((u) => checked.has(u.color.index)).reduce((a, u) => a + u.count, 0);

  return (
    <div className="panel-stack">
      <section className="stats-hero">
        <div>
          <strong>{stats.totalBeads.toLocaleString()}</strong>
          <span>颗豆子</span>
        </div>
        <div>
          <strong>{stats.kinds}</strong>
          <span>种颜色</span>
        </div>
        <div>
          <strong>{stats.empty.toLocaleString()}</strong>
          <span>个空格</span>
        </div>
      </section>
      <p className="panel-note stats-palette-note">
        色板：{paletteLabel(palette)}（豆子直径 {palette.sizeMm}mm）。点击颜色行可将其设为当前画笔并切到铅笔工具。
      </p>
      <div className="stats-list">
        {stats.usage.map((u) => (
          <div key={u.color.index} className={`stats-row ${colorIndex === u.color.index ? 'is-active' : ''}`}>
            <input type="checkbox" checked={checked.has(u.color.index)} onChange={() => toggle(u.color.index)} aria-label={`勾选 ${u.color.code}`} />
            <button
              className="stats-main"
              onClick={() => {
                setColorIndex(u.color.index);
                setTool('pencil');
              }}
            >
              <span className="stats-bead" style={{ background: u.color.hex, color: contrastInk(u.color.hex) }}>
                {u.color.code.length <= 4 ? u.color.code : u.color.code.slice(0, 4)}
              </span>
              <span className="stats-name">
                <b>{u.color.code}</b>
                <small>{u.color.custom ? '自定义色' : u.color.hex}</small>
              </span>
              <span className="stats-count">{u.count.toLocaleString()} 颗</span>
              <span className="stats-bar">
                <i style={{ width: `${Math.max(3, (u.count / (stats.usage[0]?.count || 1)) * 100)}%`, background: u.color.hex }} />
              </span>
            </button>
          </div>
        ))}
        {stats.usage.length === 0 && (
          <div className="panel-empty">
            <Icon name="palette" size={22} />
            <p>还没有放豆子。</p>
            <p className="panel-note">用左侧的铅笔、填充工具，或上传图片生成图纸。</p>
          </div>
        )}
      </div>
      {checked.size > 0 && (
        <div className="check-total">
          已勾选 {checked.size} 种颜色 · {checkedCount.toLocaleString()} 颗
          <button className="btn btn-ghost btn-sm" onClick={() => setChecked(new Set())}>
            取消勾选
          </button>
        </div>
      )}
      <p className="panel-note">勾选的颜色方便你抓豆时逐一核对（导出图纸不受影响）。</p>
    </div>
  );
}

