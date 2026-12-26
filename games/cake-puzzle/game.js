/* 静姝的蛋糕铺 · 蛋糕拼图 */
(() => {
  'use strict';

  const CX = 450;
  const BASE_Y = 545;
  const LAYER_H = 74;
  const LAYER_RY = 20;
  const LAYER_STEP = 70;
  const SAVE_KEY = 'jingshu_cake_save_v1';

  const FLAVORS = {
    vanilla: { name: '原味海绵', side: '#f0d5a1', top: '#fbe9c6', crumb: '#dcb97e' },
    cocoa:   { name: '可可',     side: '#8b5b41', top: '#a67254', crumb: '#6a402c' },
    matcha:  { name: '抹茶',     side: '#a5ba80', top: '#c2d29f', crumb: '#879e63' },
    velvet:  { name: '红丝绒',   side: '#b65058', top: '#d16e75', crumb: '#923b43' },
    lemon:   { name: '柠檬',     side: '#f2d98f', top: '#fbebb7', crumb: '#dec16b' }
  };

  const CREAMS = {
    white:      { name: '香草白',   color: '#fff8ef', shade: '#ede0cd', drip: '#fffaf3' },
    strawberry: { name: '草莓粉',   color: '#f8d3d4', shade: '#e8b4b7', drip: '#fbdddd' },
    cocoa:      { name: '巧克力',   color: '#7a4d38', shade: '#5d3827', drip: '#8a5a42' },
    matcha:     { name: '抹茶奶',   color: '#c9d8ac', shade: '#acbe89', drip: '#d6e2bd' },
    caramel:    { name: '焦糖',     color: '#e7b981', shade: '#ce9b5f', drip: '#edc692' },
    blueberry:  { name: '蓝莓奶',   color: '#cfc9e6', shade: '#b2aad4', drip: '#dcd7ef' }
  };

  const FINISHES = {
    smooth: '光滑抹面',
    whip:   '裱花裙边',
    naked:  '裸蛋糕'
  };

  const DRIPS = {
    none:       { name: '不淋面', color: null },
    same:       { name: '同色淋面', color: 'same' },
    strawberry: { name: '草莓淋面', color: '#e67c82' },
    chocolate:  { name: '巧克力淋面', color: '#6b3f2c' },
    caramel:    { name: '焦糖淋面', color: '#d59a56' }
  };

  // 每个装饰以 (0,0) 为中心，约 46×46
  const TOPPINGS = {
    strawberry: { name: '草莓', draw: () => `
      <path d="M0 20 C-13 12 -16 -3 -9 -11 C-4 -16 0 -11 0 -11 C0 -11 4 -16 9 -11 C16 -3 13 12 0 20Z" fill="url(#straw)"/>
      <path d="M-11 -10 C-16 -15 -8 -18 -3 -13 C-1 -20 3 -20 4 -13 C10 -18 16 -14 11 -10 C6 -8 -6 -8 -11 -10Z" fill="#5c8c54"/>
      <path d="M0 -13 L0 -19" stroke="#4a7543" stroke-width="2" stroke-linecap="round"/>
      <g fill="#fbe3a8" opacity=".85">
        <ellipse cx="-5" cy="-3" rx="1.1" ry="1.6" transform="rotate(-18 -5 -3)"/>
        <ellipse cx="4" cy="-4" rx="1.1" ry="1.6" transform="rotate(18 4 -4)"/>
        <ellipse cx="-7" cy="5" rx="1.1" ry="1.6" transform="rotate(-18 -7 5)"/>
        <ellipse cx="0" cy="3" rx="1.1" ry="1.6"/>
        <ellipse cx="6" cy="6" rx="1.1" ry="1.6" transform="rotate(18 6 6)"/>
        <ellipse cx="-2" cy="12" rx="1" ry="1.5"/>
        <ellipse cx="4" cy="13" rx="1" ry="1.5"/>
      </g>
      <path d="M-8 -4 C-10 3 -7 10 -3 13" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".4" fill="none"/>` },
    blueberry: { name: '蓝莓', draw: () => `
      <circle cx="0" cy="2" r="12.5" fill="url(#blue)"/>
      <path d="M-5 -7 L-2 -10 L0 -7 L3 -10 L5 -7 L3 -4 L-3 -4Z" fill="#3a416b"/>
      <circle cx="-4.5" cy="-2.5" r="2.6" fill="#fff" opacity=".35"/>` },
    raspberry: { name: '树莓', draw: () => `
      <g fill="url(#rasp)">
        <circle cx="-7" cy="-3" r="6"/><circle cx="0" cy="-5" r="6.2"/><circle cx="7" cy="-3" r="6"/>
        <circle cx="-9" cy="4" r="5.6"/><circle cx="-3" cy="3" r="6"/><circle cx="3" cy="3" r="6"/><circle cx="9" cy="4" r="5.6"/>
        <circle cx="-5" cy="10" r="5.4"/><circle cx="1" cy="10" r="5.4"/><circle cx="6" cy="10" r="5"/>
        <circle cx="-1" cy="15" r="4.6"/>
      </g>
      <g fill="#fff" opacity=".28">
        <circle cx="-8" cy="-5" r="1.8"/><circle cx="-1" cy="-7" r="1.9"/><circle cx="6" cy="-5" r="1.8"/>
        <circle cx="-4" cy="1" r="1.6"/><circle cx="4" cy="1" r="1.6"/><circle cx="-2" cy="8" r="1.5"/>
      </g>
      <path d="M-6 -9 Q0 -15 6 -9" stroke="#5d8c55" stroke-width="2.2" fill="none" stroke-linecap="round"/>` },
    cherry: { name: '樱桃', draw: () => `
      <path d="M3 -4 C5 -16 12 -22 17 -22" stroke="#5d7e4d" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M12 -19 C18 -23 23 -19 20 -14 C16 -13 13 -16 12 -19Z" fill="#6d955a"/>
      <circle cx="0" cy="4" r="11.5" fill="url(#cher)"/>
      <ellipse cx="-4" cy="0" rx="3" ry="2" fill="#fff" opacity=".45" transform="rotate(-35 -4 0)"/>` },
    orange: { name: '橙片', draw: () => `
      <path d="M-18 8 A18 18 0 0 1 18 8 Z" fill="#f6a44e" stroke="#fff3de" stroke-width="3"/>
      <path d="M-14 8 A14 14 0 0 1 14 8 Z" fill="#f9b45f"/>
      <g stroke="#fff2dc" stroke-width="1.6">
        <path d="M0 8 L0 -6"/><path d="M0 8 L-10 -2"/><path d="M0 8 L10 -2"/>
        <path d="M0 8 L-13 5"/><path d="M0 8 L13 5"/>
      </g>
      <circle cx="0" cy="8" r="2.4" fill="#fff5e5"/>` },
    kiwi: { name: '猕猴桃', draw: () => `
      <circle cx="0" cy="0" r="14" fill="#8cae55" stroke="#6d8a40" stroke-width="2"/>
      <circle cx="0" cy="0" r="11.5" fill="#b8d47d"/>
      <ellipse cx="0" cy="0" rx="4" ry="4.5" fill="#f3f5dc"/>
      <g fill="#3c3527">
        <ellipse cx="0" cy="-7.2" rx="1.1" ry="1.7"/><ellipse cx="5" cy="-5.2" rx="1.1" ry="1.7" transform="rotate(45 5 -5.2)"/>
        <ellipse cx="7.2" cy="0" rx="1.7" ry="1.1"/><ellipse cx="5" cy="5.2" rx="1.1" ry="1.7" transform="rotate(-45 5 5.2)"/>
        <ellipse cx="0" cy="7.2" rx="1.1" ry="1.7"/><ellipse cx="-5" cy="5.2" rx="1.1" ry="1.7" transform="rotate(45 -5 5.2)"/>
        <ellipse cx="-7.2" cy="0" rx="1.7" ry="1.1"/><ellipse cx="-5" cy="-5.2" rx="1.1" ry="1.7" transform="rotate(-45 -5 -5.2)"/>
      </g>` },
    mint: { name: '薄荷叶', draw: () => `
      <path d="M0 13 C-4 4 -14 -2 -16 -11 C-6 -13 1 -7 1 1 C1 -8 8 -15 17 -13 C16 -3 7 5 0 13Z" fill="#6e9c63"/>
      <path d="M0 12 L0 -8 M0 3 L-10 -7 M0 0 L10 -8" stroke="#4e7847" stroke-width="1.3" fill="none" stroke-linecap="round"/>` },
    chocolate: { name: '巧克力', draw: () => `
      <g transform="rotate(-14)">
        <rect x="-12" y="-10" width="24" height="20" rx="2" fill="#5b3727"/>
        <path d="M-12 -4 H12 M-4 -10 V10 M4 -10 V10" stroke="#3f2418" stroke-width="1.4"/>
        <path d="M-10 -8 H10" stroke="#8b5c42" stroke-width="1.5" opacity=".7"/>
      </g>` },
    pearl: { name: '糖珠', draw: () => `
      <circle cx="-7" cy="3" r="4.5" fill="#f2b8c2"/>
      <circle cx="3" cy="-4" r="4" fill="#f6d88b"/>
      <circle cx="8" cy="6" r="4.2" fill="#a9c9b0"/>
      <circle cx="-2" cy="9" r="3.6" fill="#c8b7e3"/>
      <g fill="#fff" opacity=".6">
        <circle cx="-8.2" cy="1.5" r="1.3"/><circle cx="1.8" cy="-5.2" r="1.2"/><circle cx="6.8" cy="4.5" r="1.2"/>
      </g>` },
    candle: { name: '蜡烛', draw: (lit = true) => `
      ${lit ? `<ellipse cx="0" cy="-27" rx="16" ry="19" fill="url(#glow)" opacity=".55"/>` : ''}
      <rect x="-4.5" y="-22" width="9" height="42" rx="2.5" fill="url(#candleStripe)"/>
      <path d="M-4.5 -22 H4.5" stroke="#f7e6dc" stroke-width="2" stroke-linecap="round"/>
      <path d="M0 -22 L0 -26" stroke="#5b4438" stroke-width="1.6" stroke-linecap="round"/>
      ${lit ? `<path d="M0 -39 C-5.5 -33 -5 -27 0 -25 C5 -27 5.5 -33 0 -39Z" fill="url(#flame)"/>
              <path d="M0 -34 C-2 -31 -2 -28 0 -27 C2 -28 2 -31 0 -34Z" fill="#fff6c9"/>` : ''}` }
  };

  const ORDERS = [
    { id: 1, name: '草莓初雪', desc: '单层原味胚，香草白奶油，三颗草莓与一根蜡烛。',
      layers: ['vanilla'], cream: 'white', finish: 'smooth', drip: 'none',
      items: [{ type: 'strawberry', n: 3 }, { type: 'candle', n: 1 }] },
    { id: 2, name: '莓果午后', desc: '双层原味，草莓粉奶油与草莓淋面，莓果和薄荷。',
      layers: ['vanilla', 'vanilla'], cream: 'strawberry', finish: 'whip', drip: 'same',
      items: [{ type: 'strawberry', n: 3 }, { type: 'blueberry', n: 3 }, { type: 'raspberry', n: 2 }, { type: 'mint', n: 1 }] },
    { id: 3, name: '柑橘三重奏', desc: '两层柠檬胚，焦糖奶油与焦糖淋面，橙片配薄荷。',
      layers: ['lemon', 'lemon'], cream: 'caramel', finish: 'smooth', drip: 'caramel',
      items: [{ type: 'orange', n: 3 }, { type: 'mint', n: 2 }, { type: 'candle', n: 2 }] },
    { id: 4, name: '生日三层', desc: '三层可可与原味交替，巧克力奶油，五根蜡烛配糖珠。',
      layers: ['cocoa', 'vanilla', 'cocoa'], cream: 'cocoa', finish: 'smooth', drip: 'chocolate',
      items: [{ type: 'candle', n: 5 }, { type: 'pearl', n: 2 }, { type: 'chocolate', n: 3 }] },
    { id: 5, name: '森林浆果', desc: '抹茶与红丝绒三层，抹茶裸蛋糕，蓝莓树莓铺满顶。',
      layers: ['matcha', 'velvet', 'matcha'], cream: 'matcha', finish: 'naked', drip: 'none',
      items: [{ type: 'blueberry', n: 4 }, { type: 'raspberry', n: 4 }, { type: 'mint', n: 2 }] },
    { id: 6, name: '樱桃小车', desc: '原味加红丝绒，草莓粉奶油与草莓淋面，樱桃和蜡烛。',
      layers: ['vanilla', 'velvet'], cream: 'strawberry', finish: 'whip', drip: 'strawberry',
      items: [{ type: 'cherry', n: 4 }, { type: 'candle', n: 3 }, { type: 'pearl', n: 2 }] }
  ];

  // ---------- 状态 ----------
  let save = loadSave();
  const params = new URLSearchParams(location.search);
  let mode = params.get('mode') === 'free' ? 'free' : 'order';
  const orderParam = Number(params.get('order'));
  let orderIdx = Number.isInteger(orderParam) && orderParam >= 1 && orderParam <= ORDERS.length
    ? orderParam - 1 : 0;
  let step = 1;
  let state = blankState();
  if (mode === 'free' && save.free) state = clone(save.free);
  let history = [];
  let selectedId = null;
  let soundOn = true;
  let toastTimer = null;
  let audioCtx = null;
  let uid = 1;

  function blankState() {
    return { layers: ['vanilla'], cream: 'white', finish: 'smooth', drip: 'none', items: [] };
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function loadSave() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || { stars: {}, free: null }; }
    catch { return { stars: {}, free: null }; }
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {} }
  function currentOrder() { return ORDERS[orderIdx]; }

  function pushHistory() {
    history.push(JSON.stringify(state));
    if (history.length > 50) history.shift();
  }
  function undo() {
    if (!history.length) { toast('没有可撤销的操作'); return; }
    state = JSON.parse(history.pop());
    selectedId = null;
    renderAll();
    sfx('pop');
  }
  function resetCake() {
    pushHistory();
    state = blankState();
    selectedId = null;
    renderAll();
    toast('已重新开始');
  }

  // ---------- 几何 ----------
  function layerGeom(i, total) {
    const bottomY = BASE_Y - i * LAYER_STEP;
    const topY = bottomY - LAYER_H;
    const rx = (350 - i * 54) / 2;
    return { cx: CX, topY, bottomY, rx };
  }
  function topGeom() {
    return layerGeom(state.layers.length - 1, state.layers.length);
  }
  function dripColor() {
    if (state.drip === 'none') return null;
    if (state.drip === 'same') return CREAMS[state.cream].drip;
    return DRIPS[state.drip].color;
  }

  // ---------- SVG 公共 defs ----------
  function defs(prefix) {
    return `<defs>
      <linearGradient id="${prefix}straw" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f26b6a"/><stop offset="1" stop-color="#c73b48"/>
      </linearGradient>
      <radialGradient id="${prefix}blue" cx=".35" cy=".3" r=".75">
        <stop offset="0" stop-color="#6b72ae"/><stop offset="1" stop-color="#353c6a"/>
      </radialGradient>
      <radialGradient id="${prefix}rasp" cx=".35" cy=".3" r=".8">
        <stop offset="0" stop-color="#ec6c7d"/><stop offset="1" stop-color="#bf334c"/>
      </radialGradient>
      <radialGradient id="${prefix}cher" cx=".3" cy=".25" r=".8">
        <stop offset="0" stop-color="#ef5c5c"/><stop offset="1" stop-color="#ab2233"/>
      </radialGradient>
      <linearGradient id="${prefix}candleStripe" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#f6d5cf"/><stop offset=".25" stop-color="#fff7f2"/>
        <stop offset=".5" stop-color="#e89fa4"/><stop offset=".75" stop-color="#fff7f2"/>
        <stop offset="1" stop-color="#f0c4c0"/>
      </linearGradient>
      <radialGradient id="${prefix}glow">
        <stop offset="0" stop-color="#ffd98a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${prefix}flame" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffcf5e"/><stop offset="1" stop-color="#f2853b"/>
      </linearGradient>
      <radialGradient id="${prefix}plate" cx=".5" cy=".35" r=".7">
        <stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#f4eee6"/><stop offset="1" stop-color="#e2d6c8"/>
      </radialGradient>
    </defs>`;
  }
  // 将装饰片段中的 url(#xxx) 加上 prefix
  function prefixUrls(svg, prefix) {
    return svg.replace(/url\(#(straw|blue|rasp|cher|candleStripe|glow|flame)\)/g, `url(#${prefix}$1)`);
  }
  function iconSvg(type, prefix, vb = '-26 -44 52 68') {
    return `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg">${defs(prefix)}${prefixUrls(TOPPINGS[type].draw(true), prefix)}</svg>`;
  }

  // ---------- 蛋糕主体 ----------
  function renderCake(cake, prefix, opts = {}) {
    const p = prefix;
    const n = cake.layers.length;
    const cream = CREAMS[cake.cream];
    let drip = null;
    if (cake.drip === 'same') drip = cream.drip;
    else if (cake.drip !== 'none') drip = DRIPS[cake.drip] && DRIPS[cake.drip].color;
    const interactive = !!opts.interactive;

    let s = defs(p);
    // 柔光与桌面阴影
    s += `<ellipse cx="${CX}" cy="592" rx="290" ry="34" fill="#b9a48b" opacity=".16"/>
          <ellipse cx="${CX}" cy="576" rx="252" ry="40" fill="#a99278" opacity=".22"/>`;
    // 瓷盘
    s += `<ellipse cx="${CX}" cy="566" rx="252" ry="40" fill="url(#${p}plate)" stroke="#e4d8c9" stroke-width="2"/>
          <ellipse cx="${CX}" cy="562" rx="220" ry="30" fill="none" stroke="#e9dfd3" stroke-width="1.6"/>
          <path d="M260 553 A210 27 0 0 1 430 537" stroke="#fff" stroke-width="3" opacity=".65" fill="none" stroke-linecap="round"/>`;

    // 每一层（自下而上）
    for (let i = 0; i < n; i++) {
      const g = layerGeom(i, n);
      const fl = FLAVORS[cake.layers[i]];
      const bare = cake.finish === 'naked';
      const sideColor = bare ? fl.side : cream.color;
      const sideShade = bare ? fl.crumb : cream.shade;
      const topColor = bare ? cream.color : cream.color;
      const ry = LAYER_RY;

      // 侧面主体
      s += `<path d="M${g.cx - g.rx} ${g.topY} L${g.cx - g.rx} ${g.bottomY} A${g.rx} ${ry} 0 0 0 ${g.cx + g.rx} ${g.bottomY} L${g.cx + g.rx} ${g.topY} Z"
                  fill="${sideColor}" stroke="${sideShade}" stroke-width="1"/>`;
      // 侧面左右明暗
      s += `<path d="M${g.cx - g.rx} ${g.topY} L${g.cx - g.rx} ${g.bottomY} A${g.rx} ${ry} 0 0 0 ${g.cx - g.rx * .55} ${g.bottomY + ry * .83} L${g.cx - g.rx * .55} ${g.topY + ry * .2} Z"
                  fill="#000" opacity=".05"/>`;
      s += `<path d="M${g.cx + g.rx * .55} ${g.topY + ry * .2} L${g.cx + g.rx * .55} ${g.bottomY + ry * .83} A${g.rx} ${ry} 0 0 0 ${g.cx + g.rx} ${g.bottomY} L${g.cx + g.rx} ${g.topY} Z"
                  fill="#000" opacity=".045"/>`;

      if (bare) {
        // 裸蛋糕：海绵气孔 + 厚夹层奶油
        for (let k = 0; k < 26; k++) {
          const t = ((k * 37 + i * 13) % 100) / 100;
          const px = g.cx - g.rx * .84 + t * g.rx * 1.68;
          const py = g.topY + 12 + ((k * 19 + i * 7) % 46);
          s += `<ellipse cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" rx="${(k % 3 + 1.1).toFixed(1)}" ry="${(k % 2 + .9).toFixed(1)}" fill="${fl.crumb}" opacity=".55"/>`;
        }
        const cy = g.topY + 34;
        s += `<path d="M${g.cx - g.rx} ${cy} Q${g.cx - g.rx * .5} ${cy + 8} ${g.cx} ${cy + 2} T${g.cx + g.rx} ${cy} L${g.cx + g.rx} ${cy + 13} Q${g.cx + g.rx * .5} ${cy + 20} ${g.cx} ${cy + 15} T${g.cx - g.rx} ${cy + 13} Z"
                    fill="${cream.color}" opacity=".96"/>`;
      } else {
        // 抹奶油：细腻竖纹
        for (let k = 0; k < 11; k++) {
          const px = g.cx - g.rx * .86 + k * (g.rx * 1.72 / 10);
          s += `<path d="M${px.toFixed(1)} ${g.topY + 9} Q${(px + 3).toFixed(1)} ${g.topY + 36} ${px.toFixed(1)} ${g.bottomY - 4}"
                      stroke="${cream.shade}" stroke-width="1.2" opacity=".38" fill="none"/>`;
        }
      }
      // 底部夹层线与层间柔和阴影
      s += `<path d="M${g.cx - g.rx} ${g.bottomY - 1} A${g.rx} ${ry} 0 0 0 ${g.cx + g.rx} ${g.bottomY - 1}"
                  fill="none" stroke="${cream.shade}" stroke-width="3" opacity=".7"/>`;
      s += `<path d="M${g.cx - g.rx + 4} ${g.topY + 3} A${g.rx - 4} ${ry} 0 0 0 ${g.cx + g.rx - 4} ${g.topY + 3}"
                  fill="none" stroke="#5b4432" stroke-width="5" opacity=".06"/>`;

      // 裱花裙边
      if (cake.finish === 'whip') {
        const count = Math.round(g.rx / 11);
        for (let k = 0; k <= count; k++) {
          const t = k / count;
          const ang = Math.PI * (1 - t);
          const px = g.cx + Math.cos(ang) * g.rx;
          const py = g.topY + Math.sin(ang) * ry * .85;
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="6.5" fill="${cream.color}" stroke="${cream.shade}" stroke-width=".7"/>
                <path d="M${(px - 2.5).toFixed(1)} ${(py - 1).toFixed(1)} Q${px.toFixed(1)} ${(py + 3).toFixed(1)} ${(px + 2.5).toFixed(1)} ${(py - 1).toFixed(1)}"
                      stroke="${cream.shade}" stroke-width=".8" fill="none" opacity=".6"/>`;
        }
      }

      // 顶面椭圆与前沿分界
      s += `<ellipse cx="${g.cx}" cy="${g.topY}" rx="${g.rx + (cake.finish === 'whip' ? 3 : 0)}" ry="${ry}" fill="${topColor}" stroke="${cream.shade}" stroke-width="1"/>`;
      s += `<ellipse cx="${g.cx - g.rx * .12}" cy="${g.topY - ry * .16}" rx="${g.rx * .78}" ry="${ry * .72}" fill="#fff" opacity=".13"/>`;
      s += `<path d="M${g.cx - g.rx} ${g.topY} A${g.rx} ${ry} 0 0 0 ${g.cx + g.rx} ${g.topY}"
                  fill="none" stroke="${cream.shade}" stroke-width="2" opacity=".65"/>`;
    }

    // 顶层淋面滴落
    if (drip) {
      const g = layerGeom(n - 1, n);
      s += dripPath(g, drip);
    }

    // 装饰（按 y 排序，保证前后遮挡）
    const items = cake.items.slice().sort((a, b) => a.y - b.y);
    for (const it of items) {
      const def = TOPPINGS[it.type];
      if (!def) continue;
      const inner = prefixUrls(def.draw(it.type === 'candle' ? it.lit !== false : true), p);
      s += `<g transform="translate(${it.x.toFixed(1)} ${it.y.toFixed(1)}) rotate(${it.rot || 0}) scale(${it.scale || 1})"
               ${interactive ? `data-id="${it.id}" class="cake-item"` : ''} style="cursor:${interactive ? 'grab' : 'default'}">
              ${inner}
            </g>`;
    }
    return s;
  }

  function dripPath(g, color) {
    const { cx, topY, rx } = g;
    const ry = LAYER_RY;
    let s = `<ellipse cx="${cx}" cy="${topY}" rx="${rx}" ry="${ry}" fill="${color}"/>`;
    // 沿前沿弧的滴落，固定伪随机使预览与作品一致
    const drops = 9;
    for (let k = 0; k < drops; k++) {
      const t = (k + .5) / drops;
      const ang = Math.PI * (1 - t);
      const px = cx + Math.cos(ang) * (rx - 2);
      const py = topY + Math.sin(ang) * (ry - 1);
      const h = 12 + ((k * 23) % 26);
      const w = 8 + (k % 3) * 2;
      s += `<path d="M${(px - w / 2).toFixed(1)} ${py.toFixed(1)} L${(px - w / 2).toFixed(1)} ${(py + h - w / 2).toFixed(1)}
                    A${(w / 2).toFixed(1)} ${(w / 2).toFixed(1)} 0 0 0 ${(px + w / 2).toFixed(1)} ${(py + h - w / 2).toFixed(1)}
                    L${(px + w / 2).toFixed(1)} ${py.toFixed(1)} Z" fill="${color}"/>`;
    }
    // 前沿柔和高光
    s += `<path d="M${cx - rx * .65} ${topY + ry * .2} A${rx} ${ry} 0 0 0 ${cx + rx * .3} ${topY + ry * .94}"
                fill="none" stroke="#fff" stroke-width="2" opacity=".3" stroke-linecap="round"/>`;
    return s;
  }

  // ---------- 装饰默认落点 ----------
  function defaultPos(type) {
    const g = topGeom();
    const same = state.items.filter(it => it.type === type).length;
    const total = state.items.length;
    if (type === 'candle') {
      return { x: CX + (same - 2) * 40,
               y: g.topY - 18 - Math.floor(same / 4) * 4, scale: 1, rot: 0, lit: true };
    }
    const ang = (total * 2.399963) % (Math.PI * 2);
    const radius = .34 + .48 * ((total * 0.618) % 1);
    const x = CX + Math.cos(ang) * g.rx * radius;
    const y = g.topY - 4 + Math.sin(ang) * LAYER_RY * radius * .9;
    return { x, y, scale: 1, rot: ((same * 17) % 24) - 12, lit: true };
  }

  function addItem(type, x, y) {
    pushHistory();
    const pos = defaultPos(type);
    const item = {
      id: 'it' + (uid++),
      type,
      x: x != null ? x : pos.x,
      y: y != null ? y : pos.y,
      scale: pos.scale,
      rot: pos.rot,
      lit: true
    };
    state.items.push(item);
    renderAll();
    sfx('pop');
    if (mode === 'order') {
      const o = currentOrder();
      const req = o.items.find(t => t.type === type);
      if (!req) toast(`这单没要${TOPPINGS[type].name}，自由创作里可以随便加`);
    }
    return item;
  }

  // ---------- 订单预览布局 ----------
  function orderPreviewCake(order) {
    const fake = {
      layers: order.layers.slice(), cream: order.cream, finish: order.finish, drip: order.drip, items: []
    };
    const g = layerGeom(fake.layers.length - 1, fake.layers.length);
    let idx = 0;
    for (const group of order.items) {
      for (let k = 0; k < group.n; k++) {
        const row = Math.floor(idx / 5);
        const t = (k + .5) / group.n;
        const x = group.type === 'candle'
          ? CX + (k - (group.n - 1) / 2) * 34
          : CX - g.rx * .66 + t * g.rx * 1.32;
        fake.items.push({
          id: 'pv' + idx, type: group.type,
          x, y: g.topY - 4 - row * 17 - (group.type === 'candle' ? 8 : 0),
          scale: .88, rot: group.type === 'candle' ? 0 : ((idx * 13) % 20) - 10, lit: true
        });
        idx++;
      }
    }
    return fake;
  }

  // ---------- 评分 ----------
  function evaluate(cake, order) {
    const checks = [];
    let score = 0;
    // 层数 12
    const layersOk = cake.layers.length === order.layers.length;
    if (layersOk) score += 12;
    checks.push({ ok: layersOk, text: `${order.layers.length} 层蛋糕胚`, need: cake.layers.length + ' 层' });
    // 每层口味 6 分/层
    order.layers.forEach((fl, i) => {
      const ok = cake.layers[i] === fl;
      if (ok) score += 6;
      checks.push({ ok, text: `第 ${i + 1} 层：${FLAVORS[fl].name}`, need: ok ? '' : (cake.layers[i] ? FLAVORS[cake.layers[i]].name : '未选') });
    });
    // 奶油 12
    const creamOk = cake.cream === order.cream;
    if (creamOk) score += 12;
    checks.push({ ok: creamOk, text: `${CREAMS[order.cream].name}奶油`, need: creamOk ? '' : CREAMS[cake.cream].name });
    // 抹面 8
    const finishOk = cake.finish === order.finish;
    if (finishOk) score += 8;
    checks.push({ ok: finishOk, text: FINISHES[order.finish], need: finishOk ? '' : FINISHES[cake.finish] });
    // 淋面 10
    const dripOk = cake.drip === order.drip;
    if (dripOk) score += 10;
    checks.push({ ok: dripOk, text: DRIPS[order.drip].name, need: dripOk ? '' : DRIPS[cake.drip].name });

    // 装饰共 40 分，按种类均分
    const needTypes = order.items;
    const extraTypes = [...new Set(cake.items.map(i => i.type))].filter(t => !needTypes.some(o => o.type === t));
    const per = 40 / Math.max(1, needTypes.length);
    for (const req of needTypes) {
      const got = cake.items.filter(i => i.type === req.type).length;
      const ratio = Math.min(1, got / req.n);
      score += per * ratio;
      const ok = got === req.n;
      checks.push({ ok, text: `${TOPPINGS[req.type].name} × ${req.n}`, need: ok ? '' : `已有 ${got}` });
    }
    if (extraTypes.length) score = Math.max(0, score - extraTypes.length * 2);
    const maxScore = 12 + order.layers.length * 6 + 12 + 8 + 10 + 40;
    score = Math.round(score / maxScore * 100);
    return { score, checks, stars: score >= 90 ? 3 : score >= 70 ? 2 : score >= 45 ? 1 : 0 };
  }

  // ---------- 渲染 UI ----------
  const $ = id => document.getElementById(id);

  function renderAll() {
    renderStage();
    renderLeft();
    renderRight();
    renderTop();
    renderToolbar();
    if (mode === 'free') { save.free = clone(state); persist(); }
  }

  function renderStage() {
    const svg = $('cakeSvg');
    svg.innerHTML = renderCake(state, 'main', { interactive: true });
    $('stageHint').textContent = [
      '先定层数，再挑每层胚体的口味',
      '抹上奶油，决定淋面和抹面质感',
      '点选或拖放水果、蜡烛，装点你的蛋糕'
    ][step - 1];
  }

  function renderTop() {
    const picker = $('orderPicker');
    picker.hidden = mode !== 'order';
    picker.innerHTML = ORDERS.map((o, i) => {
      const st = save.stars[o.id] || 0;
      return `<button class="order-chip ${i === orderIdx && mode === 'order' ? 'active' : ''}" data-order="${i}">
                ${String(o.id).padStart(2, '0')} ${st ? `<span class="chip-stars">${'★'.repeat(st)}</span>` : ''}
              </button>`;
    }).join('');
    document.querySelectorAll('.mode-btn').forEach(b => {
      const on = b.dataset.mode === mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on);
    });
    $('stageTitle').textContent = mode === 'order'
      ? `订单 #${String(currentOrder().id).padStart(2, '0')} · ${currentOrder().name}`
      : '自由创作 · 你的蛋糕工作台';
    $('stageMeta').textContent = mode === 'order'
      ? '照着配方卡，把蛋糕一层层拼出来'
      : '层数、奶油、水果、蜡烛，都随你';
  }

  function renderToolbar() {
    $('btnPrev').disabled = step === 1;
    const nextText = { 1: '下一步：抹奶油', 2: '下一步：装点', 3: mode === 'order' ? '交订单，看看像不像' : '完成，拍照留念' };
    $('btnNext').textContent = nextText[step];
    $('btnUndo').disabled = history.length === 0;
    $('btnHint').hidden = mode !== 'order';
  }

  function renderLeft() {
    document.querySelectorAll('.step').forEach(b => {
      const s = +b.dataset.step;
      b.classList.toggle('active', s === step);
      b.classList.toggle('done', s < step);
    });
    const body = $('materialPanel');
    if (step === 1) {
      body.innerHTML = `
        <div class="group">
          <div class="group-label">叠几层</div>
          <div class="layer-count">${[1, 2, 3].map(n =>
            `<button class="count-btn ${state.layers.length === n ? 'active' : ''}" data-layers="${n}"><b>${n}</b>层</button>`
          ).join('')}</div>
        </div>
        <div class="group">
          <div class="group-label">每层胚体口味（自下而上）</div>
          <div class="layer-cards">${state.layers.map((fl, i) => `
            <div class="layer-card">
              <div class="layer-card-head"><b>第 ${i + 1} 层</b><small>${FLAVORS[fl].name}</small></div>
              <div class="flavor-row">${Object.entries(FLAVORS).map(([k, v]) => `
                <button class="flavor-dot ${fl === k ? 'active' : ''}" data-layer="${i}" data-flavor="${k}" title="${v.name}">
                  <span style="background:${v.side}"></span>
                </button>`).join('')}</div>
            </div>`).join('')}</div>
        </div>
        <div class="group">
          <div class="group-label">小提示</div>
          <p class="right-note" style="margin:0">先定层数与口味，裸露的海绵胚会先摆上工作台；下一步再抹奶油。</p>
        </div>`;
    } else if (step === 2) {
      body.innerHTML = `
        <div class="group">
          <div class="group-label">奶油口味</div>
          <div class="chip-row">${Object.entries(CREAMS).map(([k, v]) => `
            <button class="option ${state.cream === k ? 'active' : ''}" data-cream="${k}">
              <span class="swatch" style="background:${v.color}"></span>${v.name}
            </button>`).join('')}</div>
        </div>
        <div class="group">
          <div class="group-label">抹面方式</div>
          <div class="chip-row">${Object.entries(FINISHES).map(([k, v]) => `
            <button class="option ${state.finish === k ? 'active' : ''}" data-finish="${k}">${v}</button>`).join('')}</div>
        </div>
        <div class="group">
          <div class="group-label">顶部淋面</div>
          <div class="chip-row">${Object.entries(DRIPS).map(([k, v]) => `
            <button class="option ${state.drip === k ? 'active' : ''}" data-drip="${k}">
              ${v.color ? `<span class="swatch" style="background:${v.color === 'same' ? CREAMS[state.cream].drip : v.color}"></span>` : ''}${v.name}
            </button>`).join('')}</div>
        </div>`;
    } else {
      const counts = {};
      state.items.forEach(it => counts[it.type] = (counts[it.type] || 0) + 1);
      body.innerHTML = `
        <div class="group">
          <div class="group-label">水果与装饰 · 点一下添加，也可拖到蛋糕上</div>
          <div class="item-grid" id="itemGrid">${Object.entries(TOPPINGS).map(([k, v]) => `
            <button class="item-card ${counts[k] ? 'added' : ''}" data-topping="${k}" title="添加${v.name}">
              ${iconSvg(k, 'ic' + k)}
              <span>${v.name}${counts[k] ? ` · ${counts[k]}` : ''}</span>
            </button>`).join('')}</div>
        </div>
        <div class="group">
          <div class="group-label">摆放小技巧</div>
          <p class="right-note" style="margin:0">拖蛋糕上的装饰可移动位置；点选后出现工具条，能放大、旋转、删除，蜡烛还可以点燃或吹灭。</p>
        </div>`;
    }
  }

  function renderRight() {
    const body = $('rightPanel');
    if (mode === 'free') {
      $('rightTitle').textContent = '作品小记';
      const counts = {};
      state.items.forEach(it => counts[it.type] = (counts[it.type] || 0) + 1);
      body.innerHTML = `
        <div class="recipe-preview">${previewSvg(state)}</div>
        <div class="group-label">当前配方</div>
        <ul class="recipe-list">
          <li class="ok"><span class="check">✓</span><span class="txt">${state.layers.length} 层 · ${state.layers.map(f => FLAVORS[f].name).join(' / ')}</span></li>
          <li class="ok"><span class="check">✓</span><span class="txt">${CREAMS[state.cream].name} · ${FINISHES[state.finish]}</span></li>
          <li class="ok"><span class="check">✓</span><span class="txt">${DRIPS[state.drip].name}</span></li>
        </ul>
        <div style="margin-top:12px" class="group-label">装饰清单（${state.items.length} 件）</div>
        <div>${Object.entries(counts).map(([k, n]) =>
          `<span class="mini-item">${iconSvg(k, 'mn' + k, '-26 -44 52 68').replace('<svg ', '<svg style="width:20px;height:20px" ')}${TOPPINGS[k].name} × ${n}</span>`
        ).join('') || '<p class="right-note">还没放装饰，去左边挑点水果吧。</p>'}</div>
        <p class="right-note">做好了点「保存图片」，可以把蛋糕存成 PNG。</p>`;
      return;
    }
    const order = currentOrder();
    const ev = evaluate(state, order);
    $('rightTitle').textContent = `订单配方卡 · #${String(order.id).padStart(2, '0')}`;
    body.innerHTML = `
      <div class="recipe-preview">${previewSvg(orderPreviewCake(order))}</div>
      <p class="right-note" style="margin:-4px 0 12px">${order.desc}</p>
      <ul class="recipe-list">${ev.checks.map(c => `
        <li class="${c.ok ? 'ok' : ''}">
          <span class="check">${c.ok ? '✓' : '·'}</span>
          <span class="txt">${c.text}</span>
          ${c.need ? `<span class="need">${c.need}</span>` : ''}
        </li>`).join('')}</ul>
      <div class="progress-box">
        <div class="progress-head"><span>相似度</span><b>${ev.score}%</b></div>
        <div class="bar"><div class="bar-fill" style="width:${ev.score}%"></div></div>
        <button class="btn primary submit-btn" id="btnSubmit">交订单</button>
      </div>`;
  }

  function previewSvg(cake) {
    const topY = BASE_Y - (cake.layers.length - 1) * LAYER_STEP - LAYER_H;
    const y0 = topY - 56;
    return `<svg viewBox="160 ${y0} 580 ${628 - y0}" xmlns="http://www.w3.org/2000/svg">${renderCake(cake, 'pv' + (uid++))}</svg>`;
  }

  // ---------- 交互：步骤与选项 ----------
  $('materialPanel').addEventListener('click', e => {
    const el = e.target.closest('button');
    if (!el) return;
    if (el.dataset.layers) {
      pushHistory();
      const n = +el.dataset.layers;
      while (state.layers.length < n) state.layers.push('vanilla');
      while (state.layers.length > n) state.layers.pop();
      renderAll(); sfx('pop'); return;
    }
    if (el.dataset.flavor != null) {
      pushHistory();
      state.layers[+el.dataset.layer] = el.dataset.flavor;
      renderAll(); sfx('pop'); return;
    }
    if (el.dataset.cream) {
      pushHistory(); state.cream = el.dataset.cream; renderAll(); sfx('pop'); return;
    }
    if (el.dataset.finish) {
      pushHistory(); state.finish = el.dataset.finish; renderAll(); sfx('pop'); return;
    }
    if (el.dataset.drip) {
      pushHistory(); state.drip = el.dataset.drip; renderAll(); sfx('pop'); return;
    }
    if (el.dataset.topping) {
      addItem(el.dataset.topping);
    }
  });

  document.querySelectorAll('.step').forEach(b => b.addEventListener('click', () => {
    step = +b.dataset.step;
    selectedId = null; hideTools();
    renderAll(); sfx('step');
  }));
  $('btnPrev').addEventListener('click', () => { if (step > 1) { step--; selectedId = null; hideTools(); renderAll(); sfx('step'); } });
  $('btnNext').addEventListener('click', () => {
    if (step < 3) { step++; selectedId = null; hideTools(); renderAll(); sfx('step'); }
    else if (mode === 'order') submitOrder();
    else openFreeDone();
  });
  $('btnUndo').addEventListener('click', undo);
  $('btnReset').addEventListener('click', resetCake);
  $('btnSound').addEventListener('click', () => {
    soundOn = !soundOn;
    $('btnSound').classList.toggle('muted', !soundOn);
    toast(soundOn ? '音效已开启' : '音效已关闭');
  });
  $('orderPicker').addEventListener('click', e => {
    const chip = e.target.closest('[data-order]');
    if (!chip) return;
    orderIdx = +chip.dataset.order;
    state = blankState(); step = 1; history = []; selectedId = null; hideTools();
    renderAll(); sfx('step');
  });
  document.querySelectorAll('.mode-btn').forEach(b => b.addEventListener('click', () => {
    const newMode = b.dataset.mode;
    if (newMode === mode) return;
    if (mode === 'free') save.free = clone(state);
    mode = newMode;
    if (mode === 'free' && save.free) state = clone(save.free);
    else if (mode === 'order') state = blankState();
    step = 1; history = []; selectedId = null; hideTools();
    persist(); renderAll(); sfx('step');
  }));

  // ---------- 交互：拖拽素材卡 ----------
  let dragSource = null;
  let ghost = null;
  $('materialPanel').addEventListener('pointerdown', e => {
    const card = e.target.closest('[data-topping]');
    if (!card) return;
    dragSource = { type: card.dataset.topping, sx: e.clientX, sy: e.clientY, moved: false };
  });
  window.addEventListener('pointermove', e => {
    if (!dragSource) return;
    const dist = Math.hypot(e.clientX - dragSource.sx, e.clientY - dragSource.sy);
    if (dist > 7 && !dragSource.moved) {
      dragSource.moved = true;
      ghost = document.createElement('div');
      ghost.style.cssText = 'position:fixed;z-index:90;pointer-events:none;width:58px;height:58px;opacity:.9;filter:drop-shadow(0 4px 8px rgba(0,0,0,.2))';
      ghost.innerHTML = `<svg viewBox="-26 -44 52 68" width="58" height="58">${defs('gh')}${prefixUrls(TOPPINGS[dragSource.type].draw(true), 'gh')}</svg>`;
      document.body.appendChild(ghost);
      $('stage').classList.add('drop-active');
    }
    if (ghost) {
      ghost.style.left = (e.clientX - 29) + 'px';
      ghost.style.top = (e.clientY - 32) + 'px';
    }
  });
  window.addEventListener('pointerup', e => {
    if (!dragSource) return;
    const src = dragSource;
    dragSource = null;
    if (ghost) { ghost.remove(); ghost = null; }
    $('stage').classList.remove('drop-active');
    if (!src.moved) return; // 点击由 click 事件处理
    const stage = $('stage');
    const rect = stage.getBoundingClientRect();
    if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
      const pt = toSvgPoint(e.clientX, e.clientY);
      addItem(src.type, pt.x, pt.y);
    }
  });

  function toSvgPoint(clientX, clientY) {
    const svg = $('cakeSvg');
    const pt = svg.createSVGPoint();
    pt.x = clientX; pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: CX, y: 300 };
    const p = pt.matrixTransform(ctm.inverse());
    return { x: Math.max(40, Math.min(860, p.x)), y: Math.max(40, Math.min(630, p.y)) };
  }

  // ---------- 交互：蛋糕上的装饰 ----------
  let dragItem = null;
  const svg = $('cakeSvg');
  svg.addEventListener('pointerdown', e => {
    const g = e.target.closest('[data-id]');
    if (!g) { selectedId = null; hideTools(); return; }
    const id = g.dataset.id;
    const it = state.items.find(x => x.id === id);
    if (!it) return;
    const pt = toSvgPoint(e.clientX, e.clientY);
    dragItem = { id, dx: pt.x - it.x, dy: pt.y - it.y, sx: e.clientX, sy: e.clientY, moved: false };
    selectedId = id;
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', e => {
    if (!dragItem) return;
    if (Math.hypot(e.clientX - dragItem.sx, e.clientY - dragItem.sy) > 3 && !dragItem.moved) {
      pushHistory(); dragItem.moved = true;
    }
    if (!dragItem.moved) return;
    const it = state.items.find(x => x.id === dragItem.id);
    if (!it) return;
    const pt = toSvgPoint(e.clientX, e.clientY);
    it.x = Math.max(40, Math.min(860, pt.x - dragItem.dx));
    it.y = Math.max(40, Math.min(630, pt.y - dragItem.dy));
    renderStage();
    hideTools();
  });
  svg.addEventListener('pointerup', e => {
    if (!dragItem) return;
    const wasMoved = dragItem.moved;
    dragItem = null;
    if (!wasMoved) showTools();
    else renderRight();
  });
  svg.addEventListener('dblclick', e => {
    const g = e.target.closest('[data-id]');
    if (!g) return;
    const it = state.items.find(x => x.id === g.dataset.id);
    if (it && it.type === 'candle') { pushHistory(); it.lit = it.lit === false; renderAll(); sfx('candle'); }
  });

  // ---------- 浮动工具条 ----------
  function showTools() {
    if (!selectedId) { hideTools(); return; }
    const it = state.items.find(x => x.id === selectedId);
    if (!it) { hideTools(); return; }
    const g = svg.querySelector(`[data-id="${selectedId}"]`);
    if (!g) { hideTools(); return; }
    const box = g.getBoundingClientRect();
    const bar = $('itemTools');
    bar.hidden = false;
    bar.style.left = (box.left + box.width / 2) + 'px';
    bar.style.top = (box.top - 8) + 'px';
    bar.querySelector('[data-act="toggle"]').hidden = it.type !== 'candle';
  }
  function hideTools() { $('itemTools').hidden = true; }
  $('itemTools').addEventListener('click', e => {
    const btn = e.target.closest('[data-act]');
    if (!btn || !selectedId) return;
    const it = state.items.find(x => x.id === selectedId);
    if (!it) return;
    pushHistory();
    const act = btn.dataset.act;
    if (act === 'smaller') it.scale = Math.max(.55, +(it.scale - .12).toFixed(2));
    if (act === 'bigger') it.scale = Math.min(1.8, +(it.scale + .12).toFixed(2));
    if (act === 'rotate') it.rot = (it.rot + 20) % 360;
    if (act === 'toggle') { it.lit = it.lit === false; sfx('candle'); }
    if (act === 'delete') { state.items = state.items.filter(x => x.id !== selectedId); selectedId = null; hideTools(); sfx('pop'); }
    renderAll();
    if (selectedId) showTools();
  });
  window.addEventListener('scroll', hideTools, true);

  // ---------- 提示、提交、弹窗 ----------
  $('btnHint').addEventListener('click', () => {
    const order = currentOrder();
    const ev = evaluate(state, order);
    const bad = ev.checks.find(c => !c.ok);
    if (!bad) { toast('已经完全对上配方啦，快交订单吧'); return; }
    toast(`提示：${bad.text}${bad.need ? '（现在是' + bad.need + '）' : ''}`);
    sfx('step');
  });

  $('rightPanel').addEventListener('click', e => {
    if (e.target.closest('#btnSubmit')) submitOrder();
  });

  function submitOrder() {
    const order = currentOrder();
    const ev = evaluate(state, order);
    const prev = save.stars[order.id] || 0;
    if (ev.stars > prev) { save.stars[order.id] = ev.stars; persist(); }
    const title = ev.stars === 3 ? '完美复刻！' : ev.stars === 2 ? '很像了！' : ev.stars === 1 ? '拼出来了' : '还差一点点';
    const desc = ev.stars === 3
      ? '每一层都对上了，这块蛋糕可以端上生日桌了。'
      : ev.stars === 2 ? '主干没问题，再对照配方卡补齐几处细节。'
      : ev.stars === 1 ? '轮廓有了，照着下面的清单再调一调。'
      : '对照右侧配方卡，从蛋糕胚和奶油开始慢慢拼。';
    const misses = ev.checks.filter(c => !c.ok).map(c => `<div class="miss">✕ ${c.text}${c.need ? ' · 当前：' + c.need : ''}</div>`).join('');
    $('modalStars').textContent = '★'.repeat(ev.stars) + '☆'.repeat(3 - ev.stars);
    $('modalTitle').textContent = title;
    $('modalDesc').textContent = desc + ` 相似度 ${ev.score}%。`;
    $('modalList').innerHTML = `<div class="good">相似度 ${ev.score}% · 获得 ${ev.stars} 颗星</div>` + (misses || '<div class="good">全部配方项均已对上</div>');
    $('modalNext').textContent = orderIdx < ORDERS.length - 1 ? '下一单' : '回到第一单';
    $('modal').hidden = false;
    renderTop();
    if (ev.stars > 0) sfx('success'); else sfx('step');
  }

  function openFreeDone() {
    $('modalStars').textContent = '🎂';
    $('modalTitle').textContent = '蛋糕做好啦';
    $('modalDesc').textContent = `${state.layers.length} 层蛋糕，${state.items.length} 件装饰。点蜡烛许个愿吧。`;
    $('modalList').innerHTML = `<div class="good">${state.layers.map(f => FLAVORS[f].name).join(' + ')} · ${CREAMS[state.cream].name}奶油 · ${FINISHES[state.finish]}</div>`;
    $('modalNext').textContent = '继续做一块';
    $('modal').hidden = false;
    sfx('success');
  }

  $('modalClose').addEventListener('click', () => { $('modal').hidden = true; });
  $('modal').addEventListener('click', e => { if (e.target === $('modal')) $('modal').hidden = true; });
  $('modalNext').addEventListener('click', () => {
    $('modal').hidden = true;
    if (mode === 'order') {
      orderIdx = (orderIdx + 1) % ORDERS.length;
      state = blankState(); step = 1; history = []; selectedId = null; hideTools();
      renderAll(); sfx('step');
    } else {
      pushHistory();
      state.items.forEach(it => { if (it.type === 'candle') it.lit = true; });
      renderAll(); sfx('candle');
    }
  });
  $('modalPhoto').addEventListener('click', exportPng);
  $('btnPhoto').addEventListener('click', exportPng);

  // ---------- 导出 PNG ----------
  function exportPng() {
    const source = $('cakeSvg');
    const cloneSvg = source.cloneNode(true);
    cloneSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    cloneSvg.setAttribute('width', '1800');
    cloneSvg.setAttribute('height', '1118');
    const xml = new XMLSerializer().serializeToString(cloneSvg);
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1800; canvas.height = 1118;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#f8f1e7';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const a = document.createElement('a');
      a.download = `静姝的蛋糕-${Date.now()}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      toast('蛋糕照片已保存');
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('保存失败，请再试一次'); };
    img.src = url;
  }

  // ---------- 音效 ----------
  function sfx(kind) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const notes = {
        pop: [[520, 680, .075, .06]],
        step: [[620, 740, .09, .05]],
        candle: [[300, 180, .14, .05]],
        success: [[523, 523, .12, .07], [659, 659, .12, .07], [784, 784, .24, .07]]
      }[kind] || [[520, 680, .08, .05]];
      notes.forEach(([f1, f2, dur, vol], i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const t = audioCtx.currentTime + i * .11;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f1, t);
        osc.frequency.exponentialRampToValueAtTime(f2, t + dur);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(vol, t + .012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(t); osc.stop(t + dur + .02);
      });
    } catch {}
  }

  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  renderAll();
})();
