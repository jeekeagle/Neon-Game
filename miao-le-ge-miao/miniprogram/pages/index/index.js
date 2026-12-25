// 喵了个喵 · 微信小程序页面（原生 WXML/WXSS + 纯逻辑引擎）
const E = require('../../utils/engine.js');

const B0 = BigInt(0);
const B1 = BigInt(1);
function bit(id) { return B1 << BigInt(id); }

const CATS = {
  orange: { name: '毛子' },
  pink: { name: '奶糖' },
  blue: { name: '布丁' },
  mint: { name: '麦麦' },
  purple: { name: '张飞' },
  yellow: { name: '薯条' }
};
const LEVEL_NAMES = ['热身', '进阶', '挑战'];
const DIFF_ORDER = E.DIFFICULTY_IDS || ['easy', 'standard', 'hard'];
const DIFF_PIPS = { easy: 1, standard: 2, hard: 3 };
const DIFF_SWITCH_MSG = {
  easy: '换成轻松难度啦，慢慢玩～',
  standard: '换成标准难度啦，动动小脑筋！',
  hard: '换成困难难度啦，小高手加油！'
};
const LEVEL_COLORS = ['#FFD36B', '#8FD4F6', '#FFA8C4'];
const LEVEL_CHIP_COLORS = ['#FFD36B', '#8FD4F6', '#FFA8C4'];
const STORE_KEY = 'miao-le-ge-miao-progress-v2';
const PRAISE_TEXT = [
  '太棒啦！三张「%s」消失啦！',
  '喵呜！三张「%s」凑齐啦！',
  '好厉害！三张「%s」一起飞走咯！',
  '找到啦！三张「%s」啵地消失！'
];

const TRAY_SLOT_W = 42;
const TRAY_SLOT_H = 50;
const TRAY_SLOT_GAP = 4.5;
const TRAY_PAD_X = 40.25;
const TRAY_PAD_Y = 13;
const TRAY_UNIT_W = 448;
const TRAY_UNIT_H = 76;

// =========================================================
// 进度存取
// =========================================================
function defaultProgress() {
  const stars = {}, unlocked = {};
  DIFF_ORDER.forEach(function (d) { stars[d] = [0, 0, 0]; unlocked[d] = 1; });
  return { difficulty: E.DEFAULT_DIFFICULTY, stars: stars, unlocked: unlocked, soundOn: true };
}

function loadProgress() {
  const out = defaultProgress();
  try {
    let p = wx.getStorageSync(STORE_KEY);
    if (!p) return out;
    if (typeof p === 'string') p = JSON.parse(p);
    if (p && E.DIFFICULTY_DEFS[p.difficulty]) out.difficulty = p.difficulty;
    DIFF_ORDER.forEach(function (d) {
      const ps = p && p.stars && p.stars[d];
      if (Array.isArray(ps)) {
        for (let i = 0; i < 3; i++) {
          const v = Number(ps[i]);
          out.stars[d][i] = v >= 3 ? 3 : (v > 0 ? Math.max(0, Math.floor(v)) : 0);
        }
      }
      const pu = p && p.unlocked ? Number(p.unlocked[d]) : NaN;
      if (Number.isFinite(pu)) out.unlocked[d] = Math.max(1, Math.min(3, Math.floor(pu)));
    });
    out.soundOn = !(p && p.soundOn === false);
    return out;
  } catch (err) {
    return out;
  }
}

function saveProgress() {
  try { wx.setStorageSync(STORE_KEY, progress); } catch (err) { /* 忽略存储异常 */ }
}

// =========================================================
// 运行状态
// =========================================================
let vm = null;
let alive = false;
let progress = defaultProgress();
let soundOn = true;

let currentLevel = 0;
let layout = null;
let state = null;
let hintsLeft = Infinity;
let history = [];
let meta = { hints: 0, undos: 0, shuffles: 0 };
let boardBox = null;
let tileLayout = [];
let trayGeom = null;
let ui = {
  screen: 'home',
  busy: false,
  dead: false,
  complete: false,
  overlay: null,
  hintTile: null,
  token: 0,
  lastBlockedAt: 0,
  praiseOn: false
};
let lastPraiseIndex = -1;
let homeBubbleText = '一起凑三张吧！';

let deadTimer = null;
let completeTimer = null;
let clearTimer = null;
let shuffleTimer = null;
let coachTimer = null;
let coachReactAddTimer = null;
let bubbleSwapTimer = null;
let homeBubbleTimer = null;
let confettiTimer = null;
let homeShakeTimer = null;
let tileShakeTimers = {};
let freshTrayIds = null;
let clearing = null;

function curDiff() { return E.DIFFICULTY_DEFS[progress.difficulty] ? progress.difficulty : E.DEFAULT_DIFFICULTY; }
function curStars() { return progress.stars[curDiff()]; }
function curUnlocked() { return progress.unlocked[curDiff()]; }
function curDiffName() { return E.getDifficultyDef(curDiff()).name; }
function isOnBoard(id) { return !!state && (state.remaining & bit(id)) !== B0; }

function setData(patch, cb) {
  if (!alive || !vm) { if (cb) cb(); return; }
  vm.setData(patch, cb);
}

