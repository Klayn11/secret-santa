// present.js — горка подарков на главной (справа от снежного шара).
// Все коробки стоят углом к нам: видны две стенки и крышка. Внизу большая зелёная,
// на ней красная, на самом верху маленькая золотая с пышным бантом, сбоку — белая.
// Двигается совсем чуть-чуть: горка мягко покачивается, бирка качается на верёвочке.

const f = n => n.toFixed(1);
const K = 0.32; // насколько «сплющены» стенки — это и создаёт вид под углом

// Одна коробка в стиле старой печати. ox, oy — нижний передний угол; w — ширина стенки; h — высота.
// Точка P(u, v, z): u — вдоль левой стенки, v — вдоль правой, z — высота.
// Как в настоящей типографии: краска (заливки) чуть сдвинута относительно чёрного контура,
// а тень на правой стенке — растровыми точками, а не градиентом.
function box({ ox, oy, w, h, c, r }) {
  const P = (u, v, z) => `${f(ox - u * w + v * w)},${f(oy - (u + v) * w * K - z)}`;
  const fills = [], lines = [];
  const poly = (pts, fill, { line = true, dots = false } = {}) => {
    const p = pts.join(' ');
    fills.push(`<polygon points="${p}" fill="${fill}"/>`);
    if (dots) fills.push(`<polygon points="${p}" fill="url(#dots)"/>`);
    if (line) lines.push(`<polygon points="${p}"/>`);
  };
  const hb = h * .78, e = .05, rw = .07; // hb — высота без крышки, e — насколько крышка шире, rw — полуширина ленты
  // стенки коробки (правая — в тени, с точками)
  poly([P(0, 0, 0), P(1, 0, 0), P(1, 0, hb), P(0, 0, hb)], c[0]);
  poly([P(0, 0, 0), P(0, 1, 0), P(0, 1, hb), P(0, 0, hb)], c[1], { dots: true });
  poly([P(.5 - rw, 0, 0), P(.5 + rw, 0, 0), P(.5 + rw, 0, hb), P(.5 - rw, 0, hb)], r[0]);
  poly([P(0, .5 - rw, 0), P(0, .5 + rw, 0), P(0, .5 + rw, hb), P(0, .5 - rw, hb)], r[1]);
  // крышка: боковые полоски и верх
  poly([P(-e, -e, hb), P(1 + e, -e, hb), P(1 + e, -e, h), P(-e, -e, h)], c[3]);
  poly([P(-e, -e, hb), P(-e, 1 + e, hb), P(-e, 1 + e, h), P(-e, -e, h)], c[4], { dots: true });
  poly([P(.5 - rw, -e, hb), P(.5 + rw, -e, hb), P(.5 + rw, -e, h), P(.5 - rw, -e, h)], r[0]);
  poly([P(-e, .5 - rw, hb), P(-e, .5 + rw, hb), P(-e, .5 + rw, h), P(-e, .5 - rw, h)], r[1]);
  poly([P(-e, -e, h), P(1 + e, -e, h), P(1 + e, 1 + e, h), P(-e, 1 + e, h)], c[2]);
  poly([P(.5 - rw, -e, h), P(.5 + rw, -e, h), P(.5 + rw, 1 + e, h), P(.5 - rw, 1 + e, h)], r[2]);
  poly([P(-e, .5 - rw, h), P(-e, .5 + rw, h), P(1 + e, .5 + rw, h), P(1 + e, .5 - rw, h)], r[2]);
  const s = `<g transform="translate(1.8 1.4)">${fills.join('')}</g>
    <g fill="none" stroke="#2b1a12" stroke-width="1.4" stroke-linejoin="round">${lines.join('')}</g>`;
  const [tx, ty] = P(.5, .5, h).split(',').map(Number); // центр крышки — сюда ставим следующую коробку или бант
  return { s, top: [tx, ty], w };
}

