import { useEffect, useMemo, useRef, useState } from 'react';
import { useCrochet } from '../store/crochet';
import { imageToFlatPattern, type ImagePatternResult } from '../engine/imagePattern';
import { createBlankPart, type CrochetDoc } from '../engine/doc';
import { Icon } from '../../components/Icon';

interface Props {
  open: boolean;
  onClose: () => void;
}

interface LoadedImage {
  name: string;
  img: HTMLImageElement;
  /** 原图的 object URL（预览用，替换或关闭弹窗时释放） */
  url: string;
  /** 已裁掉透明边之后的像素（RGBA） */
  pixels: Uint8ClampedArray;
  w: number;
  h: number;
}

/** 读图：把图片画进不超过 160px 的离屏 canvas（按比例缩小，图片太大也不会卡），取出像素 */
function loadPixels(file: File): Promise<LoadedImage> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const maxSide = 160;
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('浏览器不支持 canvas'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      let data: Uint8ClampedArray;
      try {
        data = ctx.getImageData(0, 0, w, h).data;
      } catch {
        URL.revokeObjectURL(url);
        reject(new Error('无法读取图片像素'));
        return;
      }
      // 裁掉四周单色（纯白/纯透明）的边：多数像素画四周都是背景留白
      const bgKey = (i: number) => {
        const a = data[i + 3] < 16;
        if (a) return 'T';
        const r = data[i] >> 4;
        const g = data[i + 1] >> 4;
        const b = data[i + 2] >> 4;
        return r === 15 && g === 15 && b === 15 ? 'W' : r + ',' + g + ',' + b;
      };
      const corner = bgKey(0);
      if (corner === 'T' || corner === 'W') {
        let cx0 = w;
        let cx1 = -1;
        let cy0 = h;
        let cy1 = -1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (bgKey((y * w + x) * 4) !== corner) {
              if (x < cx0) cx0 = x;
              if (x > cx1) cx1 = x;
              if (y < cy0) cy0 = y;
              if (y > cy1) cy1 = y;
            }
          }
        }
        if (cx1 >= cx0 && cy1 >= cy0) {
          const nw = cx1 - cx0 + 1;
          const nh = cy1 - cy0 + 1;
          if (nw < w || nh < h) {
            // 只裁掉紧贴边的背景，保留内部细节
            const cropped = new Uint8ClampedArray(nw * nh * 4);
            for (let y = 0; y < nh; y++) {
              const srcOff = ((y + cy0) * w + cx0) * 4;
              cropped.set(data.subarray(srcOff, srcOff + nw * 4), y * nw * 4);
            }
            data = cropped;
            resolve({ name: file.name, img, url, pixels: cropped, w: nw, h: nh });
            return;
          }
        }
      }
      // 裁掉四周全透明的边（透明 PNG / 抠图素材）
      let x0 = w;
      let x1 = -1;
      let y0 = h;
      let y1 = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] > 16) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      if (x1 < x0 || y1 < y0) {
        // 整张图都是透明：原样使用
        x0 = 0;
        y0 = 0;
        x1 = w - 1;
        y1 = h - 1;
      }
      const cw = x1 - x0 + 1;
      const ch = y1 - y0 + 1;
      if (cw === w && ch === h) {
        resolve({ name: file.name, img, url, pixels: data, w, h });
        return;
      }
      const cropped = new Uint8ClampedArray(cw * ch * 4);
      for (let y = 0; y < ch; y++) {
        const srcOff = ((y + y0) * w + x0) * 4;
        cropped.set(data.subarray(srcOff, srcOff + cw * 4), y * cw * 4);
      }
      resolve({ name: file.name, img, url, pixels: cropped, w: cw, h: ch });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('图片读取失败'));
    };
    img.src = url;
  });
}

/** 把像素画成预览小图（每个格子一个色块 + 网格线），返回 dataURL */
function renderPreview(grid: number[][], palette: { hex: string }[]): string {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const cell = 28;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cell;
  canvas.height = rows * cell;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  grid.forEach((row, y) => {
    row.forEach((c, x) => {
      ctx.fillStyle = palette[c]?.hex ?? '#ccc';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    });
  });
  ctx.strokeStyle = 'rgba(0,0,0,.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= cols; x++) {
    ctx.beginPath();
    ctx.moveTo(x * cell + 0.5, 0);
    ctx.lineTo(x * cell + 0.5, rows * cell);
    ctx.stroke();
  }
  for (let y = 0; y <= rows; y++) {
    ctx.beginPath();
    ctx.moveTo(0, y * cell + 0.5);
    ctx.lineTo(cols * cell, y * cell + 0.5);
    ctx.stroke();
  }
  return canvas.toDataURL('image/png');
}

