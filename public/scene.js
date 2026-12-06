// scene.js — весь 3D-мир на three.js. Все объекты собраны из простых фигур
// (конусы, сферы, кубы, торы), поэтому не нужно скачивать 3D-модели.
import * as THREE from 'three';
// Постобработка: картинка сначала рисуется, потом к ней добавляется свечение (Bloom)
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
// «Комната» для отражений: блестящие игрушки и бантики отражают мягкий свет
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
let composer;

let renderer, scene, camera, labelsEl, clickCb = () => {};
const clock = new THREE.Clock();
const tweens = [];
const rand = Math.random;

// ---------- Небольшие помощники ----------
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
const mesh = (geo, m, shadow = true) => { const x = new THREE.Mesh(geo, m); x.castShadow = shadow; x.receiveShadow = true; return x; };
const ease = k => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const back = k => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
// Анимации: tween(длительность, функция(k от 0 до 1), задержка) → Promise, который ждёт конца
const tween = (dur, fn, delay = 0) => new Promise(res => tweens.push({ t: -delay, dur, fn, res }));
// Предсказуемый «случайный» генератор: у всех игроков коробки одинаковые
const seeded = s => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

// ---------- Камера: у каждого экрана своя точка обзора ----------
const MODES = {
  home: { pos: [5, 3, 8.6], target: [0, 2, 0], shift: true },
  lobby: { pos: [-1.2, 3.3, 8.2], target: [-3.0, 1.7, 1.0], shift: true },
  draw: { pos: [-0.8, 5.0, 10.6], target: [-0.8, 1.5, 0.8], shift: false },
};
let mode = 'home';
const camPos = new THREE.Vector3(), camTarget = new THREE.Vector3();
const curPos = new THREE.Vector3(9, 6, 14), curTarget = new THREE.Vector3(0, 2, 0);
const shift = { x: 0, y: 0, tx: 0, ty: 0 };

export function setMode(m) {
  mode = m;
  const c = MODES[m], a = innerWidth / innerHeight;
  camTarget.set(...c.target);
  camPos.set(...c.pos);
  const k = a < 1 ? 1 + (1 - a) * 0.35 : 1; // на узком экране телефона чуть отъезжаем
  camera.fov = a < 1 ? 45 + (1 - a) * 40 : 45; camera.updateProjectionMatrix(); // и расширяем угол обзора
  camPos.sub(camTarget).multiplyScalar(k).add(camTarget);
  const wide = innerWidth > 700;
  shift.tx = c.shift && wide ? -innerWidth * 0.2 : 0;
  shift.ty = c.shift && !wide ? innerHeight * 0.24 : 0;
  if (m !== 'draw') boxesGroup.visible = false; // коробки показывает только сама жеребьёвка
}

// ---------- Текстуры, нарисованные в коде ----------
function canvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 4;
  return t;
}
function starPath(g, x, y, R, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? r : R; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
  g.closePath(); g.fill();
}
// Обёрточная бумага: 6 узоров × разные цвета
const PATTERNS = ['stripes', 'dots', 'stars', 'zigzag', 'plaid', 'snow'];
const WRAPS = [['#c8102e', '#ffffff', '#f2b632'], ['#1f6b4a', '#f2b632', '#c8102e'], ['#2a5d9f', '#ffffff', '#e9e4da'],
  ['#f2b632', '#c8102e', '#1f6b4a'], ['#7b2d8e', '#f2b632', '#ffffff'], ['#f4efe6', '#c8102e', '#c8102e'],
  ['#0f7c7c', '#ffffff', '#f2b632'], ['#d9534f', '#1f6b4a', '#ffffff'], ['#2b1a20', '#f2b632', '#f2b632'], ['#e86a92', '#ffffff', '#f2b632']];
function wrapTex(bg, fg, pattern) {
  return canvasTex(256, (g, s) => {
    g.fillStyle = bg; g.fillRect(0, 0, s, s); g.fillStyle = g.strokeStyle = fg;
    if (pattern === 'stripes') { g.lineWidth = 18; for (let i = -s; i < s * 2; i += 56) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + s, s); g.stroke(); } }
    if (pattern === 'dots') for (let y = 0; y < s; y += 42) for (let x = (y / 42) % 2 * 21; x < s; x += 42) { g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
    if (pattern === 'stars') for (let y = 20; y < s; y += 64) for (let x = (y / 64) % 2 * 32 + 20; x < s; x += 64) starPath(g, x, y, 15, 6);
    if (pattern === 'zigzag') { g.lineWidth = 9; for (let y = 16; y < s; y += 48) { g.beginPath(); for (let x = 0; x <= s; x += 32) g.lineTo(x, y + (x / 32 % 2 ? 14 : -14)); g.stroke(); } }
    if (pattern === 'plaid') { g.globalAlpha = 0.35; for (let i = 0; i < s; i += 64) { g.fillRect(i, 0, 22, s); g.fillRect(0, i, s, 22); } g.globalAlpha = 1; g.fillRect(0, 30, s, 4); g.fillRect(30, 0, 4, s); }
    if (pattern === 'snow') { g.lineWidth = 3; for (let y = 32; y < s; y += 64) for (let x = (y / 64) % 2 * 32 + 32; x < s; x += 64) for (let a = 0; a < 3; a++) { g.beginPath(); g.moveTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14); g.lineTo(x - Math.cos(a) * 14, y - Math.sin(a) * 14); g.stroke(); } }
  }, 1.4);
}

