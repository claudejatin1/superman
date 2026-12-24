/* ---------- Input: keyboard, mouse and multi-touch feed one action set ---------- */
const IN = {
  mx: 0, my: 0, lookX: 0, lookY: 0,
  held: Object.create(null), hit: Object.create(null),
  keys: Object.create(null), joy: { x: 0, y: 0, on: false }, locked: false, noLock: false, edgeX: 0, edgeY: 0,
  down(a) { return !!this.held[a]; },
  pressed(a) { return !!this.hit[a]; },
  set(a, on) { if (on && !this.held[a]) this.hit[a] = true; this.held[a] = on; },
  endFrame() { this.hit = Object.create(null); this.lookX = this.lookY = 0; },
  clear() { this.held = Object.create(null); this.hit = Object.create(null); this.keys = Object.create(null); this.joy.x = this.joy.y = 0; this.lookX = this.lookY = 0; this.edgeX = this.edgeY = 0; },
};
const KEYMAP = {
  Space: 'jump', ShiftLeft: 'boost', ShiftRight: 'boost', ControlLeft: 'descend', ControlRight: 'descend', KeyC: 'descend',
  KeyQ: 'frost', KeyE: 'gale', KeyF: 'strong', KeyR: 'special', KeyG: 'fly', KeyV: 'sense', KeyX: 'roll', KeyT: 'lock', Tab: 'lock', KeyL: 'land', Enter: 'confirm',
};
let lastTapA = 0, lastTapD = 0;
addEventListener('keydown', e => {
  if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.code === 'Escape') { if (!e.repeat) UI.onEscape(); return; }
  if (G.state !== 'play' && G.state !== 'cine') return;
  // Browsers reserve some Ctrl shortcuts; this stops the ones that can be stopped.
  e.preventDefault();
  if (e.repeat) return;
  IN.keys[e.code] = true;
  if (KEYMAP[e.code]) IN.set(KEYMAP[e.code], true);
  const t = performance.now();
  if (e.code === 'KeyA') { if (t - lastTapA < 260) IN.hit.roll = true; lastTapA = t; }
  if (e.code === 'KeyD') { if (t - lastTapD < 260) IN.hit.roll = true; lastTapD = t; }
  if (e.code === 'KeyM') UI.toggleMap();
});
addEventListener('keyup', e => {
  IN.keys[e.code] = false;
  const a = KEYMAP[e.code];
  if (a) { let still = false; for (const k in KEYMAP) if (KEYMAP[k] === a && IN.keys[k]) still = true; if (!still) IN.set(a, false); }
});
addEventListener('blur', () => { IN.clear(); if (G.state === 'play') UI.pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') UI.pause(); });
addEventListener('contextmenu', e => e.preventDefault());
// Ctrl+W closes a tab in some browsers, so ask first while a game is running.
addEventListener('beforeunload', e => { if (G.state === 'play' && !G.isTouch) { e.preventDefault(); e.returnValue = ''; } });

function lockPointer() {
  if (G.isTouch || IN.noLock) return;
  try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { IN.noLock = true; }); } catch (e) { IN.noLock = true; }
}
document.addEventListener('pointerlockerror', () => { IN.noLock = true; });
document.addEventListener('pointerlockchange', () => {
  const was = IN.locked; IN.locked = document.pointerLockElement === canvas;
  if (was && !IN.locked && G.state === 'play') UI.pause();
});
function bindMouse() {
  canvas.addEventListener('mousedown', e => {
    if (G.isTouch) return;
    if (G.state === 'cine') return;
    if (G.state !== 'play') return;
    if (!IN.locked && !IN.noLock) { lockPointer(); return; }
    if (e.button === 0) IN.set('punch', true); if (e.button === 2) IN.set('flare', true); if (e.button === 1) { IN.hit.lock = true; e.preventDefault(); }
  });
  addEventListener('mouseup', e => { if (e.button === 0) IN.set('punch', false); if (e.button === 2) IN.set('flare', false); });
  addEventListener('mousemove', e => {
    if (G.isTouch || G.state !== 'play') return;
    if (IN.locked || IN.noLock) { IN.lookX += clamp(e.movementX, -160, 160); IN.lookY += clamp(e.movementY, -160, 160); }
    if (IN.noLock && !IN.locked) { // no pointer lock (embedded page): keep turning at the screen edge
      const u = e.clientX / innerWidth, v = e.clientY / innerHeight;
      IN.edgeX = u < .06 ? -1 : u > .94 ? 1 : 0; IN.edgeY = v < .05 ? -1 : v > .95 ? 1 : 0;
    }
  });
  canvas.addEventListener('wheel', e => { CAM.zoom = clamp(CAM.zoom + Math.sign(e.deltaY) * .12, .6, 2.2); }, { passive: true });
}

