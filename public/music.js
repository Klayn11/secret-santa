import { tr } from './i18n.js';
const KEY = 'ss-music';
const VOLUME = 0.35;
let ctx = null, gain = null, src = null, buffer = null, bytes = null, playing = false;
let wanted = localStorage.getItem(KEY) !== 'off';

const btn = document.createElement('button');
btn.className = 'music';
btn.type = 'button';
export const paint = () => {
  btn.classList.toggle('off', !wanted);
  btn.setAttribute('aria-pressed', String(wanted));
  btn.setAttribute('aria-label', wanted ? tr('Выключить музыку') : tr('Включить музыку'));
  btn.title = wanted ? tr('Выключить музыку') : tr('Включить музыку');
  btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="6" cy="18" r="3" fill="currentColor"/><circle cx="17" cy="16" r="3" fill="currentColor"/>${wanted ? '' : '<path d="M3 3l18 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'}</svg>`;
};
paint();

const load = fetch('/music.mp3').then(r => r.arrayBuffer()).then(b => (bytes = b)).catch(() => null);

async function start() {
  if (playing || !wanted) return;
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    gain = ctx.createGain();
    gain.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') await ctx.resume();
  if (!buffer) {
    await load;
    if (!bytes) return;
    buffer = await ctx.decodeAudioData(bytes.slice(0));
  }
  if (playing || !wanted) return;
  src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.connect(gain);
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(VOLUME, ctx.currentTime + 2);
  src.start();
  playing = true;
}

function stop() {
  if (!playing) return;
  const s = src, t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(gain.gain.value, t);
  gain.gain.linearRampToValueAtTime(0, t + 0.4);
  s.stop(t + 0.45);
  playing = false; src = null;
}

btn.addEventListener('click', e => {
  e.stopPropagation();
  wanted = !wanted;
  localStorage.setItem(KEY, wanted ? 'on' : 'off');
  paint();
  wanted ? start() : stop();
});

const kick = () => { start(); removeEventListener('pointerdown', kick); removeEventListener('keydown', kick); };
addEventListener('pointerdown', kick);
addEventListener('keydown', kick);

document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  document.hidden ? ctx.suspend() : playing && ctx.resume();
});

export const musicButton = btn;
