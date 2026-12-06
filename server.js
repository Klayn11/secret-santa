const express = require('express');
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const QRCode = require('qrcode');
const db = require('./db');

const PORT = process.env.PORT || 3000;
const app = express();
app.use(express.json({ limit: '2mb' }));

const q = {
  userByName: k => db.get('SELECT * FROM users WHERE name_key = ?', [k]),
  addUser: (n, k, p) => db.get('INSERT INTO users(name, name_key, pass, created) VALUES(?, ?, ?, ?) RETURNING id', [n, k, p, Date.now()]),
  addSession: (t, u) => db.run('INSERT INTO sessions(token, user_id) VALUES(?, ?)', [t, u]),
  session: t => db.get('SELECT u.id, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?', [t]),
  room: c => db.get('SELECT r.*, u.name AS owner_name FROM rooms r JOIN users u ON u.id = r.owner_id WHERE r.code = ?', [c]),
  addRoom: (...a) => db.run('INSERT INTO rooms(code, owner_id, title, budget, date, created) VALUES(?, ?, ?, ?, ?, ?)', a),
  members: c => db.all(`SELECT m.user_id AS id, u.name, m.wish, m.box, m.receiver_id, m.gift, m.received, m.best, m.wish_at
                        FROM members m JOIN users u ON u.id = m.user_id WHERE m.room = ? ORDER BY m.joined`, [c]),
  myRooms: u => db.all(`SELECT r.code, r.title, r.budget, r.date, r.status, r.owner_id, m.box,
                          (SELECT COUNT(*) FROM members x WHERE x.room = r.code) AS n
                        FROM members m JOIN rooms r ON r.code = m.room WHERE m.user_id = ? ORDER BY m.joined DESC`, [u]),
  join: (c, u, w) => db.run('INSERT INTO members(room, user_id, wish, joined) VALUES(?, ?, ?, ?) ON CONFLICT DO NOTHING', [c, u, w, Date.now()]),
  setWish: (w, c, u) => db.run('UPDATE members SET wish = ? WHERE room = ? AND user_id = ?', [w, c, u]),

  setWishLate: (w, c, u) => db.run('UPDATE members SET wish = ?, wish_at = ? WHERE room = ? AND user_id = ?', [w, Date.now(), c, u]),
  setExcl: (e, c) => db.run('UPDATE rooms SET excl = ? WHERE code = ?', [e, c]),
  setStatus: (s, c) => db.run('UPDATE rooms SET status = ? WHERE code = ?', [s, c]),
  pick: (b, c, u) => db.run('UPDATE members SET box = ? WHERE room = ? AND user_id = ? AND box IS NULL', [b, c, u]),
  setGift: (g, c, u) => db.run('UPDATE members SET gift = ? WHERE room = ? AND user_id = ?', [g, c, u]),

  setBest: (b, c, u) => db.run('UPDATE members SET best = ? WHERE room = ? AND user_id = ? AND (best IS NULL OR best < ?)', [b, c, u, b]),
  setReceived: (c, u) => db.run('UPDATE members SET received = 1 WHERE room = ? AND user_id = ?', [c, u]),
  addMsg: (...a) => db.run('INSERT INTO messages(room, santa_id, receiver_id, from_santa, text, created) VALUES(?, ?, ?, ?, ?, ?)', [...a, Date.now()]),
  thread: (c, s, r) => db.all('SELECT from_santa, text, created FROM messages WHERE room = ? AND santa_id = ? AND receiver_id = ? ORDER BY id', [c, s, r]),
};

const hashPass = (p, salt = crypto.randomBytes(16).toString('hex')) =>
  salt + ':' + crypto.scryptSync(p, salt, 32).toString('hex');
const checkPass = (p, stored) => {
  const [salt, h] = stored.split(':');
  return crypto.timingSafeEqual(Buffer.from(h, 'hex'), crypto.scryptSync(p, salt, 32));
};

const h = fn => (req, res, next) => fn(req, res, next).catch(e => {
  console.error(e);
  res.status(500).json({ error: 'Что-то пошло не так на сервере. Попробуй ещё раз.' });
});

