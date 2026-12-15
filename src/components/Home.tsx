import { useEffect, useRef, useState, type DragEvent } from 'react';
import { useApp } from '../store/app';
import { getPalette } from '../engine/palette';
import { SAMPLES } from '../engine/samples';
import { Icon, type IconName } from './Icon';
import { HeroArt } from './HeroArt';
import ImagePreprocess, { type ProcessedImage } from './ImagePreprocess';

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'palette', title: '真实色号色板', text: 'MARD 291、Artkal、Hama、Perler、Nabbi 等 7 套色卡，自动匹配最接近的色号。' },
  { icon: 'sliders', title: '人像 & 卡通都顺手', text: '面积平均采样、主导色、ΔE2000 抖动、颜色合并、自动抠背景，效果可精细调。' },
  { icon: 'brush', title: '画布直接改', text: '铅笔、橡皮、油漆桶、直线、框选移动，拼到一半想改两格，随手就改。' },
  { icon: 'download', title: '导出就能拼', text: '带坐标与色号的分享长图、色号清单 CSV，颗数直接对着单子抓豆。' },
];

export default function Home() {
  const enter = useApp((s) => s.enterWorkspace);
  const setSource = useApp((s) => s.setSource);
  const toast = useApp((s) => s.toast);
  const newBlank = useApp((s) => s.newBlank);
  const loadProjectJson = useApp((s) => s.loadProjectJson);
  const hasSaved = useApp((s) => s.hasSaved);
  const doc = useApp((s) => s.doc);
  const enterWorkspace = useApp((s) => s.enterWorkspace);
  const enterCrochet = useApp((s) => s.enterCrochet);
  const restore = useApp((s) => s.restore);

  const [dragging, setDragging] = useState(false);
  const [blankOpen, setBlankOpen] = useState(false);
  const [blankCols, setBlankCols] = useState(32);
  const [blankRows, setBlankRows] = useState(32);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [savedInfo, setSavedInfo] = useState(false);
  const imgInput = useRef<HTMLInputElement>(null);
  const projInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (hasSaved) setSavedInfo(true);
  }, [hasSaved]);

  const handleImage = (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast('请选择图片文件（PNG / JPG / WebP / GIF）', 'warn');
      return;
    }
    setPendingFile(file);
  };

  const confirmPreprocess = (r: ProcessedImage) => {
    setPendingFile(null);
    enter();
    setSource(r.canvas, r.name, r.image);
  };

  const handleProject = async (file: File) => {
    try {
      const text = await file.text();
      const err = loadProjectJson(JSON.parse(text));
      if (err) toast(err, 'warn');
      else toast('已打开工程文件', 'ok');
    } catch {
      toast('无法解析该文件，请确认是玉琦导出的 .json 工程文件', 'warn');
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (/\.json$/i.test(file.name) || file.type === 'application/json') void handleProject(file);
    else handleImage(file);
  };

  const openSample = (id: string) => {
    const sample = SAMPLES.find((s) => s.id === id);
    if (!sample) return;
    try {
      const { canvas, source, cols, rows } = sample.make();
      enter();
      setSource(canvas, sample.name, source, { cols, rows });
      if (id === 'sprite' || id === 'strawberry') {
        useApp.getState().updateOptions({ removeBackground: true, bgTolerance: 9 });
      }
      if (id === 'gradient') {
        useApp.getState().updateOptions({ dither: 'fs', ditherStrength: 0.85 });
      }
    } catch (e) {
      toast('示例生成失败：' + (e instanceof Error ? e.message : String(e)), 'warn');
    }
  };

  const paletteCount = getPalette('mard').colors.length;

  return (
    <div
      className={`home ${dragging ? 'is-dragging' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <header className="home-top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <i style={{ background: '#E0632F' }} />
            <i style={{ background: '#F3B23C' }} />
            <i style={{ background: '#E86A8E' }} />
            <i style={{ background: '#4FA96B' }} />
          </span>
          <span className="brand-name">玉琦</span>
          <span className="brand-sub">拼豆图纸工作台</span>
        </div>
        <div className="home-top-right">
          <span className="home-chip">
            <Icon name="droplet" size={14} /> 图片只在本地处理，不上传
          </span>
        </div>
      </header>

      <main className="home-main">
        <section className="hero">
          <div className="hero-copy">
            <p className="hero-kicker">把喜欢的图片，变成一颗一颗拼得出来的图纸</p>
            <h1 className="hero-title">
              一张图，<br />
              <span className="hero-title-accent">一格格</span>拼出来。
            </h1>
            <p className="hero-lead">
              上传照片、头像或插画，玉琦会自动挑好{' '}
              <strong>{paletteCount} 色</strong> 的 MARD 色号，生成能直接照着拼的图纸；不满意的地方，在画布上点两下就能改。
            </p>

            <div className="hero-actions">
              <button className="btn btn-primary btn-xl" onClick={() => imgInput.current?.click()}>
                <Icon name="image" size={20} /> 上传图片，生成图纸
              </button>
              <input
                ref={imgInput}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) handleImage(f);
                }}
              />
              <div className="hero-actions-row">
                <button className="btn btn-ghost" onClick={() => setBlankOpen(true)}>
                  <Icon name="grid" size={17} /> 空白画布
                </button>
                <button className="btn btn-ghost" onClick={() => projInput.current?.click()}>
                  <Icon name="folder" size={17} /> 打开工程文件
                </button>
                <input
                  ref={projInput}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void handleProject(f);
                  }}
                />
                {savedInfo && (
                  <button className="btn btn-ghost btn-ghost-warm" onClick={() => (restore(), enterWorkspace())}>
                    <Icon name="file" size={17} /> 继续上次的「{doc.name || '未命名作品'}」
                  </button>
                )}
              </div>
            </div>
            <p className="hero-hint">也可以把图片直接拖到页面里。上传后可以先裁剪、旋转、翻转，再生成图纸。</p>
          </div>

          <div className="hero-art">
            <HeroArt />
          </div>
        </section>

        <section className="samples">
          <div className="samples-head">
            <h2>没有现成的图片？先拿示例试试手</h2>
            <p>点一下就能看到完整的生成效果，再换自己的图。</p>
          </div>
          <div className="samples-grid">
            {SAMPLES.map((s) => (
              <button key={s.id} className="sample-card" onClick={() => openSample(s.id)}>
                <SampleThumb id={s.id} />
                <span className="sample-meta">
                  <span className="sample-name">{s.name}</span>
                  <span className="sample-blurb">{s.blurb}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="features">
          {FEATURES.map((f) => (
            <div key={f.title} className="feature">
              <span className="feature-icon">
                <Icon name={f.icon} size={20} />
              </span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </div>
          ))}
        </section>

        <section className="crochet-entry">
          <div className="crochet-entry-copy">
            <span className="crochet-entry-kicker">新场景 · 独立工作台</span>
            <h2>毛线钩织工作台</h2>
            <p>写一段文字图解，实时长出 3D 毛线模型；切到「跟练」模式，一针一针带着零基础的人钩完。纯本地运行。</p>
          </div>
          <button className="btn btn-primary btn-xl" onClick={enterCrochet}>
            <Icon name="sparkle" size={18} /> 打开毛线钩织工作台
          </button>
        </section>
      </main>

      <footer className="home-foot">
        <span>玉琦 · 拼豆图纸工作台</span>
        <span>
          色卡数据来自 Meltbead Bead Colors（MIT）与 maxcleme/beadcolors（MIT）；屏幕色仅供参考，以实物色豆为准。
        </span>
      </footer>

      {dragging && (
        <div className="drop-overlay">
          <div className="drop-box">
            <Icon name="upload" size={40} />
            <strong>松手就开始</strong>
            <span>支持 PNG / JPG / WebP 图片，或 .json 工程文件</span>
          </div>
        </div>
      )}

      {pendingFile && <ImagePreprocess file={pendingFile} onCancel={() => setPendingFile(null)} onConfirm={confirmPreprocess} />}

      {blankOpen && (
        <div className="modal-backdrop" onClick={() => setBlankOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="新建空白画布">
            <h3 className="modal-title">新建空白画布</h3>
            <p className="modal-sub">先定个尺寸，进画布后还能随时调整、旋转和裁剪。</p>
            <div className="blank-form">
              <label>
                <span>宽（列）</span>
                <input type="number" min={4} max={150} value={blankCols} onChange={(e) => setBlankCols(Math.max(4, Math.min(150, Number(e.target.value) || 4)))} />
              </label>
              <span className="blank-x">×</span>
              <label>
                <span>高（行）</span>
                <input type="number" min={4} max={150} value={blankRows} onChange={(e) => setBlankRows(Math.max(4, Math.min(150, Number(e.target.value) || 4)))} />
              </label>
            </div>
            <div className="blank-presets">
              {[
                [16, 16],
                [29, 29],
                [32, 32],
                [50, 50],
                [64, 64],
                [100, 100],
                [150, 150],
                [48, 32],
              ].map(([c, r]) => (
                <button
                  key={`${c}x${r}`}
                  className={`chip-btn ${blankCols === c && blankRows === r ? 'is-active' : ''}`}
                  onClick={() => {
                    setBlankCols(c);
                    setBlankRows(r);
                  }}
                >
                  {c} × {r}
                </button>
              ))}
            </div>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setBlankOpen(false)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setBlankOpen(false);
                  newBlank(blankCols, blankRows, 'mard');
                }}
              >
                开始拼
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SampleThumb({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const sample = SAMPLES.find((s) => s.id === id);
    if (!canvas || !sample) return;
    const { canvas: src } = sample.make();
    const ctx = canvas.getContext('2d')!;
    const size = 168;
    canvas.width = size * 2;
    canvas.height = size * 2;
    ctx.imageSmoothingEnabled = false;
    const scale = Math.min((size * 2) / src.width, (size * 2) / src.height);
    const dw = src.width * scale;
    const dh = src.height * scale;
    ctx.drawImage(src, (size * 2 - dw) / 2, (size * 2 - dh) / 2, dw, dh);
  }, [id]);
  return <canvas ref={ref} className="sample-thumb" aria-hidden="true" />;
}
