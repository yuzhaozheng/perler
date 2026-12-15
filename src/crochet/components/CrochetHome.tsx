import { useEffect, useRef, useState } from 'react';
import { useCrochet } from '../store/crochet';
import { CROCHET_SAMPLES } from '../engine/samples';
import { Icon } from '../../components/Icon';
import ImageImportDialog from './ImageImportDialog';

/** 钩织工作台首页：示例作品梯度（杯垫→小球→小鸭→奶娃）+ 新建 / 打开工程 */
export default function CrochetHome() {
  const openSample = useCrochet((s) => s.openSample);
  const newBlank = useCrochet((s) => s.newBlank);
  const loadProjectJson = useCrochet((s) => s.loadProjectJson);
  const restore = useCrochet((s) => s.restore);
  const goHome = useCrochet((s) => s.goHome);
  const toast = useCrochet((s) => s.toast);
  const hasSaved = useCrochet((s) => s.hasSaved);
  const savedTitle = useCrochet((s) => s.savedTitle);
  const enterEdit = useCrochet((s) => s.enterEdit);
  const fileRef = useRef<HTMLInputElement>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [imgOpen, setImgOpen] = useState(false);

  useEffect(() => {
    restore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleProject = async (file: File) => {
    try {
      const text = await file.text();
      const err = loadProjectJson(JSON.parse(text));
      if (err) toast(err, 'warn');
      else toast('已打开钩织工程文件', 'ok');
    } catch {
      toast('无法解析该文件，请确认是玉琦钩织工作台导出的 .json 工程文件', 'warn');
    }
  };

  return (
    <div className="cr-home">
      <header className="cr-home-top">
        <div className="cr-brand">
          <button className="cr-home-btn" onClick={goHome} title="回到玉琦首页">
            <Icon name="arrowLeft" size={16} />
          </button>
          <span className="cr-brand-yarn" aria-hidden="true" />
          <span className="cr-brand-name">玉琦 · 毛线钩织工作台</span>
        </div>
        <span className="cr-home-chip">
          <Icon name="droplet" size={14} /> 全部在本地运行，不上传
        </span>
      </header>

      <main className="cr-home-main">
        <section className="cr-hero">
          <div>
            <p className="cr-hero-kicker">零基础也能跟着钩出来</p>
            <h1 className="cr-hero-title">
              写图解、看立体，
              <br />
              <span>一针一针</span>跟着钩。
            </h1>
            <p className="cr-hero-lead">
              写一段文字图解（比如 <code>R1: 6X (6)</code>），右边实时长出 3D 毛线模型，再切到「跟练」模式，一次只看当前这一针——插哪里、怎么钩、钩完点一下，零基础也不容易错。
            </p>
            <div className="cr-hero-actions">
              <button className="cr-btn cr-btn-primary cr-btn-xl" onClick={() => openSample('coaster')}>
                <Icon name="sparkle" size={18} /> 从最简单的杯垫开始（15 分钟）
              </button>
              <button className="cr-btn cr-btn-ghost cr-btn-img" onClick={() => setImgOpen(true)}>
                <Icon name="image" size={16} /> 上传图片转片钩图解
              </button>
              <button className="cr-btn cr-btn-ghost" onClick={newBlank}>
                <Icon name="plus" size={16} /> 空白作品
              </button>
              <button className="cr-btn cr-btn-ghost" onClick={() => fileRef.current?.click()}>
                <Icon name="folder" size={16} /> 打开工程文件
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void handleProject(f);
                }}
              />
              {hasSaved && (
                <button
                  className="cr-btn cr-btn-ghost cr-btn-warm"
                  onClick={() => {
                    if (restore()) {
                      enterEdit();
                      toast('已恢复上次的作品', 'ok');
                    }
                  }}
                >
                  <Icon name="file" size={16} /> 继续上次的「{savedTitle || '未命名作品'}」
                </button>
              )}
            </div>
            <button className="cr-link" onClick={() => setShowHelp((v) => !v)}>
              {showHelp ? '收起' : '第一次做钩织？看看怎么开始 →'}
            </button>
            {showHelp && (
              <div className="cr-help-card">
                <h4>三步开始</h4>
                <ol className="cr-steps-list">
                  <li>
                    <strong>选一个示例作品</strong>：从「奶油杯垫」开始，只有环起和短针，不含加针。
                  </li>
                  <li>
                    <strong>先看右侧「逐针查看」</strong>：每一针都标了入针位置和针法，不懂点「针法卡」。
                  </li>
                  <li>
                    <strong>点「跟练」</strong>：屏幕上一次只显示当前这一针，照着钩，钩好点「✓ 钩好了，下一针」。
                  </li>
                </ol>
                <p className="cr-tip">需要准备：4 股牛奶棉 1 团、对应钩针（约 2.5~3mm）、剪刀、记号扣（推荐）、填充棉（立体作品用）。</p>
              </div>
            )}
          </div>
          <div className="cr-hero-art" aria-hidden="true">
            <YarnBallArt />
          </div>
        </section>

        <section className="cr-samples">
          <div className="cr-samples-head">
            <h2>示例作品：从简单到进阶</h2>
            <p>难度和所需时间都标好了，从左边那件开始最稳。</p>
          </div>
          <div className="cr-samples-grid">
            {CROCHET_SAMPLES.map((s) => (
              <button key={s.id} className="cr-sample-card" onClick={() => openSample(s.id)}>
                <div className={`cr-sample-thumb cr-thumb-${s.id}`}>
                  <span className="cr-thumb-stitch">{s.id === 'coaster' ? '◎' : s.id === 'ball' ? '●' : s.id === 'duck' ? '🦆' : '🧸'}</span>
                </div>
                <span className="cr-sample-meta">
                  <span className="cr-sample-name">
                    {s.name}
                    <em className={`cr-diff cr-diff-${s.difficulty === '入门' ? 'entry' : s.difficulty === '简单' ? 'easy' : 'advanced'}`}>{s.difficulty}</em>
                  </span>
                  <span className="cr-sample-blurb">{s.blurb}</span>
                  <span className="cr-sample-time">约 {s.minutes} 分钟 · {s.doc.parts.length} 个部件</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="cr-home-features">
          <div className="cr-feature">
            <h3>文字图解，自动检查</h3>
            <p>写 <code>R3: (X, V)*6 (18)</code> 自动算出 18 针；括号里的数字对不上、上一圈针没用完、找不到入针位置，都会立刻标出来。</p>
          </div>
          <div className="cr-feature">
            <h3>3D 线圈实时预览</h3>
            <p>每一圈多少针决定它有多粗，加针减针决定形状——图解改一行，3D 毛线跟着变。10 个固定视角，也能随意拖动旋转。</p>
          </div>
          <div className="cr-feature">
            <h3>零基础跟练模式</h3>
            <p>括号重复自动展开成一针一针的步骤卡：现在钩第几圈第几针、插入上一圈哪一针、重复到第几组，全写清楚。</p>
          </div>
          <div className="cr-feature">
            <h3>针法卡 + 检查点</h3>
            <p>每种针法都有动作分解和常见钩错；每 5 圈弹一次「数一数针数」检查点，钩错了能及时排查。</p>
          </div>
          <div className="cr-feature">
            <h3>导出就能照着钩</h3>
            <p>逐针图 PNG（每圈一行圆形针目）、图解文本、材料清单（色号 / 克数 / 钩针）、工程 JSON 可再导入。</p>
          </div>
          <div className="cr-feature">
            <h3>图片变片钩图解</h3>
            <p>上传像素画、卡通头像或图标，自动缩成格子并归并成几种毛线色，生成一行行往返片钩图解（每格 = 一针短针），直接跟练。</p>
          </div>
          <div className="cr-feature">
            <h3>部件自动缝合摆位</h3>
            <p>多部件作品里标好「胳膊缝在第 19 圈左侧」「帽子套在外面」，3D 会按缝合关系自动拼成完整玩偶，改圈号立刻重排。</p>
          </div>
          <div className="cr-feature">
            <h3>纯本地 · 免登录</h3>
            <p>所有数据只存在浏览器本地，图片也只在本机处理，自动保存，关掉再开从上次那一针继续。</p>
          </div>
        </section>
      </main>

      <ImageImportDialog open={imgOpen} onClose={() => setImgOpen(false)} />

      <footer className="cr-home-foot">
        <span>玉琦 · 毛线钩织工作台（首版）</span>
        <span>屏幕颜色与用量仅供参考，请以实物线材为准；示例作品均为本站原创示例。</span>
      </footer>
    </div>
  );
}

function YarnBallArt() {
  return (
    <svg viewBox="0 0 320 280" className="cr-yarn-svg" role="img" aria-label="毛线球和钩针插画">
      <defs>
        <radialGradient id="yarnGrad" cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#ffd97a" />
          <stop offset="55%" stopColor="#f2c75c" />
          <stop offset="100%" stopColor="#d9a13a" />
        </radialGradient>
      </defs>
      <ellipse cx="160" cy="248" rx="90" ry="14" fill="rgba(60,36,16,.12)" />
      <circle cx="150" cy="150" r="86" fill="url(#yarnGrad)" />
      <g fill="none" stroke="#b9802a" strokeWidth="3" strokeLinecap="round" opacity=".55">
        <path d="M78 130 C 110 95, 190 95, 224 140" />
        <path d="M72 165 C 115 130, 195 128, 228 170" />
        <path d="M84 198 C 120 168, 185 168, 216 196" />
        <path d="M104 96 C 140 140, 150 190, 132 232" />
        <path d="M148 68 C 175 120, 180 185, 160 234" />
        <path d="M196 80 C 208 130, 205 185, 184 230" />
      </g>
      <circle cx="150" cy="150" r="86" fill="none" stroke="rgba(120,70,20,.3)" strokeWidth="3" />
      <path d="M236 210 C 260 200, 280 185, 296 160" fill="none" stroke="#f2c75c" strokeWidth="5" strokeLinecap="round" />
      <path d="M236 210 C 260 200, 280 185, 296 160" fill="none" stroke="rgba(120,70,20,.25)" strokeWidth="1.5" strokeLinecap="round" />
      <g transform="rotate(28 240 120)">
        <rect x="228" y="40" width="10" height="120" rx="5" fill="#8b5e3c" />
        <path d="M228 40 h10 v-16 a5 5 0 0 0 -10 0 z" fill="#d9a13a" />
        <path d="M233 160 v14" stroke="#8b5e3c" strokeWidth="4" strokeLinecap="round" />
      </g>
      <circle cx="84" cy="84" r="5" fill="#f2a7b8" />
      <circle cx="262" cy="232" r="4" fill="#8fcbb0" />
      <circle cx="66" cy="204" r="3.5" fill="#8fb8e8" />
    </svg>
  );
}
