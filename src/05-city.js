/* ---------- Port Caldera: layout, buildings, ground, water, landmarks, collisions ---------- */
const PITCH = 120, X0 = -2020, Z0 = -1800, NX = 34, NZ = 30, WATER = -14, HALFROAD = 8;
const inWest = (x, z) => x > -2032 && x < 392 && z > -1812 && z < 1812, inEast = (x, z) => x > 608 && x < 2072 && z > -1812 && z < 1812;
const AIR = { x0: -3700, x1: -2320, z0: -640, z1: 640 }, inAir = (x, z) => x > AIR.x0 && x < AIR.x1 && z > AIR.z0 && z < AIR.z1;
const onSlab = (x, z) => inWest(x, z) || inEast(x, z) || inAir(x, z);
const PARK = { i0: 6, i1: 9, j0: 8, j1: 12 }, LAKE = { x: X0 + 8 * PITCH, z: Z0 + 10.5 * PITCH, r: 105 };
const SPIRE = { x: X0 + 13.5 * PITCH, z: Z0 + 14.5 * PITCH, h: 372 }, LEDGER = { x: X0 + 11.5 * PITCH, z: Z0 + 16.5 * PITCH };
const HIDDEN = { x: 700, z: -4100 }, WORLD_R = 5600, HWY_Z = Z0 + 4 * PITCH, SPAN_Z = 0;
const RAIL = { x0: X0 + 6 * PITCH, x1: X0 + 16 * PITCH, z0: Z0 + 6 * PITCH, z1: Z0 + 22 * PITCH, y: 15 };
const ZONE = { plaza: 0, park: 1, lawn: 2, yard: 3, lot: 4, none: 5 };
const zoneMap = new Uint8Array(NX * NZ).fill(ZONE.none);

/* ---- terrain: sea bed, islands and the northern range ---- */
const TER = { n: 170, size: 14000, h: null };
function terrainRaw(x, z) {
  let h = -46; const north = smooth(-1880, -3300, z), nn = fbm2(x * .0011 + 3, z * .0011 + 8, 5), r = 1 - Math.abs(2 * fbm2(x * .0016, z * .0016, 4) - .95) * 1.6;
  if (z < -1820) h = lerp(-22, 0, smooth(-1820, -1950, z)) + north * (nn * 620 + Math.max(r, 0) * 420 * smooth(-2300, -4300, z)) - 6;
  const cr = Math.hypot(x - HIDDEN.x, z - HIDDEN.z); if (cr < 700) h = lerp(120, h, smooth(260, 700, cr));
  for (const [ix, iz, ir, ih] of [[-2700, 2600, 480, 130], [900, 3200, 620, 190], [3300, 900, 520, 150], [3200, -900, 420, 90], [-4600, 1500, 500, 170]]) { const d = Math.hypot(x - ix, z - iz) / ir; if (d < 1.4) h = Math.max(h, -46 + (ih + 46) * Math.pow(Math.max(0, 1 - d / 1.4), 1.1) * (.7 + .6 * nn) + 12 * smooth(1.2, .9, d)); }
  if (x > -3900 && x < 2250 && Math.abs(z) < 1812) h = Math.min(h, -40);
  return h;
}
function terrainH(x, z) {
  const s = TER.size / TER.n, u = (x + TER.size / 2) / s, v = (z + TER.size / 2) / s, i = clamp(Math.floor(u), 0, TER.n - 1), j = clamp(Math.floor(v), 0, TER.n - 1), a = u - i, b = v - j, w = TER.n + 1, H = TER.h;
  const h00 = H[j * w + i], h10 = H[j * w + i + 1], h01 = H[(j + 1) * w + i], h11 = H[(j + 1) * w + i + 1];
  return a + b < 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
}

/* ---- collision grid ---- */
const CELL = 60, grid = new Map(), buildings = [], gk = (i, j) => (i + 500) * 2000 + j + 500;
function addCollider(x0, x1, y0, y1, z0, z1, b) {
  const c = { x0, x1, y0, y1, z0, z1, b, on: true, tag: 0 };
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = gk(i, j); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(c); }
  if (b) b.cols.push(c); return c;
}
let qTag = 0;
function eachCollider(x, z, r, fn) {
  qTag++; for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const l = grid.get(gk(i, j)); if (l) for (const c of l) if (c.on && c.tag !== qTag) { c.tag = qTag; fn(c); } }
}
/* Pushes a sphere out of every box it touches. Returns the last box hit and its surface direction. */
const HIT = { c: null, n: V(), depth: 0 };
function collide(p, r) {
  HIT.c = null; HIT.depth = 0;
  eachCollider(p.x, p.z, r + 1, c => {
    if (p.y + r < c.y0 || p.y - r > c.y1) return; const qx1 = clamp(p.x, c.x0, c.x1), qy1 = clamp(p.y, c.y0, c.y1), qz1 = clamp(p.z, c.z0, c.z1);
    let dx = p.x - qx1, dy = p.y - qy1, dz = p.z - qz1; const d2 = dx * dx + dy * dy + dz * dz; if (d2 > r * r) return;
    if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.y += dy * k; p.z += dz * k; HIT.n.set(dx / d, dy / d, dz / d); HIT.depth = r - d; }
    else { const a = [p.x - c.x0, c.x1 - p.x, p.z - c.z0, c.z1 - p.z, c.y1 - p.y]; let m = 0; for (let i = 1; i < 5; i++) if (a[i] < a[m]) m = i; const s = a[m] + r; HIT.n.set(m === 0 ? -1 : m === 1 ? 1 : 0, m === 4 ? 1 : 0, m === 2 ? -1 : m === 3 ? 1 : 0); p.addScaledVector(HIT.n, s); HIT.depth = s; }
    HIT.c = c;
  });
  return HIT.c;
}
const iceSpots = []; // frozen patches on the water, solid enough to stand on
function groundAt(x, z, y) {
  let g; if (onSlab(x, z)) { g = 0; if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r - 2 && !iceAt(x, z)) g = -.6; } else { g = terrainH(x, z); if (g < WATER) g = iceAt(x, z) ? WATER + .3 : WATER - 2.4; }
  eachCollider(x, z, .3, c => { if (x > c.x0 - .3 && x < c.x1 + .3 && z > c.z0 - .3 && z < c.z1 + .3 && c.y1 <= y + .7 && c.y1 > g) g = c.y1; });
  return g;
}
const iceAt = (x, z) => iceSpots.some(s => s.t > 0 && Math.hypot(x - s.x, z - s.z) < s.r);
const overWater = (x, z) => !onSlab(x, z) && terrainH(x, z) < WATER;
/* Ray against buildings, ground and sea. */
function raycast(o, d, max) {
  let best = max, hit = null, nx = 0, ny = 0, nz = 0; const step = CELL * .5; let li = null;
  for (let s = 0; s <= best + step; s += step) {
    const i = Math.floor((o.x + d.x * s) / CELL), j = Math.floor((o.z + d.z * s) / CELL); if (li === i * 9999 + j) continue; li = i * 9999 + j;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = grid.get(gk(i + a, j + b)); if (!l) continue;
      for (const c of l) {
        if (!c.on) continue; let t0 = 0, t1 = best, ax = -1, sg = 0;
        const S = (p, v, lo, hi, k) => { if (Math.abs(v) < 1e-7) return p > lo && p < hi; let a = (lo - p) / v, b = (hi - p) / v, g = -1; if (a > b) { const t = a; a = b; b = t; g = 1; } if (a > t0) { t0 = a; ax = k; sg = g; } if (b < t1) t1 = b; return t0 <= t1; };
        if (S(o.x, d.x, c.x0, c.x1, 0) && S(o.y, d.y, c.y0, c.y1, 1) && S(o.z, d.z, c.z0, c.z1, 2) && t0 > 0 && t0 < best) { best = t0; hit = c; nx = ax === 0 ? sg : 0; ny = ax === 1 ? sg : 0; nz = ax === 2 ? sg : 0; }
      }
    }
  }
  let type = hit ? 'box' : null;
  if (d.y < -.001) { const t = -o.y / d.y; if (t > 0 && t < best && onSlab(o.x + d.x * t, o.z + d.z * t)) { best = t; hit = null; type = 'ground'; nx = 0; ny = 1; nz = 0; } else { const w = (WATER - o.y) / d.y; if (w > 0 && w < best) { best = w; hit = null; type = 'water'; nx = 0; ny = 1; nz = 0; } } }
  if (o.z + d.z * best < -1850 || o.z < -1850) for (let s = 0; s < best; s += 25) { const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s; if (!onSlab(x, z) && y < terrainH(x, z)) { best = s; hit = null; type = 'ground'; nx = 0; ny = 1; nz = 0; break; } }
  return { t: best, type, c: hit, n: V(nx, ny, nz), p: V(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best) };
}