// Пышный бант из петель: плоская красная краска, чёрный контур и светлая «чёрточка» блика
function bow(cx, cy, sc) {
  const loop = (deg, d, rx, ry) => {
    const a = deg * Math.PI / 180, x = cx + Math.cos(a) * d * sc, y = cy + Math.sin(a) * d * .7 * sc;
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${deg}) scale(${sc})">
      <ellipse rx="${rx}" ry="${ry}" fill="#b3322b" stroke="#2b1a12" stroke-width="1.2"/>
      <ellipse cx="${-rx * .25}" rx="${rx * .55}" ry="${ry * .38}" fill="#6f1d18"/>
      <path d="M${-rx * .6} ${-ry * .55} Q0 ${-ry * .95} ${rx * .6} ${-ry * .5}" fill="none" stroke="#f6e3c4" stroke-width="1.6" stroke-linecap="round"/></g>`;
  };
  let s = '';
  for (const deg of [-165, -135, -105, -75, -45, -15]) s += loop(deg, 17, 17, 9);
  for (const deg of [-150, -112, -68, -30]) s += loop(deg, 9, 13, 7.5);
  for (const deg of [170, 145, 35, 10]) s += loop(deg, 15, 16, 8.5);
  for (const deg of [-125, -90, -55]) s += loop(deg, 3, 10, 6);
  return s + `<ellipse cx="${cx}" cy="${cy - 2 * sc}" rx="${7 * sc}" ry="${5 * sc}" fill="#c23a32" stroke="#2b1a12" stroke-width="1.2"/>`;
}

// Краски как у старой открытки — приглушённые, без «кислотных» оттенков.
// Порядок: [левая стенка, правая стенка, верх крышки, левая полоска крышки, правая полоска крышки]
const GREEN = ['#5d8a64', '#3f684a', '#7ea585', '#55805c', '#38613f'];
const RED = ['#c0453a', '#97332b', '#d26a5c', '#b83f35', '#8c2d27'];
const GOLD = ['#e0b45a', '#b98b35', '#ecc97e', '#d9aa4f', '#a97e2d'];
const WHITE = ['#f6eedb', '#d6c8a9', '#fdf7e8', '#efe4cc', '#cabb99'];
const BLUE = ['#4e7091', '#36536f', '#6a8cab', '#47688a', '#314c67'];
// Ленты: [на левой стенке, на правой, на крышке]
const R_RED = ['#b3322b', '#8e2420', '#c23a32'], R_GOLD = ['#d9a441', '#a9791f', '#e6b95a'], R_GREEN = ['#2f5d46', '#22473a', '#3a6e54'], R_SILVER = ['#f1ece0', '#c9c1b0', '#fbf7ee'];

export function presentSvg() {
  // порядок важен: сначала рисуем то, что дальше от нас, потом то, что ближе
  const big = box({ ox: 150, oy: 204, w: 62, h: 78, c: GREEN, r: R_RED });
  const blue = box({ ox: 62, oy: 210, w: 40, h: 50, c: BLUE, r: R_SILVER });
  const blueTop = box({ ox: blue.top[0] + 2, oy: blue.top[1] + 22 * K + 2, w: 22, h: 22, c: RED, r: R_GREEN });
  const mid = box({ ox: big.top[0] - 4, oy: big.top[1] + 38 * K + 3, w: 38, h: 46, c: RED, r: R_GOLD });
  const top = box({ ox: mid.top[0] + 2, oy: mid.top[1] + 24 * K + 2, w: 24, h: 28, c: GOLD, r: R_RED });
  const side = box({ ox: 240, oy: 212, w: 26, h: 34, c: WHITE, r: R_GREEN });
  const front = box({ ox: 108, oy: 226, w: 20, h: 24, c: GOLD, r: R_GREEN });
  return `
<div class="hero-r pgift" id="heroGift" role="img" aria-label="Горка подарков">
  <svg viewBox="0 0 280 232">
    <ellipse cx="146" cy="212" rx="136" ry="13" fill="url(#dots)"/>
    ${blue.s}
    ${blueTop.s}
    ${bow(blueTop.top[0], blueTop.top[1] - 2, .55)}
    ${big.s}
    <!-- бирка на верёвочке у большой коробки -->
    <g class="tag">
      <path d="M176 112 C182 120 188 126 194 134" fill="none" stroke="#b39a74" stroke-width="1.5"/>
      <path d="M188 134 L199 130 L210 139 L213 170 L195 175 L190 143Z" fill="#d9bb8a" stroke="#2b1a12" stroke-width="1.2"/>
      <circle cx="195" cy="137" r="2" fill="#8a6b45"/>
    </g>
    ${mid.s}
    ${top.s}
    ${bow(top.top[0], top.top[1] - 2, .85)}
    ${side.s}
    ${front.s}
  </svg>
</div>`;
}

export function bindPresent() {} // кликать не нужно: горка просто стоит и чуть шевелится
