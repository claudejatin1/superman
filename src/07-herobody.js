/* ---------- Aerolith: suits, sculpted head with expressions, twin-tailed storm mantle ---------- */
const SUITS = {
  stormline: { name: 'Stormline', note: 'The working suit. Graphite weave, sea-glass plates, amber mantle.', base: 0x23292d, panel: 0x2f8c85, trim: 0xe9e2d2, boot: 0x181c1f, cape: 0xd9812a, glow: 0xffb648, metal: .15, pat: 0, need: null },
  firstflight: { name: 'First Flight', note: 'A canvas flight jacket and borrowed boots, from before anyone knew the name.', base: 0x6b4a2f, panel: 0xc9b58c, trim: 0x3a2a1e, boot: 0x2b2019, cape: 0x7c8b5a, glow: 0xffe0a0, metal: 0, pat: 1, need: { m: 2, text: 'Finish 2 missions' } },
  deepwater: { name: 'Deepwater', note: 'Pressure-rated for the harbor floor. Hazard orange, reef green.', base: 0x123b36, panel: 0xe0682f, trim: 0x9fe3cf, boot: 0x0c2623, cape: 0x1f6f63, glow: 0x7dffd9, metal: .3, pat: 2, need: { m: 4, text: 'Finish 4 missions' } },
  greywatch: { name: 'Greywatch', note: 'Worn by an older Aerolith in a future that did not happen.', base: 0x3c3f40, panel: 0x8d9290, trim: 0x59201f, boot: 0x222425, cape: 0x4c2523, glow: 0xffffff, metal: .25, pat: 1, hair: 0xb9bbb8, need: { m: 7, text: 'Finish 7 missions' } },
  nightglass: { name: 'Nightglass', note: 'Built from Umbral shell. Almost black, until the seams light up.', base: 0x0c0c11, panel: 0x19161f, trim: 0x8e6bd8, boot: 0x08080b, cape: 0x17121f, glow: 0xb78bff, metal: .55, pat: 2, need: { m: 9, text: 'Finish 9 missions' } },
  sunforged: { name: 'Sunforged', note: 'Beaten gold over white ceramic. For the day after the eclipse.', base: 0xe6dfcf, panel: 0xd39a2c, trim: 0xfff3cf, boot: 0xb07c1e, cape: 0xfff0d0, glow: 0xfff0a8, metal: .85, pat: 0, need: { m: 11, text: 'Finish the story' } },
};
const suitUnlocked = k => { const s = SUITS[k]; return !s.need || Object.keys(save.missions).length >= s.need.m; };
/* Paints a suit from the un-posed body position, so seams, plates and the crest stay sharp at any distance. */
function suitMaterial(o = {}) {
  const u = { cBase: { value: new T.Color() }, cPanel: { value: new T.Color() }, cTrim: { value: new T.Color() }, cBoot: { value: new T.Color() }, cGlow: { value: new T.Color() }, sMetal: { value: .1 }, sPat: { value: 0 }, uPow: { value: 0 }, uHit: { value: 0 }, uIced: { value: 0 }, uFade: { value: 0 }, uKind: { value: o.kind || 0 } };
  const m = patch(new T.MeshStandardMaterial({ color: 0xffffff }), {
    key: 'suit', uniforms: u, vPars: 'varying vec3 vR;varying vec3 vRN;', vBegin: 'vR=position;vRN=normal;',
    fPars: `varying vec3 vR,vRN;uniform vec3 cBase,cPanel,cTrim,cBoot,cGlow;uniform float sMetal,sPat,uPow,uHit,uIced,uFade,uKind;float sR,sM;vec3 sE;
    float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
    float ln(float d,float w){float a=fwidth(d)+1e-5;return 1.-smoothstep(w,w+a*1.5,abs(d));}
    float chev(vec2 p,float y,float w){p.x=abs(p.x);return seg(p,vec2(0.,y),vec2(w,y-w*.62));}
    vec3 suit(){vec3 p=vR;float x=abs(p.x),y=p.y,z=p.z;sE=vec3(0);sR=.62;sM=0.;float arm=(x-.2)*.7071-(y-1.475)*.7071;bool isA=x>.26&&arm>.1&&y>.9;
     vec3 c=cBase;float seam=0.,plate=0.,glow=0.;
     if(isA){float g=smoothstep(.365,.37,arm);c=mix(cBase,cBoot,g);plate=g*.6;seam+=ln(arm-.385,.0025)+ln(arm-.56,.002);glow+=ln(arm-.372,.0022);float up=ln(z-.012,.0016)*step(arm,.36);seam+=up;c=mix(c,cPanel,step(.012,z)*step(arm,.2)*step(.0,1.));
      if(arm>.4&&arm<.54){float v=abs(z)-.012-(arm-.4)*.1;c=mix(c,cPanel,step(v,0.)*step(.5,vRN.y+abs(vRN.x)));glow+=ln(v,.0012)*step(.55,abs(vRN.x)+vRN.y);}
      if(arm>.575){c=cBoot*1.15;plate=0.;seam+=ln(arm-.665,.001);}}
     else{
      if(y>1.03){float w=.052+max(y-1.16,0.)*.33-max(y-1.44,0.)*.5;float d=x-w;float fr=step(0.,z);c=mix(cBase,cPanel,smoothstep(.001,-.001,-(d))*step(y,1.53)*step(1.08,y));seam+=ln(d,.0018)*step(y,1.53);glow+=ln(d-.007,.0011)*step(1.1,y)*step(y,1.5)*fr;
       if(d<0.&&z>0.){float rib=ln(abs(fract((y-1.05)*14.)-.5)*.07,.0012)*step(y,1.29);seam+=rib;}
       float sp=ln(length(vec3(x-.22,y-1.5,z))-.082,.003);seam+=sp;if(length(vec3(x-.22,y-1.5,z))<.082){c=cTrim;plate=1.;}
       if(y>1.53){c=cBoot;glow+=ln(y-1.536,.0018);}
       if(z<0.){float sb=ln(x,.004)*step(y,1.5);seam+=sb;}}
      else if(y>1.0){c=cTrim;plate=1.;float bk=max(abs(p.x)-.035,abs(y-1.035)-.017);if(z>0.&&bk<0.){c=cPanel;glow+=ln(chev(p.xy,1.043,.016),.0028);}seam+=ln(bk,.0015)*step(0.,z)+ln(mod(x,.08)-.04,.0012);}
      else if(y<.415){c=cBoot;plate=.6;glow+=ln(y-.392,.0022);seam+=ln(y-.2,.0016)+ln(y-.115,.0016);float sh=x-.118;if(z>.0&&abs(sh)<.024&&y>.15&&y<.37){c=mix(c,cPanel,.9);seam+=ln(abs(sh)-.024,.0014);}if(y<.022){c*=.4;}}
      else {float k=(x-.1)-.062+(.9-y)*.05;c=mix(cBase,cPanel,step(0.,k)*step(.5,y));seam+=ln(k,.0018)*step(.5,y);if(y<.6&&y>.46&&z>.0){float kn=length(vec2(x-.113,(y-.53)*.8))-.044;c=mix(c,cTrim*.8,step(kn,0.));plate=max(plate,step(kn,0.));seam+=ln(kn,.0018);}}
     }
     // crest: three rising chevrons
     if(uKind<1.5&&z>.02&&y>1.28&&y<1.48&&x<.1){vec2 q=vec2(p.x,y);float d=min(min(chev(q,1.447,.062)-.0085,chev(q,1.412,.047)-.0075),chev(q,1.380,.031)-.0065);float a=fwidth(d)+1e-5;float e=1.-smoothstep(0.,a,d);c=mix(c,cTrim,e);sE+=cGlow*e*(.55+uPow*2.);seam+=ln(d,.0014);}
     float fd=length(vWP-cameraPosition),det=smoothstep(.75,.25,max(fwidth(p.y),fwidth(p.x)+fwidth(p.z))*260.);
     if(plate<.5){vec2 q=isA?vec2(arm,z)*260.:vec2(atan(p.x,z)*42.,y*260.);float wv;if(sPat<.5){vec2 h=vec2(q.x+.5*floor(mod(q.y,2.)),q.y);vec2 f=fract(h)-.5;wv=smoothstep(.5,.2,length(f));}else if(sPat<1.5){wv=.5+.5*sin(q.x*3.)*sin(q.y*3.);}else{vec2 f=abs(fract(q*.35)-.5);wv=smoothstep(.5,.38,max(f.x,f.y));}c*=mix(1.,.72+.5*wv,det);sR=mix(.66,.5+.3*wv,det);sM=sMetal*.7;}
     else{sR=mix(.34,.2,sMetal);sM=max(sMetal,.35);c*=.9+.15*n3(p*30.);}
     c*=1.-clamp(seam,0.,1.)*.72;sE+=cGlow*clamp(glow,0.,1.)*(.7+uPow*2.6);
     float wear=smoothstep(.62,.8,n3(p*24.)*.6+n3(p*7.)*.5);c*=1.-wear*.18;
     if(uKind>.5&&uKind<1.5){float t=uTime*3.;float s=n3(p*9.+vec3(0,-t,0));c=mix(vec3(.004,.007,.01),c*.12,.25);float l=smoothstep(.56,.6,s)*smoothstep(.66,.61,s);sE=cGlow*(l*1.7+clamp(glow+seam*.35,0.,1.)*1.6);sE*=.6+.6*step(.25,fract(vWP.y*22.+uTime*4.));sR=.25;}
     
     if(uIced>.01){float n=n3(p*18.)*.6+n3(p*60.)*.4;c=mix(c,vec3(.72,.88,.97)*(.6+.5*n),uIced*smoothstep(.2,.6,n+uIced*.4));sR=mix(sR,.12,uIced);sE*=1.-uIced*.8;}
     return c;}`,
    fColor: 'if(uFade>0.&&h21(gl_FragCoord.xy)<uFade)discard;diffuseColor.rgb=suit();', fRough: 'roughnessFactor=mix(sR,sR*.55,uWet*.7);', fMetal: 'metalnessFactor=sM;', fEmis: 'totalEmissiveRadiance+=sE;',
    fOut: 'outgoingLight+=uHit*vec3(1.2,.8,.45)*pow(1.-saturate(dot(normal,normalize(vViewPosition))),1.5);outgoingLight+=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.5)*(uFogCol*.35+uSunCol*.12*(1.-uNight)+uNight*vec3(.16,.2,.3))*step(uKind,.5);outgoingLight+=diffuseColor.rgb*uNight*vec3(.3,.33,.42);',
  });
  m.userData.u = u; return m;
}
function dressSuit(mat, s, capeMat, glowOv, capeOv) { const u = mat.userData.u; u.cBase.value.set(s.base); u.cPanel.value.set(s.panel); u.cTrim.value.set(s.trim); u.cBoot.value.set(s.boot); u.cGlow.value.set(glowOv || s.glow); u.sMetal.value = s.metal; u.sPat.value = s.pat; if (capeMat) { capeMat.color.set(capeOv || s.cape); capeMat.userData.u.cGlow.value.set(glowOv || s.glow); capeMat.metalness = s.metal * .3; } }