/* ---- merged coloured geometry for props and vehicles ---- */
function part(g, col, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, em = 0) { return { g, col, em, m: new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(sx, sy, sz)) }; }
function merge(parts) {
  const P = [], N = [], C = [], c = new T.Color(), nm = new T.Matrix3(), v = V();
  for (const p of parts) { const g = p.g.index ? p.g.toNonIndexed() : p.g, a = g.attributes.position, n = g.attributes.normal; nm.getNormalMatrix(p.m); c.set(p.col); const fl = p.m.determinant() < 0;
    for (let i = 0; i < a.count; i++) { const k = fl ? i - i % 3 + (2 - i % 3) : i; v.fromBufferAttribute(a, k).applyMatrix4(p.m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, k).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); C.push(c.r, c.g, c.b, p.em); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('aCol', new T.Float32BufferAttribute(C, 4)); return g;
}
const GB = new T.BoxGeometry(1, 1, 1), GC = new T.CylinderGeometry(.5, .5, 1, 14), GCO = new T.ConeGeometry(.5, 1, 14), GS = new T.SphereGeometry(.5, 16, 12), GI = new T.IcosahedronGeometry(.5, 1), GI0 = new T.IcosahedronGeometry(.5, 0), GT = new T.TorusGeometry(.5, .08, 8, 28);
/* aCol.a is glow. Instance colour only tints white parts, so tyres and glass keep their own colour. */
function propMat(p = {}, o = {}) {
  return patch(new T.MeshStandardMaterial(Object.assign({ roughness: .55, metalness: .15 }, p)), Object.assign({
    key: 'prop' + (o.k || ''), vPars: 'attribute vec4 aCol;varying vec4 vAC;' + (o.vp || ''), vBegin: 'vAC=aCol;' + (o.vb || ''), fPars: 'varying vec4 vAC;' + (o.fp || ''),
    fColor: `{vec3 tint=diffuseColor.rgb;float wh=step(.97,min(vAC.r,min(vAC.g,vAC.b)));diffuseColor.rgb=mix(vAC.rgb,tint,wh);}` + (o.fc || ''), fEmis: `totalEmissiveRadiance+=vAC.rgb*vAC.a*${o.nightOnly ? '(.12+uNight*1.6)' : '1.'};` + (o.fe || ''),
  }, o));
}

/* ---- facade shader: windows, rooms behind the glass, night lights and battle damage ---- */
const FACADE = {
  key: 'fac', uniforms: { uDmg: U.uDmg },
  vPars: 'attribute vec4 iData;varying vec3 vLP,vLN,vLV,vSz;varying vec4 vDt;',
  vBegin: `{mat4 im=mat4(1.);
   #ifdef USE_INSTANCING
    im=instanceMatrix;
   #endif
   vSz=vec3(length(im[0].xyz),length(im[1].xyz),length(im[2].xyz));vLP=position*vSz;vLN=normal;vDt=iData;
   vec3 wv=(modelMatrix*im*vec4(position,1.)).xyz-cameraPosition;vLV=vec3(dot(wv,im[0].xyz)/vSz.x,dot(wv,im[1].xyz)/vSz.y,dot(wv,im[2].xyz)/vSz.z);}`,
  fPars: `uniform vec4 uDmg[24];varying vec3 vLP,vLN,vLV,vSz;varying vec4 vDt;float gR,gM;vec3 gE;
  vec3 facade(vec3 tint){
   vec3 n=normalize(vLN);float st=floor(vDt.x+.5),sd=vDt.y;gE=vec3(0);gM=0.;gR=.85;vec3 alb=tint;float dist=length(vLV);
   if(abs(n.y)>.5){float g=n2(vWP.xz*1.7)*.12+n2(vWP.xz*.21)*.2;alb=mix(vec3(.2,.205,.21),tint*.55,.35)*(.75+g);vec2 e=vSz.xz*.5-abs(vLP.xz);float ed=min(e.x,e.y);alb=mix(tint*.8,alb,smoothstep(.35,.45,ed));gR=mix(.9,.35,uWet);return alb*mix(1.,.6,uWet);}
   vec3 t=normalize(vec3(n.z,0.,-n.x));float wdt=vSz.x*abs(t.x)+vSz.z*abs(t.z);
   vec2 uv=vec2(dot(vLP,t)+wdt*.5,vLP.y);
   float cw=3.,fh=3.7;vec4 m=vec4(.12,.88,.18,.84);vec3 fr=tint;float gl=.0;
   if(st<.5){cw=1.9;fh=3.9;m=vec4(.035,.965,.17,.975);gl=1.;fr=tint*.5+.06;}
   else if(st<1.5){cw=3.4;fh=3.7;m=vec4(.26,.74,.24,.8);}
   else if(st<2.5){cw=2.8;fh=3.4;m=vec4(.3,.7,.26,.78);float br=n2(uv*vec2(4.,13.));fr=tint*(.78+.3*br);}
   else if(st<3.5){cw=6.;fh=3.8;m=vec4(.0,1.,.34,.86);gl=.6;}
   else if(st<4.5){cw=2.6;fh=3.8;m=vec4(.24,.76,.12,.9);float fin=smoothstep(.36,.5,abs(fract(uv.x/cw)-.5));fr=tint*(.8+.35*fin);}
   else if(st<5.5){cw=9.;fh=8.;m=vec4(.2,.8,.55,.75);fr=tint*(.8+.2*step(.5,fract(uv.x*1.6)));}
   else if(st<6.5){cw=4.;fh=3.1;m=vec4(.3,.7,.3,.75);}
   else {fr=tint*(.85+.15*step(.5,fract(uv.y*1.3)));gM=.35;gR=.6;return fr;}
   float cn=max(1.,floor(wdt/cw+.5));cw=wdt/cn;vec2 c=uv/vec2(cw,fh);vec2 id=floor(c),f=fract(c);vec2 fw=max(fwidth(c),1e-4);
   if(st<5.5&&uv.y<fh&&vDt.w>.5){m=vec4(.06,.94,.05,.8);gl=max(gl,.4);}
   vec2 aa=min(fw*.8,vec2(.5));vec2 lo=smoothstep(m.xz-aa,m.xz+aa,f),hi=smoothstep(m.yw+aa,m.yw-aa,f);if(st>2.5&&st<3.5){lo.x=1.;hi.x=1.;}
   float win=lo.x*lo.y*hi.x*hi.y;float avg=(m.y-m.x)*(m.w-m.z);float far=smoothstep(.35,1.1,max(fw.x,fw.y));win=mix(win,avg,far);
   float r1=h21(id+sd*91.7),r2=h21(id*1.7+sd*37.1+5.),fl=h21(vec2(id.y,sd*53.));
   float on=step(1.-(.16+.5*step(.72,fl)+.22*vDt.z),r1);vec3 lc=mix(vec3(1.,.66,.34),vec3(.78,.9,1.),step(.62,r2));if(fl>.9)lc=vec3(.95,.97,1.);
   float grime=n2(uv*vec2(.35,.06)+sd*9.)*.22+n2(uv*2.3)*.07;fr*=(1.02-grime);fr*=1.-.35*uWet;
   // street-level shadowing and floor lines
   fr*=mix(.72,1.,smoothstep(0.,14.,vWP.y));
   vec3 room=vec3(0);
   #ifdef ROOMS
   if(dist<260.&&far<.95){vec3 v=normalize(vLV);vec3 rd=vec3(dot(v,t),v.y,max(-dot(v,n),.02));float rw=cw*2.;float ph=(mod(id.x,2.)+f.x)*cw;vec3 p=vec3(ph,f.y*fh,0.);vec3 rs=vec3(rw,fh,4.5);
    vec3 tt=(step(vec3(0),rd)*rs-p)/(rd+sign(rd)*1e-4+1e-5);float k=min(tt.x,min(tt.y,tt.z));vec3 q=p+rd*k;vec3 wl=mix(vec3(.55,.5,.44),vec3(.4,.46,.52),r2);
    if(k==tt.y)wl=rd.y>0.?vec3(.8)+2.*step(.8,1.-abs(q.x/rw-.5)*4.)*step(abs(q.z-2.2),.4):vec3(.22,.18,.15);else if(k==tt.z)wl*=.8-.5*step(q.y,1.1)*step(.4,h21(vec2(floor(q.x*1.2),id.y)));
    wl*=1.-.12*q.z;float bl=step(.55,r2)*step(1.-r1*.7,f.y);room=mix(wl,vec3(.6,.57,.5),bl);room=mix(room,vec3(.5),smoothstep(170.,260.,dist));}
   else room=vec3(.45);
   #else
   room=vec3(.34+.22*n2(f*3.+id))*(.7+.4*f.y);
   #endif
   vec3 g=mix(vec3(.018,.024,.03),tint*.42,gl);float dl=(1.-uNight);
   alb=mix(fr,g+room*.10*dl*(1.-gl*.8),win);gR=mix(.82,mix(.1,.055,gl),win);gM=mix(st<.5?.5:0.,mix(.25,.82,gl),win);
   gE=win*room*lc*on*(uNight*1.5+.05*dl);gE+=win*lc*on*uNight*far*.12;
   float dk=smoothstep(.4,.0,abs(f.x-.5))*step(uv.y,fh)*step(st,5.5)*vDt.w;gE+=dk*win*vec3(1.,.72,.42)*uNight*.9;
   return alb;}
  vec3 damage(vec3 alb){ if(vDt.z<-.5||vDt.z>-.0001)return alb;float k=0.,rim=0.;
   for(int i=0;i<NDMG;i++){vec4 s=uDmg[i];if(s.w<=0.)continue;float d=distance(vWP,s.xyz)/s.w;if(d<1.5){float n=n3(vWP*.9)*.55+n3(vWP*.28)*.5-.5;float h=smoothstep(1.02,.94,d+n*.7);k=max(k,h);rim=max(rim,smoothstep(1.45,.9,d+n*.6));}}
   if(rim<=0.)return alb;float slab=smoothstep(.36,.42,abs(fract(vLP.y/3.7)-.5));vec3 inn=mix(vec3(.025,.022,.02),vec3(.17,.16,.15),slab*.8)*(.5+n3(vWP*1.7));
   float em=smoothstep(.62,.8,n3(vWP*.7+vec3(0,-uTime*.35,0)));alb=mix(alb*mix(1.,.22,rim),inn,k);gE*=1.-rim;gE+=k*em*vec3(2.6,.62,.1)*(1.-slab);gR=mix(gR,.95,rim);gM*=1.-rim;return alb;}`,
  fColor: 'diffuseColor.rgb=damage(facade(diffuseColor.rgb));', fRough: 'roughnessFactor=gR;', fMetal: 'metalnessFactor=gM;', fEmis: 'totalEmissiveRadiance+=gE;',
};
let facadeMat, roofMat;

/* ---- building generator ---- */
const chunks = [], CH_W = 6;
const chunkOf = (x, z) => { const i = Math.floor((x - X0) / (PITCH * CH_W)), j = Math.floor((z - Z0) / (PITCH * CH_W)), k = i + '_' + j; let c = chunks.find(q => q.k === k); if (!c) chunks.push(c = { k, lists: { box: [], oct: [], roof: [] }, mesh: {} }); return c; };
let R = rng(20261);
const rr = (a, b) => a + R() * (b - a), rp = a => a[Math.floor(R() * a.length)];
const GLASS = [[.34, .52, .58], [.3, .42, .56], [.52, .44, .34], [.36, .4, .45], [.28, .48, .47], [.46, .52, .58]], STONE = [[.66, .6, .51], [.58, .56, .53], [.7, .66, .59], [.5, .48, .47], [.62, .5, .41]], BRICK = [[.45, .24, .18], [.52, .33, .24], [.38, .25, .21], [.56, .43, .33]], PAINT = [[.78, .74, .65], [.6, .68, .7], [.75, .62, .5], [.68, .72, .6], [.83, .82, .78], [.55, .45, .42]], ROOF = [[.26, .2, .18], [.32, .23, .19], [.2, .22, .24], [.36, .2, .16]];
function newBuilding(x, z, w, d, h, kind) { const b = { id: buildings.length, x, z, w, d, h, kind, cols: [], parts: [], hp: 0, max: 0, alive: true, dmg: 0, fall: 0 }; b.max = b.hp = kind === 'house' ? 70 : kind === 'landmark' ? Infinity : clamp(w * d * h / 90, 160, 4200); buildings.push(b); return b; }
function addPart(b, type, x, y, z, w, h, d, ry, style, col, solid = true, street = 0) {
  const c = chunkOf(b.x, b.z), L = c.lists[type], p = { c, type, i: L.length, x, y, z, w, h, d, ry }; L.push({ p, style, col, seed: R(), street }); b.parts.push(p);
  if (solid) { const ex = ry ? Math.abs(Math.cos(ry)) * w / 2 + Math.abs(Math.sin(ry)) * d / 2 : w / 2, ez = ry ? Math.abs(Math.cos(ry)) * d / 2 + Math.abs(Math.sin(ry)) * w / 2 : d / 2, k = type === 'oct' ? .93 : 1; addCollider(x - ex * k, x + ex * k, y, y + h, z - ez * k, z + ez * k, b); }
  return p;
}
const spawnFires = [], roofSpots = [], beacons = [], signSpots = [];
function tower(x, z, w, d, h) {
  const b = newBuilding(x, z, w, d, h, 'tower'), t = R(), roofBits = (y, W, D) => { for (let i = 0; i < 3; i++) { const a = rr(3, W * .3), c = rr(3, D * .3), e = rr(2, 5); addPart(b, 'box', x + rr(-.3, .3) * W, y, z + rr(-.3, .3) * D, a, e, c, 0, 7, [.45, .46, .48], false); } };
  if (t < .3) { const g = rp(GLASS), p = Math.min(rr(12, 22), h * .3); addPart(b, 'box', x, 0, z, w, p, d, 0, R() < .5 ? 1 : 0, rp(STONE), true, 1); addPart(b, 'box', x, p, z, w * .84, h - p, d * .84, 0, 0, g); if (h > 120) { addPart(b, 'box', x, h, z, w * .6, 9, d * .6, 0, 7, [.4, .42, .45]); addPart(b, 'box', x, h + 9, z, 1.1, rr(20, 45), 1.1, 0, 7, [.6, .6, .62], false); } else roofBits(h, w * .84, d * .84); }
  else if (t < .55) { const col = rp(STONE); let y = 0, W = w, D = d; const n = h > 110 ? 4 : 3; for (let i = 0; i < n; i++) { const hh = h * [.46, .26, .17, .11][i] * (n === 3 ? 1.12 : 1); addPart(b, 'box', x, y, z, W, hh, D, 0, 4, col, true, i ? 0 : 1); y += hh; W *= .78; D *= .78; } addPart(b, 'oct', x, y, z, W * .5, h * .06, W * .5, 0, 7, [.42, .5, .46]); if (h > 130) addPart(b, 'box', x, y + h * .06, z, .9, 26, .9, 0, 7, [.7, .68, .6], false); }
  else if (t < .72) { const s = Math.min(w, d), g = rp(GLASS); addPart(b, 'box', x, 0, z, w, 9, d, 0, 0, g, true, 1); addPart(b, 'oct', x, 9, z, s * .96, h - 9, s * .96, PI / 8, 0, g); addPart(b, 'oct', x, h, z, s * .62, 7, s * .62, PI / 8, 7, [.5, .52, .55]); }
  else if (t < .87) { const col = rp(STONE); addPart(b, 'box', x, 0, z, w * .94, h, d * .94, 0, 3, col, true, 1); roofBits(h, w * .9, d * .9); }
  else { const g = rp(GLASS), g2 = rp(GLASS); addPart(b, 'box', x - w * .22, 0, z, w * .5, h, d * .92, 0, 0, g, true, 1); addPart(b, 'box', x + w * .24, 0, z, w * .46, h * rr(.6, .85), d * .8, 0, 3, g2, true, 1); }
  if (h > 150) beacons.push([x, h + 12, z]); if (h > 60 && R() < .5) signSpots.push([x, z, w, d, h]); roofSpots.push(b); return b;
}
function block4(x, z, s, fn) { for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++) fn(x + (a - .5) * s, z + (c - .5) * s, a, c); }
function genBlock(i, j) {
  const x = X0 + (i + .5) * PITCH, z = Z0 + (j + .5) * PITCH, k = i + j * NX; if (x > 380 && x < 620) return;
  zoneMap[k] = ZONE.plaza; const near = (p, r) => Math.hypot(x - p.x, z - p.z) < r;
  if (i >= PARK.i0 && i <= PARK.i1 && j >= PARK.j0 && j <= PARK.j1) { zoneMap[k] = ZONE.park; return; }
  if (near(SPIRE, 30) || near(LEDGER, 30)) return;
  const dc = Math.hypot((x + 380) / 620, z / 640), de = Math.hypot((x - 1000) / 300, (z + 180) / 420), rail = (Math.abs(x - RAIL.x0) < 90 || Math.abs(x - RAIL.x1) < 90) && (Math.abs(z - RAIL.z0) < 90 || Math.abs(z - RAIL.z1) < 90);
  if (rail) { zoneMap[k] = ZONE.park; return; }
  const core = Math.max(Math.exp(-dc * dc * 1.5), .62 * Math.exp(-de * de * 1.4));
  if (z > 1180 && x < 300 && !(x < -1500 && z > 1500)) { // docks
    zoneMap[k] = ZONE.yard; if (z > 1640 && R() < .5) return; if (R() < .55) { const h = rr(9, 17), b = newBuilding(x, z, 84, 60, h, 'shed'); addPart(b, 'box', x, 0, z, 84, h, 60, 0, 5, rp([[.5, .52, .52], [.45, .33, .28], [.35, .43, .48], [.55, .5, .4]])); }
    else for (let a = 0; a < 5; a++) for (let c = 0; c < 3; c++) if (R() < .75) { const n = 1 + Math.floor(R() * 3), cx = x - 36 + a * 17, cz = z - 28 + c * 26, b = newBuilding(cx, cz, 13, 5, n * 3, 'house'); for (let e = 0; e < n; e++) addPart(b, 'box', cx, e * 2.9, cz, 12.5, 2.8, 5, 0, 7, rp([[.62, .27, .16], [.2, .36, .46], [.66, .5, .2], [.3, .42, .3], [.6, .6, .58]])); }
    return;
  }
  if (core > .34) { if (R() < .1) { zoneMap[k] = ZONE.park; return; } const H = 42 + 270 * core * core; if (R() < .24) tower(x, z, rr(58, 76), rr(58, 76), H * rr(.8, 1.18)); else block4(x, z, 47, (a, c) => { if (R() < .93) tower(a, c, rr(33, 42), rr(33, 42), H * rr(.45, 1.12)); }); return; }
  if (core > .11 || (x < 380 && Math.abs(z) < 1000 && R() < .55)) { // mid-rise
    if (R() < .08) { zoneMap[k] = ZONE.lot; return; }
    block4(x, z, 47, (a, c) => { const w = rr(32, 42), d = rr(32, 42), h = rr(16, 46) * (1 + core * 1.6), b = newBuilding(a, c, w, d, h, 'mid'), s = rp([1, 2, 2, 3, 4, 1]), col = s === 2 ? rp(BRICK) : rp(STONE); addPart(b, 'box', a, 0, c, w, h, d, 0, s, col, true, 1); if (R() < .4) addPart(b, 'box', a, h, c, w * .7, rr(4, 9), d * .7, 0, s, col); addPart(b, 'box', a + rr(-9, 9), h, c + rr(-9, 9), 4, 3, 5, 0, 7, [.5, .5, .5], false); if (R() < .35) { const tx = a + rr(-10, 10), tz = c + rr(-10, 10); addPart(b, 'oct', tx, h + 2.5, tz, 5, 5.5, 5, 0, 7, [.36, .25, .18], false); addPart(b, 'box', tx, h, tz, 3, 2.6, 3, 0, 7, [.25, .25, .25], false); } roofSpots.push(b); }); return;
  }
  zoneMap[k] = ZONE.lawn; // homes
  if (R() < .06) { zoneMap[k] = ZONE.park; return; }
  for (let a = 0; a < 4; a++) for (let c = 0; c < 2; c++) { const hx = x - 36 + a * 24, hz = z + (c ? 27 : -27), w = rr(11, 15), d = rr(10, 14), h = R() < .4 ? 3.4 : 6.4, b = newBuilding(hx, hz, w, d, h, 'house'), col = rp(PAINT), rc = rp(ROOF); addPart(b, 'box', hx, 0, hz, w, h, d, 0, 6, col); addPart(b, 'roof', hx, h, hz, w * 1.12, rr(3, 4.4), d * 1.14, 0, 7, rc, false); if (R() < .6) { addPart(b, 'box', hx + w * .5 + 2.6, 0, hz, 5.4, 3, d * .62, 0, 6, col); addPart(b, 'roof', hx + w * .5 + 2.6, 3, hz, 6.2, 1.8, d * .7, 0, 7, rc, false); } }
}
const roofGeo = (() => { const s = new T.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(0, 1); const g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -.5); return g; })();
function buildChunks() {
  facadeMat = patch(new T.MeshStandardMaterial({ envMapIntensity: 1.15 }), FACADE); facadeMat.defines = Object.assign(facadeMat.defines || {}, { NDMG: Q.dmg }); if (Q.interior) facadeMat.defines.ROOMS = 1;
  roofMat = stdMat({ roughness: .9 }, { key: 'roof', fColor: 'diffuseColor.rgb*=(.75+.35*n2(vWP.xz*vec2(3.,9.)))*(1.-.35*uWet);' });
  const box = new T.BoxGeometry(1, 1, 1); box.translate(0, .5, 0); const oct = new T.CylinderGeometry(.541, .541, 1, 8, 1).toNonIndexed(); oct.translate(0, .5, 0); oct.computeVertexNormals();
  for (const c of chunks) for (const t of ['box', 'oct', 'roof']) {
    const L = c.lists[t]; if (!L.length) continue; const g = (t === 'box' ? box : t === 'oct' ? oct : roofGeo).clone(), m = new T.InstancedMesh(g, t === 'roof' ? roofMat : facadeMat, L.length), dt = new Float32Array(L.length * 4), col = new T.Color();
    L.forEach((l, i) => { setPart(m, l.p, 1, 0); m.setColorAt(i, col.setRGB(...l.col)); dt.set([l.style, l.seed, 0, l.street], i * 4); });
    g.setAttribute('iData', new T.InstancedBufferAttribute(dt, 4)); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); m.computeBoundingBox && m.computeBoundingBox(); c.mesh[t] = m; scene.add(m);
  }
}
const _pm = new T.Matrix4(), _pq = new T.Quaternion(), _pp = V(), _ps = V();
function setPart(m, p, k, drop, tx = 0, tz = 0) { _pq.setFromEuler(_eu.set(tx, p.ry, tz)); _pm.compose(_pp.set(p.x + tz * -p.y * .6, p.y - drop, p.z + tx * p.y * .6), _pq, _ps.set(p.w * k, p.h * k, p.d * k)); m.setMatrixAt(p.i, _pm); m.instanceMatrix.needsUpdate = true; }

