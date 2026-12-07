import * as Scene from './scene.js';
import './flat.js';
import './garland.js';
import { bunnySvg } from './mascot.js';
import { openGame, closeGame } from './game.js';
import { globeSvg, bindGlobe } from './globe.js';
import { presentSvg, bindPresent } from './present.js';
import * as Loader from './loader.js';
import { tr, plural, dayMonth, lang, LANGS, setLang } from './i18n.js';
import { musicButton, paint as paintMusic } from './music.js';
import { mountWishEditor, wishViewHtml } from './wishboard.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wait = ms => new Promise(r => setTimeout(r, ms));
const view = $('#view');
const COLORS = ['#c8141f', '#1f7a4d', '#c98a1a', '#2a5d9f', '#7b2d8e', '#d9534f', '#0f7c7c'];

let token = localStorage.getItem('ss-token');
let me = JSON.parse(localStorage.getItem('ss-user') || 'null');
let room = null, stream = null, config = { lan: null }, firstScreen = true, drawPlaying = false;
let current = '';

async function api(method, url, body) {
  const r = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && token && url !== '/api/auth') logout(false);
  if (!r.ok) throw new Error(tr(data.error || 'Сервер не отвечает'));
  return data;
}

function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.add('on');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('on'), 2400);
}
function saveAuth(t, u) {
  token = t; me = u;
  localStorage.setItem('ss-token', t); localStorage.setItem('ss-user', JSON.stringify(u));
  renderUser();
}
function logout(go = true) {
  token = null; me = null;
  localStorage.removeItem('ss-token'); localStorage.removeItem('ss-user');
  renderUser(); closeStream();
  if (go) { location.hash = ''; route(); }
}
function renderUser() {
  const el = $('#user');
  el.hidden = !me;
  if (me) {
    el.innerHTML = `<a href="#my" class="myname" title="${tr('Мои группы')}">${esc(me.name)}</a><button id="logout" aria-label="${tr('Выйти')}">${tr('Выйти')}</button>`;
    $('#logout').onclick = () => logout();
  }
}

async function show(html, { mode = 'flat', top = false } = {}) {
  const to3d = mode === 'draw', was3d = document.body.classList.contains('is3d');
  const enter3d = to3d && !was3d;
  if (!firstScreen) {
    Loader.start();
    view.classList.add('out');
    if (enter3d) Scene.setActive(true);
    await wait(enter3d ? 900 : 350);
  }
  firstScreen = false;
  view.innerHTML = html;
  view.classList.toggle('top', top);
  document.body.classList.toggle('is3d', to3d);
  Scene.setActive(to3d);
  if (to3d) Scene.setMode('draw');
  scrollTo(0, 0);
  requestAnimationFrame(() => view.classList.remove('out'));
  Loader.done();
}

function route() {
  if (!firstScreen) Loader.start();
  closeModal(); closeGame();
  const h = decodeURIComponent(location.hash.slice(1));
  if (!h.startsWith('room-')) { closeStream(); current = ''; }
  if (h === 'create') return needAuth(screenCreate);
  if (h === 'my') return needAuth(screenMy);
  if (h.startsWith('join-')) return needAuth(() => screenJoin(h.slice(5).toUpperCase()));
  if (h.startsWith('room-')) return needAuth(() => screenRoom(h.slice(5).toUpperCase()));
  return screenHome();
}
const needAuth = next => (token ? next() : screenAuth(next, authRegister));

let authRegister = true, wishEditor = null, wishDraft = null;
function mountWish(items) {
  wishEditor = mountWishEditor($('#wishEd'), wishDraft || items);
  wishDraft = null;
  return wishEditor;
}

async function screenHome() {
  await show(`<section class="hero">
    <h1 class="giant"><span class="g1">${tr('Тайный')} </span><span class="g2">${tr('Санта')}</span></h1>
    ${globeSvg()}
    <div class="hero-l">
      <p>${tr('Пусть эта небольшая коробка принесёт тебе много поводов для улыбки в новом году')}</p>
      <div class="stack"><button class="pri" id="create">${tr('Создать группу')}</button>
      <button class="sec" id="myBtn">${tr('Мои группы')}</button>
      <form class="inline" id="codeForm"><input id="codeIn" maxlength="6" placeholder="${tr('Код')}" aria-label="${tr('Код группы')}" autocomplete="off"><button class="sec">${tr('Войти#код')}</button></form></div>
    </div>
    ${presentSvg()}
  </section>`);
  bindGlobe();
  $('#create').onclick = () => (location.hash = 'create');
  $('#myBtn').onclick = () => (location.hash = 'my');
  bindPresent();
  $('#codeForm').onsubmit = e => {
    e.preventDefault();
    const c = $('#codeIn').value.trim().toUpperCase();
    if (c.length < 4) return toast(tr('Введи код из 6 символов'));
    location.hash = 'join-' + c;
  };
}

