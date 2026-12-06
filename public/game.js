// game.js — мини-игра «Поймай подарки», чтобы скоротать ожидание в комнате.
// Рисуется на canvas 2D: каждый кадр очищаем холст и рисуем всё заново (≈60 раз в секунду).
let root, cv, g, W = 0, H = 0, raf = 0, last = 0;
let st; // состояние текущей партии
let opts = {}; // связь с группой: кто я, рейтинг группы и как отправить свои очки
let board = null; // рейтинг группы, который вернул сервер
const best = () => +(localStorage.getItem('ss-best') || 0);

// Что падает: очки, шанс выпадения, размер. Уголь отнимает жизнь, сосулька сбрасывает комбо.
const TYPES = {
  gift: { pts: 10, good: true, size: 34, weight: 32 },
  mandarin: { pts: 5, good: true, size: 26, weight: 25 },
  ornament: { pts: 15, good: true, size: 26, weight: 15 },
  coal: { good: false, size: 28, weight: 16 },
  icicle: { good: false, size: 20, weight: 12 },
};
// краски как у старой открытки
const GIFT_COLORS = [['#b3322b', '#e0b45a'], ['#2f5d46', '#e0b45a'], ['#2c4a63', '#f6eedb'], ['#e0b45a', '#b3322b'], ['#f6eedb', '#2f5d46']];
const ORN_COLORS = ['#b3322b', '#2c4a63', '#c9962f', '#2f5d46', '#b3322b'];
const INK = '#2b1a12';

export function openGame(o = {}) {
  if (root) return;
  opts = o; board = o.board ? o.board() : null;
  root = document.createElement('div');
  root.className = 'game';
  root.innerHTML = `
    <div class="ghud"><span>Очки <b id="gScore">0</b></span><span id="gCombo" class="gcombo"></span>
      <span id="gLives" class="glives" aria-label="Жизни"></span><button id="gClose" aria-label="Закрыть игру">×</button></div>
    <canvas id="gCanvas"></canvas>
    <div class="gpanel" id="gPanel"></div>`;
  document.body.append(root);
  cv = root.querySelector('#gCanvas'); g = cv.getContext('2d');
  root.querySelector('#gClose').onclick = closeGame;
  // управление: мышь или палец двигают мешок, стрелки на клавиатуре тоже
  cv.addEventListener('pointermove', e => st && (st.target = e.clientX - cv.getBoundingClientRect().left));
  cv.addEventListener('pointerdown', e => st && (st.target = e.clientX - cv.getBoundingClientRect().left));
  addEventListener('keydown', onKey); addEventListener('keyup', onKey); addEventListener('resize', resize);
  resize();
  panel('start');
  last = performance.now(); raf = requestAnimationFrame(loop);
}

export function closeGame() {
  if (!root) return;
  cancelAnimationFrame(raf); root.remove(); root = null; st = null;
  removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); removeEventListener('resize', resize);
}

const keys = {};
function onKey(e) { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { keys[e.key] = e.type === 'keydown'; e.preventDefault(); } if (e.key === 'Escape') closeGame(); }

function resize() {
  const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio, 2);
  W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function panel(kind) {
  const p = root.querySelector('#gPanel');
  if (kind === 'none') { p.hidden = true; return; }
  p.hidden = false;
  p.innerHTML = kind === 'start'
    ? `<h2>Поймай подарки</h2><p>Веди мешок пальцем или мышкой. Подарки, мандарины и игрушки дают очки, а ловля подряд растит комбо и сам мешок.</p>
       <p class="gbad">Уголь отнимает жизнь, сосулька сбрасывает комбо.</p>${boardHtml()}<button class="pri" id="gGo">Играть</button>`
    : `<h2>Игра окончена</h2><p class="gbig">${st.score}</p><p>${st.score >= best() && st.score > 0 ? 'Новый рекорд!' : `Рекорд: ${best()}`}</p>
       ${boardHtml()}<button class="pri" id="gGo">Ещё раз</button>`;
  p.querySelector('#gGo').onclick = start;
}

