/* ---------- Bodies: sculpted at load time from blended shapes, then skinned to a skeleton ---------- */
/* Shapes are signed-distance primitives. `sym` shapes are mirrored left/right. */
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
function ell(cx, cy, cz, rx, ry, rz) { return (x, y, z) => { x -= cx; y -= cy; z -= cz; const a = x / rx, b = y / ry, c = z / rz, k0 = Math.sqrt(a * a + b * b + c * c), d = a / rx, e = b / ry, f = c / rz, k1 = Math.sqrt(d * d + e * e + f * f); return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1; }; }
function cone(ax, ay, az, bx, by, bz, r1, r2) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l = dx * dx + dy * dy + dz * dz || 1e-9;
  return (x, y, z) => { x -= ax; y -= ay; z -= az; let t = (x * dx + y * dy + z * dz) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; x -= dx * t; y -= dy * t; z -= dz * t; return Math.sqrt(x * x + y * y + z * z) - r1 - (r2 - r1) * t; };
}
/* Surface nets with a coarse skip pass, so only cells close to the skin are evaluated. */
function polygonize(f, lo, hi, h) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
  const val = new Float32Array(nx * ny * nz).fill(9), S = 4, id = (i, j, k) => i + nx * (j + ny * k), lim = h * S * .87 * 1.9;
  for (let k = 0; k < nz; k += S) for (let j = 0; j < ny; j += S) for (let i = 0; i < nx; i += S) {
    const d = f(lo[0] + (i + S / 2) * h, lo[1] + (j + S / 2) * h, lo[2] + (k + S / 2) * h), near = Math.abs(d) < lim;
    for (let c = k; c < Math.min(k + S, nz); c++) for (let b = j; b < Math.min(j + S, ny); b++) for (let a = i; a < Math.min(i + S, nx); a++) val[id(a, b, c)] = near ? f(lo[0] + a * h, lo[1] + b * h, lo[2] + c * h) : d;
  }
  const map = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let n = 0; n < 8; n++) { v[n] = val[id(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2))]; if (v[n] < 0) m |= 1 << n; }
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, c = 0;
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; c++; }
    map[id(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / c) * h, lo[1] + (j + y / c) * h, lo[2] + (k + z / c) * h);
  }
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; fl ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = val[id(i, j, k)] < 0;
    if (a !== (val[id(i + 1, j, k)] < 0)) quad(map[id(i, j - 1, k - 1)], map[id(i, j, k - 1)], map[id(i, j, k)], map[id(i, j - 1, k)], a);
    if (a !== (val[id(i, j + 1, k)] < 0)) quad(map[id(i - 1, j, k - 1)], map[id(i - 1, j, k)], map[id(i, j, k)], map[id(i, j, k - 1)], a);
    if (a !== (val[id(i, j, k + 1)] < 0)) quad(map[id(i - 1, j - 1, k)], map[id(i, j - 1, k)], map[id(i, j, k)], map[id(i - 1, j, k)], a);
  }
  const nor = new Float32Array(pos.length), e = h * .6;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2]; let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e); const l = Math.hypot(a, b, c) || 1;
    nor[i] = a / l; nor[i + 1] = b / l; nor[i + 2] = c / l;
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

/* Skeleton shared by the hero, rivals, troopers. Arms rest at 45 degrees. */
const JOINTS = {
  hips: [0, 1.0, 0, null], spine: [0, 1.13, 0, 'hips'], chest: [0, 1.3, 0, 'spine'], neck: [0, 1.56, -.01, 'chest'], head: [0, 1.66, 0, 'neck'],
  armL: [.2, 1.475, 0, 'chest'], foreL: [.405, 1.27, 0, 'armL'], handL: [.592, 1.083, 0, 'foreL'], fingL: [.65, 1.025, 0, 'handL'], tipL: [.683, .992, 0, 'fingL'],
  legL: [.095, .96, 0, 'hips'], shinL: [.113, .52, 0, 'legL'], footL: [.12, .085, -.02, 'shinL'],
};
for (const k of Object.keys(JOINTS)) if (k.endsWith('L')) { const j = JOINTS[k]; JOINTS[k.slice(0, -1) + 'R'] = [-j[0], j[1], j[2], j[3].replace(/L$/, 'R')]; }
const BONES = Object.keys(JOINTS); const BI = {}; BONES.forEach((b, i) => BI[b] = i);

