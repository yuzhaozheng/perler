import { useEffect, useRef } from 'react';

// 首页主视觉：一张“还在变”的拼豆图纸——豆子像拼图一样逐颗落进格子里
const ART_COLS = 17;
const ART_ROWS = 17;
// 0 空 1 橙 2 奶油 3 深棕 4 粉 5 纸白 6 绿 7 黄 8 红
const ART = [
  '00000000000000000',
  '00000000000100000',
  '00000000111100000',
  '00000001111110000',
  '00000011121111000',
  '00000111121111100',
  '00001111111111100',
  '00001122111211100',
  '00011111111111100',
  '00011122211111100',
  '00111111141111100',
  '00111111111111100',
  '00011111111111000',
  '00001111111110000',
  '00000111111100000',
  '00000003333000000',
  '00000000000000000',
];
const COLORS: Record<string, string> = {
  '1': '#E0632F',
  '2': '#F7C46C',
  '3': '#5B3A2A',
  '4': '#F29AB0',
  '9': '#2A1D17',
};

interface Bead {
  col: number;
  row: number;
  color: string;
  /** 动画序号（0..n-1） */
  order: number;
  delay: number;
  dur: number;
}
export function HeroArt() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const CSS = 460;
    const cell = 24;
    const pad = 10;
    const px = (ART_COLS * cell + pad * 2) * dpr;
    canvas.width = px;
    canvas.height = px;
    canvas.style.width = CSS + 'px';
    canvas.style.height = CSS + 'px';
    const ctx = canvas.getContext('2d')!;

    const beads: Bead[] = [];
    let n = 0;
    for (let r = 0; r < ART_ROWS; r++) {
      for (let c = 0; c < ART_COLS; c++) {
        const k = ART[r]?.[c];
        if (k && k !== '0') {
          beads.push({ col: c, row: r, color: COLORS[k] ?? '#E0632F', order: n, delay: 0, dur: 0.5 });
          n++;
        }
      }
    }
    // 先画空底稿，再按批次逐颗“落豆”；每 6 秒左右重来一次，但保留已落下的豆子直到循环
    const total = beads.length;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let raf = 0;
    let start = performance.now();
    const CYCLE = 8000;
    const FALL = 2600; // 落豆阶段
    const CLEAR = 900; // 收尾清空阶段
    const k = cell * dpr;
    const padPx = pad * dpr;

    const draw = (now: number) => {
      const t = reduce ? FALL : (now - start) % CYCLE;
      ctx.clearRect(0, 0, px, px);
      // 纸面底卡
      const rr = 30 * dpr;
      ctx.fillStyle = '#FFFDF7';
      roundRect(ctx, 0, 0, px, px, rr);
      ctx.fill();
      ctx.strokeStyle = 'rgba(42,29,23,0.12)';
      ctx.lineWidth = 2 * dpr;
      roundRect(ctx, 1 * dpr, 1 * dpr, px - 2 * dpr, px - 2 * dpr, rr);
      ctx.stroke();

      // 空位小圆点
      ctx.fillStyle = 'rgba(42,29,23,0.08)';
      for (let r = 0; r < ART_ROWS; r++) {
        for (let c = 0; c < ART_COLS; c++) {
          const x = padPx + (c + 0.5) * k;
          const y = padPx + (r + 0.5) * k;
          ctx.beginPath();
          ctx.arc(x, y, k * 0.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // 网格点线
      ctx.strokeStyle = 'rgba(42,29,23,0.055)';
      ctx.lineWidth = 1 * dpr;
      for (let i = 0; i <= ART_COLS; i++) {
        ctx.beginPath();
        ctx.moveTo(padPx + i * k, padPx);
        ctx.lineTo(padPx + i * k, padPx + ART_ROWS * k);
        ctx.stroke();
      }
      for (let i = 0; i <= ART_ROWS; i++) {
        ctx.beginPath();
        ctx.moveTo(padPx, padPx + i * k);
        ctx.lineTo(padPx + ART_COLS * k, padPx + i * k);
        ctx.stroke();
      }

      // 每 5 格一条定位线（拼豆图纸的招牌）
      ctx.strokeStyle = 'rgba(224,99,47,0.28)';
      ctx.lineWidth = 1.6 * dpr;
      for (let i = 5; i < ART_COLS; i += 5) {
        ctx.beginPath();
        ctx.moveTo(padPx + i * k, padPx);
        ctx.lineTo(padPx + i * k, padPx + ART_ROWS * k);
        ctx.stroke();
      }
      for (let i = 5; i < ART_ROWS; i += 5) {
        ctx.beginPath();
        ctx.moveTo(padPx, padPx + i * k);
        ctx.lineTo(padPx + ART_COLS * k, padPx + i * k);
        ctx.stroke();
      }

      // 豆子
      const cleared = t > FALL + CLEAR ? 1 : 0;
      for (const b of beads) {
        // 每颗豆子的开始时间：按“波浪”顺序错开
        const startT = (b.order / total) * (FALL - 650) + Math.sin(b.col * 0.7 + b.row * 0.5) * 60;
        let appear = 1;
        let bounce = 0;
        if (!reduce) {
          if (t < startT) continue;
          const p = Math.min(1, (t - startT) / 420);
          if (p < 1) {
            appear = easeOutCubic(p);
            bounce = (1 - easeOutBack(p)) * -0.45; // 从上方落下
          }
        }
        if (cleared && !reduce) {
          // 在 FALL+CLEAR 之后的短时间内快速淡出，给下一轮让路
          const q = Math.min(1, (t - FALL - CLEAR) / 500);
          if (q >= 1) continue;
          appear *= 1 - q;
        }
        const x = padPx + (b.col + 0.5) * k;
        const y = padPx + (b.row + 0.5) * k + bounce * k;
        drawBeadArt(ctx, x, y, k * (0.78 + 0.22 * appear) * (0.6 + 0.4 * appear), b.color, appear, dpr);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="hero-art-wrap">
      <canvas ref={ref} className="hero-canvas" aria-label="拼豆图纸动画示意" />
      <div className="hero-art-tag hero-art-tag-a">
        <span className="tag-dot" style={{ background: '#E0632F' }} /> F7 · 38 颗
      </div>
      <div className="hero-art-tag hero-art-tag-b">
        <span className="tag-dot" style={{ background: '#F7C46C' }} /> A6 · 12 颗
      </div>
    </div>
  );
}

function drawBeadArt(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, alpha: number, dpr: number) {
  ctx.save();
  ctx.globalAlpha = 0.25 + 0.75 * alpha;
  const r = size * 0.46;
  // 轻微投影
  ctx.fillStyle = 'rgba(42,29,23,0.18)';
  ctx.beginPath();
  ctx.arc(x + 1.2 * dpr, y + 2.4 * dpr, r, 0, Math.PI * 2);
  ctx.fill();
  // 豆身
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  // 高光
  ctx.fillStyle = 'rgba(255,255,255,0.26)';
  ctx.beginPath();
  ctx.arc(x - r * 0.32, y - r * 0.34, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  // 中孔
  ctx.fillStyle = 'rgba(42,29,23,0.28)';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,253,247,0.55)';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}
function easeOutBack(t: number) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