function roomState(r) {
  if (r.status === 'done') return ['done', tr('Санты раскрыты')];
  if (r.status === 'drawn') return r.picked ? ['drawn', tr('Жеребьёвка прошла')] : ['act', tr('Выбери коробку!')];
  return ['lobby', tr('Ждём участников')];
}

async function screenMy() {
  let rooms;
  try { ({ rooms } = await api('GET', '/api/my-rooms')); } catch (err) { return screenError(err.message); }
  await show(`<section class="screen wide">
    <h1>${tr('Мои группы')}</h1>
    <p class="lead">${rooms.length ? tr('Привет, {name}! Ты участвуешь в группах: {n}. Нажми на карточку, чтобы открыть.', { name: esc(me.name), n: rooms.length }) : tr('Ты пока ни в одной группе. Создай свою или войди по коду от друзей.')}</p>
    ${rooms.length ? `<div class="mygrid">${rooms.map(r => {
      const [cls, label] = roomState(r);
      return `<a class="mycard" href="#room-${esc(r.code)}">
        <span class="mystate ${cls}">${label}</span>
        <b>${esc(titleOf(r))}</b>
        <span class="mymeta">${r.date ? fmtDate(r.date) + ' · ' : ''}${esc(r.budget)}</span>
        <span class="mymeta">${r.count} ${plural(r.count, 'участник', 'участника', 'участников')}${r.owner ? ' · ' + tr('ты организатор') : ''}</span>
        <span class="mycode">${tr('код')} ${esc(r.code)}</span>
      </a>`;
    }).join('')}</div>` : ''}
    <div class="stack" style="margin-top:26px"><button class="pri" id="create">${tr('Создать группу')}</button><button class="sec" id="home">${tr('На главную')}</button></div>
  </section>`, { top: true });
  $('#create').onclick = () => (location.hash = 'create');
  $('#home').onclick = () => (location.hash = '');
}

function showHow() {
  modal(`<h2>${tr('Как это работает')}</h2>
    <ol class="how">
      <li><b>1</b><div><strong>${tr('Создай группу')}</strong><span>${tr('Название и бюджет — бюджет видят все, его не забыть.')}</span></div></li>
      <li><b>2</b><div><strong>${tr('Позови друзей')}</strong><span>${tr('По коду, ссылке или QR. Каждый пишет свой вишлист.')}</span></div></li>
      <li><b>3</b><div><strong>${tr('Жеребьёвка')}</strong><span>${tr('При желании организатор может отметить, кто не дарит друг другу (например, пары). Санта перемешивает имена, каждый выбирает коробку. Пару видит только даритель.')}</span></div></li>
      <li><b>4</b><div><strong>${tr('Анонимный чат')}</strong><span>${tr('Спроси подопечного про размер или цвет — он не узнает, кто ты.')}</span></div></li>
      <li><b>5</b><div><strong>${tr('Вручение')}</strong><span>${tr('Обмениваетесь подарками. Потом организатор жмёт «Раскрыть» — и все узнают, кто чей Санта.')}</span></div></li>
    </ol>
    <button class="pri" id="ok" style="margin-top:20px">${tr('Понятно')}</button>`);
}

async function screenAuth(next, register = true) {
  authRegister = register;
  await show(`<section class="screen">
    <h1>${register ? tr('Регистрация') : tr('Вход')}</h1>
    <p class="lead">${register ? tr('Придумай имя и пароль — по ним будешь входить в игру.') : tr('Введи имя и пароль, с которыми регистрировался.')}</p>
    <form id="authForm">
      <input id="name" maxlength="30" placeholder="${tr('Имя')}" aria-label="${tr('Имя')}" autocomplete="username" required>
      <input id="pass" type="password" placeholder="${tr('Пароль')}" aria-label="${tr('Пароль')}" autocomplete="${register ? 'new-password' : 'current-password'}" required>
      <p class="err" id="err" role="alert"></p>
      <button class="pri" id="go">${register ? tr('Создать аккаунт') : tr('Войти')}</button>
    </form>
    <p class="switch">${register ? tr('Уже есть аккаунт?') : tr('Ещё нет аккаунта?')} <button class="link" id="sw">${register ? tr('Войти') : tr('Зарегистрироваться')}</button></p>
  </section>`);
  $('#name').focus();
  $('#sw').onclick = () => screenAuth(next, !register);
  $('#authForm').onsubmit = async e => {
    e.preventDefault();
    $('#go').disabled = true; $('#err').textContent = '';
    try {
      const r = await api('POST', '/api/auth', { name: $('#name').value, password: $('#pass').value, mode: register ? 'register' : 'login' });
      saveAuth(r.token, r.user);
      toast(r.created ? tr('Аккаунт создан. Привет, {name}!', { name: r.user.name }) : tr('С возвращением, {name}!', { name: r.user.name }));
      next();
    } catch (err) { $('#err').textContent = err.message; $('#go').disabled = false; }
  };
}

