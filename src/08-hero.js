/* ---------- Hero: flight model, powers, melee, camera ---------- */
const CAM = { yaw: PI, pitch: .05, zoom: 1, dist: 6, pos: V(0, 60, 0), vel: V(), last: V(), roll: 0, fov: 68, kick: 0, fwd: V(), right: V(), aim: V(), aimE: null, cine: null };
const upLvl = k => save.up[k] || 0;
const hero = {
  pos: V(-400, 60, 420), vel: V(), state: 'fly', hp: 100, energy: 100, surge: 0, surgeT: 0, speed: 0, heading: PI, q: new T.Quaternion(), bank: 0, rollT: 0, rollD: 1, act: null, actT: 0, combo: 0, comboT: 0, dash: null, holding: null, carrying: null, boomCd: 0, noHit: 0, ph: 0, landT: 0, airT: 0, hurtT: 0, sense: 0, senseCd: 0, rooted: 0, control: true, gLast: 0, alive: true, inside: null,
  get maxHp() { return 100 + upLvl('armor') * 25; }, get alt() { return this.pos.y - 1; },
};
function buildHero() {
  const P = humanPrims({ muscle: 1.08, width: 1.05 }), g = skin(sculpt(P, Q.bodyRes, BOX_LO, BOX_HI, heroGrow), P, BI); hero.geo = g; hero.mat = suitMaterial(); hero.rig = new Rig(g, hero.mat); scene.add(hero.rig.root);
  hero.face = new Face(Q.headRes); hero.rig.b.head.add(hero.face.g); hero.cape = new Cape(hero.rig);
  // vapour cone that appears around the sound barrier
  hero.cone = new T.Mesh(new T.CylinderGeometry(.35, 3.3, 2.6, 36, 6, true).translate(0, -1.0, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { a: { value: 0 }, uTime: U.uTime, c: U.uHor }, vertexShader: 'varying vec2 u;varying vec3 n,v;void main(){u=uv;n=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);v=normalize(-m.xyz);gl_Position=projectionMatrix*m;}', fragmentShader: `varying vec2 u;varying vec3 n,v;uniform float a,uTime;uniform vec3 c;${GLSL_NOISE}void main(){float e=smoothstep(0.,.45,u.y)*smoothstep(1.,.6,u.y);float k=n2(vec2(u.x*26.,u.y*3.-uTime*14.))*.6+.5;gl_FragColor=vec4(c*.5+.75,a*e*k*(.25+.75*(1.-abs(dot(n,v)))));}` })); hero.cone.renderOrder = 21; scene.add(hero.cone); applySuit();
}
function applySuit() { if (!SUITS[save.suit] || !suitUnlocked(save.suit)) save.suit = 'stormline'; const s = SUITS[save.suit]; dressSuit(hero.mat, s, hero.cape.mat, save.glow, save.cape); hero.cape.mesh.visible = save.capeOn; hero.cape.first = true; hero.face.hairMat.color.set(s.hair || 0x2a1d15); hero.face.eyeMat.uniforms.gc.value.set(save.glow || s.glow); hero.glowCol = new T.Color(save.glow || s.glow); }
const addShake = (v, p, r = 80) => { if (G.wrack) v *= .55; const k = p ? clamp(1 - camera.position.distanceTo(p) / r) : 1; G.shake = Math.min(1.6, G.shake + v * k * save.set.shake); };
function hitStop(t, slow = .05) { G.hitStop = Math.max(G.hitStop, t); G.hitSlow = slow; }

/* ---- aim: what the crosshair is really pointing at, with a gentle pull toward enemies ---- */
function updateAim() {
  CAM.fwd.set(-Math.sin(CAM.yaw) * Math.cos(CAM.pitch), Math.sin(CAM.pitch), -Math.cos(CAM.yaw) * Math.cos(CAM.pitch)); CAM.right.set(Math.cos(CAM.yaw), 0, -Math.sin(CAM.yaw));
  let best = null, bs = 1e9; for (const e of enemies) { if (!e.alive || e.hidden) continue; _a.copy(e.pos).sub(camera.position); const d = _a.length(); if (d > 620) continue; const a = Math.acos(clamp(_a.dot(CAM.fwd) / d, -1, 1)) - Math.atan(e.r / d); if (a < (G.isTouch ? .2 : .11)) { const s = a * 300 + d * .05; if (s < bs) { bs = s; best = e; } } }
  if (hero.lock && (!hero.lock.alive || hero.lock.hidden || hero.lock.pos.distanceTo(hero.pos) > 800)) hero.lock = null; CAM.aimE = hero.lock || best;
  if (CAM.aimE) CAM.aim.copy(CAM.aimE.pos); else { const r = raycast(camera.position, CAM.fwd, 620); CAM.aim.copy(r.p); CAM.ray = r; const d = CAM.aim.distanceTo(camera.position); if (d < camera.position.distanceTo(hero.pos) + 1) CAM.aim.copy(camera.position).addScaledVector(CAM.fwd, 600); }
}
function lookInput(dt) {
  const k = .0021 * save.set.sens, inv = save.set.invert ? -1 : 1; let dx = IN.lookX * k, dy = IN.lookY * k * inv; if (!IN.locked && IN.noLock) { dx += IN.edgeX * dt * 2.2; dy += IN.edgeY * dt * 1.3 * inv; }
  CAM.yaw -= dx; CAM.pitch = clamp(CAM.pitch - dy, -1.45, 1.45); CAM.idle = Math.abs(dx) + Math.abs(dy) > .0005 ? 0 : (CAM.idle || 0) + dt;
  if (hero.lock && CAM.idle > .15) { _a.copy(hero.lock.pos).sub(hero.pos); const y = Math.atan2(-_a.x, -_a.z), p = Math.atan2(_a.y, Math.hypot(_a.x, _a.z)); CAM.yaw += angDiff(CAM.yaw, y) * Math.min(1, dt * 4); CAM.pitch = damp(CAM.pitch, clamp(p - .08, -1.2, 1.2), 4, dt); }
}