function bindTouch() {
  const zone = $('#joyzone'), base = $('#joybase'), knob = $('#joyknob'), look = $('#lookzone');
  let jid = null, ox = 0, oy = 0, flick = 0;
  const R = () => base.offsetWidth * .5 || 60;
  const mv = e => {
    let x = (e.clientX - ox) / R(), y = (e.clientY - oy) / R(); const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    IN.joy.x = Math.abs(x) < .1 ? 0 : x; IN.joy.y = Math.abs(y) < .1 ? 0 : y;
    knob.style.transform = `translate(${x * R() * .7}px,${y * R() * .7}px)`;
  };
  zone.addEventListener('pointerdown', e => {
    if (jid !== null) return; jid = e.pointerId; try { zone.setPointerCapture(jid); } catch (_) {}
    const r = zone.getBoundingClientRect(), m = R() * .9;
    ox = clamp(e.clientX, r.left + m, r.right - m * .3); oy = clamp(e.clientY, r.top + m, r.bottom - m);
    base.style.left = ox - r.left + 'px'; base.style.top = oy - r.top + 'px'; base.classList.add('on');
    const t = performance.now(); if (t - flick < 260) IN.hit.roll = true; flick = t;
    IN.joy.on = true; mv(e); e.preventDefault();
  });
  zone.addEventListener('pointermove', e => { if (e.pointerId === jid) mv(e); });
  const up = e => { if (e.pointerId !== jid) return; jid = null; IN.joy.on = false; IN.joy.x = IN.joy.y = 0; knob.style.transform = ''; base.classList.remove('on'); base.style.left = base.style.top = ''; };
  zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up);

  const drag = {};
  const startDrag = e => { drag[e.pointerId] = [e.clientX, e.clientY]; };
  const moveDrag = e => { const d = drag[e.pointerId]; if (!d) return; IN.lookX += (e.clientX - d[0]) * 2.1; IN.lookY += (e.clientY - d[1]) * 2.1; d[0] = e.clientX; d[1] = e.clientY; };
  const endDrag = e => { delete drag[e.pointerId]; };
  look.addEventListener('pointerdown', e => { startDrag(e); try { look.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); });
  look.addEventListener('pointermove', moveDrag); look.addEventListener('pointerup', endDrag); look.addEventListener('pointercancel', endDrag);
  // Every action button can also be dragged to aim while it is held.
  document.querySelectorAll('#touch [data-a]').forEach(b => {
    const a = b.dataset.a;
    b.addEventListener('pointerdown', e => {
      try { b.setPointerCapture(e.pointerId); } catch (_) {}
      startDrag(e); b.classList.add('on'); e.preventDefault(); e.stopPropagation();
      if (save.set.haptic && navigator.vibrate) try { navigator.vibrate(8); } catch (_) {}
      if (a === 'pause') return UI.pause();
      IN.set(a, true);
    });
    b.addEventListener('pointermove', moveDrag);
    const off = e => { endDrag(e); b.classList.remove('on'); IN.set(a, false); };
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
  });
  ['touchstart', 'touchmove', 'gesturestart'].forEach(n => $('#touch').addEventListener(n, e => e.preventDefault(), { passive: false }));
}
function readMove() {
  let x = 0, y = 0; const k = IN.keys;
  if (k.KeyW || k.ArrowUp) y += 1; if (k.KeyS || k.ArrowDown) y -= 1; if (k.KeyA || k.ArrowLeft) x -= 1; if (k.KeyD || k.ArrowRight) x += 1;
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  if (IN.joy.on) { x = IN.joy.x; y = -IN.joy.y; }
  IN.mx = x; IN.my = y;
}
