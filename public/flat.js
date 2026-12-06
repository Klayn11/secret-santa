// flat.js — 2D-фон: падающие «напечатанные» снежинки на бумаге — шестилучевые звёздочки
// красной, зелёной и горчичной краской, как на старых открытках. Каждая падает и медленно вертится.
const cv = document.getElementById('snow');
const g = cv.getContext('2d');
let flakes = [];

function resize() {
  const dpr = Math.min(devicePixelRatio, 2);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const n = Math.round((innerWidth * innerHeight) / 26000);
  flakes = Array.from({ length: n }, () => ({
    x: Math.random() * innerWidth, y: Math.random() * innerHeight,
    r: 3 + Math.random() * 5, vy: 12 + Math.random() * 22, ph: Math.random() * 6.28, a: 0.35 + Math.random() * 0.4,
    c: ['#b3322b', '#2f5d46', '#c9962f'][Math.floor(Math.random() * 3)], rot: Math.random() * 6.28, vr: (Math.random() - .5) * .8,
  }));
}
let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (!document.body.classList.contains('is3d')) { // в 3D-части фон скрыт — не тратим силы
    g.clearRect(0, 0, innerWidth, innerHeight);
    g.lineCap = 'round';
    for (const f of flakes) {
      f.y += f.vy * dt; f.x += Math.sin(now / 1000 + f.ph) * 10 * dt; f.rot += f.vr * dt;
      if (f.y > innerHeight + 10) { f.y = -10; f.x = Math.random() * innerWidth; }
      g.globalAlpha = f.a; g.strokeStyle = f.c; g.lineWidth = 1.4;
      g.beginPath(); // три линии крест-накрест = шесть лучей
      for (let i = 0; i < 3; i++) { const a = f.rot + i * Math.PI / 3, dx = Math.cos(a) * f.r, dy = Math.sin(a) * f.r; g.moveTo(f.x - dx, f.y - dy); g.lineTo(f.x + dx, f.y + dy); }
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  requestAnimationFrame(loop);
}
addEventListener('resize', resize);
resize();
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) requestAnimationFrame(loop);
