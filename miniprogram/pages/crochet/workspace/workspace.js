const Engine = require('../../../lib/engine.js');
const C = Engine.crochet;
const P = Engine.pindou;
const store = require('../../../utils/crochet-store');
const render = require('../../../utils/crochet-render');
const canvasUtil = require('../../../utils/canvas');
const files = require('../../../utils/files');
const sheet = require('../../../utils/crochet-sheet');
const session = require('../../../utils/session');
const nav = require('../../../utils/nav');

function shortSym(def) {
  return def.symbol.length > 2 ? def.symbol.slice(0, 2) : def.symbol;
}

const ATTACH_PLACES = [
  { value: 'top', label: '顶部（坐在上面）' },
  { value: 'bottom', label: '底部（挂在下面）' },
  { value: 'front', label: '正面' },
  { value: 'back', label: '背面' },
  { value: 'side-l', label: '左侧' },
  { value: 'side-r', label: '右侧' },
  { value: 'cover', label: '套在外面（帽子/外罩）' },
];

function clampEl(v) {
  return Math.max(-85, Math.min(85, v));
}

Page({
  data: {
    docTitle: '',
    statsText: '',
    statBadge: '',
    statClass: 'ok',
    tab: 'edit',
    parts: [],
    partIndex: 0,
    partName: '',
    text: '',
    textCursor: -1,
    textFocus: false,
    textPlaceholder: '例如：\nR1: 6X (6)\nR2: 6V (12)\nR3: (X, V)*6 (18)',
    flatMode: false,
    flatFrom: 1,
    colors: [],
    hook: '',
    yarnSpec: '',
    notes: '',
    attachText: '',
    attaches: [],
    attachParentName: '',
    attachParentIndex: 0,
    attachPlaceIndex: 0,
    attachPlaceLabel: '顶部（坐在上面）',
    attachDraft: { toPartId: '', toRound: 1, place: 'top', dx: '', dy: '', dz: '' },
    attachDraftParentName: '',
    attachPlaces: ATTACH_PLACES,
    parentOptions: [],
    roundAttaches: [],
    exportOpen: false,
    exportCssW: 0,
    exportCssH: 0,
    exportLoading: false,
    savingPng: false,
    diagnostics: [],
    diagBadge: '✓ 图解无误',
    diagClass: 'ok',
    rounds: [],
    viewPresets: [],
    viewPreset: 'front-right',
    previewMeta: '',
    roundN: 0,
    roundTotal: 0,
    roundFlat: false,
    roundRaw: '',
    hasPrevRound: false,
    hasNextRound: false,
    roundChips: [],
    stitches: [],
    legend: [],
    selected: null,
    detail: null,
    practice: { has: false },
    card: null,
    guides: [],
    guideOpen: false,
    checkpoint: null,
    moreOpen: false,
  },

  onLoad() {
    const sess = session.guard();
    if (!sess) return;
    store.ensure();
    this.editView = { az: 45, el: 12, zoom: 1 };
    this.practiceView = { az: 45, el: 12, zoom: 1 };
    this.lastPracticeRound = -1;
    this.autoCardShown = -1;
    this.setData({
      viewPresets: store.VIEW_PRESETS.map((p) => ({ id: p.id, label: p.label })),
      guides: [C.START_GUIDES['magic-ring'], C.START_GUIDES['chain-start'], C.START_GUIDES['chain-turn']],
    });
  },

  onShow() {
    const sess = session.guard();
    if (!sess) return;
    store.ensure();
    if (store.state.pendingOpenEdit) {
      store.state.pendingOpenEdit = false;
      this.activeCanvas = null;
      this.setData({ tab: 'edit' });
    }
    this.syncText();
    this.refreshHeader();
    this.refreshTabData();
    if (this.data.tab !== 'edit') {
      wx.nextTick(() => this.setupActiveCanvas());
    }
  },

  onHide() {
    store.persist();
  },

  onUnload() {
    store.persist();
  },

  toast(text) {
    wx.showToast({ title: String(text).slice(0, 20), icon: 'none', duration: 1800 });
  },

  noop() {},

  // ---------- 数据刷新 ----------

  syncText() {
    const doc = store.ensure();
    const pi = Math.min(store.state.partIndex, doc.parts.length - 1);
    const part = doc.parts[pi];
    const text = part ? part.text : '';
    this.data.text = text;
    this.setData({ text });
  },

  refreshHeader() {
    const doc = store.ensure();
    const analyses = store.getAnalyses(doc);
    const stats = C.computeDocStats(doc, analyses);
    const pi = Math.min(store.state.partIndex, doc.parts.length - 1);
    let badge = '✓ 图解无误';
    let cls = 'ok';
    if (stats.errors > 0) {
      badge = `${stats.errors} 处错误`;
      cls = 'err';
    } else if (stats.warns > 0) {
      badge = `${stats.warns} 条提醒`;
      cls = 'warn';
    }
    const part = doc.parts[pi];
    const analysis = store.getPartAnalysis(doc, pi);
    const parsed = analysis.parsed;
    this.setData({
      docTitle: doc.title,
      statsText: `${stats.rounds} 圈 · ${stats.stitches} 针`,
      statBadge: badge,
      statClass: cls,
      parts: doc.parts.map((p, i) => ({ id: p.id, name: p.name || `部件${i + 1}` })),
      partIndex: pi,
      partName: (part && part.name) || `部件${pi + 1}`,
      flatMode: part && part.flatFrom !== null && part.flatFrom !== undefined,
      flatFrom: (part && part.flatFrom) || 1,
      colors: (doc.colors || []).map((c) => ({ name: c.name, hex: c.hex })),
      hook: doc.hook || '',
      yarnSpec: doc.yarnSpec || '',
      notes: doc.notes || '',
      diagBadge: badge,
      diagClass: cls,
      diagnostics: parsed.diagnostics.map((d, idx) => ({ id: idx, line: d.line, message: d.message, severity: d.severity })),
      rounds: parsed.rounds.map((r) => ({ n: r.n, total: r.total, flat: r.flat, raw: r.raw })),
    });
    this.refreshAttachEditor();
  },

  // ---------- 缝合摆位编辑 ----------

  refreshAttachEditor() {
    const doc = store.ensure();
    const pi = Math.min(store.state.partIndex, doc.parts.length - 1);
    const part = doc.parts[pi];
    if (!part) return;
    const cur = (doc.attaches || []).find((a) => a.partId === part.id);
    const parentOptions = doc.parts.map((p, i) => ({ id: p.id, name: p.name || '部件' + (i + 1), index: i }));
    const other = parentOptions.filter((p) => p.id !== part.id);
    const draftParentId = cur ? cur.toPartId : (other[0] && other[0].id) || '';
    const draftParentName = (parentOptions.find((p) => p.id === draftParentId) || {}).name || '—';
    const place = cur ? cur.place : 'top';
    const placeIndex = Math.max(0, ATTACH_PLACES.findIndex((p) => p.value === place));
    let attachText = '';
    if (cur) {
      const parentName = (parentOptions.find((p) => p.id === cur.toPartId) || {}).name || '';
      attachText = '缝在「' + parentName + '」第 ' + cur.toRound + ' 圈';
    }
    this.setData({
      attaches: (doc.attaches || []).filter((a) => a.partId === part.id),
      parentOptions: parentOptions.filter((p) => p.id !== part.id).map((p) => ({ id: p.id, name: p.name, index: p.index })),
      attachText,
      attachParentName: draftParentName,
      attachParentIndex: Math.max(0, other.findIndex((p) => p.id === draftParentId)),
      attachPlaceIndex: placeIndex,
      attachPlaceLabel: ATTACH_PLACES[placeIndex].label,
      attachDraft: {
        toPartId: draftParentId,
        toRound: cur ? cur.toRound : 1,
        place,
        dx: cur && cur.dx != null ? String(cur.dx) : '',
        dy: cur && cur.dy != null ? String(cur.dy) : '',
        dz: cur && cur.dz != null ? String(cur.dz) : '',
      },
      attachDraftParentName: draftParentName,
    });
  },

  refreshTabData() {
    if (this.data.tab === 'preview') this.refreshPreview();
    else if (this.data.tab === 'practice') this.refreshPractice();
  },

  refreshPreview() {
    const st = store.state;
    const doc = store.ensure();
    const analysis = store.getPartAnalysis(doc, st.partIndex);
    const parsed = analysis.parsed;
    const rounds = parsed.rounds;
    if (!rounds.length) {
      this.setData({
        previewMeta: `${analysis.part.name} · 0 圈`,
        roundN: 0,
        roundTotal: 0,
        roundFlat: false,
        roundRaw: '',
        hasPrevRound: false,
        hasNextRound: false,
        roundChips: [],
        stitches: [],
        legend: [],
        selected: null,
        detail: null,
        roundAttaches: [],
      });
      return;
    }
    let r = parsed.byRound[st.round];
    if (!r) {
      r = rounds[0];
      st.round = r.n;
      st.selected = null;
    }
    if (st.selected !== null && (st.selected < 0 || st.selected >= r.stitches.length)) {
      st.selected = null;
    }
    // 选中针在上一圈的来源针（被吃进的针）
    const sourceSet = new Set();
    const prevRound = parsed.byRound[r.n - 1];
    if (st.selected !== null && prevRound) {
      const selStitch = r.stitches[st.selected];
      if (selStitch && selStitch.targetStart >= 0) {
        for (let k = selStitch.targetStart; k <= selStitch.targetEnd; k++) sourceSet.add(k);
      }
    }
    const isPrevRoundSelected = prevRound && parsed.byRound[r.n + 1] && st.selected !== null;
    const stitches = r.stitches.map((s, i) => {
      const def = C.STITCHES[s.key];
      const ink = P.contrastInk(def.color);
      return {
        i,
        i1: i + 1,
        key: s.key,
        symbol: shortSym(def),
        color: def.color,
        ink,
        source: sourceSet.has(i),
        style: `background:${def.color};color:${ink}`,
      };
    });
    const legend = C.roundLegend(r).map((l) => {
      const def = C.STITCHES[l.key];
      const ink = P.contrastInk(def.color);
      return { key: l.key, symbol: shortSym(def), zh: def.zh, count: l.count, color: def.color, ink, style: `background:${def.color};color:${ink}` };
    });
    let detail = null;
    if (st.selected !== null) {
      const s = r.stitches[st.selected];
      const step = {
        stepIndex: 0,
        round: r.n,
        index: st.selected,
        key: s.key,
        color: s.color,
        colorName: s.colorName,
        targetStart: s.targetStart,
        targetEnd: s.targetEnd,
        sourceRound: s.targetStart >= 0 ? r.n - 1 : null,
        sourceLabel: s.sourceLabel,
        repeat: s.repeat,
        roundTotal: r.total,
        isRoundStart: st.selected === 0,
        isRoundEnd: st.selected === r.total - 1,
        isNewStitch: false,
        flat: r.flat,
      };
      const desc = C.describeStep(step);
      const cm = doc.colors.find((c) => String(c.hex).toLowerCase() === String(s.color).toLowerCase());
      detail = {
        idx: st.selected + 1,
        key: s.key,
        title: desc.title,
        lines: desc.lines,
        sourceLabel: s.sourceLabel || (r.n === 1 ? '起针' : '—'),
        repeatText: s.repeat ? `重复段：第 ${s.repeat.index} 组 / 共 ${s.repeat.total} 组` : '',
        colorName: (cm && cm.name) || s.colorName || '',
        colorHex: s.color,
      };
    }
    const joins = (doc.attaches || []).filter((a) => a.toPartId === analysis.part.id && a.toRound === r.n);
    const roundAttaches = joins.map((a) => {
      const idx = doc.parts.findIndex((p) => p.id === a.partId);
      const name = doc.parts[idx] ? doc.parts[idx].name : a.partId;
      return { partId: a.partId, partIndex: idx, text: name + ' 缝在' + (r.n === 1 ? '顶部' : '第 ' + r.n + ' 圈') + '的' + C.placeLabel(a.place) };
    });
    const maxStitch = Math.max.apply(null, rounds.map((x) => x.total).concat([0]));
    this.setData({
      previewMeta: `${analysis.part.name} · ${rounds.length} 圈 · 最大 ${maxStitch} 针`,
      roundN: r.n,
      roundTotal: r.total,
      roundFlat: r.flat,
      roundRaw: r.raw,
      hasPrevRound: !!parsed.byRound[r.n - 1],
      hasNextRound: !!parsed.byRound[r.n + 1],
      roundChips: rounds.map((x) => ({ n: x.n, total: x.total })),
      stitches,
      legend,
      selected: st.selected,
      detail,
      roundAttaches,
    });
  },

  refreshPractice() {
    const st = store.state;
    const doc = store.ensure();
    const analysis = store.getPartAnalysis(doc, st.partIndex);
    const steps = store.getSteps(analysis);
    if (!steps.length) {
      this.setData({ practice: { has: false } });
      return;
    }
    const parsed = analysis.parsed;
    const idx = Math.max(0, Math.min(st.stepIndex, steps.length - 1));
    st.stepIndex = idx;
    const step = steps[idx];
    st.round = step.round;
    st.selected = step.index;
    const r = parsed.byRound[step.round];
    const desc = C.describeStep(step);
    const def = C.STITCHES[step.key];
    const intro = C.roundIntro(parsed, step.round);
    const roundSteps = steps.filter((s) => s.round === step.round);
    const doneInRound = roundSteps.filter((s) => s.stepIndex < step.stepIndex).length;
    const totalSteps = steps.length;
    const overallPct = Math.round(((step.stepIndex + 1) / totalSteps) * 100);
    const isLastRound = !parsed.byRound[step.round + 1];
    const colorObj = doc.colors.find((c) => String(c.hex).toLowerCase() === String(step.color).toLowerCase());
    const stats = store.getStats(doc);
    const ink = P.contrastInk(def.color);
    const legend = [];
    const seenKeys = [];
    for (const s of roundSteps) {
      if (seenKeys.indexOf(s.key) < 0) {
        seenKeys.push(s.key);
        const d = C.STITCHES[s.key];
        const di = P.contrastInk(d.color);
        legend.push({ key: s.key, symbol: shortSym(d), zh: d.zh, color: d.color, ink: di, style: `background:${d.color};color:${di}` });
      }
    }
    const track = roundSteps.map((s) => {
      const d = C.STITCHES[s.key];
      const di = P.contrastInk(d.color);
      const state = s.stepIndex < step.stepIndex ? 'done' : s.stepIndex === step.stepIndex ? 'now' : 'todo';
      let styleStr;
      if (state === 'todo') styleStr = 'background:#F1E7D9;color:#A3958A';
      else if (state === 'now') styleStr = `background:${d.color};color:${di};box-shadow:0 0 0 4rpx #241812`;
      else styleStr = `background:${d.color};color:${di};opacity:0.55`;
      return { stepIndex: s.stepIndex, i: s.index + 1, symbol: shortSym(d), key: s.key, state, style: styleStr };
    });
    const prevRound = parsed.byRound[step.round - 1];
    const practice = {
      has: true,
      partName: analysis.part.name || `部件${st.partIndex + 1}`,
      round: step.round,
      index: step.index + 1,
      roundTotal: step.roundTotal,
      overallPct,
      doneSteps: step.stepIndex + 1,
      totalSteps,
      title: desc.title,
      lines: desc.lines,
      zh: def.zh,
      symbol: shortSym(def),
      symbolColor: def.color,
      symbolInk: ink,
      symbolStyle: `background:${def.color};color:${ink}`,
      stepKey: step.key,
      repeatText: step.repeat ? `重复段：第 ${step.repeat.index} 组 / 共 ${step.repeat.total} 组` : '',
      colorName: (colorObj && colorObj.name) || step.colorName || '',
      colorHex: step.color,
      isRoundStart: step.isRoundStart,
      hints: intro.hints,
      isLastStep: step.stepIndex >= totalSteps - 1,
      isLastRound,
      canPrev: step.stepIndex > 0,
      hasPrevRound: !!prevRound,
      hasNextRound: !isLastRound,
      roundAmt: r ? r.total : 0,
      roundRaw: r ? r.raw : '',
      doneInRound,
      roundStepCount: roundSteps.length,
      roundPct: Math.round((doneInRound / Math.max(1, roundSteps.length)) * 100),
      track,
      legend,
      notes: doc.notes || '',
      statsLine: `${stats.stitches} 针 · 约 ${C.estimateGrams(stats)} g 线`,
    };
    this.setData({ practice });

    // 新针法第一次出现：自动弹出针法卡
    if (step.isNewStitch && st.seenStitches.indexOf(step.key) < 0 && this.autoCardShown !== step.stepIndex) {
      this.autoCardShown = step.stepIndex;
      store.markStitchSeen(step.key);
      this.openCard(step.key);
    }
    // 每进入新的一圈：每 5 圈弹一次检查点（且不是最后一圈）
    if (this.lastPracticeRound !== step.round) {
      this.lastPracticeRound = step.round;
      if (step.round > 1 && step.round % 5 === 0 && parsed.byRound[step.round + 1]) {
        this.openCheckpointFor(step.round - 1);
      }
    }
  },

  // ---------- 画布 ----------

  getScene() {
    const st = store.state;
    const doc = store.ensure();
    if (!this.scene || this.sceneDoc !== doc || this.scenePart !== st.partIndex) {
      this.scene = render.buildScene(doc, st.partIndex);
      this.sceneDoc = doc;
      this.scenePart = st.partIndex;
    }
    return this.scene;
  },

  setupActiveCanvas() {
    if (this.data.tab === 'edit') return;
    const id = this.data.tab === 'practice' ? 'prCanvas' : 'crCanvas';
    wx.createSelectorQuery()
      .in(this)
      .select('#' + id)
      .fields({ node: true, size: true })
      .exec((res) => {
        const info = res && res[0];
        if (!info || !info.node) return;
        const dpr = canvasUtil.getDpr();
        const node = info.node;
        const width = info.width;
        const height = info.height;
        node.width = Math.round(width * dpr);
        node.height = Math.round(height * dpr);
        this.activeCanvas = { id, node, ctx: node.getContext('2d'), width, height, dpr };
        const scene = this.getScene();
        const view = this.data.tab === 'practice' ? this.practiceView : this.editView;
        if (scene.flat && view.el > -30 && view.el < 55) view.el = 62;
        this.drawActive();
      });
  },

  currentView() {
    return this.data.tab === 'practice' ? this.practiceView : this.editView;
  },

  /** 当前选中针在本圈的来源针标记（上一圈被吃进的针） */
  collectMarkers() {
    const st = store.state;
    if (st.selected === null) return [];
    const doc = store.ensure();
    const analysis = store.getPartAnalysis(doc, st.partIndex);
    const r = analysis.parsed.byRound[st.round];
    if (!r || !r.stitches[st.selected]) return [];
    const s = r.stitches[st.selected];
    if (s.targetStart < 0) return [];
    const out = [];
    for (let k = s.targetStart; k <= s.targetEnd; k++) out.push({ round: st.round - 1, index: k, anchor: 'top', color: '#2FA36B' });
    return out;
  },

  drawActive() {
    if (this.data.tab === 'edit' || !this.activeCanvas) return;
    const st = store.state;
    const practice = this.data.tab === 'practice';
    const view = this.currentView();
    const scene = this.getScene();
    render.drawScene(this.activeCanvas.ctx, {
      width: this.activeCanvas.width,
      height: this.activeCanvas.height,
      dpr: this.activeCanvas.dpr,
      scene,
      view,
      highlight: st.selected !== null ? { round: st.round, selected: st.selected } : null,
      practice,
      activeIndex: st.partIndex,
      markers: practice ? [] : this.collectMarkers(),
    });
  },

  drawPoint(t) {
    return {
      x: typeof t.x === 'number' ? t.x : (t.clientX || 0),
      y: typeof t.y === 'number' ? t.y : (t.clientY || 0),
    };
  },

  onCanvasStart(e) {
    const touches = e.touches || [];
    if (touches.length >= 2) {
      const a = this.drawPoint(touches[0]);
      const b = this.drawPoint(touches[1]);
      this.pinch = {
        dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        zoom: this.currentView().zoom || 1,
      };
      this.dragLast = null;
      return;
    }
    const t = touches[0];
    if (!t) return;
    this.dragLast = this.drawPoint(t);
    this.dragStart = this.drawPoint(t);
    this.dragMoved = false;
    if (this.data.viewPreset !== '') this.setData({ viewPreset: '' });
  },

  onCanvasMove(e) {
    const touches = e.touches || [];
    if (touches.length >= 2 && this.pinch) {
      const a = this.drawPoint(touches[0]);
      const b = this.drawPoint(touches[1]);
      const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const view = this.currentView();
      view.zoom = Math.max(0.35, Math.min(4, this.pinch.zoom * (dist / this.pinch.dist)));
      this.drawActive();
      return;
    }
    const t = touches[0];
    if (!t || !this.dragLast) return;
    const p = this.drawPoint(t);
    const dx = p.x - this.dragLast.x;
    const dy = p.y - this.dragLast.y;
    if (Math.abs(p.x - this.dragStart.x) + Math.abs(p.y - this.dragStart.y) > 6) this.dragMoved = true;
    this.dragLast = p;
    const view = this.currentView();
    view.az = (view.az + dx * 0.55) % 360;
    view.el = clampEl(view.el + dy * 0.4);
    this.drawActive();
  },

  onCanvasEnd() {
    if (this.pinch) {
      this.pinch = null;
      this.dragLast = null;
      return;
    }
    // 没有拖动 → 视为点击选针（仅立体预览页）
    if (this.dragLast && !this.dragMoved && this.data.tab === 'preview') {
      this.pickAtPoint(this.dragLast);
    }
    this.dragLast = null;
  },

  pickAtPoint(p) {
    if (!this.activeCanvas) return;
    const scene = this.getScene();
    const hit = render.hitTest(scene, store.state.partIndex, this.currentView(), this.activeCanvas.width, this.activeCanvas.height, p.x, p.y);
    if (!hit) return;
    store.selectStitch(hit.round, hit.index);
    this.refreshPreview();
    this.drawActive();
  },

  zoomBy(factor) {
    const view = this.currentView();
    view.zoom = Math.max(0.35, Math.min(4, (view.zoom || 1) * factor));
    this.drawActive();
  },

  onZoomIn() {
    this.zoomBy(1.2);
  },

  onZoomOut() {
    this.zoomBy(1 / 1.2);
  },

  onViewPreset(e) {
    const id = e.currentTarget.dataset.id;
    const preset = store.VIEW_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    const view = this.data.tab === 'practice' ? this.practiceView : this.editView;
    const scene = this.getScene();
    view.az = preset.az;
    view.el = scene.flat && preset.el > -30 && preset.el < 55 ? 62 : preset.el;
    view.zoom = 1;
    this.setData({ viewPreset: id });
    this.drawActive();
  },

  // ---------- 标签页 ----------

  onTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (tab === this.data.tab) return;
    if (tab === 'practice') {
      store.enterPractice();
      this.lastPracticeRound = -1;
      this.autoCardShown = -1;
    }
    this.setData({ tab }, () => {
      this.refreshTabData();
      if (tab !== 'edit') wx.nextTick(() => this.setupActiveCanvas());
      else this.activeCanvas = null;
    });
  },

  onGoEdit() {
    this.setData({ tab: 'edit' }, () => {
      this.activeCanvas = null;
      this.syncText();
      this.refreshHeader();
    });
  },

  // ---------- 编辑 ----------

  onTextInput(e) {
    const text = e.detail.value;
    this.data.text = text;
    store.setPartText(store.state.partIndex, text);
    this.refreshHeader();
  },

  onFlatSwitch(e) {
    const from = e.detail.value ? this.data.flatFrom || 1 : null;
    store.setPartFlatFrom(store.state.partIndex, from);
    this.refreshHeader();
  },

  onFlatFromInput(e) {
    const v = parseInt(e.detail.value, 10);
    if (!isNaN(v)) this.data.flatFrom = Math.max(1, Math.min(400, v));
  },

  onApplyFlatFrom() {
    if (!this.data.flatMode) return;
    const from = Math.max(1, Math.min(400, this.data.flatFrom || 1));
    store.setPartFlatFrom(store.state.partIndex, from);
    this.refreshHeader();
  },

  onJumpToLine(e) {
    const line = Number(e.currentTarget.dataset.line) || 1;
    const text = String(this.data.text || '');
    let offset = 0;
    const lines = text.split(String.fromCharCode(10));
    for (let i = 0; i < line - 1 && i < lines.length; i++) offset += lines[i].length + 1;
    this.setData({ textCursor: Math.min(offset, text.length), textFocus: true });
  },

  onColorInput(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const field = e.currentTarget.dataset.field;
    const doc = store.ensure();
    const colors = (doc.colors || []).map((c) => ({ name: c.name, hex: c.hex }));
    if (!colors[idx]) return;
    const v = String(e.detail.value || '').trim();
    if (field === 'hex') {
      if (!/^#[0-9a-fA-F]{6}$/.test(v)) return;
      colors[idx].hex = v.toUpperCase();
    } else {
      colors[idx].name = v.slice(0, 12);
    }
    store.setColors(colors);
    this.data.colors = colors;
    this.refreshHeader();
  },

  onAddColor() {
    const doc = store.ensure();
    const colors = (doc.colors || []).map((c) => ({ name: c.name, hex: c.hex }));
    colors.push({ name: '新颜色' + (colors.length + 1), hex: '#C9A9A6' });
    store.setColors(colors);
    this.refreshHeader();
  },

  onDeleteColor(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const doc = store.ensure();
    if ((doc.colors || []).length <= 1) {
      this.toast('至少保留一种颜色');
      return;
    }
    const c = doc.colors[idx];
    if (!c) return;
    wx.showModal({
      title: '删除颜色',
      content: '删除「' + (c.name || c.hex) + '」？文本里仍引用它时，会按默认色显示。',
      confirmColor: '#E0632F',
      success: (res) => {
        if (!res.confirm) return;
        store.setColors(doc.colors.filter((_, k) => k !== idx));
        this.refreshHeader();
      },
    });
  },

  onHookInput(e) {
    store.setMaterial({ hook: String(e.detail.value || '').slice(0, 20) });
    this.data.hook = e.detail.value;
  },

  onYarnInput(e) {
    store.setMaterial({ yarnSpec: String(e.detail.value || '').slice(0, 30) });
    this.data.yarnSpec = e.detail.value;
  },

  onNotesInput(e) {
    store.setNotes(String(e.detail.value || '').slice(0, 300));
    this.data.notes = e.detail.value;
  },

  onAttachPickParent() {
    if (!this.data.attachDraft.toPartId) {
      this.toast('没有其他部件可缝合，先新增一个部件');
      return;
    }
    this.onSaveAttach();
  },

  onAttachParent(e) {
    const idx = Number(e.detail.value);
    const opt = this.data.parentOptions[idx];
    if (!opt) return;
    const draft = Object.assign({}, this.data.attachDraft, { toPartId: opt.id, toRound: 1 });
    this.setData({ attachDraft: draft, attachParentIndex: idx, attachParentName: opt.name, attachDraftParentName: opt.name });
  },

  onAttachRoundInput(e) {
    const v = parseInt(e.detail.value, 10);
    const draft = Object.assign({}, this.data.attachDraft, { toRound: isNaN(v) ? 1 : Math.max(1, v) });
    this.setData({ attachDraft: draft });
  },

  onAttachPlace(e) {
    const idx = Number(e.detail.value);
    const place = ATTACH_PLACES[idx];
    if (!place) return;
    this.setData({ attachDraft: Object.assign({}, this.data.attachDraft, { place: place.value }), attachPlaceIndex: idx, attachPlaceLabel: place.label });
  },

  onAttachOffsetInput(e) {
    const key = e.currentTarget.dataset.key;
    const draft = Object.assign({}, this.data.attachDraft);
    draft[key] = e.detail.value;
    this.setData({ attachDraft: draft });
  },

  saveAttachFromDraft() {
    const doc = store.ensure();
    const pi = Math.min(store.state.partIndex, doc.parts.length - 1);
    const part = doc.parts[pi];
    const d = this.data.attachDraft;
    if (!part || !d.toPartId || d.toPartId === part.id) return null;
    const toRound = Math.max(1, Math.round(Number(d.toRound) || 1));
    const attach = { partId: part.id, toPartId: d.toPartId, toRound, place: d.place || 'top' };
    const num = (v) => {
      const n = Number(v);
      return v !== '' && v != null && Number.isFinite(n) && n !== 0 ? n : undefined;
    };
    const dx = num(d.dx);
    const dy = num(d.dy);
    const dz = num(d.dz);
    if (dx !== undefined) attach.dx = dx;
    if (dy !== undefined) attach.dy = dy;
    if (dz !== undefined) attach.dz = dz;
    store.setAttach(attach);
    return attach;
  },

  onSaveAttach() {
    const attach = this.saveAttachFromDraft();
    if (!attach) {
      this.toast('请选择要缝到的部件');
      return;
    }
    this.refreshHeader();
    this.invalidateScene();
    this.toast('已更新缝合摆位');
  },

  onRemoveAttach() {
    const doc = store.ensure();
    const pi = Math.min(store.state.partIndex, doc.parts.length - 1);
    const part = doc.parts[pi];
    if (!part) return;
    store.removeAttach(part.id);
    this.refreshHeader();
    this.invalidateScene();
    this.toast('已拆下，恢复独立摆放');
  },

  invalidateScene() {
    this.scene = null;
    if (this.data.tab !== 'edit') this.drawActive();
  },

  onPickPart(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    store.selectPart(idx);
    this.syncText();
    this.refreshHeader();
    this.refreshTabData();
    this.drawActive();
  },

  onRenamePart() {
    const doc = store.ensure();
    const pi = store.state.partIndex;
    const cur = (doc.parts[pi] && doc.parts[pi].name) || '';
    wx.showModal({
      title: '部件名称',
      editable: true,
      content: cur,
      placeholderText: cur,
      confirmColor: '#E0632F',
      success: (res) => {
        if (!res.confirm) return;
        store.renamePart(pi, String(res.content || '').trim() || cur);
        this.refreshHeader();
      },
    });
  },

  onAddPart() {
    store.addPart();
    this.syncText();
    this.refreshHeader();
    this.toast('已新增部件');
  },

  onDeletePart() {
    const doc = store.ensure();
    if (doc.parts.length <= 1) {
      this.toast('至少保留一个部件');
      return;
    }
    const pi = store.state.partIndex;
    const name = (doc.parts[pi] && doc.parts[pi].name) || '这个部件';
    wx.showModal({
      title: '删除部件',
      content: `确定删除「${name}」吗？它的图解文本会一起删掉。`,
      confirmColor: '#E0632F',
      success: (res) => {
        if (!res.confirm) return;
        store.removePart(pi);
        this.syncText();
        this.refreshHeader();
      },
    });
  },

  onOpenRound(e) {
    const n = Number(e.currentTarget.dataset.n);
    store.selectRound(n);
    this.setData({ tab: 'preview' }, () => {
      this.refreshPreview();
      wx.nextTick(() => this.setupActiveCanvas());
    });
  },

  // ---------- 预览 ----------

  onPickRound(e) {
    const n = Number(e.currentTarget.dataset.n);
    store.selectRound(n);
    this.refreshPreview();
    this.drawActive();
  },

  stepRound(delta) {
    const st = store.state;
    const doc = store.ensure();
    const parsed = store.getPartAnalysis(doc, st.partIndex).parsed;
    const rounds = parsed.rounds;
    const cur = rounds.findIndex((r) => r.n === st.round);
    const target = rounds[cur + delta];
    if (!target) return;
    store.selectRound(target.n);
    this.refreshPreview();
    this.drawActive();
  },

  onRoundPrev() {
    this.stepRound(-1);
  },

  onRoundNext() {
    this.stepRound(1);
  },

  onPickStitch(e) {
    const i = Number(e.currentTarget.dataset.i);
    store.selectStitch(store.state.round, i);
    this.refreshPreview();
    this.drawActive();
  },

  onOpenDetailCard() {
    if (this.data.detail) {
      store.markStitchSeen(this.data.detail.key);
      this.openCard(this.data.detail.key);
    }
  },

  onPracticeSelected() {
    const st = store.state;
    const n = this.data.roundN || 1;
    store.enterPractice(st.selected !== null ? { round: n, index: st.selected } : { round: n, index: 0 });
    this.lastPracticeRound = -1;
    this.autoCardShown = -1;
    this.setData({ tab: 'practice' }, () => {
      this.refreshPractice();
      wx.nextTick(() => this.setupActiveCanvas());
    });
  },

  onPickStitchPart(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    if (idx < 0) return;
    store.selectPart(idx);
    this.syncText();
    this.refreshHeader();
    this.refreshPreview();
    this.invalidateScene();
    wx.nextTick(() => this.setupActiveCanvas());
  },

  onPracticeThisRound() {
    const n = this.data.roundN || 1;
    store.enterPractice({ round: n, index: 0 });
    this.lastPracticeRound = -1;
    this.autoCardShown = -1;
    this.setData({ tab: 'practice' }, () => {
      this.refreshPractice();
      wx.nextTick(() => this.setupActiveCanvas());
    });
  },

  // ---------- 跟练 ----------

  afterStepChange() {
    this.refreshPractice();
    this.drawActive();
  },

  onNextStep() {
    const p = this.data.practice;
    if (!p || !p.has) return;
    if (p.isLastStep) {
      this.toast('已经是最后一步啦！记得按备注收口、塞棉、缝合～');
      return;
    }
    store.nextStep();
    this.afterStepChange();
  },

  onPrevStep() {
    store.prevStep();
    this.afterStepChange();
  },

  onJumpStep(e) {
    const i = Number(e.currentTarget.dataset.step);
    store.setStep(i);
    this.afterStepChange();
  },

  onRestartRound() {
    store.restartRound();
    this.afterStepChange();
  },

  jumpPracticeRound(delta) {
    const p = this.data.practice;
    if (!p || !p.has) return;
    const doc = store.ensure();
    const analysis = store.getPartAnalysis(doc, store.state.partIndex);
    const steps = store.getSteps(analysis);
    const targetRound = p.round + delta;
    const first = steps.find((s) => s.round === targetRound);
    if (!first) return;
    store.setStep(first.stepIndex);
    this.afterStepChange();
  },

  onPracticePrevRound() {
    this.jumpPracticeRound(-1);
  },

  onPracticeNextRound() {
    this.jumpPracticeRound(1);
  },

  // ---------- 检查点 ----------

  openCheckpointFor(round) {
    const doc = store.ensure();
    const parsed = store.getPartAnalysis(doc, store.state.partIndex).parsed;
    const r = parsed.byRound[round];
    if (!r) return;
    const nextR = parsed.byRound[round + 1];
    this.setData({
      checkpoint: {
        round,
        total: r.total,
        nextText: nextR ? `接下来：第 ${nextR.n} 圈是 ${nextR.total} 针。` : '',
        showErrors: false,
        errors: C.COUNT_ERRORS,
      },
    });
  },

  onOpenCheckpoint() {
    this.openCheckpointFor(store.state.round);
  },

  onToggleCheckpointErrors() {
    if (!this.data.checkpoint) return;
    this.setData({ checkpoint: Object.assign({}, this.data.checkpoint, { showErrors: !this.data.checkpoint.showErrors }) });
  },

  onCloseCheckpoint() {
    this.setData({ checkpoint: null });
  },

  // ---------- 针法卡 / 起头教学 ----------

  openCard(key) {
    const def = C.STITCHES[key];
    const tut = C.TUTORIALS[key];
    if (!def || !tut) return;
    const ink = P.contrastInk(def.color);
    const card = {
      key,
      symbol: shortSym(def),
      symbolFull: def.symbol,
      zh: def.zh,
      en: def.en,
      us: def.us,
      color: def.color,
      ink,
      mantra: def.mantra,
      loopStates: (tut.loopStates || []).map((n, i) => ({
        id: i,
        caption: C.loopStateCaption(n),
        dots: Array.from({ length: Math.max(1, n) }, () => 0),
      })),
      steps: tut.steps,
      mistakes: tut.mistakes,
      allStitches: C.STITCH_KEYS.map((k) => {
        const d = C.STITCHES[k];
        const di = P.contrastInk(d.color);
        return { key: k, symbol: shortSym(d), zh: d.zh, color: d.color, ink: di, style: `background:${d.color};color:${di}` };
      }),
    };
    this.setData({ card });
  },

  onOpenCard(e) {
    const key = e.currentTarget.dataset.key;
    if (!key) return;
    store.markStitchSeen(key);
    this.openCard(key);
  },

  onSwitchCard(e) {
    const key = e.currentTarget.dataset.key;
    store.markStitchSeen(key);
    this.openCard(key);
  },

  onCloseCard() {
    this.setData({ card: null });
  },

  onOpenGuide() {
    this.setData({ guideOpen: true });
  },

  onCloseGuide() {
    this.setData({ guideOpen: false });
  },

  // ---------- 更多 ----------

  onOpenMore() {
    this.setData({ moreOpen: true });
  },

  onCloseMore() {
    this.setData({ moreOpen: false });
  },

  onRenameTitle() {
    const doc = store.ensure();
    wx.showModal({
      title: '作品名称',
      editable: true,
      content: doc.title,
      placeholderText: doc.title,
      confirmColor: '#E0632F',
      success: (res) => {
        if (!res.confirm) return;
        store.setTitle(String(res.content || '').trim() || doc.title);
        this.refreshHeader();
      },
    });
  },

  onGoImageImport() {
    store.persist();
    this.setData({ moreOpen: false });
    wx.navigateTo({ url: '/pages/crochet/image/image' });
  },

  onCopyPattern() {
    const doc = store.ensure();
    const analyses = store.getAnalyses(doc);
    const text = C.exportPatternText(doc, analyses);
    wx.setClipboardData({
      data: text,
      success: () => this.toast('图解文本已复制'),
    });
  },

  onCopyMaterial() {
    const doc = store.ensure();
    const analyses = store.getAnalyses(doc);
    const text = C.buildMaterialList(doc, analyses);
    wx.setClipboardData({
      data: text,
      success: () => this.toast('材料清单已复制'),
    });
  },

  onCopyProject() {
    const text = store.saveProjectJSON();
    wx.setClipboardData({
      data: text,
      success: () => this.toast('工程 JSON 已复制'),
    });
  },

  exportFileName() {
    const doc = store.ensure();
    return (doc.title || '钩织作品').replace(/[\/:*?"<>|]/g, '_');
  },

  getPixelCanvasSize() {
    try {
      const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      return { width: w.windowWidth, height: w.windowHeight };
    } catch (e) {
      return { width: 375, height: 667 };
    }
  },

  onExportPng() {
    const doc = store.ensure();
    const analyses = store.getAnalyses(doc);
    const plan = sheet.planSheet(doc, analyses);
    const win = this.getPixelCanvasSize();
    const maxW = win.width - 64;
    const maxH = Math.round(win.height * 0.5);
    let cssW = maxW;
    let cssH = Math.round((cssW * plan.height) / plan.width);
    if (cssH > maxH) {
      cssH = maxH;
      cssW = Math.round((cssH * plan.width) / plan.height);
    }
    this.setData({ exportOpen: true, exportCssW: cssW, exportCssH: cssH, exportLoading: true });
    wx.nextTick(() => this.renderExportPng());
  },

  renderExportPng() {
    wx.createSelectorQuery()
      .in(this)
      .select('#exportCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        const info = res && res[0];
        if (!info || !info.node) {
          this.setData({ exportLoading: false });
          return;
        }
        try {
          const doc = store.ensure();
          const analyses = store.getAnalyses(doc);
          sheet.renderSheet(info.node, doc, analyses);
          this.exportCanvas = info.node;
          this.setData({ exportLoading: false });
        } catch (e) {
          this.setData({ exportLoading: false });
          this.toast('逐针图生成失败');
        }
      });
  },

  onCloseExport() {
    this.exportCanvas = null;
    this.setData({ exportOpen: false });
  },

  async onSaveExportPng() {
    if (!this.exportCanvas || this.data.savingPng) return;
    this.setData({ savingPng: true });
    try {
      const file = await canvasUtil.canvasToTempFile(this.exportCanvas);
      await canvasUtil.saveFileToAlbum(file);
      wx.showToast({ title: '已保存到相册', icon: 'success' });
    } catch (e) {
      const msg = (e && e.message) || '';
      if (!/auth|deny|cancel/i.test(msg)) wx.showToast({ title: '保存失败', icon: 'none' });
    }
    this.setData({ savingPng: false });
  },

  onImportProject() {
    this.setData({ moreOpen: false });
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['json'],
      success: (res) => {
        const f = res.tempFiles && res.tempFiles[0];
        if (!f) return;
        const fsObj = wx.getFileSystemManager();
        fsObj.readFile({
          filePath: f.path,
          encoding: 'utf8',
          success: (r) => {
            let json = null;
            try {
              json = JSON.parse(r.data);
            } catch (e) {
              this.toast('文件不是有效的 JSON');
              return;
            }
            const err = store.loadProjectJson(json);
            if (err) {
              this.toast(err);
              return;
            }
            this.invalidateScene();
            this.syncText();
            this.refreshHeader();
            this.setData({ tab: 'edit' }, () => {
              this.activeCanvas = null;
              this.refreshTabData();
            });
            this.toast('已导入钩织工程（更新：' + (store.ensure().title || '未命名') + '）');
          },
          fail: () => this.toast('读取文件失败'),
        });
      },
      fail: () => {},
    });
  },

  async onShareProject() {
    const text = store.saveProjectJSON();
    try {
      await files.shareTextFile(this.exportFileName() + '.json', text);
    } catch (e) {
      wx.setClipboardData({ data: text });
      this.toast(e.message === 'unsupported' ? '当前版本不支持发文件，已复制 JSON' : '发送未完成，已复制 JSON');
    }
  },

  onBackHome() {
    store.persist();
    const pages = getCurrentPages();
    if (pages.length > 1) wx.navigateBack({ delta: 1 });
    else wx.reLaunch({ url: '/pages/crochet/home/home' });
  },
});