function start() {
  st = { x: W / 2, target: W / 2, items: [], parts: [], floats: [], score: 0, combo: 0, lives: 3, spawn: 0.6, t: 0, shake: 0, flash: 0, over: false,
    snow: Array.from({ length: 60 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 0.8 + Math.random() * 1.8, v: 20 + Math.random() * 30 })) };
  panel('none'); hud();
}

function hud() {
  root.querySelector('#gScore').textContent = st.score;
  root.querySelector('#gCombo').textContent = st.combo >= 3 ? `комбо ×${st.combo}` : '';
  root.querySelector('#gLives').textContent = '♥'.repeat(Math.max(st.lives, 0)) + '♡'.repeat(3 - Math.max(st.lives, 0));
}

function pickType() {
  const bad = Math.min(st.score / 2000, 0.12); // чем дальше, тем больше угля
  let r = Math.random() * 100;
  for (const [k, t] of Object.entries(TYPES)) { r -= t.weight * (t.good ? 1 - bad : 1 + bad * 3); if (r <= 0) return k; }
  return 'gift';
}

// ---------- Логика одного кадра ----------
function update(dt) {
  st.t += dt;
  const speedUp = 1 + st.score / 500 + Math.min(st.combo, 30) * 0.012; // скорость растёт с очками и комбо
  // мешок едет к пальцу/курсору
  if (keys.ArrowLeft) st.target = st.x - 600 * dt;
  if (keys.ArrowRight) st.target = st.x + 600 * dt;
  st.target = Math.max(30, Math.min(W - 30, st.target));
  st.x += (st.target - st.x) * Math.min(1, dt * 14);
  // новые предметы сверху
  st.spawn -= dt;
  if (st.spawn <= 0) {
    const type = pickType(), t = TYPES[type];
    st.items.push({ type, x: 24 + Math.random() * (W - 48), y: -30, vy: H * 0.28 * speedUp * (0.85 + Math.random() * 0.3),
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 3, c: Math.floor(Math.random() * 5), size: t.size });
    st.spawn = Math.max(0.28, 0.9 - st.score / 1500);
  }
  const scale = 1 + Math.min(st.combo, 25) * 0.035, sackW = 74 * scale, sackTop = H - 34 - 52 * scale;
  for (const it of st.items) {
    it.y += it.vy * dt; it.rot += it.vr * dt;
    if (!it.dead && it.y + it.size / 2 >= sackTop && it.y <= sackTop + 34 && Math.abs(it.x - st.x) < sackW / 2 + it.size * 0.25) catchItem(it, sackTop);
  }
  st.items = st.items.filter(it => !it.dead && it.y < H + 40);
  for (const p of st.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; p.life -= dt * 1.6; }
  st.parts = st.parts.filter(p => p.life > 0);
  for (const f of st.floats) { f.y -= 50 * dt; f.life -= dt; }
  st.floats = st.floats.filter(f => f.life > 0);
  st.shake = Math.max(0, st.shake - dt * 3); st.flash = Math.max(0, st.flash - dt * 2.5);
  for (const s of st.snow) { s.y += s.v * dt; if (s.y > H) { s.y = -4; s.x = Math.random() * W; } }
}

function catchItem(it, sackTop) {
  it.dead = true;
  const t = TYPES[it.type];
  if (t.good) {
    st.combo++;
    const mult = 1 + Math.floor(st.combo / 5), pts = t.pts * mult;
    st.score += pts;
    st.floats.push({ x: it.x, y: sackTop - 10, text: mult > 1 ? `+${pts} ×${mult}` : `+${pts}`, color: '#2f5d46', life: 0.9 });
    burst(it.x, sackTop, ['#c9962f', '#b3322b', '#2f5d46'], 12);
  } else if (it.type === 'coal') {
    st.lives--; st.combo = 0; st.shake = 1; st.flash = 1;
    st.floats.push({ x: it.x, y: sackTop - 10, text: '−1 жизнь', color: '#b3322b', life: 1 });
    burst(it.x, sackTop, ['#2b1a12', '#5a4a40'], 14);
    if (st.lives <= 0) gameOver();
  } else {
    st.combo = 0;
    st.floats.push({ x: it.x, y: sackTop - 10, text: 'комбо сброшено', color: '#2c4a63', life: 1 });
    burst(it.x, sackTop, ['#2c4a63', '#8fb0c8'], 10);
  }
  hud();
}

