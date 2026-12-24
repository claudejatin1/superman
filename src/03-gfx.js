/* ---------- Renderer, shared shader code, sky, weather light and post-processing ---------- */
const canvas = document.getElementById('gl');
let renderer, scene, camera, skyScene, skyDome, pmrem, envRT = null;
const U = { // uniform objects shared by every patched material
  uTime: { value: 0 }, uSun: { value: V(0, 1, 0) }, uSunCol: { value: new T.Color(1, 1, 1) }, uFogCol: { value: new T.Color(.6, .7, .8) },
  uFogSun: { value: new T.Color(1, .8, .6) }, uFogD: { value: .00012 }, uNight: { value: 0 }, uWet: { value: 0 },
  uDmg: { value: Array.from({ length: 24 }, () => new T.Vector4(0, -999, 0, 0)) }, uIce: { value: Array.from({ length: 8 }, () => new T.Vector4(0, 0, 0, 0)) },
  uZen: { value: new T.Color() }, uHor: { value: new T.Color() }, uGlow: { value: new T.Color() }, uFlash: { value: 0 }, uCloud: { value: .4 }, uEclipse: { value: 0 }, uHero: { value: V() },
};
const GLSL_NOISE = `
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.03+vec2(17.,9.);a*=.5;}return s;}
float fbm3(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.03+7.;a*=.5;}return s;}
`;
const FOG_PARS = `
uniform float uTime,uFogD,uNight,uWet,uFlash;uniform vec3 uSun,uSunCol,uFogCol,uFogSun;
varying vec3 vWP;
vec3 applyFog(vec3 c){
  vec3 rd=vWP-cameraPosition;float d=length(rd);rd/=max(d,.001);
  float hf=exp(-max(min(vWP.y,cameraPosition.y),0.)*.0011);
  float f=1.-exp(-d*uFogD*hf-pow(d*uFogD*.55,2.)*hf);
  vec3 fc=mix(uFogCol,uFogSun,pow(max(dot(rd,uSun),0.),6.)*.75);
  return mix(c,fc+uFlash*.12,clamp(f,0.,1.));
}`;