// ---------- Мир: небо, снег, ёлки ----------
function buildWorld() {
  scene.background = canvasTex(64, (g, s) => {
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#03100d'); gr.addColorStop(0.6, '#0c3027'); gr.addColorStop(1, '#1d4d3e');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  scene.fog = new THREE.Fog('#123a30', 16, 42);

  scene.add(new THREE.HemisphereLight('#bfd9ff', '#2a4a3a', 0.9));
  const moon = new THREE.DirectionalLight('#dfe9ff', 1.6);
  moon.position.set(-6, 12, 8); moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024); Object.assign(moon.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
  scene.add(moon);
  const warm = new THREE.PointLight('#ffb35c', 14, 9, 1.6); warm.position.set(0, 2.2, 2.2); scene.add(warm);

  const ground = mesh(new THREE.CircleGeometry(45, 64), mat('#c9d4dd', { roughness: 1 }), false);
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  for (let i = 0; i < 26; i++) { // сугробы
    const b = mesh(new THREE.SphereGeometry(1, 16, 10), mat('#f4f8fb', { roughness: 1 }), false);
    const a = rand() * Math.PI * 2, r = 6 + rand() * 14;
    b.position.set(Math.cos(a) * r, -0.15, -Math.abs(Math.sin(a)) * r - 2); b.scale.set(1 + rand() * 2, 0.35 + rand() * 0.3, 1 + rand() * 2); scene.add(b);
  }
  // звёзды на небе
  const sp = []; for (let i = 0; i < 600; i++) { const a = rand() * Math.PI * 2, e = 0.15 + rand() * 1.2; sp.push(Math.cos(a) * 38 * Math.cos(e), 38 * Math.sin(e), Math.sin(a) * 38 * Math.cos(e)); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 0.12, fog: false })));
  const moonMat = new THREE.MeshBasicMaterial({ fog: false }); moonMat.color.setRGB(3, 2.8, 2.3); // ярче 1 → светится через Bloom
  const m = mesh(new THREE.SphereGeometry(1.6, 24, 16), moonMat, false);
  m.position.set(-14, 16, -26); scene.add(m);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(128, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, '#fff3d0aa'); gr.addColorStop(1, '#fff3d000');
    g.fillStyle = gr; g.fillRect(0, 0, s, s); }), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  halo.position.copy(m.position); halo.scale.setScalar(12); scene.add(halo);

  scene.add(makeTree(true));
  buildCozy();
  for (let i = 0; i < 16; i++) {
    const t = makeTree(false), a = (i / 16) * Math.PI * 2 + rand() * 0.3, r = 9 + rand() * 9;
    t.position.set(Math.cos(a) * r, 0, -Math.abs(Math.sin(a)) * r - 3); t.scale.setScalar(0.7 + rand() * 0.9); scene.add(t);
  }
  buildSnow();
}

const twinkle = [];
let star;
function makeTree(main) {
  const g = new THREE.Group();
  const trunk = mesh(new THREE.CylinderGeometry(0.25, 0.32, 0.8, 10), mat('#5b3a24'));
  trunk.position.y = 0.4; g.add(trunk);
  const tiers = [];
  for (let i = 0; i < 4; i++) {
    const R = 1.9 - i * 0.42, h = 1.55, y = 1.2 + i * 0.85;
    const c = mesh(new THREE.ConeGeometry(R, h, main ? 12 : 8), mat(i % 2 ? '#175a3a' : '#1d6b45', { flatShading: true, roughness: 0.85 }));
    c.position.y = y; g.add(c); tiers.push({ R, h, y });
    // снежная шапка на ярусе
    const s = mesh(new THREE.ConeGeometry(R * 0.55, h * 0.3, main ? 12 : 8), mat('#f4f8fb', { flatShading: true, roughness: 1 }), false);
    s.position.y = y + h * 0.36; g.add(s);
  }
  if (!main) return g;
  const colors = ['#c8102e', '#f2b632', '#d9dde3', '#2a5d9f', '#7b2d8e'];
  for (let i = 0; i < 40; i++) { // стеклянные игрушки на поверхности конусов
    const tr = tiers[i % 4], t = 0.12 + rand() * 0.6, a = rand() * Math.PI * 2, r = tr.R * (1 - t) + 0.06;
    const o = mesh(new THREE.SphereGeometry(0.1, 16, 12), mat(colors[i % colors.length], { metalness: 0.9, roughness: 0.12 }));
    o.position.set(Math.cos(a) * r, tr.y - tr.h / 2 + t * tr.h, Math.sin(a) * r); g.add(o);
  }
  addGarland(g, tiers);
  const shape = new THREE.Shape(); // звезда на верхушке
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? 0.14 : 0.34; i ? shape.lineTo(Math.cos(a) * d, Math.sin(a) * d) : shape.moveTo(Math.cos(a) * d, Math.sin(a) * d); }
  star = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }),
    mat('#f2b632', { metalness: 0.8, roughness: 0.25, emissive: '#f2a000', emissiveIntensity: 2.2 }));
  star.geometry.center(); star.position.y = 4.55; g.add(star);
  return g;
}