function burst(x, y, colors, n) {
  for (let i = 0; i < n; i++) st.parts.push({ x, y, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 260 - 60, life: 1, c: colors[i % colors.length], r: 2 + Math.random() * 3 });
}

function gameOver() {
  st.over = true;
  if (st.score > best()) localStorage.setItem('ss-best', st.score);
  // отправляем очки на сервер, он вернёт свежий рейтинг группы; если не получилось — покажем старый
  const sent = opts.submit ? opts.submit(st.score).then(b => { board = b; }).catch(() => {}) : Promise.resolve();
  Promise.all([sent, new Promise(r => setTimeout(r, 500))]).then(() => root && panel('over'));
}

// Рейтинг группы: топ-5 по лучшему результату. Если меня нет в пятёрке — показываем моё место отдельной строкой
function boardHtml() {
  if (!board) return '';
  const all = board.filter(m => m.best > 0).sort((a, b) => b.best - a.best);
  if (!all.length) return '<p class="gboard-empty">Рейтинг группы пока пуст — стань первым!</p>';
  const row = (m, i) => `<li class="${m.id === opts.meId ? 'me' : ''}"><b>${i + 1}</b><span>${esc(m.name)}</span><i>${m.best}</i></li>`;
  const mine = all.findIndex(m => m.id === opts.meId);
  return `<div class="gboard"><p class="kicker">Рейтинг группы</p><ol>${all.slice(0, 5).map(row).join('')}${mine >= 5 ? '<li class="gap">…</li>' + row(all[mine], mine) : ''}</ol></div>`;
}
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Рисование ----------
function draw() {
  g.save();
  if (st && st.shake) g.translate((Math.random() - 0.5) * 12 * st.shake, (Math.random() - 0.5) * 12 * st.shake);
  g.fillStyle = '#f2e6cb'; g.fillRect(-20, -20, W + 40, H + 40); // бумага
  g.fillStyle = '#e6d3ab'; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.ellipse(W / 2, H + 30, W * 0.8, 70, 0, 0, 7); g.fill(); g.stroke();
  if (!st) { g.restore(); return; }
  g.fillStyle = '#2b1a1240'; for (const s of st.snow) { g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill(); }
  for (const it of st.items) drawItem(it);
  drawSack();
  for (const p of st.parts) { g.globalAlpha = Math.max(p.life, 0); g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  g.font = '20px "Yeseva One", serif'; g.textAlign = 'center';
  for (const f of st.floats) { g.globalAlpha = Math.min(1, f.life * 2); g.fillStyle = f.color; g.fillText(f.text, f.x, f.y); }
  g.globalAlpha = 1;
  if (st.flash) { g.fillStyle = `rgba(179,50,43,${st.flash * 0.2})`; g.fillRect(-20, -20, W + 40, H + 40); }
  g.restore();
}

function drawItem(it) {
  const s = it.size;
  g.save(); g.translate(it.x, it.y);
  if (it.type === 'gift') {
    const [c, r] = GIFT_COLORS[it.c]; g.rotate(Math.sin(it.rot) * 0.3);
    g.fillStyle = c; g.fillRect(-s / 2, -s / 2 + 4, s, s - 4); g.strokeStyle = INK; g.lineWidth = 1.6; g.strokeRect(-s / 2, -s / 2 + 4, s, s - 4);
    g.fillStyle = r; g.fillRect(-3, -s / 2 + 4, 6, s - 4); g.fillRect(-s / 2, -2, s, 5);
    g.beginPath(); g.ellipse(-6, -s / 2 + 2, 7, 4, -0.5, 0, 7); g.ellipse(6, -s / 2 + 2, 7, 4, 0.5, 0, 7); g.fill();
  } else if (it.type === 'mandarin') {
    g.fillStyle = '#d9822b'; g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, s / 2, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#ffb554'; g.beginPath(); g.arc(-4, -4, s / 5, 0, 7); g.fill();
    g.fillStyle = '#2e8b57'; g.beginPath(); g.ellipse(5, -s / 2, 7, 3.5, -0.6, 0, 7); g.fill();
  } else if (it.type === 'ornament') {
    g.fillStyle = ORN_COLORS[it.c]; g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 2, s / 2, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#ffffff88'; g.beginPath(); g.arc(-4, -2, s / 6, 0, 7); g.fill();
    g.fillStyle = '#f4c443'; g.fillRect(-4, -s / 2 - 3, 8, 6);
  } else if (it.type === 'coal') {
    g.rotate(it.rot); g.fillStyle = '#1f1f24'; g.beginPath();
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28, r = s / 2 * (0.75 + ((i * 37) % 10) / 30); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fill(); g.fillStyle = '#55555f'; g.beginPath(); g.arc(-3, -3, 3, 0, 7); g.fill();
    g.fillStyle = '#ff6a3a88'; g.beginPath(); g.arc(4, 3, 2, 0, 7); g.fill();
  } else {
    g.fillStyle = '#8fb0c8'; g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-s / 2, -s); g.lineTo(s / 2, -s); g.lineTo(0, s); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#ffffffcc'; g.beginPath(); g.moveTo(-s / 4, -s); g.lineTo(-s / 10, -s); g.lineTo(-s / 8, s * 0.3); g.closePath(); g.fill();
  }
  g.restore();
}