const wishBlock = () => `<div class="wishhead"><b>${tr('Мой вишлист')}</b><span>${tr('Добавь желания карточками. Ссылка и фото — по желанию, чтобы Санта точно не перепутал. Увидит только твой Санта.')}</span></div>
  <div id="wishEd"></div>`;

async function screenCreate() {
  await show(`<section class="screen">
    <h1>${tr('Новая группа')}</h1>
    <p class="lead">${tr('Ты организатор: собираешь людей и жмёшь «Начать». Дальше сайт всё сделает сам.')}</p>
    <form id="f">
      <input id="title" maxlength="60" placeholder="${tr('Название, например «Новый год в офисе»')}" aria-label="${tr('Название')}">
      <input id="budget" maxlength="30" placeholder="${tr('Бюджет подарка, например до 1500 ₽')}" aria-label="${tr('Бюджет')}" required>
      <label class="dlabel">${tr('Дата обмена подарками')}<input id="date" type="date" min="${today()}"></label>
      ${wishBlock()}
      <p class="err" id="err" role="alert"></p>
      <button class="pri" id="go">${tr('Открыть группу')}</button>
    </form>
  </section>`);
  const wish = mountWish([]);
  $('#f').onsubmit = async e => {
    e.preventDefault(); $('#go').disabled = true;
    try {
      const r = await api('POST', '/api/rooms', { title: $('#title').value, budget: $('#budget').value, date: $('#date').value, wish: wish.get() });
      location.hash = 'room-' + r.code;
    } catch (err) { $('#err').textContent = err.message; $('#go').disabled = false; }
  };
}

async function screenJoin(code) {
  let r;
  try { r = await api('GET', '/api/rooms/' + code); } catch (err) { return screenError(err.message); }
  if (r.me) return location.replace('#room-' + code);
  if (r.status !== 'lobby') return screenError(tr('В этой группе жеребьёвка уже прошла — войти нельзя.'));
  await show(`<section class="screen">
    <h1>${esc(titleOf(r))}</h1>
    ${metaHtml(r)}
    <p class="lead">${tr('Уже внутри: {n}. Собери вишлист — его увидит только тот, кто будет дарить тебе подарок.', { n: r.members.length })}</p>
    <form id="f">
      ${wishBlock()}
      <p class="err" id="err" role="alert"></p>
      <button class="pri" id="go">${tr('Войти в группу')}</button>
    </form>
  </section>`);
  const wish = mountWish([]);
  $('#f').onsubmit = async e => {
    e.preventDefault(); $('#go').disabled = true;
    try { await api('POST', `/api/rooms/${code}/join`, { wish: wish.get() }); location.hash = 'room-' + code; }
    catch (err) { $('#err').textContent = err.message; $('#go').disabled = false; }
  };
}

async function screenError(text) {
  await show(`<section class="screen"><h1>${tr('Упс')}</h1><p class="lead">${esc(text)}</p>
    <div class="stack"><button class="pri" id="home">${tr('На главную')}</button></div></section>`);
  $('#home').onclick = () => (location.hash = '');
}

async function screenRoom(code) {
  try { room = await api('GET', '/api/rooms/' + code); } catch (err) { return screenError(err.message); }
  if (!room.me) return location.replace('#join-' + code);
  openStream(code);
  if (room.status === 'done') return screenReveal();
  if (room.status === 'drawn') return room.me.box === null ? enterDraw() : screenCabinet();
  current = 'lobby';
  await show(lobbyHtml());
  bindLobby();
}

