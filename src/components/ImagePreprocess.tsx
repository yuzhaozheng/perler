import { useCallback, useEffect, useRef, useState } from 'react';
import { buildSourceImage, type SourceImage } from '../engine/convert';
import { Icon } from './Icon';

export interface ProcessedImage {
  canvas: HTMLCanvasElement;
  image: SourceImage;
  name: string;
}

interface Props {
  file: File;
  onCancel: () => void;
  onConfirm: (r: ProcessedImage) => void;
}

interface NormRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type DragMode = 'nw' | 'ne' | 'sw' | 'se' | 'move' | 'new';

const MAX_OUT = 2400;
const PREVIEW_W = 600;
const PREVIEW_H = 380;
const MIN_CROP = 0.04;

function rotateRectCW(r: NormRect): NormRect {
  return { x: 1 - r.y - r.h, y: r.x, w: r.h, h: r.w };
}
function rotateRectCCW(r: NormRect): NormRect {
  return { x: r.y, y: 1 - r.x - r.w, w: r.h, h: r.w };
}
function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** 在 ctx 上设置变换：使 drawImage(img,0,0,W,H) 画出“旋转 rot×90° 后水平/垂直翻转”的结果，尺寸 rw×rh */
function applyImageTransform(ctx: CanvasRenderingContext2D, W: number, H: number, rot: number, flipH: boolean, flipV: boolean): void {
  const rw = rot % 2 ? H : W;
  const rh = rot % 2 ? W : H;
  // 翻转在旋转后的空间进行（最外层变换）
  if (flipH) {
    ctx.translate(rw, 0);
    ctx.scale(-1, 1);
  }
  if (flipV) {
    ctx.translate(0, rh);
    ctx.scale(1, -1);
  }
  switch (rot) {
    case 0:
      break;
    case 1:
      ctx.translate(H, 0);
      ctx.rotate(Math.PI / 2);
      break;
    case 2:
      ctx.translate(W, H);
      ctx.rotate(Math.PI);
      break;
    case 3:
      ctx.translate(0, W);
      ctx.rotate((Math.PI * 3) / 2);
      break;
  }
}

