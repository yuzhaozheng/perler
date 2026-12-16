// 内置拼豆示例图（纯像素生成，不依赖 canvas / 图片资源），与 Web 端 src/engine/samples.ts 的四张示例一致
const E = require('../lib/engine.js').pindou;

function canvasFromPixels(width, height, paint) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  const put = (x, y, hex) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 4;
    rgba[i] = parseInt(hex.slice(1, 3), 16);
    rgba[i + 1] = parseInt(hex.slice(3, 5), 16);
    rgba[i + 2] = parseInt(hex.slice(5, 7), 16);
    rgba[i + 3] = 255;
  };
  paint(put);
  return { pixels: rgba, width, height };
}

const DEFS = [
  {
    id: 'cat',
    name: '像素小猫',
    blurb: '纯像素风 · 适合做挂件',
    glyph: '🐱',
    make() {
      const rows = [
        '......#...........#.....',
        '.....##...........##....',
        '....###...........###...',
        '....################....',
        '...##################...',
        '..####################..',
        '..###oo########oo###....',
        '..##o#o########o#o##....',
        '..##oo###pp##oo###......',
        '..#######pppp#######....',
        '..####################..',
        '...###################..',
        '....################....',
        '.....##############.....',
        '......############......',
        '.......##########.......',
        '.......#rrrrrrrr#.......',
        '......#rrrrrrrrrr#......',
        '.....################...',
        '......##############....',
        '.......############.....',
        '........##########......',
      ];
      const palette = { '#': '#3B2A22', o: '#FFD24A', p: '#F28CA5', r: '#E8554E' };
      const W = rows[0].length * 8;
      const H = rows.length * 8;
      const raw = canvasFromPixels(W, H, (put) => {
        rows.forEach((row, y) => {
          for (let x = 0; x < row.length; x++) {
            const c = palette[row[x]];
            if (!c) continue;
            for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++) put(x * 8 + dx, y * 8 + dy, c);
          }
        });
      });
      return Object.assign(raw, { cols: 24, rows: rows.length });
    },
  },
  {
    id: 'sprite',
    name: '橙子切片',
    blurb: '卡通插画 · 背景自动抠除',
    glyph: '🍊',
    tweaks: { removeBackground: true, bgTolerance: 9 },
    make() {
      const W = 320;
      const H = 320;
      const raw = canvasFromPixels(W, H, (put) => {
        const cx = W / 2;
        const cy = H / 2;
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const dx = x - cx;
            const dy = y - cy;
            const d = Math.sqrt(dx * dx + dy * dy);
            const ang = Math.atan2(dy, dx);
            let color = '#FFF7EC';
            if (d < 146) color = '#F59A2E';
            if (d < 132) color = '#FFE9B8';
            if (d < 124) {
              const seg = Math.abs((((ang + Math.PI) / (Math.PI / 4)) % 1) - 0.5);
              const gap = seg * (Math.PI / 4) * d * 0.9;
              color = gap < 5 ? '#FFE9B8' : '#FFB13D';
              const hl = Math.sqrt((dx + 40) * (dx + 40) + (dy + 40) * (dy + 40));
              if (gap >= 5 && hl < 46) color = '#FFC95F';
            }
            put(x, y, color);
          }
        }
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const lx = (x - 222) / 46;
            const ly = (y - 70) / 22;
            const r = lx * lx + ly * ly + 0.25 * lx * ly;
            if (r < 1) put(x, y, r < 0.5 ? '#4FA65A' : '#63BF6C');
          }
        }
      });
      return Object.assign(raw, { cols: 44, rows: 44 });
    },
  },
  {
    id: 'gradient',
    name: '日落渐变',
    blurb: '平滑渐变 · 试试抖动',
    glyph: '🌅',
    tweaks: { dither: 'fs', ditherStrength: 0.85 },
    make() {
      const W = 300;
      const H = 200;
      const raw = canvasFromPixels(W, H, (put) => {
        const lerp = (a, b, t) => Math.round(a + (b - a) * t);
        const hex = (r, g, b) =>
          '#' +
          [r, g, b]
            .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
            .join('');
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const t = y / H;
            let r;
            let g;
            let b;
            if (t < 0.4) {
              const k = t / 0.4;
              r = lerp(74, 232, k);
              g = lerp(63, 128, k);
              b = lerp(140, 150, k);
            } else if (t < 0.72) {
              const k = (t - 0.4) / 0.32;
              r = lerp(232, 250, k);
              g = lerp(128, 190, k);
              b = lerp(150, 92, k);
            } else {
              const k = (t - 0.72) / 0.28;
              r = lerp(250, 252, k);
              g = lerp(190, 224, k);
              b = lerp(92, 120, k);
            }
            const sx = x - W * 0.5;
            const sy = y - H * 0.62;
            const sd = Math.sqrt(sx * sx + sy * sy);
            if (sd < 38) {
              r = 255;
              g = 236;
              b = 170;
            } else if (sd < 70) {
              const k = (sd - 38) / 32;
              r = r + (255 - r) * (1 - k) * 0.6;
              g = g + (224 - g) * (1 - k) * 0.6;
              b = b + (140 - b) * (1 - k) * 0.6;
            }
            const hill1 = H * 0.78 + Math.sin(x * 0.022) * 16 + Math.sin(x * 0.05) * 6;
            const hill2 = H * 0.87 + Math.sin(x * 0.03 + 2) * 12;
            if (y > hill2) {
              r = 84;
              g = 52;
              b = 96;
            } else if (y > hill1) {
              r = 126;
              g = 74;
              b = 118;
            }
            put(x, y, hex(r, g, b));
          }
        }
      });
      return Object.assign(raw, { cols: 60, rows: 40 });
    },
  },
  {
    id: 'strawberry',
    name: '草莓',
    blurb: '简洁图标 · 适合钥匙扣',
    glyph: '🍓',
    tweaks: { removeBackground: true, bgTolerance: 9 },
    make() {
      const W = 256;
      const H = 256;
      const raw = canvasFromPixels(W, H, (put) => {
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const nx = (x - 128) / 92;
            const ny = (y - 146) / 104;
            let color = '#FFF6E5';
            const topW = 1 - Math.pow(Math.max(0, -ny), 2) * 0.35;
            const bottomTaper = ny > 0 ? Math.pow(1 - ny, 0.72) : 1;
            const inside =
              ny > -1 &&
              ny < 1 &&
              Math.abs(nx) <
                topW * bottomTaper * (ny < -0.55 ? Math.sqrt(Math.max(0, 1 - Math.pow((-0.55 - ny) / 0.45, 2))) : 1);
            if (inside) {
              color = '#E8384A';
              if (((x - 96) / 30) ** 2 + ((y - 96) / 44) ** 2 < 1) color = '#F76A72';
              const sx = (x + y * 0.45) % 34;
              const sy = (y - x * 0.452) % 34;
              const dx = sx - 17;
              const dy = sy - 17;
              if (dx * dx + dy * dy < 13 && nx * nx + ny * ny < 0.86 && y > 70) color = '#FFD866';
              if (nx > 0.45 * topW * bottomTaper && y > 150) color = '#C9283F';
            }
            put(x, y, color);
          }
        }
        for (let i = -2; i <= 2; i++) {
          const cx = 128 + i * 34;
          const cy = 52 + Math.abs(i) * 9;
          for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
              const ex = (x - cx) / 34;
              const ey = (y - cy) / 16;
              if (ex * ex + ey * ey < 1) put(x, y, Math.abs(ex) < 0.5 ? '#3F9E4E' : '#56BC62');
            }
          }
        }
        for (let y = 14; y < 46; y++) for (let x = 120; x < 136; x++) put(x, y, x < 126 ? '#3F9E4E' : '#56BC62');
      });
      return Object.assign(raw, { cols: 40, rows: 40 });
    },
  },
];

/** 示例元信息（首页列表展示用，不触发像素生成） */
const SAMPLE_META = DEFS.map((d) => ({ id: d.id, name: d.name, blurb: d.blurb, glyph: d.glyph }));

/** 生成示例源图：返回 { id, name, cols, rows, tweaks, source }（source 为引擎的 SourceImage） */
function createSample(id) {
  const def = DEFS.find((d) => d.id === id);
  if (!def) return null;
  const raw = def.make();
  const source = E.buildSourceImage(raw.pixels, raw.width, raw.height);
  return {
    id: def.id,
    name: def.name,
    cols: raw.cols,
    rows: raw.rows,
    tweaks: def.tweaks || {},
    source,
  };
}

module.exports = { SAMPLE_META, createSample, list: SAMPLE_META };
