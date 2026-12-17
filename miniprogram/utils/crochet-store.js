// 毛线钩织工作台状态（模块级单例）：文档、部件、圈/针选中、跟练进度与存档同步
const E = require('../lib/engine.js').crochet;
const session = require('./session');

const STORAGE_KEY = 'yuzaki-crochet-v1';
const SAVE_DEBOUNCE_MS = 1200;

const VIEW_PRESETS = [
  { id: 'front', label: '正面', az: 0, el: 8 },
  { id: 'front-right', label: '右前', az: 45, el: 12 },
  { id: 'right', label: '右侧', az: 90, el: 8 },
  { id: 'back-right', label: '右后', az: 135, el: 12 },
  { id: 'back', label: '背面', az: 180, el: 8 },
  { id: 'back-left', label: '左后', az: 225, el: 12 },
  { id: 'left', label: '左侧', az: 270, el: 8 },
  { id: 'front-left', label: '左前', az: 315, el: 12 },
  { id: 'top', label: '顶面', az: 0, el: 78 },
  { id: 'bottom', label: '底面', az: 0, el: -55 },
];

const state = {
  doc: null,
  partIndex: 0,
  round: 1,
  selected: null,
  stepIndex: 0,
  seenStitches: [],
  hasSaved: false,
  savedTitle: '',
  savedAt: 0,
};

let saveTimer = null;
let cacheDoc = null;
let cacheAnalyses = null;
let stepCacheKey = '';
let stepCacheSteps = [];

function freshDoc() {
  return {
    title: '未命名作品',
    colors: [
      { name: '奶黄', hex: '#F2C75C' },
      { name: '米白', hex: '#F4EBDD' },
      { name: '浅粉', hex: '#F2A7B8' },
    ],
    parts: [E.createBlankPart(0)],
  };
}

function cloneDoc(doc) {
  return {
    title: doc.title,
    colors: (doc.colors || []).map((c) => ({ name: c.name, hex: c.hex })),
    parts: (doc.parts || []).map((p) => Object.assign({}, p)),
    attaches: doc.attaches ? doc.attaches.map((a) => Object.assign({}, a)) : undefined,
    notes: doc.notes,
    hook: doc.hook,
    yarnSpec: doc.yarnSpec,
  };
}

function ensure() {
  if (!state.doc) state.doc = freshDoc();
  if (!Array.isArray(state.doc.parts) || !state.doc.parts.length) {
    state.doc = Object.assign({}, state.doc, { parts: [E.createBlankPart(0)] });
  }
  return state.doc;
}

function setDoc(doc) {
  state.doc = cloneDoc(doc);
  state.partIndex = 0;
  state.round = 1;
  state.selected = null;
  state.stepIndex = 0;
  state.seenStitches = [];
  state.hasSaved = true;
  state.savedTitle = state.doc.title;
  // 记录本地修改时间：避免首页还在途的云端同步把刚打开的作品覆盖掉
  state.savedAt = Date.now();
  scheduleSave();
}

function openSample(id) {
  const s = E.CROCHET_SAMPLES.find((x) => x.id === id);
  if (!s) return false;
  setDoc(s.doc);
  return true;
}

function newBlank() {
  state.doc = freshDoc();
  state.partIndex = 0;
  state.round = 1;
  state.selected = null;
  state.stepIndex = 0;
  state.seenStitches = [];
  state.hasSaved = true;
  state.savedTitle = state.doc.title;
  state.savedAt = Date.now();
  scheduleSave();
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persist();
  }, SAVE_DEBOUNCE_MS);
}

function persist() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  try {
    const doc = ensure();
    const data = {
      doc: E.serializeCrochetDoc(doc),
      partIndex: state.partIndex,
      round: state.round,
      stepIndex: state.stepIndex,
      seenStitches: state.seenStitches,
      savedAt: Date.now(),
    };
    session.saveArchive(STORAGE_KEY, data);
    state.hasSaved = true;
    state.savedTitle = doc.title;
    state.savedAt = data.savedAt;
  } catch (e) {
    // ignore
  }
}

