// loader.js — загрузка при переходе между страницами сайта.
// Внизу экрана — полоска в красно-белую полоску, как карамельная трость.
// По ней едут сани Санты с оленями: где край заполненной полоски, там и сани.
const INK = '#2b1a12';

// Олень: тело, шея с головой, рога, четыре ноги (ноги «скачут» за счёт CSS-анимации .leg)
const deer = (x, nose) => `<g transform="translate(${x} 0)">
  <path d="M2 36 l-5 -3" stroke-width="2"/>
  <g class="leg"><path d="M6 42 l-3 13"/></g><g class="leg b"><path d="M11 43 l2 12"/></g>
  <g class="leg b"><path d="M22 43 l-2 12"/></g><g class="leg"><path d="M27 42 l4 12"/></g>
  <ellipse cx="16" cy="38" rx="15" ry="7.5" fill="#8a5a34"/>
  <path d="M26 34 L32 20 L40 22 L36 36Z" fill="#8a5a34"/>
  <path d="M31 21 Q30 12 26 8 M30 15 L25 14 M35 20 Q38 11 44 8 M37 14 L42 15" fill="none" stroke-width="1.8"/>
  <path d="M32 19 Q40 14 46 20 Q46 25 40 25 L35 24Z" fill="#9c6a40"/>
  <circle cx="38" cy="19" r="1.3" fill="${INK}" stroke="none"/>
  <circle cx="46.5" cy="21.5" r="${nose ? 3 : 2}" fill="${nose ? '#d23a2f' : INK}"/>
  <path d="M20 33 Q24 38 31 31" fill="none" stroke="#c9962f" stroke-width="2.5"/>
</g>`;

const sledSvg = `<svg viewBox="0 0 250 66" aria-hidden="true">
<g stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
  <path d="M76 36 Q115 26 150 33 M76 39 Q150 44 200 33" fill="none" stroke-width="1.3"/>
  ${deer(128, false)}${deer(186, true)}
  <path d="M10 40 Q2 22 16 13 Q28 8 33 20 Q37 32 29 41Z" fill="#8a5a34"/>
  <path d="M15 14 Q20 18 27 13" fill="none" stroke-width="1.5"/>
  <rect x="20" y="20" width="9" height="9" fill="#2f5d46" transform="rotate(-12 24 24)"/>
  <path d="M36 44 Q33 26 46 21 Q59 21 61 40Z" fill="#b3322b"/>
  <circle cx="51" cy="17" r="6.5" fill="#f3c9a4"/>
  <path d="M44 18 Q51 34 58 18 Q51 23 44 18Z" fill="#fbf4e3"/>
  <path d="M44 13 Q48 1 62 6 L58 13Z" fill="#b3322b"/>
  <path d="M43 14 H59" stroke="#fbf4e3" stroke-width="4.5"/><path d="M43 14 H59" fill="none" stroke-width="1" transform="translate(0 2.6)"/>
  <circle cx="63" cy="6.5" r="3" fill="#fbf4e3"/>
  <path d="M58 30 Q66 30 70 24" fill="none" stroke="#b3322b" stroke-width="5"/>
  <path d="M6 38 H66 Q74 38 77 28 L82 26 Q83 51 62 53 H14 Q6 53 6 45Z" fill="#b3322b"/>
  <path d="M12 46 H64" stroke="#c9962f" stroke-width="3"/>
  <path d="M20 53 V60 M58 53 V60" />
  <path d="M6 60 H70 Q82 60 83 51" fill="none" stroke="#c9962f" stroke-width="4"/>
  <path d="M6 60 H70 Q82 60 83 51" fill="none" stroke-width="1.2"/>
</g></svg>`;

const el = document.createElement('div');
el.className = 'loader';
el.setAttribute('aria-hidden', 'true');
el.innerHTML = `<div class="track"><div class="sled">${sledSvg}</div><div class="cane"><i></i></div></div>`;
document.body.append(el);

let p = 0, raf = 0, t0 = 0, run = 0;
const set = v => el.style.setProperty('--p', v.toFixed(4));
// Пока страница грузится, полоска плавно ползёт к 90% (не до конца — конец наступает, когда страница готова)
function crawl() { p += (0.9 - p) * 0.03; set(p); raf = requestAnimationFrame(crawl); }

export function start() {
  if (el.classList.contains('on') && !el.classList.contains('done')) return; // уже едем
  run++; cancelAnimationFrame(raf);
  p = 0; set(0); t0 = performance.now();
  el.classList.remove('done'); el.classList.add('on');
  crawl();
}

// Страница готова: дотягиваем полоску до конца, сани уезжают, всё плавно исчезает.
// Показываем загрузку хотя бы ~0,7 с, иначе сани мелькнут и их не разглядеть.
export async function done() {
  if (!el.classList.contains('on') || el.classList.contains('done')) return;
  const me = run, left = 700 - (performance.now() - t0);
  if (left > 0) await new Promise(r => setTimeout(r, left));
  if (me !== run) return; // за это время начался новый переход
  cancelAnimationFrame(raf);
  set(1); el.classList.add('done');
  setTimeout(() => { if (me === run) el.classList.remove('on', 'done'); }, 700);
}