function hurtHero(d, from, o = {}) {
  d *= { easy: .3, normal: .5, hard: .9 }[save.set.diff] || .5;
  if (!hero.alive || hero.noHit > 0 || G.state !== 'play') return; if (hero.surgeT > 0) d *= .25; d *= 1 - upLvl('armor') * .07; hero.hp -= d; hero.hurtT = 5; POST.hurt = Math.min(1, POST.hurt + d / 32); hero.mat.userData.u.uHit.value = 1; hero.face.mood('hurt'); after(.5, () => hero.face.mood('focus')); addShake(clamp(d / 26, .1, .9)); hero.surge = Math.min(100, hero.surge + d * .35); FX.sparks(hero.pos, 8, 12, [3, 2.2, 1.2]); SFX.armor(clamp(d / 20, .3, 1)); UI.hurtDir(from);
  if (d > 14) { act('hit', .4); if (from && !o.noKnock) { _a.copy(hero.pos).sub(from).normalize(); hero.vel.addScaledVector(_a, clamp(d * 1.8, 20, 70)); if (hero.state === 'ground') { hero.vel.y += 8; hero.state = 'fly'; } } if (hero.carrying && d > 25) dropCiv(); }
  if (hero.hp <= 0) { hero.hp = 0; hero.alive = false; heroDown(); }
}
function act(n, t, w = 22) { hero.act = n; hero.actT = t; hero.actW = w; }
function useEnergy(v) { if (hero.surgeT > 0) return true; if (hero.energy < v) { if (!hero.lowE || G.time - hero.lowE > 2) { hero.lowE = G.time; UI.toast('Energy low. Climb into sunlight to recharge.'); SFX.ui('deny'); } return false; } hero.energy -= v; return true; }

/* ---- the sound barrier ---- */
function sonicBoom() {
  hero.boomCd = 2.4; save.stats.booms++; const d = _d.copy(hero.vel).normalize().clone(), p = hero.pos.clone(); SFX.sonic(); hero.coneT = 1; CAM.kick = 1; addShake(1.1); if (G.isTouch && save.set.haptic && navigator.vibrate) try { navigator.vibrate([30, 20, 60]); } catch (e) {}
  FX.ring(p, 34, .75, [1.6, 1.7, 1.9], d, .16); after(.05, () => FX.ring(p, 22, .6, [1, 1.1, 1.3], d, .3)); after(.11, () => FX.ring(_a.copy(p).addScaledVector(d, 18), 15, .5, [1, 1, 1.1], d, .4)); shockRing(p, 1.6, 1, .6);
  for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; _a.set(Math.cos(a), Math.sin(a), 0).applyQuaternion(_q.setFromUnitVectors(_b.set(0, 0, 1), d)); FX.spawn({ p, v: _a.multiplyScalar(rnd(30, 55)), size: 1.4, grow: 5, life: rnd(.4, .8), col: [1, 1.03, 1.08], a: .35, drag: 2.4 }); }
  if (hero.alt < 55) { _a.copy(p).setY(groundAt(p.x, p.z, p.y)); const o = _a.clone(); FX.ring(o.setY(o.y + .6), 46, .8, [.9, .85, .8], UP, .2); pushCars(o, 24, 20); scare(o, 70); for (let i = 0; i < 24; i++) { const a = rnd(TAU); FX.dust(_a.set(o.x + Math.cos(a) * 6, o.y + .5, o.z + Math.sin(a) * 6), _b.set(Math.cos(a) * 30, 3, Math.sin(a) * 30), 3, 1.4); } }
  for (const e of enemies) if (e.alive && !e.boss && e.pos.distanceTo(p) < 40) hitEnemy(e, 25, 'boom', _a.copy(e.pos).sub(p).normalize(), 30);
}