/* ---- damage, collapse and rebuilding ---- */
let dmgI = 0; const falling = [], ruined = [];
function scar(b, p, r) {
  U.uDmg.value[dmgI % Q.dmg].set(p.x, p.y, p.z, r); dmgI++;
  if (b && !b.dmg) { b.dmg = 1; b.parts.forEach(q => { const m = q.c.mesh[q.type]; if (!m) return; m.geometry.attributes.iData.setZ(q.i, -.25); m.geometry.attributes.iData.needsUpdate = true; }); ruined.push({ b, t: 150 }); }
}
function hurtBuilding(b, amt, p, r = 5) {
  if (!b || !b.alive) return; scar(b, p, r); if (b.max === Infinity) return; b.hp -= amt; if (G.mission) G.mission.collateral += amt * .02;
  if (b.hp <= 0) collapse(b);
}
function collapse(b) {
  if (!b.alive) return; b.alive = false; b.fall = 0; b.cols.forEach(c => c.on = false); b.tx = rnd(-.12, .12); b.tz = rnd(-.12, .12); falling.push(b); ruined.push({ b, t: 170 }); if (G.mission) G.mission.collateral += 25; if (G.wrack) Wrack.onCollapse(b);
  const v = clamp(b.h / 60, .3, 3); SFX.collapse(V(b.x, b.h * .3, b.z), v); addShake(v * .5, V(b.x, 5, b.z), 250);
  for (let i = 0; i < 14 * v + 6; i++) FX.debris(V(b.x + rnd(-.5, .5) * b.w, rnd(.1, 1) * b.h, b.z + rnd(-.5, .5) * b.d), V(rnd(-12, 12), rnd(2, 16), rnd(-12, 12)), rnd(.8, 3.4));
}
function updateBuildings(dt) {
  for (let i = falling.length - 1; i >= 0; i--) {
    const b = falling[i]; b.fall += dt; const T0 = 1 + Math.sqrt(b.h) * .32, k = clamp(b.fall / T0), drop = k * k * (b.h + 26);
    b.parts.forEach(p => { const m = p.c.mesh[p.type]; if (m) setPart(m, p, k >= 1 ? 0 : 1, drop, b.tx * k, b.tz * k); });
    if (rnd() < .7) { const a = rnd(TAU); FX.dust(V(b.x + Math.cos(a) * b.w * .6, rnd(1, 6), b.z + Math.sin(a) * b.d * .6), V(Math.cos(a) * rnd(8, 20), rnd(2, 7), Math.sin(a) * rnd(8, 20)), rnd(8, 18), rnd(2, 4.5)); }
    if (k >= 1) { falling.splice(i, 1); b.rubble = FX.rubble(b); }
  }
  for (let i = ruined.length - 1; i >= 0; i--) { const r = ruined[i]; r.t -= dt; if (r.t < 0 && !G.mission && !G.wrack && Math.hypot(hero.pos.x - r.b.x, hero.pos.z - r.b.z) > 700) { ruined.splice(i, 1); if (!falling.includes(r.b)) repair(r.b); } }
}
function repair(b) { b.alive = true; b.hp = b.max; b.dmg = 0; b.cols.forEach(c => c.on = true); b.parts.forEach(p => { const m = p.c.mesh[p.type]; if (!m) return; setPart(m, p, 1, 0); m.geometry.attributes.iData.setZ(p.i, 0); m.geometry.attributes.iData.needsUpdate = true; }); if (b.rubble) { b.rubble(); b.rubble = null; } }
function repairAll() { falling.length = 0; ruined.forEach(r => repair(r.b)); ruined.length = 0; U.uDmg.value.forEach(d => d.set(0, -999, 0, 0)); }