/** 图片上传 → 片钩（往返短针像素织片）图解。本地上传不联网，转好后直接进入编辑工作台。 */
export default function ImageImportDialog({ open, onClose }: Props) {
  const loadDoc = useCrochet((s) => s.loadDoc);
  const toast = useCrochet((s) => s.toast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState<LoadedImage | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [width, setWidth] = useState(24);
  const [maxColors, setMaxColors] = useState(5);
  const [whiteAsBackground, setWhiteAsBackground] = useState(false);
  const [pixelExact, setPixelExact] = useState(true);
  const [title, setTitle] = useState('');
  const [dragging, setDragging] = useState(false);

  const loadedRef = useRef<LoadedImage | null>(null);
  loadedRef.current = loaded;
  useEffect(() => {
    if (open) {
      setError('');
      return;
    }
    // 关闭时释放原图 blob
    if (loadedRef.current) {
      URL.revokeObjectURL(loadedRef.current.url);
      setLoaded(null);
    }
  }, [open]);
  useEffect(() => {
    const prev = loadedRef.current;
    return () => {
      if (prev) URL.revokeObjectURL(prev.url);
    };
  }, [loaded]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const pickFile = async (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('请选择图片文件（PNG / JPG / WebP / GIF）。');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await loadPixels(file);
      setLoaded(res);
      setTitle(res.name.replace(/\.[^.]+$/, '').slice(0, 20) || '图片作品');
    } catch (e) {
      setError(e instanceof Error ? e.message : '图片读取失败');
    } finally {
      setBusy(false);
    }
  };

  // 图片尺寸变了的话，把默认宽度调到合适的范围
  useEffect(() => {
    if (!loaded) return;
    const ratio = loaded.w / Math.max(1, loaded.h);
    const ideal = ratio >= 1 ? 28 : Math.max(14, Math.round(28 * ratio));
    setWidth(Math.max(12, Math.min(48, ideal)));
  }, [loaded]);
  const isExact = pixelExact && !!loaded && Math.max(loaded.w, loaded.h) <= 64;

  const result: ImagePatternResult | null = useMemo(() => {
    if (!loaded) return null;
    try {
      if (pixelExact && Math.max(loaded.w, loaded.h) <= 64) {
        // 像素画：一个像素 = 一针，逐像素 1:1 还原
        return imageToFlatPattern(loaded.pixels, loaded.w, loaded.h, { width: loaded.w, maxColors, whiteAsBackground, bgHex: '#F4EBDD', minRows: loaded.h });
      }
      return imageToFlatPattern(loaded.pixels, loaded.w, loaded.h, { width, maxColors, whiteAsBackground, bgHex: '#F4EBDD' });
    } catch {
      return null;
    }
  }, [loaded, width, maxColors, whiteAsBackground, pixelExact]);

  const previewUrl = useMemo(() => (result ? renderPreview(result.grid, result.palette) : ''), [result]);

  if (!open) return null;

  const confirm = () => {
    if (!loaded || !result) return;
    const part = createBlankPart(0);
    const doc: CrochetDoc = {
      title: title.trim() || '图片片钩作品',
      colors: result.palette.map((p) => ({ name: p.name, hex: p.hex })),
      parts: [
        {
          ...part,
          name: '织片',
          text: result.text,
          flatFrom: 1,
        },
      ],
      notes: result.notes,
      hook: '3.0mm',
      yarnSpec: '4 股牛奶棉',
    };
    loadDoc(doc);
    toast(`已生成片钩图解：${result.width} 针 × ${result.height} 行，${result.palette.length} 种颜色`, 'ok');
    setLoaded(null);
    onClose();
  };

  return (
    <div className="cr-modal-backdrop" onClick={onClose}>
      <div className="cr-modal cr-modal-wide cr-img-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="图片转片钩图解">
        <div className="cr-modal-head">
          <h3>图片转片钩图解</h3>
          <span className="cr-img-badge">往返短针 · 像素织片</span>
          <button className="icon-btn" onClick={onClose} aria-label="关闭图片转图解">
            ✕
          </button>
        </div>

        {!loaded ? (
          <>
            <div
              className={`cr-img-drop ${dragging ? 'is-drag' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void pickFile(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileRef.current?.click();
              }}
            >
              <div className="cr-img-drop-icon" aria-hidden="true">
                <Icon name="image" size={28} />
              </div>
              <strong>{busy ? '正在读取图片…' : '点击选择图片，或把图片拖到这里'}</strong>
              <span>推荐：像素画、卡通头像、简单图标、像素风表情包——色块越清楚，钩出来越像。</span>
              <span className="cr-img-drop-sub">图片只在本机浏览器里处理，不会上传到任何服务器。</span>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                void pickFile(f);
              }}
            />
            {error && <p className="cr-img-error">{error}</p>}
            <div className="cr-img-tips">
              <h4>它会变成什么？</h4>
              <ul>
                <li>
                  <strong>片钩像素织片</strong>：像拼豆/十字绣一样，图片被缩成一张「宽 × 高」的格子图，每格 = 一针短针，每一行 = 一行往返片钩（行尾翻面）。
                </li>
                <li>格子颜色自动归并成 2~10 种毛线色，并起好中文色名（如「奶黄」「樱花粉」），图解写成 <code>R1: 3X 2X[浅粉] (5)</code>，能直接进编辑器和跟练模式。</li>
                <li>整张图宽高一致，所以是平面的作品（杯垫、挂饰、包面、抱枕正面）——不会变成 3D 玩偶；想要立体玩偶，请用示例里的加减针图解或「空白作品」自己写。</li>
              </ul>
            </div>
          </>
        ) : (
          <div className="cr-img-work">
            <div className="cr-img-preview-col">
              <div className="cr-img-sources">
                <figure className="cr-img-fig">
                  <img src={loaded.url} alt="原图" />
                  <figcaption>原图</figcaption>
                </figure>
                <span className="cr-img-arrow" aria-hidden="true">
                  →
                </span>
                <figure className="cr-img-fig cr-img-fig-grid">
                  {previewUrl ? <img src={previewUrl} alt="片钩格子预览" /> : null}
                  <figcaption>
                    片钩格：{result?.width ?? 0} 针 × {result?.height ?? 0} 行
                  </figcaption>
                </figure>
              </div>
              <div className="cr-img-palette">
                <span className="cr-img-palette-label">配色（{result?.palette.length ?? 0} 色）</span>
                {(result?.palette ?? []).map((c) => (
                  <span key={c.name} className="cr-img-swatch" title={`${c.name} ${c.hex} · ${c.cells} 格`}>
                    <i style={{ background: c.hex }} />
                    {c.name}
                    <em>{c.cells} 格</em>
                  </span>
                ))}
              </div>
              <pre className="cr-img-code" aria-label="生成的片钩图解预览">
                {result ? result.text.split('\n').slice(0, 14).join('\n') : ''}
                {result && result.height > 14 ? `\n… 共 ${result.height} 行` : ''}
              </pre>
            </div>
            <div className="cr-img-side">
              <label className="cr-img-field">
                作品名
                <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={24} placeholder="图片片钩作品" />
              </label>
              <label className="cr-img-field">
                <span className="cr-img-field-row">
                  <span>每行针数（宽度）</span>
                  <strong>{result?.width ?? width} 针 × {result?.height ?? 0} 行</strong>
                </span>
                <input
                  type="range"
                  min={12}
                  max={64}
                  step={1}
                  value={Math.max(12, Math.min(64, result?.width ?? width))}
                  disabled={isExact}
                  onChange={(e) => setWidth(Number(e.target.value))}
                />
                <span className="cr-img-hint">
                  {isExact ? `像素画按原图逐像素还原：${loaded.w} × ${loaded.h} 针；取消下面的「逐像素还原」可以自由缩放。` : '针数越多越清晰、钩起来越久；20~30 针适合杯垫大小。'}
                </span>
              </label>
              <label className="cr-img-field">
                <span className="cr-img-field-row">
                  <span>最多用几种线色</span>
                  <strong>{maxColors} 色</strong>
                </span>
                <input type="range" min={2} max={8} step={1} value={maxColors} onChange={(e) => setMaxColors(Number(e.target.value))} />
                <span className="cr-img-hint">颜色越少越好钩、换线越少；细节多可以调到 6~8 色。</span>
              </label>
              {Math.max(loaded.w, loaded.h) <= 64 && (
                <label className="cr-img-check">
                  <input type="checkbox" checked={pixelExact} onChange={(e) => setPixelExact(e.target.checked)} />
                  逐像素还原（一个像素 = 一针）
                </label>
              )}
              <label className="cr-img-check">
                <input type="checkbox" checked={whiteAsBackground} onChange={(e) => setWhiteAsBackground(e.target.checked)} />
                把白色当背景（换成米白底色）
              </label>
              <div className="cr-img-actions">
                <button className="cr-btn cr-btn-primary" onClick={confirm} disabled={!result}>
                  <Icon name="sparkle" size={16} /> 生成图解并进入编辑
                </button>
                <button className="cr-btn" onClick={() => fileRef.current?.click()}>
                  换一张图
                </button>
                <button className="cr-btn cr-btn-ghost" onClick={onClose}>
                  取消
                </button>
              </div>
              <p className="cr-img-notes">生成后会打开编辑工作台：左侧是逐行片钩图解，中间是 3D 片钩预览，右侧可以逐针查看；在「片钩与材料备注」里能继续改钩针和线材。</p>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  void pickFile(f);
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