// =========================================================
// 音效（WebAudioContext 即时合成，不支持时静默）
// =========================================================
const SFX = (function () {
  let ac = null;
  let master = null;

  function ensure() {
    if (!soundOn) return null;
    try {
      if (!ac && typeof wx.createWebAudioContext === 'function') {
        ac = wx.createWebAudioContext();
        if (ac && ac.createGain && ac.destination) {
          master = ac.createGain();
          master.gain.value = 0.6;
          master.connect(ac.destination);
        }
      }
      if (ac && ac.state === 'suspended' && typeof ac.resume === 'function') ac.resume();
      return ac && master ? ac : null;
    } catch (err) { return null; }
  }

  function tone(freq, start, dur, type, vol, slideTo) {
    const c = ensure();
    if (!c) return;
    try {
      const t0 = c.currentTime + start;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.04);
    } catch (err) { /* 忽略音频错误 */ }
  }

  function meow(pitch, vol, when) {
    const c = ensure();
    if (!c) return;
    try {
      const t0 = c.currentTime + when;
      const o = c.createOscillator();
      o.type = 'sawtooth';
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 2.1;
      const g = c.createGain();
      o.frequency.setValueAtTime(470 * pitch, t0);
      o.frequency.exponentialRampToValueAtTime(850 * pitch, t0 + 0.11);
      o.frequency.exponentialRampToValueAtTime(570 * pitch, t0 + 0.35);
      f.frequency.setValueAtTime(820 * pitch, t0);
      f.frequency.linearRampToValueAtTime(1450 * pitch, t0 + 0.12);
      f.frequency.linearRampToValueAtTime(930 * pitch, t0 + 0.35);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.045);
      g.gain.setValueAtTime(vol * 0.86, t0 + 0.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.38);
      const o2 = c.createOscillator();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(235 * pitch, t0);
      o2.frequency.exponentialRampToValueAtTime(425 * pitch, t0 + 0.11);
      o2.frequency.exponentialRampToValueAtTime(285 * pitch, t0 + 0.35);
      const g2 = c.createGain();
      g2.gain.value = 0.34;
      o2.connect(g2);
      g2.connect(g);
      o.connect(f);
      f.connect(g);
      g.connect(master);
      o.start(t0); o2.start(t0);
      o.stop(t0 + 0.42); o2.stop(t0 + 0.42);
    } catch (err) { /* 忽略 */ }
  }

  return {
    ensure: ensure,
    tap: function () { tone(560, 0, 0.07, 'triangle', 0.07, 720); },
    blocked: function () { tone(210, 0, 0.14, 'sine', 0.09, 150); },
    place: function () { tone(640, 0, 0.07, 'sine', 0.07, 820); },
    hint: function () { tone(988, 0, 0.12, 'sine', 0.08); tone(1318, 0.09, 0.17, 'sine', 0.08); },
    undo: function () { tone(520, 0, 0.09, 'triangle', 0.07, 420); tone(380, 0.08, 0.13, 'triangle', 0.055, 300); },
    shuffle: function () {
      const fs = [420, 520, 460, 600, 680];
      for (let i = 0; i < fs.length; i++) tone(fs[i], i * 0.045, 0.085, 'triangle', 0.06 * (1 - i * 0.08));
    },
    match: function () {
      const fs = [523, 659, 784, 1047];
      for (let i = 0; i < fs.length; i++) {
        tone(fs[i], i * 0.065, 0.19, 'triangle', 0.09);
        tone(fs[i] * 2, i * 0.065 + 0.02, 0.15, 'sine', 0.032);
      }
      meow(1.05, 0.07, 0.17);
    },
    trayFull: function () { tone(330, 0, 0.16, 'triangle', 0.08, 255); tone(262, 0.16, 0.24, 'triangle', 0.08, 190); },
    win: function () {
      const seq = [523, 659, 784, 1047, 1319];
      for (let i = 0; i < seq.length; i++) {
        tone(seq[i], i * 0.11, 0.27, 'triangle', 0.095);
        tone(seq[i] / 2, i * 0.11, 0.27, 'sine', 0.048);
      }
      const chord = [1047, 1319, 1568];
      for (let k = 0; k < chord.length; k++) tone(chord[k], 0.64 + k * 0.035, 0.55, 'sine', 0.05);
      meow(1.16, 0.085, 0.42);
    },
    pop: function () { tone(880, 0, 0.07, 'sine', 0.05, 1220); }
  };
})();

// =========================================================
// 通用小工具
// =========================================================
function setBubble(text, opts) {
  const o = opts || {};
  ui.praiseOn = !!o.praise;
  if (vm.data.game.coachText === text) return;
  setData({ 'game.coachText': text, 'game.bubbleSwap': false }, function () {
    if (!alive) return;
    if (bubbleSwapTimer) clearTimeout(bubbleSwapTimer);
    bubbleSwapTimer = setTimeout(function () {
      bubbleSwapTimer = null;
      setData({ 'game.bubbleSwap': true });
    }, 20);
  });
}

function coachReact(cls) {
  if (coachReactAddTimer) clearTimeout(coachReactAddTimer);
  if (coachTimer) clearTimeout(coachTimer);
  setData({ 'game.coachReact': '' });
  coachReactAddTimer = setTimeout(function () {
    coachReactAddTimer = null;
    setData({ 'game.coachReact': cls });
  }, 20);
  coachTimer = setTimeout(function () {
    coachTimer = null;
    setData({ 'game.coachReact': '' });
  }, 700);
}

function flashDataFlag(path, ms, store) {
  const off = {}; off[path] = false;
  setData(off, function () {
    const on = {}; on[path] = true;
    setData(on);
  });
  if (store.t) clearTimeout(store.t);
  store.t = setTimeout(function () {
    store.t = null;
    const done = {}; done[path] = false;
    setData(done);
  }, ms);
}

