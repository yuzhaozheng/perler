import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useApp, type Selection } from '../store/app';
import { EMPTY, paletteOfDoc } from '../engine/pattern';
import { drawBeadGrid, type BeadStyle } from '../engine/export';
import { Icon } from './Icon';

export interface CanvasApi {
  fit: () => void;
  zoomBy: (delta: number) => void;
  setZoom: (size: number) => void;
}

interface Props {
  apiRef: React.MutableRefObject<CanvasApi | null>;
  onZoomChange?: (cellSize: number) => void;
}

type Drag =
  | { mode: 'pencil' | 'eraser'; lastX: number; lastY: number }
  | { mode: 'line' | 'rect'; startX: number; startY: number; lastX: number; lastY: number; before: Int32Array }
  | { mode: 'select'; startX: number; startY: number; lastX: number; lastY: number; moved: boolean }
  | { mode: 'move'; startX: number; startY: number; orig: Int32Array; baseSel: Selection; moved: boolean }
  | { mode: 'pan'; clientX: number; clientY: number; scrollLeft: number; scrollTop: number };

const MIN_CELL = 5;
const MAX_CELL = 72;

export default function PatternCanvas({ apiRef, onZoomChange }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const doc = useApp((s) => s.doc);
  const view = useApp((s) => s.view);
  const tool = useApp((s) => s.tool);
  const colorIndex = useApp((s) => s.colorIndex);
  const selection = useApp((s) => s.selection);
  const clipboard = useApp((s) => s.clipboard);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [preview, setPreview] = useState<Int32Array | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const [panning, setPanning] = useState(false);
  const dragRef = useRef<Drag | null>(null);
  const previewRef = useRef<Int32Array | null>(null);
  previewRef.current = preview;

  const palette = paletteOfDoc(doc);
  const { cols, rows, cells } = doc;
  const shownCells = preview ?? cells;
  const cell = view.cellSize;

  const cellFromEvent = useCallback(
    (e: { clientX: number; clientY: number }) => {
      const rect = canvasRef.current!.getBoundingClientRect();
      const x = Math.floor((e.clientX - rect.left) / cell);
      const y = Math.floor((e.clientY - rect.top) / cell);
      return { x, y, inside: x >= 0 && y >= 0 && x < cols && y < rows };
    },
    [cols, rows, cell],
  );

  // ---------- 绘制 ----------
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cols * cell;
    const H = rows * cell;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const style: BeadStyle = {
      kind: view.beadStyle,
      showCode: view.showCode,
      showGrid: view.showGrid,
      gridEvery: view.gridEvery,
      showCoords: false,
      background: '',
    };
    drawBeadGrid(ctx, shownCells, cols, rows, palette, cell, 0, 0, style, 1);

    // 悬停预览
    const showHover = hover && !dragRef.current && tool !== 'select' && tool !== 'bgpick' && !clipboard;
    if (hover && showHover) {
      const hx = hover.x * cell;
      const hy = hover.y * cell;
      ctx.save();
      if ((tool === 'pencil' || tool === 'bucket') && palette.colors[colorIndex]) {
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = palette.colors[colorIndex].hex;
        ctx.beginPath();
        ctx.arc(hx + cell / 2, hy + cell / 2, cell * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = '#E0632F';
      ctx.lineWidth = 2;
      const inset = Math.min(2, cell * 0.1);
      ctx.strokeRect(hx + inset / 2, hy + inset / 2, cell - inset, cell - inset);
      ctx.restore();
    }

    // 选区
    if (selection) {
      const sx = selection.x * cell;
      const sy = selection.y * cell;
      const sw = selection.w * cell;
      const sh = selection.h * cell;
      ctx.save();
      ctx.fillStyle = 'rgba(42,29,23,0.20)';
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.rect(sx, sy, sw, sh);
      ctx.fill('evenodd');
      ctx.strokeStyle = '#E0632F';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 4]);
      ctx.strokeRect(sx + 1.5, sy + 1.5, sw - 3, sh - 3);
      ctx.setLineDash([]);
      ctx.fillStyle = '#FFFDF7';
      for (const [px, py] of [
        [sx, sy],
        [sx + sw, sy],
        [sx, sy + sh],
        [sx + sw, sy + sh],
      ]) {
        ctx.beginPath();
        ctx.arc(px, py, Math.min(5, cell * 0.25), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#E0632F';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 剪贴板放置预览
    if (clipboard && tool !== 'select' && hover) {
      ctx.save();
      for (let j = 0; j < clipboard.h; j++) {
        for (let i = 0; i < clipboard.w; i++) {
          const c = clipboard.cells[j * clipboard.w + i];
          if (c < 0) continue;
          const tx = hover.x + i;
          const ty = hover.y + j;
          if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) continue;
          ctx.globalAlpha = 0.68;
          ctx.fillStyle = clipboard.colors[c] ?? '#000';
          ctx.beginPath();
          ctx.arc((tx + 0.5) * cell, (ty + 0.5) * cell, cell * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#E0632F';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(hover.x * cell + 1, hover.y * cell + 1, clipboard.w * cell - 2, clipboard.h * cell - 2);
      ctx.setLineDash([]);
      ctx.restore();
    }
  }, [shownCells, cols, rows, palette, cell, view.showCode, view.showGrid, view.gridEvery, view.beadStyle, hover, selection, clipboard, tool, colorIndex]);

  // ---------- 缩放 / 适配 ----------
  const fit = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    // 画布之外的开销：stage 内边距 34×2 + 纸卡内边距 16×2 + 纸卡描边 2 + 坐标栏（左 30 / 上 22）+ 底部 HUD 余量
    const chromeX = 68 + 32 + 2 + 30 + 12;
    const chromeY = 68 + 32 + 2 + 22 + 34;
    const size = Math.floor(Math.min((el.clientWidth - chromeX) / cols, (el.clientHeight - chromeY) / rows));
    const next = Math.max(MIN_CELL, Math.min(46, size));
    useApp.getState().setView({ cellSize: next });
    // 尺寸变化后把滚动位置归零，避免残留偏移把画布推出可视区
    el.scrollLeft = 0;
    el.scrollTop = 0;
    onZoomChange?.(next);  }, [cols, rows, onZoomChange]);

  useEffect(() => {
    apiRef.current = {
      fit,
      zoomBy: (delta: number) => {
        const cur = useApp.getState().view.cellSize;
        const next = Math.max(MIN_CELL, Math.min(MAX_CELL, Math.round(cur * (delta > 0 ? 1.18 : 1 / 1.18))));
        useApp.getState().setView({ cellSize: next });
      },
      setZoom: (size: number) => useApp.getState().setView({ cellSize: Math.max(MIN_CELL, Math.min(MAX_CELL, size)) }),
    };
  }, [apiRef, fit]);

  // 画布尺寸变化时重新适配
  const dimsKey = `${cols}x${rows}`;
  useEffect(() => {
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dimsKey]);

  // Ctrl/⌘ + 滚轮缩放
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        apiRef.current?.zoomBy(e.deltaY < 0 ? 1 : -1);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [apiRef]);

  // 空格键平移
  useEffect(() => {
    const isTyping = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTyping(e.target)) {
        e.preventDefault();
        setSpaceDown(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // ---------- 连线 / 矩形 ----------
  const linePoints = (x0: number, y0: number, x1: number, y1: number): number[] => {
    const pts: number[] = [];
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let x = x0;
    let y = y0;
    for (;;) {
      pts.push(y * cols + x);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x += sx;
      }
      if (e2 < dx) {
        err += dx;
        y += sy;
      }
    }
    return pts;
  };

  const rectPoints = (x0: number, y0: number, x1: number, y1: number): number[] => {
    const xa = Math.min(x0, x1);
    const xb = Math.max(x0, x1);
    const ya = Math.min(y0, y1);
    const yb = Math.max(y0, y1);
    const pts: number[] = [];
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        if (x === xa || x === xb || y === ya || y === yb) pts.push(y * cols + x);
      }
    }
    return pts;
  };

  // ---------- 指针事件 ----------
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = useApp.getState();
    if (e.button === 1 || e.button === 2 || (e.button === 0 && spaceDown)) {
      const el = scrollRef.current!;
      dragRef.current = { mode: 'pan', clientX: e.clientX, clientY: e.clientY, scrollLeft: el.scrollLeft, scrollTop: el.scrollTop };
      canvasRef.current?.setPointerCapture(e.pointerId);
      setPanning(true);
      return;
    }
    if (e.button !== 0) return;
    const { x, y, inside } = cellFromEvent(e);

    // 剪贴板放置：点击任意格放置（Shift 连续粘贴）
    if (clipboard && tool !== 'select') {
      if (inside) {
        const keep = e.shiftKey;
        st.pasteAt(x, y);
        if (!keep) st.cancelClipboard();
      }
      return;
    }

    if (tool === 'picker') {
      if (inside) {
        const c = cells[y * cols + x];
        if (c >= 0) {
          st.setColorIndex(c);
          st.setTool('pencil');
        }
      }
      return;
    }

    if (tool === 'bgpick') {
      if (inside) {
        const c = cells[y * cols + x];
        if (c >= 0) {
          const hex = palette.colors[c].hex;
          const list = st.opts.bgColors.includes(hex) ? st.opts.bgColors : [...st.opts.bgColors, hex];
          st.updateOptions({ removeBackground: true, bgColors: list });
          st.toast(`已把 ${palette.colors[c].code} 设为要去掉的背景色`, 'ok');
        } else {
          st.toast('这一格是空的，请点有颜色的格子', 'info');
        }
      }
      return;
    }

    if (tool === 'bucket') {
      if (inside) st.floodFill(x, y, colorIndex);
      return;
    }

    if (tool === 'select') {
      const inSel = selection && inside && x >= selection.x && x < selection.x + selection.w && y >= selection.y && y < selection.y + selection.h;
      if (inSel && selection) {
        // 抬起选区内容：底图挖空，拖动时从 orig 取色
        const lifted = cells.slice();
        for (let j = 0; j < selection.h; j++) {
          for (let i = 0; i < selection.w; i++) {
            const tx = selection.x + i;
            const ty = selection.y + j;
            if (tx >= 0 && ty >= 0 && tx < cols && ty < rows) lifted[ty * cols + tx] = EMPTY;
          }
        }
        st.liftSelection();
        st.setCellsLive(lifted, selection);
        dragRef.current = { mode: 'move', startX: x, startY: y, orig: cells, baseSel: { ...selection }, moved: false };
      } else {
        if (selection) st.setSelection(null);
        dragRef.current = { mode: 'select', startX: x, startY: y, lastX: x, lastY: y, moved: false };
        st.setSelection({ x: Math.max(0, Math.min(cols - 1, x)), y: Math.max(0, Math.min(rows - 1, y)), w: 1, h: 1 });
      }
      canvasRef.current?.setPointerCapture(e.pointerId);
      return;
    }

    if (!inside) return;

    if (tool === 'pencil' || tool === 'eraser') {
      st.beginPaint();
      dragRef.current = { mode: tool, lastX: x, lastY: y };
      st.paintCells([y * cols + x], tool === 'eraser' ? EMPTY : colorIndex);
      canvasRef.current?.setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'line' || tool === 'rect') {
      if (!inside) return;
      dragRef.current = { mode: tool, startX: x, startY: y, lastX: x, lastY: y, before: cells };
      const base = cells.slice();
      base[y * cols + x] = colorIndex;
      setPreview(base);
      canvasRef.current?.setPointerCapture(e.pointerId);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const { x, y, inside } = cellFromEvent(e);
    if (!drag) {
      setHover(inside ? { x, y } : null);
      return;
    }
    if (drag.mode === 'pan') {
      const el = scrollRef.current!;
      el.scrollLeft = drag.scrollLeft - (e.clientX - drag.clientX);
      el.scrollTop = drag.scrollTop - (e.clientY - drag.clientY);
      return;
    }
    const cx = Math.max(0, Math.min(cols - 1, x));
    const cy = Math.max(0, Math.min(rows - 1, y));
    const st = useApp.getState();

    if (drag.mode === 'pencil' || drag.mode === 'eraser') {
      setHover({ x: cx, y: cy });
      if (cx === drag.lastX && cy === drag.lastY) return;
      const pts = linePoints(drag.lastX, drag.lastY, cx, cy);
      drag.lastX = cx;
      drag.lastY = cy;
      st.paintCells(pts, drag.mode === 'eraser' ? EMPTY : colorIndex);
      return;
    }

    if (drag.mode === 'line' || drag.mode === 'rect') {
      if (cx === drag.lastX && cy === drag.lastY) return;
      drag.lastX = cx;
      drag.lastY = cy;
      const base = drag.before.slice();
      const pts = drag.mode === 'line' ? linePoints(drag.startX, drag.startY, cx, cy) : rectPoints(drag.startX, drag.startY, cx, cy);
      for (const p of pts) base[p] = colorIndex;
      setPreview(base);
      return;
    }

    if (drag.mode === 'select') {
      drag.lastX = cx;
      drag.lastY = cy;
      drag.moved = drag.moved || cx !== drag.startX || cy !== drag.startY;
      st.setSelection({
        x: Math.min(drag.startX, cx),
        y: Math.min(drag.startY, cy),
        w: Math.abs(cx - drag.startX) + 1,
        h: Math.abs(cy - drag.startY) + 1,
      });
      return;
    }

    if (drag.mode === 'move') {
      const dx = cx - drag.startX;
      const dy = cy - drag.startY;
      if (dx === 0 && dy === 0 && !drag.moved) return;
      if (!drag.moved) {
        drag.moved = true;
      }
      const sel = drag.baseSel;
      const base = new Int32Array(cells.length).fill(EMPTY);
      // 底图：当前 doc 的 cells 是“挖空后的”，非选区部分保持不变——但 cells 是按下时的挖空图
      // 为避免水平回拖时旧位置残留，这里从 orig 重建：选区外保持按下时的图片？不对：
      // 用按下时的 orig 作为底，挖掉选区，再把内容放到新位置
      base.set(drag.orig);
      for (let j = 0; j < sel.h; j++) {
        for (let i = 0; i < sel.w; i++) {
          const sx = sel.x + i;
          const sy = sel.y + j;
          if (sx >= cols || sy >= rows) continue;
          base[sy * cols + sx] = EMPTY;
        }
      }
      for (let j = 0; j < sel.h; j++) {
        for (let i = 0; i < sel.w; i++) {
          const sx = sel.x + i;
          const sy = sel.y + j;
          if (sx >= cols || sy >= rows) continue;
          const tx = sx + dx;
          const ty = sy + dy;
          if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) continue;
          base[ty * cols + tx] = drag.orig[sy * cols + sx];
        }
      }
      st.setCellsLive(base, { x: Math.max(0, Math.min(cols - 1, sel.x + dx)), y: Math.max(0, Math.min(rows - 1, sel.y + dy)), w: sel.w, h: sel.h });
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* 忽略：指针可能已释放 */
    }
    setPanning(false);
    if (!drag) return;
    const st = useApp.getState();
    if (drag.mode === 'line' || drag.mode === 'rect') {
      const pv = previewRef.current;
      if (pv) st.commitCells(pv, false);
      setPreview(null);
      return;
    }
    if (drag.mode === 'select') {
      // 单击（没有拖动）→ 取消选区
      if (!drag.moved) st.setSelection(null);
      return;
    }
    if (drag.mode === 'move') {
      if (!drag.moved) {
        // 没动过：还原成按下前的状态（内容回到原位，选区不变），并撤销那条历史
        const sel = drag.baseSel;
        const restored = drag.orig.slice();
        st.setCellsLive(restored, sel);
        st.popLastHistory();
      }
    }
  };

  const panningOrSpace = panning;
  const inSelection = selection && hover && hover.x >= selection.x && hover.x < selection.x + selection.w && hover.y >= selection.y && hover.y < selection.y + selection.h;
  const cursor = panningOrSpace
    ? 'grabbing'
    : spaceDown
      ? 'grab'
      : tool === 'select'
        ? inSelection
          ? 'move'
          : 'crosshair'
        : tool === 'picker' || tool === 'bgpick'
          ? 'copy'
          : 'crosshair';

  return (
    <div className="canvas-area">
      <div className={`canvas-scroll ${spaceDown ? 'is-space' : ''}`} ref={scrollRef}>
        <div className="canvas-stage">
          <div className="canvas-paper">
            <div className="canvas-coords">
              {view.showCoords && (
                <CoordAxis cols={cols} rows={rows} cell={cell} every={view.gridEvery} />
              )}
              <canvas
                ref={canvasRef}
                className="pattern-canvas"
                style={{ cursor }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onPointerLeave={() => setHover(null)}
                onContextMenu={(e) => e.preventDefault()}
              />
            </div>
          </div>
        </div>
      </div>
      <div className="canvas-hud">
        <span className="hud-pill">
          {cols} × {rows} 格
        </span>
        {hover ? (
          <span className="hud-pill hud-pos">
            {hover.x + 1} 列 · {hover.y + 1} 行
            {(() => {
              const c = cells[hover.y * cols + hover.x];
              return c >= 0 ? ` · ${palette.colors[c].code}` : ' · 空';
            })()}
          </span>
        ) : null}
        {clipboard && tool !== 'select' && (
          <span className="hud-pill hud-clip">
            <Icon name="copy" size={13} /> 点击放置 · 按住 Shift 连续粘贴 · Esc 取消
          </span>
        )}
        {tool === 'bgpick' && (
          <span className="hud-pill hud-clip">点一下要去掉的背景颜色</span>
        )}
      </div>
    </div>
  );
}

/** 画布外侧的行列坐标（与 canvas 的格子对齐） */
function CoordAxis({ cols, rows, cell, every }: { cols: number; rows: number; cell: number; every: number }) {
  const step = Math.max(1, every);
  const fs = Math.max(8, Math.min(12, cell * 0.4));
  const gutter = Math.max(20, Math.min(30, cell * 0.8));
  return (
    <>
      <div className="coord-top" style={{ marginLeft: gutter, width: cols * cell, gap: step * cell }} aria-hidden="true">
        {Array.from({ length: Math.ceil(cols / step) }, (_, i) => (
          <span key={i} style={{ width: step * cell, fontSize: fs }}>
            {i * step + 1}
          </span>
        ))}
      </div>
      <div className="coord-left" style={{ top: gutter, height: rows * cell }} aria-hidden="true">
        {Array.from({ length: Math.ceil(rows / step) }, (_, i) => (
          <span key={i} style={{ height: step * cell, fontSize: fs }}>
            {i * step + 1}
          </span>
        ))}
      </div>
      <span className="coord-corner" style={{ width: gutter, height: gutter }} />
    </>
  );
}