// Гирлянда: провод по спирали вокруг ёлки и цветные лампочки на нём
function addGarland(g, tiers) {
  const radiusAt = y => Math.max(0, ...tiers.map(t => { const k = (y - (t.y - t.h / 2)) / t.h; return k >= 0 && k <= 1 ? t.R * (1 - k) : 0; }));
  const bulbColors = ['#ffb340', '#ff3b4f', '#3bd16f', '#4aa8ff'];
  const mats = bulbColors.map(c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 3 }));
  twinkle.push(...mats);
  const wire = mat('#1a2a20', { roughness: 0.5 });
  for (let s = 0; s < 2; s++) {
    const pts = [];
    for (let i = 0; i <= 160; i++) {
      const k = i / 160, y = 0.75 + k * 3.3, a = k * Math.PI * 2 * 4.5 + s * Math.PI;
      const r = radiusAt(y - 0.12) * 0.92 + 0.05; // чуть «провисает» между ярусами
      pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    g.add(mesh(new THREE.TubeGeometry(curve, 300, 0.012, 5), wire, false));
    for (let i = 0; i < 46; i++) {
      const b = mesh(new THREE.SphereGeometry(0.045, 10, 8), mats[(i + s) % mats.length], false);
      b.position.copy(curve.getPointAt((i + 0.5) / 46)); b.scale.y = 1.4; g.add(b);
    }
  }
}

// Уютные детали: домик с тёплыми окнами, фонари, скамейка
function buildCozy() {
  const wood = canvasTex(256, (g, s) => {
    g.fillStyle = '#6b4329'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 32) { // брёвна
      const gr = g.createLinearGradient(0, y, 0, y + 32); gr.addColorStop(0, '#8a5a38'); gr.addColorStop(0.5, '#6e452b'); gr.addColorStop(1, '#3e2617');
      g.fillStyle = gr; g.fillRect(0, y, s, 31);
    }
  }, 2);
  const woodMat = mat('#ffffff', { map: wood, roughness: 0.85 }), snowMat = mat('#f2f6fa', { roughness: 1 });
  const house = new THREE.Group(); house.position.set(-7.2, 0, -5.5); house.rotation.y = 0.55; scene.add(house);
  const add = (geo, m, x, y, z, parent = house) => { const o = mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  add(new THREE.BoxGeometry(4, 2.4, 3), woodMat, 0, 1.2, 0);
  const tri = new THREE.Shape(); tri.moveTo(-2, 0); tri.lineTo(2, 0); tri.lineTo(0, 1.45); tri.lineTo(-2, 0);
  for (const z of [-1.5, 1.5]) add(new THREE.ExtrudeGeometry(tri, { depth: 0.05, bevelEnabled: false }), woodMat, 0, 2.4, z - 0.025);
  const slope = Math.atan2(1.45, 2), len = 2.3 / Math.cos(slope);
  for (const s of [-1, 1]) {
    const roof = add(new THREE.BoxGeometry(len, 0.14, 3.6), mat('#5a2a22', { roughness: 0.8 }), s * 1.1, 3.15, 0); roof.rotation.z = -s * slope;
    const cap = add(new THREE.BoxGeometry(len, 0.12, 3.7), snowMat, s * 1.1 - s * Math.sin(slope) * 0.12, 3.15 + Math.cos(slope) * 0.12, 0); cap.rotation.z = -s * slope;
  }
  add(new THREE.BoxGeometry(0.5, 1.3, 0.5), mat('#77706a', { roughness: 0.95 }), 1.0, 3.7, 0.6);
  add(new THREE.BoxGeometry(0.6, 0.12, 0.6), snowMat, 1.0, 4.4, 0.6);
  const glass = new THREE.MeshStandardMaterial({ color: '#ffcf7a', emissive: '#ffa236', emissiveIntensity: 2.6 });
  const frame = mat('#2b1a10');
  for (const x of [-1.25, 1.25]) {
    add(new THREE.BoxGeometry(0.95, 0.85, 0.08), frame, x, 1.35, 1.5);
    add(new THREE.PlaneGeometry(0.8, 0.7), glass, x, 1.35, 1.545);
    add(new THREE.BoxGeometry(0.05, 0.7, 0.03), frame, x, 1.35, 1.56); add(new THREE.BoxGeometry(0.8, 0.05, 0.03), frame, x, 1.35, 1.56);
    add(new THREE.BoxGeometry(1.05, 0.1, 0.22), snowMat, x, 0.9, 1.6); // снег на подоконнике
  }
  add(new THREE.BoxGeometry(0.85, 1.6, 0.06), mat('#4a2c1a'), 0, 0.8, 1.52);
  add(new THREE.SphereGeometry(0.05, 10, 8), mat('#f2b632', { metalness: 1, roughness: 0.2 }), 0.28, 0.8, 1.57);
  const wreath = add(new THREE.TorusGeometry(0.22, 0.07, 10, 24), mat('#1d6b45', { roughness: 0.9 }), 0, 1.25, 1.58);
  add(new THREE.SphereGeometry(0.06, 10, 8), mat('#c8102e'), 0, 1.03, 1.62);
  const win = new THREE.PointLight('#ffad4a', 6, 7, 1.5); win.position.set(0, 1.4, 2.4); house.add(win);
  wreath.castShadow = false;

  // фонари вдоль дорожки
  const metal = mat('#1c1c1f', { metalness: 0.7, roughness: 0.4 });
  const lampGlass = new THREE.MeshStandardMaterial({ color: '#ffe2a8', emissive: '#ffc062', emissiveIntensity: 3 });
  [[-5.6, 2.2], [5.6, 2.2], [-4.6, -3.2], [4.6, -3.2]].forEach(([x, z], i) => {
    const p = new THREE.Group(); p.position.set(x, 0, z); scene.add(p);
    add(new THREE.CylinderGeometry(0.06, 0.09, 2.3, 10), metal, 0, 1.15, 0, p);
    add(new THREE.BoxGeometry(0.3, 0.38, 0.3), lampGlass, 0, 2.45, 0, p);
    add(new THREE.ConeGeometry(0.28, 0.22, 4), metal, 0, 2.75, 0, p).rotation.y = Math.PI / 4;
    add(new THREE.ConeGeometry(0.2, 0.12, 4), snowMat, 0, 2.86, 0, p).rotation.y = Math.PI / 4;
    if (i < 2) { const l = new THREE.PointLight('#ffc062', 4, 6, 1.6); l.position.set(0, 2.4, 0); p.add(l); }
  });

  // скамейка со снегом
  const bench = new THREE.Group(); bench.position.set(4.4, 0, -1.2); bench.rotation.y = -0.9; scene.add(bench);
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(1.6, 0.05, 0.14), woodMat, 0, 0.5, -0.18 + i * 0.18, bench);
  for (let i = 0; i < 2; i++) add(new THREE.BoxGeometry(1.6, 0.14, 0.05), woodMat, 0, 0.75 + i * 0.18, -0.3, bench);
  for (const x of [-0.7, 0.7]) add(new THREE.BoxGeometry(0.06, 0.5, 0.5), metal, x, 0.25, -0.05, bench);
  add(new THREE.BoxGeometry(1.55, 0.06, 0.45), snowMat, 0, 0.55, 0, bench);
}