const metaHtml = r => `<div class="meta">
  <span>${tr('Организатор')}: <b>${esc(r.owner)}</b></span>
  ${r.budget ? `<span>${tr('Бюджет')}: <b>${esc(r.budget)}</b></span>` : ''}
  ${r.date ? `<span>${tr('Обмен')}: <b>${esc(fmtDate(r.date))}</b></span>` : ''}</div>`;

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtDate = d => dayMonth(new Date(d + 'T12:00'));
const daysLeft = d => Math.round((new Date(d + 'T12:00') - new Date(today() + 'T12:00')) / 864e5);
const leftText = d => { const n = daysLeft(d); return n > 1 ? tr('через {n} {d}', { n, d: plural(n, 'день', 'дня', 'дней') }) : n === 1 ? tr('завтра') : n === 0 ? tr('сегодня!') : tr('уже прошёл'); };
const titleOf = r => (r.title === 'Тайный Санта' ? tr(r.title) : r.title);
const shareLink = code => {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  return (local && config.lan ? config.lan : location.origin) + '/#join-' + code;
};
const avatar = m => `<span class="av" style="background:${COLORS[m.id % COLORS.length]}">${esc(m.name[0].toUpperCase())}</span>`;

function leaderText() {
  const top = room.members.filter(m => m.best > 0).sort((a, b) => b.best - a.best)[0];
  return top ? `★ ${tr('Рекорд группы')}: <b>${esc(top.name)}</b> — ${top.best} ${plural(top.best, 'очко', 'очка', 'очков')}` : tr('Рекорда пока нет — стань первым!');
}
const peopleHtml = (withStatus = false) => room.members.map(m => `<li class="${m.id === room.me.id ? 'me' : ''} ${withStatus && m.received ? 'ok' : ''}">
  ${avatar(m)}${esc(m.name)}${m.id === room.me.id ? ` (${tr('ты')})` : ''}</li>`).join('');
const startHint = () => (room.members.length < 3 ? tr('Нужно минимум 3 участника')
  : room.drawable === false ? tr('С такими исключениями жеребьёвка невозможна: позови ещё людей или убери исключение')
  : tr('Когда все соберутся — жми. Новые войти уже не смогут.'));
const canStart = () => room.members.length >= 3 && room.drawable !== false;
const nameOf = id => room.members.find(m => m.id === id)?.name || '?';
const exListHtml = () => room.exclusions.map(([a, b], i) => `<li><span>${esc(nameOf(a))}</span><i>↔</i><span>${esc(nameOf(b))}</span>${room.isOwner ? `<button type="button" data-ex="${i}" aria-label="${tr('Убрать исключение')}">×</button>` : ''}</li>`).join('');
const wishSumText = () => room.me.wish.length ? tr('Изменить мой вишлист ({n})', { n: room.me.wish.length }) : tr('Заполнить мой вишлист');
const exSumText = () => room.exclusions.length ? tr('Кто кому не дарит ({n})', { n: room.exclusions.length }) : tr('Кто кому не дарит (необязательно)');
function exclHtml() {
  if (!room.isOwner) return room.exclusions.length ? `<div class="excl"><div class="caption">${tr('Не дарят друг другу')}</div><ul class="exlist" id="exList">${exListHtml()}</ul></div>` : '<div class="excl" hidden><ul id="exList"></ul></div>';
  return `<details class="excl" ${room.exclusions.length ? 'open' : ''}><summary id="exSum">${exSumText()}</summary>
    <p class="hint">${tr('Если кто-то не должен дарить друг другу, например муж и жена, добавь их сюда. Если таких нет, просто пропусти.')}</p>
    <ul class="exlist" id="exList">${exListHtml()}</ul>
    <div class="exform"><select id="exA" aria-label="${tr('Первый участник')}"></select><i>↔</i><select id="exB" aria-label="${tr('Второй участник')}"></select><button class="sec" id="exAdd" type="button">${tr('Добавить')}</button></div>
  </details>`;
}
function fillSelects() {
  for (const id of ['#exA', '#exB']) {
    const el = $(id); if (!el) continue;
    const v = el.value;
    el.innerHTML = room.members.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('');
    if (v && room.members.some(m => String(m.id) === v)) el.value = v;
  }
  if ($('#exA') && $('#exB') && $('#exA').value === $('#exB').value && room.members[1]) $('#exB').value = room.members[1].id;
}
async function saveExcl(pairs) {
  try { room = await api('PUT', `/api/rooms/${room.code}/exclusions`, { pairs }); updateExcl(); }
  catch (err) { toast(err.message); }
}
function updateExcl() {
  const list = $('#exList'); if (!list) return;
  list.innerHTML = exListHtml();
  if ($('#exSum')) $('#exSum').textContent = exSumText();
  const box = list.closest('.excl'); if (!room.isOwner && box) box.hidden = !room.exclusions.length;
  fillSelects();
  const s = $('#start');
  if (s) { s.disabled = !canStart(); $('#startHint').textContent = startHint(); $('#startHint').classList.toggle('warn', room.drawable === false); }
}
function bindExcl() {
  fillSelects();
  const add = $('#exAdd');
  if (add) add.onclick = () => {
    const a = Number($('#exA').value), b = Number($('#exB').value);
    if (a === b) return toast(tr('Выбери двух разных людей'));
    if (room.exclusions.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) return toast(tr('Такое исключение уже есть'));
    saveExcl([...room.exclusions, [a, b]]);
  };
  $('#exList').onclick = e => {
    const b = e.target.closest('[data-ex]'); if (!b) return;
    saveExcl(room.exclusions.filter((_, i) => i !== Number(b.dataset.ex)));
  };
  updateExcl();
}

