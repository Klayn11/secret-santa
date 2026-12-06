// garland.js — еловые ветки по бокам сайта, сверху донизу, прямо от края экрана,
// в стиле старой открытки: плоская хвоя двух оттенков, игрушки с чёрным контуром и светлым бликом,
// горчичные звёздочки, ягоды и жёлтые лампочки (мигают, переключаясь между двумя красками).
// Рисуем в SVG из кода: длина ветки подстраивается под высоту экрана.
const NS = 'http://www.w3.org/2000/svg';
const INK = '#2b1a12';
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; } // одинаковые «случайности»
const f = n => n.toFixed(1);

function build(side) {
  const small = innerWidth <= 820;
  const W = small ? 52 : 124, H = innerHeight, top = small ? 64 : 84, k = W / 124; // k — масштаб для телефона
  const cx = W / 2, rnd = rng(side === 'l' ? 7 : 13);
  const x = y => cx + Math.sin(y / 70 + (side === 'l' ? 0 : 2)) * 6 * k; // ветка слегка извивается
  let s = `<svg xmlns="${NS}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;

  // 1) ветка-стебель и хвоя: иголки — толстые штрихи, как нарисованные кистью, два слоя краски
  let stem = '';
  for (let y = top; y < H + 10; y += 10) stem += (y === top ? 'M' : ' L') + f(x(y)) + ' ' + y;
  s += `<path d="${stem}" fill="none" stroke="#5a3a22" stroke-width="${f(4 * k + 1)}"/>`;
  for (const [color, sw, lf, step] of [['#2a5240', 4.2, 1, 5.5], ['#3f7458', 3, .78, 7]]) {
    s += `<g stroke="${color}" stroke-width="${f(sw * (small ? .65 : 1))}" stroke-linecap="round">`;
    for (let y = top; y < H + 20; y += step * (small ? .8 : 1)) {
      const px = x(y);
      for (const dir of [-1, 1]) {
        const l = (24 + rnd() * 18) * k * lf, a = (.35 + rnd() * .5); // иголки смотрят вниз-в-стороны, как у настоящей ели
        s += `<line x1="${f(px)}" y1="${f(y)}" x2="${f(px + dir * Math.cos(a) * l)}" y2="${f(y + Math.sin(a) * l)}"/>`;
      }
    }
    s += '</g>';
  }

  // 2) провод гирлянды обвивает ветку
  const wy = y => x(y) + Math.sin(y / 26) * W * .3;
  let wire = '';
  for (let y = top; y < H; y += 6) wire += (y === top ? 'M' : ' L') + f(wy(y)) + ' ' + y;
  s += `<path d="${wire}" fill="none" stroke="${INK}" stroke-width="1.4"/>`;

  // 3) игрушки: шары красные / горчичные / кремовые с колпачком и бликом-полумесяцем, иногда звезда
  const COLORS = ['#b3322b', '#c9962f', '#b3322b', '#f6eedb', '#2c4a63', '#c9962f'];
  let n = 0;
  for (let y = top + 34 * k; y < H - 10; y += (small ? 30 : 46) + rnd() * 14 * k, n++) {
    const bx = x(y) + (n % 2 ? 1 : -1) * (14 + rnd() * 18) * k, r = (9 + rnd() * 6) * k;
    s += `<line x1="${f(bx)}" y1="${f(y - r - 8 * k)}" x2="${f(bx)}" y2="${f(y - r)}" stroke="${INK}" stroke-width="1"/>`;
    if (n % 5 === 4) {
      const pts = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r * 1.1; return `${f(bx + Math.cos(a) * rr)},${f(y + Math.sin(a) * rr)}`; }).join(' ');
      s += `<polygon points="${pts}" fill="#e0b45a" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`;
    } else {
      const c = COLORS[n % COLORS.length];
      s += `<rect x="${f(bx - r * .32)}" y="${f(y - r - 3 * k)}" width="${f(r * .64)}" height="${f(4 * k + 1)}" fill="#c9962f" stroke="${INK}" stroke-width="1"/>
        <circle cx="${f(bx)}" cy="${f(y)}" r="${f(r)}" fill="${c}" stroke="${INK}" stroke-width="1.4"/>
        <path d="M${f(bx + r * .2)} ${f(y - r * .2)} A${f(r * .8)} ${f(r * .8)} 0 0 1 ${f(bx - r * .1)} ${f(y + r * .75)} A${f(r)} ${f(r)} 0 0 0 ${f(bx + r * .2)} ${f(y - r * .2)}Z" fill="url(#dots)"/>
        <path d="M${f(bx - r * .6)} ${f(y - r * .1)} A${f(r * .62)} ${f(r * .62)} 0 0 1 ${f(bx - r * .1)} ${f(y - r * .6)}" fill="none" stroke="${c === '#f6eedb' ? '#c9962f' : '#fbf4e3'}" stroke-width="${f(1.6 * k + .6)}" stroke-linecap="round"/>`;
    }
    // гроздь ягод рядом
    const yx = x(y + 20 * k) + (n % 2 ? -1 : 1) * 18 * k;
    for (let j = 0; j < 3; j++) s += `<circle cx="${f(yx + (j - 1) * 4.6 * k)}" cy="${f(y + 20 * k + (j % 2) * 4 * k)}" r="${f(3.2 * k + .6)}" fill="#b3322b" stroke="${INK}" stroke-width=".9"/>`;
  }

  // 4) лампочки на проводе: цоколь + лампочка; мигают, меняя краску (CSS .bulb)
  for (let y = top + 18; y < H - 6; y += small ? 26 : 34) {
    const bx = wy(y), r = 4.4 * k + 1.4;
    s += `<rect x="${f(bx - r * .45)}" y="${f(y - r * 1.5)}" width="${f(r * .9)}" height="${f(r * .7)}" fill="${INK}"/>
      <ellipse class="bulb" cx="${f(bx)}" cy="${f(y)}" rx="${f(r * .8)}" ry="${f(r)}" stroke="${INK}" stroke-width="1.2" fill="#f2c94c" style="animation-delay:-${f(rnd() * 2)}s"/>`;
  }

  // 5) красный бант сверху
  s += `<g transform="translate(${f(x(top))} ${top - 4}) scale(${f(k * 1.4)})" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round">
    <path d="M-3 4 L-14 30 L-7 26 L-1 34Z M3 4 L14 30 L7 26 L1 34Z" fill="#8e2420"/>
    <path d="M0 0 C-24 -17 -29 9 -5 5Z M0 0 C24 -17 29 9 5 5Z" fill="#b3322b"/>
    <ellipse rx="6.5" ry="5.5" fill="#c23a32"/></g></svg>`;
  return s;
}

const sides = ['l', 'r'].map(s => {
  const el = document.createElement('div');
  el.className = 'side side-' + s;
  el.setAttribute('aria-hidden', 'true');
  document.body.prepend(el);
  return [s, el];
});
const draw = () => sides.forEach(([s, el]) => { el.innerHTML = build(s); });
draw();
let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(draw, 200); });