let snow;
function buildSnow() {
  const n = 1500, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { p[i * 3] = (rand() - 0.5) * 34; p[i * 3 + 1] = rand() * 15; p[i * 3 + 2] = (rand() - 0.5) * 26; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const dot = canvasTex(32, (c, s) => { const gr = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#fff0'); c.fillStyle = gr; c.fillRect(0, 0, s, s); });
  snow = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.11, map: dot, transparent: true, depthWrite: false }));
  scene.add(snow);
}

// ---------- Шапка Санты (перевёрнута, как миска) и листочки ----------
const HAT = new THREE.Vector3(-3.3, 0, 1.0);
let hatGroup, hat;
const HAT_SIZE = 0.6; // шапка поменьше, чтобы не спорила с ёлкой
const hatTop = () => new THREE.Vector3(HAT.x, (hat.position.y + 0.72) * HAT_SIZE, HAT.z);
function buildHat() {
  hatGroup = new THREE.Group(); hatGroup.position.copy(HAT); hatGroup.scale.setScalar(HAT_SIZE); scene.add(hatGroup);
  hat = new THREE.Group(); hat.position.y = 1.0; hatGroup.add(hat);
  const geo = new THREE.ConeGeometry(0.72, 1.5, 40, 12, true);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const t = (pos.getY(i) + 0.75) / 1.5; pos.setX(i, pos.getX(i) + 0.38 * t * t); } // изгиб кончика
  geo.rotateX(Math.PI); geo.computeVertexNormals();
  hat.add(mesh(geo, mat('#c8102e', { roughness: 0.95, side: THREE.DoubleSide })));
  const inside = mesh(new THREE.CircleGeometry(0.66, 32), mat('#4a0612', { roughness: 1 }), false);
  inside.rotation.x = -Math.PI / 2; inside.position.y = 0.6; hat.add(inside);
  const brim = mesh(new THREE.TorusGeometry(0.74, 0.17, 16, 48), mat('#f7f3ee', { roughness: 1 }));
  brim.rotation.x = Math.PI / 2; brim.position.y = 0.75; hat.add(brim);
  const pom = mesh(new THREE.SphereGeometry(0.2, 20, 14), mat('#f7f3ee', { roughness: 1 }));
  pom.position.set(0.38, -0.78, 0); hat.add(pom); hat.userData.pom = pom;
  const glow = new THREE.PointLight('#ffcf6a', 1.5, 2.5); glow.position.y = 1.0; hat.add(glow);
}