// Мешок Деда Мороза на санках: растёт вместе с комбо
function drawSack() {
  const sc = 1 + Math.min(st.combo, 25) * 0.035, x = st.x, base = H - 34;
  g.save(); g.translate(x, base);
  g.strokeStyle = INK; g.lineWidth = 4; g.lineCap = 'round'; // полозья
  g.beginPath(); g.moveTo(-46, 14); g.lineTo(40, 14); g.quadraticCurveTo(56, 14, 54, 0); g.stroke();
  g.fillStyle = '#b3322b'; g.fillRect(-44, 0, 88, 10); g.strokeStyle = INK; g.lineWidth = 1.6; g.strokeRect(-44, 0, 88, 10);
  g.scale(sc, sc);
  g.fillStyle = '#9a6233'; g.beginPath(); // мешок
  g.moveTo(-34, 0); g.quadraticCurveTo(-46, -30, -22, -48); g.lineTo(22, -48); g.quadraticCurveTo(46, -30, 34, 0); g.closePath(); g.fill(); g.lineWidth = 2; g.stroke();
  g.fillStyle = '#b8783f'; g.beginPath(); g.ellipse(-12, -24, 8, 14, 0.3, 0, 7); g.fill();
  if (st.combo > 0) { // из мешка выглядывают пойманные подарки
    const shown = Math.min(st.combo, 4);
    for (let i = 0; i < shown; i++) { const [c, r] = GIFT_COLORS[i]; g.fillStyle = c; g.fillRect(-20 + i * 10, -62 + (i % 2) * 5, 14, 14); g.fillStyle = r; g.fillRect(-14 + i * 10, -62 + (i % 2) * 5, 3, 14); }
  }
  g.fillStyle = '#3d2412'; g.beginPath(); g.ellipse(0, -48, 22, 6, 0, 0, 7); g.fill();
  g.strokeStyle = '#c9962f'; g.lineWidth = 3; g.beginPath(); g.moveTo(-20, -44); g.quadraticCurveTo(0, -38, 20, -44); g.stroke();
  g.restore();
}

function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (st && !st.over) update(dt);
  else if (st) { for (const p of st.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; p.life -= dt * 1.6; } }
  draw();
  raf = requestAnimationFrame(loop);
}