const hintShakeStore = {};
const trayShakeStore = {};
const shuffleShakeStore = {};

function updateTrayWarning(on) {
  setData({ 'game.tray.warn': !!on });
}

function cancelPending() {
  if (deadTimer) { clearTimeout(deadTimer); deadTimer = null; }
  if (completeTimer) { clearTimeout(completeTimer); completeTimer = null; }
  if (clearTimer) { clearTimeout(clearTimer); clearTimer = null; }
}

function clearTileShakeTimers() {
  Object.keys(tileShakeTimers).forEach(function (k) { clearTimeout(tileShakeTimers[k]); });
  tileShakeTimers = {};
}

function closeOverlay(silent) {
  ui.overlay = null;
  if (confettiTimer) { clearTimeout(confettiTimer); confettiTimer = null; }
  setData({ overlay: null, confetti: [] });
  updateTools();
}

function toggleSound() {
  soundOn = !soundOn;
  progress.soundOn = soundOn;
  saveProgress();
  setData({ soundOn: soundOn });
  if (soundOn) { SFX.ensure(); SFX.pop(); }
}

function recommendedLevel() {
  const stars = curStars();
  if (stars[0] < 3) return 0;
  if (stars[1] < 3) return 1;
  if (stars[2] < 3) return 2;
  return 0;
}

function setHomeBubble(text) {
  homeBubbleText = text;
  setData({ 'home.bubble': text, 'home.bubbleAnim': false }, function () {
    if (!alive) return;
    if (homeBubbleTimer) clearTimeout(homeBubbleTimer);
    homeBubbleTimer = setTimeout(function () {
      homeBubbleTimer = null;
      setData({ 'home.bubbleAnim': true });
    }, 20);
  });
}

function buildHomeData() {
  const cur = curDiff();
  const starsNow = curStars();
  const unlockedNow = curUnlocked();
  const rec = recommendedLevel();
  const anyDone = starsNow[0] > 0 || starsNow[1] > 0 || starsNow[2] > 0;
  const allDone = starsNow[0] >= 3 && starsNow[1] >= 3 && starsNow[2] >= 3;

  const diffChips = DIFF_ORDER.map(function (d) {
    const pips = [];
    for (let k = 0; k < 3; k++) pips.push({ id: k, fill: k < DIFF_PIPS[d] });
    return { id: d, name: E.DIFFICULTY_DEFS[d].name, on: d === cur, pips: pips };
  });

  const levelChips = [];
  for (let i = 0; i < 3; i++) {
    const unlocked = (i + 1) <= unlockedNow;
    const stars = starsNow[i] || 0;
    const locked = !unlocked && stars < 3;
    const isNext = unlocked && i === rec && stars < 3;
    const starList = [];
    for (let k = 0; k < 3; k++) starList.push({ id: k, full: k < stars });
    levelChips.push({
      id: i, idx: i, name: LEVEL_NAMES[i], locked: locked, isNext: isNext,
      color: LEVEL_CHIP_COLORS[i], stars: starList
    });
  }

  return {
    logo: '/assets/logo.png',
    mascot: '/assets/mascot_idle.png',
    bubble: homeBubbleText,
    bubbleAnim: false,
    diffChips: diffChips,
    diffDesc: E.getDifficultyDef(cur).desc,
    levelChips: levelChips,
    startLabel: !anyDone ? '开始玩' : (allDone ? '再玩一遍' : '继续玩'),
    shakeChip: -1
  };
}

function renderHome() {
  setData({ home: buildHomeData() });
}

