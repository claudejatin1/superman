/* ---------- Core: maths, saved progress, quality presets, timers ---------- */
const T = THREE;
const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const UP = V(0, 1, 0);
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
}
const fbm2 = (x, y, o = 5) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise2(x, y); x = x * 2.03 + 17; y = y * 2.03 + 9; a *= .5; } return s; };
// scratch vectors, only valid inside the function that is using them
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _q = new T.Quaternion(), _q2 = new T.Quaternion(), _m = new T.Matrix4(), _s = V(), _eu = new T.Euler();

/* Shared state */
const G = {
  state: 'load',            // load | menu | play | pause | cine | over
  time: 0, dt: 0, slow: 1, slowT: 0, hitStop: 0,
  shake: 0, tod: 17.2, weather: 'clear',
  mission: null, isTouch: false, combat: 0, bossActive: null,
};
const SPEED_OF_SOUND = 343;

const QUALITY = {
  low:    { dpr: 1,    scale: .8, shadow: 0,    samples: 0, bloom: 3, interior: 0, clouds: 26, cars: 36,  peds: 26,  parts: 700,  debris: 90,  far: 5200,  props: 420,  rain: 500,  bodyRes: .021, headRes: .0062, dmg: 8,  rays: 0, lights: 1, blur: 5, env: 0 },
  medium: { dpr: 1.25, scale: 1,  shadow: 1024, samples: 0, bloom: 4, interior: 0, clouds: 42, cars: 64,  peds: 50,  parts: 1300, debris: 180, far: 8000,  props: 700,  rain: 1000, bodyRes: .017, headRes: .0052, dmg: 14, rays: 0, lights: 2, blur: 7, env: 1 },
  high:   { dpr: 1.5,  scale: 1,  shadow: 2048, samples: 4, bloom: 5, interior: 1, clouds: 64, cars: 100, peds: 90,  parts: 2200, debris: 320, far: 11000, props: 1100, rain: 1800, bodyRes: .0135, headRes: .0042, dmg: 24, rays: 1, lights: 3, blur: 10, env: 1 },
  ultra:  { dpr: 2,    scale: 1,  shadow: 4096, samples: 4, bloom: 6, interior: 1, clouds: 90, cars: 140, peds: 130, parts: 3200, debris: 460, far: 14000, props: 1700, rain: 2600, bodyRes: .0115, headRes: .0036, dmg: 24, rays: 1, lights: 4, blur: 14, env: 1 },
};

/* ---------- Saved progress ---------- */
const SAVE_KEY = 'aerolith-save-v1';
const DEFAULT_SAVE = {
  missions: {}, xp: 0, points: 0, up: { strength: 0, flare: 0, frost: 0, gale: 0, flight: 0, armor: 0, sense: 0 },
  suit: 'stormline', cape: null, glow: null, capeOn: true, shards: [], stats: { rescued: 0, defeated: 0, booms: 0, top: 0, events: 0, trials: 0 }, wrack: { best: 0, total: 0 },
  set: { quality: 'auto', diff: 'normal', music: .6, sfx: .8, sens: 1, invert: false, shake: 1, fov: 68, btn: 1, haptic: true, dayCycle: true, weather: 'auto', dynRes: true },
};
let save = JSON.parse(JSON.stringify(DEFAULT_SAVE));
let saveWorks = true;
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      for (const k in DEFAULT_SAVE) if (s[k] !== undefined) {
        if (DEFAULT_SAVE[k] && typeof DEFAULT_SAVE[k] === 'object' && !Array.isArray(DEFAULT_SAVE[k])) Object.assign(save[k], s[k]); else save[k] = s[k];
      }
    }
  } catch (e) { saveWorks = false; }
}
function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { saveWorks = false; } }
const hasProgress = () => Object.keys(save.missions).length > 0 || save.xp > 0;
loadSave();

function detectQuality() {
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform || ''));
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
  if (mobile) return cores >= 8 && mem >= 6 ? 'medium' : cores >= 6 ? 'medium' : 'low';
  return cores >= 12 ? 'ultra' : cores >= 6 ? 'high' : 'medium';
}
G.quality = QUALITY[save.set.quality] ? save.set.quality : detectQuality();
let Q = QUALITY[G.quality];

/* ---------- Timers that run on game time ---------- */
const timers = [];
function after(t, fn, tag) { const o = { t, fn, tag }; timers.push(o); return o; }
function runTimers(dt) {
  for (let i = timers.length - 1; i >= 0; i--) { const o = timers[i]; o.t -= dt; if (o.t <= 0) { timers.splice(i, 1); o.fn(); } }
}
function clearTimers(tag) { for (let i = timers.length - 1; i >= 0; i--) if (!tag || timers[i].tag === tag) timers.splice(i, 1); }