const slips = [];
const paperTex = () => canvasTex(128, (g, s) => {
  g.fillStyle = '#fbf6ec'; g.fillRect(0, 0, s, s);
  g.strokeStyle = '#d9cdb8'; g.lineWidth = 3; g.beginPath(); g.moveTo(s / 2, 0); g.lineTo(s / 2, s); g.stroke();
  g.fillStyle = '#c8102e'; g.beginPath(); g.arc(s / 2, s / 2, 22, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', s / 2, s / 2 + 2);
});
let slipMat;
function addSlip() {
  slipMat ||= mat('#ffffff', { map: paperTex(), roughness: 0.9 });
  const m = mesh(new THREE.BoxGeometry(0.38, 0.012, 0.26), slipMat);
  const s = { mesh: m, r: 0.55 + rand() * 0.75, sp: 0.6 + rand() * 1.2, ph: rand() * 6.28, hy: 0.6 + rand() * 0.9, orbit: true, spin: new THREE.Vector3(rand(), rand(), rand()).multiplyScalar(3) };
  m.scale.setScalar(0.001); scene.add(m); slips.push(s);
  tween(0.5, k => m.scale.setScalar(Math.max(0.001, back(k))));
}
// Листочки кружатся над шапкой — их столько же, сколько людей в комнате
export function setSlips(n) {
  while (slips.length < n) addSlip();
  while (slips.length > n) { const s = slips.pop(); scene.remove(s.mesh); }
}
function orbitPos(s, t, out) {
  const a = t * s.sp + s.ph, c = hatTop();
  return out.set(c.x + Math.cos(a) * s.r, c.y + s.hy + Math.sin(a * 1.7 + s.ph) * 0.35, c.z + Math.sin(a) * s.r);
}

// ---------- Коробки под ёлкой ----------
const boxesGroup = new THREE.Group();
let boxes = [];
function boxSlots(n) {
  const out = [], rings = [2.2, 3.0, 3.8, 4.6, 5.4];
  let left = n;
  for (const r of rings) {
    if (!left) break;
    const span = (180 * Math.PI) / 180, cap = Math.floor((span * r) / 1.05), k = Math.min(cap, left);
    for (let j = 0; j < k; j++) { const a = -span / 2 + (span * (j + 0.5)) / k; out.push(new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r)); }
    left -= k;
  }
  return out;
}
function makeBox(i, at) {
  const R = seeded(i * 7919 + 13), [bg, fg, rb] = WRAPS[i % WRAPS.length], pat = PATTERNS[(i * 5 + 2) % PATTERNS.length];
  const w = 0.6 + R() * 0.28, h = 0.42 + R() * 0.32, d = w * (0.8 + R() * 0.3);
  const wrap = mat('#ffffff', { map: wrapTex(bg, fg, pat), roughness: 0.55 });
  const ribbon = mat(rb, { metalness: 0.5, roughness: 0.3 });
  const g = new THREE.Group(); g.position.copy(at); g.rotation.y = (R() - 0.5) * 0.8;
  const body = mesh(new THREE.BoxGeometry(w, h, d), wrap); body.position.y = h / 2; g.add(body);
  for (const [x, z] of [[0.09, d + 0.01], [w + 0.01, 0.09]]) { const b = mesh(new THREE.BoxGeometry(x, h + 0.004, z), ribbon); b.position.y = h / 2; g.add(b); }
  const lid = new THREE.Group(); lid.position.y = h; g.add(lid);
  const lm = mesh(new THREE.BoxGeometry(w + 0.06, 0.13, d + 0.06), wrap); lm.position.y = 0.065; lid.add(lm);
  for (const [x, z] of [[0.1, d + 0.075], [w + 0.075, 0.1]]) { const b = mesh(new THREE.BoxGeometry(x, 0.135, z), ribbon); b.position.y = 0.065; lid.add(b); }
  for (const s of [-1, 1]) { // бантик из двух петель
    const loop = mesh(new THREE.TorusGeometry(0.1, 0.032, 10, 24), ribbon);
    loop.position.set(s * 0.09, 0.2, 0); loop.rotation.set(0, Math.PI / 2, s * 0.6); loop.scale.set(1, 1, 0.6); lid.add(loop);
  }
  const knot = mesh(new THREE.SphereGeometry(0.05, 12, 8), ribbon); knot.position.y = 0.16; lid.add(knot);
  g.traverse(o => { if (o.isMesh) o.userData.box = i; });
  g.userData = { i, lid, h, opened: false, hover: 0 };
  return g;
}
function buildBoxes(n) {
  boxesGroup.clear(); boxes = [];
  boxSlots(n).forEach((p, i) => { const b = makeBox(i, p); boxes.push(b); boxesGroup.add(b); });
}
export function showBoxes(n) {
  setSlips(0); buildBoxes(n); boxesGroup.visible = true;
  boxes.forEach(b => b.scale.setScalar(1));
}

// Главная анимация: листочки падают в шапку → шапка трясётся → листочки вылетают и становятся коробками
export async function playDraw(n) {
  setSlips(n); buildBoxes(n); boxesGroup.visible = true;
  boxes.forEach(b => b.scale.setScalar(0.001));
  await new Promise(r => setTimeout(r, 900)); // даём камере доехать
  const tmp = new THREE.Vector3();
  await Promise.all(slips.map((s, i) => {
    s.orbit = false; const from = s.mesh.position.clone();
    return tween(1.1, k => {
      const e = ease(k), top = hatTop(), a = k * 6 + s.ph;
      tmp.lerpVectors(from, top, e); tmp.x += Math.cos(a) * (1 - e) * 0.4; tmp.z += Math.sin(a) * (1 - e) * 0.4;
      s.mesh.position.copy(tmp); s.mesh.scale.setScalar(1 - e * 0.5);
      if (k === 1) s.mesh.visible = false;
    }, i * 0.08);
  }));
  const pom = hat.userData.pom;
  await tween(1.7, k => { // перемешка
    const env = Math.sin(k * Math.PI);
    hat.rotation.z = Math.sin(k * 40) * 0.22 * env; hat.rotation.x = Math.cos(k * 33) * 0.12 * env;
    hat.position.y = 1.0 + Math.abs(Math.sin(k * 20)) * 0.25 * env;
    pom.position.y = -0.78 + Math.sin(k * 50) * 0.08 * env;
    if (k > 0.1 && k < 0.9 && rand() < 0.5) burst(hatTop(), 2, '#ffd36e', 1.4);
  });
  hat.rotation.set(0, 0, 0); hat.position.y = 1.0;
  await Promise.all(slips.map((s, i) => {
    const target = boxes[i].position, from = hatTop(), b = boxes[i];
    return tween(0.95, k => {
      const e = ease(k);
      s.mesh.visible = k < 1; s.mesh.scale.setScalar(0.5 + e * 0.5);
      s.mesh.position.lerpVectors(from, target, e); s.mesh.position.y += Math.sin(k * Math.PI) * 2.4 + 0.3 * (1 - e);
      s.mesh.rotation.set(k * 9, k * 6, k * 4);
      if (k === 1) { burst(target.clone().setY(0.4), 14, '#ffffff', 1.2); tween(0.55, q => b.scale.setScalar(Math.max(0.001, back(q)))); }
    }, i * 0.14);
  }));
  setSlips(0);
  await new Promise(r => setTimeout(r, 600));
}

