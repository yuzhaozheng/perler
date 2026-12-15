import { beforeEach, describe, expect, it } from 'vitest';
import { useApp } from './app';

function fakeSource(w = 64, h = 64): HTMLCanvasElement {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const inSq = x >= 16 && x < 48 && y >= 16 && y < 48;
      rgba[i] = inSq ? 230 : 250;
      rgba[i + 1] = inSq ? 40 : 250;
      rgba[i + 2] = inSq ? 50 : 250;
      rgba[i + 3] = 255;
    }
  return { width: w, height: h, getContext: () => ({ getImageData: () => ({ data: rgba }) }) } as unknown as HTMLCanvasElement;
}

describe('工作台流程', () => {
  beforeEach(() => {
    useApp.setState({ past: [], future: [], clipboard: null, selection: null });
    useApp.getState().newBlank(16, 16, 'mard');
  });

  it('上传图片后自动生成并可按参数重生成', () => {
    const st = useApp.getState();
    st.setSource(fakeSource(), 'test');
    let s = useApp.getState();
    expect(s.doc.cols).toBe(48);
    expect(s.doc.rows).toBe(48);
    expect(s.source?.name).toBe('test');
    const total = (s.doc.cells as Int32Array).filter((c) => c >= 0).length;
    expect(total).toBeGreaterThan(48 * 48 * 0.4);

    // 抠背景
    useApp.getState().updateOptions({ removeBackground: true, bgTolerance: 8 });
    s = useApp.getState();
    const corners = [0, s.doc.cols - 1, (s.doc.rows - 1) * s.doc.cols, s.doc.cells.length - 1].map((i) => s.doc.cells[i]);
    expect(corners.every((c) => c === -1)).toBe(true);

    // 手动编辑后调参不自动覆盖，需 regenerate
    useApp.getState().paintCells([s.doc.cols * 2 + 2], 5);
    useApp.setState({ manualEdits: true });
    const before = useApp.getState().doc.cells[s.doc.cols * 2 + 2];
    useApp.getState().updateOptions({ saturation: 150 });
    expect(useApp.getState().staleOptions).toBe(true);
    expect(useApp.getState().doc.cells[s.doc.cols * 2 + 2]).toBe(before);
    useApp.getState().regenerate();
    expect(useApp.getState().staleOptions).toBe(false);
  });

  it('撤销/重做覆盖绘制与画布操作', () => {
    const st = useApp.getState();
    st.floodFill(3, 3, 2);
    expect((useApp.getState().doc.cells as Int32Array).every((c) => c === 2)).toBe(true);
    useApp.getState().undo();
    expect((useApp.getState().doc.cells as Int32Array).every((c) => c === -1)).toBe(true);
    useApp.getState().redo();
    expect((useApp.getState().doc.cells as Int32Array).every((c) => c === 2)).toBe(true);
    useApp.getState().rotateCanvas(true);
    useApp.getState().mirrorCanvas(true);
    useApp.getState().trimCanvas();
    expect(useApp.getState().doc.cols).toBe(16);
    useApp.getState().undo();
    useApp.getState().undo();
    useApp.getState().undo();
    expect((useApp.getState().doc.cells as Int32Array).every((c) => c === -1)).toBe(true);
  });

  it('选区复制粘贴与删除', () => {
    const st = useApp.getState();
    st.commitCells(new Int32Array(256).fill(-1));
    useApp.getState().commitCells(new Int32Array(256).map((_, i) => (i === 17 ? 7 : -1)) as unknown as Int32Array);
    // 直接在 cells 里画一个 L 形
    const cells = new Int32Array(256).fill(-1);
    cells[1 * 16 + 1] = 10;
    cells[1 * 16 + 2] = 11;
    cells[2 * 16 + 1] = 12;
    useApp.getState().commitCells(cells);
    useApp.getState().setSelection({ x: 1, y: 1, w: 2, h: 2 });
    useApp.getState().copySelection();
    useApp.getState().pasteAt(8, 8);
    const c = useApp.getState().doc.cells;
    expect(c[8 * 16 + 8]).toBe(10);
    expect(c[8 * 16 + 9]).toBe(11);
    expect(c[9 * 16 + 8]).toBe(12);
    expect(c[9 * 16 + 9]).toBe(-1);
    useApp.getState().setSelection({ x: 8, y: 8, w: 2, h: 2 });
    useApp.getState().deleteSelection();
    expect(useApp.getState().doc.cells[8 * 16 + 8]).toBe(-1);
  });

  it('更换色板：按最近色映射并保留自定义色', () => {
    const cells = new Int32Array(256).fill(-1);
    cells[0] = 4;
    useApp.getState().commitCells(cells);
    useApp.getState().changePalette('hama');
    const s = useApp.getState();
    expect(s.doc.paletteId).toBe('hama');
    expect(s.doc.cells[0]).toBeGreaterThanOrEqual(0);
    expect(s.doc.cells[0]).toBeLessThan(92);
    // 自定义色
    const idx = useApp.getState().addCustomColor('#123456', '测试');
    useApp.getState().paintCells([1], idx);
    expect(useApp.getState().doc.cells[1]).toBe(idx);
    const idx2 = useApp.getState().addCustomColor('#654321', '测试2');
    useApp.getState().paintCells([2], idx2);
    useApp.getState().removeCustomColor(idx);
    const s2 = useApp.getState();
    // 第一个自定义色的格子变成内置色；第二个前移一位
    expect(s2.doc.cells[1]).toBeLessThan(92);
    expect(s2.doc.customColors.length).toBe(1);
    expect(s2.doc.customColors[0].index).toBe(92);
    expect(s2.doc.cells[2]).toBe(92);
  });

  it('工程文件保存与载入往返', () => {
    const cells = new Int32Array(256).fill(-1);
    cells[5] = 3;
    useApp.getState().commitCells(cells);
    useApp.getState().setDocName('往返测试');
    const text = useApp.getState().saveProjectFile();
    const err = useApp.getState().loadProjectJson(JSON.parse(text));
    expect(err).toBeNull();
    expect(useApp.getState().doc.name).toBe('往返测试');
    expect(useApp.getState().doc.cells[5]).toBe(3);
    expect(useApp.getState().loadProjectJson({ bad: true })).toBeTruthy();
  });
});