/* Every lit material goes through here so that fog, night light and wetness agree everywhere. */
function patch(mat, o = {}) {
  mat.onBeforeCompile = sh => {
    for (const k of ['uTime', 'uFogD', 'uNight', 'uWet', 'uFlash', 'uSun', 'uSunCol', 'uFogCol', 'uFogSun']) sh.uniforms[k] = U[k];
    if (o.uniforms) for (const k in o.uniforms) sh.uniforms[k] = o.uniforms[k];
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nuniform float uTime;\n' + (o.vPars || ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vBegin || ''))
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (o.vNormal || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wp0=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wp0=instanceMatrix*wp0;
      #endif
        vWP=(modelMatrix*wp0).xyz; }\n` + (o.vEnd || ''));
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_NOISE + FOG_PARS + (o.fPars || ''));
    if (o.fColor) f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + o.fColor);
    if (o.fRough) f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + o.fRough);
    if (o.fMetal) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + o.fMetal);
    if (o.fNormal) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.fNormal);
    if (o.fEmis) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + o.fEmis);
    f = f.replace('#include <opaque_fragment>', (o.fOut || '') + '\n#include <opaque_fragment>').replace('#include <fog_fragment>', o.noFog ? '' : 'gl_FragColor.rgb=applyFog(gl_FragColor.rgb);');
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => o.key || 'p';
  return mat;
}
const stdMat = (p, o) => patch(new T.MeshStandardMaterial(Object.assign({ roughness: .8, metalness: 0 }, p)), o);

/* ---------- Sky ---------- */
const SKY_VS = `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`;
const SKY_FS = `varying vec3 vD;uniform float uTime,uNight,uFlash,uCloud,uEclipse;uniform vec3 uSun,uSunCol,uZen,uHor,uGlow,uFogCol;
${GLSL_NOISE}
void main(){vec3 d=normalize(vD);float h=max(d.y,0.);float sd=dot(d,uSun);
 vec3 c=mix(uHor,uZen,pow(h,.42));
 c+=uGlow*(pow(max(sd,0.),5.)*.35*(1.-h*.6)+pow(max(sd,0.),64.)*.6);
 c=mix(uFogCol,c,smoothstep(-.02,.13,d.y));
 // stars
 if(uNight>.05&&d.y>0.){vec3 q=d*220.;vec3 i=floor(q);float s=h31(i);vec3 f=fract(q)-.5;
  float st=smoothstep(.985,1.,s)*smoothstep(.32,.0,length(f))*(.6+.4*sin(uTime*2.+s*900.));c+=st*uNight*vec3(.9,.95,1.1)*2.2*smoothstep(0.,.25,d.y);
  float mw=fbm(vec2(atan(d.z,d.x)*2.,d.y*5.)+3.);c+=uNight*vec3(.05,.045,.08)*smoothstep(.45,.75,mw)*smoothstep(.1,.6,d.y);}
 // high cloud sheet
 if(d.y>.02){vec2 p=d.xz/(d.y+.12)*1.4;float n=fbm(p+uTime*.004),m=fbm(p*2.7-uTime*.006+n);
  float cv=smoothstep(.95-uCloud*.75,1.25-uCloud*.45,n+m*.45);
  vec3 lit=mix(uHor*1.05+uSunCol*.18,uZen*.7+.02,smoothstep(.4,.95,n));lit+=uGlow*pow(max(sd,0.),10.)*.9*(1.-cv*.6);
  c=mix(c,lit*(1.-uCloud*.32)+uFlash*vec3(.8,.85,1.),cv*.85*smoothstep(.02,.2,d.y));}
 // sun, moon and the eclipse used by the last mission
 float disc=smoothstep(.99955,.9997,sd);float cl=1.-smoothstep(.5,1.,uCloud);
 c+=uSunCol*disc*26.*(1.-uNight)*cl*(1.-uEclipse);
 vec3 md=normalize(vec3(-uSun.x,max(-uSun.y,.35),-uSun.z+.3));float mm=dot(d,md);
 if(uNight>.05){float mk=smoothstep(.9994,.99955,mm);c+=mk*uNight*vec3(1.3,1.35,1.5)*(.55+.5*fbm(d.xy*60.));c+=pow(max(mm,0.),300.)*uNight*vec3(.12,.14,.2);}
 if(uEclipse>.01){float a=acos(clamp(sd,-1.,1.));float r=.11;vec3 q=normalize(cross(uSun,vec3(0,1,0)));float an=atan(dot(d,cross(q,uSun)),dot(d,q));
  float cor=exp(-max(a-r,0.)*9.)*(.7+.5*n2(vec2(an*5.,uTime*.12))+.5*n2(vec2(an*13.,-uTime*.2)));
  c=mix(c,c*.3+vec3(.95,.32,.62)*cor*1.3,uEclipse);c=mix(c,vec3(.004,.002,.008),uEclipse*smoothstep(r,r-.004,a));}
 c+=uFlash*vec3(.35,.4,.5)*(1.-h);
 gl_FragColor=vec4(max(c,0.),1.);}`;

const KEYS = [ // sun height -> zenith, horizon, glow, sunlight colour, sun power, sky light
  [-1.0, [.004, .007, .022], [.016, .022, .05], [0, 0, 0], [.35, .45, .8], .32, .2],
  [-.18, [.007, .012, .035], [.03, .036, .075], [.05, .02, .03], [.35, .45, .8], .3, .22],
  [-.03, [.035, .06, .17], [.36, .2, .2], [.8, .3, .12], [1, .42, .2], .35, .42],
  [.07, [.07, .17, .38], [.78, .47, .27], [1.0, .5, .2], [1, .58, .31], 2.3, .66],
  [.25, [.06, .22, .54], [.56, .6, .64], [.6, .45, .28], [1, .84, .65], 3.4, .85],
  [.6, [.05, .19, .56], [.42, .6, .8], [.35, .33, .28], [1, .96, .89], 4.0, 1.0],
  [1.01, [.04, .17, .55], [.4, .6, .83], [.3, .3, .28], [1, .98, .94], 4.2, 1.0],
];
const SKYNOW = { power: 3, amb: 1, sunY: .5 };
function skyKeys(y) { let i = 0; while (i < KEYS.length - 2 && y > KEYS[i + 1][0]) i++; const a = KEYS[i], b = KEYS[i + 1]; return [a, b, clamp((y - a[0]) / (b[0] - a[0]))]; }
const WEATHER = {
  clear:  { cloud: .28, fog: .00009, rain: 0, wind: .3, dim: 1 },
  cloudy: { cloud: .7, fog: .00014, rain: 0, wind: .5, dim: .72 },
  rain:   { cloud: .92, fog: .00026, rain: .6, wind: .7, dim: .42 },
  storm:  { cloud: 1, fog: .00032, rain: 1, wind: 1, dim: .27 },
  fog:    { cloud: .6, fog: .0011, rain: 0, wind: .15, dim: .6 },
};
const WX = { cloud: .28, fog: .00009, rain: 0, wind: .3, dim: 1, next: 150, bolt: 6 };
let sun, hemi, flashV = 0, envKey = 1e9, envWait = 0;
const pointLights = [];

function initGfx() {
  renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false });
  renderer.toneMapping = T.NoToneMapping; renderer.outputColorSpace = T.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = Q.shadow > 0; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;
  scene = new T.Scene(); camera = new T.PerspectiveCamera(68, 1, .4, Q.far + 3000);
  const g = new T.SphereGeometry(1, 32, 20);
  const m = new T.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, side: T.BackSide, depthWrite: false, depthTest: true, uniforms: U });
  m.uniforms = U; skyDome = new T.Mesh(g, m); skyDome.frustumCulled = false; skyDome.renderOrder = 5; scene.add(skyDome);
  // Reflections come from a small copy of the sky plus a dark skyline ring.
  skyScene = new T.Scene(); const d2 = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: `varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: SKY_FS.replace('gl_FragColor=vec4(max(c,0.),1.);', `
    float a=atan(d.z,d.x)*14.;float sk=.05+.16*h11(floor(a))*step(.25,h11(floor(a)+9.));vec3 bl=mix(uHor*.42,uSunCol*.25,.3)*(1.-uNight*.7);
    float wn=step(.55,h21(vec2(floor(a*7.),floor(d.y*160.))));bl+=uNight*wn*vec3(1.,.7,.4)*.5;
    if(d.y<sk)c=mix(bl,uFogCol,.35);if(d.y<0.)c=mix(uHor,vec3(dot(uHor,vec3(.33))),.6)*.38;
    c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,.55);gl_FragColor=vec4(min(max(c,0.),vec3(9.)),1.);`), side: T.BackSide, depthWrite: false }));
  d2.material.uniforms = U; d2.scale.setScalar(50); d2.frustumCulled = false; skyScene.add(d2);
  pmrem = new T.PMREMGenerator(renderer);
  sun = new T.DirectionalLight(0xffffff, 3); sun.castShadow = Q.shadow > 0;
  if (Q.shadow) { sun.shadow.mapSize.set(Q.shadow, Q.shadow); sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; }
  scene.add(sun, sun.target); hemi = new T.HemisphereLight(0xbfd8ff, 0x4a4238, .5); scene.add(hemi);
  for (let i = 0; i < Q.lights; i++) { const p = new T.PointLight(0xffffff, 0, 60, 1.6); p.userData.t = 0; scene.add(p); pointLights.push(p); }
  initPost(); resize();
}
/* Short-lived light from beams, blasts and boss attacks. The pool is fixed so shaders never recompile. */
function flashLight(pos, color, power, dur = .25, dist = 60) {
  if (!pointLights.length) return; let p = pointLights[0]; for (const q of pointLights) if (q.userData.t < p.userData.t) p = q;
  p.position.copy(pos); p.color.set(color); p.userData.p = power * 40; p.distance = dist; p.userData.t = p.userData.d = dur;
}
const _c1 = new T.Color(), _c2 = new T.Color();
const mixArr = (o, a, b, t) => o.setRGB(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
function setWeather(w) { if (WEATHER[w]) G.weather = w; }
function updateSky(dt, force) {
  if (save.set.dayCycle && G.state === 'play' && !(G.mission && G.mission.lockTime)) G.tod = (G.tod + dt * 24 / 900) % 24;
  const w = WEATHER[G.weather], k = force ? 1 : 1 - Math.exp(-dt * .25);
  for (const n of ['cloud', 'fog', 'rain', 'wind', 'dim']) WX[n] = lerp(WX[n], w[n], k);
  if (G.state === 'play' && !G.mission && save.set.weather === 'auto') { WX.next -= dt; if (WX.next < 0) { WX.next = rnd(120, 240); setWeather(pick(['clear', 'clear', 'cloudy', 'rain', 'storm', 'fog', 'clear'])); } }
  const a = (G.tod - 6) / 24 * TAU; U.uSun.value.set(Math.cos(a) * .86, Math.sin(a), .42 * Math.cos(a * .5) + .22).normalize();
  const y = U.uSun.value.y, [A, B, t] = skyKeys(y), dim = WX.dim, ec = U.uEclipse.value;
  mixArr(U.uZen.value, A[1], B[1], t); mixArr(U.uHor.value, A[2], B[2], t); mixArr(U.uGlow.value, A[3], B[3], t); mixArr(U.uSunCol.value, A[4], B[4], t);
  const grey = _c1.setRGB(.42, .46, .52).multiplyScalar(.1 + .75 * smooth(-.15, .3, y));
  U.uZen.value.lerp(grey, (1 - dim) * .95).multiplyScalar(lerp(1, .7, 1 - dim)); U.uHor.value.lerp(grey, (1 - dim) * .9).multiplyScalar(lerp(1, .75, 1 - dim)); U.uGlow.value.multiplyScalar(dim * dim);
  if (ec > 0) { U.uZen.value.lerp(_c1.setRGB(.02, .008, .04), ec); U.uHor.value.lerp(_c1.setRGB(.2, .055, .14), ec); U.uGlow.value.multiplyScalar(1 - ec); }
  U.uNight.value = Math.max(smooth(.1, -.1, y), ec * .85); U.uCloud.value = WX.cloud; U.uFogD.value = WX.fog; U.uWet.value = damp(U.uWet.value, clamp(WX.rain * 1.5), force ? 99 : .12, dt);
  U.uFogCol.value.copy(U.uHor.value).lerp(U.uZen.value, .18); U.uFogSun.value.copy(U.uFogCol.value).lerp(_c1.copy(U.uSunCol.value).multiplyScalar(.9), .55 * dim * (1 - U.uNight.value));
  // lightning
  flashV = Math.max(0, flashV - dt * 5);
  if (G.weather === 'storm' && G.state !== 'pause') { WX.bolt -= dt; if (WX.bolt < 0) { WX.bolt = rnd(5, 14); skyBolt(); } }
  U.uFlash.value = flashV * (.6 + .4 * Math.sin(U.uTime.value * 90)) * save.set.shake;
  // lights
  const night = y < 0;
  SKYNOW.power = lerp(A[5], B[5], t) * lerp(.12, 1, dim * dim) * (1 - ec * .75); SKYNOW.amb = lerp(A[6], B[6], t);
  sun.color.copy(U.uSunCol.value); if (ec > .5) sun.color.setRGB(1, .45, .75); sun.intensity = SKYNOW.power + flashV * 2;
  const dir = _a.copy(U.uSun.value); if (night) dir.set(-dir.x, Math.max(-dir.y, .35), -dir.z + .3).normalize(); if (dir.y < .1) { dir.y = .1; dir.normalize(); }
  sun.userData.dir = (sun.userData.dir || V()).copy(dir);
  hemi.color.copy(U.uZen.value).lerp(U.uHor.value, .5).multiplyScalar(2.2); { const l = (hemi.color.r + hemi.color.g + hemi.color.b) / 3; hemi.color.lerp(_c1.setRGB(l, l, l), .55); } hemi.groundColor.copy(U.uHor.value).multiplyScalar(.5); hemi.intensity = .55 + U.uNight.value * 1.9 + flashV * 1.5;
  for (const p of pointLights) { if (p.userData.t > 0) { p.userData.t -= dt; p.intensity = p.userData.p * Math.max(0, p.userData.t / p.userData.d); } else p.intensity = 0; }
  // refresh reflections only when the light has really changed
  envWait -= dt; const key = y * 6 + dim * 3 + ec * 5;
  if (force || (envWait < 0 && Math.abs(key - envKey) > (Q.env ? .22 : .8))) {
    envKey = key; envWait = 3; const f = U.uFlash.value; U.uFlash.value = 0; const old = envRT;
    envRT = pmrem.fromScene(skyScene, 0, .1, 100); scene.environment = envRT.texture; U.uFlash.value = f; if (old) old.dispose();
  }
}
function placeSun(focus, alt) {
  const size = clamp(70 + alt * .9, 70, 420), sh = sun.shadow, d = sun.userData.dir, tex = size * 2 / (Q.shadow || 1024);
  const c = sh.camera; if (Math.abs(c.right - size) > size * .12) { c.left = c.bottom = -size; c.right = c.top = size; c.near = 10; c.far = 1700; c.updateProjectionMatrix(); }
  // snap to whole shadow texels so edges do not shimmer
  _q.setFromUnitVectors(V(0, 0, 1), d); const l = _b.copy(focus).applyQuaternion(_q2.copy(_q).invert()); l.x = Math.round(l.x / tex) * tex; l.y = Math.round(l.y / tex) * tex; l.applyQuaternion(_q);
  sun.target.position.copy(l); sun.position.copy(l).addScaledVector(d, 850); sun.target.updateMatrixWorld();
}

/* ---------- Post-processing: bloom, sun rays, speed blur, shockwave bending, filmic grade ---------- */
const POST = { main: null, chain: [], blur: 0, cx: .5, cy: .5, chroma: 0, hurt: 0, frost: 0, flash: 0, scale: 1, desat: 0, shocks: [], focus: 0 };
let fsScene, fsCam, fsMesh, matDown, matUp, matFinal;
function initPost() {
  fsScene = new T.Scene(); fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  fsMesh = new T.Mesh(g); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
  const vs = 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', mk = (fs, u) => new T.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
  matDown = mk(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float first;
   vec3 s(vec2 o){vec3 c=texture2D(t,vUv+o*px).rgb;return c;}
   void main(){vec3 a=s(vec2(-1,-1)),b=s(vec2(1,-1)),c=s(vec2(-1,1)),d=s(vec2(1,1)),e=s(vec2(0));vec3 r;
   if(first>.5){a=min(a,40.);b=min(b,40.);c=min(c,40.);d=min(d,40.);e=min(e,40.);
    #define KW(x) (1./(1.+max(x.r,max(x.g,x.b))))
    float wa=KW(a),wb=KW(b),wc=KW(c),wd=KW(d),we=KW(e)*2.;r=(a*wa+b*wb+c*wc+d*wd+e*we)/(wa+wb+wc+wd+we);
    float l=max(r.r,max(r.g,r.b));r*=smoothstep(.95,2.4,l);}
   else r=(a+b+c+d)*.2+e*.2;gl_FragColor=vec4(r,1.);}`, { t: { value: null }, px: { value: new T.Vector2() }, first: { value: 0 } });
  matUp = mk(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float k;void main(){vec3 c=vec3(0);
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){float w=(2.-abs(float(i)))*(2.-abs(float(j)));c+=texture2D(t,vUv+vec2(i,j)*px).rgb*w;}gl_FragColor=vec4(c/16.*k,1.);}`, { t: { value: null }, px: { value: new T.Vector2() }, k: { value: .8 } });
  matUp.blending = T.CustomBlending; matUp.blendSrc = T.OneFactor; matUp.blendDst = T.OneFactor; matUp.transparent = true;
  matFinal = mk(`varying vec2 vUv;uniform sampler2D t,b;uniform float blur,chroma,hurt,frost,flash,time,asp,rays,desat,ecl,focus;uniform vec2 c,sp;uniform vec4 sh[3];
   ${GLSL_NOISE}
   vec3 aces(vec3 x){x*=.78;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
   void main(){vec2 uv=vUv;
    for(int i=0;i<3;i++){if(sh[i].w<=0.)continue;vec2 d=(uv-sh[i].xy)*vec2(asp,1.);float l=length(d),x=l-sh[i].z;float w=exp(-x*x*900.)*sh[i].w;uv-=normalize(d+1e-5)*w*.045/vec2(asp,1.);}
    vec2 dir=uv-c;float r=length(dir*vec2(asp,1.));
    vec3 col=vec3(0);float amt=blur*smoothstep(.12,.95,r);float j=h21(gl_FragCoord.xy+fract(time)*61.);
    if(amt>.002){float ws=0.;for(int i=0;i<BLUR;i++){float f=(float(i)+j)/float(BLUR);vec2 q=uv-dir*f*amt;col+=min(texture2D(t,q).rgb,30.);ws+=1.;}col/=ws;}
    else col=texture2D(t,uv).rgb;
    if(chroma>.0005&&amt<=.002){float k=chroma*r*r;col.r=mix(col.r,texture2D(t,uv-dir*k).r,.8);col.b=mix(col.b,texture2D(t,uv+dir*k).b,.8);}
    vec3 bl=texture2D(b,uv).rgb;col+=bl*.17;
    if(rays>.01){vec3 ry=vec3(0);vec2 st=(sp-uv)/14.;vec2 q=uv+st*j;float w=1.;for(int i=0;i<14;i++){ry+=texture2D(b,q).rgb*w;w*=.9;q+=st;}col+=ry*.016*rays*exp(-length((sp-uv)*vec2(asp,1.))*1.7);}
    col=aces(col);
    col=pow(col,vec3(1./2.2));
    float l=dot(col,vec3(.299,.587,.114));col=mix(vec3(l),col,1.09-desat);col=mix(col,col*vec3(1.01,1.,1.),(1.-l)*.7);col=mix(col,col*col*(3.-2.*col),.22);
    float v=smoothstep(1.35,.35,length((vUv-.5)*vec2(asp*.8,1.)));col*=mix(.72,1.,v);
    float e=smoothstep(.35,.95,length((vUv-.5)*vec2(1.2,1.25)));
    col=mix(col,vec3(.75,.06,.03)*(.35+l),e*hurt*.8);col=mix(col,vec3(1.,.72,.34)*(.4+l*.8),e*focus*.4);
    if(frost>.01){float n=fbm(vUv*vec2(asp,1.)*9.)+.5*n2(vUv*90.);col=mix(col,vec3(.82,.93,1.),smoothstep(.55,1.1,e*1.2+n*.5)*frost);}
    col=mix(col,vec3(1.),flash);col+=(j-.5)*.014;gl_FragColor=vec4(col,1.);}`,
    { t: { value: null }, b: { value: null }, blur: { value: 0 }, chroma: { value: 0 }, hurt: { value: 0 }, frost: { value: 0 }, flash: { value: 0 }, time: { value: 0 }, asp: { value: 1 }, rays: { value: 0 }, desat: { value: 0 }, ecl: { value: 0 }, focus: { value: 0 }, c: { value: new T.Vector2(.5, .5) }, sp: { value: new T.Vector2() }, sh: { value: [0, 1, 2].map(() => new T.Vector4()) } });
  matFinal.defines = { BLUR: Q.blur };
}
let RS = 1; // extra resolution scale, lowered automatically when frames run slow
function resize() {
  const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight), dpr = Math.min(devicePixelRatio || 1, Q.dpr) * Q.scale * RS;
  renderer.setPixelRatio(1); const W = Math.max(2, Math.round(w * dpr)), H = Math.max(2, Math.round(h * dpr)); renderer.setSize(W, H, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (POST.main) { POST.main.dispose(); POST.chain.forEach(r => r.dispose()); }
  const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false };
  POST.main = new T.WebGLRenderTarget(W, H, Object.assign({ samples: Q.samples, depthBuffer: true }, o)); POST.chain = [];
  let a = W, b = H; for (let i = 0; i < Q.bloom; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); POST.chain.push(new T.WebGLRenderTarget(a, b, Object.assign({ depthBuffer: false }, o))); }
}
function fsPass(mat, target) { fsMesh.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); }
/* Bends the picture around a blast. World position is projected every frame so the ring stays put. */
function shockRing(pos, speed = 1.2, power = 1, life = .7) { if (POST.shocks.length > 2) POST.shocks.shift(); POST.shocks.push({ p: pos.clone(), t: 0, speed, power, life }); }
function renderFrame(dt) {
  renderer.info.reset();
  if (Q.shadow) renderer.shadowMap.needsUpdate = true;
  renderer.setRenderTarget(POST.main); renderer.render(scene, camera);
  const c = POST.chain; renderer.autoClear = false;
  for (let i = 0; i < c.length; i++) { const s = i ? c[i - 1] : POST.main; matDown.uniforms.t.value = s.texture; matDown.uniforms.px.value.set(1 / s.width, 1 / s.height); matDown.uniforms.first.value = i ? 0 : 1; fsPass(matDown, c[i]); }
  for (let i = c.length - 1; i > 0; i--) { matUp.uniforms.t.value = c[i].texture; matUp.uniforms.px.value.set(1 / c[i].width, 1 / c[i].height); fsPass(matUp, c[i - 1]); }
  const u = matFinal.uniforms; u.t.value = POST.main.texture; u.b.value = c[0].texture;
  u.blur.value = POST.blur; u.c.value.set(POST.cx, POST.cy); u.chroma.value = POST.chroma; u.hurt.value = POST.hurt; u.frost.value = POST.frost; u.flash.value = POST.flash; u.desat.value = POST.desat; u.focus.value = POST.focus; u.time.value = U.uTime.value; u.asp.value = camera.aspect;
  for (let i = 0; i < 3; i++) {
    const s = POST.shocks[i], v = u.sh.value[i]; v.w = 0; if (!s) continue;
    _a.copy(s.p).project(camera); if (_a.z < 1) v.set(_a.x * .5 + .5, _a.y * .5 + .5, s.t * s.speed, s.power * (1 - s.t / s.life));
  }
  for (let i = POST.shocks.length - 1; i >= 0; i--) { const s = POST.shocks[i]; s.t += dt; if (s.t > s.life) POST.shocks.splice(i, 1); }
  if (Q.rays) { _a.copy(camera.position).addScaledVector(U.uSun.value, 1000).project(camera); u.rays.value = _a.z < 1 && U.uSun.value.y > -.05 ? WX.dim * (1 - U.uEclipse.value) : 0; u.sp.value.set(_a.x * .5 + .5, _a.y * .5 + .5); }
  fsPass(matFinal, null); renderer.autoClear = true;
}