function humanPrims(o = {}) {
  const m = o.muscle ?? 1, w = o.width ?? 1, hip = o.hip ?? 1, P = [], add = (b, k, f) => P.push({ b, k, f });
  const S = JOINTS.armL, E = JOINTS.foreL, W = JOINTS.handL, at = (a, b, t, z = 0, off = 0) => [lerp(a[0], b[0], t) + off * .7, lerp(a[1], b[1], t) + off * .7, z];
  add('hips', .05, ell(0, .985, 0, .15 * hip, .105, .108)); add('hips', .05, ell(.075 * hip, .945, -.045, .083, .09, .085));
  add('spine', .06, ell(0, 1.13, .004, .125 * w * (o.waist ?? 1), .15, .094)); add('chest', .06, ell(0, 1.335, -.004, .168 * w, .175, .118));
  add('chest', .035, ell(.118 * w, 1.31, -.04, .07 * m, .14, .068)); add('chest', .02, ell(.079 * w, 1.408, .078, .087 * w, .062 * m, .046 * m));
  if (o.bust) add('chest', .035, ell(.07, 1.385, .095, .058, .06, .05));
  for (let i = 0; i < 3; i++) add('spine', .012, ell(.034, 1.245 - i * .068, .082 - i * .003, .031 * m, .03, .022 * m));
  add('spine', .025, ell(.105 * w, 1.09, .03, .035, .08, .045));
  add('chest', .045, cone(.025, 1.6, -.03, .165 * w, 1.505, -.025, .05 * m, .042 * m)); add('neck', .035, cone(0, 1.5, -.015, 0, 1.67, .006, .064 * m, .056 * m));
  const sh = [S[0] * w - .2 * (w - 1), S[1], 0];
  add('armL', .035, ell(sh[0] + .008, sh[1] + .002, 0, .073 * m, .072 * m, .07 * m));
  let a = at(S, E, .12), b = at(S, E, 1); add('armL', .03, cone(...a, ...b, .05 * m, .039 * m));
  a = at(S, E, .42, .021 * m); b = at(S, E, .75, .017 * m); add('armL', .02, cone(...a, ...b, .041 * m, .034 * m)); // biceps
  a = at(S, E, .28, -.021 * m); b = at(S, E, .62, -.017 * m); add('armL', .02, cone(...a, ...b, .041 * m, .034 * m)); // triceps
  a = at(E, W, .05); b = at(E, W, 1); add('foreL', .025, cone(...a, ...b, .041 * m, .028)); a = at(E, W, .16, .006); b = at(E, W, .5, 0); add('foreL', .025, cone(...a, ...b, .045 * m, .036 * m));
  const D = [.7071, -.7071], N = [-.7071, -.7071]; // along the arm, and the palm side
  const hp = (l, z, p = 0) => [W[0] + D[0] * l + N[0] * p, W[1] + D[1] * l + N[1] * p, z];
  if (o.mitt) { add('handL', .03, cone(...hp(.02, 0), ...hp(.1, .0, .012), .042, .046)); }
  else {
    for (let i = 0; i < 4; i++) { const z = (i - 1.5) * .0205; add('handL', .014, cone(...hp(.004, z * .7), ...hp(.082, z), .0165, .0145)); }
    for (let i = 0; i < 4; i++) { const z = (i - 1.5) * .0215, L = [.068, .082, .086, .076][i]; add('fingL', .006, cone(...hp(.09, z), ...hp(.09 + L * .5, z, .004), .0118, .0105)); add('tipL', .004, cone(...hp(.09 + L * .5, z, .004), ...hp(.09 + L, z, .012), .0103, .0085)); }
    add('handL', .012, cone(...hp(.02, .03, .006), ...hp(.062, .052, .016), .0165, .013)); add('handL', .006, cone(...hp(.062, .052, .016), ...hp(.092, .056, .026), .0125, .0098));
  }
  add('legL', .05, cone(.092 * hip, .93, 0, .112, .54, .002, .09 * m, .055)); add('legL', .03, ell(.112, .74, .03, .063 * m, .17, .058 * m)); add('legL', .03, ell(.1, .74, -.032, .062 * m, .165, .054 * m)); add('legL', .02, ell(.113, .535, .027, .037, .045, .032));
  add('shinL', .035, cone(.113, .5, 0, .12, .11, -.018, .05, .035)); add('shinL', .025, ell(.12, .385, -.034, .05 * m, .115, .05 * m));
  add('footL', .03, cone(.12, .06, -.055, .122, .05, .03, .044, .045)); add('footL', .03, cone(.122, .047, .03, .128, .032, .145, .046, .031));
  if (o.extra) o.extra(add);
  return P;
}
/* `grow` thickens the surface in places to make boots, gauntlets, belts and armour plates. */
function sculpt(prims, res, lo, hi, grow, sym = true) {
  const n = prims.length, F = prims.map(p => p.f), K = prims.map(p => p.k);
  const f = (x, y, z) => { const ax = sym ? Math.abs(x) : x; let d = F[0](ax, y, z); for (let i = 1; i < n; i++) { const e = F[i](ax, y, z); if (e - d < K[i]) d = smin(d, e, K[i]); } if (d < .06 && d > -.12 && grow) d -= grow(ax, y, z); return d; };
  return polygonize(f, lo, hi, res);
}
function skin(g, prims, boneIndex, soft = .019) {
  const p = g.attributes.position, n = p.count, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4), nb = Object.keys(boneIndex).length, d = new Float32Array(nb);
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(x); d.fill(9); let mn = 9;
    for (const q of prims) { let b = q.b; if (x < 0 && b.endsWith('L') && boneIndex[b.slice(0, -1) + 'R'] !== undefined) b = b.slice(0, -1) + 'R'; const e = q.f(q.asym ? x : ax, y, z), k = boneIndex[b]; if (e < d[k]) d[k] = e; if (e < mn) mn = e; }
    const w = []; for (let k = 0; k < nb; k++) { const v = Math.exp(-(d[k] - mn) / soft); if (v > .02) w.push([v, k]); }
    w.sort((a, b) => b[0] - a[0]); let s = 0; for (let k = 0; k < Math.min(4, w.length); k++) s += w[k][0]; for (let k = 0; k < 4; k++) { si[i * 4 + k] = w[k] ? w[k][1] : 0; sw[i * 4 + k] = w[k] ? w[k][0] / s : 0; }
  }
  g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); return g;
}
const BOX_LO = [-.86, -.03, -.24], BOX_HI = [.86, 1.72, .26];
const armT = (x, y) => (x - .2) * .7071 - (y - 1.475) * .7071; // metres along the arm from the shoulder
function heroGrow(x, y, z) {
  let g = 0; const t = armT(x, y), arm = x > .26 && t > .1;
  if (!arm) { if (y < .42) g += .0075 * smooth(.425, .41, y) + .006 * smooth(.03, 0, Math.abs(y - .405)); if (y < .03) g += .008; g += .010 * smooth(.027, .02, Math.abs(y - 1.035)) * (x < .2 ? 1 : 0); g += .012 * smooth(1.525, 1.545, y) * smooth(1.615, 1.6, y) * (x < .12 ? 1 : 0); }
  else if (t > .36 && t < .6) g += .0075 * smooth(.365, .375, t) * smooth(.575, .56, t) + .005 * smooth(.014, .006, Math.abs(t - .385));
  if (x > .14 && y > 1.4) { const d = Math.hypot(x - .22, y - 1.5, z); g += .011 * smooth(.088, .08, d); } // shoulder caps
  return g;
}
function trooperGrow(x, y, z) {
  let g = .006; const t = armT(x, y), arm = x > .26 && t > .1;
  if (!arm) { if (y > 1.2 && y < 1.52 && x < .2) g += .028; if (y < .47) g += .018; g += .016 * smooth(.04, .03, Math.abs(y - 1.03)); if (y > .62 && y < .86) g += .014; } else if (t > .33) g += .017;
  if (x > .13 && y > 1.38 && Math.hypot(x - .22, y - 1.5, z) < .1) g += .035;
  return g;
}