const auth = h(async (req, res, next) => {
  const token = (req.get('authorization') || '').replace(/^Bearer\s+/, '');
  const user = token && await q.session(token);
  if (!user) return res.status(401).json({ error: 'Сначала войди в аккаунт' });
  req.user = user;
  next();
});

const clean = (s, max) => String(s ?? '').trim().slice(0, max);
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const parseWish = s => {
  if (!s) return [];
  if (s[0] === '[') { try { return JSON.parse(s); } catch {} }
  return [{ t: s }];
};
const imgHash = d => crypto.createHash('sha256').update(d).digest('hex').slice(0, 16);

function cleanWish(raw, old) {
  if (typeof raw === 'string') return clean(raw, 300);
  if (!Array.isArray(raw)) return '';
  const prev = parseWish(old);
  let photos = 0;
  const out = raw.slice(0, 8).map(it => {
    const t = clean(it?.t, 120);
    let url = clean(it?.url, 500);
    if (!/^https?:\/\/\S+$/i.test(url)) url = '';
    let img = String(it?.img || '');
    if (img.startsWith('/api/img/')) {
      const h = (img.match(/[?&]h=([0-9a-f]+)/) || [])[1];
      img = prev.find(p => p.img && imgHash(p.img) === h)?.img || '';
    }
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img) || img.length > 280000 || photos >= 4) img = '';
    if (img) photos++;
    return { t, url, img };
  }).filter(it => it.t || it.url || it.img);
  return out.length ? JSON.stringify(out) : '';
}

const wishOut = (s, code, uid) => parseWish(s).map((it, i) => ({
  t: it.t || '', url: it.url || '', img: it.img ? `/api/img/${code}/${uid}/${i}?h=${imgHash(it.img)}` : '',
}));

