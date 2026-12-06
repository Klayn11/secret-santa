// wishboard.js — вишлист в виде доски с карточками-желаниями.
// Каждая карточка: что хочу (текст) + необязательная ссылка на товар + необязательное фото.
// Так Санте не надо гадать «какую именно книгу» — можно просто открыть ссылку или посмотреть фото.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const MAX_ITEMS = 8, MAX_PHOTOS = 4;
const tilt = i => [-1.6, 1.2, -0.6, 1.8, -1.2, 0.8, -1.9, 1.4][i % 8]; // карточки чуть повёрнуты, как приколотые от руки
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'ссылка'; } };

// Фото с телефона весит мегабайты — уменьшаем до 520px по длинной стороне и сжимаем в JPEG (~30–60 КБ)
async function shrink(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 520 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.75);
}

// Просмотр (для Санты): только карточки, без полей ввода
export function wishViewHtml(items, empty) {
  if (!items?.length) return `<div class="wishbox">${esc(empty)}</div>`;
  return `<div class="wboard view">${items.map((it, i) => `
    <div class="wcard" style="--r:${tilt(i)}deg">
      ${it.img ? `<a href="${esc(it.img)}" target="_blank" rel="noopener"><img src="${esc(it.img)}" alt="" loading="lazy"></a>` : ''}
      ${it.t ? `<p>${esc(it.t)}</p>` : ''}
      ${it.url ? `<a class="wlink" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">${esc(host(it.url))} ↗</a>` : ''}
    </div>`).join('')}</div>`;
}

// Редактор: вешаем на пустой <div>, возвращаем get() — текущий список желаний для отправки на сервер
export function mountWishEditor(el, items = []) {
  let list = items.map(it => ({ t: it.t || '', url: it.url || '', img: it.img || '' }));
  if (!list.length) list.push({ t: '', url: '', img: '' }); // сразу одна пустая карточка — понятно, что делать

  const render = () => {
    const photos = list.filter(x => x.img).length;
    el.innerHTML = `<div class="wboard edit">${list.map((it, i) => `
      <div class="wcard" style="--r:${tilt(i)}deg" data-i="${i}">
        <button type="button" class="wdel" data-del="${i}" aria-label="Удалить желание">×</button>
        ${it.img
          ? `<div class="wphoto"><img src="${esc(it.img)}" alt=""><button type="button" class="wunpic" data-unpic="${i}">убрать фото</button></div>`
          : `<label class="wpic ${photos >= MAX_PHOTOS ? 'off' : ''}">＋ фото<input type="file" accept="image/*" data-pic="${i}" ${photos >= MAX_PHOTOS ? 'disabled' : ''} hidden></label>`}
        <textarea data-t="${i}" maxlength="120" rows="2" placeholder="Что хочешь?">${esc(it.t)}</textarea>
        <input data-url="${i}" type="url" maxlength="500" placeholder="Ссылка (необяз.)" value="${esc(it.url)}">
      </div>`).join('')}
      ${list.length < MAX_ITEMS ? `<button type="button" class="wcard wadd" id="wadd">＋<span>Добавить желание</span></button>` : ''}
    </div>`;
  };

  // Печатаем — просто запоминаем, без перерисовки (иначе курсор будет прыгать)
  el.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.t !== undefined) list[t.dataset.t].t = t.value;
    if (t.dataset.url !== undefined) list[t.dataset.url].url = t.value.trim();
  });
  el.addEventListener('change', async e => {
    const i = e.target.dataset.pic, file = e.target.files?.[0];
    if (i === undefined || !file) return;
    try { list[i].img = await shrink(file); } catch { alert('Не получилось открыть это фото'); }
    render();
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'wadd') { list.push({ t: '', url: '', img: '' }); render(); el.querySelector(`[data-t="${list.length - 1}"]`)?.focus(); }
    if (b.dataset.del !== undefined) { list.splice(b.dataset.del, 1); if (!list.length) list.push({ t: '', url: '', img: '' }); render(); }
    if (b.dataset.unpic !== undefined) { list[b.dataset.unpic].img = ''; render(); }
  });
  render();

  return {
    // пустые карточки не отправляем; ссылку без http:// дополняем сами
    get: () => list
      .map(it => ({ ...it, t: it.t.trim(), url: it.url && !/^https?:\/\//i.test(it.url) ? 'https://' + it.url : it.url }))
      .filter(it => it.t || it.url || it.img),
  };
}
