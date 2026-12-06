// globe.js — снежный шар для главной страницы в стиле старой открытки:
// плоские краски, чёрный контур, внутри — ночь, ёлка и домик с горящими окнами.
// Тени — растровыми точками (узор #dots из index.html), никаких градиентов и свечений.
// Снежинки внутри падают за счёт CSS-анимации. Клик по шару — он трясётся и начинается метель.
const INK = '#2b1a12';

export function globeSvg() {
  const flakes = Array.from({ length: 40 }, () => {
    const x = 60 + Math.random() * 280, r = 1.6 + Math.random() * 2.4;
    return `<circle class="fl" cx="${x.toFixed(1)}" cy="40" r="${r.toFixed(1)}"
      style="--d:${(4 + Math.random() * 5).toFixed(2)}s;--dl:-${(Math.random() * 9).toFixed(2)}s;--sx:${((Math.random() - 0.5) * 40).toFixed(0)}px"/>`;
  }).join('');
  // звёзды на ночном небе внутри шара
  const stars = [[120, 90], [270, 80], [300, 150], [95, 170], [180, 60], [330, 210]]
    .map(([x, y]) => `<path d="M${x} ${y - 5} L${x + 1.4} ${y - 1.4} L${x + 5} ${y} L${x + 1.4} ${y + 1.4} L${x} ${y + 5} L${x - 1.4} ${y + 1.4} L${x - 5} ${y} L${x - 1.4} ${y - 1.4}Z"/>`).join('');
  return `
<button class="globe" id="globe" aria-label="Встряхнуть снежный шар">
<svg viewBox="0 0 400 450" aria-hidden="true">
  <defs><clipPath id="ball"><circle cx="200" cy="200" r="168"/></clipPath></defs>
  <!-- тень под шаром точками -->
  <ellipse cx="206" cy="432" rx="150" ry="13" fill="url(#dots)"/>
  <!-- подставка: горчичная, с тёмной полосой и точечной тенью справа -->
  <path d="M78 352 Q200 392 322 352 L340 410 Q200 452 60 410Z" fill="#c9962f" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M200 372 Q270 370 322 352 L340 410 Q270 436 200 432Z" fill="url(#dots)"/>
  <path d="M70 388 Q200 428 330 388" fill="none" stroke="#8e2420" stroke-width="9"/>
  <path d="M70 388 Q200 428 330 388" fill="none" stroke="${INK}" stroke-width="1.5" transform="translate(0 -5)"/>
  <path d="M70 388 Q200 428 330 388" fill="none" stroke="${INK}" stroke-width="1.5" transform="translate(0 5)"/>
  <ellipse cx="200" cy="356" rx="122" ry="20" fill="#e0b45a" stroke="${INK}" stroke-width="3"/>

  <g clip-path="url(#ball)">
    <!-- ночное небо -->
    <rect width="400" height="400" fill="#2c4a63"/>
    <rect x="200" width="200" height="400" fill="url(#dots)" opacity=".7"/>
    <g fill="#f2c94c">${stars}</g>
    <circle cx="290" cy="110" r="22" fill="#f6e3c4" stroke="${INK}" stroke-width="2"/>
    <circle cx="300" cy="104" r="20" fill="#2c4a63"/>

    <!-- ёлка: три яруса, снег на ветках, звезда -->
    <g transform="translate(150 118)" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round">
      <rect x="33" y="158" width="14" height="18" fill="#6b3a1f"/>
      <path d="M40 70 L98 160 L-18 160Z" fill="#2f5d46"/>
      <path d="M40 30 L86 108 L-6 108Z" fill="#3a6e54"/>
      <path d="M40 0 L74 60 L6 60Z" fill="#457d60"/>
      <path d="M-18 160 Q10 150 40 158 Q70 150 98 160Z M-6 108 Q17 100 40 106 Q63 100 86 108Z M6 60 Q23 54 40 58 Q57 54 74 60Z" fill="#f6eedb"/>
      <circle cx="18" cy="140" r="5" fill="#b3322b"/><circle cx="62" cy="128" r="5" fill="#c9962f"/><circle cx="40" cy="88" r="5" fill="#b3322b"/><circle cx="58" cy="48" r="4" fill="#c9962f"/>
      <path d="M40 -16 l5 10 11 1-8 7 3 11-11-6-11 6 3-11-8-7 11-1Z" fill="#f2c94c"/>
    </g>

    <!-- домик с жёлтыми окнами -->
    <g transform="translate(208 222)" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round">
      <rect x="64" y="-6" width="13" height="24" fill="#8e2420"/>
      <rect x="0" y="30" width="90" height="62" fill="#b3322b"/>
      <rect x="45" y="30" width="45" height="62" fill="url(#dots)" stroke="none"/>
      <path d="M-10 34 L45 -6 L100 34Z" fill="#f6eedb"/>
      <rect x="12" y="46" width="22" height="20" fill="#f2c94c"/><rect x="56" y="46" width="22" height="20" fill="#f2c94c"/>
      <path d="M23 46 V66 M12 56 H34 M67 46 V66 M56 56 H78" stroke-width="2"/>
    </g>

    <!-- снежный холм -->
    <path d="M10 330 Q90 282 170 300 Q250 272 330 296 Q370 306 400 330 L400 410 L10 410Z" fill="#f6eedb" stroke="${INK}" stroke-width="2.5"/>
    <path d="M10 352 Q120 330 210 340 Q300 330 400 354" fill="none" stroke="${INK}" stroke-width="1.5" stroke-dasharray="2 7" stroke-linecap="round"/>
    <g class="flakes" fill="#fbf4e3">${flakes}</g>
  </g>

  <!-- стекло: светлая «чёрточка» блика и толстый контур -->
  <path d="M84 132 A132 132 0 0 1 176 62" stroke="#fbf4e3" stroke-width="9" stroke-linecap="round" fill="none"/>
  <path d="M70 168 A134 134 0 0 1 76 148" stroke="#fbf4e3" stroke-width="9" stroke-linecap="round" fill="none"/>
  <circle cx="200" cy="200" r="168" fill="none" stroke="${INK}" stroke-width="4"/>
</svg>
</button>`;
}

// Встряхнуть шар: тряска + метель на пару секунд
export function bindGlobe() {
  const g = document.getElementById('globe');
  if (!g) return;
  g.onclick = () => {
    g.classList.remove('shake'); void g.offsetWidth; g.classList.add('shake', 'storm');
    clearTimeout(bindGlobe.t); bindGlobe.t = setTimeout(() => g.classList.remove('storm'), 2600);
  };
}