/* ---------- Rig: pose channels in, bone rotations out ---------- */
// arm: fwd, out, twist, elbow, wrist, fist   leg: fwd, out, twist, knee, foot
const CH = ['hx', 'hy', 'hz', 'px', 'py', 'pz', 'sx', 'sy', 'sz', 'cx', 'cy', 'cz', 'nx', 'ny', 'nz',
  'Laf', 'Lao', 'Lat', 'Lae', 'Law', 'Lah', 'Raf', 'Rao', 'Rat', 'Rae', 'Raw', 'Rah', 'Llf', 'Llo', 'Llt', 'Llk', 'Lla', 'Rlf', 'Rlo', 'Rlt', 'Rlk', 'Rla'];
const CI = {}; CH.forEach((c, i) => CI[c] = i);
const BASE_POSE = { Lao: .16, Rao: .16, Lae: .25, Rae: .25, Lah: .45, Rah: .45, Llo: .06, Rlo: .06 };
const POSES = {};
function pose(name, o) { const a = new Float32Array(CH.length); const m = Object.assign({}, BASE_POSE, o); for (const k in m) { if (CI[k] === undefined) { // shorthand: a_f sets both arms, l_k both legs
  a[CI['L' + k]] = m[k]; a[CI['R' + k]] = m[k]; } else a[CI[k]] = m[k]; } POSES[name] = a; return a; }
