// 从 scripts/vendor/bead-colors 的原始色卡文件生成 src/data/palettes.json
// 原始数据来源：@meltbead/bead-colors（MIT），详见 scripts/vendor/bead-colors/THIRD_PARTY_NOTICES.md
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const vendorDir = path.join(here, 'vendor', 'bead-colors', 'palettes');
const outFile = path.join(here, '..', 'src', 'data', 'palettes.json');

const SOURCES = [
  { file: 'mard-291.js', id: 'mard', name: 'MARD 全套 291 色', short: 'MARD 291', group: 'MARD' },
  { file: 'mard.js', id: 'mard-221', name: 'MARD 经典 221 色', short: 'MARD 221', group: 'MARD' },
  { file: 'artkal-m.js', id: 'artkal-m', name: 'Artkal M 迷你豆（2.6mm）', short: 'Artkal M', group: 'Artkal' },
  { file: 'artkal-s.js', id: 'artkal-s', name: 'Artkal S 标准豆（5mm）', short: 'Artkal S', group: 'Artkal' },
  { file: 'hama.js', id: 'hama', name: 'Hama 标准豆（5mm）', short: 'Hama', group: 'Hama' },
  { file: 'perler.js', id: 'perler', name: 'Perler 标准豆（5mm）', short: 'Perler', group: 'Perler' },
  { file: 'nabbi.js', id: 'nabbi', name: 'Nabbi 环保豆（5mm）', short: 'Nabbi', group: 'Nabbi' },
];

const out = { version: 1, palettes: [] };

for (const src of SOURCES) {
  const mod = await import(pathToFileURL(path.join(vendorDir, src.file)).href);
  const p = mod.palette ?? mod.default;
  if (!p || !Array.isArray(p.colors)) throw new Error('无法解析色卡: ' + src.file);
  const colors = p.colors.map((c) => ({
    code: String(c.code),
    name: String(c.name ?? c.code),
    hex: c.hex,
    finish: c.finish ?? 'solid',
  }));
  const series = [...new Set(colors.map((c) => c.code.replace(/[0-9]+$/, '')))];
  out.palettes.push({
    id: src.id,
    name: src.name,
    short: src.short,
    group: src.group,
    brand: p.brand,
    series: p.series,
    sizeMm: p.beadSizeMm,
    notes: p.notes,
    colors,
  });
  console.log(
    `${src.id.padEnd(10)} ${String(colors.length).padStart(3)} 色  solid=${colors.filter((c) => c.finish === 'solid').length}  effect=${colors.filter((c) => c.finish === 'effect').length}  transparent=${colors.filter((c) => c.finish === 'transparent').length}  系列:${series.join(' ')}`,
  );
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(out));
console.log('已写入', path.relative(path.join(here, '..'), outFile), (fs.statSync(outFile).size / 1024).toFixed(1) + ' KB');