const picks = new Map();
export function setPicks(list) {
  picks.clear();
  for (const p of list) {
    picks.set(p.box, p);
    const b = boxes[p.box];
    if (b && !b.userData.opened) openLid(b, false);
  }
  labelsEl.innerHTML = '';
  for (const [i, p] of picks) {
    const el = document.createElement('div');
    el.className = 'lbl' + (p.mine ? ' mine' : ''); el.textContent = p.mine ? 'Твоя' : p.name; el.dataset.box = i;
    labelsEl.append(el);
  }
}
function openLid(b, big) {
  b.userData.opened = true;
  const lid = b.userData.lid, y0 = lid.position.y;
  return tween(big ? 1.1 : 0.6, k => {
    const e = ease(k);
    lid.position.y = y0 + e * (big ? 1.4 : 0.35); lid.position.x = e * (big ? 0.6 : 0.35);
    lid.rotation.z = -e * (big ? 1.2 : 0.7); lid.rotation.x = e * (big ? 0.5 : 0.1);
  });
}
export async function openBox(i) {
  const b = boxes[i]; if (!b) return;
  const top = b.position.clone().setY(b.userData.h + 0.2);
  await tween(0.45, k => { b.rotation.z = Math.sin(k * 30) * 0.07 * (1 - k); b.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.12); });
  const beam = mesh(new THREE.CylinderGeometry(0.25, 0.45, 3, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffd36e', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), false);
  beam.position.copy(top).setY(top.y + 1.4); scene.add(beam);
  burst(top, 60, '#ffd36e', 2.6); burst(top, 30, '#ffffff', 2);
  tween(1.6, k => { beam.material.opacity = Math.sin(k * Math.PI) * 0.45; if (k === 1) scene.remove(beam); });
  await openLid(b, true);
}

// ---------- Искры (для перемешки, приземления и открытия) ----------
const SPARKS = 800;
const sparkPos = new Float32Array(SPARKS * 3), sparkCol = new Float32Array(SPARKS * 3), sparkData = [];
let sparkPts, sparkIdx = 0;
function buildSparks(target) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3)); g.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
  sparkPts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: snow.material.map }));
  sparkPts.frustumCulled = false;
  for (let i = 0; i < SPARKS; i++) { sparkData.push({ v: new THREE.Vector3(), life: 0, c: new THREE.Color() }); sparkPos[i * 3 + 1] = -99; }
  target.add(sparkPts);
}
function burst(at, n, color, speed) {
  for (let j = 0; j < n; j++) {
    const i = sparkIdx = (sparkIdx + 1) % SPARKS, d = sparkData[i];
    d.life = 1; d.c.set(color); d.v.set(rand() - 0.5, rand() * 0.9 + 0.2, rand() - 0.5).normalize().multiplyScalar(speed * (0.4 + rand() * 0.6));
    sparkPos.set([at.x, at.y, at.z], i * 3);
  }
}
function updateSparks(dt) {
  for (let i = 0; i < SPARKS; i++) {
    const d = sparkData[i]; if (d.life <= 0) continue;
    d.life -= dt * 0.9; d.v.y -= dt * 2.2;
    sparkPos[i * 3] += d.v.x * dt; sparkPos[i * 3 + 1] += d.v.y * dt; sparkPos[i * 3 + 2] += d.v.z * dt;
    const l = Math.max(d.life, 0); sparkCol.set([d.c.r * l, d.c.g * l, d.c.b * l], i * 3);
    if (d.life <= 0) sparkPos[i * 3 + 1] = -99;
  }
  sparkPts.geometry.attributes.position.needsUpdate = true; sparkPts.geometry.attributes.color.needsUpdate = true;
}