const REST_L = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), -PI / 4), REST_R = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), PI / 4), IRL = REST_L.clone().invert(), IRR = REST_R.clone().invert();
const qx = new T.Quaternion(), qy = new T.Quaternion(), qz = new T.Quaternion(), AX = V(1, 0, 0), AY = V(0, 1, 0), AZ = V(0, 0, 1);
class Rig {
  constructor(geo, mat, scale = 1) {
    this.root = new T.Group(); this.inner = new T.Group(); this.root.add(this.inner); this.inner.scale.setScalar(scale); this.scale = scale;
    this.b = {}; const bones = BONES.map(n => { const b = new T.Bone(); b.name = n; this.b[n] = b; return b; });
    BONES.forEach(n => { const j = JOINTS[n], p = j[3] ? JOINTS[j[3]] : [0, 0, 0]; this.b[n].position.set(j[0] - p[0], j[1] - p[1], j[2] - p[2]); if (j[3]) this.b[j[3]].add(this.b[n]); });
    this.mesh = new T.SkinnedMesh(geo, mat); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.add(this.b.hips);
    this.inner.add(this.mesh); this.inner.position.y = -scale; // origin sits at the centre of the body
    this.mesh.updateMatrixWorld(true); this.mesh.bind(new T.Skeleton(bones));
    this.p = new Float32Array(CH.length); this.tgt = new Float32Array(CH.length); this.setPose('stand', 1);
  }
  setPose(n, w = 1) { const s = POSES[n] || POSES.stand; if (w >= 1) this.tgt.set(s); else for (let i = 0; i < s.length; i++) this.tgt[i] = lerp(this.tgt[i], s[i], w); return this; }
  add(k, v) { this.tgt[CI[k]] += v; }
  update(k, dt) { const f = 1 - Math.exp(-k * dt), p = this.p, t = this.tgt; for (let i = 0; i < p.length; i++) p[i] += (t[i] - p[i]) * f; this.apply(); }
  apply() {
    const p = this.p, b = this.b, e = _eu; const E3 = (bone, i, k = 1) => bone.quaternion.setFromEuler(e.set(p[i] * k, p[i + 1] * k, p[i + 2] * k, 'YXZ'));
    b.hips.position.set(p[0], 1 + p[1], p[2]); E3(b.hips, 3); E3(b.spine, 6); E3(b.chest, 9); E3(b.neck, 12, .4); E3(b.head, 12, .6);
    for (let s = 0; s < 2; s++) {
      const L = s === 0, i = L ? CI.Laf : CI.Raf, g = L ? 1 : -1, n = L ? 'L' : 'R', R = L ? REST_L : REST_R, I = L ? IRL : IRR;
      qz.setFromAxisAngle(AZ, p[i + 1] * g); qx.setFromAxisAngle(AX, -p[i]); qy.setFromAxisAngle(AY, p[i + 2] * g);
      b['arm' + n].quaternion.copy(qz).multiply(qx).multiply(qy).multiply(R);
      b['fore' + n].quaternion.copy(I).multiply(qx.setFromAxisAngle(AX, -Math.max(0, p[i + 3]))).multiply(R);
      b['hand' + n].quaternion.copy(I).multiply(qx.setFromAxisAngle(AX, p[i + 4])).multiply(R);
      qz.setFromAxisAngle(AZ, -p[i + 5] * g * 1.55); b['fing' + n].quaternion.copy(I).multiply(qz).multiply(R); b['tip' + n].quaternion.copy(b['fing' + n].quaternion);
      const j = L ? CI.Llf : CI.Rlf; qz.setFromAxisAngle(AZ, p[j + 1] * g); qx.setFromAxisAngle(AX, -p[j]); qy.setFromAxisAngle(AY, p[j + 2] * g);
      b['leg' + n].quaternion.copy(qz).multiply(qx).multiply(qy); b['shin' + n].quaternion.setFromAxisAngle(AX, Math.max(0, p[j + 3])); b['foot' + n].quaternion.setFromAxisAngle(AX, p[j + 4]);
    }
  }
  worldOf(n, out) { return out.setFromMatrixPosition(this.b[n].matrixWorld); }
}
pose('stand', { cx: -.04, Lao: .2, Rao: .2, Llo: .09, Rlo: .09 });
pose('heroic', { cx: -.12, cy: .22, ny: -.3, Laf: -.2, Raf: .25, Lao: .34, Rao: .4, Lae: .35, Rae: 1.15, Lah: 1, Rah: .1, Llo: .1, Rlo: .16, Llf: .22, Llk: .12, Rlf: -.16, Rlk: .1 });
pose('hover', { cx: -.09, sx: -.04, Lao: .34, Rao: .34, Lae: .35, Rae: .35, Lah: .3, Rah: .3, Llf: .12, Llk: .3, Lla: .45, Rlf: .42, Rlk: .85, Rla: .6 });
pose('hoverBack', { cx: .1, Lao: .5, Rao: .5, Laf: .25, Raf: .25, Lae: .5, Rae: .5, Llf: .45, Llk: .35, Lla: .3, Rlf: .6, Rlk: .8, Rla: .4 });
// Body lies along the velocity; the head looks forward (the root is pitched by the flight code).
pose('cruise', { cx: -.2, sx: -.12, nx: -.75, Laf: -.42, Raf: -.42, Lao: .3, Rao: .3, Lae: .12, Rae: .12, Lah: .35, Rah: .35, Llf: -.1, Rlf: .1, Llk: .1, Rlk: .42, Lla: .8, Rla: .8 });
pose('fast', { cx: -.14, sx: -.08, nx: -.92, Laf: -.5, Raf: -.5, Lao: .62, Rao: .62, Lae: .1, Rae: .1, Lah: .02, Rah: .02, Lat: 1.2, Rat: 1.2, Llf: -.06, Rlf: -.02, Llk: .05, Rlk: .1, Lla: .95, Rla: .95 });
pose('dive', { cx: -.05, nx: -.65, Laf: -.62, Raf: -.62, Lao: .2, Rao: .2, Lae: .06, Rae: .06, Lah: .7, Rah: .7, Llk: .04, Rlk: .04, Lla: .95, Rla: .95, Llo: .02, Rlo: .02 });
pose('climb', { cx: -.14, nx: -.4, Laf: 3.02, Raf: 3.02, Lao: .1, Rao: .1, Lae: .05, Rae: .05, Lah: 1, Rah: 1, Llk: .06, Rlk: .3, Rlf: .12, Lla: .95, Rla: .95 });
pose('brake', { cx: -.2, sx: -.15, Laf: .7, Raf: .7, Lao: .75, Rao: .75, Lae: .5, Rae: .5, Lah: .05, Rah: .05, Llf: .6, Rlf: .85, Llk: .7, Rlk: 1.1, Lla: .4, Rla: .4 });
pose('fall', { cx: .08, Laf: .3, Raf: .2, Lao: .85, Rao: .95, Lae: .6, Rae: .6, Llf: .3, Rlf: .6, Llk: .5, Rlk: .9, Lla: .4, Rla: .4 });
pose('jump', { cx: -.05, Laf: 2.6, Raf: -.3, Lao: .2, Rao: .3, Lae: .3, Rae: .3, Lah: 1, Rah: .9, Llf: .1, Rlf: .9, Llk: .15, Rlk: 1.4, Lla: .8, Rla: .6 });
pose('land', { hy: -.52, px: .42, sx: .28, cx: .12, nx: -.55, Raf: .95, Rao: .25, Rae: .12, Rah: 1, Laf: -.9, Lao: .85, Lae: .35, Lah: .7, Llf: 1.75, Llk: 1.62, Llo: .2, Lla: -.12, Rlf: .5, Rlk: 2.05, Rlo: .3, Rla: .7 });
pose('charge', { hy: -.3, px: .15, cx: .25, Laf: -.5, Raf: -.5, Lao: .45, Rao: .45, Lae: 1.2, Rae: 1.2, Lah: 1, Rah: 1, Llf: 1.1, Llk: 1.35, Rlf: .5, Rlk: 1.2, Lla: -.1, Rla: .3 });
pose('jabL', { cy: -.55, sy: -.25, py: -.15, ny: .7, Laf: 1.6, Lao: -.12, Lae: .04, Lah: 1, Raf: .5, Rao: .35, Rae: 2.1, Rah: 1, Llf: .4, Llk: .35, Rlf: -.3, Rlk: .3 });
pose('jabR', { cy: .6, sy: .3, py: .2, ny: -.8, Raf: 1.62, Rao: -.12, Rae: .04, Rah: 1, Laf: .5, Lao: .35, Lae: 2.1, Lah: 1, Rlf: .4, Rlk: .35, Llf: -.3, Llk: .3 });
pose('upper', { cx: -.35, sx: -.15, cy: .3, nx: -.2, Raf: 2.7, Rao: .05, Rae: .25, Rah: 1, Laf: -.2, Lao: .4, Lae: 1.5, Lah: 1, Llf: .2, Llk: .4, Rlf: .9, Rlk: 1.4, Lla: .5 });
pose('wind', { cx: -.25, cy: -.5, Raf: -.7, Rao: .7, Rae: 1.7, Rah: 1, Laf: 1.3, Lao: .1, Lae: .5, Lah: .8, Llf: .5, Llk: .6, Rlf: -.3, Rlk: .5 });
pose('smash', { cx: .55, sx: .3, px: .2, nx: -.4, hy: -.25, Laf: 1.1, Raf: 1.1, Lao: -.12, Rao: -.12, Lae: .1, Rae: .1, Lah: 1, Rah: 1, Llf: 1, Rlf: .9, Llk: 1.2, Rlk: 1.3, Llo: .3, Rlo: .3 });
pose('smashUp', { cx: -.4, sx: -.2, nx: .1, Laf: 3.3, Raf: 3.3, Lao: -.1, Rao: -.1, Lae: .7, Rae: .7, Lah: 1, Rah: 1, Llf: .2, Rlf: .4, Llk: .4, Rlk: .8 });
pose('beam', { cx: .08, nx: .06, Laf: .35, Raf: .35, Lao: .5, Rao: .5, Lae: 1.0, Rae: 1.0, Lah: 1, Rah: 1 });
pose('push', { cx: .06, Laf: 1.5, Raf: 1.5, Lao: .02, Rao: .02, Lae: .12, Rae: .12, Law: -1.2, Raw: -1.2, Lah: .05, Rah: .05, Lat: -1.1, Rat: -1.1 });
pose('frost', { cy: .3, Raf: 1.55, Rao: 0, Rae: .08, Raw: -1.2, Rah: .02, Rat: -1.1, Laf: .3, Lao: .5, Lae: .8, Lah: .3 });
pose('lift', { cx: -.1, nx: -.1, Laf: 2.95, Raf: 2.95, Lao: .2, Rao: .2, Lae: .3, Rae: .3, Law: -1.2, Raw: -1.2, Lah: .1, Rah: .1, Llf: .1, Rlf: .3, Llk: .25, Rlk: .6, Lla: .3, Rla: .4 });
pose('carry', { cx: -.05, Laf: .95, Raf: .95, Lao: .08, Rao: .08, Lae: 1.1, Rae: 1.1, Lat: -.3, Rat: -.3, Lah: .4, Rah: .4, Llf: .15, Rlf: .35, Llk: .3, Rlk: .7, Lla: .4, Rla: .4 });
pose('hit', { cx: -.4, sx: -.2, nx: .3, cy: .3, Laf: .5, Raf: .3, Lao: .9, Rao: .8, Lae: .8, Rae: .9, Llf: .3, Rlf: .5, Llk: .5, Rlk: .8 });
pose('surge', { cx: -.35, sx: -.15, nx: -.35, Laf: .1, Raf: .1, Lao: 1.25, Rao: 1.25, Lae: .3, Rae: .3, Lah: .05, Rah: .05, Llk: .2, Rlk: .5, Rlf: .2, Lla: .6, Rla: .6 });
pose('kneel', { hy: -.5, px: .2, cx: .35, nx: .4, Laf: .2, Raf: .6, Lae: .5, Rae: .6, Llf: 1.6, Llk: 1.6, Rlf: .25, Rlk: 1.9, Rla: .6 });
pose('regal', { cx: -.12, nx: .1, Lao: .3, Rao: .3, Laf: -.35, Raf: -.35, Lae: .9, Rae: .9, Lah: .6, Rah: .6, Lla: .7, Rla: .7, Rlf: .15, Rlk: .3 });
pose('aim', { cy: .35, ny: -.35, Raf: 1.5, Rao: -.15, Rae: .25, Rah: 1, Laf: 1.4, Lao: -.45, Lae: .75, Lah: 1, Llf: .25, Llk: .25, Rlf: -.2, Rlk: .2 });

