/*
 * 喵了个喵 · 游戏引擎（纯逻辑，不碰 DOM）
 * 规则：点最上面没被压住的喵卡 → 放进 8 格小盘子 → 凑够 3 张同款自动消失。
 * 每一关都由「合法拿牌顺序 + 盘位安全约束」构造，保证 100% 能通关。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MiaoEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const BI = BigInt;

  // ---------- 常量 ----------
  const CAPACITY = 8;          // 小盘子格数
  const SAFE_LOAD = 7;         // 每一步结束后，盘里最多只能有 7 张（第 8 张若不能消掉就算输）
  const CARD_W = 70;
  const CARD_H = 82;
  const HALF_X = 36;
  const HALF_Y = 42;
  const BOARD_W = 464;
  const BOARD_H = 440;

  const TYPE_IDS = ['orange', 'pink', 'blue', 'mint', 'purple', 'yellow'];

  function rectCells(cols, rows, startX, startY) {
    const sx = startX || 0;
    const sy = startY || 0;
    const cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        cells.push([sx + c * 2, sy + r * 2]);
      }
    }
    return cells;
  }

  // ---------- 难度与关卡表 ----------
  // 三档难度：轻松 / 标准（默认） / 困难。每一档有 3 个小关。
  // triplesPerType 可以是数字（每种喵都是 n 组三消），也可以是数组（逐个类型指定）。
  // hints = 0 表示提示不限次数；shuffles = 本关洗牌次数。
  function L1Layers() { return [{ z: 0, cells: rectCells(4, 3, 0, 0) }, { z: 1, cells: rectCells(3, 2, 1, 1) }]; }

  const DIFFICULTY_IDS = ['easy', 'standard', 'hard'];
  const DEFAULT_DIFFICULTY = 'standard';

  const DIFFICULTY_DEFS = {
    easy: {
      id: 'easy',
      name: '轻松',
      tagline: '慢慢玩',
      desc: '18~30 张 · 提示不限 · 洗牌 3 次',
      levels: [
        {
          id: 1, name: '热身',
          subtitle: '3 种喵喵 · 18 张 · 2 层',
          types: ['orange', 'pink', 'blue'],
          triplesPerType: 2,
          maxLoad: 5, maxScale: 1.12, shuffles: 3, hints: 0,
          layers: [
            { z: 0, cells: rectCells(4, 3, 0, 0) }, // 12
            { z: 1, cells: rectCells(3, 2, 1, 1) }  // 6
          ]
        },
        {
          id: 2, name: '进阶',
          subtitle: '4 种喵喵 · 24 张 · 2 层',
          types: ['orange', 'pink', 'blue', 'mint'],
          triplesPerType: 2,
          maxLoad: 5, maxScale: 1.06, shuffles: 3, hints: 0,
          layers: [
            { z: 0, cells: rectCells(5, 4, 0, 0) },              // 20
            { z: 1, cells: [[3, 2], [5, 2], [3, 4], [5, 4]] }    // 4，居中 2×2
          ]
        },
        {
          id: 3, name: '挑战',
          subtitle: '5 种喵喵 · 30 张 · 3 层',
          types: ['orange', 'pink', 'blue', 'mint', 'yellow'],
          triplesPerType: 2,
          maxLoad: 6, maxScale: 1.02, shuffles: 3, hints: 0,
          layers: [
            { z: 0, cells: rectCells(5, 4, 0, 0) }, // 20
            { z: 1, cells: rectCells(3, 3, 1, 1) }, // 9
            { z: 2, cells: [[2, 2]] }               // 1
          ]
        }
      ]
    },
    standard: {
      id: 'standard',
      name: '标准',
      tagline: '动动脑',
      desc: '24~36 张 · 提示 4~5 次 · 洗牌 2 次',
      levels: [
        {
          id: 1, name: '热身',
          subtitle: '4 种喵喵 · 24 张 · 2 层',
          types: ['orange', 'pink', 'blue', 'mint'],
          triplesPerType: 2,
          maxLoad: 6, maxScale: 1.06, shuffles: 2, hints: 5,
          layers: [
            { z: 0, cells: rectCells(5, 4, 0, 0) },          // 20
            { z: 1, cells: rectCells(4, 1, 1, 2) }           // 4，横排压中间
          ]
        },
        {
          id: 2, name: '进阶',
          subtitle: '5 种喵喵 · 30 张 · 3 层',
          types: ['orange', 'pink', 'blue', 'mint', 'yellow'],
          triplesPerType: 2,
          maxLoad: 6, maxScale: 1.02, shuffles: 2, hints: 5,
          layers: [
            { z: 0, cells: rectCells(5, 4, 0, 0) },      // 20
            { z: 1, cells: rectCells(3, 2, 1, 1) },      // 6
            { z: 2, cells: rectCells(4, 1, 1, 2) }       // 4
          ]
        },
        {
          id: 3, name: '挑战',
          subtitle: '6 种喵喵 · 36 张 · 4 层',
          types: ['orange', 'pink', 'blue', 'mint', 'purple', 'yellow'],
          triplesPerType: 2,
          maxLoad: 7, maxScale: 1.0, shuffles: 2, hints: 4,
          layers: [
            { z: 0, cells: rectCells(6, 4, 0, 0) },                    // 24
            { z: 1, cells: rectCells(4, 2, 1, 1) },                    // 8
            { z: 2, cells: [[3, 3], [5, 3], [7, 3]] },                 // 3
            { z: 3, cells: [[4, 3]] }                                  // 1
          ]
        }
      ]
    },
    hard: {
      id: 'hard',
      name: '困难',
      tagline: '小高手',
      desc: '36~48 张 · 提示 1~3 次 · 洗牌 1 次',
      levels: [
        {
          id: 1, name: '热身',
          subtitle: '6 种喵喵 · 36 张 · 2 层',
          types: ['orange', 'pink', 'blue', 'mint', 'purple', 'yellow'],
          triplesPerType: 2,
          maxLoad: 7, maxScale: 1.0, shuffles: 1, hints: 3,
          layers: [
            { z: 0, cells: rectCells(6, 4, 0, 0) },       // 24
            { z: 1, cells: rectCells(4, 3, 1, 1) }        // 12，压在中间
          ]
        },
        {
          id: 2, name: '进阶',
          subtitle: '6 种喵喵 · 42 张 · 3 层',
          types: ['orange', 'pink', 'blue', 'mint', 'purple', 'yellow'],
          triplesPerType: [3, 3, 2, 2, 2, 2],
          maxLoad: 7, maxScale: 1.0, shuffles: 1, hints: 2,
          layers: [
            { z: 0, cells: rectCells(6, 4, 0, 0) },                  // 24
            { z: 1, cells: rectCells(5, 3, 1, 1) },                  // 15
            { z: 2, cells: [[3, 3], [5, 1], [7, 3]] }                // 3
          ]
        },
        {
          id: 3, name: '挑战',
          subtitle: '6 种喵喵 · 48 张 · 4 层',
          types: ['orange', 'pink', 'blue', 'mint', 'purple', 'yellow'],
          triplesPerType: [3, 3, 3, 3, 2, 2],
          maxLoad: 7, maxScale: 1.0, shuffles: 1, hints: 1,
          layers: [
            { z: 0, cells: rectCells(6, 4, 0, 0) },      // 24
            { z: 1, cells: rectCells(5, 3, 1, 1) },      // 15
            { z: 2, cells: rectCells(4, 2, 2, 2) },      // 8
            { z: 3, cells: [[5, 3]] }                    // 1
          ]
        }
      ]
    }
  };

  // 默认难度的关卡表（兼容旧调用）
  const LEVEL_DEFS = DIFFICULTY_DEFS[DEFAULT_DIFFICULTY].levels;

  function getDifficultyDef(diff) {
    return DIFFICULTY_DEFS[diff] || DIFFICULTY_DEFS[DEFAULT_DIFFICULTY];
  }

  function levelCfg(levelIndex, difficulty) {
    const d = getDifficultyDef(difficulty);
    const cfg = d.levels[levelIndex];
    if (!cfg) throw new Error('Unknown level index: ' + levelIndex);
    return cfg;
  }

  // ---------- 小工具 ----------
  function bitOf(i) {
    return BI(1) << BigInt(i);
  }

  function maskFromIndices(indices) {
    let m = BI(0);
    for (let k = 0; k < indices.length; k++) m |= bitOf(indices[k]);
    return m;
  }

  function zeroByType() {
    const o = {};
    for (let k = 0; k < TYPE_IDS.length; k++) o[TYPE_IDS[k]] = 0;
    return o;
  }

  function cloneState(s) {
    return {
      remaining: s.remaining,
      tray: s.tray.slice(),
      types: s.types.slice(),
      cleared: Object.assign({}, s.cleared),
      moves: s.moves,
      shufflesLeft: s.shufflesLeft,
      solution: s.solution ? s.solution.slice() : null
    };
  }

  function posToIndexMap(positions) {
    const map = new Map();
    for (let i = 0; i < positions.length; i++) map.set(positions[i].id, i);
    return map;
  }

  // ---------- 棋盘几何 ----------
  function buildPositions(layers) {
    const cells = [];
    for (let li = 0; li < layers.length; li++) {
      const layer = layers[li];
      const z = typeof layer.z === 'number' ? layer.z : li;
      for (let k = 0; k < layer.cells.length; k++) {
        cells.push({ ux: layer.cells[k][0], uy: layer.cells[k][1], z: z });
      }
    }
    let minUx = Infinity, maxUx = -Infinity, minUy = Infinity, maxUy = -Infinity;
    for (let k = 0; k < cells.length; k++) {
      const c = cells[k];
      if (c.ux < minUx) minUx = c.ux;
      if (c.ux > maxUx) maxUx = c.ux;
      if (c.uy < minUy) minUy = c.uy;
      if (c.uy > maxUy) maxUy = c.uy;
    }
    const minX = minUx * HALF_X;
    const minY = minUy * HALF_Y;
    const w = (maxUx - minUx) * HALF_X + CARD_W;
    const h = (maxUy - minUy) * HALF_Y + CARD_H;
    const dx = Math.round((BOARD_W - w) / 2 - minX);
    const dy = Math.round((BOARD_H - h) / 2 - minY);

    return cells.map(function (c, i) {
      return {
        id: i,
        x: c.ux * HALF_X + dx,
        y: c.uy * HALF_Y + dy,
        z: c.z,
        w: CARD_W,
        h: CARD_H
      };
    });
  }

  function computeBlockers(positions) {
    const n = positions.length;
    const blockers = new Array(n).fill(BI(0));
    for (let i = 0; i < n; i++) {
      const a = positions[i];
      let mask = BI(0);
      for (let j = 0; j < n; j++) {
        const b = positions[j];
        if (b.z <= a.z) continue;
        const overlap =
          a.x < b.x + b.w && a.x + a.w > b.x &&
          a.y < b.y + b.h && a.y + a.h > b.y;
        if (overlap) mask |= bitOf(j);
      }
      blockers[i] = mask;
    }
    return blockers;
  }

  // ---------- 随机顺序 & 类型分配 ----------
  function randomLinearExtension(indices, blockers, rng) {
    const remAll = maskFromIndices(indices);
    let rem = remAll;
    const order = [];
    while (rem !== BI(0)) {
      const free = [];
      for (let k = 0; k < indices.length; k++) {
        const i = indices[k];
        const b = bitOf(i);
        if ((rem & b) !== BI(0) && (blockers[i] & rem) === BI(0)) free.push(i);
      }
      if (!free.length) throw new Error('No free card: layout graph has a cycle');
      const pick = free[Math.floor(rng() * free.length) % free.length];
      order.push(pick);
      rem &= ~bitOf(pick);
    }
    return order;
  }

  /**
   * 按 order 依次给卡片安排类型。
   * 起点盘面为 residues（每种喵在盘里的张数），必须保证每一步结束后盘里不超过 cap 张。
   * 返回类型序列，失败返回 null（超预算会重试）。
   */
  function assignSequence(order, counts, residues, cap, rng, activeTypes, budget) {
    const n = order.length;
    const c = counts.slice();
    const r = residues.slice();
    let load = 0;
    for (let k = 0; k < r.length; k++) load += r[k];
    let steps = 0;
    const limit = budget || 40000;
    const seq = new Array(n);

    function dfs(k) {
      if (++steps > limit) throw new Error('ASSIGN_BUDGET');
      if (k === n) {
        if (load !== 0) return false;
        for (let t = 0; t < c.length; t++) if (c[t] !== 0) return false;
        return true;
      }
      const cand = [];
      for (let t = 0; t < r.length; t++) {
        if (c[t] <= 0) continue;
        const res = r[t];
        let newLoad;
        if (res === 2) {
          newLoad = load - 2;
        } else {
          newLoad = load + 1;
          if (newLoad > cap) continue;
        }
        let w;
        if (res === 2) w = 2.6;
        else if (res === 1) w = 1.2;
        else w = 0.85;
        if (cap - newLoad <= 1) w *= 1.08;
        // 指数竞赛采样做加权随机排序
        const u = Math.max(rng(), 1e-9);
        const key = -Math.log(u) / w;
        cand.push({ t: t, res: res, newLoad: newLoad, key: key });
      }
      if (!cand.length) return false;
      cand.sort(function (a, b) { return a.key - b.key; });

      for (let m = 0; m < cand.length; m++) {
        const ch = cand[m];
        const prevLoad = load;
        c[ch.t]--;
        r[ch.t] = ch.res === 2 ? 0 : ch.res + 1;
        load = ch.newLoad;
        seq[k] = activeTypes[ch.t];
        if (dfs(k + 1)) return true;
        load = prevLoad;
        r[ch.t] = ch.res;
        c[ch.t]++;
      }
      return false;
    }

    return dfs(0) ? seq : null;
  }

  // ---------- 关卡生成 ----------
  function getLevelDef(levelIndex, difficulty) {
    return levelCfg(levelIndex, difficulty);
  }

  function createLevel(levelIndex, rng, difficulty) {
    rng = rng || Math.random;
    difficulty = difficulty || DEFAULT_DIFFICULTY;
    const cfg = levelCfg(levelIndex, difficulty);

    const positions = buildPositions(cfg.layers);
    const blockers = computeBlockers(positions);
    const n = positions.length;
    const indices = [];
    for (let i = 0; i < n; i++) indices.push(i);

    const typeTotals = zeroByType();
    for (let k = 0; k < cfg.types.length; k++) {
      const triples = Array.isArray(cfg.triplesPerType) ? cfg.triplesPerType[k] : cfg.triplesPerType;
      typeTotals[cfg.types[k]] = triples * 3;
    }

    const counts = cfg.types.map(function (t) { return typeTotals[t]; });
    const residues = cfg.types.map(function () { return 0; });
    let types = null;
    let refOrder = null;

    for (let attempt = 0; attempt < 80 && !types; attempt++) {
      const order = randomLinearExtension(indices, blockers, rng);
      let seq = null;
      try {
        seq = assignSequence(order, counts, residues, cfg.maxLoad, rng, cfg.types, 40000);
      } catch (err) {
        if (err && err.message === 'ASSIGN_BUDGET') seq = null;
        else throw err;
      }
      if (seq) {
        types = new Array(n);
        for (let k = 0; k < order.length; k++) types[order[k]] = seq[k];
        refOrder = order;
      }
    }
    if (!types) throw new Error('Failed to generate a solvable level');

    const state = {
      remaining: (BI(1) << BigInt(n)) - BI(1), // n 最大 48，必须按实际张数铺满掩码
      tray: [],
      types: types.slice(),
      cleared: zeroByType(),
      moves: 0,
      shufflesLeft: cfg.shuffles,
      solution: null
    };
    // 记下生成时的必胜取牌顺序：提示功能优先沿用它（见 findHint）
    state.solution = refOrder.slice();

    return {
      levelIndex: levelIndex,
      difficulty: difficulty,
      cfg: cfg,
      positions: positions,
      blockers: blockers,
      typeTotals: typeTotals,
      initialState: state
    };
  }

  // ---------- 取牌规则 ----------
  function isFree(layout, remaining, tileId) {
    if (tileId < 0 || tileId >= layout.positions.length) return false;
    const b = bitOf(tileId);
    if ((remaining & b) === BI(0)) return false;
    return (layout.blockers[tileId] & remaining) === BI(0);
  }

  function freeIds(layout, remaining) {
    const out = [];
    for (let i = 0; i < layout.positions.length; i++) {
      if (isFree(layout, remaining, i)) out.push(i);
    }
    return out;
  }

  function pick(layout, state, tileId) {
    if (!isFree(layout, state.remaining, tileId)) return null;

    const s = cloneState(state);
    const type = s.types[tileId];
    s.remaining &= ~bitOf(tileId);

    // 同款喵排在一起：插到最后一张同款喵后面
    let insertAt = s.tray.length;
    for (let k = s.tray.length - 1; k >= 0; k--) {
      if (s.types[s.tray[k]] === type) { insertAt = k + 1; break; }
    }
    s.tray.splice(insertAt, 0, tileId);

    const same = [];
    for (let k = 0; k < s.tray.length; k++) {
      if (s.types[s.tray[k]] === type) same.push(s.tray[k]);
    }

    let matched = false;
    let matchedIds = [];
    let dead = false;

    if (same.length === 3) {
      matched = true;
      matchedIds = same.slice();
      s.tray = s.tray.filter(function (id) { return s.types[id] !== type; });
      s.cleared[type] = (s.cleared[type] || 0) + 3;
    } else if (s.tray.length >= CAPACITY) {
      dead = true;
    }
    s.moves += 1;

    return {
      state: s,
      tileType: type,
      matched: matched,
      matchedType: matched ? type : null,
      matchedIds: matchedIds,
      dead: dead
    };
  }

  // ---------- 洗牌：只重排台面上还没拿走的喵卡，盘子保持不动 ----------
  function reshuffle(layout, state, rng) {
    rng = rng || Math.random;
    if (state.shufflesLeft <= 0) return null;
    if (state.tray.length >= CAPACITY) return null;

    const boardIdx = [];
    for (let i = 0; i < layout.positions.length; i++) {
      if ((state.remaining & bitOf(i)) !== BI(0)) boardIdx.push(i);
    }
    if (!boardIdx.length) return null;

    const trayCounts = zeroByType();
    for (let k = 0; k < state.tray.length; k++) {
      const t = state.types[state.tray[k]];
      trayCounts[t] = (trayCounts[t] || 0) + 1;
    }

    const needed = {};
    const active = [];
    let totalNeeded = 0;
    for (let k = 0; k < TYPE_IDS.length; k++) {
      const t = TYPE_IDS[k];
      const left = (layout.typeTotals[t] || 0) - (state.cleared[t] || 0) - (trayCounts[t] || 0);
      if (left < 0) return null;
      needed[t] = left;
      totalNeeded += left;
      if (left > 0 || trayCounts[t] > 0) active.push(t);
    }
    if (totalNeeded !== boardIdx.length) return null;

    const cap = SAFE_LOAD;
    const counts = active.map(function (t) { return needed[t]; });
    const residues = active.map(function (t) { return trayCounts[t] || 0; });
    if (state.tray.length > cap) return null;

    for (let attempt = 0; attempt < 150; attempt++) {
      const order = randomLinearExtension(boardIdx, layout.blockers, rng);
      let seq = null;
      try {
        seq = assignSequence(order, counts, residues, cap, rng, active, 60000);
      } catch (err) {
        if (err && err.message === 'ASSIGN_BUDGET') seq = null;
        else throw err;
      }
      if (!seq) continue;
      const s = cloneState(state);
      for (let k = 0; k < order.length; k++) s.types[order[k]] = seq[k];
      s.shufflesLeft -= 1;
      s.solution = order.slice();
      return { state: s };
    }
    return null;
  }

  // ---------- 提示求解器（DFS + 记忆化 + 随机重启） ----------
  function findHint(layout, state, opts) {
    const options = opts || {};
    const budget = options.budget || 300000;
    const n = layout.positions.length;
    const T = TYPE_IDS.length;
    const typeIdx = new Int8Array(n);
    const typeLookup = {};
    for (let t = 0; t < T; t++) typeLookup[TYPE_IDS[t]] = t;
    for (let i = 0; i < n; i++) typeIdx[i] = typeLookup[state.types[i]];

    const res = new Array(T).fill(0);
    for (let k = 0; k < state.tray.length; k++) {
      const t = typeIdx[state.tray[k]];
      res[t] += 1;
    }
    const load = state.tray.length;
    if (load >= CAPACITY) return { status: 'lose', move: -1, nodes: 0 };
    if (state.remaining === BI(0)) return { status: 'win', move: -1, nodes: 0 };

    // 每张卡直接压住了多少张（提示排序用的轻量启发式）
    const coverWeight = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let cnt = 0;
      for (let j = 0; j < n; j++) {
        if ((layout.blockers[j] & bitOf(i)) !== BI(0)) cnt++;
      }
      coverWeight[i] = cnt;
    }

    const bits = new Array(n);
    for (let i = 0; i < n; i++) bits[i] = bitOf(i);

    // 参考解优先：生成（或洗牌）时留下的必胜取牌顺序。
    // 同一局面下，把参考解里还在场的牌按原顺序依次拿走，必定每一步都拿得动；
    // 只要中途不会把盘子撑爆，走完就是一条完整可验证的必胜路线。
    const sol = Array.isArray(state.solution) ? state.solution : null;
    let solPos = null;
    if (sol) {
      solPos = new Array(n).fill(-1);
      for (let k = 0; k < sol.length; k++) solPos[sol[k]] = k;
      let first = -1;
      for (let k = 0; k < sol.length; k++) {
        if ((state.remaining & bits[sol[k]]) !== BI(0)) { first = sol[k]; break; }
      }
      if (first >= 0) {
        let sim = state;
        let ok = true;
        for (let k = solPos[first]; k < sol.length; k++) {
          const id = sol[k];
          if ((sim.remaining & bits[id]) === BI(0)) continue;
          const rr = pick(layout, sim, id);
          if (!rr || rr.dead) { ok = false; break; }
          sim = rr.state;
        }
        if (ok && sim.remaining === BI(0)) return { status: 'win', move: first, nodes: 0, via: 'solution' };
      }
    }

    const provenFailed = new Set(); // 已证明「怎么走都赢不了」的盘面（跨轮次共享）
    let nodes = 0;
    let rootMove = -1;

    // 单轮 DFS。jitter > 0 时对启发式得分加随机扰动，做随机重启。
    function run(limit, jitter, seed) {
      const failed = new Set();
      let local = 0;
      let aborted = false;
      let s = seed >>> 0;
      function rand() {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      }

      function dfs(mask, curLoad, depth) {
        if (mask === BI(0)) return true;
        if (provenFailed.has(mask) || failed.has(mask)) return false;
        if (++local > limit || ++nodes > budget) { aborted = true; return false; }

        const cand = [];
        const freeByType = new Array(T).fill(0);
        for (let i = 0; i < n; i++) {
          const b = bits[i];
          if ((mask & b) === BI(0)) continue;
          if ((layout.blockers[i] & mask) !== BI(0)) continue;
          const t = typeIdx[i];
          const r = res[t];
          let newLoad;
          if (r === 2) newLoad = curLoad - 2;
          else {
            newLoad = curLoad + 1;
            if (newLoad > SAFE_LOAD) continue;
          }
          freeByType[t] += 1;
          cand.push({ i: i, t: t, r: r, newLoad: newLoad, score: 0 });
        }
        if (!cand.length) {
          failed.add(mask);
          return false;
        }

        for (let k = 0; k < cand.length; k++) {
          const c = cand[k];
          let score = 0;
          if (c.r === 2) score += 60000;         // 能立刻凑成三张，最优先
          score += (freeByType[c.t] - 1) * 2500; // 同款都在台面上，拿了不占盘
          if (c.r === 1) score += 900;           // 盘里已有一张，拿第二张
          else if (c.r === 0) score += 80;
          if (c.newLoad === 0) score += 600;
          score += coverWeight[c.i] * 12;
          if (solPos && solPos[c.i] >= 0) score += (n - solPos[c.i]) * 40;
          if (jitter > 0) score += rand() * jitter;
          c.score = score;
        }
        cand.sort(function (a, b) {
          if (b.score !== a.score) return b.score - a.score;
          return a.i - b.i;
        });

        for (let k = 0; k < cand.length; k++) {
          const c = cand[k];
          const prev = res[c.t];
          res[c.t] = c.r === 2 ? 0 : c.r + 1;
          const ok = dfs(mask ^ bits[c.i], c.newLoad, depth + 1);
          res[c.t] = prev;
          if (ok) {
            if (depth === 0) rootMove = c.i;
            return true;
          }
          if (aborted) return false;
        }
        if (!aborted) failed.add(mask);
        return false;
      }

      const solved = dfs(state.remaining, load, 0);
      for (const m of failed) provenFailed.add(m);
      if (solved) return 'win';
      if (aborted) return 'unknown';
      return 'lose';
    }

    // 先按固定启发式做一轮有限搜索
    let r0 = run(Math.min(options.firstCap || 40000, budget), 0, 1);
    if (r0 === 'win') return { status: 'win', move: rootMove, nodes: nodes };
    if (r0 === 'lose') return { status: 'lose', move: -1, nodes: nodes };

    // 没找到：换随机扰动的顺序多试几轮（每轮小预算，找到的也是一条完整可赢的路线）
    const restarts = options.restarts != null ? options.restarts : 28;
    const chunk = options.chunk || 7000;
    const jitters = [2500, 6000, 15000, 40000];
    for (let a = 1; a <= restarts && nodes < budget; a++) {
      const lim = Math.min(chunk, budget - nodes);
      if (lim <= 0) break;
      const r = run(lim, jitters[(a - 1) % jitters.length], (0x9e3779b9 ^ Math.imul(a, 2654435761)) >>> 0);
      if (r === 'win') return { status: 'win', move: rootMove, nodes: nodes };
      if (r === 'lose') return { status: 'lose', move: -1, nodes: nodes };
    }

    // 还有预算就再做一轮完整（不扰动）搜索，尽力判负
    if (nodes < budget) {
      const r = run(budget - nodes, 0, 7);
      if (r === 'win') return { status: 'win', move: rootMove, nodes: nodes };
      if (r === 'lose') return { status: 'lose', move: -1, nodes: nodes };
    }
    return { status: 'unknown', move: -1, nodes: nodes };
  }

  // ---------- 调试/测试辅助 ----------
  function countOnBoard(mask, n) {
    let c = 0;
    for (let i = 0; i < n; i++) if ((mask & bitOf(i)) !== BI(0)) c++;
    return c;
  }

  return {
    CAPACITY: CAPACITY,
    SAFE_LOAD: SAFE_LOAD,
    CARD_W: CARD_W,
    CARD_H: CARD_H,
    BOARD_W: BOARD_W,
    BOARD_H: BOARD_H,
    TYPE_IDS: TYPE_IDS,
    LEVEL_DEFS: LEVEL_DEFS,
    DIFFICULTY_IDS: DIFFICULTY_IDS,
    DIFFICULTY_DEFS: DIFFICULTY_DEFS,
    DEFAULT_DIFFICULTY: DEFAULT_DIFFICULTY,
    getDifficultyDef: getDifficultyDef,
    getLevelDef: getLevelDef,
    createLevel: createLevel,
    buildPositions: buildPositions,
    computeBlockers: computeBlockers,
    isFree: isFree,
    freeIds: freeIds,
    pick: pick,
    reshuffle: reshuffle,
    findHint: findHint,
    cloneState: cloneState,
    countOnBoard: countOnBoard,
    _internal: {
      assignSequence: assignSequence,
      randomLinearExtension: randomLinearExtension,
      bitOf: bitOf
    }
  };
});
