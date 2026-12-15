/** 导出：2D 逐针图 PNG（浏览器 canvas）、材料清单等。文本/JSON 导出见 doc.ts。 */
import { STITCHES, type StitchKey } from './stitch';
import type { CrochetDoc } from './doc';
import type { PartAnalysis } from './doc';
import { estimateGrams, computeDocStats } from './doc';

/** 逐针图：每圈一行圆形针目，颜色按线色、字母为针法符号；带标题与图例。 */
export function renderPatternSheet(doc: CrochetDoc, analyses: PartAnalysis[], partIdx?: number): HTMLCanvasElement {
  const list = partIdx === undefined ? analyses : analyses.filter((_, i) => i === partIdx);
  const cell = 26;
  const gap = 6;
  const perRow = 40;
  const pad = 36;
  const width = 1180;

  // 先算高度
  let height = 150;
  for (const a of list) {
    for (const r of a.parsed.rounds) {
      const rows = Math.max(1, Math.ceil(r.stitches.length / perRow));
      height += 34 + rows * (cell + gap) + 14;
    }
    height += 46;
  }
  height += 100;

  const canvas = document.createElement('canvas');
  const dpr = 2;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  // 背景
  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#241812';
  ctx.font = '700 30px "Noto Sans SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(doc.title || '未命名作品', pad, 60);
  ctx.font = '500 14px "Noto Sans SC", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#857668';
  const stats = computeDocStats(doc, analyses);
  const meta = [`共 ${stats.rounds} 圈`, `${stats.stitches} 针`, `约 ${estimateGrams(stats)} g 线`, doc.hook ? `钩针 ${doc.hook}` : ''].filter(Boolean).join(' · ');
  ctx.fillText(meta, pad, 86);

  let y = 118;
  for (const a of list) {
    ctx.fillStyle = '#e0632f';
    ctx.font = '700 20px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(a.part.name, pad, y + 24);
    ctx.fillStyle = '#857668';
    ctx.font = '500 13px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`${a.parsed.rounds.length} 圈 · ${a.parsed.totalStitches} 针`, pad + 120, y + 24);
    y += 34;

    for (const r of a.parsed.rounds) {
      // 圈号标签
      ctx.fillStyle = '#4b3a30';
      ctx.font = '700 13px "Fredoka", "Noto Sans SC", sans-serif';
      ctx.fillText(`R${r.n}${r.flat ? ' 片钩' : ''}`, pad, y + 18);
      ctx.fillStyle = '#857668';
      ctx.font = '500 12px "Noto Sans SC", sans-serif';
      ctx.fillText(`${r.total} 针`, pad + 52, y + 18);
      y += 24;

      for (let i = 0; i < r.stitches.length; i++) {
        const s = r.stitches[i];
        const def = STITCHES[s.key];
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
        ctx.font = '700 11px "Fredoka", "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(def.symbol.length > 2 ? def.symbol.slice(0, 2) : def.symbol, x + cell / 2, cy + cell / 2 + 0.5);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
      }
      const rows = Math.max(1, Math.ceil(r.stitches.length / perRow));
      y += rows * (cell + gap) + 14;
    }
    y += 30;
  }

  // 图例
  const used = new Set<StitchKey>();
  for (const a of list) for (const r of a.parsed.rounds) for (const s of r.stitches) used.add(s.key);
  ctx.fillStyle = '#4b3a30';
  ctx.font = '700 14px "Noto Sans SC", sans-serif';
  ctx.fillText('针法图例', pad, y + 10);
  let lx = pad + 80;
  let ly = y - 4;
  for (const key of used) {
    const def = STITCHES[key];
    ctx.beginPath();
    ctx.arc(lx + 10, ly + 10, 10, 0, Math.PI * 2);
    ctx.fillStyle = def.color;
    ctx.fill();
    ctx.fillStyle = '#241812';
    ctx.font = '600 13px "Noto Sans SC", sans-serif';
    ctx.fillText(`${def.symbol} ${def.zh}`, lx + 26, ly + 15);
    lx += 24 + ctx.measureText(`${def.symbol} ${def.zh}`).width + 22;
    if (lx > width - 180) {
      lx = pad + 80;
      ly += 30;
    }
  }

  ctx.fillStyle = '#b3a698';
  ctx.font = '500 11px "Noto Sans SC", sans-serif';
  ctx.fillText('玉琦 · 毛线钩织工作台 · 屏幕色仅供参考，以实物线材为准', pad, height - 22);
  return canvas;
}

function pickTextColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#241812';
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum > 150 ? '#241812' : '#fffdf8';
}

/** 材料清单文本 */
export function buildMaterialList(doc: CrochetDoc, analyses: PartAnalysis[]): string {
  const stats = computeDocStats(doc, analyses);
  const lines: string[] = [];
  lines.push(`# ${doc.title} · 材料清单`);
  lines.push(`针数合计：${stats.stitches} 针，共 ${stats.rounds} 圈`);
  lines.push(`建议钩针：${doc.hook ?? '2.5mm ~ 3.0mm（4 股牛奶棉）'}`);
  lines.push(`线材：${doc.yarnSpec ?? '4 股牛奶棉'}`);
  lines.push(`预计用线：约 ${estimateGrams(stats)} g`);
  lines.push('');
  lines.push('## 颜色用量');
  for (const u of stats.usage) {
    const name = doc.colors.find((c) => c.hex.toLowerCase() === u.hex.toLowerCase())?.name ?? u.hex;
    lines.push(`- ${name} (${u.hex})：${u.count} 针（约 ${Math.max(1, Math.round(u.count * 0.1))} g）`);
  }
  lines.push('');
  lines.push('## 其他材料');
  lines.push('- 填充棉适量');
  lines.push('- 缝合针 1 根');
  lines.push('- 记号扣若干（新手强烈建议每圈开始处做记号）');
  return lines.join('\n');
}

/** 触发浏览器下载 */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadText(filename: string, text: string, mime = 'text/plain;charset=utf-8'): void {
  downloadBlob(filename, new Blob(['﻿', text], { type: mime }));
}