/* ---- head ---- */
function headGeo(res, o = {}) {
  const j = o.jaw ?? 1, P = [
    [.03, ell(0, 1.8, -.008, .077, .094, .097)], [.03, ell(0, 1.748, .028, .063, .083, .068)], [.03, ell(0, 1.702, .036, .05 * j, .036, .052)], [.018, ell(0, 1.676, .073, .023 * j, .018, .019)], [.03, ell(.043 * j, 1.706, .004, .021, .024, .036)],
    [.022, cone(0, 1.63, -.012, 0, 1.72, -.01, .055, .055)], [.016, cone(.014, 1.7815, .0905, .05, 1.785, .07, .0085, .008)], [.022, ell(.046, 1.744, .064, .019, .012, .019)],
    [.012, cone(0, 1.774, .091, 0, 1.739, .113, .0068, .0095)], [.008, ell(0, 1.7345, .1145, .0105, .009, .0095)], [.006, ell(.0125, 1.732, .103, .0068, .0062, .0085)], [.012, ell(0, 1.708, .083, .03, .018, .02)],
    [.0045, cone(.003, 1.7095, .1015, .019, 1.7055, .0935, .0046, .0024)], [.005, cone(0, 1.6995, .1005, .0165, 1.7025, .0935, .0056, .003)], [.006, ell(.079, 1.757, -.008, .0075, .031, .018)], [.004, cone(.084, 1.783, -.013, .084, 1.735, -.001, .0045, .0035)],
  ];
  const socket = ell(.0315, 1.7615, .098, .0175, .0115, .02), groove = cone(0, 1.7042, .1065, .021, 1.7038, .0965, .0022, .0014), nost = ell(.0068, 1.7265, .107, .0032, .003, .005), ear = ell(.09, 1.757, .0, .008, .018, .009);
  const f = (x, y, z) => { x = Math.abs(x); let d = P[0][1](x, y, z); for (let i = 1; i < P.length; i++) { const e = P[i][1](x, y, z); if (e - d < P[i][0]) d = smin(d, e, P[i][0]); } d = -smin(-d, socket(x, y, z), .011); d = -smin(-d, groove(x, y, z), .003); d = -smin(-d, nost(x, y, z), .003); return -smin(-d, ear(x, y, z), .006); };
  const g = polygonize(f, [-.1, 1.625, -.12], [.1, 1.905, .135], res), p = g.attributes.position, n = p.count, mk = () => new Float32Array(n * 3), jaw = mk(), smile = mk(), brow = mk(), blink = mk();
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(x);
    const w = smooth(1.7046, 1.7032, y) * smooth(.0, .055, z) * smooth(1.635, 1.66, y); if (w > 0) { const a = .34 * w, dy = y - 1.735, dz = z; jaw[i * 3 + 1] = dy * Math.cos(a) - dz * Math.sin(a) - dy; jaw[i * 3 + 2] = dy * Math.sin(a) + dz * Math.cos(a) - dz; }
    const s = Math.exp(-((ax - .023) ** 2 + (y - 1.704) ** 2) / .00016) * smooth(.05, .08, z); smile[i * 3] = Math.sign(x) * .005 * s; smile[i * 3 + 1] = .0065 * s; smile[i * 3 + 2] = -.003 * s; const ck = Math.exp(-((ax - .04) ** 2 + (y - 1.735) ** 2) / .0003) * smooth(.04, .07, z); smile[i * 3 + 1] += .003 * ck; smile[i * 3 + 2] += .002 * ck;
    const b = Math.exp(-((ax - .02) ** 2 * .7 + (y - 1.785) ** 2) / .00022) * smooth(.05, .08, z); brow[i * 3 + 1] = -.006 * b; brow[i * 3] = -Math.sign(x) * .003 * b; brow[i * 3 + 2] = .002 * b;
  }
  g.morphAttributes.position = [jaw, smile, brow].map(a => new T.BufferAttribute(a, 3)); g.morphTargetsRelative = true; return g;
}
function hairGeo(res, st = 0) {
  const base = ell(0, 1.806, -.013, .084, .1, .104), f = (x, y, z) => {
    let d = base(x, y, z); const sx = x + .02; // side-swept: heavier to one side, cropped at the temples
    const sweep = .017 * smooth(1.8, 1.88, y) + .013 * smooth(-.02, .07, z) * smooth(1.82, 1.87, y) * (1 + sx * 5);
    const st1 = Math.sin((x * .9 + z * .55 + Math.sin(y * 60) * .004) * 330) * .0014 + Math.sin((x * .5 - z * .8) * 170 + y * 90) * .0017; d -= sweep + st1 * smooth(1.77, 1.84, y);
    const line = 1.826 + smooth(.02, .09, z) * .014 - Math.abs(x + .015) * .1 * smooth(.02, .08, z), side = 1.752 + smooth(-.03, .045, z) * .085, cut = Math.max(z > .03 ? line - y : -9, side - y + (st ? -.03 * smooth(0, -.08, z) : 0)); d = Math.max(d, cut + st1 * 2);
    return Math.max(d, 1.7 - y); };
  return polygonize(f, [-.13, 1.69, -.15], [.13, 1.96, .14], res);
}
class Face {
  constructor(res, o = {}) {
    this.g = new T.Group(); this.skin = patch(new T.MeshStandardMaterial({ color: o.skin || 0xa97c62, roughness: .52 }), { key: 'skin', uniforms: { uIced: this.iced = { value: 0 }, uKind: { value: o.kind || 0 }, cGlow: this.glow = { value: new T.Color(o.glow || 0xffffff) } }, vPars: 'varying vec3 vR;', vBegin: 'vR=position;', fPars: `varying vec3 vR;uniform float uIced,uKind;uniform vec3 cGlow;`,
      fColor: `{vec3 p=vR;float ax=abs(p.x);vec3 c=diffuseColor.rgb;float n=n3(p*70.)*.5+n3(p*260.)*.5;c*=.93+.13*n;c=mix(c,c*vec3(1.12,.78,.72),exp(-(pow(ax-.044,2.)+pow(p.y-1.735,2.))*1700.)*.22*step(.03,p.z));c=mix(c,c*vec3(1.1,.75,.7),exp(-dot(p-vec3(0,1.734,.115),p-vec3(0,1.734,.115))*4500.)*.2);
       float lip=smoothstep(1.,.72,length(vec2(p.x/.0225,(p.y-1.7042+abs(p.x)*.05)/.0088)))*step(.085,p.z);c=mix(c,vec3(.46,.2,.17)*(diffuseColor.r*1.5),lip*.75);
       float stub=smoothstep(1.728,1.705,p.y)*smoothstep(-.02,.03,p.z)*smoothstep(1.645,1.67,p.y)*(1.-lip);c*=1.-stub*.2*(.55+.75*n3(p*600.));c*=1.-.32*exp(-(pow((ax-.0315)/.021,2.)+pow((p.y-1.762)/.0135,2.))*1.1)*step(.05,p.z);c*=mix(.5,1.,smoothstep(1.64,1.68,p.y+p.z*.3));
       if(uIced>0.)c=mix(c,vec3(.75,.88,.95),uIced*.8);if(uKind>.5){c=vec3(.006,.01,.013);}diffuseColor.rgb=c;}`,
      fRough: 'roughnessFactor=.5+.12*n3(vR*300.)-uWet*.2;', fEmis: 'if(uKind>.5){float s=n3(vR*24.+vec3(0,-uTime*3.,0));totalEmissiveRadiance+=cGlow*smoothstep(.55,.6,s)*smoothstep(.67,.61,s)*1.6;}',
      fOut: 'if(uKind<.5){float nv=saturate(dot(normal,normalize(vViewPosition)));outgoingLight+=diffuseColor.rgb*vec3(.2,.07,.04)*pow(1.-nv,2.)*(.25+uSunCol*(1.-uNight)*.5);outgoingLight+=diffuseColor.rgb*uNight*vec3(.26,.27,.33);}' });
    this.head = new T.Mesh(headGeo(res, o), this.skin); this.head.castShadow = this.head.receiveShadow = true; this.g.add(this.head); this.head.morphTargetInfluences = [0, 0, 0];
    this.hairMat = patch(new T.MeshStandardMaterial({ color: o.hair || 0x2a1d15, roughness: .42 }), { key: 'hair', vPars: 'varying vec3 vR;', vBegin: 'vR=position;', fPars: 'varying vec3 vR;', fColor: `{float s=n2(vec2((vR.x*.9+vR.z*.55)*900.,vR.y*40.));diffuseColor.rgb*=.55+.8*s;float w=smoothstep(.006,.0,abs(vR.x+.042-(vR.z)*.1)-.008);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.64,.62)*(.6+.5*s),w*${o.streak === false ? '0.' : '.85'});}`, fRough: 'roughnessFactor=.36+.3*n2(vec2((vR.x+vR.z)*700.,3.));' });
    if (o.hairOn !== false) { const h = new T.Mesh(hairGeo(res * 1.1), this.hairMat); h.castShadow = true; this.g.add(h); }
    this.eyeMat = new T.ShaderMaterial({ uniforms: { uSun: U.uSun, uSunCol: U.uSunCol, uHor: U.uHor, uNight: U.uNight, gl: { value: 0 }, gc: { value: new T.Color(o.glow || 0xffb648) }, iris: { value: new T.Color(o.iris || 0x5c7f74) } }, vertexShader: 'varying vec3 p,n;void main(){p=normalize(position);n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p,n;uniform vec3 uSun,uSunCol,uHor,gc,iris;uniform float uNight,gl;${GLSL_NOISE}void main(){float r=length(p.xy);vec3 c=vec3(.56,.53,.5);c=mix(c,vec3(.7,.4,.36),smoothstep(.55,1.,abs(p.x))*.4);if(p.z>0.){float an=atan(p.y,p.x);vec3 ir=iris*(.5+.9*n2(vec2(an*9.,r*7.)));ir*=smoothstep(.45,.36,r)*.8+.2;c=mix(ir,c,smoothstep(.42,.46,r));c=mix(vec3(.004),c,smoothstep(.17,.2,r));}
      float l=max(dot(n,uSun),0.)*(1.-uNight);c*=uHor*.75+uSunCol*l*1.1+.05;float hl=smoothstep(.95,.985,dot(normalize(p),normalize(vec3(.3,.42,.86))));c+=hl*(.35+uHor)*1.1;c=mix(c,gc*4.5+.8,gl);gl_FragColor=vec4(c,1.);}` });
    const eg = new T.SphereGeometry(.0136, 18, 14), lg = new T.SphereGeometry(.0148, 18, 8, 0, TAU, 0, PI * .5); this.eyes = []; this.lids = []; this.brows = [];
    const lidMat = new T.MeshStandardMaterial({ color: this.skin.color.clone().multiplyScalar(o.kind ? .02 : .82), roughness: .6, side: T.DoubleSide }); patch(lidMat, { key: 'p' });
    for (const s of [-1, 1]) {
      const e = new T.Mesh(eg, this.eyeMat); e.position.set(s * .0312, 1.7612, .0793); this.g.add(e); this.eyes.push(e); const u = new T.Group(); u.position.copy(e.position); const a = new T.Mesh(lg, lidMat), b = new T.Mesh(lg, lidMat); a.userData.up = 1; u.add(a, b); this.g.add(u); this.lids.push([a, b]);
      const c = new T.CatmullRomCurve3([V(s * .0125, 1.7795, .1005), V(s * .026, 1.785, .0985), V(s * .04, 1.7845, .0885), V(s * .0515, 1.778, .073)]), bg = new T.TubeGeometry(c, 12, .0031, 6, false); const w = new T.Mesh(bg, this.hairMat); w.visible = o.hairOn !== false || !!o.brows; const pv = new T.Group(); pv.position.set(s * .032, 1.784, .092); bg.translate(-s * .032, -1.784, -.092); w.scale.set(1, 1.35, 1); pv.add(w); this.g.add(pv); this.brows.push(pv);
    }
    this.g.position.set(0, -JOINTS.head[1], 0); this.v = { jaw: 0, smile: 0, brow: 0, lid: 0, wide: 0, gl: 0 }; this.t = { jaw: 0, smile: .12, brow: .1, wide: 0, gl: 0 }; this.bl = 2; this.look = [0, 0]; this.talk = 0;
  }
  mood(m) { const M = { calm: [0, .15, .1, 0], happy: [.08, 1, 0, .1], angry: [.12, -.25, 1, 0], strain: [.45, -.3, 1, -.2], shock: [.5, 0, -.5, .5], hurt: [.35, -.4, .8, -.5], focus: [0, 0, .7, -.15] }[m] || [0, .1, .1, 0]; [this.t.jaw, this.t.smile, this.t.brow, this.t.wide] = M; }
  update(dt) {
    const v = this.v, t = this.t; for (const k in t) v[k] = damp(v[k], t[k], 11, dt); this.bl -= dt; let b = 0; if (this.bl < .16) { b = 1 - Math.abs(this.bl - .08) / .08; if (this.bl <= 0) this.bl = rnd(2, 5); }
    let j = v.jaw; if (this.talk > 0) { this.talk -= dt; j = Math.max(0, .28 + .34 * Math.sin(G.time * 17) + .2 * Math.sin(G.time * 29)); }
    const m = this.head.morphTargetInfluences; m[0] = j; m[1] = v.smile + (this.talk > 0 ? .3 * Math.sin(G.time * 11) : 0); m[2] = v.brow; this.eyeMat.uniforms.gl.value = v.gl;
    for (const [i, l] of this.lids.entries()) { const sq = clamp(.33 + v.brow * .14 - v.wide * .3 + b * 1.2, -.2, 1); l[0].rotation.x = lerp(-.62, .78, clamp(sq)); l[1].rotation.x = PI + lerp(.42, .02, clamp(sq * .8)); this.brows[i].position.y = 1.784 - v.brow * .0055 + v.wide * .004; this.brows[i].rotation.z = (i ? 1 : -1) * (v.brow * .3 - v.wide * .12); this.eyes[i].rotation.set(this.look[1], this.look[0], 0); }
  }
}

/* ---- cloth ---- */
class Cape {
  constructor(rig, o = {}) {
    const W = this.W = o.w || 13, H = this.H = o.h || 17, n = W * H, L = o.len || 1.32; this.rig = rig; this.s = rig.scale; this.x = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.anch = []; this.cons = []; this.first = true; this.ragged = o.ragged;
    const rest = (i, j) => { const u = i / (W - 1) * 2 - 1, v = j / (H - 1), len = L * (.74 + .3 * Math.pow(Math.abs(u), 1.4)); return [u * lerp(.178, .43, Math.pow(v, .85)), -v * len, -.02 - .06 * v]; };
    for (let i = 0; i < W; i++) { const u = i / (W - 1) * 2 - 1; this.anch.push(V(u * .178, 1.522 - Math.abs(u) * .012 - JOINTS.chest[1], -.092 + Math.pow(Math.abs(u), 3) * .075)); }
    const C = (a, b, k) => { const p = rest(a % W, a / W | 0), q = rest(b % W, b / W | 0); this.cons.push(a, b, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * this.s, k); };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * W + i; if (i < W - 1) C(a, a + 1, 1); if (j < H - 1) C(a, a + W, 1); if (i < W - 1 && j < H - 1) { C(a, a + W + 1, .5); C(a + 1, a + W, .5); } if (j < H - 2) C(a, a + 2 * W, .22); if (i < W - 2) C(a, a + 2, .16); }
    const g = this.geo = new T.BufferGeometry(), I = [], uv = []; g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3)); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) uv.push(i / (W - 1), j / (H - 1)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; I.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); } g.setIndex(I);
    const u = { cGlow: { value: new T.Color(0xffb648) }, uFade: { value: 0 } }; this.mat = patch(new T.MeshStandardMaterial({ color: 0xd9812a, roughness: .72, side: T.DoubleSide }), { key: 'cape' + (o.ragged ? 'r' : ''), uniforms: u, vPars: 'varying vec2 vQ;', vBegin: 'vQ=uv;', fPars: 'varying vec2 vQ;uniform vec3 cGlow;uniform float uFade;', fColor: `if(uFade>0.&&h21(gl_FragCoord.xy)<uFade)discard;${o.ragged ? 'if(vQ.y>.72+.28*n2(vec2(vQ.x*22.,1.)))discard;' : ''}{vec2 q=vQ*vec2(240.,300.);float wv=.5+.25*sin(q.x*3.)+.25*sin(q.y*3.);float dt=smoothstep(8.,2.,length(vWP-cameraPosition));diffuseColor.rgb*=mix(1.,.8+.35*wv,dt);float e=min(min(vQ.x,1.-vQ.x)*.8,1.-vQ.y);float hem=smoothstep(.022,.018,abs(e-.03));diffuseColor.rgb*=1.-.35*hem;if(!gl_FrontFacing)diffuseColor.rgb*=vec3(.5,.52,.56);}`,
      fEmis: '{float e=min(min(vQ.x,1.-vQ.x)*.8,1.-vQ.y);totalEmissiveRadiance+=cGlow*smoothstep(.006,.003,abs(e-.05))*.5;}', fOut: '{float bk=max(dot(-normal,normalize((viewMatrix*vec4(uSun,0.)).xyz)),0.);outgoingLight+=diffuseColor.rgb*uSunCol*bk*.5*(1.-uNight);vec3 V0=normalize(vViewPosition);outgoingLight+=diffuseColor.rgb*pow(1.-abs(dot(normal,V0)),3.)*.45*(uFogCol+.1);outgoingLight+=diffuseColor.rgb*uNight*vec3(.3,.3,.36);}' }); this.mat.userData.u = u;
    this.mesh = new T.Mesh(g, this.mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh); this.acc = 0; this.pv = V(); this.pc = V(); this.f = 0;
    this.caps = [['chest', 'hips', .168, 0], ['hips', 'legL', .15, 0], ['hips', 'legR', .15, 0], ['neck', 'chest', .1, .02], ['legL', 'shinL', .115, 0], ['legR', 'shinR', .115, 0], ['shinL', 'footL', .075, 0], ['shinR', 'footR', .075, 0], ['armL', 'foreL', .06, 0], ['armR', 'foreR', .06, 0]];
  }
  /* Simulated around the wearer: their motion arrives as wind and inertia, which stays stable at any speed. */
  update(dt, vel) {
    if (!this.mesh.visible) { this.first = true; return; } const { W, H, x, o, s } = this, c = this.pc.copy(this.rig.root.position), chest = this.rig.b.chest, A = [], n = W * H; this.rig.root.updateMatrixWorld(true);
    for (const a of this.anch) A.push(_a.copy(a).applyMatrix4(chest.matrixWorld).sub(c).clone());
    if (this.first) { this.first = false; const bk = _b.set(0, 0, -1).applyQuaternion(this.rig.root.quaternion); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 3, t = j / (H - 1) * 1.2 * s; x[k] = o[k] = A[i].x + bk.x * t * .3; x[k + 1] = o[k + 1] = A[i].y - t; x[k + 2] = o[k + 2] = A[i].z + bk.z * t * .3; } }
    const caps = this.caps.map(([a, b, r, z]) => { const p = this.rig.worldOf(a, V()).sub(c), q = this.rig.worldOf(b, V()).sub(c); return [p, q, r * s]; });
    const sp = vel.length(), wm = sp < .01 ? 0 : (22 * (1 - Math.exp(-sp / 24)) + Math.min(sp, 420) * .035) / sp, wx = -vel.x * wm + WX.wind * 2.4, wy = -vel.y * wm, wz = -vel.z * wm + .5, ax = clamp((vel.x - this.pv.x) / Math.max(dt, .004), -60, 60) * .25, ay = clamp((vel.y - this.pv.y) / Math.max(dt, .004), -60, 60) * .25, az = clamp((vel.z - this.pv.z) / Math.max(dt, .004), -60, 60) * .25; this.pv.copy(vel);
    this.acc = Math.min(this.acc + dt, .05); const h = 1 / 90, t0 = U.uTime.value;
    while (this.acc >= h) {
      this.acc -= h; this.f += h; const turb = 1.2 + Math.min(sp, 300) * .045;
      for (let j = 1; j < H; j++) for (let i = 0; i < W; i++) {
        const k = (j * W + i) * 3, l = (j * W + Math.max(i - 1, 0)) * 3, r = (j * W + Math.min(i + 1, W - 1)) * 3, u = k - W * 3, d = j < H - 1 ? k + W * 3 : k;
        const ex = x[r] - x[l], ey = x[r + 1] - x[l + 1], ez = x[r + 2] - x[l + 2], fx = x[d] - x[u], fy = x[d + 1] - x[u + 1], fz = x[d + 2] - x[u + 2]; let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        const w1 = Math.sin(this.f * 9.1 + j * .55 + i * .4) + Math.sin(this.f * 15.7 - j * .9 + i * .8) * .6, w2 = Math.sin(this.f * 6.3 + i * .7 + j * .3);
        const vx = (x[k] - o[k]) / h, vy = (x[k + 1] - o[k + 1]) / h, vz = (x[k + 2] - o[k + 2]) / h, rx = wx + w2 * turb - vx, ry = wy + w1 * turb * .7 - vy, rz = wz + w1 * turb * .6 - vz, q = (rx * nx + ry * ny + rz * nz) * 2.6;
        const dx = .985; const X = x[k], Y = x[k + 1], Z = x[k + 2];
        x[k] += (X - o[k]) * dx + (nx * q + rx * .5 - ax) * h * h; x[k + 1] += (Y - o[k + 1]) * dx + (ny * q + ry * .5 - ay - 9.8) * h * h; x[k + 2] += (Z - o[k + 2]) * dx + (nz * q + rz * .5 - az) * h * h; o[k] = X; o[k + 1] = Y; o[k + 2] = Z;
      }
      for (let i = 0; i < W; i++) { x[i * 3] = A[i].x; x[i * 3 + 1] = A[i].y; x[i * 3 + 2] = A[i].z; }
      const K = this.cons; for (let it = 0; it < 5; it++) {
        for (let q = 0; q < K.length; q += 4) { const a = K[q] * 3, b = K[q + 1] * 3, pa = K[q] < W, pb = K[q + 1] < W; if (pa && pb) continue; let dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2]; const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; let f = (l - K[q + 2]) / l * K[q + 3]; if (l < K[q + 2]) f *= .5; const wa = pa ? 0 : pb ? 1 : .5, wb = 1 - wa; x[a] += dx * f * wa; x[a + 1] += dy * f * wa; x[a + 2] += dz * f * wa; x[b] -= dx * f * wb; x[b + 1] -= dy * f * wb; x[b + 2] -= dz * f * wb; }
        if (it & 1) for (const [p, q, r] of caps) { const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, ll = dx * dx + dy * dy + dz * dz || 1; for (let k = W * 3; k < n * 3; k += 3) { const px = x[k] - p.x, py = x[k + 1] - p.y, pz = x[k + 2] - p.z; const t = clamp((px * dx + py * dy + pz * dz) / ll), ux = px - dx * t, uy = py - dy * t, uz = pz - dz * t, d2 = ux * ux + uy * uy + uz * uz; if (d2 < r * r && d2 > 1e-9) { const d = Math.sqrt(d2), m = (r - d) / d; x[k] += ux * m; x[k + 1] += uy * m; x[k + 2] += uz * m; } } }
      }
      const gy = this.floor === undefined ? -1e9 : this.floor - c.y + .03; for (let k = 0; k < n * 3; k += 3) { if (x[k + 1] < gy) { x[k + 1] = gy; o[k] = lerp(o[k], x[k], .5); o[k + 2] = lerp(o[k + 2], x[k + 2], .5); } if (!(Math.abs(x[k]) < 9)) { this.first = true; return; } }
    }
    this.geo.attributes.position.array.set(x); this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals(); this.mesh.position.copy(c);
  }
}