function lobbyHtml() {
  const link = shareLink(room.code);
  return `<section class="screen wide">
    ${bunnySvg(room.members.length)}
    <h1>${esc(titleOf(room))}</h1>
    ${metaHtml(room)}
    <div class="caption">${tr('Код группы')}</div>
    <div class="tiles" aria-label="${tr('Код группы')} ${esc(room.code)}">${[...room.code].map(c => `<span class="tile">${esc(c)}</span>`).join('')}</div>
    <div class="invite">
      <img src="/api/qr?text=${encodeURIComponent(link)}" alt="${tr('QR-код приглашения')}">
      <div class="stack" style="width:auto;align-items:flex-start"><button class="sec" id="copy">${tr('Скопировать ссылку')}</button>
      <p class="hint" style="text-align:left">${tr('Друзья наводят камеру телефона<br>на QR и сразу попадают в группу')}</p></div>
    </div>
    <div class="caption">${tr('Участники')}: <span id="count">${room.members.length}</span></div>
    <ul class="people" id="people">${peopleHtml()}</ul>
    ${exclHtml()}
    <button class="sec playbtn" id="play">${tr('Пока ждём — сыграть в «Поймай подарки»')}</button>
    <p class="hint leader" id="leader">${leaderText()}</p>
    <details class="wishdet"><summary>${wishSumText()}</summary>
      <div id="wishEd"></div><button id="saveWish" class="pri">${tr('Сохранить вишлист')}</button></details>
    ${room.isOwner
      ? `<div class="go"><button class="pri" id="start" ${canStart() ? '' : 'disabled'}>${tr('Начать жеребьёвку')}</button>
         <p class="hint" id="startHint">${startHint()}</p></div>`
      : `<div class="wait"><span class="dots"><span></span><span></span><span></span></span>${tr('Ждём, когда организатор начнёт')}</div>`}
  </section>`;
}

function bindLobby() {
  $('#copy').onclick = () => copyText(shareLink(room.code));

  $('#play').onclick = () => openGame({
    meId: room.me.id,
    board: () => room.members,
    submit: async score => { room = await api('POST', `/api/rooms/${room.code}/score`, { score }); return room.members; },
  });
  const wish = mountWish(room.me.wish);
  $('#saveWish').onclick = async () => {
    try {
      room = await api('PATCH', `/api/rooms/${room.code}/me`, { wish: wish.get() });
      $('.wishdet summary').textContent = wishSumText();
      toast(tr('Вишлист сохранён'));
    }
    catch (err) { toast(err.message); }
  };
  bindExcl();
  const start = $('#start');
  if (start) start.onclick = async () => {
    start.disabled = true;
    try { room = await api('POST', `/api/rooms/${room.code}/start`); enterDraw(); }
    catch (err) { toast(err.message); start.disabled = false; }
  };
}

async function copyText(text) {
  if (navigator.share && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({ title: tr('Тайный Санта'), text: tr('Заходи в нашу игру Тайный Санта:'), url: text }); return; } catch {}
  }
  try { await navigator.clipboard.writeText(text); toast(tr('Ссылка скопирована')); }
  catch {
    const i = document.createElement('input'); i.value = text; document.body.append(i); i.select();
    document.execCommand('copy'); i.remove(); toast(tr('Ссылка скопирована'));
  }
}

function openStream(code) {
  if (stream && stream.code === code) return;
  closeStream();
  stream = { code, last: JSON.stringify(room), timer: setInterval(poll, 2500) };
}
function closeStream() { if (stream) { clearInterval(stream.timer); stream = null; } }