/* Shared run cycle: phase in radians, `s` 0 walk .. 1 full sprint */
function runCycle(rig, ph, s) {
  const t = rig.tgt, sw = Math.sin(ph), A = lerp(.42, 1.05, s), set = (k, v) => t[CI[k]] = v; rig.setPose('stand');
  set('hy', -.02 - s * .05 + Math.abs(Math.cos(ph)) * lerp(.02, .07, s)); set('px', lerp(.03, .3, s)); set('cx', lerp(0, .15, s)); set('nx', -lerp(0, .4, s)); set('cy', -sw * .18 * (1 + s)); set('py', sw * .12);
  set('Llf', sw * A + s * .2); set('Rlf', -sw * A + s * .2); const kn = p => Math.max(0, Math.sin(p + 1.9)) * lerp(.85, 1.9, s) + .1; set('Llk', kn(ph)); set('Rlk', kn(ph + PI)); set('Lla', -sw * .25); set('Rla', sw * .25);
  set('Laf', -sw * lerp(.4, 1.15, s)); set('Raf', sw * lerp(.4, 1.15, s)); set('Lae', lerp(.35, 1.55, s)); set('Rae', lerp(.35, 1.55, s)); set('Lah', lerp(.4, 1, s)); set('Rah', lerp(.4, 1, s));
}