// ---------- Санта на санях с оленями: пролетает при каждом переходе ----------
let sR, sScene, sCam, sleigh, deer = [], flyT = -1, trail = [];
function buildSleigh(canvas) {
  sR = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  sR.setPixelRatio(Math.min(devicePixelRatio, 2)); sR.toneMapping = THREE.ACESFilmicToneMapping;
  sScene = new THREE.Scene(); sCam = new THREE.PerspectiveCamera(40, 1, 0.1, 100); sCam.position.z = 12;
  sScene.add(new THREE.HemisphereLight('#ffffff', '#405060', 1.6));
  const d = new THREE.DirectionalLight('#fff4e0', 2.2); d.position.set(3, 5, 6); sScene.add(d);
  sleigh = new THREE.Group(); sScene.add(sleigh);
  const red = mat('#c8102e', { metalness: 0.3, roughness: 0.4 }), gold = mat('#f2b632', { metalness: 0.85, roughness: 0.25 });
  const s = new THREE.Shape();
  s.moveTo(-1, 0.15); s.lineTo(0.6, 0.15); s.quadraticCurveTo(1.1, 0.15, 1.05, 0.7); s.quadraticCurveTo(1.0, 0.95, 0.8, 0.85);
  s.lineTo(0.55, 0.5); s.lineTo(-0.55, 0.5); s.lineTo(-0.75, 0.95); s.quadraticCurveTo(-1.0, 1.0, -1.0, 0.7); s.lineTo(-1, 0.15);
  const body = new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 });
  body.translate(0, 0, -0.4); sleigh.add(new THREE.Mesh(body, red));
  for (const z of [-0.42, 0.42]) {
    const c = new THREE.CatmullRomCurve3([[-1.15, -0.15], [0.8, -0.15], [1.25, 0.05], [1.3, 0.38], [1.08, 0.48]].map(([x, y]) => new THREE.Vector3(x, y, z)));
    sleigh.add(new THREE.Mesh(new THREE.TubeGeometry(c, 40, 0.04, 8), gold));
    for (const x of [-0.6, 0.35]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.32), gold); st.position.set(x, 0, z); sleigh.add(st); }
  }
  // Санта
  const santa = new THREE.Group(); santa.position.set(-0.15, 0.45, 0); sleigh.add(santa);
  const add = (g, m, x, y, z = 0, sc) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); if (sc) o.scale.set(...sc); santa.add(o); return o; };
  const white = mat('#f8f5f0', { roughness: 1 }), skin = mat('#f1c4a0');
  add(new THREE.CylinderGeometry(0.28, 0.36, 0.62, 20), red, 0, 0.3);
  add(new THREE.CylinderGeometry(0.37, 0.37, 0.08, 20), mat('#1c1416'), 0, 0.12);
  add(new THREE.SphereGeometry(0.2, 20, 14), skin, 0.02, 0.8);
  add(new THREE.SphereGeometry(0.2, 20, 14), white, 0.1, 0.68, 0, [0.9, 1.15, 1]);
  add(new THREE.SphereGeometry(0.05, 10, 8), mat('#e98a7a'), 0.21, 0.8);
  const hatS = add(new THREE.ConeGeometry(0.19, 0.42, 20), red, -0.05, 1.1); hatS.rotation.z = 0.5;
  add(new THREE.TorusGeometry(0.17, 0.055, 10, 24), white, 0, 0.95).rotation.x = Math.PI / 2;
  add(new THREE.SphereGeometry(0.07, 10, 8), white, -0.25, 1.22);
  for (const z of [-0.22, 0.22]) { const arm = add(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 10), red, 0.28, 0.4, z); arm.rotation.z = -1.1; }
  // мешок с подарками
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), mat('#8b5a2b', { roughness: 1 })); sack.position.set(-0.72, 0.85, 0); sack.scale.set(1, 1.1, 1); sleigh.add(sack);
  ['#2a5d9f', '#1f6b4a', '#f2b632'].forEach((c, i) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), mat(c)); b.position.set(-0.85 + i * 0.16, 1.25 + (i % 2) * 0.08, (i - 1) * 0.15); b.rotation.set(i, i * 0.7, 0.3); sleigh.add(b); });
  // олени
  [[2.0, -0.3], [2.0, 0.3], [3.1, -0.3], [3.1, 0.3]].forEach(([x, z], i) => {
    const d = makeDeer(i >= 2 && z > 0); d.position.set(x, 0.55, z); sleigh.add(d); deer.push(d);
    const pts = [new THREE.Vector3(1.0, 0.75, z * 0.6), new THREE.Vector3(x + 0.45, 1.0, z)];
    sleigh.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#f2b632' })));
  });
  sleigh.scale.setScalar(0.62);
  // хвост из искр
  for (let i = 0; i < 160; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: i % 3 ? '#ffd36e' : '#ffffff', transparent: true }));
    m.visible = false; sScene.add(m); trail.push({ m, life: 0, v: new THREE.Vector3() });
  }
}
function makeDeer(rudolph) {
  const g = new THREE.Group(), fur = mat('#8a5a34', { roughness: 0.9 }), light = mat('#c9a27a'), horn = mat('#e8dcc4');
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.5, 6, 12), fur); body.rotation.z = Math.PI / 2; g.add(body);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.38, 10), fur); neck.position.set(0.36, 0.2, 0); neck.rotation.z = -0.6; g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), fur); head.position.set(0.5, 0.42, 0); g.add(head);
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), light); snout.position.set(0.62, 0.38, 0); snout.scale.set(1.4, 0.9, 0.9); g.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(rudolph ? 0.055 : 0.03, 10, 8),
    rudolph ? new THREE.MeshStandardMaterial({ color: '#ff2030', emissive: '#ff0018', emissiveIntensity: 3 }) : mat('#1c1416'));
  nose.position.set(0.73, 0.4, 0); g.add(nose);
  for (const z of [-0.07, 0.07]) {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.3, 6), horn); a.position.set(0.46, 0.66, z); a.rotation.set(z * 4, 0, 0.3); g.add(a);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.16, 6), horn); b.position.set(0.53, 0.68, z * 1.6); b.rotation.set(z * 6, 0, -0.6); g.add(b);
  }
  const legs = [];
  for (const [x, z] of [[0.24, -0.09], [0.24, 0.09], [-0.24, -0.09], [-0.24, 0.09]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, -0.08, z); g.add(pivot);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.42, 8), fur); leg.position.y = -0.21; pivot.add(leg);
    legs.push(pivot);
  }
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mat('#f8f5f0')); tail.position.set(-0.45, 0.1, 0); g.add(tail);
  g.userData.legs = legs;
  return g;
}
export function flyby() { if (flyT < 0) flyT = 0; }
function updateSleigh(dt) {
  const alive = trail.some(p => p.life > 0);
  if (flyT < 0 && !alive) return;
  const w = innerWidth, h = innerHeight;
  if (sR.domElement.width !== Math.floor(w * sR.getPixelRatio())) { sR.setSize(w, h, false); sCam.aspect = w / h; sCam.updateProjectionMatrix(); }
  const halfH = Math.tan((20 * Math.PI) / 180) * 12, halfW = halfH * sCam.aspect;
  if (flyT >= 0) {
    flyT += dt;
    const k = flyT / 1.9, x = -halfW - 2.5 + k * (halfW * 2 + 5), y = -halfH * 0.55 + k * halfH * 1.2 + Math.sin(k * Math.PI) * halfH * 0.35;
    sleigh.position.set(x, y + Math.sin(flyT * 9) * 0.06, 0);
    sleigh.rotation.set(0.15, -0.45, 0.12 + Math.cos(k * Math.PI) * 0.1);
    sleigh.scale.setScalar(Math.min(0.62, halfW * 0.14));
    deer.forEach((d, i) => {
      d.position.y = 0.55 + Math.sin(flyT * 14 + i) * 0.06;
      d.userData.legs.forEach((l, j) => (l.rotation.z = Math.sin(flyT * 16 + i + (j < 2 ? 0 : Math.PI)) * 0.7));
    });
    for (let n = 0; n < 3; n++) { // новые искры позади саней
      const p = trail.find(t => t.life <= 0); if (!p) break;
      p.life = 1; p.m.visible = true;
      p.m.position.copy(sleigh.position).add(new THREE.Vector3(-0.7 + (rand() - 0.5) * 0.3, (rand() - 0.5) * 0.3, 0));
      p.v.set(-0.4 - rand() * 0.5, -0.2 - rand() * 0.4, 0);
    }
    if (k >= 1) flyT = -1;
  }
  sleigh.visible = flyT >= 0;
  for (const p of trail) if (p.life > 0) {
    p.life -= dt * 1.1; p.m.position.addScaledVector(p.v, dt); p.m.material.opacity = Math.max(p.life, 0); p.m.scale.setScalar(0.4 + p.life);
    if (p.life <= 0) p.m.visible = false;
  }
  sR.render(sScene, sCam);
  if (flyT < 0 && !trail.some(p => p.life > 0)) sR.clear();
}