/* ---- ground, sea, terrain ---- */
let waterMesh, zoneTex;
function buildGround() {
  zoneTex = new T.DataTexture(new Uint8Array(NX * NZ * 4), NX, NZ); for (let i = 0; i < NX * NZ; i++) { zoneTex.image.data[i * 4] = zoneMap[i] * 40; zoneTex.image.data[i * 4 + 3] = 255; } zoneTex.needsUpdate = true;
  const mat = stdMat({ roughness: .95 }, { key: 'street', uniforms: { uZone: { value: zoneTex }, uIce: U.uIce }, fPars: `uniform sampler2D uZone;uniform vec4 uIce[8];float gR2;vec3 gE2;
   vec3 street(){vec2 p=vWP.xz;gE2=vec3(0);gR2=.92;vec2 g=(p-vec2(${X0}.,${Z0}.))/${PITCH}.;vec2 id=floor(g),l=fract(g)*${PITCH}.;vec2 e=min(l,${PITCH}.-l);
    float n=n2(p*.7)*.5+n2(p*.09)*.5,fd=length(vWP-cameraPosition);float aa=max(fwidth(p.x)+fwidth(p.y),.02);float z=floor(texture2D(uZone,(id+.5)/vec2(${NX}.,${NZ}.)).r*255./40.+.5);
    vec3 c;float road=min(e.x,e.y);bool cross=e.x<8.&&e.y<8.;
    if(road<8.){c=vec3(.062,.064,.07)*(.8+.5*n);gR2=.85;float al=e.x<e.y?l.y:l.x,ac=road;
     float cr=max(e.x,e.y);if(!cross){float ln=smoothstep(.12+aa,.12,abs(ac-.28));c=mix(c,vec3(.62,.45,.1),ln*step(13.,cr)*.85);
      float ds=smoothstep(.09+aa,.09,abs(ac-4.))*step(fract(al/9.),.42)*step(13.,cr);c=mix(c,vec3(.62),ds*.8);
      float zb=step(8.8,cr)*step(cr,11.6)*step(.45,fract(ac*.9));c=mix(c,vec3(.66),zb*.75*(1.-smoothstep(.2,.8,aa)));}
     else c*=.94;}
    else if(road<12.){c=vec3(.33,.325,.315)*(.82+.3*n);vec2 s=abs(fract(p/1.5)-.5);c*=1.-.25*smoothstep(.47,.5,max(s.x,s.y))*(1.-smoothstep(.1,.5,aa));c=mix(c,vec3(.45),smoothstep(.3,.2,road-8.));}
    else if(z<.5){vec2 s=abs(fract(p/3.)-.5);c=vec3(.3,.295,.285)*(.75+.4*n);c*=1.-.2*smoothstep(.48,.5,max(s.x,s.y))*(1.-smoothstep(.2,.8,aa));}
    else if(z<2.5){float m=n2(p*.05)+n2(p*2.6)*.3;c=mix(vec3(.075,.14,.035),vec3(.15,.2,.06),m*.7);if(z<1.5){float pa=abs(sin(p.x*.03+sin(p.y*.021)*2.)*20.);c=mix(c,vec3(.42,.36,.27)*(.8+.3*n),smoothstep(2.6,1.8,pa)*step(road,99.));}
     else {float dr=step(abs(mod(l.x-12.-9.4,24.)-0.),3.)*step(e.y,28.);c=mix(c,vec3(.34),dr);}}
    else {c=vec3(.13,.13,.135)*(.7+.6*n);if(z>3.5){vec2 q=vec2(fract(l.x/3.),l.y);float k=smoothstep(.04+aa*.3,.03,abs(q.x-.5))*step(6.,mod(l.y,18.));c=mix(c,vec3(.6),k*.7);}else c=mix(c,vec3(.2,.15,.11),smoothstep(.55,.8,n2(p*.13))*.5);}
    float lk=distance(p,vec2(${LAKE.x}.,${LAKE.z}.))-${LAKE.r}.;lk+=sin(atan(p.y-(${LAKE.z}.),p.x-(${LAKE.x}.))*3.)*6.;if(lk<4.&&z>.5&&z<1.5){c=mix(vec3(.35,.3,.22),c,smoothstep(0.,4.,lk));if(lk<0.){c=vec3(.02,.05,.055);gR2=.06;}}
    // lamp light pooled on the road, plus wet reflections
    if(uNight>.02){vec2 a=abs(mod(l,40.)-20.);float d1=e.x<22.?length(vec2(e.x-7.5,a.y)):99.,d2=e.y<22.?length(vec2(e.y-7.5,a.x)):99.;float lp=exp(-d1*d1*.012)+exp(-d2*d2*.012);gE2+=c*vec3(1.,.74,.44)*lp*2.2*uNight+vec3(1.,.7,.4)*uNight*.012*(1.-smoothstep(300.,900.,fd));}
    float pud=smoothstep(.42,.62,n2(p*.11)+.15*n2(p*.9))*uWet;c*=mix(1.,.55,uWet);gR2=mix(gR2,mix(.38,.05,pud),uWet);
    for(int i=0;i<8;i++){vec4 s=uIce[i];if(s.w<=0.)continue;float d=distance(p,s.xy)/s.z;float k=smoothstep(1.,.75,d+n2(p*1.3)*.25)*s.w;c=mix(c,vec3(.7,.86,.95)*(.7+.4*n2(p*3.)),k);gR2=mix(gR2,.12,k);}
    return c;}`, fColor: 'diffuseColor.rgb=normal.y>-9.&&vWP.y>-.05?street():vec3(.2,.195,.185)*(.6+.5*n2(vWP.xy*.4+vWP.z*.3))*(vWP.y<-11.?.45:1.);if(vWP.y<=-.05){gR2=.9;gE2=vec3(0);}'.replace('normal.y>-9.&&', ''), fRough: 'roughnessFactor=gR2;', fEmis: 'totalEmissiveRadiance+=gE2;' });
  for (const [a, b] of [[-2032, 392], [608, 2072]]) { const m = new T.Mesh(new T.BoxGeometry(b - a, 40, 3624), mat); m.position.set((a + b) / 2, -20, 0); m.receiveShadow = true; scene.add(m); }
  const am = stdMat({ roughness: .9 }, { key: 'air', fPars: `float gE3;vec3 field(){vec2 p=vWP.xz;gE3=0.;float n=n2(p*.6)*.5+n2(p*.07)*.5;vec3 c=mix(vec3(.1,.16,.05),vec3(.17,.2,.08),n);float aa=max(fwidth(p.x)+fwidth(p.y),.02);
   for(int i=0;i<2;i++){float z=i==0?-420.:-180.;float d=abs(p.y-z);if(d<30.&&p.x>-3660.&&p.x<-2380.){c=vec3(.075)*(.8+.4*n);float w=smoothstep(.5+aa,.5,d)*step(fract(p.x/60.),.55);w+=step(24.,d)*step(d,25.2);w+=step(abs(abs(p.x+3020.)-610.),14.)*step(.5,fract(p.y/5.))*step(d,22.);c=mix(c,vec3(.68),clamp(w,0.,1.));gE3=step(29.,d)*step(fract(p.x/40.),.03);}}
   if(p.y>-60.&&p.y<420.&&p.x>-3500.&&p.x<-2380.){vec2 s=abs(fract(p/8.)-.5);c=vec3(.24)*(.75+.4*n)*(1.-.2*step(.485,max(s.x,s.y)));float y=smoothstep(.25+aa,.25,abs(p.y-20.));c=mix(c,vec3(.6,.42,.06),y);}
   return c*mix(1.,.6,uWet);}`, fColor: 'diffuseColor.rgb=vWP.y>-.05?field():vec3(.18);if(vWP.y<=-.05)gE3=0.;', fRough: 'roughnessFactor=mix(.92,.3,uWet);', fEmis: 'totalEmissiveRadiance+=gE3*vec3(.4,.8,1.)*(.2+3.*uNight);' });
  const a = new T.Mesh(new T.BoxGeometry(AIR.x1 - AIR.x0, 40, AIR.z1 - AIR.z0), am); a.position.set((AIR.x0 + AIR.x1) / 2, -20, 0); a.receiveShadow = true; scene.add(a);
  // terrain
  const n = TER.n, w = n + 1, s = TER.size / n, P = new Float32Array(w * w * 3), I = []; TER.h = new Float32Array(w * w);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const x = -TER.size / 2 + i * s, z = -TER.size / 2 + j * s, h = terrainRaw(x, z); TER.h[j * w + i] = h; P.set([x, h, z], (j * w + i) * 3); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * w + i; I.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); }
  const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.BufferAttribute(P, 3)); tg.setIndex(I); tg.computeVertexNormals();
  const tm = new T.Mesh(tg, stdMat({ roughness: .95 }, { key: 'ter', fPars: 'varying vec3 vTN;', vPars: 'varying vec3 vTN;', vNormal: 'vTN=normal;', fColor: `{float n=fbm(vWP.xz*.02),m=fbm(vWP.xz*.16);float sl=normalize(vTN).y;vec3 gr=mix(vec3(.07,.12,.035),vec3(.16,.17,.07),n);vec3 rk=mix(vec3(.17,.155,.14),vec3(.3,.28,.26),m);
    vec3 c=mix(rk,gr,smoothstep(.72,.9,sl+n*.12-.06));c=mix(vec3(.42,.37,.27),c,smoothstep(${WATER + 2}.,${WATER + 9}.,vWP.y+n*4.));c=mix(c,vec3(.82,.86,.92),smoothstep(430.,560.,vWP.y+n*140.)*smoothstep(.55,.8,sl));c*=.7+.6*m;diffuseColor.rgb=c*mix(1.,.65,uWet);}` })); tm.receiveShadow = true; scene.add(tm);
  // sea
  waterMesh = new T.Mesh(new T.PlaneGeometry(26000, 26000), stdMat({ color: 0x0a2a33, roughness: .09, metalness: 0, envMapIntensity: 1.3 }, { key: 'sea', uniforms: { uIce: U.uIce }, fPars: `uniform vec4 uIce[8];float gIce;
    vec2 wv(vec2 p){float t=uTime;vec2 g=vec2(0);float a=.55;for(int i=0;i<4;i++){float e=.12;float c=n2(p+t*.35);g+=a*vec2(n2(p+vec2(e,0)+t*.35)-c,n2(p+vec2(0,e)+t*.35)-c)/e;p=mat2(.8,.6,-.6,.8)*p*2.1+t*.21;a*=.62;}return g;}`,
    fColor: `gIce=0.;for(int i=0;i<8;i++){vec4 s=uIce[i];if(s.w<=0.)continue;float d=distance(vWP.xz,s.xy)/s.z;gIce=max(gIce,smoothstep(1.,.85,d+n2(vWP.xz*.5)*.18)*min(s.w,1.));}
     {float sh=smoothstep(.0,1.,n2(vWP.xz*.004));diffuseColor.rgb*=.7+.7*sh;float dq=length(vWP-cameraPosition);vec2 q=vWP.xz;float qx2=abs(q.x-500.);float foam=0.;if(abs(q.y)<1812.){foam=smoothstep(114.,119.,qx2)*step(qx2,122.);}diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.62,.62),foam*n2(q*.8+uTime*.4)*.8);
     float cp=smoothstep(.74,.86,n2(q*.09+uTime*.25)*.6+n2(q*.31-uTime*.3)*.4+.1*uWet);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6),cp*.14*(1.-smoothstep(200.,900.,dq)));
     vec3 ic=mix(vec3(.55,.78,.9),vec3(.9,.96,1.),n2(vWP.xz*.6)*n2(vWP.xz*4.)+.2);float ck=smoothstep(.03,.0,abs(n2(vWP.xz*.35)-.5));diffuseColor.rgb=mix(diffuseColor.rgb,ic*(1.-.4*ck),gIce);}`,
    fRough: 'roughnessFactor=mix(mix(.07,.22,uWet),.22,gIce);', fNormal: `{float d=length(vWP-cameraPosition);vec2 g=wv(vWP.xz*.16)*(1.-gIce*.9)*mix(.34,.05,smoothstep(60.,2600.,d));vec3 wn=normalize(vec3(-g.x,1.,-g.y));normal=normalize((viewMatrix*vec4(wn,0.)).xyz);}` }));
  waterMesh.rotation.x = -PI / 2; waterMesh.position.y = WATER; waterMesh.receiveShadow = true; scene.add(waterMesh);
}
function freezeWater(x, z, r) { let s = iceSpots.find(q => Math.hypot(q.x - x, q.z - z) < Math.max(6, q.r * .5)); if (s) { s.t = 22; s.r = Math.min(24, s.r + .5); } else { if (iceSpots.length >= 8) iceSpots.shift(); iceSpots.push({ x, z, r, t: 22 }); } }
function updateIce(dt) { for (let i = iceSpots.length - 1; i >= 0; i--) { iceSpots[i].t -= dt; if (iceSpots[i].t <= 0) iceSpots.splice(i, 1); } U.uIce.value.forEach((v, i) => { const s = iceSpots[i]; s ? v.set(s.x, s.z, s.r, clamp(s.t / 3)) : v.set(0, 0, 0, 0); }); }