/* ---- area damage used by slams, explosions and bosses ---- */
function aoe(p, r, dmg, o = {}) { if (r <= 0) return; for (const e of enemies) if (e.alive) { const d = e.pos.distanceTo(p) - e.r; if (d < r) hitEnemy(e, dmg * (1 - .55 * clamp(d / r)), o.kind || 'slam', _a.copy(e.pos).sub(p).setY(4).normalize(), (o.knock || 26)); } pushCars(p, r * 1.2, 20); hurtCars(p, r * .6, dmg); if (o.build) eachCollider(p.x, p.z, r, c => { if (c.b && c.y0 < p.y + r) { const q = V(clamp(p.x, c.x0, c.x1), clamp(p.y, c.y0, c.y1), clamp(p.z, c.z0, c.z1)); if (q.distanceTo(p) < r) hurtBuilding(c.b, o.build, q, 6); } }); }
function slamImpact(power) {
  const p = hero.pos.clone(); p.y = groundAt(p.x, p.z, p.y + 1) + .1; const r = 9 + power * 13; SFX.slam(power); addShake(.5 + power); hitStop(.07); shockRing(p, .9, .9, .5); FX.ring(p.clone().setY(p.y + .4), r * 1.5, .6, [1.8, 1.4, 1], UP, .25); FX.ring(p.clone().setY(p.y + 1.4), r, .45, [1.3, 1.2, 1.1], UP, .5);
  if (p.y < WATER) { splash(p, 4); } else { FX.burst(p, 16 + power * 20, null, .8 + power * .6); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; FX.dust(_a.set(p.x + Math.cos(a) * 3, p.y + .6, p.z + Math.sin(a) * 3), _b.set(Math.cos(a) * 24, 2, Math.sin(a) * 24), 2.4, 1.7); } decal(p, r * .55); }
  aoe(p, r, (45 + 75 * power) * (1 + .15 * upLvl('strength')), { kind: 'slam', knock: 34 }); scare(p, 60);
}
/* Cracked-ground marks */
const DEC = { l: [], i: 0 };
function initDecals() { const g = new T.PlaneGeometry(2, 2).rotateX(-PI / 2); for (let i = 0; i < 10; i++) { const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { a: { value: 0 }, s: { value: 0 }, h: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 u;uniform float a,s,h;${GLSL_NOISE}void main(){float r=length(u);if(r>1.)discard;float an=atan(u.y,u.x);float c=1e3;for(int i=0;i<9;i++){float fi=float(i);float t=6.283*(fi+h11(fi+s))/9.-3.14159;float d=abs(atan(sin(an-t),cos(an-t)))*r+ (n2(vec2(r*9.,fi+s))-.5)*.09;c=min(c,d/(1.02-r));}float k=smoothstep(.035,.0,c)*smoothstep(1.,.7,r);float cr=smoothstep(.36,.1,r+n2(u*9.+s)*.12);float al=max(k,cr*.75);gl_FragColor=vec4(vec3(.02,.018,.016)+h*k*vec3(2.5,.8,.2),al*a);}` })); m.visible = false; m.renderOrder = 2; scene.add(m); DEC.l.push(m); } }
function decal(p, r) { const m = DEC.l[DEC.i++ % 10]; m.position.set(p.x, p.y + .05, p.z); m.scale.setScalar(r * 1.4); m.visible = true; m.userData.t = 24; m.material.uniforms.s.value = rnd(99); m.material.uniforms.h.value = 1; }

/* ---- melee ---- */
function nearestEnemy(r, cone = -1) { let b = null, bd = r; for (const e of enemies) { if (!e.alive || e.hidden) continue; const d = e.pos.distanceTo(hero.pos) - e.r; if (d < bd) { if (cone > -1) { _a.copy(e.pos).sub(hero.pos).normalize(); if (_a.dot(CAM.fwd) < cone) continue; } bd = d; b = e; } } return b; }
function punch(heavy) {
  if (hero.punchCd > 0) return; if (hero.carrying) { UI.toast('Set the civilian down first.'); return; } if (hero.holding) return throwHeld(); if (BOSS_QTE.on) return BOSS_QTE.hit();
  hero.combo = hero.comboT > 0 ? (hero.combo + 1) % 4 : 0; hero.comboT = .95; const fin = heavy || hero.combo === 3; hero.punchCd = fin ? .5 : .24; const P = heavy ? 'upper' : ['jabL', 'jabR', 'jabL', 'upper'][hero.combo]; act(P, fin ? .42 : .24, 34); SFX.whoosh(fin ? 1 : .6);
  const t = CAM.aimE && CAM.aimE.pos.distanceTo(hero.pos) - CAM.aimE.r < 48 ? CAM.aimE : nearestEnemy(26, .1), dmg = (fin ? 34 : 15) * (heavy ? 2 : 1) * (1 + .18 * upLvl('strength')) * (hero.surgeT > 0 ? 2 : 1);
  if (t) { hero.heading = Math.atan2(t.pos.x - hero.pos.x, t.pos.z - hero.pos.z); const d = t.pos.distanceTo(hero.pos) - t.r; if (d > 1.7) hero.dash = { e: t, t: .45, dmg, fin }; else after(.06, () => strike(t, dmg, fin)); } else after(.07, () => strikeWorld(fin));
}
function strike(e, dmg, fin) {
  if (!e.alive) return; _a.copy(e.pos).sub(hero.pos); const d = _a.length(); if (d - e.r > 4.5) return; _a.divideScalar(d || 1); const p = hero.pos.clone().addScaledVector(_a, Math.max(.8, d - e.r)), dir = _a.clone(); hitEnemy(e, dmg, 'punch', dir, fin ? 42 : 7); hitStop(fin ? .11 : .045, .04); addShake(fin ? .6 : .22); SFX.punch(fin ? 1 : .55); FX.sparks(p, fin ? 16 : 7, fin ? 24 : 13, [4, 3, 1.8], dir); FX.ring(p, fin ? 7 : 2.6, .28, [2, 1.7, 1.3], fin ? dir : null, .4); flashLight(p, 0xffd9a0, fin ? 14 : 5, .14, 25); if (fin) shockRing(p, .8, .7, .35); hero.surge = Math.min(100, hero.surge + (fin ? 6 : 2.5)); if (!e.boss || !fin) hero.vel.multiplyScalar(.2); UI.combo();
}
function strikeWorld(fin) {
  const h = _b.set(Math.sin(hero.heading), 0, Math.cos(hero.heading)).clone(); if (hero.state === 'fly') h.copy(CAM.fwd); const r = raycast(hero.pos, h, 4.2); const c = CARS.list.find(c => (c.mode === 'road' || c.mode === 'free') && c.pos.distanceTo(hero.pos) < 4.2 && _a.copy(c.pos).sub(hero.pos).normalize().dot(h) > .1);
  if (c) { c.mode = 'free'; c.vel.copy(h).multiplyScalar(fin ? 34 : 17).setY(fin ? 13 : 6); c.w.set(rnd(-4, 4), rnd(-4, 4), rnd(-4, 4)); c.thrown = true; c.soft = false; c.rest = 0; c.hp -= 25; SFX.punch(.8); FX.sparks(c.pos, 12, 14); hitStop(.05); addShake(.3); return; }
  if (r.type === 'box') { SFX.punch(fin ? 1 : .6); FX.burst(r.p, fin ? 14 : 5, r.n, .7); addShake(fin ? .6 : .25); hurtBuilding(r.c.b, (fin ? 95 : 35) * (1 + .2 * upLvl('strength')), r.p, fin ? 4 : 2.4); }
}
function strongAttack() {
  if (hero.holding) return throwHeld(); if (hero.carrying) return UI.toast('Set the civilian down first.');
  const c = CARS.list.filter(c => (c.mode === 'road' || c.mode === 'free') && c.pos.distanceTo(hero.pos) < 9).sort((a, b) => a.pos.distanceTo(hero.pos) - b.pos.distanceTo(hero.pos))[0], e = nearestEnemy(9);
  if (c && !e) { c.mode = 'held'; c.vel.set(0, 0, 0); hero.holding = CARS.held = c; act('lift', .3); SFX.lift(); scare(hero.pos, 12); UI.hint('Aim, then press ' + (G.isTouch ? 'PUNCH' : 'F or click') + ' to throw'); return; }
  if (e && hero.alt > 3) return punch(true);
  if (hero.state === 'fly' && hero.alt > 5) { hero.slam = { y: hero.pos.y }; hero.vel.set(hero.vel.x * .2, -90, hero.vel.z * .2); SFX.whoosh(1); return; }
  act('smashUp', .2); hero.rooted = .55; after(.2, () => { act('smash', .38, 40); slamImpact(.35); });
}
function throwHeld() { const c = hero.holding; if (!c) return; hero.holding = CARS.held = null; c.mode = 'free'; c.thrown = true; c.soft = false; c.rest = 0; _a.copy(CAM.aim).sub(c.pos); const d = _a.length(); _a.normalize(); c.vel.copy(_a).multiplyScalar(78).add(_b.copy(hero.vel).multiplyScalar(.4)); c.vel.y += Math.min(d / 78 * 10, 14); c.w.set(rnd(-5, 5), rnd(-3, 3), rnd(-5, 5)); act('jabR', .3, 34); SFX.whoosh(1); }

/* ---- carrying people ---- */
function grabCiv(c) { hero.carrying = c; c.held = true; c.fallV = 0; act('carry', .2); SFX.ui('pick'); hero.face.mood('calm'); UI.hint('Hold on! Fly to the green beacon'); }
function dropCiv() { const c = hero.carrying; if (!c) return; hero.carrying = null; c.held = false; c.fallV = 0; }

/* ---- powers ---- */
function updatePowers(dt) {
  const palms = hero.palms || (hero.palms = [V(), V()]); hero.rig.worldOf('tipL', palms[0]); hero.rig.worldOf('tipR', palms[1]); const free = !hero.carrying && !hero.holding && hero.control && hero.actT <= .05 && !hero.slam; let mood = null, any = false, glow = 0; const surge = hero.surgeT > 0;
  // FLARE: twin solar beams from both palms
  if (IN.down('flare') && free && useEnergy(17 * dt)) {
    any = true; glow = 1; mood = 'angry'; hero.beamT = .12; act('push', .05, 26); const dir = _c.copy(CAM.aim).sub(hero.pos).normalize().clone(); let end = CAM.aim.clone(), en = CAM.aimE; const w = raycast(hero.pos, dir, en ? hero.pos.distanceTo(end) - en.r : 620); if (w.type && (!en || w.t < hero.pos.distanceTo(en.pos) - en.r - 1)) { end = w.p; en = null; } else if (en) end.copy(en.pos).addScaledVector(dir, -en.r * .7); else end = w.p;
    const col = [hero.glowCol.r * 2.2, hero.glowCol.g * 1.5, hero.glowCol.b * 1.1]; for (const p of palms) { FX.beam(p, end, surge ? .2 : .11, col); FX.spawn({ p, size: .45, life: .05, col, add: 1, type: 4, a: .9 }); } hero.heading = Math.atan2(dir.x, dir.z); hero.beamOn = true;
    const dps = 46 * (1 + .2 * upLvl('flare')) * (surge ? 2 : 1); if (rnd() < dt * 40) { FX.sparks(end, 3, 15, [5, 2.8, 1], _a.copy(dir).negate()); FX.spawn({ p: end, size: rnd(.8, 1.8), life: .14, col, add: 1, type: 4 }); } hero.lt = (hero.lt || 0) - dt; if (hero.lt < 0) { hero.lt = .1; flashLight(end, hero.glowCol, 9, .16, 45); }
    if (en) hitEnemy(en, dps * dt, 'flare', dir, 0); else { hurtCars(end, 3, dps * dt * 2.2); if (w.c && w.c.b) { hero.sc = (hero.sc || 0) + dt; if (hero.sc > .16) { hero.sc = 0; hurtBuilding(w.c.b, 16, end, 2.4); FX.smoke(end, _a.set(0, 3, 0), 1.2, 1.6); } } for (const f of FX.fires) if (0 && f) break; }
    for (const s of iceSpots) if (Math.hypot(end.x - s.x, end.z - s.z) < s.r) s.t -= dt * 9; addShake(dt * 1.1);
  } else hero.beamOn = false;
  // FROST: a freezing gale that slows, then locks things in ice
  if (IN.down('frost') && free && !hero.beamOn && useEnergy(14 * dt)) {
    any = true; mood = 'focus'; act('frost', .05, 24); const dir = _c.copy(CAM.aim).sub(hero.pos).normalize().clone(), o = palms[1], R0 = 26 + 5 * upLvl('frost'); hero.heading = Math.atan2(dir.x, dir.z); hero.frostOn = true; hero.fa = (hero.fa || 0) + dt * 75;
    while (hero.fa > 1) { hero.fa--; _d.copy(dir).multiplyScalar(rnd(34, 48)).add(_e.set(rnd(-7, 7), rnd(-6, 6), rnd(-7, 7))).add(hero.vel); if (rnd() < .65) FX.spawn({ p: o, v: _d, size: .3, grow: 5.5, life: rnd(.4, .75), col: [.85, .95, 1.1], a: .3, drag: 1 }); else FX.spawn({ p: o, v: _d, size: rnd(.05, .16), life: rnd(.4, .8), col: [1.6, 2, 2.4], a: .9, type: 3, add: .5 }); }
    for (const e of enemies) if (e.alive && inCone(e.pos, e.r, dir, R0, .82)) { freezeEnemy(e, dt * (1.15 + .3 * upLvl('frost'))); hitEnemy(e, 7 * dt, 'frost', dir, 0); }
    for (const c of CARS.list) if (c.mode === 'road' && inCone(c.pos, 2, dir, R0, .85)) { c.frz = Math.min(8, (c.frz || 0) + dt * 6); } for (const f of FX.fires) if (!f.out && inCone(f.p, f.size, dir, R0 + 6, .8)) douse(f, dt * .8);
    for (let s = 6; s < R0; s += 5) { _a.copy(hero.pos).addScaledVector(dir, s); if (overWater(_a.x, _a.z) && _a.y < WATER + 4) { freezeWater(_a.x, _a.z, 7); break; } if (_a.y < 2 && Math.hypot(_a.x - LAKE.x, _a.z - LAKE.z) < LAKE.r) { freezeWater(_a.x, _a.z, 7); break; } }
  } else hero.frostOn = false;
  // GALE: one hard blast of air, then a steady push while held
  if (IN.pressed('gale') && free && hero.galeCd <= 0 && useEnergy(13)) {
    hero.galeCd = .75; act('push', .4, 30); SFX.gale(); mood = 'strain'; const dir = _c.copy(CAM.aim).sub(hero.pos).normalize().clone(), R0 = 34 + 6 * upLvl('gale'), o = hero.pos.clone().addScaledVector(dir, 1.2); hero.heading = Math.atan2(dir.x, dir.z); addShake(.35); shockRing(o, 1, .6, .4);
    for (let i = 0; i < 3; i++) after(i * .05, () => FX.ring(_a.copy(o).addScaledVector(dir, 3 + i * 8), 4 + i * 4, .4, [.8, .9, 1], dir, .45)); for (let i = 0; i < 40; i++) { _d.copy(dir).multiplyScalar(rnd(40, 90)).add(_e.set(rnd(-14, 14), rnd(-11, 11), rnd(-14, 14))); FX.spawn({ p: o, v: _d, size: .7, grow: 7, life: rnd(.3, .65), col: [.95, .98, 1], a: .22, drag: 2 }); }
    for (const e of enemies) if (e.alive && inCone(e.pos, e.r, dir, R0, .75)) hitEnemy(e, 14 * (1 + .2 * upLvl('gale')), 'gale', dir, 48); for (const c of CARS.list) if ((c.mode === 'road' || c.mode === 'free') && inCone(c.pos, 2, dir, R0 * .7, .8)) { if (c.mode === 'road') { c.mode = 'free'; c.vel.set(0, 0, 0); c.rest = 0; } c.vel.addScaledVector(dir, 26); c.vel.y += 7; c.w.set(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2)); c.soft = true; c.thrown = false; }
    for (const f of FX.fires) if (!f.out && inCone(f.p, f.size, dir, R0 + 10, .74)) douse(f, .55 + .15 * upLvl('gale')); for (const s of shots) if (inCone(s.p, 1, dir, R0, .75)) { s.v.copy(dir).multiplyScalar(s.v.length() * 1.2); s.mine = true; } if (hero.state === 'fly') hero.vel.addScaledVector(dir, -9);
  }
  // STORMHEART: spend a full meter on a few seconds of overdrive
  if (IN.pressed('special')) { if (hero.surge >= 100 && !surge) { hero.surge = 0; hero.surgeT = 9; act('surge', .7); SFX.surge(); flashLight(hero.pos, 0xbfe6ff, 40, .6, 90); shockRing(hero.pos, 1.1, 1, .7); FX.ring(hero.pos.clone(), 22, .7, [1.2, 1.8, 2.4], null, .3); POST.flash = .35; aoe(hero.pos, 20, 60, { kind: 'surge', knock: 40 }); UI.toast('STORMHEART'); } else if (!surge) { UI.toast('Stormheart charges as you fight and rescue people.'); SFX.ui('deny'); } }
  if (hero.surgeT > 0) { hero.surgeT -= dt; glow = 1; hero.energy = Math.min(100, hero.energy + 40 * dt); hero.zapT = (hero.zapT || 0) - dt; if (hero.zapT < 0) { hero.zapT = .3; let k = 0; for (const e of enemies) if (e.alive && !e.hidden && e.pos.distanceTo(hero.pos) < 60 && k++ < 3) { FX.bolt(hero.pos, e.pos, .07, [1.4, 2, 3]); hitEnemy(e, 16, 'surge', _a.copy(e.pos).sub(hero.pos).normalize(), 6); flashLight(e.pos, 0xbfe6ff, 9, .15, 30); } if (!k) { _a.copy(hero.pos).add(_b.set(rnd(-4, 4), rnd(-3, 4), rnd(-4, 4))); FX.bolt(hero.pos, _a.clone(), .03, [1.4, 2, 3], 5, .25); } SFX.zap(); } }
  // STORM SENSE: a pulse that marks threats, people and hidden shards through walls
  hero.senseCd -= dt; if (IN.pressed('sense') && hero.senseCd <= 0) { hero.senseCd = 5 - .5 * upLvl('sense'); hero.sense = 7 + upLvl('sense'); hero.senseR = 0; SFX.sense(); for (let i = 0; i < 3; i++) after(i * .12, () => FX.ring(hero.pos.clone().setY(hero.pos.y - .5), 70, 1, [.3, 1.1, 1], UP, .1)); Missions.onSense(); senseSecrets(); } hero.sense = Math.max(0, hero.sense - dt);
  hero.galeCd -= dt; SFX.beam(hero.beamOn); SFX.frost(hero.frostOn); hero.face.t.gl = damp(hero.face.t.gl, glow, 16, dt); hero.mat.userData.u.uPow.value = damp(hero.mat.userData.u.uPow.value, surge ? 1 : any ? .5 : 0, 6, dt); if (mood) { hero.moodT = .3; hero.face.mood(mood); } else if (hero.moodT > 0) { hero.moodT -= dt; if (hero.moodT <= 0) hero.face.mood(hero.speed > 250 ? 'focus' : 'calm'); }
  const sunny = (1 - U.uNight.value) * WX.dim, reg = 7 + 8 * sunny + (hero.pos.y > 850 ? 22 : 0); if (!any) hero.energy = Math.min(100, hero.energy + reg * dt); hero.hurtT -= dt; if (hero.hurtT < 0) hero.hp = Math.min(hero.maxHp, hero.hp + (4 + 1.5 * upLvl('armor')) * dt);
}
function inCone(p, r, dir, len, c) { _a.copy(p).sub(hero.pos); const d = _a.length(); return d < len + r && (d < r + 2.5 || _a.dot(dir) / d > c - r / d * .5); }
function douse(f, k) { f.hp -= k; for (let i = 0; i < 3; i++) FX.spawn({ p: f.p, v: _a.set(rnd(-3, 3), rnd(4, 9), rnd(-3, 3)), size: 1.4, grow: 3, life: 1.3, col: [.85, .87, .9], a: .4, drag: .5 }); if (f.hp <= 0 && !f.out) { f.out = true; SFX.hiss(f.p); if (f.onOut) f.onOut(f); } }

/* ---- movement ---- */
function updateHero(dt) {
  const h = hero; h.punchCd = Math.max(0, (h.punchCd || 0) - dt); h.comboT -= dt; h.boomCd -= dt; h.noHit -= dt; h.rooted -= dt; h.landT -= dt; h.actT -= dt; h.mat.userData.u.uHit.value = Math.max(0, h.mat.userData.u.uHit.value - dt * 4); const ctl = h.control && h.alive; if (!ctl) { IN.mx = IN.my = 0; }
  updateAim(); const boost = ctl && IN.down('boost'), heavyLoad = h.carrying || h.holding;
  if (ctl) { if (IN.pressed('punch')) punch(false); if (IN.pressed('strong')) strongAttack(); if (IN.pressed('lock')) h.lock = h.lock ? null : (CAM.aimE || nearestEnemy(400)); if (IN.pressed('roll') && h.state === 'fly' && h.rollT <= 0) { h.rollT = .62; h.rollD = IN.mx < 0 ? 1 : -1; h.noHit = .5; SFX.whoosh(1); h.vel.addScaledVector(CAM.right, -h.rollD * 34); } }
  const g = groundAt(h.pos.x, h.pos.z, h.pos.y); h.gy = g; const fly = h.state === 'fly', wish = _a.set(0, 0, 0);
  if (ctl && IN.pressed('fly')) { if (fly) { h.dropping = !h.dropping && h.alt - g > 2; } else takeOff(); } if (ctl && IN.pressed('land') && fly) h.dropping = true;
  if (h.slam) { h.vel.y = Math.max(-330, h.vel.y - 420 * dt); h.rig.setPose('dive'); }
  else if (h.dash) {
    const d = h.dash; d.t -= dt; _b.copy(d.e.pos).sub(h.pos); const l = _b.length() - d.e.r; if (l < 2.2 || d.t <= 0 || !d.e.alive) { h.dash = null; h.vel.multiplyScalar(.15); if (l < 4.4 && d.e.alive) strike(d.e, d.dmg, d.fin); } else { h.vel.copy(_b.normalize()).multiplyScalar(Math.max(130, l / Math.max(d.t, .1) * 1.1)); if (h.state === 'ground' && (_b.y > .15 || l > 8)) h.state = 'fly'; }
  } else if (h.state === 'fly') {
    let my = IN.my; if (boost && Math.abs(IN.mx) + Math.abs(my) < .1) my = 1; wish.copy(CAM.fwd).multiplyScalar(my).addScaledVector(CAM.right, IN.mx); if (ctl && IN.down('jump')) wish.y += 1; if (ctl && IN.down('descend')) { wish.y -= 1; } if (h.dropping) { wish.y -= 1; if (IN.down('jump') || boost) h.dropping = false; }
    const m = Math.min(1, wish.length()); if (m > .01) wish.normalize(); const top = (boost ? 430 * (1 + .1 * upLvl('flight')) : h.dropping ? 38 : 66) * (heavyLoad ? .36 : 1), sp = h.vel.length();
    if (m > .01) {
      const want = top * m, cur = _b.copy(h.vel); if (sp > 28) { cur.divideScalar(sp); const turn = 1 - Math.exp(-(boost ? 3.1 : 4.6) * dt); cur.lerp(wish, turn).normalize(); const dive = Math.max(0, -cur.y) * 90 * (boost ? 1 : 0), align = clamp(cur.dot(wish)), ns = want > sp ? Math.min(want + dive, sp + (boost ? 118 + sp * .28 : 95) * dt * (.3 + .7 * align)) : damp(sp, want, boost ? 1 : 1.7, dt); h.vel.copy(cur).multiplyScalar(ns * (align < .3 ? Math.exp(-2.4 * dt) : 1)); } else { cur.copy(wish).multiplyScalar(want).sub(h.vel); const a = (boost ? 170 : 88) * dt, l = cur.length(); h.vel.addScaledVector(cur, l > a ? a / l : 1); }
    } else { h.vel.multiplyScalar(Math.exp(-(sp > 120 ? 1.5 : 2.6) * dt)); h.vel.y += Math.sin(G.time * 1.7) * .5 * dt; }
    if (Math.hypot(h.pos.x, h.pos.z) > WORLD_R) { _b.set(-h.pos.x, 0, -h.pos.z).normalize(); h.vel.addScaledVector(_b, 260 * dt); if (!h.edge || G.time - h.edge > 6) { h.edge = G.time; UI.toast('The storm wall turns you back toward the city.'); } } if (h.pos.y > 3200) h.vel.y -= 200 * dt;
  } else { // on foot
    const f = _b.set(-Math.sin(CAM.yaw), 0, -Math.cos(CAM.yaw)); let my = IN.my; if (boost && Math.abs(IN.mx) + Math.abs(my) < .1 && G.isTouch) my = 1; wish.copy(f).multiplyScalar(my).addScaledVector(CAM.right, IN.mx); const m = Math.min(1, wish.length()); if (h.rooted > 0 || h.landT > 0) wish.set(0, 0, 0);
    const top = heavyLoad ? 7 : boost ? 95 * (1 + .1 * upLvl('flight')) : m < .55 ? 4 : 10.5; if (wish.lengthSq() > .001) { wish.normalize().multiplyScalar(top * (boost ? 1 : m)); h.heading += angDiff(h.heading, Math.atan2(wish.x, wish.z)) * Math.min(1, dt * 11); } const k = boost ? 2.6 : 9; h.vel.x = damp(h.vel.x, wish.x, k, dt); h.vel.z = damp(h.vel.z, wish.z, k, dt); h.vel.y -= 30 * dt;
    if (ctl && IN.pressed('jump')) { if (h.airT < .15) { h.vel.y = 14.5; h.airT = .2; act('jump', .35); SFX.whoosh(.5); } else takeOff(); } if (IN.down('jump')) { h.jumpHold = (h.jumpHold || 0) + dt; if (h.jumpHold > .32) takeOff(); } else h.jumpHold = 0; const run = Math.hypot(h.vel.x, h.vel.z);
    if (run > 45 && h.airT < .1) { if (rnd() < dt * 40) FX.dust(_c.set(h.pos.x, h.pos.y - .9, h.pos.z), _d.set(rnd(-3, 3), 2, rnd(-3, 3)), 1.2, .9); if (rnd() < dt * 5) pushCars(h.pos, 7, 12); if (rnd() < dt * 12) FX.sparks(_c.set(h.pos.x, h.pos.y - .95, h.pos.z), 2, 6); }
  }
  // integrate in short steps so nothing is skipped at Mach speed
  const dist = h.vel.length() * dt, n = Math.max(1, Math.ceil(dist / 1.4)), sdt = dt / n; let hitWall = false;
  for (let i = 0; i < n; i++) {
    h.pos.addScaledVector(h.vel, sdt); if (h.inside) { if (!h.inside.cols.some(c => h.pos.x > c.x0 - 1.5 && h.pos.x < c.x1 + 1.5 && h.pos.y > c.y0 - 1 && h.pos.y < c.y1 + 1.5 && h.pos.z > c.z0 - 1.5 && h.pos.z < c.z1 + 1.5)) { const p = h.pos.clone(), d = _d.copy(h.vel).normalize().clone(); FX.burst(p, 26, d, 1.4); hurtBuilding(h.inside, 260, p, 6); addShake(.8, p, 200); SFX.smash(1); h.inside.cols.forEach(c => { if (h.inside.alive) c.on = true; }); h.inside = null; } }
    const c = collide(h.pos, .85); if (!c) continue; const vn = h.vel.dot(HIT.n);
    if (vn < -190 && c.b && c.b.max !== Infinity && c.b.alive && (boost || h.slam) && HIT.n.y < .5) { h.inside = c.b; c.b.cols.forEach(q => q.on = false); const p = h.pos.clone(); FX.burst(p, 30, HIT.n, 1.3); FX.sparks(p, 20, 30); hurtBuilding(c.b, 260, p, 6); SFX.smash(1); addShake(1, p, 200); hitStop(.06); shockRing(p, .9, .8, .4); h.vel.multiplyScalar(.78); continue; }
    if (vn < 0) { if (vn < -55 && HIT.n.y < .5) { SFX.smash(.5); addShake(.5); FX.burst(h.pos.clone(), 10, HIT.n, .7); if (c.b) hurtBuilding(c.b, -vn * .4, h.pos, 3); } h.vel.addScaledVector(HIT.n, -vn * 1.02); if (HIT.n.y > .6 && h.slam) { h.slam = null; landHard(1); } hitWall = HIT.n.y < .5; }
  }
  h.speed = h.vel.length(); if (h.speed > save.stats.top) save.stats.top = h.speed; h.airT = h.pos.y - 1 > h.gy + .12 ? h.airT + dt : 0;
  const fl = groundAt(h.pos.x, h.pos.z, h.pos.y) + 1, wet = fl - 1 < WATER; // ground contact
  if (h.pos.y < fl + (h.dropping ? .1 : 0)) {
    const vy = h.vel.y; if (h.slam) { const pw = clamp((h.slam.y - fl) / 160, .25, 1); h.pos.y = fl; h.slam = null; landHard(pw); } else if (wet) { h.pos.y = fl; h.vel.y = Math.max(vy, 0); if (vy < -30) splash(h.pos, clamp(-vy / 60, 1, 4)); if (h.state === 'ground') { h.state = 'fly'; h.vel.y = 6; } } else {
      h.pos.y = fl; if (h.state === 'fly') { if (vy < -75 && h.speed > 90 && -vy > h.speed * .5) landHard(clamp(h.speed / 330, .3, 1)); else if (h.speed < 60 || h.dropping) { h.state = 'ground'; h.dropping = false; h.vel.y = 0; if (vy < -16) { h.landT = .34; act('land', .4, 24); SFX.step(1); FX.ring(_c.set(h.pos.x, fl - .9, h.pos.z), 5, .4, [.7, .65, .6], UP, .4); } } else { h.vel.y = Math.max(0, vy); if (rnd() < dt * 60) { FX.sparks(_c.set(h.pos.x, fl - .9, h.pos.z), 3, 12); FX.dust(_c, _d.set(0, 3, 0), 2, 1); } } } else { if (vy < -17) { h.landT = .3; act('land', .36, 24); SFX.step(1); addShake(.2); } h.vel.y = Math.max(0, vy); } }
  }
  // speed effects
  const mach = h.speed / SPEED_OF_SOUND; if (h.state === 'fly' && mach > 1 && h.wasMach <= 1 && h.boomCd <= 0) sonicBoom(); h.wasMach = mach; h.coneT = Math.max(0, (h.coneT || 0) - dt * 1.3); const near = Math.exp(-Math.pow((mach - .97) / .09, 2)); h.cone.material.uniforms.a.value = clamp(near * .55 + h.coneT * .8); h.cone.visible = h.cone.material.uniforms.a.value > .02; if (h.cone.visible) { h.cone.position.copy(h.pos); h.cone.quaternion.setFromUnitVectors(UP, _c.copy(h.vel).normalize()); h.cone.scale.set(1 + h.coneT, 1, 1 + h.coneT); }
  if (h.state === 'fly' && h.speed > 90) { const over = overWater(h.pos.x, h.pos.z), gl = over ? WATER : h.gy, a = h.pos.y - gl; if (a < 16 && rnd() < dt * 70) { const s = h.speed / 200; if (over) FX.spawn({ p: _c.set(h.pos.x + rnd(-1, 1), WATER + .5, h.pos.z + rnd(-1, 1)), v: _d.set(rnd(-9, 9), rnd(6, 15) * s, rnd(-9, 9)), size: 1.1, grow: 4, life: 1.1, col: [.95, 1, 1.05], a: .5, grav: 12 }); else FX.dust(_c.set(h.pos.x, gl + .5, h.pos.z), _d.set(rnd(-7, 7), rnd(2, 6), rnd(-7, 7)), 1.6 * s + .6, 1.4); } if (a < 9 && !over && rnd() < dt * 8) pushCars(_c.set(h.pos.x, gl, h.pos.z), 8 + h.speed * .02, h.speed * .07); if (a < 25 && rnd() < dt * 3) scare(_c.set(h.pos.x, gl, h.pos.z), 22); }
  if (h.state === 'fly' && h.pos.y > 480 && h.pos.y < 950 && h.speed > 60 && rnd() < dt * 26) { FX.spawn({ p: _c.copy(h.pos).addScaledVector(h.vel, .25).add(_d.set(rnd(-9, 9), rnd(-7, 7), rnd(-9, 9))), v: _d.set(0, 0, 0), size: rnd(3, 8), grow: 2, life: .9, col: [1, 1, 1.03], a: .1 + .12 * WX.cloud }); }
  const ta = clamp((h.speed - 130) / 220) * .8; if (ta > 0 || FX.trails[0].on) { h.rig.worldOf('tipL', _c); FX.trail(0, _c.clone(), ta); h.rig.worldOf('tipR', _c); FX.trail(1, _c.clone(), ta); }
  animateHero(dt, boost); if (h.holding) { const c = h.holding; c.pos.copy(h.pos).add(_c.set(0, 1.25, 0)); c.q.setFromAxisAngle(UP, h.heading + PI / 2); } if (h.carrying) { const c = h.carrying; c.pos.set(Math.sin(h.heading) * .42, -1.0, Math.cos(h.heading) * .42).add(h.pos); c.yaw = h.heading + PI / 2; c.lie = -1.1; c.pos.y += .95; c.up = 0; }
  updatePowers(dt);
}
function takeOff() { const h = hero; if (h.state === 'fly') return; h.state = 'fly'; h.dropping = false; h.jumpHold = 0; h.vel.y = Math.max(h.vel.y, 32); h.landT = 0; SFX.takeoff(); act('climb', .4); addShake(.3); const p = _c.set(h.pos.x, h.pos.y - .9, h.pos.z).clone(); FX.ring(p, 9, .5, [.8, .76, .7], UP, .35); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; FX.dust(p, _d.set(Math.cos(a) * 12, 1, Math.sin(a) * 12), 1.1, 1.1); } }
function landHard(p) { hero.state = 'ground'; hero.dropping = false; hero.vel.set(0, 0, 0); hero.landT = .75; hero.rooted = .75; act('land', .85, 30); slamImpact(p); hero.noHit = .4; }

function animateHero(dt, boost) {
  const h = hero, r = h.rig, sp = h.speed, vd = _c.copy(h.vel); if (sp > .01) vd.divideScalar(sp); let k = 9, tilt = 0; const cyaw = Math.atan2(CAM.fwd.x, CAM.fwd.z);
  if (h.state === 'fly') {
    const f = smooth(9, 74, sp), hz = Math.hypot(vd.x, vd.z), fwdness = vd.dot(CAM.fwd); let want = cyaw; if (sp > 14 && hz > .2 && (fwdness > -.2 || sp > 60)) want = Math.atan2(vd.x, vd.z); if (hero.beamOn || hero.frostOn || h.actT > 0) want = h.heading; const dh = angDiff(h.heading, want); h.heading += dh * Math.min(1, dt * 7); const el = Math.asin(clamp(vd.y, -1, 1)); tilt = f * (PI / 2 - el) * (sp > 14 && fwdness < -.2 && sp < 60 ? -.25 : .96);
    if (h.beamOn || h.frostOn) tilt *= .35; const tr = clamp(dh * 2.2 - (h.yawRate || 0) * .22, -1.15, 1.15) * f; h.bank = damp(h.bank, tr + -IN.mx * .5 * f, 5, dt); if (h.rollT > 0) h.rollT -= dt; const roll = h.rollT > 0 ? h.rollD * (1 - h.rollT / .62) * TAU : 0;
    _q.setFromAxisAngle(UP, h.heading).multiply(_q2.setFromAxisAngle(AX, tilt)); if (f > .3) _q.multiply(_q2.setFromAxisAngle(AY, h.bank * 1.1)); else _q.multiply(_q2.setFromAxisAngle(AZ, h.bank * .4)); h.q.slerp(_q, 1 - Math.exp(-(h.rollT > 0 ? 25 : 10) * dt)); r.root.quaternion.copy(h.q); if (roll) r.root.quaternion.multiply(_q2.setFromAxisAngle(AY, roll));
    if (h.slam || (vd.y < -.72 && sp > 60)) r.setPose('dive'); else if (vd.y > .75 && sp > 35) r.setPose('climb'); else if (sp > 190) r.setPose('fast'); else if (sp > 40) r.setPose('cruise'); else if (fwdness < -.3 && sp > 8) r.setPose('hoverBack'); else { r.setPose('hover'); r.add('hy', Math.sin(G.time * 1.6) * .025); r.add('Llk', Math.sin(G.time * 1.3) * .08); r.add('Laf', Math.sin(G.time * 1.1) * .06); }
    if (!boost && h.lastBoost && sp > 160) act('brake', .55, 9); h.lastBoost = boost; const fl = Math.sin(G.time * 31) * clamp(sp / 430) * .035; r.add('Lao', fl); r.add('Rao', -fl); r.add('nx', -tilt * .12); r.add('cy', -h.bank * .16);
  } else {
    _q.setFromAxisAngle(UP, h.heading); const run = Math.hypot(h.vel.x, h.vel.z); if (run > 20) _q.multiply(_q2.setFromAxisAngle(AX, clamp(run / 95) * .3)); h.q.slerp(_q, 1 - Math.exp(-14 * dt)); r.root.quaternion.copy(h.q); h.bank = 0; if (h.airT > .12) r.setPose('fall'); else if (run > .6) { const s = clamp((run - 2) / 11); const o = h.ph; h.ph += dt * lerp(5.5, 11.5, s) * (run > 20 ? 1.7 : 1) * clamp(run / 2.2, .3, 1); runCycle(r, h.ph, s); if (Math.floor(o / PI) !== Math.floor(h.ph / PI)) SFX.step(clamp(run / 30, .25, 1)); } else { r.setPose(h.idleT > 4 ? 'heroic' : 'stand'); h.idleT = (h.idleT || 0) + dt; r.add('cx', Math.sin(G.time * 1.9) * .018); r.add('Lao', Math.sin(G.time * 1.9) * .02); } if (run > .6) h.idleT = 0; k = 14;
  }
  if (h.holding) { for (const c of ['Laf', 'Raf', 'Lao', 'Rao', 'Lae', 'Rae', 'Law', 'Raw', 'Lah', 'Rah']) r.tgt[CI[c]] = POSES.lift[CI[c]]; } if (h.carrying) for (const c of ['Laf', 'Raf', 'Lao', 'Rao', 'Lae', 'Rae', 'Lat', 'Rat', 'Lah', 'Rah']) r.tgt[CI[c]] = POSES.carry[CI[c]]; if (h.actT > 0 && h.act) { r.setPose(h.act); k = h.actW; }
  if (h.act === 'push' && h.actT > 0) r.add('cx', -.1); const la = angDiff(h.heading, cyaw), lp = CAM.pitch; if (sp < 25 && h.actT <= 0) { r.add('ny', clamp(la, -.9, .9) * .8); r.add('nx', -clamp(lp, -.6, .6) * .7); } h.face.look = [clamp(la * .3, -.35, .35), clamp(-lp * .3, -.2, .2)];
  r.root.position.copy(h.pos); r.update(k, dt); h.face.update(dt); if (h.cape.mesh.visible) { h.cape.floor = h.gy > WATER ? h.gy : undefined; h.cape.update(dt, h.vel); }
}

/* ---- camera ---- */
function updateCamera(dt) {
  const h = hero, py = CAM.yaw; lookInput(dt); h.yawRate = angDiff(py, CAM.yaw) / Math.max(dt, .001); updateAim(); const s = h.speed, sk = smooth(60, 430, s), z = G.wrack ? Wrack.size : 1, load = G.wrack && Wrack.held ? Wrack.held.b.w * .8 + Wrack.held.b.h * .6 : 0; CAM.load = damp(CAM.load || 0, load, 4, dt); G.shake = Math.max(0, G.shake - dt * 2.1);
  const side = h.state === 'ground' || s < 40 ? .75 : 0, want = (5.1 + sk * 1.5 + (h.lock ? 2.2 : 0) + (h.lock && h.lock.big ? 8 : 0) + (z - 1) * 3.9 + CAM.load) * CAM.zoom; CAM.dist = damp(CAM.dist, want, 4, dt); CAM.side = damp(CAM.side || 0, side, 3, dt); CAM.kick = Math.max(0, CAM.kick - dt * 1.6);
  const tgt = _b.copy(h.pos).add(_c.set(0, .75 * z + (z - 1) * .45 + CAM.load * .1 + sk * .55, 0)).addScaledVector(CAM.right, CAM.side * z), lag = CAM.lag || (CAM.lag = V()); lag.lerp(_c.copy(h.vel).multiplyScalar(-.012).clampLength(0, 4.4), 1 - Math.exp(-5 * dt)); tgt.addScaledVector(lag, 1); const d = CAM.dist + CAM.kick * 4; const bk = _d.copy(CAM.fwd).negate(); let dd = d; const hit = raycast(tgt, bk, d + .5); if (hit.type && hit.t < d + .5) dd = Math.max(hit.type === 'box' ? Math.max(1.1, (z - 1) * 2.3, CAM.load * .12) : 1.1, hit.t - .5); CAM.cd = dd < (CAM.cd || d) ? dd : damp(CAM.cd || d, dd, 6, dt);
  const p = camera.position; p.copy(tgt).addScaledVector(bk, CAM.cd); const gl = groundAt(p.x, p.z, p.y); if (p.y < gl + .5) p.y = gl + .5; if (p.y < WATER + .6) p.y = WATER + .6;
  const t = U.uTime.value, hs = smooth(150, 430, s) * .1 * save.set.shake, a = G.shake * G.shake * .5 + hs, nx = (noise2(t * 23, 1) - .5) * 2, ny = (noise2(t * 23, 7) - .5) * 2, nz = (noise2(t * 19, 13) - .5) * 2; p.addScaledVector(CAM.right, nx * a * .7); p.y += ny * a * .7; CAM.roll = damp(CAM.roll, -h.bank * .13 * smooth(30, 200, s), 4, dt);
  camera.rotation.set(CAM.pitch + ny * a * .03, CAM.yaw + nx * a * .03, CAM.roll + nz * a * .05, 'YXZ'); CAM.fov = damp(CAM.fov, save.set.fov + sk * 21 + CAM.kick * 14 + (h.surgeT > 0 ? 4 : 0) - (h.beamOn ? 4 : 0), 5, dt); if (Math.abs(camera.fov - CAM.fov) > .01) { camera.fov = CAM.fov; camera.updateProjectionMatrix(); }
  h.rig.root.visible = CAM.cd > 1.5; if (save.capeOn && !Wrack.on) h.cape.mesh.visible = CAM.cd > 1.5;
  POST.blur = damp(POST.blur, sk * .17 + CAM.kick * .1 + (h.state === 'ground' ? smooth(30, 95, s) * .08 : 0), 8, dt); POST.chroma = sk * .002 + CAM.kick * .008 + G.shake * .003; if (s > 60) { _a.copy(h.pos).addScaledVector(h.vel, 2).project(camera); if (_a.z < 1) { POST.cx = damp(POST.cx, clamp(_a.x * .5 + .5), 6, dt); POST.cy = damp(POST.cy, clamp(_a.y * .5 + .5), 6, dt); } } finishCam(dt);
}
function finishCam(dt) { camera.updateMatrixWorld(); CAM.vel.copy(camera.position).sub(CAM.last).divideScalar(Math.max(dt, .004)); if (CAM.vel.length() > 900) CAM.vel.set(0, 0, 0); CAM.last.copy(camera.position); POST.hurt = Math.max(0, POST.hurt - dt * 1.3); POST.flash = Math.max(0, POST.flash - dt * 1.5); POST.focus = damp(POST.focus, hero.surgeT > 0 ? .8 : 0, 4, dt); }