function parseArchive(data) {
  if (!data || !data.doc) return null;
  try {
    const res = E.deserializeCrochetDoc(data.doc);
    if (res.error || !res.doc) return null;
    const doc = res.doc;
    if (!Array.isArray(doc.parts) || !doc.parts.length) return null;
    return {
      doc,
      partIndex: Math.max(0, Math.min(Number(data.partIndex) || 0, doc.parts.length - 1)),
      round: Number(data.round) || 1,
      stepIndex: Number(data.stepIndex) || 0,
      seenStitches: Array.isArray(data.seenStitches) ? data.seenStitches : [],
      savedAt: Number(data.savedAt) || 0,
    };
  } catch (e) {
    return null;
  }
}

function applyParsed(p) {
  state.doc = p.doc;
  state.partIndex = p.partIndex;
  state.round = p.round;
  state.stepIndex = p.stepIndex;
  state.seenStitches = p.seenStitches;
  state.selected = null;
  state.savedAt = p.savedAt;
  state.hasSaved = true;
  state.savedTitle = p.doc.title;
}

function restore() {
  const parsed = parseArchive(session.readLocalCache(STORAGE_KEY));
  if (!parsed) return false;
  applyParsed(parsed);
  return true;
}

async function hydrateFromServer() {
  try {
    const res = await session.syncArchive(STORAGE_KEY);
    const parsed = parseArchive(res.data);
    if (!parsed) return false;
    if (parsed.savedAt > state.savedAt) {
      applyParsed(parsed);
      return true;
    }
    return false;
  } catch (e) {
    return false;
  }
}

// ---------- 文档编辑 ----------

function setTitle(title) {
  const doc = ensure();
  state.doc = Object.assign({}, doc, { title: String(title || '').slice(0, 30) || '未命名作品' });
  scheduleSave();
}

function selectPart(i) {
  const doc = ensure();
  if (i < 0 || i >= doc.parts.length) return;
  state.partIndex = i;
  state.round = 1;
  state.selected = null;
  state.stepIndex = 0;
}

function addPart() {
  const doc = ensure();
  const part = E.createBlankPart(doc.parts.length);
  state.doc = Object.assign({}, doc, { parts: doc.parts.concat([part]) });
  state.partIndex = doc.parts.length;
  state.round = 1;
  state.selected = null;
  state.stepIndex = 0;
  scheduleSave();
}

function removePart(i) {
  const doc = ensure();
  if (doc.parts.length <= 1) return;
  const parts = doc.parts.filter((_, k) => k !== i);
  state.doc = Object.assign({}, doc, { parts });
  state.partIndex = Math.min(state.partIndex, parts.length - 1);
  state.round = 1;
  state.selected = null;
  state.stepIndex = 0;
  scheduleSave();
}

function updatePart(i, patch) {
  const doc = ensure();
  state.doc = Object.assign({}, doc, {
    parts: doc.parts.map((p, k) => (k === i ? Object.assign({}, p, patch) : p)),
  });
  scheduleSave();
}

function setPartText(i, text) {
  updatePart(i, { text });
}

function setPartFlatFrom(i, flatFrom) {
  updatePart(i, { flatFrom });
}

function renamePart(i, name) {
  updatePart(i, { name: String(name || '').slice(0, 20) || `部件${i + 1}` });
}

function setNotes(notes) {
  const doc = ensure();
  state.doc = Object.assign({}, doc, { notes });
  scheduleSave();
}

function setMaterial(patch) {
  const doc = ensure();
  state.doc = Object.assign({}, doc, patch);
  scheduleSave();
}

function setColors(colors) {
  const doc = ensure();
  state.doc = Object.assign({}, doc, { colors: colors.slice() });
  scheduleSave();
}

/** 设置某个部件的缝合摆位（同一部件只保留一条） */
function setAttach(attach) {
  const doc = ensure();
  const rest = (doc.attaches || []).filter((x) => x.partId !== attach.partId);
  state.doc = Object.assign({}, doc, { attaches: rest.concat([attach]) });
  scheduleSave();
}