// ---------- Клики по коробкам ----------
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
let hovered = -1, downAt = null;
function boxAt(e) {
  if (mode !== 'draw' || !boxes.length) return -1;
  ptr.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObjects(boxes, true)[0];
  return hit ? hit.object.userData.box : -1;
}
export function onBoxClick(cb) { clickCb = cb; }

// ---------- Запуск и главный цикл ----------
export function init(canvas, sleighCanvas, labels) {
  labelsEl = labels;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 120);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35; // ночь: отражения мягкие, не как днём
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.4, 1.4)); // сила, радиус, порог яркости
  composer.addPass(new OutputPass());
  buildWorld(); buildHat(); buildSparks(scene);
  boxesGroup.visible = false; scene.add(boxesGroup);
  buildSleigh(sleighCanvas);
  setMode('home');

  canvas.addEventListener('pointerdown', e => (downAt = [e.clientX, e.clientY]));
  canvas.addEventListener('pointerup', e => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 10) return;
    const i = boxAt(e); if (i >= 0) clickCb(i);
  });
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { hovered = boxAt(e); canvas.style.cursor = hovered >= 0 ? 'pointer' : ''; } });
}

// 3D работает только в жеребьёвке: на 2D-экранах отрисовка выключена, чтобы не грузить телефон
let active = false;
export function setActive(on) {
  if (on === active) return;
  active = on;
  if (on) clock.getDelta(); // сбрасываем таймер, чтобы после паузы ничего не «прыгнуло»
  renderer.setAnimationLoop(on ? tick : null);
}

const tmpV = new THREE.Vector3();
function tick() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  const w = innerWidth, h = innerHeight;
  if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); setMode(mode); }

  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i]; tw.t += dt; if (tw.t < 0) continue;
    const k = Math.min(tw.t / tw.dur, 1); tw.fn(k);
    if (k >= 1) { tweens.splice(i, 1); tw.res(); }
  }
  // плавный полёт камеры к точке текущего экрана
  const f = 1 - Math.exp(-dt * 2.2);
  curPos.lerp(camPos, f); curTarget.lerp(camTarget, f);
  camera.position.copy(curPos).add(tmpV.set(Math.sin(t * 0.3) * 0.15, Math.sin(t * 0.4) * 0.08, 0));
  camera.lookAt(curTarget);
  shift.x += (shift.tx - shift.x) * f; shift.y += (shift.ty - shift.y) * f;
  camera.setViewOffset(w, h, shift.x, shift.y, w, h);

  // жизнь сцены: снег, гирлянда, звезда, шапка, листочки, коробки
  const p = snow.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i) - dt * (0.5 + (i % 7) * 0.08); if (y < 0) y = 15;
    p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * dt * 0.15);
  }
  p.needsUpdate = true;
  twinkle.forEach((m, i) => (m.emissiveIntensity = 1.4 + Math.sin(t * 3 + i * 2.1) * 1.1));
  star.rotation.y = t * 0.8;
  if (!tweens.length || mode !== 'draw') hat.position.y += ((1.0 + Math.sin(t * 1.5) * 0.08) - hat.position.y) * 0.1;
  hat.rotation.y = Math.sin(t * 0.7) * 0.3;
  for (const s of slips) if (s.orbit) { orbitPos(s, t, s.mesh.position); s.mesh.rotation.x += s.spin.x * dt; s.mesh.rotation.y += s.spin.y * dt; s.mesh.rotation.z += s.spin.z * dt; }
  boxes.forEach((b, i) => {
    b.userData.hover += ((i === hovered && !b.userData.opened ? 1 : 0) - b.userData.hover) * 0.2;
    if (!tweens.length) b.scale.setScalar(1 + b.userData.hover * 0.08);
    b.position.y = b.userData.hover * 0.12;
  });
  updateSparks(dt);

  // подписи над коробками: переводим 3D-координату в пиксели экрана
  for (const el of labelsEl.children) {
    const b = boxes[+el.dataset.box]; if (!b) continue;
    tmpV.copy(b.position).setY(b.userData.h + 0.75).project(camera);
    el.style.left = ((tmpV.x + 1) / 2) * w + 'px'; el.style.top = ((1 - tmpV.y) / 2) * h + 'px';
    el.style.display = mode === 'draw' && tmpV.z < 1 ? '' : 'none';
  }
  composer.render();
  updateSleigh(dt);
}
