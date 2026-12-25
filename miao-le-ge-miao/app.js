/* =========================================================
   喵了个喵 · 交互与界面
   ========================================================= */
(function () {
  'use strict';

  var E = window.MiaoEngine;
  var INK = '#4A2A22';

  var CATS = {
    orange: { name: '毛子', color: '#F0741A', dark: '#C9570A', tint: '#F0741A' },
    pink:   { name: '奶糖', color: '#F0559A', dark: '#B22561', tint: '#FFD0E2' },
    blue:   { name: '布丁', color: '#4A78EC', dark: '#2443A8', tint: '#A6D6FF' },
    mint:   { name: '麦麦', color: '#119E77', dark: '#0B7458', tint: '#119E77' },
    purple: { name: '张飞', color: '#6B46D6', dark: '#4A2AA8', tint: '#6B46D6' },
    yellow: { name: '薯条', color: '#FFC21F', dark: '#D98A00', tint: '#FFEE9A' }
  };

  var LEVEL_NAMES = ['热身', '进阶', '挑战'];
  var DIFF_ORDER = E.DIFFICULTY_IDS || ['easy', 'standard', 'hard'];
  var DIFF_PIPS = { easy: 1, standard: 2, hard: 3 };
  var DIFF_SWITCH_MSG = {
    easy: '换成轻松难度啦，慢慢玩～',
    standard: '换成标准难度啦，动动小脑筋！',
    hard: '换成困难难度啦，小高手加油！'
  };
  var LEVEL_COLORS = ['#FFD36B', '#8FD4F6', '#FFA8C4'];
  var LEVEL_CHIP_COLORS = ['#FFD36B', '#8FD4F6', '#FFA8C4'];

  var TRAY_SLOT_W = 42;
  var TRAY_SLOT_H = 50;
  var TRAY_SLOT_GAP = 4.5;
  var TRAY_PAD_X = 40.25;
  var TRAY_PAD_Y = 13;

  var STORE_KEY = 'miao-le-ge-miao-progress-v2';
  var PRAISE_TEXT = [
    '太棒啦！三张「%s」消失啦！',
    '喵呜！三张「%s」凑齐啦！',
    '好厉害！三张「%s」一起飞走咯！',
    '找到啦！三张「%s」啵地消失！'
  ];
  var PRAISE_SPEECH = ['太棒啦！', '喵呜，三张一样，消掉啦！', '好厉害呀！', '找到啦，啵！'];
  var HAPPY_WORDS = ['太棒啦！', '真厉害！', '好聪明！', '喵呜！', '你真行！'];

  // ---------- 进度存取 ----------
  function defaultProgress() {
    var stars = {}, unlocked = {};
    DIFF_ORDER.forEach(function (d) { stars[d] = [0, 0, 0]; unlocked[d] = 1; });
    return { difficulty: E.DEFAULT_DIFFICULTY, stars: stars, unlocked: unlocked, soundOn: true };
  }
  function loadProgress() {
    var out = defaultProgress();
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return out;
      var p = JSON.parse(raw);
      if (p && E.DIFFICULTY_DEFS[p.difficulty]) out.difficulty = p.difficulty;
      DIFF_ORDER.forEach(function (d) {
        var ps = p && p.stars && p.stars[d];
        if (Array.isArray(ps)) {
          for (var i = 0; i < 3; i++) {
            var v = Number(ps[i]);
            out.stars[d][i] = v >= 3 ? 3 : (v > 0 ? Math.max(0, Math.floor(v)) : 0);
          }
        }
        var pu = p && p.unlocked ? Number(p.unlocked[d]) : NaN;
        if (Number.isFinite(pu)) out.unlocked[d] = Math.max(1, Math.min(3, Math.floor(pu)));
      });
      out.soundOn = !(p && p.soundOn === false);
      return out;
    } catch (err) {
      return out;
    }
  }
  function saveProgress() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(progress)); } catch (err) { /* 忽略隐私模式 */ }
  }

  // ---------- 运行状态 ----------
  var progress = loadProgress();
  var soundOn = progress.soundOn !== false;
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var currentLevel = 0;
  var layout = null;
  var state = null;
  var hintsLeft = Infinity;
  var history = [];
  var meta = { hints: 0, undos: 0, shuffles: 0 };
  var tileEls = new Map();
  var trayEls = new Map();
  var lastPraiseIndex = -1;
  var boardBox = null;

  function curDiff() {
    return E.DIFFICULTY_DEFS[progress.difficulty] ? progress.difficulty : E.DEFAULT_DIFFICULTY;
  }
  function curStars() { return progress.stars[curDiff()]; }
  function curUnlocked() { return progress.unlocked[curDiff()]; }
  function curDiffName() { return E.getDifficultyDef(curDiff()).name; }

  var ui = {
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

  var deadTimer = null;
  var completeTimer = null;
  var clearTimer = null;

  var dom = {};
  var DEBUG = false;
  try { DEBUG = new URLSearchParams(window.location.search).has('debug'); } catch (err) { DEBUG = false; }

  // =========================================================
  // SVG 素材
  // =========================================================
  var STAR4_CLIP = 'polygon(50% 0, 61% 37%, 100% 50%, 61% 63%, 50% 100%, 39% 63%, 0 50%, 39% 37%)';

  function starPathD(cx, cy, outer, inner) {
    var d = '';
    for (var i = 0; i < 10; i++) {
      var rad = (i % 2 === 0) ? outer : inner;
      var a = (-90 + i * 36) * Math.PI / 180;
      var x = cx + Math.cos(a) * rad;
      var y = cy + Math.sin(a) * rad;
      d += (i === 0 ? 'M' : 'L') + x.toFixed(2) + ' ' + y.toFixed(2);
    }
    return d + 'Z';
  }

  function pawShapeSVG(fill, stroke) {
    return '<svg viewBox="0 0 32 32" aria-hidden="true">' +
      '<ellipse cx="16" cy="21" rx="8" ry="6.4" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2.4"/>' +
      '<ellipse cx="7.4" cy="13.6" rx="3.1" ry="4.1" transform="rotate(-24 7.4 13.6)" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2.4"/>' +
      '<ellipse cx="12.6" cy="8.6" rx="3" ry="4" transform="rotate(-8 12.6 8.6)" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2.4"/>' +
      '<ellipse cx="19.4" cy="8.6" rx="3" ry="4" transform="rotate(8 19.4 8.6)" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2.4"/>' +
      '<ellipse cx="24.6" cy="13.6" rx="3.1" ry="4.1" transform="rotate(24 24.6 13.6)" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2.4"/>' +
      '</svg>';
  }

  function slotPawSVG() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<ellipse cx="12" cy="15.8" rx="5.6" ry="4.3" fill="#C58F59"/>' +
      '<ellipse cx="5.4" cy="10.2" rx="2.3" ry="3" transform="rotate(-24 5.4 10.2)" fill="#C58F59"/>' +
      '<ellipse cx="9.6" cy="6.3" rx="2.2" ry="2.9" transform="rotate(-8 9.6 6.3)" fill="#C58F59"/>' +
      '<ellipse cx="14.4" cy="6.3" rx="2.2" ry="2.9" transform="rotate(8 14.4 6.3)" fill="#C58F59"/>' +
      '<ellipse cx="18.6" cy="10.2" rx="2.3" ry="3" transform="rotate(24 18.6 10.2)" fill="#C58F59"/>' +
      '</svg>';
  }

  function lockSVG() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="#FFF4DC" stroke-width="2.8" stroke-linecap="round"/>' +
      '<rect x="5" y="10.2" width="14" height="10.6" rx="3.2" fill="#FFF4DC" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<circle cx="12" cy="15.5" r="1.7" fill="' + INK + '"/>' +
      '</svg>';
  }

  function handSVG() {
    return '<svg viewBox="0 0 48 48" aria-hidden="true">' +
      '<circle cx="24" cy="25" r="21" fill="#FFE15A" stroke="' + INK + '" stroke-width="3.4"/>' +
      '<path d="M25 7.2c-2.1 0-3.5 1.5-3.5 3.6v10.4l-1.1-1.7c-1.1-1.7-3.4-1.4-4.2.4-.4 1.1-.2 2.3.4 3.4l4 7c1.2 2.1 3 3.4 5.6 3.4h2.6c3.6 0 6.3-2.5 6.3-6.1v-5.1c0-1.7-1.2-2.8-2.8-2.8-.6 0-1.1.2-1.6.5-.4-1.4-1.5-2.3-3-2.3-.6 0-1.1.2-1.6.5V10.8c0-2.1-1.4-3.6-3.1-3.6Z" fill="#FFF8EA" stroke="' + INK + '" stroke-width="2.8" stroke-linejoin="round"/>' +
      '</svg>';
  }

  function iconSVG(name) {
    switch (name) {
      case 'soundOn':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.2v5.6h3.8l4.8 3.9V5.3L7.8 9.2H4Z" fill="currentColor" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M16.3 8.6a5 5 0 0 1 0 6.8M19 6a8.6 8.6 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
      case 'soundOff':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.2v5.6h3.8l4.8 3.9V5.3L7.8 9.2H4Z" fill="currentColor" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="m16.5 9.5 4.5 5M21 9.5l-4.5 5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>';
      case 'home':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.6 11.6 12 4l8.4 7.6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.2 10.4v8.9h11.6v-8.9" fill="#FFD36B" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M10 19.3v-4.8h4v4.8" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"/></svg>';
      case 'help':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#FFE5BE" stroke="currentColor" stroke-width="2.4"/><path d="M9.4 9.3a2.7 2.7 0 1 1 4 2.4c-.9.5-1.4 1-1.4 2" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><circle cx="12" cy="16.9" r="1.25" fill="currentColor"/></svg>';
      case 'starFull':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + starPathD(12, 12.6, 9.8, 4.8) + '" fill="#FFC83D" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/><path d="M9 10.5c.9-.9 2-1.2 3-1.1" fill="none" stroke="#FFF4C4" stroke-width="1.6" stroke-linecap="round"/></svg>';
      case 'starEmpty':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + starPathD(12, 12.6, 9.2, 4.5) + '" fill="#F5E9DB" stroke="#C8AC96" stroke-width="2.2" stroke-linejoin="round"/></svg>';
      case 'starBig':
        return '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="' + starPathD(24, 25, 21, 10.2) + '" fill="#FFD23F" stroke="' + INK + '" stroke-width="4.2" stroke-linejoin="round"/><path d="M17 18.5c2-1.8 4.5-2.4 6.8-2.1" fill="none" stroke="#FFF7D6" stroke-width="3.2" stroke-linecap="round"/><circle cx="19.5" cy="26" r="1.6" fill="' + INK + '"/><circle cx="28.5" cy="26" r="1.6" fill="' + INK + '"/><path d="M21 31.2q3 2.6 6 0" fill="none" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round"/></svg>';
      case 'lockSmall':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="3" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
      default:
        return '';
    }
  }

  function badgeSVG(type) {
    switch (type) {
      case 'orange':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.8 12.2C5.4 7.4 11.2 6 15.6 8.4c1.3.7 2.2 1.8 2.8 3.4-.6 1.6-1.5 2.7-2.8 3.4-4.4 2.4-10.2 1-12.8-3.8Z" fill="#FF9838" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/><path d="M18.4 11.8 21.8 8.2v7.6Z" fill="#FFB35C" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/><circle cx="7.6" cy="11.4" r="1.15" fill="' + INK + '"/><path d="M10 14.2q1.5 1.4 3 0" fill="none" stroke="' + INK + '" stroke-width="1.4" stroke-linecap="round"/></svg>';
      case 'pink':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.6S3.6 15.3 3.6 9.2c0-3.1 2.4-5.2 5-5.2 1.5 0 2.7.8 3.4 2 .7-1.2 1.9-2 3.4-2 2.6 0 5 2.1 5 5.2 0 6.1-8.4 11.4-8.4 11.4Z" fill="#F0407A" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/></svg>';
      case 'blue':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + starPathD(12, 12.4, 10, 4.6) + '" fill="#FFC83D" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/></svg>';
      case 'mint':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="#FFFFFF" stroke="' + INK + '" stroke-width="1.8"><circle cx="12" cy="6" r="4.2"/><circle cx="17.8" cy="10.1" r="4.2"/><circle cx="15.6" cy="16.8" r="4.2"/><circle cx="8.4" cy="16.8" r="4.2"/><circle cx="6.2" cy="10.1" r="4.2"/></g><circle cx="12" cy="12" r="3.4" fill="#FFD34D" stroke="' + INK + '" stroke-width="1.8"/></svg>';
      case 'purple':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="rgba(255,255,255,.55)" stroke="#241050" stroke-width="2.1"><circle cx="7.4" cy="13" r="4.4"/><circle cx="16.6" cy="13" r="4.4"/></g><path d="M11.6 12.4q.4-1 1.2 0" fill="none" stroke="#241050" stroke-width="2" stroke-linecap="round"/></svg>';
      case 'yellow':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><g stroke="' + INK + '" stroke-width="1.6" stroke-linejoin="round"><rect x="7" y="2.8" width="3.2" height="9.4" rx="1.2" fill="#FFE04A"/><rect x="10.6" y="1.4" width="3.2" height="10.8" rx="1.2" fill="#FFE04A"/><rect x="14.2" y="3.4" width="3.2" height="8.8" rx="1.2" fill="#FFE04A"/><path d="M4.4 10.2h15.2l-1.7 9.6H6.1Z" fill="#F0473F"/></g><path d="M8.2 13.4q3.8 2.2 7.6 0" fill="none" stroke="#FFD9D4" stroke-width="1.6" stroke-linecap="round"/></svg>';
      default:
        return '';
    }
  }

  // 六只猫的造型各不相同：橘白虎斑 / 波斯卷毛 / 蓝身暹罗 / 折耳 / 眼镜胡子 / 炸毛薯条
  function catSVG(type) {
    if (type === 'orange') {
      // 毛子：奶油橘白猫 + 头顶绿芽 + 橘色额盖与虎斑纹
      return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
        '<path d="M50 29 Q50 17 48 8" fill="none" stroke="#3F9E5A" stroke-width="4.6" stroke-linecap="round"/>' +
        '<path d="M49 12 C41 3 29 5 25 12 C33 18 42 18 49 12 Z" fill="#6DCC73" stroke="' + INK + '" stroke-width="3.2" stroke-linejoin="round"/>' +
        '<path d="M49 11 C57 2 69 4 73 11 C66 17 57 17 49 11 Z" fill="#86D685" stroke="' + INK + '" stroke-width="3.2" stroke-linejoin="round"/>' +
        '<path d="M18.5 46 L15.5 14.5 Q15.2 10 19.5 12.6 L45 28 Z" fill="#F58A1F" stroke="' + INK + '" stroke-width="4.8" stroke-linejoin="round"/>' +
        '<path d="M81.5 46 L84.5 14.5 Q84.8 10 80.5 12.6 L55 28 Z" fill="#F58A1F" stroke="' + INK + '" stroke-width="4.8" stroke-linejoin="round"/>' +
        '<path d="M24 36 L22.4 21.5 L37 30 Z" fill="#FFD3A6"/>' +
        '<path d="M76 36 L77.6 21.5 L63 30 Z" fill="#FFD3A6"/>' +
        '<path d="M50 25 C73 25 87 40 87 59 C87 79 71 90 50 90 C29 90 13 79 13 59 C13 40 27 25 50 25 Z" fill="#FFF1DC" stroke="' + INK + '" stroke-width="4.8" stroke-linejoin="round"/>' +
        '<path d="M23 47 C28 32 38 27 50 27 C62 27 72 32 77 47 C68 42 60 40 50 40 C40 40 32 42 23 47 Z" fill="#F58A1F"/>' +
        '<path d="M39 31 Q40 38 43 44 M50 29 L50 44 M61 31 Q60 38 57 44" fill="none" stroke="#C9570A" stroke-width="5" stroke-linecap="round"/>' +
        '<ellipse cx="50" cy="73" rx="20" ry="13.5" fill="#FFFFFF"/>' +
        '<ellipse cx="27" cy="69" rx="5.6" ry="3.8" fill="#FF8A6B" opacity=".5"/>' +
        '<ellipse cx="73" cy="69" rx="5.6" ry="3.8" fill="#FF8A6B" opacity=".5"/>' +
        '<ellipse cx="37" cy="59" rx="4.9" ry="6.2" fill="#3A241E"/>' +
        '<ellipse cx="63" cy="59" rx="4.9" ry="6.2" fill="#3A241E"/>' +
        '<circle cx="35.3" cy="56.6" r="1.9" fill="#fff"/>' +
        '<circle cx="61.3" cy="56.6" r="1.9" fill="#fff"/>' +
        '<path d="M8.5 63.5 L20 66.2 M8.5 73 L20 72 M91.5 63.5 L80 66.2 M91.5 73 L80 72" fill="none" stroke="' + INK + '" stroke-width="2.3" stroke-linecap="round" opacity=".78"/>' +
        '<path d="M46 66.2 Q50 63.2 54 66.2 Q52.2 70.2 50 70.2 Q47.8 70.2 46 66.2 Z" fill="#FF7D95" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M50 70.2 Q47.2 76 42.2 73.2 M50 70.2 Q52.8 76 57.8 73.2" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>' +
        '</svg>';
    }
    if (type === 'pink') {
      // 奶糖：粉红波斯猫，云朵一样的卷毛大围脖 + 大蝴蝶结
      var mane = '';
      var mp = [[50, 29], [62, 32], [71, 41], [74.5, 54], [71, 67], [62, 76], [50, 79], [38, 76], [29, 67], [25.5, 54], [29, 41], [38, 32]];
      for (var i = 0; i < mp.length; i++) {
        mane += '<circle cx="' + mp[i][0] + '" cy="' + mp[i][1] + '" r="10.2"/>';
      }
      return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
        '<path d="M25 35 L16.5 11 Q15 6 20 8.2 L39 20.5 Z" fill="#FF7FB4" stroke="' + INK + '" stroke-width="4.4" stroke-linejoin="round"/>' +
        '<path d="M75 35 L83.5 11 Q85 6 80 8.2 L61 20.5 Z" fill="#FF7FB4" stroke="' + INK + '" stroke-width="4.4" stroke-linejoin="round"/>' +
        '<path d="M22.6 26 L19.8 13.6 L31 19.6 Z" fill="#FFD0E2"/>' +
        '<path d="M77.4 26 L80.2 13.6 L69 19.6 Z" fill="#FFD0E2"/>' +
        '<g fill="#FFF4F9" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round">' + mane + '</g>' +
        '<circle cx="50" cy="55" r="23" fill="#FF7FB4" stroke="' + INK + '" stroke-width="4.4"/>' +
        '<ellipse cx="29.5" cy="63" rx="4.8" ry="3.2" fill="#FF3D86" opacity=".45"/>' +
        '<ellipse cx="70.5" cy="63" rx="4.8" ry="3.2" fill="#FF3D86" opacity=".45"/>' +
        '<ellipse cx="38.5" cy="53" rx="5.4" ry="6.4" fill="#3A1728"/>' +
        '<ellipse cx="61.5" cy="53" rx="5.4" ry="6.4" fill="#3A1728"/>' +
        '<circle cx="36.6" cy="50.4" r="2.1" fill="#fff"/>' +
        '<circle cx="59.6" cy="50.4" r="2.1" fill="#fff"/>' +
        '<circle cx="40.4" cy="55.6" r="1" fill="#fff" opacity=".85"/>' +
        '<circle cx="63.4" cy="55.6" r="1" fill="#fff" opacity=".85"/>' +
        '<path d="M47.2 61.2 Q50 59.2 52.8 61.2 Q51.4 64.8 50 64.8 Q48.6 64.8 47.2 61.2 Z" fill="#E8336F" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M50 64.8 Q47.6 69.6 43.6 67.6 M50 64.8 Q52.4 69.6 56.4 67.6" fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M25 61 L14 59 M25 67 L15 68 M75 61 L86 59 M75 67 L85 68" fill="none" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round" opacity=".65"/>' +
        '<g transform="translate(50 11.5) scale(.82)">' +
        '<path d="M0 0 C-9 -9 -22 -8 -21 3 C-20 11 -8 10 0 4 Z" fill="#E8336F" stroke="' + INK + '" stroke-width="3.8" stroke-linejoin="round"/>' +
        '<path d="M0 0 C9 -9 22 -8 21 3 C20 11 8 10 0 4 Z" fill="#E8336F" stroke="' + INK + '" stroke-width="3.8" stroke-linejoin="round"/>' +
        '<circle cx="0" cy="1.4" r="5.4" fill="#FF6FA0" stroke="' + INK + '" stroke-width="3.4"/>' +
        '</g>' +
        '</svg>';
    }
    if (type === 'blue') {
      // 布丁：蓝身暹罗猫，高尖耳 + 瘦长脸 + 脸颊毛簇 + 金色杏仁眼 + 星星发卡
      return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
        '<path d="M31 41 L19.5 8 Q18 3.5 22.5 5.5 L48 22 Z" fill="#4A78EC" stroke="' + INK + '" stroke-width="4.8" stroke-linejoin="round"/>' +
        '<path d="M69 41 L80.5 8 Q82 3.5 77.5 5.5 L52 22 Z" fill="#4A78EC" stroke="' + INK + '" stroke-width="4.8" stroke-linejoin="round"/>' +
        '<path d="M31 35 L25 14.5 L41 25 Z" fill="#2443A8"/>' +
        '<path d="M69 35 L75 14.5 L59 25 Z" fill="#2443A8"/>' +
        '<path d="M24 64 L11 68 L23 74 Z" fill="#4A78EC" stroke="' + INK + '" stroke-width="4.2" stroke-linejoin="round"/>' +
        '<path d="M76 64 L89 68 L77 74 Z" fill="#4A78EC" stroke="' + INK + '" stroke-width="4.2" stroke-linejoin="round"/>' +
        '<path d="M50 23 C67 23 78 37 78 57 C78 76 66 89 50 89 C34 89 22 76 22 57 C22 37 33 23 50 23 Z" fill="#4A78EC" stroke="' + INK + '" stroke-width="4.8" stroke-linejoin="round"/>' +
        '<path d="M39 29 Q39.6 37 42 43 M50 26 L50 41 M61 29 Q60.4 37 58 43" fill="none" stroke="#2443A8" stroke-width="5" stroke-linecap="round"/>' +
        '<ellipse cx="50" cy="72" rx="17.5" ry="12.5" fill="#FFF2DE"/>' +
        '<ellipse cx="37.5" cy="56" rx="6" ry="7" fill="#FFD84A" stroke="' + INK + '" stroke-width="2.8"/>' +
        '<ellipse cx="62.5" cy="56" rx="6" ry="7" fill="#FFD84A" stroke="' + INK + '" stroke-width="2.8"/>' +
        '<ellipse cx="37.5" cy="56.6" rx="2.6" ry="4.4" fill="#2A1A12"/>' +
        '<ellipse cx="62.5" cy="56.6" rx="2.6" ry="4.4" fill="#2A1A12"/>' +
        '<circle cx="36" cy="53.8" r="1.9" fill="#fff"/>' +
        '<circle cx="61" cy="53.8" r="1.9" fill="#fff"/>' +
        '<path d="M46.8 65.6 Q50 63.8 53.2 65.6 Q51.6 69 50 69 Q48.4 69 46.8 65.6 Z" fill="#2443A8" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M50 69 Q47.4 74 43 71.8 M50 69 Q52.6 74 57 71.8" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path d="M18 62 L8 60 M18 68 L9 69.5 M82 62 L92 60 M82 68 L91 69.5" fill="none" stroke="' + INK + '" stroke-width="2.3" stroke-linecap="round" opacity=".75"/>' +
        '<g transform="translate(73 30) rotate(14)"><path d="' + starPathD(0, 0, 8.6, 3.8) + '" fill="#FFD23F" stroke="' + INK + '" stroke-width="2.8" stroke-linejoin="round"/></g>' +
        '</svg>';
    }
    if (type === 'mint') {
      // 麦麦：苏格兰折耳猫，圆脑袋 + 两只折下的小耳朵 + 耳畔小花
      var petals = '';
      var angs = [-90, -18, 54, 126, 198];
      for (var j = 0; j < angs.length; j++) {
        var a = angs[j] * Math.PI / 180;
        petals += '<circle cx="' + (7.6 * Math.cos(a)).toFixed(2) + '" cy="' + (7.6 * Math.sin(a)).toFixed(2) + '" r="5.9" fill="#FFFFFF" stroke="' + INK + '" stroke-width="3"/>';
      }
      return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
        '<path d="M37 35 C29 22 15 19 10 27 C5 35 12 44 25 43 C32 42.4 37 39.5 37 35 Z" fill="#C6F7E5" stroke="' + INK + '" stroke-width="4.4" stroke-linejoin="round"/>' +
        '<path d="M63 35 C71 22 85 19 90 27 C95 35 88 44 75 43 C68 42.4 63 39.5 63 35 Z" fill="#C6F7E5" stroke="' + INK + '" stroke-width="4.4" stroke-linejoin="round"/>' +
        '<path d="M16 31 Q19 37 27 38" fill="none" stroke="#7FE0C2" stroke-width="3.4" stroke-linecap="round"/>' +
        '<path d="M84 31 Q81 37 73 38" fill="none" stroke="#7FE0C2" stroke-width="3.4" stroke-linecap="round"/>' +
        '<circle cx="50" cy="57" r="32.5" fill="#C6F7E5" stroke="' + INK + '" stroke-width="4.8"/>' +
        '<path d="M42 29 Q44 36 41 42 M58 29 Q56 36 59 42" fill="none" stroke="#1F8E6C" stroke-width="4.4" stroke-linecap="round"/>' +
        '<ellipse cx="50" cy="72" rx="19" ry="13" fill="#F8FFFC"/>' +
        '<ellipse cx="28" cy="68" rx="5.4" ry="3.6" fill="#FF8FA8" opacity=".55"/>' +
        '<ellipse cx="72" cy="68" rx="5.4" ry="3.6" fill="#FF8FA8" opacity=".55"/>' +
        '<ellipse cx="37" cy="58" rx="5.2" ry="6.4" fill="#3A241E"/>' +
        '<ellipse cx="63" cy="58" rx="5.2" ry="6.4" fill="#3A241E"/>' +
        '<circle cx="35.2" cy="55.4" r="2.1" fill="#fff"/>' +
        '<circle cx="61.2" cy="55.4" r="2.1" fill="#fff"/>' +
        '<circle cx="39" cy="60.4" r="1" fill="#fff" opacity=".85"/>' +
        '<circle cx="65" cy="60.4" r="1" fill="#fff" opacity=".85"/>' +
        '<path d="M47 65.6 Q50 63.8 53 65.6 Q51.6 68.8 50 68.8 Q48.4 68.8 47 65.6 Z" fill="#FF8FA8" stroke="' + INK + '" stroke-width="2.3" stroke-linejoin="round"/>' +
        '<path d="M50 68.8 Q47.6 73.2 43.6 71.2 M50 68.8 Q52.4 73.2 56.4 71.2" fill="none" stroke="' + INK + '" stroke-width="2.5" stroke-linecap="round"/>' +
        '<path d="M15 62 L6 61 M15 68 L7 70 M85 62 L94 61 M85 68 L93 70" fill="none" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round" opacity=".65"/>' +
        '<g transform="translate(76 23)">' + petals + '<circle r="4.4" fill="#FFD34D" stroke="' + INK + '" stroke-width="2.6"/></g>' +
        '</svg>';
    }
    if (type === 'purple') {
      // 张飞：方脸紫白猫，戴大圆眼镜、粗黑眉毛、翘八字胡
      return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
        '<path d="M18 45 L15 14.5 Q15 10.5 19.2 12.8 L44 28.5 Z" fill="#F2E8FF" stroke="' + INK + '" stroke-width="4.8" stroke-linejoin="round"/>' +
        '<path d="M82 45 L85 14.5 Q85 10.5 80.8 12.8 L56 28.5 Z" fill="#F2E8FF" stroke="' + INK + '" stroke-width="4.8" stroke-linejoin="round"/>' +
        '<path d="M23.4 36 L22 21.5 L36.5 29.5 Z" fill="#C9AFFF"/>' +
        '<path d="M76.6 36 L78 21.5 L63.5 29.5 Z" fill="#C9AFFF"/>' +
        '<path d="M50 25 C73 25 87 35 87 53 C87 76 72 90 50 90 C28 90 13 76 13 53 C13 35 27 25 50 25 Z" fill="#F2E8FF" stroke="' + INK + '" stroke-width="4.8" stroke-linejoin="round"/>' +
        '<ellipse cx="24" cy="74" rx="5.4" ry="3.6" fill="#FF8FA8" opacity=".55"/>' +
        '<ellipse cx="76" cy="74" rx="5.4" ry="3.6" fill="#FF8FA8" opacity=".55"/>' +
        '<ellipse cx="50" cy="73" rx="18" ry="12.5" fill="#FFFBF2"/>' +
        '<ellipse cx="37" cy="58" rx="4.4" ry="5.4" fill="#241050"/>' +
        '<ellipse cx="63" cy="58" rx="4.4" ry="5.4" fill="#241050"/>' +
        '<circle cx="35.6" cy="56" r="1.7" fill="#fff"/>' +
        '<circle cx="61.6" cy="56" r="1.7" fill="#fff"/>' +
        '<circle cx="37" cy="58" r="12" fill="rgba(255,255,255,.42)" stroke="#241050" stroke-width="4.2"/>' +
        '<circle cx="63" cy="58" r="12" fill="rgba(255,255,255,.42)" stroke="#241050" stroke-width="4.2"/>' +
        '<path d="M48.8 57 Q50 54.8 51.2 57" fill="none" stroke="#241050" stroke-width="3.4" stroke-linecap="round"/>' +
        '<path d="M25 57 L18.5 53.5 M75 57 L81.5 53.5" fill="none" stroke="#241050" stroke-width="3.6" stroke-linecap="round"/>' +
        '<path d="M30.5 52.5 Q33 49.8 36 49.4 M56.5 52.5 Q59 49.8 62 49.4" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".9"/>' +
        '<path d="M24.5 42.5 L44 39 M75.5 42.5 L56 39" fill="none" stroke="#241050" stroke-width="6.4" stroke-linecap="round"/>' +
        '<path d="M47 65 Q50 63.2 53 65 Q51.6 68.4 50 68.4 Q48.4 68.4 47 65 Z" fill="#E8658C" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M48.5 70.5 C44 67.4 36 68 31 73.5 C27.5 77.5 29.5 83 34.5 82.5 C38.5 82 40 78 37.2 75.6" fill="none" stroke="#241050" stroke-width="4.2" stroke-linecap="round"/>' +
        '<path d="M51.5 70.5 C56 67.4 64 68 69 73.5 C72.5 77.5 70.5 83 65.5 82.5 C61.5 82 60 78 62.8 75.6" fill="none" stroke="#241050" stroke-width="4.2" stroke-linecap="round"/>' +
        '</svg>';
    }
    // yellow = 薯条：金黄炸毛猫，脸颊毛尖尖 + 大笑脸 + 头顶薯条盒
    return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
      '<path d="M19 46 L16 15 Q16 10.5 20 13 L45 28 Z" fill="#FFC21F" stroke="' + INK + '" stroke-width="4.8" stroke-linejoin="round"/>' +
      '<path d="M81 46 L84 15 Q84 10.5 80 13 L55 28 Z" fill="#FFC21F" stroke="' + INK + '" stroke-width="4.8" stroke-linejoin="round"/>' +
      '<path d="M24 36 L22.6 21.5 L37 29.5 Z" fill="#FFF0B8"/>' +
      '<path d="M76 36 L77.4 21.5 L63 29.5 Z" fill="#FFF0B8"/>' +
      '<path d="M50 25 C69 25 82 36 84 52 L92 57 L84 62 L90 70 L81 74 C77 84 65 90 50 90 C35 90 23 84 19 74 L10 70 L16 62 L8 57 L16 52 C18 36 31 25 50 25 Z" fill="#FFC21F" stroke="' + INK + '" stroke-width="4.8" stroke-linejoin="round"/>' +
      '<path d="M41 31 Q42 38 44 44 M50 28 L50 43 M59 31 Q58 38 56 44" fill="none" stroke="#D98A00" stroke-width="5" stroke-linecap="round"/>' +
      '<ellipse cx="50" cy="73" rx="19" ry="13" fill="#FFF7E0"/>' +
      '<ellipse cx="27" cy="68" rx="5.4" ry="3.6" fill="#FF8A5C" opacity=".55"/>' +
      '<ellipse cx="73" cy="68" rx="5.4" ry="3.6" fill="#FF8A5C" opacity=".55"/>' +
      '<ellipse cx="37" cy="58" rx="5.2" ry="6.4" fill="#3A241E"/>' +
      '<ellipse cx="63" cy="58" rx="5.2" ry="6.4" fill="#3A241E"/>' +
      '<circle cx="35.2" cy="55.4" r="2.1" fill="#fff"/>' +
      '<circle cx="61.2" cy="55.4" r="2.1" fill="#fff"/>' +
      '<circle cx="39" cy="60.4" r="1" fill="#fff" opacity=".85"/>' +
      '<circle cx="65" cy="60.4" r="1" fill="#fff" opacity=".85"/>' +
      '<path d="M47 65 Q50 63.2 53 65 Q51.6 68.2 50 68.2 Q48.4 68.2 47 65 Z" fill="#FF7D70" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M42.5 70.5 Q50 73 57.5 70.5 Q56 80 50 80 Q44 80 42.5 70.5 Z" fill="#8A3A2E" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M45.5 76 Q50 73.4 54.5 76 Q52.6 80 50 80 Q47.4 80 45.5 76 Z" fill="#FF8FA8"/>' +
      '<path d="M16 63 L7 61 M16 69 L8 71 M84 63 L93 61 M84 69 L92 71" fill="none" stroke="' + INK + '" stroke-width="2.3" stroke-linecap="round" opacity=".75"/>' +
      '<g transform="translate(50 12) rotate(-8)">' +
      '<g fill="#FFE04A" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"><rect x="-11" y="-6" width="5" height="12" rx="1.6"/><rect x="-3" y="-9" width="5" height="15" rx="1.6"/><rect x="5" y="-5" width="5" height="11" rx="1.6"/></g>' +
      '<path d="M-14 4 L14 4 L10.5 22 L-10.5 22 Z" fill="#F0473F" stroke="' + INK + '" stroke-width="3.2" stroke-linejoin="round"/>' +
      '<path d="M-7.6 10 Q0 14.8 7.6 10" fill="none" stroke="#FFD9D4" stroke-width="2.4" stroke-linecap="round"/>' +
      '</g>' +
      '</svg>';
  }

  function cardFaceHTML(type) {
    return '<span class="tile-face">' +
      '<span class="tile-bg"></span>' +
      '<span class="tile-badge">' + badgeSVG(type) + '</span>' +
      '<span class="tile-cat">' + catSVG(type) + '</span>' +
      '<span class="tile-name">' + CATS[type].name + '</span>' +
      '</span>';
  }

  function miniFaceHTML(type) {
    return '<span class="tile-face mini-face">' +
      '<span class="tile-bg"></span>' +
      '<span class="tile-badge">' + badgeSVG(type) + '</span>' +
      '<span class="tile-cat">' + catSVG(type) + '</span>' +
      '</span>';
  }

  function mascotFullSVG(mood) {
    var body = '#FF9F47', dark = '#D96412', cream = '#FFF4E2';
    var joy = mood === 'joy';
    var eyes;
    if (joy) {
      eyes = '<path d="M82 94 Q94 80 106 94 M134 94 Q146 80 158 94" fill="none" stroke="#3A241E" stroke-width="6.6" stroke-linecap="round"/>';
    } else {
      eyes = '<ellipse cx="94" cy="92" rx="7.6" ry="9.8" fill="#3A241E"/><ellipse cx="146" cy="92" rx="7.6" ry="9.8" fill="#3A241E"/>' +
        '<circle cx="91.4" cy="88.2" r="3.1" fill="#fff"/><circle cx="143.4" cy="88.2" r="3.1" fill="#fff"/>' +
        '<circle cx="96.6" cy="95.8" r="1.5" fill="#fff" opacity=".7"/><circle cx="148.6" cy="95.8" r="1.5" fill="#fff" opacity=".7"/>';
    }
    var mouth;
    if (joy) {
      mouth = '<path d="M105 110 Q120 117 135 110 Q133 131 120 131 Q107 131 105 110 Z" fill="#7B2D33" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/>' +
        '<path d="M110 124 Q120 118 130 124 Q127 132 120 132 Q113 132 110 124 Z" fill="#FF8FA5"/>';
    } else {
      mouth = '<path d="M120 107 Q114 117 105 112 M120 107 Q126 117 135 112" fill="none" stroke="' + INK + '" stroke-width="4.2" stroke-linecap="round"/>';
    }
    return '<svg class="mascot-svg" viewBox="0 0 240 250" aria-hidden="true" focusable="false">' +
      '<ellipse cx="120" cy="237" rx="78" ry="9" fill="rgba(74,42,34,.13)"/>' +
      // 尾巴
      '<path d="M172 194 C208 198 224 172 212 142 C207 128 194 124 186 131" fill="none" stroke="' + INK + '" stroke-width="21" stroke-linecap="round"/>' +
      '<path d="M172 194 C208 198 224 172 212 142 C207 128 194 124 186 131" fill="none" stroke="' + body + '" stroke-width="11" stroke-linecap="round"/>' +
      '<path d="M195 128 C201 124 209 127 213 134" fill="none" stroke="' + cream + '" stroke-width="11" stroke-linecap="round"/>' +
      // 身体
      '<ellipse cx="120" cy="180" rx="66" ry="52" fill="' + body + '" stroke="' + INK + '" stroke-width="6.5"/>' +
      '<ellipse cx="120" cy="194" rx="39" ry="32" fill="' + cream + '"/>' +
      // 脚
      '<ellipse cx="82" cy="226" rx="24" ry="14" fill="' + body + '" stroke="' + INK + '" stroke-width="6"/>' +
      '<ellipse cx="158" cy="226" rx="24" ry="14" fill="' + body + '" stroke="' + INK + '" stroke-width="6"/>' +
      '<path d="M74 226v6M84 226v6M150 226v6M160 226v6" fill="none" stroke="' + INK + '" stroke-width="3.2" stroke-linecap="round" opacity=".55"/>' +
      // 项圈和铃铛
      '<path d="M71 133 Q120 158 169 133" fill="none" stroke="' + INK + '" stroke-width="18" stroke-linecap="round"/>' +
      '<path d="M71 133 Q120 158 169 133" fill="none" stroke="#EC5D5B" stroke-width="10" stroke-linecap="round"/>' +
      '<circle cx="120" cy="149" r="12.5" fill="#FFD34D" stroke="' + INK + '" stroke-width="4.5"/>' +
      '<path d="M113 147 Q120 152.5 127 147" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>' +
      '<circle cx="115.6" cy="143.4" r="3" fill="#FFF6C9"/>' +
      // 耳朵
      '<path d="M50 76 L38 26 Q36 20 43 23 L86 46 Z" fill="' + body + '" stroke="' + INK + '" stroke-width="6.5" stroke-linejoin="round"/>' +
      '<path d="M190 76 L202 26 Q204 20 197 23 L154 46 Z" fill="' + body + '" stroke="' + INK + '" stroke-width="6.5" stroke-linejoin="round"/>' +
      '<path d="M55 62 L48 36 L75 50 Z" fill="#FFB3C1"/>' +
      '<path d="M185 62 L192 36 L165 50 Z" fill="#FFB3C1"/>' +
      // 头
      '<path d="M120 30 C165 30 190 56 190 94 C190 130 162 148 120 148 C78 148 50 130 50 94 C50 56 75 30 120 30 Z" fill="' + body + '" stroke="' + INK + '" stroke-width="6.5" stroke-linejoin="round"/>' +
      // 额头花纹
      '<path d="M96 43 Q97 56 101 66 M120 38 L120 64 M144 43 Q143 56 139 66" fill="none" stroke="' + dark + '" stroke-width="7" stroke-linecap="round"/>' +
      // 口鼻区和腮红
      '<ellipse cx="120" cy="114" rx="33" ry="23" fill="' + cream + '"/>' +
      '<ellipse cx="78" cy="108" rx="11" ry="6.5" fill="#FF7F99" opacity=".5"/>' +
      '<ellipse cx="162" cy="108" rx="11" ry="6.5" fill="#FF7F99" opacity=".5"/>' +
      eyes +
      '<path d="M112 100 Q120 95 128 100 Q125 107 120 107 Q115 107 112 100 Z" fill="#FF7D95" stroke="' + INK + '" stroke-width="3.6" stroke-linejoin="round"/>' +
      mouth +
      '<path d="M46 102 L66 106 M46 116 L66 115 M194 102 L174 106 M194 116 L174 115" stroke="' + INK + '" stroke-width="3.4" stroke-linecap="round" opacity=".75"/>' +
      // 挥挥的小手
      '<path d="M165 166 Q189 152 199 122" fill="none" stroke="' + INK + '" stroke-width="26" stroke-linecap="round"/>' +
      '<path d="M165 166 Q189 152 199 122" fill="none" stroke="' + body + '" stroke-width="14" stroke-linecap="round"/>' +
      '<circle cx="204" cy="108" r="18" fill="' + body + '" stroke="' + INK + '" stroke-width="6"/>' +
      '<path d="M195 106 Q204 100 213 106" fill="none" stroke="' + INK + '" stroke-width="3.2" stroke-linecap="round" opacity=".5"/>' +
      '</svg>';
  }

  // =========================================================
  // 声音（WebAudio 合成，无外部音频文件）
  // =========================================================
  var SFX = (function () {
    var ctx = null, master = null, speechTimer = null;
    var AC = window.AudioContext || window.webkitAudioContext;

    function ensure() {
      if (!soundOn || !AC) return null;
      try {
        if (!ctx) {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.6;
          master.connect(ctx.destination);
        }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
      } catch (err) { return null; }
    }

    function tone(freq, start, dur, type, vol, slideTo) {
      var c = ensure();
      if (!c) return;
      try {
        var t0 = c.currentTime + start;
        var o = c.createOscillator();
        var g = c.createGain();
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
      var c = ensure();
      if (!c) return;
      try {
        var t0 = c.currentTime + when;
        var o = c.createOscillator();
        o.type = 'sawtooth';
        var f = c.createBiquadFilter();
        f.type = 'bandpass';
        f.Q.value = 2.1;
        var g = c.createGain();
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
        var o2 = c.createOscillator();
        o2.type = 'triangle';
        o2.frequency.setValueAtTime(235 * pitch, t0);
        o2.frequency.exponentialRampToValueAtTime(425 * pitch, t0 + 0.11);
        o2.frequency.exponentialRampToValueAtTime(285 * pitch, t0 + 0.35);
        var g2 = c.createGain();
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

    function speak(text) {
      if (!soundOn || !text) return;
      if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance !== 'function') return;
      try {
        window.speechSynthesis.cancel();
        var u = new window.SpeechSynthesisUtterance(text);
        u.lang = 'zh-CN';
        u.rate = 1.02;
        u.pitch = 1.22;
        u.volume = 0.95;
        var voices = window.speechSynthesis.getVoices() || [];
        var voice = null;
        for (var i = 0; i < voices.length; i++) {
          if (/zh[-_]CN/i.test(voices[i].lang || '')) { voice = voices[i]; break; }
        }
        if (!voice) {
          for (var j = 0; j < voices.length; j++) {
            if (/zh/i.test(voices[j].lang || '') || /Chinese/i.test(voices[j].name || '')) { voice = voices[j]; break; }
          }
        }
        if (voice) u.voice = voice;
        if (speechTimer) clearTimeout(speechTimer);
        speechTimer = setTimeout(function () {
          try { window.speechSynthesis.speak(u); } catch (err) { /* 忽略 */ }
        }, 45);
      } catch (err) { /* 忽略 */ }
    }

    function cancelSpeech() {
      try {
        if (speechTimer) { clearTimeout(speechTimer); speechTimer = null; }
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      } catch (err) { /* 忽略 */ }
    }

    return {
      ensure: ensure,
      tone: tone,
      tap: function () { tone(560, 0, 0.07, 'triangle', 0.07, 720); },
      blocked: function () { tone(210, 0, 0.14, 'sine', 0.09, 150); },
      place: function () { tone(640, 0, 0.07, 'sine', 0.07, 820); },
      hint: function () { tone(988, 0, 0.12, 'sine', 0.08); tone(1318, 0.09, 0.17, 'sine', 0.08); },
      undo: function () { tone(520, 0, 0.09, 'triangle', 0.07, 420); tone(380, 0.08, 0.13, 'triangle', 0.055, 300); },
      shuffle: function () {
        var fs = [420, 520, 460, 600, 680];
        for (var i = 0; i < fs.length; i++) tone(fs[i], i * 0.045, 0.085, 'triangle', 0.06 * (1 - i * 0.08));
      },
      match: function () {
        var fs = [523, 659, 784, 1047];
        for (var i = 0; i < fs.length; i++) {
          tone(fs[i], i * 0.065, 0.19, 'triangle', 0.09);
          tone(fs[i] * 2, i * 0.065 + 0.02, 0.15, 'sine', 0.032);
        }
        meow(1.05, 0.07, 0.17);
      },
      trayFull: function () { tone(330, 0, 0.16, 'triangle', 0.08, 255); tone(262, 0.16, 0.24, 'triangle', 0.08, 190); },
      win: function () {
        var seq = [523, 659, 784, 1047, 1319];
        for (var i = 0; i < seq.length; i++) {
          tone(seq[i], i * 0.11, 0.27, 'triangle', 0.095);
          tone(seq[i] / 2, i * 0.11, 0.27, 'sine', 0.048);
        }
        var chord = [1047, 1319, 1568];
        for (var k = 0; k < chord.length; k++) tone(chord[k], 0.64 + k * 0.035, 0.55, 'sine', 0.05);
        meow(1.16, 0.085, 0.42);
      },
      pop: function () { tone(880, 0, 0.07, 'sine', 0.05, 1220); },
      speak: speak,
      cancelSpeech: cancelSpeech
    };
  })();

  // =========================================================
  // 小工具
  // =========================================================
  function $(id) { return document.getElementById(id); }
  function bit(id) { return 1n << BigInt(id); }
  function isOnBoard(id) { return !!state && (state.remaining & bit(id)) !== 0n; }
  function sameTypeCount(tray, types, type) {
    var n = 0;
    for (var i = 0; i < tray.length; i++) if (types[tray[i]] === type) n++;
    return n;
  }
  function slotX(i) { return TRAY_PAD_X + i * (TRAY_SLOT_W + TRAY_SLOT_GAP); }

  function setBubble(text, opts) {
    if (!dom.coachBubble) return;
    var o = opts || {};
    if (dom.coachBubble.textContent !== text) {
      dom.coachBubble.textContent = text;
      dom.coachBubble.classList.remove('swap');
      void dom.coachBubble.offsetWidth;
      dom.coachBubble.classList.add('swap');
    }
    ui.praiseOn = !!o.praise;
    if (o.speak) SFX.speak(o.speakText || text);
  }

  function coachReact(cls) {
    if (!dom.coachAvatar) return;
    var all = ['react-bounce', 'react-wobble', 'react-spin'];
    for (var i = 0; i < all.length; i++) dom.coachAvatar.classList.remove(all[i]);
    void dom.coachAvatar.offsetWidth;
    if (cls) dom.coachAvatar.classList.add(cls);
  }

  function pulseClass(el, cls, ms) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    if (el._pulseTimers && el._pulseTimers[cls]) clearTimeout(el._pulseTimers[cls]);
    if (!el._pulseTimers) el._pulseTimers = {};
    el._pulseTimers[cls] = setTimeout(function () { el.classList.remove(cls); }, ms);
  }

  function updateTrayWarning(on) {
    if (dom.trayZone) dom.trayZone.classList.toggle('is-warn', !!on);
  }

  function updateSoundButtons() {
    var html = iconSVG(soundOn ? 'soundOn' : 'soundOff');
    var label = soundOn ? '关闭声音' : '打开声音';
    [dom.soundBtn, dom.homeSoundBtn].forEach(function (b) {
      if (!b) return;
      b.innerHTML = html;
      b.setAttribute('aria-label', label);
      b.setAttribute('title', label);
    });
  }

  function toggleSound() {
    soundOn = !soundOn;
    progress.soundOn = soundOn;
    saveProgress();
    if (!soundOn) SFX.cancelSpeech();
    else { SFX.ensure(); SFX.pop(); }
    updateSoundButtons();
  }

  // ---------- 计时器与清理 ----------
  function cancelPending() {
    if (deadTimer) { clearTimeout(deadTimer); deadTimer = null; }
    if (completeTimer) { clearTimeout(completeTimer); completeTimer = null; }
    if (clearTimer) { clearTimeout(clearTimer); clearTimer = null; }
  }

  function closeOverlay(silent) {
    if (!dom.overlay) return;
    dom.overlay.hidden = true;
    dom.overlayCard.innerHTML = '';
    dom.overlayCard.className = 'overlay-card';
    var was = ui.overlay;
    ui.overlay = null;
    if (!silent && was === 'help') {
      if (dom.helpBtn) dom.helpBtn.focus({ preventScroll: true });
    }
    updateTools();
  }

  // =========================================================
  // 首页
  // =========================================================
  function recommendedLevel() {
    var stars = curStars();
    if (stars[0] < 3) return 0;
    if (stars[1] < 3) return 1;
    if (stars[2] < 3) return 2;
    return 0;
  }

  function setHomeBubble(text) {
    if (!dom.homeBubble) return;
    dom.homeBubble.textContent = text;
    dom.homeBubble.style.animation = 'none';
    void dom.homeBubble.offsetWidth;
    dom.homeBubble.style.animation = '';
  }

  function renderDiffPicker() {
    if (!dom.diffPicker) return;
    var cur = curDiff();
    var html = '<span class="diff-cap" aria-hidden="true">难度</span>';
    for (var i = 0; i < DIFF_ORDER.length; i++) {
      var d = DIFF_ORDER[i];
      var def = E.DIFFICULTY_DEFS[d];
      var on = d === cur;
      var pips = '';
      for (var k = 0; k < 3; k++) pips += '<i class="diff-pip' + (k < DIFF_PIPS[d] ? ' is-fill' : '') + '"></i>';
      html += '<button class="diff-chip' + (on ? ' is-on' : '') + '" type="button" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" data-diff="' + d + '" aria-label="' + def.name + '难度">' +
        '<span class="diff-name">' + def.name + '</span><span class="diff-pips" aria-hidden="true">' + pips + '</span></button>';
    }
    dom.diffPicker.innerHTML = html;
  }

  function renderHome() {
    var rec = recommendedLevel();
    var starsNow = curStars();
    var unlockedNow = curUnlocked();
    var dName = curDiffName();
    var anyDone = starsNow[0] > 0 || starsNow[1] > 0 || starsNow[2] > 0;
    var allDone = starsNow[0] >= 3 && starsNow[1] >= 3 && starsNow[2] >= 3;
    dom.startLabel.textContent = !anyDone ? '开始玩' : (allDone ? '再玩一遍' : '继续玩');
    dom.startBtn.setAttribute('aria-label', dom.startLabel.textContent + '，' + dName + '难度，第 ' + (rec + 1) + ' 关 ' + LEVEL_NAMES[rec]);

    var html = '';
    for (var i = 0; i < 3; i++) {
      var unlocked = (i + 1) <= unlockedNow;
      var stars = starsNow[i] || 0;
      var locked = !unlocked && stars < 3;
      var isNext = unlocked && i === rec && stars < 3;
      var cls = 'level-chip' + (locked ? ' is-locked' : '') + (isNext ? ' is-next' : '');
      var top;
      if (locked) {
        top = '<span class="chip-num">' + iconSVG('lockSmall') + '</span><span class="chip-label">' + LEVEL_NAMES[i] + '</span>';
      } else {
        top = '<span class="chip-num">' + (i + 1) + '</span><span class="chip-label">' + LEVEL_NAMES[i] + '</span>';
      }
      var bottom;
      if (locked) {
        bottom = '<span class="chip-lock">' + iconSVG('lockSmall') + '未解锁</span>';
      } else {
        var s = '';
        for (var k = 0; k < 3; k++) s += iconSVG(k < stars ? 'starFull' : 'starEmpty');
        bottom = '<span class="chip-stars" aria-hidden="true">' + s + '</span>';
      }
      var aria = dName + '难度，第 ' + (i + 1) + ' 关 ' + LEVEL_NAMES[i] + '，' + (locked ? '未解锁' : (stars >= 3 ? '已通关' : '可以玩'));
      html += '<button class="' + cls + '" type="button" data-level="' + i + '" style="--chip:' + LEVEL_CHIP_COLORS[i] + '" aria-label="' + aria + '">' +
        '<span class="chip-top">' + top + '</span>' + bottom + '</button>';
    }
    dom.levelPicker.innerHTML = html;
    renderDiffPicker();
    if (dom.homeNoteText) dom.homeNoteText.textContent = E.getDifficultyDef(curDiff()).desc;
    updateSoundButtons();
  }

  function onDiffPickClick(e) {
    var btn = e.target.closest ? e.target.closest('.diff-chip') : null;
    if (!btn) return;
    var d = btn.dataset.diff;
    if (!E.DIFFICULTY_DEFS[d]) return;
    if (d === curDiff()) return;
    SFX.ensure();
    SFX.tap();
    progress.difficulty = d;
    saveProgress();
    renderHome();
    setHomeBubble(DIFF_SWITCH_MSG[d] || '换难度啦！');
    SFX.speak(E.getDifficultyDef(d).name + '难度');
  }

  function onLevelChipClick(e) {
    var btn = e.target.closest ? e.target.closest('.level-chip') : null;
    if (!btn) return;
    var idx = Number(btn.dataset.level);
    var unlocked = (idx + 1) <= curUnlocked() || curStars()[idx] >= 3;
    if (!unlocked) {
      SFX.blocked();
      pulseClass(btn, 'shake', 420);
      var msg = '先通关第 ' + idx + ' 关，就能解锁下一关啦！';
      setHomeBubble(msg);
      SFX.speak(msg);
      return;
    }
    SFX.ensure();
    SFX.tap();
    startLevel(idx);
  }

  // =========================================================
  // 游戏：构建与渲染
  // =========================================================
  function getBoardBox(lay) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < lay.positions.length; i++) {
      var p = lay.positions[i];
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x + p.w > maxX) maxX = p.x + p.w;
      if (p.y + p.h > maxY) maxY = p.y + p.h;
    }
    return { minX: minX, minY: minY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  }

  function buildTraySlots() {
    var html = '';
    for (var i = 0; i < E.CAPACITY; i++) {
      html += '<span class="tray-slot" style="left:' + slotX(i) + 'px">' + slotPawSVG() + '</span>';
    }
    dom.traySlots.innerHTML = html;
  }

  function buildBoard() {
    dom.boardCanvas.innerHTML = '';
    tileEls.clear();
    for (var i = 0; i < layout.positions.length; i++) {
      var p = layout.positions[i];
      var type = state.types[i];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tile';
      btn.dataset.id = String(i);
      btn.dataset.type = type;
      btn.style.left = p.x + 'px';
      btn.style.top = p.y + 'px';
      btn.style.zIndex = String(p.z * 100 + i);
      btn.setAttribute('aria-label', '「' + CATS[type].name + '」卡片');
      btn.innerHTML = cardFaceHTML(type) +
        '<span class="tile-veil" aria-hidden="true">' + lockSVG() + '</span>' +
        '<span class="tile-hand" aria-hidden="true">' + handSVG() + '</span>';
      dom.boardCanvas.appendChild(btn);
      tileEls.set(i, btn);
    }
  }

  function renderBoard() {
    if (!state || !layout) return;
    var free = new Set(E.freeIds(layout, state.remaining));
    for (var i = 0; i < layout.positions.length; i++) {
      var el = tileEls.get(i);
      if (!el) continue;
      var on = (state.remaining & bit(i)) !== 0n;
      var type = state.types[i];
      if (el.dataset.type !== type) {
        el.dataset.type = type;
        var oldFace = el.querySelector('.tile-face');
        if (oldFace) oldFace.outerHTML = cardFaceHTML(type);
      }
      var freeNow = on && free.has(i);
      el.classList.toggle('is-on', on);
      el.classList.toggle('is-free', freeNow);
      el.classList.toggle('is-blocked', on && !freeNow);
      el.classList.toggle('is-hint', on && ui.hintTile === i);
      el.disabled = !on;
      el.setAttribute('aria-label', '「' + CATS[type].name + '」卡片，' + (on ? (freeNow ? '亮亮的，可以点' : '被压住了') : '已经拿走了'));
    }
    dom.boardCanvas.classList.toggle('has-hint', ui.hintTile !== null);
  }

  /**
   * 同步小盘子里的牌。idsOverride 用于三消前先展示「三张凑齐」的画面。
   */
  function syncTray(idsOverride, animate) {
    var list = idsOverride || state.tray;
    var wanted = new Set(list);
    Array.from(trayEls.keys()).forEach(function (id) {
      if (!wanted.has(id)) {
        var old = trayEls.get(id);
        if (old) old.remove();
        trayEls.delete(id);
      }
    });
    for (var idx = 0; idx < list.length; idx++) {
      var id = list[idx];
      var x = slotX(idx);
      var y = TRAY_PAD_Y;
      var el = trayEls.get(id);
      var type = state.types[id];
      if (!el) {
        el = document.createElement('div');
        el.className = 'tray-card' + (animate ? ' tray-enter' : '');
        el.dataset.id = String(id);
        el.dataset.type = type;
        el.innerHTML = miniFaceHTML(type);
        el.style.transform = 'translate(' + x + 'px,' + y + 'px)';
        dom.trayCards.appendChild(el);
        trayEls.set(id, el);
        if (animate) {
          (function (node) {
            var face = node.querySelector('.mini-face');
            if (!face) { node.classList.remove('tray-enter'); return; }
            var done = function (e) {
              if (e && e.target !== face) return;
              node.classList.remove('tray-enter');
              face.removeEventListener('animationend', done);
            };
            face.addEventListener('animationend', done);
            setTimeout(function () { node.classList.remove('tray-enter'); }, 420);
          })(el);
        }
      } else {
        if (el.dataset.type !== type) {
          el.dataset.type = type;
          el.innerHTML = miniFaceHTML(type);
        }
        if (!animate) {
          el.style.transition = 'none';
          el.style.transform = 'translate(' + x + 'px,' + y + 'px)';
          void el.offsetWidth;
          el.style.transition = '';
        } else {
          el.style.transform = 'translate(' + x + 'px,' + y + 'px)';
        }
      }
    }
  }

  function updateTools() {
    if (!dom.hintBtn) return;
    var inactive = !state || ui.screen !== 'game';
    var locked = inactive || ui.busy || ui.dead || ui.complete || ui.overlay !== null;
    var hintsLimited = !!(layout && layout.cfg && layout.cfg.hints > 0);
    var outOfHints = hintsLimited && hintsLeft <= 0;
    dom.hintBtn.disabled = locked || state.remaining === 0n || outOfHints;
    dom.undoBtn.disabled = locked || history.length === 0;
    dom.shuffleBtn.disabled = locked || state.remaining === 0n || state.shufflesLeft <= 0;
    dom.shuffleBadge.textContent = state ? String(state.shufflesLeft) : '3';
    dom.shuffleBtn.classList.toggle('is-empty', !!state && state.shufflesLeft <= 0);
    if (dom.hintBadge) {
      dom.hintBadge.hidden = !hintsLimited;
      if (hintsLimited) dom.hintBadge.textContent = String(Math.max(0, hintsLeft));
    }
    dom.hintBtn.classList.toggle('is-empty', !!hintsLimited && hintsLeft <= 0);
  }

  function fitGame() {
    if (ui.screen !== 'game' || !dom.gameScreen || dom.gameScreen.hidden || !boardBox) return;
    var w = dom.boardWrap.clientWidth;
    var h = dom.boardWrap.clientHeight;
    if (w <= 0 || h <= 0) return;
    var cfg = (layout && layout.cfg) || {};
    var wide = w > 430;
    var wideMax = [1.5, 1.38, 1.16][currentLevel] || 1.2;
    var maxS = wide ? wideMax : (cfg.maxScale || 1);
    var pad = 28;
    var s = Math.min(w / (boardBox.w + pad), h / (boardBox.h + pad), maxS);
    s = Math.max(s, 0.26);
    var dx = s * (232 - boardBox.cx);
    var dy = s * (220 - boardBox.cy);
    dom.boardCanvas.style.transform = 'translate(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px) scale(' + s.toFixed(4) + ')';

    // 小盘子跟着本关桌面的宽度走，看起来像同一套玩具
    var boardVisW = boardBox.w * s;
    var trayW = Math.min(w, Math.max(330, boardVisW + 34));
    dom.trayWrap.style.width = Math.round(trayW) + 'px';
    var ts = trayW / 448;
    dom.trayInner.style.transform = 'scale(' + ts.toFixed(4) + ')';
    dom.trayWrap.style.height = Math.ceil(82 * ts) + 'px';
  }

  // =========================================================
  // 开始一关 / 回首页
  // =========================================================
  function startLevel(idx) {
    idx = Math.max(0, Math.min(E.LEVEL_DEFS.length - 1, Number(idx) || 0));
    SFX.ensure();
    cancelPending();
    clearConfetti();
    closeOverlay(true);
    SFX.cancelSpeech();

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

    // 顶栏
    dom.levelNum.textContent = '第 ' + (idx + 1) + ' 关';
    dom.levelName.textContent = curDiffName() + ' · ' + layout.cfg.name;
    dom.lvlDot.style.setProperty('--lvl', LEVEL_COLORS[idx]);
    if (dom.levelPill) dom.levelPill.setAttribute('aria-label', curDiffName() + '难度，第 ' + (idx + 1) + ' 关 ' + layout.cfg.name);

    // 重建桌面 / 盘子
    buildBoard();
    dom.trayCards.innerHTML = '';
    trayEls.clear();
    updateTrayWarning(false);

    // 切屏
    ui.screen = 'game';
    dom.homeScreen.hidden = true;
    dom.gameScreen.hidden = false;
    dom.gameScreen.classList.remove('is-entering');
    void dom.gameScreen.offsetWidth;
    dom.gameScreen.classList.add('is-entering');

    // 第 1 关开局自动给一个提示小手
    if (idx === 0) {
      var firstHint = E.findHint(layout, state);
      if (firstHint.status === 'win' && firstHint.move >= 0) ui.hintTile = firstHint.move;
    }

    dom.boardCanvas.classList.add('no-anim');
    renderBoard();
    syncTray(state.tray, false);
    updateTools();
    fitGame();
    requestAnimationFrame(function () {
      fitGame();
      requestAnimationFrame(function () {
        fitGame();
        dom.boardCanvas.classList.remove('no-anim');
      });
    });

    var intro;
    if (idx === 0) {
      intro = '「' + curDiffName() + '」第 1 关！点这张亮亮的喵卡，凑够 3 张一样的就会消失～';
    } else {
      intro = '「' + curDiffName() + '」第 ' + (idx + 1) + ' 关啦！点亮亮的喵卡，凑够 3 张一样的就会消失～';
    }
    setBubble(intro, { speak: true });
    coachReact('react-bounce');
  }

  function clearConfetti() {
    if (dom.confettiLayer) dom.confettiLayer.innerHTML = '';
  }

  function goHome() {
    cancelPending();
    clearConfetti();
    SFX.cancelSpeech();
    closeOverlay(true);
    ui.token += 1;
    ui.busy = false;
    ui.dead = false;
    ui.complete = false;
    ui.hintTile = null;
    ui.screen = 'home';
    dom.gameScreen.hidden = true;
    dom.gameScreen.classList.remove('is-entering');
    dom.homeScreen.hidden = false;
    dom.homeScreen.classList.remove('is-entering');
    void dom.homeScreen.offsetWidth;
    dom.homeScreen.classList.add('is-entering');
    updateTrayWarning(false);
    renderHome();
    setHomeBubble('一起凑三张吧！');
  }

  // =========================================================
  // 玩家操作
  // =========================================================
  function pickPraise(type) {
    var i = Math.floor(Math.random() * PRAISE_TEXT.length);
    if (PRAISE_TEXT.length > 1 && i === lastPraiseIndex) i = (i + 1) % PRAISE_TEXT.length;
    lastPraiseIndex = i;
    return {
      text: PRAISE_TEXT[i].replace('%s', CATS[type].name),
      speech: PRAISE_SPEECH[Math.floor(Math.random() * PRAISE_SPEECH.length)]
    };
  }

  function onTileClick(tileId) {
    if (!state || ui.busy || ui.dead || ui.complete || ui.overlay !== null || ui.screen !== 'game') return;
    var el = tileEls.get(tileId);
    if (!el || !isOnBoard(tileId)) return;

    if (!E.isFree(layout, state.remaining, tileId)) {
      SFX.blocked();
      pulseClass(el, 'shake', 420);
      var now = Date.now();
      if (now - ui.lastBlockedAt > 2400) {
        ui.lastBlockedAt = now;
        var msgs = ['这张喵卡被压住啦，先点最上面亮亮的喵卡！', '这张还压着哦，先点亮亮的喵卡吧！'];
        setBubble(msgs[Math.floor(Math.random() * msgs.length)], { speak: true });
        coachReact('react-wobble');
      }
      return;
    }

    var prevState = state;
    var res = E.pick(layout, state, tileId);
    if (!res) return;

    history.push(prevState);
    state = res.state;
    ui.hintTile = null;
    var token = ui.token;

    if (res.matched) {
      // 先让小朋友看清「三张凑齐了」，再“啵”地消失
      ui.busy = true;
      var preTray = prevState.tray.slice();
      var insAt = preTray.length;
      for (var k = preTray.length - 1; k >= 0; k--) {
        if (prevState.types[preTray[k]] === res.tileType) { insAt = k + 1; break; }
      }
      preTray.splice(insAt, 0, tileId);

      SFX.place();
      renderBoard();
      syncTray(preTray, true);
      updateTools();

      clearTimer = setTimeout(function () {
        if (token !== ui.token) return;
        SFX.match();
        var praise = pickPraise(res.matchedType);
        setBubble(praise.text, { speak: true, speakText: praise.speech, praise: true });
        coachReact('react-bounce');
        animateTrayClear(res.matchedIds, preTray, token);
      }, 160);
      return;
    }

    // 普通入盘
    SFX.tap();
    SFX.place();
    renderBoard();
    syncTray(state.tray, true);
    updateTools();

    if (res.dead) {
      ui.dead = true;
      ui.busy = true;
      updateTrayWarning(true);
      SFX.trayFull();
      setBubble('盘子装满啦！没关系，我们退回一步再试试～', { speak: true });
      coachReact('react-wobble');
      updateTools();
      deadTimer = setTimeout(function () {
        if (token === ui.token) openDeadOverlay();
      }, 640);
      return;
    }

    var loadN = state.tray.length;
    updateTrayWarning(loadN >= 6);
    if (loadN === 7) {
      setBubble('盘子只剩 1 个空位啦！找一找能凑成三张的喵卡～', { speak: true });
      coachReact('react-wobble');
    } else if (history.length === 1) {
      setBubble(loadN === 1 ? '放进小盘子啦！再找两张一样的喵～' : '真棒！继续找一样的喵卡吧～', { speak: true });
    } else if (history.length === 2 && loadN < 3) {
      setBubble('继续找一样的喵卡，凑够三张就会消失哦～', { speak: false });
    } else if (loadN >= 6) {
      setBubble('盘子快满啦，先找能凑成三张的喵卡～', { speak: false });
      coachReact('react-wobble');
    } else if (ui.praiseOn) {
      setBubble('再找找一样的喵卡吧～', { speak: false });
    }
  }

  function animateTrayClear(matchedIds, preTray, token) {
    var order = {};
    for (var i = 0; i < preTray.length; i++) order[preTray[i]] = i;
    var colors = ['#FFD23F', '#FF875C', '#6EC5F5', '#5BD0A6', '#FF86AC', '#FFF3D6'];

    matchedIds.forEach(function (id, k) {
      var el = trayEls.get(id);
      if (!el) return;
      var idx = order[id];
      if (typeof idx === 'number') {
        var cx = slotX(idx) + TRAY_SLOT_W / 2;
        var cy = TRAY_PAD_Y + TRAY_SLOT_H / 2;
        for (var p = 0; p < 6; p++) {
          var s = document.createElement('span');
          s.className = 'spark';
          var ang = (p / 6) * Math.PI * 2 + Math.random() * 0.7;
          var dist = 26 + Math.random() * 26;
          s.style.left = (cx - 6) + 'px';
          s.style.top = (cy - 6) + 'px';
          s.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
          s.style.setProperty('--dy', (Math.sin(ang) * dist - 10).toFixed(1) + 'px');
          s.style.setProperty('--rot', (120 + Math.random() * 200).toFixed(0) + 'deg');
          s.style.setProperty('--sc', (0.7 + Math.random() * 0.7).toFixed(2));
          s.style.setProperty('--delay', (k * 0.035 + Math.random() * 0.04).toFixed(3) + 's');
          s.style.setProperty('--c', colors[(k * 2 + p) % colors.length]);
          dom.trayCards.appendChild(s);
          setTimeout((function (node) { return function () { node.remove(); }; })(s), 950);
        }
      }
      el.style.animationDelay = (k * 45) + 'ms';
      el.classList.add('is-clearing');
    });

    clearTimer = setTimeout(function () {
      if (token !== ui.token) return;
      matchedIds.forEach(function (id) {
        var node = trayEls.get(id);
        if (node) node.remove();
        trayEls.delete(id);
      });
      syncTray(state.tray, true);
      ui.busy = false;
      updateTrayWarning(state.tray.length >= 6 && state.remaining !== 0n);
      updateTools();
      if (state.remaining === 0n) onLevelComplete();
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
    if (ui.overlay) closeOverlay(true);
    updateTrayWarning(state.tray.length >= 6 && state.remaining !== 0n);
    SFX.undo();
    coachReact('react-wobble');
    renderBoard();
    syncTray(state.tray, true);
    updateTools();
    setBubble('退回一步啦！这次先找找能凑成三张的喵卡吧～', { speak: false });
  }

  function fallbackHint() {
    var free = E.freeIds(layout, state.remaining);
    if (!free.length) return -1;
    var trayCounts = {};
    for (var i = 0; i < state.tray.length; i++) {
      var tt = state.types[state.tray[i]];
      trayCounts[tt] = (trayCounts[tt] || 0) + 1;
    }
    var best = -1, bestScore = -1;
    for (var k = 0; k < free.length; k++) {
      var id = free[k];
      var t = state.types[id];
      var freeSame = 0;
      for (var j = 0; j < free.length; j++) if (state.types[free[j]] === t) freeSame++;
      var score = freeSame * 10 + (trayCounts[t] || 0) * 6 + (3 - ((trayCounts[t] || 0) + 1) % 3);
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
      var existing = ui.hintTile;
      if (isOnBoard(existing) && E.isFree(layout, state.remaining, existing)) {
        SFX.hint();
        setBubble('点这张闪一闪的「' + CATS[state.types[existing]].name + '」卡片就可以啦！', { speak: true, speakText: '点这张闪一闪的喵卡就可以啦！' });
        return;
      }
      ui.hintTile = null;
    }

    if (layout.cfg.hints > 0 && hintsLeft <= 0) {
      SFX.blocked();
      pulseClass(dom.hintBtn, 'shake', 420);
      setBubble('提示用完啦！自己再找找看，或者用「悔一步」「洗牌」帮帮忙～', { speak: true });
      return;
    }

    var res;
    try { res = E.findHint(layout, state); } catch (err) { res = { status: 'unknown', move: -1 }; }

    if (res.status === 'win' && res.move >= 0) {
      consumeHint();
      ui.hintTile = res.move;
      SFX.hint();
      coachReact('react-bounce');
      renderBoard();
      setBubble('试试这张闪一闪的「' + CATS[state.types[res.move]].name + '」卡片！', { speak: true, speakText: '试试这张闪一闪的喵卡！' });
      return;
    }

    if (res.status === 'lose') {
      SFX.blocked();
      coachReact('react-wobble');
      updateTrayWarning(true);
      pulseClass(dom.trayInner, 'shake', 450);
      setBubble('这个小盘子有点难…点「悔一步」或者「洗牌」来帮帮忙吧！', { speak: true });
      return;
    }

    // 极端情况下没算出来：给一个最像样的建议
    var fb = fallbackHint();
    if (fb >= 0) {
      consumeHint();
      ui.hintTile = fb;
      SFX.hint();
      coachReact('react-bounce');
      renderBoard();
      setBubble('先点这张闪一闪的「' + CATS[state.types[fb]].name + '」卡片试试看！', { speak: true, speakText: '先点这张闪一闪的喵卡试试看！' });
    }
  }

  function doShuffle() {
    if (!state || ui.busy || ui.dead || ui.complete || ui.overlay !== null) return;
    if (state.shufflesLeft <= 0) {
      SFX.blocked();
      pulseClass(dom.shuffleBtn, 'shake', 420);
      setBubble('洗牌用完啦！没关系，用「悔一步」也能帮上忙～', { speak: true });
      return;
    }

    var prevState = state;
    var res = null;
    try { res = E.reshuffle(layout, state); } catch (err) { res = null; }
    if (!res) {
      SFX.blocked();
      setBubble('现在先不用洗牌哦，再点几张喵卡试试看～', { speak: false });
      return;
    }

    history.push(prevState);
    state = res.state;
    meta.shuffles += 1;
    ui.hintTile = null;

    SFX.shuffle();
    coachReact('react-spin');
    setBubble('喵喵把喵卡重新摆好啦！再找找能凑成三张的喵卡～', { speak: true, speakText: '喵喵把喵卡重新摆好啦！' });

    dom.boardCanvas.classList.remove('is-shuffling');
    void dom.boardCanvas.offsetWidth;
    dom.boardCanvas.classList.add('is-shuffling');
    setTimeout(function () { dom.boardCanvas.classList.remove('is-shuffling'); }, 560);

    renderBoard();
    updateTrayWarning(state.tray.length >= 6);
    updateTools();
  }

  // =========================================================
  // 过关 / 盘子满
  // =========================================================
  function onLevelComplete() {
    if (!state || state.remaining !== 0n) return;
    ui.complete = true;
    ui.busy = true;
    updateTools();
    updateTrayWarning(false);

    var d = curDiff();
    progress.stars[d][currentLevel] = 3;
    progress.unlocked[d] = Math.max(progress.unlocked[d], Math.min(3, currentLevel + 2));
    saveProgress();

    SFX.win();
    coachReact('react-bounce');
    var msg = currentLevel < 2 ? '太棒啦！这一关的喵喵都回家啦！' : '喵呜！' + curDiffName() + '难度三关全部通关，你太厉害啦！';
    setBubble(msg, { speak: true, speakText: '太棒啦！你通关啦！' });

    var token = ui.token;
    completeTimer = setTimeout(function () {
      if (token === ui.token) openCompleteOverlay();
    }, 720);
  }

  function openCompleteOverlay() {
    if (!state || state.remaining !== 0n || ui.overlay) return;
    ui.overlay = 'complete';
    updateTools();

    var isFinal = currentLevel >= 2;
    var clean = meta.hints === 0 && meta.undos === 0 && meta.shuffles === 0;
    var sub = curDiffName() + '难度 · ' + (clean ? '全部自己完成，太厉害啦！' : '在喵喵的小帮手帮助下，顺利完成！');
    var title = isFinal ? '喵喵大胜利！' : '太棒啦！';
    var statMoves = '用了 ' + state.moves + ' 步';
    var statGroups = '消掉 ' + (layout.positions.length / 3) + ' 组喵喵';
    if (meta.hints > 0) statGroups += ' · 提示 ' + meta.hints + ' 次';

    var actions;
    if (!isFinal) {
      actions = '<button class="btn btn-primary btn-ov" type="button" data-action="next"><span class="btn-label">下一关</span></button>' +
        '<div class="ov-row">' +
        '<button class="btn btn-ghost" type="button" data-action="replay"><span class="btn-label">再玩一次</span></button>' +
        '<button class="btn btn-ghost" type="button" data-action="home"><span class="btn-label">回首页</span></button>' +
        '</div>';
    } else {
      actions = '<button class="btn btn-primary btn-ov" type="button" data-action="home"><span class="btn-label">回首页</span></button>' +
        '<div class="ov-row">' +
        '<button class="btn btn-ghost" type="button" data-action="replay-first"><span class="btn-label">三关再玩一遍</span></button>' +
        '</div>';
    }

    dom.overlayCard.className = 'overlay-card';
    dom.overlayCard.innerHTML =
      '<div class="ov-mascot">' + mascotFullSVG('joy') + '</div>' +
      '<div class="ov-stars" aria-hidden="true"><span class="ov-star s1">' + iconSVG('starBig') + '</span><span class="ov-star s2">' + iconSVG('starBig') + '</span><span class="ov-star s3">' + iconSVG('starBig') + '</span></div>' +
      '<h2 class="ov-title" id="overlayTitle">' + title + '</h2>' +
      '<p class="ov-sub">' + sub + '</p>' +
      '<div class="ov-stats"><span>' + statMoves + '</span><i></i><span>' + statGroups + '</span></div>' +
      '<div class="ov-actions">' + actions + '</div>';
    dom.overlay.hidden = false;

    var primary = dom.overlayCard.querySelector('[data-action]');
    if (primary) setTimeout(function () { try { primary.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ } }, 80);

    fireConfetti(isFinal ? 64 : 46);
  }

  function openDeadOverlay() {
    if (!state || !ui.dead || ui.overlay) return;
    ui.overlay = 'dead';
    updateTools();
    var canUndo = history.length > 0;
    var primaryAction = canUndo ? 'dead-undo' : 'dead-restart';
    var primaryLabel = canUndo ? '退一步（推荐）' : '重玩本关';
    dom.overlayCard.className = 'overlay-card';
    dom.overlayCard.innerHTML =
      '<div class="ov-mascot is-small">' + mascotFullSVG('idle') + '</div>' +
      '<h2 class="ov-title" id="overlayTitle">盘子装满啦！</h2>' +
      '<p class="ov-sub">没关系，把刚才的卡片退回去一张，再看看有没有能凑成三张的～</p>' +
      '<div class="ov-actions">' +
      '<button class="btn btn-primary btn-ov" type="button" data-action="' + primaryAction + '"><span class="btn-label">' + primaryLabel + '</span></button>' +
      '<div class="ov-row">' +
      '<button class="btn btn-ghost" type="button" data-action="dead-restart"><span class="btn-label">重玩本关</span></button>' +
      '<button class="btn btn-ghost" type="button" data-action="home"><span class="btn-label">回首页</span></button>' +
      '</div></div>';
    dom.overlay.hidden = false;
    var primary = dom.overlayCard.querySelector('[data-action]');
    if (primary) setTimeout(function () { try { primary.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ } }, 80);
  }

  function openHelp() {
    if (ui.overlay) return;
    if (ui.busy) return;
    ui.overlay = 'help';
    updateTools();
    dom.overlayCard.className = 'overlay-card is-help';
    dom.overlayCard.innerHTML =
      '<div class="help-head"><h2 id="overlayTitle">怎么玩？</h2><button class="help-close" type="button" data-action="help-close" aria-label="关闭">×</button></div>' +
      '<div class="help-steps">' +
      '<div class="help-step">' +
      '<span class="help-num" style="--hc:#FFD36B">1</span>' +
      '<div class="help-demo"><span class="mini-card" data-type="orange">' + miniFaceHTML('orange') + '</span><span class="mini-card is-dim" data-type="blue">' + miniFaceHTML('blue') + '</span></div>' +
      '<div class="help-text"><b>点亮亮的喵卡</b><p>亮亮的是最上面，可以点；变暗的被压住了，还不能点。</p></div>' +
      '</div>' +
      '<div class="help-step">' +
      '<span class="help-num" style="--hc:#8FD4F6">2</span>' +
      '<div class="help-demo"><span class="mini-card demo-overlap" data-type="pink">' + miniFaceHTML('pink') + '</span><span class="mini-card demo-overlap" data-type="pink">' + miniFaceHTML('pink') + '</span><span class="mini-card demo-overlap" data-type="pink">' + miniFaceHTML('pink') + '</span></div>' +
      '<div class="help-text"><b>凑够 3 张一样的</b><p>点进下面的小盘子，同款凑够 3 张就会“啵”地消失。</p></div>' +
      '</div>' +
      '<div class="help-step">' +
      '<span class="help-num" style="--hc:#8FDCC1">3</span>' +
      '<div class="help-demo"><span class="help-tray" aria-hidden="true"><i class="fill-a"></i><i class="fill-b"></i><i class="fill-b"></i><i class="fill-c"></i><i class="fill-d"></i><i></i><i></i><i></i></span></div>' +
      '<div class="help-text"><b>小盘子有 8 格</b><p>快放满时，点下面的“提示”“悔一步”“洗牌”帮帮忙。</p></div>' +
      '</div>' +
      '</div>' +
      '<button class="btn btn-primary btn-ov" type="button" data-action="help-close"><span class="btn-label">知道啦</span></button>';
    dom.overlay.hidden = false;
    var closeBtn = dom.overlayCard.querySelector('.help-close');
    if (closeBtn) setTimeout(function () { try { closeBtn.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ } }, 60);
  }

  function onOverlayClick(e) {
    var btn = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!btn) return;
    var act = btn.dataset.action;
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

  // ---------- 彩带 ----------
  function fireConfetti(count) {
    if (reduceMotion) return;
    var colors = ['#FF875C', '#FFC83D', '#6EC5F5', '#5BD0A6', '#FF86AC', '#9E82EA', '#FFF3D6'];
    var shapes = ['is-rect', 'is-circle', 'is-tri', 'is-star'];
    for (var i = 0; i < count; i++) {
      var s = document.createElement('span');
      s.className = 'confetti ' + shapes[i % shapes.length];
      var w = 7 + Math.random() * 8;
      s.style.width = w.toFixed(1) + 'px';
      s.style.height = (i % 4 === 1 ? w : w * 0.72).toFixed(1) + 'px';
      s.style.left = (3 + Math.random() * 94).toFixed(1) + '%';
      s.style.background = colors[Math.floor(Math.random() * colors.length)];
      s.style.setProperty('--dur', (1.9 + Math.random() * 1.2).toFixed(2) + 's');
      s.style.setProperty('--delay', (Math.random() * 0.45).toFixed(2) + 's');
      s.style.setProperty('--drift', (Math.random() * 170 - 85).toFixed(0) + 'px');
      s.style.setProperty('--spin', (380 + Math.random() * 720).toFixed(0) + 'deg');
      dom.confettiLayer.appendChild(s);
      (function (node) { setTimeout(function () { node.remove(); }, 4300); })(s);
    }
  }

  // =========================================================
  // 事件绑定与启动
  // =========================================================
  function bindEvents() {
    dom.startBtn.addEventListener('click', function () {
      SFX.ensure();
      SFX.tap();
      startLevel(recommendedLevel());
    });
    dom.levelPicker.addEventListener('click', onLevelChipClick);
    dom.diffPicker.addEventListener('click', onDiffPickClick);
    dom.homeSoundBtn.addEventListener('click', function () { SFX.ensure(); toggleSound(); });
    dom.soundBtn.addEventListener('click', function () { SFX.ensure(); toggleSound(); });

    dom.homeBtn.addEventListener('click', function () {
      SFX.tap();
      goHome();
    });
    dom.helpBtn.addEventListener('click', function () {
      SFX.tap();
      openHelp();
    });

    dom.boardCanvas.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.tile') : null;
      if (!btn) return;
      onTileClick(Number(btn.dataset.id));
    });

    dom.hintBtn.addEventListener('click', doHint);
    dom.undoBtn.addEventListener('click', doUndo);
    dom.shuffleBtn.addEventListener('click', doShuffle);

    dom.overlayCard.addEventListener('click', onOverlayClick);
    dom.overlayBackdrop.addEventListener('click', function () {
      if (ui.overlay === 'help') closeOverlay();
    });

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && ui.overlay === 'help') closeOverlay();
    });

    window.addEventListener('resize', function () {
      if (ui.screen === 'game') fitGame();
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { if (ui.screen === 'game') fitGame(); }, 140);
    });

    if (typeof ResizeObserver !== 'undefined') {
      var ro = new ResizeObserver(function () {
        if (ui.screen === 'game') fitGame();
      });
      ro.observe(dom.boardWrap);
      ro.observe(dom.gameScreen);
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) SFX.cancelSpeech();
    });
  }

  function init() {
    dom = {
      app: $('app'),
      homeScreen: $('homeScreen'), gameScreen: $('gameScreen'),
      homeSoundBtn: $('homeSoundBtn'), soundBtn: $('soundBtn'),
      heroMascot: $('heroMascot'), homeBubble: $('homeBubble'),
      startBtn: $('startBtn'), startLabel: $('startLabel'), startPaw: $('startPaw'),
      diffPicker: $('diffPicker'), homeNoteText: $('homeNoteText'),
      levelPicker: $('levelPicker'),
      homeBtn: $('homeBtn'), helpBtn: $('helpBtn'),
      levelNum: $('levelNum'), levelName: $('levelName'), lvlDot: $('lvlDot'), levelPill: $('levelPill'),
      coachAvatar: $('coachAvatar'), coachBubble: $('coachBubble'),
      boardWrap: $('boardWrap'), boardCanvas: $('boardCanvas'),
      trayZone: $('trayZone'), trayWrap: $('trayWrap'), trayInner: $('trayInner'),
      traySlots: $('traySlots'), trayCards: $('trayCards'),
      hintBtn: $('hintBtn'), hintBadge: $('hintBadge'), undoBtn: $('undoBtn'), shuffleBtn: $('shuffleBtn'), shuffleBadge: $('shuffleBadge'),
      overlay: $('overlay'), overlayBackdrop: $('overlayBackdrop'), overlayCard: $('overlayCard'),
      confettiLayer: $('confettiLayer')
    };

    dom.heroMascot.innerHTML = mascotFullSVG('idle');
    var heroDefs = [['.hero-card-a', 'yellow'], ['.hero-card-b', 'orange'], ['.hero-card-c', 'blue']];
    heroDefs.forEach(function (pair) {
      var el = dom.homeScreen.querySelector(pair[0]);
      if (el) el.innerHTML = cardFaceHTML(pair[1]);
    });
    dom.coachAvatar.innerHTML = catSVG('orange');
    dom.startPaw.innerHTML = pawShapeSVG('#FFF8EC', INK);
    dom.homeBtn.innerHTML = iconSVG('home');
    dom.helpBtn.innerHTML = iconSVG('help');
    updateSoundButtons();

    buildTraySlots();
    bindEvents();
    renderHome();
    ui.screen = 'home';
    dom.gameScreen.hidden = true;
    dom.homeScreen.hidden = false;

    // 提前预热语音列表
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.getVoices();
    } catch (err) { /* 忽略 */ }

    if (DEBUG) {
      window.__miao = {
        snapshot: function () {
          return {
            level: currentLevel,
            difficulty: curDiff(),
            hintsLeft: hintsLeft,
            state: state ? E.cloneState(state) : null,
            layout: layout,
            busy: ui.busy, dead: ui.dead, complete: ui.complete,
            overlay: ui.overlay, hintTile: ui.hintTile,
            historyLen: history.length, meta: Object.assign({}, meta),
            screen: ui.screen
          };
        },
        canAct: function () {
          return !!state && !ui.busy && !ui.dead && !ui.complete && ui.overlay === null && ui.screen === 'game';
        },
        click: function (id) { onTileClick(id); },
        hint: doHint,
        undo: doUndo,
        shuffle: doShuffle,
        startLevel: startLevel,
        goHome: goHome,
        cardFaceHTML: cardFaceHTML,
        catSVG: catSVG,
        miniFaceHTML: miniFaceHTML,
        mascotFullSVG: mascotFullSVG,
        iconSVG: iconSVG,
        handSVG: handSVG,
        lockSVG: lockSVG,
        pawShapeSVG: pawShapeSVG,
        slotPawSVG: slotPawSVG,
        setDifficulty: function (d) {
          if (!E.DIFFICULTY_DEFS[d]) return;
          progress.difficulty = d;
          saveProgress();
          renderHome();
        }
      };
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