async function poll() {
  if (!room || !stream || document.hidden || poll.busy) return;
  poll.busy = true;
  try {
    const fresh = await api('GET', '/api/rooms/' + room.code);
    const s = JSON.stringify(fresh);
    if (stream && s !== stream.last) { stream.last = s; refresh(fresh); }
  } catch {} finally { poll.busy = false; }
}

async function refresh(fresh) {
  if (!room) return;
  const was = room.status;
  if (fresh) room = fresh;
  else try { room = await api('GET', '/api/rooms/' + room.code); } catch { return; }
  if (was === 'lobby' && room.status === 'drawn') return enterDraw();
  if (room.status === 'done' && current !== 'reveal') return screenReveal();
  if (current === 'lobby' && $('#people')) {
    $('#people').innerHTML = peopleHtml();
    $('#count').textContent = room.members.length;
    if ($('#leader')) $('#leader').innerHTML = leaderText();
    const bc = $('#bubbleCount');
    if (bc && bc.textContent !== String(room.members.length)) { bc.textContent = room.members.length; const b = bc.parentElement; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
    const s = $('#start');
    updateExcl();
  }
  if (current === 'draw' && !drawPlaying) updateDrawUI();
  if (current === 'cab') updateCabinet();
}

async function enterDraw() {
  closeGame();
  current = 'draw';
  const n = room.members.length, seenKey = 'ss-seen-' + room.code;
  await show(`<div class="banner big" id="banner">${tr('Санта перемешивает имена…')}</div>`, { mode: 'draw', top: true });
  if (!localStorage.getItem(seenKey)) {
    drawPlaying = true;
    await Scene.playDraw(n);
    localStorage.setItem(seenKey, '1');
    drawPlaying = false;
  } else Scene.showBoxes(n);
  updateDrawUI();
}

function updateDrawUI() {
  Scene.setPicks(room.members.filter(m => m.box !== null).map(m => ({ box: m.box, name: m.name, mine: m.id === room.me.id })));
  const picked = room.members.filter(m => m.box !== null).length;
  const b = $('#banner'); if (!b) return;
  b.className = 'banner';
  b.innerHTML = room.me.box === null
    ? `<span>${tr('Выбери любую коробку под ёлкой · взяли {a} из {b}', { a: picked, b: room.members.length })}</span>`
    : `<span>${tr('Взяли {a} из {b}', { a: picked, b: room.members.length })}</span><button id="mine">${tr('Мой подопечный')}</button><button id="toCab">${tr('К подарку →')}</button>`;
  const m = $('#mine'); if (m) m.onclick = showResult;
  const c = $('#toCab'); if (c) c.onclick = screenCabinet;
}

Scene.onBoxClick(async i => {
  if (!room || room.status !== 'drawn' || drawPlaying) return;
  if (room.me.box !== null) return i === room.me.box ? showResult() : toast(tr('Ты уже выбрал свою коробку'));
  if (room.members.some(m => m.box === i)) return toast(tr('Эту коробку уже взяли — выбери другую'));
  try {
    room = await api('POST', `/api/rooms/${room.code}/pick`, { box: i });
    await Scene.openBox(i);
    updateDrawUI();
    showResult();
  } catch (err) { toast(err.message); refresh(); }
});

function showResult() {
  const r = room.me.receiver; if (!r) return;
  modal(`<div class="hint">${tr('Ты Тайный Санта для')}</div>
    <div class="who">${esc(r.name)}</div>
    <dl class="wish">
      <dt>${tr('Вишлист')}</dt><dd>${wishViewHtml(r.wish, tr('Вишлист пустой — спроси в анонимном чате'))}</dd>
      <dt>${tr('Бюджет')}</dt><dd>${esc(room.budget)}</dd>
      ${room.date ? `<dt>${tr('Дата обмена')}</dt><dd>${esc(fmtDate(room.date))}, ${leftText(room.date)}</dd>` : ''}
    </dl>
    <button class="pri" id="ok">${tr('Дальше — к подарку')}</button>`, () => { if (current === 'draw') screenCabinet(); });
}

const chatHtml = (list, empty) => list.length ? list.map(m => `<div class="msg ${m.mine ? 'mine' : ''}">${esc(m.text)}</div>`).join('') : `<p class="hint">${empty}</p>`;

async function screenCabinet() {
  closeModal();
  current = 'cab';
  const r = room.me.receiver;
  await show(`<section class="screen wide">
    <h1>${esc(titleOf(room))}</h1>
    ${metaHtml(room)}
    <div class="cab">
      <div class="panel">
        <div class="kicker">${tr('Ты даришь подарок')}</div>
        <h3>${esc(r.name)}</h3>
        <div id="rWish"></div>
        <div class="budget">${tr('Бюджет')}<b>${esc(room.budget)}</b></div>
        ${room.date ? `<div class="budget">${tr('Обмен')} ${leftText(room.date)}<b>${esc(fmtDate(room.date))}</b></div>` : ''}
        <div class="kicker">${tr('Анонимный чат с {name}', { name: esc(r.name) })}</div>
        <div class="chat" id="chatR"></div>
        <form class="chatform" id="formR"><input id="inR" maxlength="500" placeholder="${tr('Например: какой у тебя размер?')}" aria-label="${tr('Сообщение подопечному')}"><button class="pri" aria-label="${tr('Отправить')}">→</button></form>
      </div>
      <div class="panel">
        <div class="kicker">${tr('Тебе дарит')}</div>
        <h3>${tr('Тайный Санта')}</h3>
        <details class="wishdet"><summary>${wishSumText()}</summary>
          <div id="wishEd"></div><button id="saveWish" class="pri">${tr('Сохранить вишлист')}</button>
          <p class="hint">${tr('Санта увидит изменения сразу, с пометкой «Вишлист обновлён».')}</p></details>
        <div class="kicker">${tr('Чат с твоим Сантой')}</div>
        <div class="chat" id="chatS"></div>
        <form class="chatform" id="formS"><input id="inS" maxlength="500" placeholder="${tr('Ответь Санте')}" aria-label="${tr('Сообщение Санте')}"><button class="pri" aria-label="${tr('Отправить')}">→</button></form>
        <p class="hint">${room.isOwner
          ? tr('Ты не знаешь, кто твой Санта. Когда все обменяются подарками — раскрой имена кнопкой ниже.')
          : tr('Ты не знаешь, кто твой Санта. Имена раскроет организатор после обмена подарками.')}</p>
      </div>
    </div>
    ${room.isOwner ? `<button class="pri" id="reveal" style="max-width:440px;margin-top:26px">${tr('Раскрыть всех Сант')}</button>` : ''}
    <ul class="people" id="people"></ul>
    <button class="sec" id="tree" style="max-width:440px;margin-top:20px">${tr('Посмотреть ёлку')}</button>
  </section>`);
  wishSeen = Number(localStorage.getItem('wseen-' + room.code) || 0);
  wishKey = '';
  updateCabinet();
  const myWish = mountWish(room.me.wish);
  $('#saveWish').onclick = async () => {
    try { room = await api('PATCH', `/api/rooms/${room.code}/me`, { wish: myWish.get() }); $('.wishdet summary').textContent = wishSumText(); toast(tr('Вишлист сохранён — Санта его уже видит')); }
    catch (err) { toast(err.message); }
  };
  $('#tree').onclick = enterDraw;
  const rv = $('#reveal');
  if (rv) rv.onclick = async () => {
    if (!confirm(tr('Раскрыть, кто чей Санта? Это увидят все участники, отменить нельзя.'))) return;
    try { room = await api('POST', `/api/rooms/${room.code}/reveal`); screenReveal(); } catch (err) { toast(err.message); }
  };
  $('#formR').onsubmit = e => sendMsg(e, 'receiver', '#inR');
  $('#formS').onsubmit = e => sendMsg(e, 'santa', '#inS');
}

let wishSeen = 0, wishKey = '';
const fmtWhen = t => { const d = new Date(t); return `${dayMonth(d)}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function renderReceiverWish() {
  const r = room.me.receiver, el = $('#rWish');
  const key = JSON.stringify([r.wish, r.updated]);
  if (!el || key === wishKey) return;
  const fresh = r.updated > wishSeen;
  if (wishKey && fresh) toast(tr('{name} обновил(а) вишлист', { name: r.name }));
  wishKey = key;
  el.innerHTML = (r.updated ? `<div class="wnew ${fresh ? 'fresh' : ''}">✎ ${tr('Вишлист обновлён')} · ${fmtWhen(r.updated)}</div>` : '')
    + wishViewHtml(r.wish, tr('Вишлист пустой — спроси в чате ниже'));
  if (r.updated) localStorage.setItem('wseen-' + room.code, r.updated);
}

function updateCabinet() {
  if (!$('#chatR')) return;
  const m = room.me;
  renderReceiverWish();
  for (const [id, list, empty] of [['#chatR', m.toReceiver, tr('Пока тихо. Спроси что-нибудь — подопечный увидит «Тайный Санта».')], ['#chatS', m.fromSanta, tr('Санта ещё ничего не писал.')]]) {
    const el = $(id), atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
    el.innerHTML = chatHtml(list, empty);
    if (atBottom) el.scrollTop = el.scrollHeight;
  }
  $('#people').innerHTML = peopleHtml();
}
async function sendMsg(e, to, input) {
  e.preventDefault();
  const el = $(input), text = el.value.trim(); if (!text) return;
  el.value = '';
  try { room = await api('POST', `/api/rooms/${room.code}/messages`, { to, text }); updateCabinet(); const c = $(to === 'receiver' ? '#chatR' : '#chatS'); c.scrollTop = c.scrollHeight; }
  catch (err) { toast(err.message); el.value = text; }
}

async function screenReveal() {
  closeModal(); closeGame();
  current = 'reveal';
  await show(`<section class="screen wide">
    ${globeSvg()}
    <h1>${tr('Санты раскрыты')}</h1>
    <p class="lead">${tr('Вот кто был чьим Тайным Сантой в группе «{title}». С праздником!', { title: esc(titleOf(room)) })}</p>
    <ul class="pairs">${room.reveal.map((p, i) => `<li style="animation-delay:${i * 0.12}s"><b>${esc(p.santa)}</b><span>${tr('дарил(а)')}</span><b>${esc(p.receiver)}</b></li>`).join('')}</ul>
    <div class="stack" style="margin-top:24px"><button class="pri" id="again">${tr('Создать новую группу')}</button></div>
  </section>`);
  bindGlobe();
  $('#again').onclick = () => (location.hash = 'create');
}

function modal(html, onClose) {
  closeModal();
  const el = document.createElement('div');
  el.className = 'modal'; el.id = 'modal';
  el.innerHTML = `<div class="tagc" role="dialog">${html}</div>`;
  document.body.append(el);
  el.onclick = e => { if (e.target === el || e.target.id === 'ok') { closeModal(); onClose && onClose(); } };
}
function closeModal() { $('#modal')?.remove(); }

Scene.init($('#scene'), $('#sleigh'), $('#labels'));
$('#navHow').onclick = showHow;
$('#navHelp').onclick = showHow;
$('#musicSlot').replaceWith(musicButton);

function paintStatic() {
  document.title = tr('Тайный Санта');
  $('#logoText').textContent = tr('Тайный Санта');
  $('#navHow').textContent = tr('Как это работает');
  $('#navCode').textContent = tr('Войти по коду');
  $('#navHelp').setAttribute('aria-label', tr('Как это работает'));
  $('#langBtn').textContent = LANGS.find(l => l[0] === lang)[1];
  $('#langBtn').setAttribute('aria-label', tr('Язык'));
  $('#langMenu').innerHTML = LANGS.map(l => `<button type="button" data-lang="${l[0]}" lang="${l[0]}" aria-pressed="${l[0] === lang}">${l[2]}</button>`).join('');
  paintMusic();
  renderUser();
}
const toggleLang = open => { $('#langMenu').hidden = !open; $('#langBtn').setAttribute('aria-expanded', String(open)); };
let switching = false;
async function changeLang(next) {
  toggleLang(false);
  if (next === lang || drawPlaying || switching) return;
  switching = true;
  const fields = [...view.querySelectorAll('input[id],select[id]')].map(el => [el.id, el.value]);
  const opened = [...view.querySelectorAll('details')].map(el => el.open);
  wishDraft = $('#wishEd') && wishEditor ? wishEditor.get() : null;
  setLang(next);
  paintStatic();
  try {
    await (current === 'draw' ? enterDraw() : route());
    for (const [id, value] of fields) { const el = document.getElementById(id); if (el) el.value = value; }
    view.querySelectorAll('details').forEach((el, i) => { if (i in opened) el.open = opened[i]; });
  } finally { wishDraft = null; switching = false; }
}
$('#langBtn').onclick = () => toggleLang($('#langMenu').hidden);
$('#langMenu').onclick = e => { const b = e.target.closest('[data-lang]'); if (b) changeLang(b.dataset.lang); };
document.addEventListener('click', e => { if (!e.target.closest('.langbox')) toggleLang(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleLang(false); });
paintStatic();
$('#navCode').onclick = () => { location.hash = ''; setTimeout(() => $('#codeIn')?.focus(), 500); };
config = await api('GET', '/api/config').catch(() => config);
if (token) await api('GET', '/api/me').then(r => saveAuth(token, r.user)).catch(() => {});
renderUser();
window.addEventListener('hashchange', route);
route();