const RATIOS: { label: string; value: number | null }[] = [
  { label: '自由', value: null },
  { label: '1:1', value: 1 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:4', value: 3 / 4 },
  { label: '16:9', value: 16 / 9 },
  { label: '9:16', value: 9 / 16 },
];

export default function ImagePreprocess({ file, onCancel, onConfirm }: Props) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rot, setRot] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [crop, setCrop] = useState<NormRect>({ x: 0, y: 0, w: 1, h: 1 });
  const [ratio, setRatio] = useState<number | null>(null);
  const [working, setWorking] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ mode: DragMode; startX: number; startY: number; startCrop: NormRect } | null>(null);
  const name = file.name.replace(/\.[^.]+$/, '');

  // 载入图片：用 data URL 而不是 blob URL，避免 dev StrictMode 下 URL 被提前撤销导致的加载竞态
  useEffect(() => {
    let alive = true;
    const reader = new FileReader();
    reader.onload = () => {
      const el = new Image();
      el.onload = () => {
        if (alive) {
          setImg(el);
          setError(null);
        }
      };
      el.onerror = () => {
        if (alive) setError('图片解码失败，请换一张 PNG / JPG 试试');
      };
      el.src = String(reader.result);
    };
    reader.onerror = () => {
      if (alive) setError('图片读取失败，请重试');
    };
    reader.readAsDataURL(file);
    return () => {
      alive = false;
    };
  }, [file]);

  const W = img?.naturalWidth ?? 0;
  const H = img?.naturalHeight ?? 0;
  const rw = rot % 2 ? H : W;
  const rh = rot % 2 ? W : H;
  const scale = img ? Math.min(PREVIEW_W / rw, PREVIEW_H / rh, 3) : 1;
  const pW = Math.max(1, Math.round(rw * scale));
  const pH = Math.max(1, Math.round(rh * scale));

  // 预览绘制
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !img) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(pW * dpr);
    canvas.height = Math.round(pH * dpr);
    canvas.style.width = pW + 'px';
    canvas.style.height = pH + 'px';
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, pW, pH);
    ctx.save();
    ctx.scale(scale, scale);
    applyImageTransform(ctx, W, H, rot, flipH, flipV);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, W, H);
    ctx.restore();
  }, [img, rot, flipH, flipV, W, H, pW, pH, scale]);

  // 旋转 / 翻转（裁剪框随之变换）
  const rotate = (cw: boolean) => {
    setRot((r) => (r + (cw ? 1 : 3)) % 4);
    setCrop((c) => (cw ? rotateRectCW(c) : rotateRectCCW(c)));
    setRatio(null);
  };
  const flipHorizontal = () => {
    setFlipH((v) => !v);
    setCrop((c) => ({ ...c, x: 1 - c.x - c.w }));
  };
  const flipVertical = () => {
    setFlipV((v) => !v);
    setCrop((c) => ({ ...c, y: 1 - c.y - c.h }));
  };
  const reset = () => {
    setRot(0);
    setFlipH(false);
    setFlipV(false);
    setCrop({ x: 0, y: 0, w: 1, h: 1 });
    setRatio(null);
  };

  const applyRatio = (a: number | null) => {
    setRatio(a);
    if (a === null) return;
    // 在旋转后的画面里居中取最大的该比例矩形
    let wPx = rw;
    let hPx = rw / a;
    if (hPx > rh) {
      hPx = rh;
      wPx = rh * a;
    }
    const w = wPx / rw;
    const h = hPx / rh;
    setCrop({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
  };

  // 裁剪框拖动
  const pointFromEvent = (e: { clientX: number; clientY: number }) => {
    const rect = boxRef.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - rect.left) / rect.width, 0, 1), y: clamp((e.clientY - rect.top) / rect.height, 0, 1), px: e.clientX - rect.left, py: e.clientY - rect.top };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!img) return;
    e.preventDefault();
    const { x, y, px, py } = pointFromEvent(e);
    const rect = boxRef.current!.getBoundingClientRect();
    const c = crop;
    const edge = 16; // 手柄命中半径（像素）
    const corners: [DragMode, number, number][] = [
      ['nw', c.x * rect.width, c.y * rect.height],
      ['ne', (c.x + c.w) * rect.width, c.y * rect.height],
      ['sw', c.x * rect.width, (c.y + c.h) * rect.height],
      ['se', (c.x + c.w) * rect.width, (c.y + c.h) * rect.height],
    ];
    let mode: DragMode | null = null;
    let best = edge;
    for (const [m, cx, cy] of corners) {
      const d = Math.hypot(px - cx, py - cy);
      if (d <= best) {
        best = d;
        mode = m;
      }
    }
    if (!mode) {
      const inside = x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h;
      mode = inside ? 'move' : 'new';
    }
    dragRef.current = { mode, startX: x, startY: y, startCrop: { ...c } };
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const { x, y } = pointFromEvent(e);
    const s = drag.startCrop;
    if (drag.mode === 'move') {
      setCrop({ x: clamp(s.x + (x - drag.startX), 0, 1 - s.w), y: clamp(s.y + (y - drag.startY), 0, 1 - s.h), w: s.w, h: s.h });
      return;
    }
    if (drag.mode === 'new') {
      const x0 = clamp(drag.startX, 0, 1);
      const y0 = clamp(drag.startY, 0, 1);
      let nx = Math.abs(x - x0);
      let ny = Math.abs(y - y0);
      nx = Math.max(nx, MIN_CROP);
      ny = Math.max(ny, MIN_CROP);
      let left = x >= x0 ? x0 : x0 - nx;
      let top = y >= y0 ? y0 : y0 - ny;
      left = clamp(left, 0, 1 - nx);
      top = clamp(top, 0, 1 - ny);
      nx = Math.min(nx, 1 - left);
      ny = Math.min(ny, 1 - top);
      setCrop({ x: left, y: top, w: nx, h: ny });
      return;
    }
    // 角点缩放
    let left = s.x;
    let top = s.y;
    let right = s.x + s.w;
    let bottom = s.y + s.h;
    if (drag.mode === 'nw' || drag.mode === 'sw') left = clamp(x, 0, right - MIN_CROP);
    if (drag.mode === 'ne' || drag.mode === 'se') right = clamp(x, left + MIN_CROP, 1);
    if (drag.mode === 'nw' || drag.mode === 'ne') top = clamp(y, 0, bottom - MIN_CROP);
    if (drag.mode === 'sw' || drag.mode === 'se') bottom = clamp(y, top + MIN_CROP, 1);
    setCrop({ x: left, y: top, w: right - left, h: bottom - top });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    try {
      (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
    } catch {
      /* 忽略 */
    }
  };

  // 确认：输出处理后的画布与源图
  const confirm = useCallback(() => {
    if (!img || working) return;
    setWorking(true);
    try {
      const cx = Math.round(crop.x * rw);
      const cy = Math.round(crop.y * rh);
      const cwNat = Math.max(1, Math.round(crop.w * rw));
      const chNat = Math.max(1, Math.round(crop.h * rh));
      const s = Math.min(1, MAX_OUT / Math.max(cwNat, chNat));
      const outW = Math.max(1, Math.round(cwNat * s));
      const outH = Math.max(1, Math.round(chNat * s));
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.imageSmoothingQuality = 'high';
      ctx.setTransform(outW / cwNat, 0, 0, outH / chNat, 0, 0);
      ctx.translate(-cx, -cy);
      applyImageTransform(ctx, W, H, rot, flipH, flipV);
      ctx.drawImage(img, 0, 0, W, H);
      const data = ctx.getImageData(0, 0, outW, outH).data;
      const image = buildSourceImage(data, outW, outH);
      onConfirm({ canvas, image, name });
    } catch (e) {
      setError('处理失败：' + (e instanceof Error ? e.message : String(e)));
      setWorking(false);
    }
  }, [img, working, crop, rw, rh, W, H, rot, flipH, flipV, name, onConfirm]);

  // 键盘：Esc 取消，Enter 确认（捕获阶段拦截，避免触发工作台快捷键）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.key === 'Escape') onCancel();
        else confirm();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onCancel, confirm]);

  const cropPxW = Math.round(crop.w * rw);
  const cropPxH = Math.round(crop.h * rh);
  const fullCrop = crop.x === 0 && crop.y === 0 && crop.w === 1 && crop.h === 1;
  const transformed = rot !== 0 || flipH || flipV;

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal preprocess-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="预处理图片">
        <div className="preprocess-head">
          <div>
            <h3 className="modal-title">预处理图片</h3>
            <p className="modal-sub">
              {error ? '' : img ? `原图 ${W} × ${H} 像素 · 输出 ${cropPxW} × ${cropPxH} 像素` : '正在读取图片…'}
            </p>
          </div>
          <button className="icon-btn" onClick={onCancel} aria-label="关闭">
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="preprocess-body">
          {error ? (
            <div className="preprocess-error">
              <Icon name="image" size={26} />
              <p>{error}</p>
              <button className="btn btn-ghost" onClick={onCancel}>
                关闭
              </button>
            </div>
          ) : (
            <>
              <div className="preprocess-stage">
                <div className="preprocess-box" ref={boxRef} style={{ width: pW, height: pH }}>
                  <canvas ref={canvasRef} className="preprocess-canvas" />
                  {img && (
                    <div
                      className="crop-layer"
                      onPointerDown={onPointerDown}
                      onPointerMove={onPointerMove}
                      onPointerUp={onPointerUp}
                      onPointerCancel={onPointerUp}
                      
                    >
                      <div className={`crop-rect ${fullCrop ? '' : 'is-shaded'}`} style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }}>
                        <span className="crop-handle crop-nw" />
                        <span className="crop-handle crop-ne" />
                        <span className="crop-handle crop-sw" />
                        <span className="crop-handle crop-se" />
                        <span className="crop-rule crop-rule-v" style={{ left: '33.33%' }} />
                        <span className="crop-rule crop-rule-v" style={{ left: '66.66%' }} />
                        <span className="crop-rule crop-rule-h" style={{ top: '33.33%' }} />
                        <span className="crop-rule crop-rule-h" style={{ top: '66.66%' }} />
                      </div>
                    </div>
                  )}
                </div>
                <p className="preprocess-tip">框内拖动可移动裁剪区域，拖四角调整大小；在框外拖动可重新框选。</p>
              </div>

              <div className="preprocess-tools">
                <div className="tool-group">
                  <span className="tool-group-label">旋转与翻转</span>
                  <div className="tool-row">
                    <button className="btn btn-ghost btn-sm" onClick={() => rotate(false)} title="逆时针旋转 90°">
                      <Icon name="rotateCcw" size={16} /> 左转 90°
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => rotate(true)} title="顺时针旋转 90°">
                      <Icon name="rotateCw" size={16} /> 右转 90°
                    </button>
                    <button className={`btn btn-ghost btn-sm ${flipH ? 'is-toggled' : ''}`} onClick={flipHorizontal} aria-pressed={flipH} title="水平翻转">
                      <Icon name="flipH" size={16} /> 水平翻转
                    </button>
                    <button className={`btn btn-ghost btn-sm ${flipV ? 'is-toggled' : ''}`} onClick={flipVertical} aria-pressed={flipV} title="垂直翻转">
                      <Icon name="flipV" size={16} /> 垂直翻转
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={reset} disabled={!transformed && fullCrop} title="恢复到原图状态">
                      <Icon name="undo" size={16} /> 重置
                    </button>
                  </div>
                </div>
                <div className="tool-group">
                  <span className="tool-group-label">裁剪比例</span>
                  <div className="tool-row">
                    {RATIOS.map((r) => (
                      <button key={r.label} className={`chip-btn ${ratio === r.value ? 'is-active' : ''}`} onClick={() => applyRatio(r.value)} disabled={!img}>
                        {r.label}
                      </button>
                    ))}
                    <button className="chip-btn" onClick={() => { setRatio(null); setCrop({ x: 0, y: 0, w: 1, h: 1 }); }} disabled={!img || fullCrop} title="恢复为整张图">
                      全图
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="preprocess-foot">
          <button className="btn btn-ghost" onClick={onCancel}>
            取消
          </button>
          <button className="btn btn-primary" onClick={confirm} disabled={!img || !!error || working}>
            <Icon name="sparkle" size={17} /> {working ? '正在处理…' : transformed || !fullCrop ? '用处理后的图生成图纸' : '用这张图生成图纸'}
          </button>
        </div>
      </div>
    </div>
  );
}