// =========================================================
// 游戏：构建与渲染
// =========================================================
function getBoardBox(lay) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < lay.positions.length; i++) {
    const p = lay.positions[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x + p.w > maxX) maxX = p.x + p.w;
    if (p.y + p.h > maxY) maxY = p.y + p.h;
  }
  return { minX: minX, minY: minY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

function applyFit(w, h) {
  if (!layout || !boardBox) return;
  const cfg = layout.cfg || {};
  const wide = w > 430;
  const wideMax = [1.5, 1.38, 1.16][currentLevel] || 1.2;
  const maxS = wide ? wideMax : (cfg.maxScale || 1);
  const pad = 24;
  let s = Math.min(w / (boardBox.w + pad), h / (boardBox.h + pad), maxS);
  s = Math.max(s, 0.26);
  const cx = w / 2, cy = h / 2;
  tileLayout = [];
  for (let i = 0; i < layout.positions.length; i++) {
    const p = layout.positions[i];
    tileLayout.push({
      x: cx + s * (p.x - boardBox.cx),
      y: cy + s * (p.y - boardBox.cy),
      w: E.CARD_W * s,
      h: E.CARD_H * s,
      z: p.z * 100 + i
    });
  }
  const boardVisW = boardBox.w * s;
  const trayW = Math.min(w, Math.max(330, boardVisW + 34));
  const ts = trayW / TRAY_UNIT_W;
  const trayH = Math.ceil(82 * ts);
  const cardW = 42 * ts, cardH = 50 * ts;
  const innerW = TRAY_UNIT_W * ts, innerH = TRAY_UNIT_H * ts;
  const slots = [];
  for (let j = 0; j < E.CAPACITY; j++) {
    const sx = (TRAY_PAD_X + j * (TRAY_SLOT_W + TRAY_SLOT_GAP)) * ts;
    const sy = TRAY_PAD_Y * ts;
    slots.push({
      id: j,
      style: 'left:' + sx.toFixed(2) + 'px;top:' + sy.toFixed(2) + 'px;width:' + cardW.toFixed(2) +
        'px;height:' + cardH.toFixed(2) + 'px;border-radius:' + (11 * ts).toFixed(2) + 'px;'
    });
  }
  trayGeom = { ts: ts, cardW: cardW, cardH: cardH, innerW: innerW, innerH: innerH, w: trayW, h: trayH, slots: slots };
  setData({
    'game.tray.w': trayW,
    'game.tray.h': trayH,
    'game.tray.innerW': innerW,
    'game.tray.innerH': innerH,
    'game.tray.slots': slots
  });
}

function measureAndFit(cb) {
  try {
    const q = vm.createSelectorQuery();
    q.select('#boardWrap').boundingClientRect(function (rect) {
      let w = vm.data.winW - 20;
      let h = 300;
      if (rect && rect.width > 0 && rect.height > 0) { w = rect.width; h = rect.height; }
      if (layout && boardBox) applyFit(w, h);
      if (cb) cb();
    }).exec();
  } catch (err) {
    if (cb) cb();
  }
}

function renderBoard() {
  if (!state || !layout || !tileLayout.length) return;
  const freeSet = new Set(E.freeIds(layout, state.remaining));
  const prevShake = {};
  const curTiles = (vm.data.game && vm.data.game.tiles) || [];
  for (let k = 0; k < curTiles.length; k++) if (curTiles[k].shake) prevShake[curTiles[k].id] = true;
  const tiles = [];
  for (let i = 0; i < layout.positions.length; i++) {
    const lay = tileLayout[i];
    const on = (state.remaining & bit(i)) !== B0;
    const freeNow = on && freeSet.has(i);
    const type = state.types[i];
    const isHint = on && ui.hintTile === i;
    tiles.push({
      id: i,
      type: type,
      on: on,
      free: freeNow,
      blocked: on && !freeNow,
      hint: isHint,
      shake: !!prevShake[i] && on,
      style: 'left:' + lay.x.toFixed(2) + 'px;top:' + lay.y.toFixed(2) + 'px;width:' + lay.w.toFixed(2) +
        'px;height:' + lay.h.toFixed(2) + 'px;z-index:' + (lay.z + (isHint ? 900 : 0)) + ';'
    });
  }
  setData({ 'game.tiles': tiles, 'game.hasHint': ui.hintTile !== null, 'game.hintTile': ui.hintTile });
}

function syncTray(idsOverride) {
  if (!state) return;
  const ts = trayGeom ? trayGeom.ts : 1;
  const list = idsOverride || state.tray;
  const cards = [];
  for (let idx = 0; idx < list.length; idx++) {
    const id = list[idx];
    const type = state.types[id];
    const x = (TRAY_PAD_X + idx * (TRAY_SLOT_W + TRAY_SLOT_GAP)) * ts;
    const y = TRAY_PAD_Y * ts;
    const entering = !!freshTrayIds && freshTrayIds.indexOf(id) >= 0;
    const isClearing = !!(clearing && clearing.ids.indexOf(id) >= 0);
    const delay = isClearing && clearing.delays ? (clearing.delays[id] || 0) : 0;
    let style = 'transform:translate(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px);width:' +
      (42 * ts).toFixed(2) + 'px;height:' + (50 * ts).toFixed(2) + 'px;';
    if (isClearing) style += 'animation-delay:' + delay + 'ms;';
    cards.push({ id: id, type: type, entering: entering, clearing: isClearing, style: style });
  }
  freshTrayIds = null;
  setData({ 'game.tray.cards': cards });
}

function updateTools() {
  const inactive = !state || ui.screen !== 'game';
  const locked = inactive || ui.busy || ui.dead || ui.complete || ui.overlay !== null;
  const hintsLimited = !!(layout && layout.cfg && layout.cfg.hints > 0);
  const outOfHints = hintsLimited && hintsLeft <= 0;
  const noBoard = !state || state.remaining === B0;
  setData({
    'game.hintDisabled': locked || noBoard || outOfHints,
    'game.hintHidden': !hintsLimited,
    'game.hintBadge': hintsLimited ? String(Math.max(0, hintsLeft)) : '',
    'game.hintEmpty': outOfHints,
    'game.undoDisabled': locked || history.length === 0,
    'game.shuffleDisabled': locked || noBoard || !state || state.shufflesLeft <= 0,
    'game.shuffleBadge': state ? String(state.shufflesLeft) : '3',
    'game.shuffleEmpty': !!state && state.shufflesLeft <= 0
  });
}

// =========================================================
// 开始一关 / 回首页
// =========================================================
function startLevel(idx) {
  idx = Math.max(0, Math.min(E.LEVEL_DEFS.length - 1, Number(idx) || 0));
  SFX.ensure();
  cancelPending();
  clearTileShakeTimers();
  closeOverlay(true);

  ui.token += 1;
  ui.busy = false;
  ui.dead = false;
  ui.complete = false;
  ui.hintTile = null;
  ui.lastBlockedAt = 0;
  ui.praiseOn = false;

  currentLevel = idx;
  layout = E.createLevel(idx, null, curDiff());
  hintsLeft = layout.cfg.hints > 0 ? layout.cfg.hints : Infinity;
  boardBox = getBoardBox(layout);
  state = E.cloneState(layout.initialState);
  history = [];
  meta = { hints: 0, undos: 0, shuffles: 0 };
  lastPraiseIndex = -1;
  tileLayout = [];
  trayGeom = null;
  freshTrayIds = null;
  clearing = null;

  ui.screen = 'game';
  const intro = idx === 0
    ? '「' + curDiffName() + '」第 1 关！点这张亮亮的喵卡，凑够 3 张一样的就会消失～'
    : '「' + curDiffName() + '」第 ' + (idx + 1) + ' 关啦！点亮亮的喵卡，凑够 3 张一样的就会消失～';

  setData({
    screen: 'game',
    overlay: null,
    confetti: [],
    'game.levelNum': '第 ' + (idx + 1) + ' 关',
    'game.levelName': curDiffName() + ' · ' + layout.cfg.name,
    'game.levelDot': LEVEL_COLORS[idx],
    'game.tiles': [],
    'game.hintTile': null,
    'game.hasHint': false,
    'game.shuffling': false,
    'game.coachText': intro,
    'game.coachReact': '',
    'game.bubbleSwap': false,
    'game.tray.cards': [],
    'game.tray.warn': false,
    'game.tray.shake': false,
    'game.hintShake': false,
    'game.shuffleShake': false
  }, function () {
    measureAndFit(function () {
      if (idx === 0 && ui.hintTile === null) {
        try {
          const fh = E.findHint(layout, state);
          if (fh.status === 'win' && fh.move >= 0) ui.hintTile = fh.move;
        } catch (err) { /* 忽略 */ }
      }
      renderBoard();
      syncTray(null);
      updateTools();
      setBubble(intro);
      coachReact('react-bounce');
    });
  });
}

function goHome() {
  cancelPending();
  clearTileShakeTimers();
  if (shuffleTimer) { clearTimeout(shuffleTimer); shuffleTimer = null; }
  closeOverlay(true);
  ui.token += 1;
  ui.busy = false;
  ui.dead = false;
  ui.complete = false;
  ui.hintTile = null;
  ui.overlay = null;
  ui.screen = 'home';
  clearing = null;
  freshTrayIds = null;
  setData({ screen: 'home', overlay: null, confetti: [], 'game.tray.warn': false });
  renderHome();
  setHomeBubble('一起凑三张吧！');
}

// =========================================================
// 玩家操作
// =========================================================
function pickPraise(type) {
  let i = Math.floor(Math.random() * PRAISE_TEXT.length);
  if (PRAISE_TEXT.length > 1 && i === lastPraiseIndex) i = (i + 1) % PRAISE_TEXT.length;
  lastPraiseIndex = i;
  return { text: PRAISE_TEXT[i].replace('%s', CATS[type].name) };
}

function pulseTileShake(tileId) {
  const key = 'game.tiles[' + tileId + '].shake';
  const on = {}; on[key] = true;
  setData(on);
  if (tileShakeTimers[tileId]) clearTimeout(tileShakeTimers[tileId]);
  tileShakeTimers[tileId] = setTimeout(function () {
    delete tileShakeTimers[tileId];
    const off = {}; off[key] = false;
    setData(off);
  }, 420);
}

function onTileClick(tileId) {
  if (!state || ui.busy || ui.dead || ui.complete || ui.overlay !== null || ui.screen !== 'game') return;
  if (!isOnBoard(tileId)) return;

  if (!E.isFree(layout, state.remaining, tileId)) {
    SFX.blocked();
    pulseTileShake(tileId);
    const now = Date.now();
    if (now - ui.lastBlockedAt > 2400) {
      ui.lastBlockedAt = now;
      const msgs = ['这张喵卡被压住啦，先点最上面亮亮的喵卡！', '这张还压着哦，先点亮亮的喵卡吧！'];
      setBubble(msgs[Math.floor(Math.random() * msgs.length)]);
      coachReact('react-wobble');
    }
    return;
  }

  const prevState = state;
  const res = E.pick(layout, state, tileId);
  if (!res) return;

  history.push(prevState);
  state = res.state;
  ui.hintTile = null;
  const token = ui.token;

  if (res.matched) {
    // 先让小朋友看清「三张凑齐了」，再“啵”地消失
    ui.busy = true;
    const preTray = prevState.tray.slice();
    let insAt = preTray.length;
    for (let k = preTray.length - 1; k >= 0; k--) {
      if (prevState.types[preTray[k]] === res.tileType) { insAt = k + 1; break; }
    }
    preTray.splice(insAt, 0, tileId);

    SFX.place();
    renderBoard();
    freshTrayIds = [tileId];
    syncTray(preTray);
    updateTools();

    clearTimer = setTimeout(function () {
      clearTimer = null;
      if (token !== ui.token || !alive) return;
      SFX.match();
      const praise = pickPraise(res.matchedType);
      setBubble(praise.text, { praise: true });
      coachReact('react-bounce');
      animateTrayClear(res.matchedIds, preTray, token);
    }, 160);
    return;
  }

  // 普通入盘
  SFX.tap();
  SFX.place();
  renderBoard();
  freshTrayIds = [tileId];
  syncTray(null);
  updateTools();

  if (res.dead) {
    ui.dead = true;
    ui.busy = true;
    updateTrayWarning(true);
    SFX.trayFull();
    setBubble('盘子装满啦！没关系，我们退回一步再试试～');
    coachReact('react-wobble');
    updateTools();
    deadTimer = setTimeout(function () {
      deadTimer = null;
      if (token === ui.token && alive) openDeadOverlay();
    }, 640);
    return;
  }

  const loadN = state.tray.length;
  updateTrayWarning(loadN >= 6);
  if (loadN === 7) {
    setBubble('盘子只剩 1 个空位啦！找一找能凑成三张的喵卡～');
    coachReact('react-wobble');
  } else if (history.length === 1) {
    setBubble(loadN === 1 ? '放进小盘子啦！再找两张一样的喵～' : '真棒！继续找一样的喵卡吧～');
  } else if (history.length === 2 && loadN < 3) {
    setBubble('继续找一样的喵卡，凑够三张就会消失哦～');
  } else if (loadN >= 6) {
    setBubble('盘子快满啦，先找能凑成三张的喵卡～');
    coachReact('react-wobble');
  } else if (ui.praiseOn) {
    setBubble('再找找一样的喵卡吧～');
  }
}

function animateTrayClear(matchedIds, preTray, token) {
  const delays = {};
  matchedIds.forEach(function (id, k) { delays[id] = k * 45; });
  clearing = { ids: matchedIds.slice(), delays: delays };
  syncTray(preTray);

  clearTimer = setTimeout(function () {
    clearTimer = null;
    if (token !== ui.token || !alive) return;
    clearing = null;
    syncTray(null);
    ui.busy = false;
    updateTrayWarning(state.tray.length >= 6 && state.remaining !== B0);
    updateTools();
    if (state.remaining === B0) onLevelComplete();
  }, 560);
}

function doUndo() {
  if (!history.length || ui.complete) return;
  if (ui.overlay && ui.overlay !== 'dead') return;
  cancelPending();
  state = history.pop();
  meta.undos += 1;
  ui.dead = false;
  ui.busy = false;
  ui.hintTile = null;
  clearing = null;
  if (ui.overlay) closeOverlay(true);
  updateTrayWarning(state.tray.length >= 6 && state.remaining !== B0);
  SFX.undo();
  coachReact('react-wobble');
  renderBoard();
  syncTray(null);
  updateTools();
  setBubble('退回一步啦！这次先找找能凑成三张的喵卡吧～');
}

function fallbackHint() {
  const free = E.freeIds(layout, state.remaining);
  if (!free.length) return -1;
  const trayCounts = {};
  for (let i = 0; i < state.tray.length; i++) {
    const tt = state.types[state.tray[i]];
    trayCounts[tt] = (trayCounts[tt] || 0) + 1;
  }
  let best = -1, bestScore = -1;
  for (let k = 0; k < free.length; k++) {
    const id = free[k];
    const t = state.types[id];
    let freeSame = 0;
    for (let j = 0; j < free.length; j++) if (state.types[free[j]] === t) freeSame++;
    const score = freeSame * 10 + (trayCounts[t] || 0) * 6 + (3 - ((trayCounts[t] || 0) + 1) % 3);
    if (score > bestScore) { bestScore = score; best = id; }
  }
  return best;
}

function consumeHint() {
  meta.hints += 1;
  if (layout && layout.cfg && layout.cfg.hints > 0) hintsLeft = Math.max(0, hintsLeft - 1);
  updateTools();
}

function doHint() {
  if (!state || ui.busy || ui.dead || ui.complete || ui.overlay !== null) return;

  if (ui.hintTile !== null) {
    const existing = ui.hintTile;
    if (isOnBoard(existing) && E.isFree(layout, state.remaining, existing)) {
      SFX.hint();
      setBubble('点这张闪一闪的「' + CATS[state.types[existing]].name + '」卡片就可以啦！');
      return;
    }
    ui.hintTile = null;
  }

  if (layout.cfg.hints > 0 && hintsLeft <= 0) {
    SFX.blocked();
    flashDataFlag('game.hintShake', 420, hintShakeStore);
    setBubble('提示用完啦！自己再找找看，或者用「悔一步」「洗牌」帮帮忙～');
    return;
  }

  let res;
  try { res = E.findHint(layout, state); } catch (err) { res = { status: 'unknown', move: -1 }; }

  if (res.status === 'win' && res.move >= 0) {
    consumeHint();
    ui.hintTile = res.move;
    SFX.hint();
    coachReact('react-bounce');
    renderBoard();
    setBubble('试试这张闪一闪的「' + CATS[state.types[res.move]].name + '」卡片！');
    return;
  }

  if (res.status === 'lose') {
    SFX.blocked();
    coachReact('react-wobble');
    updateTrayWarning(true);
    flashDataFlag('game.tray.shake', 450, trayShakeStore);
    setBubble('这个小盘子有点难…点「悔一步」或者「洗牌」来帮帮忙吧！');
    return;
  }

  // 极端情况下没算出来：给一个最像样的建议
  const fb = fallbackHint();
  if (fb >= 0) {
    consumeHint();
    ui.hintTile = fb;
    SFX.hint();
    coachReact('react-bounce');
    renderBoard();
    setBubble('先点这张闪一闪的「' + CATS[state.types[fb]].name + '」卡片试试看！');
  }
}

function doShuffle() {
  if (!state || ui.busy || ui.dead || ui.complete || ui.overlay !== null) return;
  if (state.shufflesLeft <= 0) {
    SFX.blocked();
    flashDataFlag('game.shuffleShake', 420, shuffleShakeStore);
    setBubble('洗牌用完啦！没关系，用「悔一步」也能帮上忙～');
    return;
  }

  const prevState = state;
  let res = null;
  try { res = E.reshuffle(layout, state); } catch (err) { res = null; }
  if (!res) {
    SFX.blocked();
    setBubble('现在先不用洗牌哦，再点几张喵卡试试看～');
    return;
  }

  history.push(prevState);
  state = res.state;
  meta.shuffles += 1;
  ui.hintTile = null;

  SFX.shuffle();
  coachReact('react-spin');
  setBubble('喵喵把喵卡重新摆好啦！再找找能凑成三张的喵卡～');

  flashDataFlag('game.shuffling', 560, shuffleShakeStore);

  renderBoard();
  updateTrayWarning(state.tray.length >= 6);
  updateTools();
}

// =========================================================
// 过关 / 盘子满
// =========================================================
function onLevelComplete() {
  if (!state || state.remaining !== B0) return;
  ui.complete = true;
  ui.busy = true;
  updateTools();
  updateTrayWarning(false);

  const d = curDiff();
  progress.stars[d][currentLevel] = 3;
  progress.unlocked[d] = Math.max(progress.unlocked[d], Math.min(3, currentLevel + 2));
  saveProgress();

  SFX.win();
  coachReact('react-bounce');
  const msg = currentLevel < 2 ? '太棒啦！这一关的喵喵都回家啦！' : '喵呜！' + curDiffName() + '难度三关全部通关，你太厉害啦！';
  setBubble(msg);

  const token = ui.token;
  completeTimer = setTimeout(function () {
    completeTimer = null;
    if (token === ui.token && alive) openCompleteOverlay();
  }, 720);
}

function makeConfetti(count) {
  const colors = ['#FF875C', '#FFC83D', '#6EC5F5', '#5BD0A6', '#FF86AC', '#9E82EA', '#E8C9A0'];
  const arr = [];
  for (let i = 0; i < count; i++) {
    const w = 7 + Math.random() * 8;
    const h = i % 4 === 1 ? w : w * 0.72;
    const left = 3 + Math.random() * 94;
    const dur = 1.9 + Math.random() * 1.2;
    const delay = Math.random() * 0.45;
    arr.push({
      id: i,
      style: 'left:' + left.toFixed(1) + '%;width:' + w.toFixed(1) + 'px;height:' + h.toFixed(1) +
        'px;background:' + colors[i % colors.length] + ';animation-duration:' + dur.toFixed(2) +
        's;animation-delay:' + delay.toFixed(2) + 's;'
    });
  }
  return arr;
}

function openCompleteOverlay() {
  if (!state || state.remaining !== B0 || ui.overlay) return;
  ui.overlay = 'complete';
  updateTools();

  const isFinal = currentLevel >= 2;
  const clean = meta.hints === 0 && meta.undos === 0 && meta.shuffles === 0;
  const sub = curDiffName() + '难度 · ' + (clean ? '全部自己完成，太厉害啦！' : '在喵喵的小帮手帮助下，顺利完成！');
  const title = isFinal ? '喵喵大胜利！' : '太棒啦！';
  const statMoves = '用了 ' + state.moves + ' 步';
  let statGroups = '消掉 ' + (layout.positions.length / 3) + ' 组喵喵';
  if (meta.hints > 0) statGroups += ' · 提示 ' + meta.hints + ' 次';

  setData({
    overlay: { type: 'complete', title: title, sub: sub, statMoves: statMoves, statGroups: statGroups, isFinal: isFinal },
    confetti: makeConfetti(isFinal ? 56 : 40)
  });
  if (confettiTimer) clearTimeout(confettiTimer);
  confettiTimer = setTimeout(function () {
    confettiTimer = null;
    setData({ confetti: [] });
  }, 4300);
}

function openDeadOverlay() {
  if (!state || !ui.dead || ui.overlay) return;
  ui.overlay = 'dead';
  updateTools();
  const canUndo = history.length > 0;
  setData({
    overlay: {
      type: 'dead',
      canUndo: canUndo,
      primaryLabel: canUndo ? '退一步（推荐）' : '重玩本关',
      primaryAction: canUndo ? 'dead-undo' : 'dead-restart'
    }
  });
}

function openHelp() {
  if (ui.overlay || ui.busy) return;
  ui.overlay = 'help';
  updateTools();
  setData({ overlay: { type: 'help' } });
}

function onOverlayAction(act) {
  if (act !== 'dead-undo') SFX.tap();
  switch (act) {
    case 'help-close':
      closeOverlay();
      break;
    case 'next':
      startLevel(currentLevel + 1);
      break;
    case 'replay':
      startLevel(currentLevel);
      break;
    case 'replay-first':
      startLevel(0);
      break;
    case 'home':
      goHome();
      break;
    case 'dead-undo':
      doUndo();
      break;
    case 'dead-restart':
      startLevel(currentLevel);
      break;
    default:
      break;
  }
}

// =========================================================
// 页面
// =========================================================
function winInfo() {
  try {
    if (typeof wx.getWindowInfo === 'function') {
      const info = wx.getWindowInfo();
      return { w: info.windowWidth || 375, h: info.windowHeight || 667 };
    }
    const info = wx.getSystemInfoSync();
    return { w: info.windowWidth || 375, h: info.windowHeight || 667 };
  } catch (err) {
    return { w: 375, h: 667 };
  }
}

let resizeHandler = null;

Page({
  data: {
    screen: 'home',
    winW: 375,
    winH: 667,
    soundOn: true,
    home: {
      logo: '/assets/logo.png',
      mascot: '/assets/mascot_idle.png',
      bubble: '一起凑三张吧！',
      bubbleAnim: false,
      diffChips: [],
      diffDesc: '',
      levelChips: [],
      startLabel: '开始玩',
      shakeChip: -1
    },
    game: {
      levelNum: '第 1 关',
      levelName: '',
      levelDot: '#FFD36B',
      coachText: '',
      coachReact: '',
      bubbleSwap: false,
      tiles: [],
      hintTile: null,
      hasHint: false,
      shuffling: false,
      hintShake: false,
      shuffleShake: false,
      tray: {
        w: 0, h: 0, innerW: 0, innerH: 0, slots: [], cards: [], warn: false, shake: false
      },
      hintDisabled: true, hintHidden: true, hintBadge: '', hintEmpty: false,
      undoDisabled: true,
      shuffleDisabled: true, shuffleBadge: '3', shuffleEmpty: false
    },
    overlay: null,
    confetti: []
  },

  onLoad: function () {
    vm = this;
    alive = true;
    progress = loadProgress();
    soundOn = progress.soundOn !== false;
    const info = winInfo();
    setData({ winW: info.w, winH: info.h, soundOn: soundOn });
    resizeHandler = function (res) {
      if (!alive) return;
      const size = res && res.size ? res.size : {};
      setData({ winW: size.windowWidth || vm.data.winW, winH: size.windowHeight || vm.data.winH });
      if (ui.screen === 'game' && layout) {
        setTimeout(function () {
          if (alive && ui.screen === 'game') measureAndFit(function () { renderBoard(); syncTray(null); });
        }, 60);
      }
    };
    try { wx.onWindowResize(resizeHandler); } catch (err) { /* 忽略 */ }
    try { wx.setKeepScreenOn({ keepScreenOn: true }); } catch (err) { /* 忽略 */ }
    renderHome();
    this.__miao = {
      snapshot: function () {
        return {
          level: currentLevel, difficulty: curDiff(), hintsLeft: hintsLeft,
          state: state ? E.cloneState(state) : null, layout: layout,
          busy: ui.busy, dead: ui.dead, complete: ui.complete, overlay: ui.overlay,
          hintTile: ui.hintTile, screen: ui.screen, historyLen: history.length
        };
      },
      canAct: function () {
        return !!state && !ui.busy && !ui.dead && !ui.complete && ui.overlay === null && ui.screen === 'game';
      },
      click: onTileClick,
      hint: doHint,
      undo: doUndo,
      shuffle: doShuffle,
      startLevel: startLevel,
      goHome: goHome,
      setDifficulty: function (d) {
        if (!E.DIFFICULTY_DEFS[d]) return;
        progress.difficulty = d;
        saveProgress();
        renderHome();
      }
    };
  },

  onUnload: function () {
    alive = false;
    cancelPending();
    clearTileShakeTimers();
    try { if (resizeHandler) wx.offWindowResize(resizeHandler); } catch (err) { /* 忽略 */ }
  },

  onShareAppMessage: function () {
    return { title: '喵了个喵 · 给 5 岁小朋友的轻松三消', path: '/pages/index/index' };
  },

  noop: function () {},

  // ---- 首页交互 ----
  onToggleSound: function () {
    SFX.ensure();
    toggleSound();
  },

  onDiffTap: function (e) {
    const d = e.currentTarget.dataset.diff;
    if (!E.DIFFICULTY_DEFS[d]) return;
    if (d === curDiff()) return;
    SFX.ensure();
    SFX.tap();
    progress.difficulty = d;
    saveProgress();
    renderHome();
    setHomeBubble(DIFF_SWITCH_MSG[d] || '换难度啦！');
  },

  onLevelChipTap: function (e) {
    const idx = Number(e.currentTarget.dataset.level);
    const unlocked = (idx + 1) <= curUnlocked() || curStars()[idx] >= 3;
    if (!unlocked) {
      SFX.blocked();
      setData({ 'home.shakeChip': idx });
      if (homeShakeTimer) clearTimeout(homeShakeTimer);
      homeShakeTimer = setTimeout(function () {
        homeShakeTimer = null;
        setData({ 'home.shakeChip': -1 });
      }, 420);
      const msg = '先通关第 ' + idx + ' 关，就能解锁下一关啦！';
      setHomeBubble(msg);
      return;
    }
    SFX.ensure();
    SFX.tap();
    startLevel(idx);
  },

  onStartTap: function () {
    SFX.ensure();
    SFX.tap();
    startLevel(recommendedLevel());
  },

  // ---- 游戏交互 ----
  onHomeTap: function () {
    SFX.tap();
    goHome();
  },

  onHelpTap: function () {
    SFX.tap();
    openHelp();
  },

  onTileTap: function (e) {
    const id = Number(e.currentTarget.dataset.id);
    onTileClick(id);
  },

  onHintTap: function () {
    doHint();
  },

  onUndoTap: function () {
    doUndo();
  },

  onShuffleTap: function () {
    doShuffle();
  },

  // ---- 弹层 ----
  onOverlayAction: function (e) {
    const act = e.currentTarget.dataset.action;
    if (act) onOverlayAction(act);
  },

  onBackdropTap: function () {
    if (ui.overlay === 'help') closeOverlay();
  }
});