/* ---- landmarks and set pieces ---- */
const LM = {}; const spanSegs = [];
function canvasTex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = T.SRGBColorSpace; return t; }
function buildLandmarks() {
  const add = (g, m, s = true) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = s; scene.add(o); return o; }, pm = LM.pm = propMat({ color: 0xffffff }, { nightOnly: true }), pmA = LM.pmA = propMat({ color: 0xffffff }, { k: 'a' });
  // Lantern Spire: a twisting glass tower that carries the city light
  const sp = newBuilding(SPIRE.x, SPIRE.z, 70, 70, 360, 'landmark'); addPart(sp, 'box', SPIRE.x, 0, SPIRE.z, 88, 8, 88, 0, 0, [.5, .52, .5], true, 1);
  for (let i = 0; i < 38; i++) { const k = i / 38, r = lerp(60, 21, Math.pow(k, .8)); addPart(sp, 'oct', SPIRE.x, 8 + i * 9, SPIRE.z, r, 8.7, r, i * .055, 0, [.4, .5, .5], i % 2 === 0); if (i % 2 === 0) sp.cols[sp.cols.length - 1].y1 += 9; }
  const lan = LM.lantern = new T.Group(); lan.position.set(SPIRE.x, 368, SPIRE.z); scene.add(lan);
  lan.add(new T.Mesh(merge([part(GS, 0xffd9a0, 0, 0, 0, 13, 13, 13, 0, 0, 0, 5), part(GT, 0xffffff, 0, 0, 0, 34, 34, 34, PI / 2), part(GT, 0xffffff, 0, 0, 0, 28, 28, 28, .4, .5), part(GC, 0x888888, 0, 26, 0, .8, 44, .8)]), pmA));
  LM.beam = new T.Mesh(new T.CylinderGeometry(60, 3, 900, 20, 1, true).translate(0, 450, 0).rotateX(PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uNight: U.uNight }, vertexShader: 'varying vec3 p,n,v;void main(){p=position;n=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);v=normalize(-m.xyz);gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec3 p,n,v;uniform float uNight;void main(){float e=pow(abs(dot(n,v)),1.6);gl_FragColor=vec4(vec3(1.,.82,.5)*e*.16*uNight*exp(-p.z*.0045),1.);}' })); lan.add(LM.beam); addCollider(SPIRE.x - 10, SPIRE.x + 10, 350, 374, SPIRE.z - 10, SPIRE.z + 10, sp);
  // The Harbor Ledger: the city newspaper, in an old lighthouse-topped tower
  const L = LEDGER, lb = newBuilding(L.x, L.z, 70, 70, 190, 'landmark'); let y = 0; [[80, 34], [58, 62], [42, 50], [26, 26]].forEach(([w, h], i) => { addPart(lb, 'box', L.x, y, L.z, w, h, w, 0, 4, [.72, .63, .48], true, i ? 0 : 1); y += h; }); addPart(lb, 'oct', L.x, y, L.z, 17, 20, 17, 0, 7, [.8, .78, .72]); y += 20;
  LM.lamp = new T.Mesh(merge([part(GC, 0xffe2a8, 0, 4, 0, 9, 8, 9, 0, 0, 0, 3), part(GCO, 0x2f6b62, 0, 11, 0, 15, 7, 15), part(GC, 0x2f6b62, 0, -.3, 0, 15, .8, 15)]), pmA); LM.lamp.position.set(L.x, y, L.z); scene.add(LM.lamp);
  const lt = canvasTex(1024, 128, (c, w, h) => { c.fillStyle = '#10181a'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd68a'; c.font = '700 84px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('THE HARBOR LEDGER', w / 2, h / 2 + 4); });
  const lm = new T.MeshBasicMaterial({ map: lt, color: 0xffffff }); for (let i = 0; i < 4; i++) { const m = new T.Mesh(new T.PlaneGeometry(56, 7), lm); const a = i * PI / 2; m.position.set(L.x + Math.sin(a) * 40.3, 29, L.z + Math.cos(a) * 40.3); m.rotation.y = a; scene.add(m); }
  // billboards with invented brands
  const ads = [['KITE COLA', '#e8613c', '#fff4dd'], ['NORTHPIER', '#173b4a', '#8fe0d2'], ['Saltglass', '#f0c24b', '#3a2412'], ['MARROW\nDYNAMICS', '#22282b', '#ff9d3a'], ['tidewater fm', '#6c2f55', '#ffd0c4'], ['Orchard Air', '#dfe8df', '#2b6b4f'], ['VOLTA', '#0e1513', '#bfff5b'], ['Hush Hotels', '#28324f', '#f7e2c2']];
  const at = canvasTex(1024, 1024, (c, W) => ads.forEach((a, i) => { const x = (i % 2) * 512, y = Math.floor(i / 2) * 256; c.fillStyle = a[1]; c.fillRect(x, y, 512, 256); c.fillStyle = a[2]; c.globalAlpha = .16; c.beginPath(); c.arc(x + 400, y + 200, 150, 0, 7); c.fill(); c.globalAlpha = 1; c.font = `800 ${a[0].length > 9 && !a[0].includes('\n') ? 72 : 88}px "Trebuchet MS", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; const ls = a[0].split('\n'); ls.forEach((s, k) => c.fillText(s, x + 256, y + 128 + (k - (ls.length - 1) / 2) * 90)); }));
  const n = Math.min(signSpots.length, 70), pg = new T.PlaneGeometry(1, 1), sm = new T.InstancedMesh(pg, new T.ShaderMaterial({ uniforms: { t: { value: at }, uNight: U.uNight, uFogCol: U.uFogCol, uFogD: U.uFogD }, vertexShader: 'attribute float ad;varying vec2 u;varying float d;void main(){u=vec2(uv.x*.5+mod(ad,2.)*.5,1.-(floor(ad/2.)+1.-uv.y)*.25);vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.);d=-m.z;gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform sampler2D t;uniform float uNight,uFogD;uniform vec3 uFogCol;varying vec2 u;varying float d;void main(){vec3 c=pow(texture2D(t,u).rgb,vec3(1.));gl_FragColor=vec4(mix(c*(.75+uNight*.75),uFogCol,1.-exp(-d*uFogD)),1.);}' }), n), ad = new Float32Array(n);
  for (let i = 0; i < n; i++) { const [x, z, w, d, h] = signSpots[i], s = Math.floor(R() * 4), a = s * PI / 2, W = Math.min(w, d) * .7, o = (s % 2 ? w : d) / 2 * 1.02 + .5; ad[i] = i % 8; _m.compose(V(x + Math.sin(a) * o, Math.min(h * .6, rr(20, 44)), z + Math.cos(a) * o), _q.setFromAxisAngle(UP, a), V(W, W / 2, 1)); sm.setMatrixAt(i, _m); } pg.setAttribute('ad', new T.InstancedBufferAttribute(ad, 1)); sm.computeBoundingSphere(); scene.add(sm);
  // Halden Span: the suspension bridge, in segments that can fall
  const sg = merge([part(GB, 0x3c4144, 0, -.6, 0, 20, 1.2, 25), part(GB, 0x17191b, 0, .02, 0, 20, .06, 16), part(GB, 0xc9a13a, 0, .06, 0, 7, .04, .25), part(GB, 0x9c4a35, 0, -1.9, -11.5, 20, 1.8, .8), part(GB, 0x9c4a35, 0, -1.9, 11.5, 20, 1.8, .8), part(GB, 0x8c8f90, 0, .7, -12.2, 20, .15, .15), part(GB, 0x8c8f90, 0, .7, 12.2, 20, .15, .15), part(GB, 0x8c8f90, -9.9, .35, -12.2, .2, .9, .2), part(GB, 0x8c8f90, -9.9, .35, 12.2, .2, .9, .2)]);
  for (let i = 0; i < 12; i++) { const m = add(sg, pm); m.position.set(390 + i * 20, 0, SPAN_Z); spanSegs.push({ m, c: addCollider(380 + i * 20, 400 + i * 20, -2, 0, SPAN_Z - 12.5, SPAN_Z + 12.5, null), x: 390 + i * 20 }); }
  const tp = []; for (const x of [430, 570]) { for (const s of [-1, 1]) { tp.push(part(GB, 0x9c4a35, x, 24, SPAN_Z + s * 14, 5, 92, 4)); addCollider(x - 2.5, x + 2.5, -20, 70, SPAN_Z + s * 14 - 2, SPAN_Z + s * 14 + 2, null); } for (const yy of [22, 46, 67]) tp.push(part(GB, 0x9c4a35, x, yy, SPAN_Z, 3.4, 4, 28)); }
  for (const s of [-1, 1]) { const cy = x => x < 430 ? lerp(1, 69, (x - 340) / 90) : x > 570 ? lerp(69, 1, (x - 570) / 90) : 8 + 61 * Math.pow((x - 500) / 70, 2); for (let x = 340; x < 660; x += 10) { const a = cy(x), b = cy(x + 10), l = Math.hypot(10, b - a); tp.push(part(GB, 0x7d3a2a, x + 5, (a + b) / 2, SPAN_Z + s * 13.6, l + .3, .8, .8, 0, 0, Math.atan2(b - a, 10))); if (x > 380 && x < 620 && x % 10 === 0) tp.push(part(GB, 0x55595b, x, a / 2, SPAN_Z + s * 13, .16, a, .16)); } } add(merge(tp), pm);
  // second bridge, airport causeway, highway, maglev line
  const st = [], deck = (x0, x1, z, y, w, col = 0x3c4144) => { st.push(part(GB, col, (x0 + x1) / 2, y - .7, z, x1 - x0, 1.4, w), part(GB, 0x17191b, (x0 + x1) / 2, y + .02, z, x1 - x0, .06, w - 4)); for (const s of [-1, 1]) st.push(part(GB, 0x8a8d8e, (x0 + x1) / 2, y + .5, z + s * (w / 2 - .3), x1 - x0, 1, .35)); addCollider(x0, x1, y - 1.4, y, z - w / 2, z + w / 2, null); };
  deck(380, 620, Z0 + 23 * PITCH, 0, 25); for (let i = 0; i < 9; i++) { const k = i / 8, a = Math.sin(k * PI); st.push(part(GB, 0x5b6f74, 385 + k * 230, a * 34, Z0 + 23 * PITCH - 12, 31, 1.8, 1.8, 0, 0, Math.cos(k * PI) * .43), part(GB, 0x5b6f74, 385 + k * 230, a * 34, Z0 + 23 * PITCH + 12, 31, 1.8, 1.8, 0, 0, Math.cos(k * PI) * .43)); if (a > .1) st.push(part(GB, 0x5b6f74, 385 + k * 230, a * 17, Z0 + 23 * PITCH - 12, .5, a * 34, .5), part(GB, 0x5b6f74, 385 + k * 230, a * 17, Z0 + 23 * PITCH + 12, .5, a * 34, .5)); }
  deck(AIR.x1 - 8, -2024, 0, 0, 25); for (let x = -2280; x < -2030; x += 50) st.push(part(GB, 0x6d6f70, x, -14, 0, 5, 27, 18));
  deck(-2032, 2072, HWY_Z, 10, 21, 0x565a5c); for (let x = -1960; x < 2060; x += 60) st.push(part(GB, 0x6d6f70, x, x > 380 && x < 620 ? -10 : 4.6, HWY_Z, 2.4, x > 380 && x < 620 ? 38 : 9.4, 9));
  const rl = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), v = Math.abs(z1 - z0) > 1; st.push(part(GB, 0xb9bcba, (x0 + x1) / 2, RAIL.y - 1, (z0 + z1) / 2, v ? 3.4 : l, 1.8, v ? l : 3.4), part(GB, 0x5fd6c4, (x0 + x1) / 2, RAIL.y - .05, (z0 + z1) / 2, v ? .3 : l, .12, v ? l : .3, 0, 0, 0, .7)); addCollider(Math.min(x0, x1) - 1.7, Math.max(x0, x1) + 1.7, RAIL.y - 2, RAIL.y, Math.min(z0, z1) - 1.7, Math.max(z0, z1) + 1.7, null); for (let s = 30; s < l; s += 60) st.push(part(GB, 0x8b8e8d, lerp(x0, x1, s / l), RAIL.y / 2 - 1, lerp(z0, z1, s / l), 1.8, RAIL.y - 1.5, 1.8)); };
  const q = RAIL, c = 30; rl(q.x0, q.z0 + c, q.x0, q.z1 - c); rl(q.x1, q.z0 + c, q.x1, q.z1 - c); rl(q.x0 + c, q.z0, q.x1 - c, q.z0); rl(q.x0 + c, q.z1, q.x1 - c, q.z1);
  for (const [cx, cz, a0] of [[q.x0 + c, q.z0 + c, PI], [q.x1 - c, q.z0 + c, -PI / 2], [q.x1 - c, q.z1 - c, 0], [q.x0 + c, q.z1 - c, PI / 2]]) for (let i = 0; i < 6; i++) { const a = a0 + (i + .5) / 6 * PI / 2; st.push(part(GB, 0xb9bcba, cx + Math.cos(a) * c, q.y - 1, cz + Math.sin(a) * c, 8.4, 1.8, 3.4, 0, -a + PI / 2)); }
  // airport
  const T1 = newBuilding(-2700, 300, 420, 60, 22, 'landmark'); addPart(T1, 'box', -2700, 0, 300, 420, 20, 56, 0, 0, [.5, .6, .62], true, 1); addPart(T1, 'box', -2700, 20, 300, 440, 2, 70, 0, 7, [.8, .8, .78]); for (let i = 0; i < 4; i++) addPart(T1, 'box', -2850 + i * 100, 0, 235, 14, 10, 80, 0, 0, [.5, .6, .62]);
  const ct = newBuilding(-2420, 330, 14, 14, 62, 'landmark'); addPart(ct, 'oct', -2420, 0, 330, 10, 52, 10, 0, 7, [.75, .75, .72]); addPart(ct, 'oct', -2420, 52, 330, 20, 8, 20, 0, 0, [.35, .5, .5]); beacons.push([-2420, 66, 330]); for (let i = 0; i < 3; i++) { const h = newBuilding(-3380 + i * 95, 330, 80, 70, 24, 'shed'); addPart(h, 'box', h.x, 0, 330, 80, 20, 70, 0, 5, [.62, .64, .64]); addPart(h, 'roof', h.x, 20, 330, 84, 8, 72, 0, 7, [.4, .45, .47], false); }
  // harbour wheel, cranes, stadium
  const wh = [part(GT, 0xffffff, 0, 0, 0, 74, 74, 40), part(GT, 0xffb45a, 0, 0, 3, 74, 74, 6, 0, 0, 0, 1.4)]; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; wh.push(part(GB, 0xe6e6e0, Math.cos(a) * 18, Math.sin(a) * 18, 0, 36, .5, .5, 0, 0, a), part(GS, i % 2 ? 0xe07a45 : 0x5fd6c4, Math.cos(a) * 37, Math.sin(a) * 37, 0, 5, 5, 4)); }
  LM.wheel = add(merge(wh), pm); LM.wheel.position.set(300, 46, 1760); st.push(part(GB, 0xd8d8d2, 292, 22, 1760, 2, 48, 3, 0, 0, -.32), part(GB, 0xd8d8d2, 308, 22, 1760, 2, 48, 3, 0, 0, .32));
  for (let i = 0; i < 5; i++) { const x = -1300 + i * 210, z = 1790; st.push(part(GB, 0xd8743a, x - 8, 20, z - 8, 2, 40, 2), part(GB, 0xd8743a, x + 8, 20, z - 8, 2, 40, 2), part(GB, 0xd8743a, x - 8, 20, z + 8, 2, 40, 2), part(GB, 0xd8743a, x + 8, 20, z + 8, 2, 40, 2), part(GB, 0xd8743a, x, 41, z + 18, 4, 3, 84), part(GB, 0xf0e8d8, x, 44, z - 4, 6, 4, 8), part(GB, 0x9a9a96, x, 30, z + 44, .3, 22, .3)); addCollider(x - 9, x + 9, 0, 43, z - 9, z + 9, null); }
  add(merge(st), pm);
  // trees in the park
  const tr = []; for (let i = PARK.i0; i <= PARK.i1; i++) for (let j = PARK.j0; j <= PARK.j1; j++) for (let k = 0; k < 16; k++) { const x = X0 + i * PITCH + rr(14, 106), z = Z0 + j * PITCH + rr(14, 106); if (Math.hypot(x - LAKE.x, z - LAKE.z) > LAKE.r + 14) tr.push([x, 0, z, rr(.8, 1.6)]); }
  for (let i = 0; i < 700; i++) { const x = rr(-5000, 5000), z = rr(-2000, -3300), h = terrainH(x, z); if (h > 0 && h < 330) tr.push([x, h - 1, z, rr(1.4, 3)]); }
  LM.trees = new T.InstancedMesh(treeGeo(), treeMat(), tr.length); tr.forEach((t, i) => { _m.compose(V(t[0], t[1], t[2]), _q.setFromAxisAngle(UP, R() * 6), V(t[3], t[3] * rr(.9, 1.3), t[3])); LM.trees.setMatrixAt(i, _m); LM.trees.setColorAt(i, new T.Color().setHSL(rr(.2, .31), rr(.3, .5), rr(.2, .32))); }); LM.trees.castShadow = true; LM.trees.computeBoundingSphere(); scene.add(LM.trees);
}
let _tg, _tm; const treeGeo = () => _tg || (_tg = merge([part(GC, 0x4a3626, 0, 1.6, 0, .5, 3.4, .5), part(GI, 0xffffff, 0, 4.9, 0, 4.4, 4, 4.4), part(GI, 0xffffff, 1.2, 4.1, .6, 3, 2.7, 3), part(GI0, 0xffffff, -1.1, 4.3, -.7, 3.2, 2.9, 3.1), part(GI0, 0xffffff, .2, 6.3, -.2, 2.9, 2.8, 2.9)]));
const treeMat = () => _tm || (_tm = propMat({ roughness: .95, metalness: 0 }, { k: 'tree', fc: 'diffuseColor.rgb*=.45+.9*n3(vWP*1.6);', vb: 'transformed.xz+=sin(uTime*1.3+transformed.y*.6+float(gl_InstanceID))*.05*max(transformed.y-2.,0.);' }));

/* ---- street furniture kept only around the player ---- */
const PROPS = { lamp: null, tree: null, cx: 1e9, cz: 1e9 };
function buildProps() {
  const lg = merge([part(GC, 0x2c3133, 0, 3.6, 0, .16, 7.2, .16), part(GB, 0x2c3133, 0, 7.15, .9, .12, .12, 1.9), part(GB, 0xffdca6, 0, 7.05, 1.7, .4, .12, .8, 0, 0, 0, 2.2)]);
  PROPS.lamp = new T.InstancedMesh(lg, LM.pm, Q.props); PROPS.tree = new T.InstancedMesh(treeGeo(), treeMat(), Q.props); PROPS.tree.castShadow = true; for (const m of [PROPS.lamp, PROPS.tree]) { m.frustumCulled = false; m.count = 0; scene.add(m); }
  for (let i = 0; i < Q.props; i++) PROPS.tree.setColorAt(i, new T.Color().setHSL(rr(.2, .3), rr(.3, .5), rr(.22, .34)));
}
function updateProps(p) {
  if (Math.hypot(p.x - PROPS.cx, p.z - PROPS.cz) < 50) return; PROPS.cx = p.x; PROPS.cz = p.z; let a = 0, b = 0; const n = Q.props, rad = Math.round(Math.sqrt(n / 34)), ci = Math.floor((p.x - X0) / PITCH), cj = Math.floor((p.z - Z0) / PITCH), cells = [];
  for (let i = -rad; i <= rad; i++) for (let j = -rad; j <= rad; j++) cells.push([ci + i, cj + j, i * i + j * j]); cells.sort((x, y) => x[2] - y[2]);
  for (const [i, j] of cells) {
    const x = X0 + i * PITCH, z = Z0 + j * PITCH; if (i < 0 || j < 0 || i >= NX || j >= NZ || (x > 370 && x < 610)) continue; const zn = zoneMap[i + j * NX];
    for (let k = 0; k < 3; k++) for (const s of [9.4, PITCH - 9.4]) {
      const t = 20 + k * 40, f = s < 60 ? -1 : 1; if (a < n) { _m.compose(_a.set(x + s, 0, z + t), _q.setFromAxisAngle(UP, f * PI / 2), _b.set(1, 1, 1)); PROPS.lamp.setMatrixAt(a++, _m); } if (a < n) { _m.compose(_a.set(x + t, 0, z + s), _q.setFromAxisAngle(UP, s < 60 ? PI : 0), _b.set(1, 1, 1)); PROPS.lamp.setMatrixAt(a++, _m); }
      if (zn !== ZONE.yard && b < n) { const q = .75 + hash2(i * 9 + k, j * 7 + s) * .5; _m.compose(_a.set(x + (s < 60 ? 11.3 : PITCH - 11.3), 0, z + t + 20 - (k === 2 ? 34 : 0)), _q.setFromAxisAngle(UP, k * 2 + i), _b.set(q, q, q)); PROPS.tree.setMatrixAt(b++, _m); }
    }
    if (zn === ZONE.lawn) for (let k = 0; k < 4 && b < n; k++) { const q = .8 + hash2(i + k, j) * .7; _m.compose(_a.set(x + 26 + k * 22, 0, z + 54 + hash2(i, j + k) * 12), _q.setFromAxisAngle(UP, k), _b.set(q, q, q)); PROPS.tree.setMatrixAt(b++, _m); }
  }
  PROPS.lamp.count = a; PROPS.tree.count = b; PROPS.lamp.instanceMatrix.needsUpdate = PROPS.tree.instanceMatrix.needsUpdate = true;
}
function buildCity() {
  buildGroundTerrainOnly(); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) genBlock(i, j);
  buildGround(); buildLandmarks(); buildChunks(); buildProps();
}
/* Terrain heights are needed before anything asks about the ground. */
function buildGroundTerrainOnly() { const w = TER.n + 1; TER.h = new Float32Array(w * w); }
function updateCity(dt) { LM.lantern.rotation.y += dt * .35; LM.lamp.rotation.y += dt; LM.wheel.rotation.z += dt * .08; updateBuildings(dt); updateIce(dt); updateProps(camera.position); }