const newCode = () => Array.from({ length: 6 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');

const parseExcl = s => { try { return s ? JSON.parse(s) : []; } catch { return []; } };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function findCycle(ids, pairs) {
  const n = ids.length;
  if (n < 3) return null;
  const banned = new Set(pairs.map(([a, b]) => a < b ? a + '-' + b : b + '-' + a));
  const bad = (a, b) => banned.has(a < b ? a + '-' + b : b + '-' + a);
  let steps = 0;
  for (let attempt = 0; attempt < 40 && steps < 200000; attempt++) {
    const path = [shuffle(ids)[0]], used = new Set(path);
    const dfs = () => {
      if (++steps > 200000) return false;
      if (path.length === n) return !bad(path[n - 1], path[0]);
      const last = path[path.length - 1];
      for (const x of shuffle(ids)) {
        if (used.has(x) || bad(last, x)) continue;
        path.push(x); used.add(x);
        if (dfs()) return true;
        path.pop(); used.delete(x);
      }
      return false;
    };
    if (dfs()) return path;
  }
  return null;
}

async function roomView(code, uid) {
  const r = await q.room(code);
  if (!r) return null;
  const ms = await q.members(code);
  const me = ms.find(m => m.id === uid);
  let receiver = null, santa = null, toReceiver = [], fromSanta = [];
  if (me && me.box !== null && me.receiver_id) {
    const rc = ms.find(m => m.id === me.receiver_id);
    receiver = { name: rc.name, wish: wishOut(rc.wish, code, rc.id), updated: Number(rc.wish_at) || 0 };

    toReceiver = (await q.thread(code, uid, rc.id)).map(m => ({ mine: !!m.from_santa, text: m.text, at: m.created }));
  }
  if (me && r.status !== 'lobby') {
    const s = ms.find(m => m.receiver_id === uid);
    if (s) {
      santa = { gift: s.gift };
      fromSanta = (await q.thread(code, s.id, uid)).map(m => ({ mine: !m.from_santa, text: m.text, at: m.created }));
    }
  }
  return {
    code: r.code, title: r.title, budget: r.budget, date: r.date, status: r.status,
    owner: r.owner_name, isOwner: r.owner_id === uid,
    exclusions: parseExcl(r.excl).filter(([a, b]) => ms.some(m => m.id === a) && ms.some(m => m.id === b)),
    drawable: r.status === 'lobby' && ms.length >= 3 ? !!findCycle(ms.map(m => m.id), parseExcl(r.excl)) : null,
    members: ms.map(m => ({ id: m.id, name: m.name, hasWish: !!m.wish, box: m.box, received: !!m.received, bought: m.gift !== 'none', best: m.best || 0 })),
    me: me ? { id: me.id, wish: wishOut(me.wish, code, me.id), box: me.box, receiver, santa, toReceiver, fromSanta } : null,

    reveal: r.status === 'done' ? ms.map(m => ({ santa: m.name, receiver: ms.find(x => x.id === m.receiver_id)?.name })) : null,
  };
}

app.post('/api/auth', h(async (req, res) => {
  const name = clean(req.body.name, 30), password = String(req.body.password || ''), key = name.toLowerCase();
  if (name.length < 2) return res.status(400).json({ error: 'Имя — минимум 2 символа' });
  if (password.length < 4) return res.status(400).json({ error: 'Пароль — минимум 4 символа' });
  const mode = req.body.mode;
  let user = await q.userByName(key), created = false;
  if (user && mode === 'register') return res.status(409).json({ error: 'Такое имя уже занято. Добавь фамилию или войди, если это ты.' });
  if (!user && mode === 'login') return res.status(404).json({ error: 'Аккаунта с таким именем нет. Проверь имя или зарегистрируйся.' });
  if (user) {
    if (!checkPass(password, user.pass))
      return res.status(401).json({ error: 'Неверный пароль. Если это не твой аккаунт — добавь к имени фамилию.' });
  } else {
    try { user = { id: (await q.addUser(name, key, hashPass(password))).id, name }; }
    catch { return res.status(409).json({ error: 'Такое имя уже занято. Добавь фамилию или войди, если это ты.' }); }
    created = true;
  }
  const token = crypto.randomBytes(24).toString('hex');
  await q.addSession(token, user.id);
  res.json({ token, user: { id: user.id, name: user.name }, created });
}));

app.get('/api/me', auth, (req, res) => res.json({ user: req.user }));

app.get('/api/my-rooms', auth, h(async (req, res) => {
  const rows = await q.myRooms(req.user.id);
  res.json({ rooms: rows.map(r => ({
    code: r.code, title: r.title, budget: r.budget, date: r.date, status: r.status,
    owner: r.owner_id === req.user.id, picked: r.box !== null && r.box !== undefined, count: Number(r.n),
  })) });
}));

app.post('/api/rooms', auth, h(async (req, res) => {
  if (!clean(req.body.budget, 30)) return res.status(400).json({ error: 'Укажи бюджет — так никто его не забудет' });
  let code; do code = newCode(); while (await q.room(code));
  await q.addRoom(code, req.user.id, clean(req.body.title, 60) || 'Тайный Санта',
    clean(req.body.budget, 30), /^\d{4}-\d{2}-\d{2}$/.test(req.body.date) ? req.body.date : '', Date.now());
  await q.join(code, req.user.id, cleanWish(req.body.wish, ''));
  res.json(await roomView(code, req.user.id));
}));

app.get('/api/rooms/:code', auth, h(async (req, res) => {
  const v = await roomView(req.params.code.toUpperCase(), req.user.id);
  v ? res.json(v) : res.status(404).json({ error: 'Группа не найдена. Проверь код.' });
}));

app.post('/api/rooms/:code/join', auth, h(async (req, res) => {
  const code = req.params.code.toUpperCase(), r = await q.room(code);
  if (!r) return res.status(404).json({ error: 'Группа не найдена. Проверь код.' });
  const already = (await q.members(code)).some(m => m.id === req.user.id);
  if (!already && r.status !== 'lobby') return res.status(409).json({ error: 'Жеребьёвка уже прошла — войти нельзя.' });
  await q.join(code, req.user.id, '');
  if (r.status === 'lobby' && !already) await q.setWish(cleanWish(req.body.wish, ''), code, req.user.id);
  res.json(await roomView(code, req.user.id));
}));

app.patch('/api/rooms/:code/me', auth, h(async (req, res) => {
  const code = req.params.code.toUpperCase(), r = await q.room(code);
  if (!r || r.status === 'done') return res.status(409).json({ error: 'Санты уже раскрыты — вишлист больше не меняется' });
  const old = (await q.members(code)).find(m => m.id === req.user.id);
  if (!old) return res.status(403).json({ error: 'Ты не участник этой группы' });
  const wish = cleanWish(req.body.wish, old.wish);
  if (r.status === 'lobby') await q.setWish(wish, code, req.user.id);
  else if (wish !== old.wish) await q.setWishLate(wish, code, req.user.id);
  res.json(await roomView(code, req.user.id));
}));

app.get('/api/img/:code/:uid/:i', h(async (req, res) => {
  const m = (await q.members(req.params.code.toUpperCase())).find(x => String(x.id) === req.params.uid);
  const img = m && parseWish(m.wish)[Number(req.params.i)]?.img;
  if (!img || imgHash(img) !== req.query.h) return res.status(404).end();
  const [, type, b64] = img.match(/^data:(image\/\w+);base64,(.*)$/);
  res.set('Cache-Control', 'public, max-age=31536000, immutable').type(type).send(Buffer.from(b64, 'base64'));
}));

app.post('/api/rooms/:code/start', auth, h(async (req, res) => {
  const code = req.params.code.toUpperCase(), r = await q.room(code);
  if (!r) return res.status(404).json({ error: 'Группа не найдена' });
  if (r.owner_id !== req.user.id) return res.status(403).json({ error: 'Начать может только организатор' });
  if (r.status !== 'lobby') return res.status(409).json({ error: 'Жеребьёвка уже прошла' });
  const all = (await q.members(code)).map(m => m.id);
  if (all.length < 3) return res.status(400).json({ error: 'Нужно минимум 3 участника' });
  const ids = findCycle(all, parseExcl(r.excl));
  if (!ids) return res.status(400).json({ error: 'С такими исключениями жеребьёвка невозможна — убери одно из них или позови ещё людей' });

  await db.tx([
    ...ids.map((id, i) => ['UPDATE members SET receiver_id = ? WHERE room = ? AND user_id = ?', [ids[(i + 1) % ids.length], code, id]]),
    ["UPDATE rooms SET status = 'drawn' WHERE code = ? AND status = 'lobby'", [code]],
  ]);
  res.json(await roomView(code, req.user.id));
}));

app.put('/api/rooms/:code/exclusions', auth, h(async (req, res) => {
  const code = req.params.code.toUpperCase(), r = await q.room(code);
  if (!r) return res.status(404).json({ error: 'Группа не найдена' });
  if (r.owner_id !== req.user.id) return res.status(403).json({ error: 'Исключения задаёт только организатор' });
  if (r.status !== 'lobby') return res.status(409).json({ error: 'Жеребьёвка уже прошла' });
  const ids = new Set((await q.members(code)).map(m => m.id)), seen = new Set(), pairs = [];
  for (const p of Array.isArray(req.body.pairs) ? req.body.pairs.slice(0, 40) : []) {
    const a = Number(p?.[0]), b = Number(p?.[1]);
    if (a === b || !ids.has(a) || !ids.has(b)) continue;
    const k = a < b ? a + '-' + b : b + '-' + a;
    if (seen.has(k)) continue;
    seen.add(k); pairs.push([a, b]);
  }
  await q.setExcl(pairs.length ? JSON.stringify(pairs) : '', code);
  res.json(await roomView(code, req.user.id));
}));

app.post('/api/rooms/:code/pick', auth, h(async (req, res) => {
  const code = req.params.code.toUpperCase(), r = await q.room(code);
  if (!r || r.status !== 'drawn') return res.status(409).json({ error: 'Жеребьёвка ещё не прошла' });
  const ms = await q.members(code), me = ms.find(m => m.id === req.user.id);
  const box = Number(req.body.box);
  if (!me) return res.status(403).json({ error: 'Ты не участник этой группы' });
  if (me.box !== null) return res.status(409).json({ error: 'Ты уже выбрал коробку' });
  if (!Number.isInteger(box) || box < 0 || box >= ms.length) return res.status(400).json({ error: 'Нет такой коробки' });
  try { await q.pick(box, code, req.user.id); }
  catch { return res.status(409).json({ error: 'Эту коробку уже взяли — выбери другую' }); }
  res.json(await roomView(code, req.user.id));
}));

app.post('/api/rooms/:code/gift', auth, h(async (req, res) => {
  const code = req.params.code.toUpperCase(), r = await q.room(code);
  const status = req.body.status;
  if (!r || r.status === 'lobby') return res.status(409).json({ error: 'Жеребьёвка ещё не прошла' });
  if (!['none', 'bought', 'given'].includes(status)) return res.status(400).json({ error: 'Неизвестный статус' });
  await q.setGift(status, code, req.user.id);
  res.json(await roomView(code, req.user.id));
}));

app.post('/api/rooms/:code/reveal', auth, h(async (req, res) => {
  const code = req.params.code.toUpperCase(), r = await q.room(code);
  if (!r || r.status !== 'drawn') return res.status(409).json({ error: 'Сейчас раскрыть нельзя' });
  if (r.owner_id !== req.user.id) return res.status(403).json({ error: 'Раскрыть может только организатор' });
  await q.setStatus('done', code);
  res.json(await roomView(code, req.user.id));
}));

app.post('/api/rooms/:code/received', auth, h(async (req, res) => {
  const code = req.params.code.toUpperCase(), r = await q.room(code);
  if (!r || r.status !== 'drawn') return res.status(409).json({ error: 'Сейчас это отметить нельзя' });
  await q.setReceived(code, req.user.id);
  if ((await q.members(code)).every(m => m.received)) await q.setStatus('done', code);
  res.json(await roomView(code, req.user.id));
}));

app.post('/api/rooms/:code/messages', auth, h(async (req, res) => {
  const code = req.params.code.toUpperCase(), r = await q.room(code);
  const text = clean(req.body.text, 500);
  if (!r || r.status === 'lobby') return res.status(409).json({ error: 'Чат откроется после жеребьёвки' });
  if (!text) return res.status(400).json({ error: 'Пустое сообщение' });
  const ms = await q.members(code), me = ms.find(m => m.id === req.user.id);
  if (!me) return res.status(403).json({ error: 'Ты не участник этой группы' });
  if (req.body.to === 'receiver') {
    if (me.box === null) return res.status(409).json({ error: 'Сначала выбери коробку' });
    await q.addMsg(code, me.id, me.receiver_id, 1, text);
  } else {
    const s = ms.find(m => m.receiver_id === me.id);
    if (!s) return res.status(409).json({ error: 'Санта не найден' });
    await q.addMsg(code, s.id, me.id, 0, text);
  }
  res.json(await roomView(code, req.user.id));
}));

app.post('/api/rooms/:code/score', auth, h(async (req, res) => {
  const code = req.params.code.toUpperCase(), score = Math.floor(Number(req.body.score));
  if (!Number.isFinite(score) || score < 0 || score > 1e6) return res.status(400).json({ error: 'Странный счёт' });
  const ms = await q.members(code);
  if (!ms.some(m => m.id === req.user.id)) return res.status(403).json({ error: 'Ты не участник этой группы' });
  await q.setBest(score, code, req.user.id);
  res.json(await roomView(code, req.user.id));
}));

app.get('/api/qr', h(async (req, res) => {
  const text = String(req.query.text || '').slice(0, 300);
  if (!text) return res.status(400).end();
  res.type('image/svg+xml').send(await QRCode.toString(text, { type: 'svg', margin: 1, color: { dark: '#2a0d14', light: '#ffffff' } }));
}));

const ips = process.env.VERCEL ? [] : Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
const lanIp = ips.find(a => /^192\.168\./.test(a)) || ips.find(a => /^10\./.test(a)) || ips.find(a => /^172\.(1[6-9]|2\d|3[01])\./.test(a)) || ips[0];
app.get('/api/config', (req, res) => res.json({ lan: lanIp ? `http://${lanIp}:${PORT}` : null }));

app.use(express.static(path.join(__dirname, 'public')));

module.exports = app;

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Тайный Санта запущен: http://localhost:${PORT}`);
    if (lanIp) console.log(`С телефона в том же Wi-Fi: http://${lanIp}:${PORT}`);
  });
}
