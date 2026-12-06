// db.js — «переходник» к базе данных. Сервер просит: дай строки / выполни запрос,
// а этот файл сам решает, куда идти:
//  • на твоём компьютере — в файл santa.db (SQLite, встроен в Node);
//  • в интернете (на Vercel) — в облачную базу Postgres (Neon), адрес которой лежит в DATABASE_URL.
// Зачем так: Vercel не хранит файлы между запросами, поэтому там база должна жить отдельно.
const path = require('node:path');

const URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.STORAGE_URL;

// Таблицы. Отличия двух баз: в Postgres счётчик id — SERIAL, а большие числа (время в мс) — BIGINT.
const schema = pg => `
CREATE TABLE IF NOT EXISTS users(
  id ${pg ? 'SERIAL' : 'INTEGER'} PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
  pass TEXT NOT NULL, created BIGINT);
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id));
CREATE TABLE IF NOT EXISTS rooms(
  code TEXT PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT, budget TEXT, date TEXT, status TEXT NOT NULL DEFAULT 'lobby', created BIGINT);
CREATE TABLE IF NOT EXISTS members(
  room TEXT NOT NULL REFERENCES rooms(code), user_id INTEGER NOT NULL REFERENCES users(id),
  wish TEXT DEFAULT '', receiver_id INTEGER, box INTEGER, joined BIGINT,
  gift TEXT DEFAULT 'none', received INTEGER DEFAULT 0, best INTEGER DEFAULT 0, wish_at BIGINT DEFAULT 0,
  PRIMARY KEY(room, user_id));
CREATE UNIQUE INDEX IF NOT EXISTS one_box_per_person ON members(room, box) WHERE box IS NOT NULL;
CREATE TABLE IF NOT EXISTS messages(
  id ${pg ? 'SERIAL' : 'INTEGER'} PRIMARY KEY, room TEXT NOT NULL, santa_id INTEGER NOT NULL, receiver_id INTEGER NOT NULL,
  from_santa INTEGER NOT NULL, text TEXT NOT NULL, created BIGINT);
`;

let db;
if (URL) {
  // ---------- Облако: Neon Postgres, запросы идут по HTTPS ----------
  const { neon } = require('@neondatabase/serverless');
  const sql = neon(URL);
  // В SQL мы пишем «?», а Postgres хочет $1, $2… — меняем на лету
  const pgText = s => { let i = 0; return s.replace(/\?/g, () => '$' + ++i); };
  const fix = row => { for (const k in row) if (typeof row[k] === 'string' && /^(created|joined|at)$/.test(k)) row[k] = Number(row[k]); return row; };
  let ready;
  const init = () => ready ||= (async () => {
    for (const s of schema(true).split(';').map(s => s.trim()).filter(Boolean)) await sql.query(s);
    await sql.query('ALTER TABLE members ADD COLUMN IF NOT EXISTS best INTEGER DEFAULT 0'); // рекорд в мини-игре (для старых баз)
    await sql.query('ALTER TABLE members ADD COLUMN IF NOT EXISTS wish_at BIGINT DEFAULT 0'); // когда вишлист меняли после жеребьёвки
  })();
  db = {
    async all(s, p = []) { await init(); return (await sql.query(pgText(s), p)).map(fix); },
    async get(s, p = []) { return (await db.all(s, p))[0]; },
    async run(s, p = []) { await db.all(s, p); },
    // несколько запросов «всё или ничего» — для жеребьёвки
    async tx(list) { await init(); await sql.transaction(list.map(([s, p]) => sql.query(pgText(s), p))); },
  };
} else {
  // ---------- Компьютер: файл santa.db ----------
  const { DatabaseSync } = require('node:sqlite');
  const file = new DatabaseSync(path.join(__dirname, 'santa.db'));
  file.exec('PRAGMA foreign_keys = ON;' + schema(false));
  try { file.exec('ALTER TABLE members ADD COLUMN best INTEGER DEFAULT 0'); } catch {} // рекорд в мини-игре: в старой базе колонки ещё нет
  try { file.exec('ALTER TABLE members ADD COLUMN wish_at BIGINT DEFAULT 0'); } catch {} // когда вишлист меняли после жеребьёвки
  const prep = new Map(); // готовые запросы храним, чтобы не разбирать SQL каждый раз
  const st = s => prep.get(s) || prep.set(s, file.prepare(s)).get(s);
  db = {
    async all(s, p = []) { return st(s).all(...p); },
    async get(s, p = []) { return st(s).get(...p); },
    async run(s, p = []) { st(s).run(...p); },
    async tx(list) {
      file.exec('BEGIN');
      try { for (const [s, p] of list) st(s).run(...p); file.exec('COMMIT'); }
      catch (e) { file.exec('ROLLBACK'); throw e; }
    },
  };
}

module.exports = db;
