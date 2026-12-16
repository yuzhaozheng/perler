// 钩织逐针图 PNG 渲染（Canvas 2D）：与 Web 端 src/crochet/engine/export.ts 的 renderPatternSheet 保持一致
const Engine = require('../lib/engine.js');
const C = Engine.crochet;
const DPR = 2;

function pickTextColor(hex) {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex || '');
  if (!m) return '#241812';
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum > 150 ? '#241812' : '#fffdf8';
}

function shortSym(def) {
  return def.symbol.length > 2 ? def.symbol.slice(0, 2) : def.symbol;
}

/** 计算逐针图尺寸（CSS px，未乘 DPR） */
function planSheet(doc, analyses, partIdx) {
  const list = partIdx === undefined ? analyses : analyses.filter((_, i) => i === partIdx);
  const cell = 26;
  const gap = 6;
  const perRow = 40;
  let height = 150;
  for (const a of list) {
    for (const r of a.parsed.rounds) {
      const rows = Math.max(1, Math.ceil(r.stitches.length / perRow));
      height += 34 + rows * (cell + gap) + 14;
    }
    height += 46;
  }
  height += 100;
  return { width: 1180, height, cell, gap, perRow };
}

/** 把逐针图渲染到 canvas 节点；返回 { width, height }（实际像素尺寸） */
function renderSheet(canvasNode, doc, analyses, partIdx) {
  const plan = planSheet(doc, analyses, partIdx);
  const { width, height, cell, gap, perRow } = plan;
  const pad = 36;
  canvasNode.width = width * DPR;
  canvasNode.height = height * DPR;
  const ctx = canvasNode.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(DPR, DPR);

  const list = partIdx === undefined ? analyses : analyses.filter((_, i) => i === partIdx);

  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#241812';
  ctx.font = '700 30px sans-serif';
  ctx.fillText(doc.title || '未命名作品', pad, 60);
  ctx.font = '500 14px sans-serif';
  ctx.fillStyle = '#857668';
  const stats = C.computeDocStats(doc, analyses);
  const meta = [`共 ${stats.rounds} 圈`, `${stats.stitches} 针`, `约 ${C.estimateGrams(stats)} g 线`, doc.hook ? `钩针 ${doc.hook}` : '']
    .filter(Boolean)
    .join(' · ');
  ctx.fillText(meta, pad, 86);

  let y = 118;
  for (const a of list) {
    ctx.fillStyle = '#e0632f';
    ctx.font = '700 20px sans-serif';
    ctx.fillText(a.part.name, pad, y + 24);
    ctx.fillStyle = '#857668';
    ctx.font = '500 13px sans-serif';
    ctx.fillText(`${a.parsed.rounds.length} 圈 · ${a.parsed.totalStitches} 针`, pad + 120, y + 24);
    y += 34;

    for (const r of a.parsed.rounds) {
      ctx.fillStyle = '#4b3a30';
      ctx.font = '700 13px sans-serif';
      ctx.fillText(`R${r.n}${r.flat ? ' 片钩' : ''}`, pad, y + 18);
      ctx.fillStyle = '#857668';
      ctx.font = '500 12px sans-serif';
      ctx.fillText(`${r.total} 针`, pad + 52, y + 18);
      y += 24;

      for (let i = 0; i < r.stitches.length; i++) {
        const s = r.stitches[i];
        const def = C.STITCHES[s.key];
        const col = i % perRow;
        const row = Math.floor(i / perRow);
        const x = pad + col * (cell + gap);
        const cy = y + row * (cell + gap);
        ctx.beginPath();
        ctx.arc(x + cell / 2, cy + cell / 2, cell / 2, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(36,24,18,.18)';
        ctx.stroke();
        ctx.fillStyle = pickTextColor(s.color);
        ctx.font = '700 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(shortSym(def), x + cell / 2, cy + cell / 2 + 0.5);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
      }
      const rows = Math.max(1, Math.ceil(r.stitches.length / perRow));
      y += rows * (cell + gap) + 14;
    }
    y += 30;
  }

  // 图例
  const used = [];
  for (const a of list) {
    for (const r of a.parsed.rounds) {
      for (const s of r.stitches) if (used.indexOf(s.key) < 0) used.push(s.key);
    }
  }
  ctx.fillStyle = '#4b3a30';
  ctx.font = '700 14px sans-serif';
  ctx.fillText('针法图例', pad, y + 10);
  let lx = pad + 80;
  let ly = y - 4;
  for (const key of used) {
    const def = C.STITCHES[key];
    ctx.beginPath();
    ctx.arc(lx + 10, ly + 10, 10, 0, Math.PI * 2);
    ctx.fillStyle = def.color;
    ctx.fill();
    ctx.fillStyle = '#241812';
    ctx.font = '600 13px sans-serif';
    const label = `${def.symbol} ${def.zh}`;
    ctx.fillText(label, lx + 26, ly + 15);
    const w = ctx.measureText(label).width;
    lx += 24 + w + 22;
    if (lx > width - 180) {
      lx = pad + 80;
      ly += 30;
    }
  }

  ctx.fillStyle = '#b3a698';
  ctx.font = '500 11px sans-serif';
  ctx.fillText('玉琦 · 毛线钩织工作台 · 屏幕色仅供参考，以实物线材为准', pad, height - 22);
  return { width: width * DPR, height: height * DPR };
}

module.exports = { planSheet, renderSheet };