function removeAttach(partId) {
  const doc = ensure();
  const rest = (doc.attaches || []).filter((x) => x.partId !== partId);
  state.doc = Object.assign({}, doc, { attaches: rest.length ? rest : undefined });
  scheduleSave();
}

function selectRound(n) {
  state.round = n;
  state.selected = null;
}

function selectStitch(round, index) {
  state.round = round;
  state.selected = index;
}

function enterPractice(opts) {
  const doc = ensure();
  const analysis = getPartAnalysis(doc, state.partIndex);
  const steps = getSteps(analysis);
  let idx = 0;
  if (opts && opts.round !== undefined && opts.index !== undefined && opts.index !== null) {
    idx = steps.findIndex((st) => st.round === opts.round && st.index === opts.index);
    if (idx < 0) idx = 0;
  } else {
    idx = Math.max(0, Math.min(state.stepIndex, Math.max(0, steps.length - 1)));
  }
  const step = steps[idx];
  state.stepIndex = idx;
  state.round = step ? step.round : 1;
  state.selected = step ? step.index : null;
}

function setStep(i) {
  const doc = ensure();
  const analysis = getPartAnalysis(doc, state.partIndex);
  const steps = getSteps(analysis);
  const idx = Math.max(0, Math.min(i, Math.max(0, steps.length - 1)));
  const st = steps[idx];
  state.stepIndex = idx;
  if (st) {
    state.round = st.round;
    state.selected = st.index;
  }
  scheduleSave();
}

function nextStep() {
  setStep(state.stepIndex + 1);
}

function prevStep() {
  setStep(state.stepIndex - 1);
}

function restartRound() {
  const doc = ensure();
  const analysis = getPartAnalysis(doc, state.partIndex);
  const steps = getSteps(analysis);
  const first = steps.findIndex((st) => st.round === state.round);
  if (first >= 0) setStep(first);
}

function markStitchSeen(key) {
  if (state.seenStitches.indexOf(key) < 0) {
    state.seenStitches = state.seenStitches.concat([key]);
  }
}

// ---------- 派生数据（按对象引用缓存） ----------

function getAnalyses(doc) {
  if (cacheDoc === doc && cacheAnalyses) return cacheAnalyses;
  cacheAnalyses = doc.parts.map((p) => E.analyzePart(p, doc));
  cacheDoc = doc;
  return cacheAnalyses;
}

function getPartAnalysis(doc, partIndex) {
  const list = getAnalyses(doc);
  return list[partIndex] || list[0];
}

function getStats(doc) {
  const analyses = getAnalyses(doc);
  return E.computeDocStats(doc, analyses);
}

function getSteps(analysis) {
  const key = `${analysis.part.id}:${analysis.part.text}:${analysis.part.flatFrom == null ? '' : analysis.part.flatFrom}`;
  if (stepCacheKey === key) return stepCacheSteps;
  stepCacheSteps = E.expandSteps(analysis.parsed);
  stepCacheKey = key;
  return stepCacheSteps;
}

function saveProjectJSON() {
  const doc = ensure();
  return JSON.stringify(E.serializeCrochetDoc(doc), null, 1);
}

function loadProjectJson(json) {
  const res = E.deserializeCrochetDoc(json);
  if (res.error || !res.doc) return res.error || '无法读取工程文件';
  if (!Array.isArray(res.doc.parts) || !res.doc.parts.length) return '工程文件里没有部件';
  setDoc(res.doc);
  state.pendingOpenEdit = true;
  return null;
}

module.exports = {
  STORAGE_KEY,
  VIEW_PRESETS,
  state,
  ensure,
  setDoc,
  openSample,
  newBlank,
  restore,
  hydrateFromServer,
  persist,
  scheduleSave,
  setTitle,
  selectPart,
  addPart,
  removePart,
  setPartText,
  setPartFlatFrom,
  renamePart,
  setNotes,
  setMaterial,
  setColors,
  setAttach,
  removeAttach,
  selectRound,
  selectStitch,
  enterPractice,
  setStep,
  nextStep,
  prevStep,
  restartRound,
  markStitchSeen,
  getAnalyses,
  getPartAnalysis,
  getStats,
  getSteps,
  saveProjectJSON,
  loadProjectJson,
};
