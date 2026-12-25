import * as THREE from 'three';
import ORBITS from './comets.json';
import { NOISE } from './glsl.js';
import { conicPoint, cometAt } from './physics.js';
import { rockGeometry, rockMaterial } from './rocks.js';

// Real comets that round the Sun in the coming years. Their orbits come from JPL Horizons (scripts/prepare_comets.py),
// worked out for each comet's next pass with the pull of the planets included. tp = day closest to the Sun, since 2000.
const ABOUT = {
  '2P': ['Encke', 0.7, 'No bright comet comes round more often. Its dust gives us the Taurid meteors every autumn.'],
  'C/2026 O1': ['PANSTARRS', 1, 'Found in 2026 by a telescope in Hawaii. Its path is so stretched that if it ever returns, it will take many thousands of years.'],
  '45P': ['Honda–Mrkos–Pajdušáková', 0.65, 'A small one, barely 1.5 km wide. In 2011 it passed just 9 million km from Earth.'],
  '17P': ['Holmes', 0.9, 'In October 2007 it grew half a million times brighter in two days, and its cloud of dust swelled wider than the Sun.'],
  '67P': ['Churyumov–Gerasimenko', 0.8, 'The Rosetta spacecraft flew beside it for two years and set the lander Philae on it in 2014.'],
  '96P': ['Machholz', 0.6, 'It dives to about a ninth of Earth’s distance from the Sun, far inside the orbit of Mercury.'],
  'C/2026 C1': ['Tsuchinshan', 1.2, 'Found in 2026 by China’s Purple Mountain Observatory. It will pass just outside the orbit of Earth.'],
  '19P': ['Borrelly', 0.8, 'Shaped like a bowling pin, as the Deep Space 1 probe saw when it flew past in 2001.'],
  '81P': ['Wild 2', 0.8, 'The Stardust probe caught dust from its tail and brought it back to Earth in 2006.'],
  '46P': ['Wirtanen', 0.7, 'In December 2018 it passed 11.6 million km from Earth, close enough to see without a telescope.'],
  'C/2014 UN271': ['Bernardinelli–Bernstein', 9, 'The largest comet core ever measured, over 100 km wide. It never comes closer than just outside the orbit of Saturn.'],
  '103P': ['Hartley 2', 0.7, 'Peanut-shaped, and seen in 2010 throwing out a blizzard of fluffy ice.'],
  '55P': ['Tempel–Tuttle', 0.9, 'The parent of the Leonid meteors. In some years its dust has made them fall like rain.'],
  '21P': ['Giacobini–Zinner', 0.8, 'The first comet ever visited: a spacecraft flew through its tail in 1985.'],
  '8P': ['Tuttle', 0.8, 'Its dust makes the Ursid meteors, seen just before Christmas.'],
  '1P': ['Halley', 1.35, 'The most famous of all, recorded since at least 240 BC. In 2061 it will be far better placed than on its last visit, in 1986.']
};
export const COMETS = Object.entries(ORBITS).map(([id, o]) => ({ id, ...o, name: ABOUT[id][0], gain: ABOUT[id][1], text: ABOUT[id][2] })).sort((a, b) => a.tp - b.tp);

const V3 = THREE.Vector3;
const glow = o => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', ...o });
const COMA = /* glsl */`varying vec2 vUv;uniform float uAct,uClose,uTime;${NOISE}void main(){
  vec2 p=(vUv-.5)*2.;float r=length(p);if(r>1.)discard;float wisp=fbm(vec3(p/max(r,.02)*2.2,r*5.-uTime*.12),4);
  vec3 c=vec3(.28,.85,.62)*exp(-r*5.5)*(.55+.8*wisp)*mix(.75,.085,uClose)+vec3(1.,.92,.78)*(exp(-r*30.)*3.2*(1.-.985*uClose)+exp(-r*12.)*mix(.5,.05,uClose));
  gl_FragColor=vec4(c*uAct*smoothstep(1.,.6,r),1.);}`;
// The straight blue tail is gas, torn off by the solar wind into fine rays. The broad pale one is dust, pushed out by sunlight;
// each grain falls behind the comet as it climbs, so the tail curves back along the orbit.
const TAIL = /* glsl */`varying vec2 vUv;uniform float uTime,uAct,uCurve,uClose;${NOISE}void main(){
  float x=vUv.x,y=(vUv.y-.5)*2.,w=.010+.070*x,v=(y-.014*sin(x*11.-uTime*.7)*x)/w;
  float st=fbm(vec3(x*3.4-uTime*.32,v*2.6,uTime*.04),5),ray=ridged(vec3(v*3.6,x*1.3-uTime*.15,3.),4),ion=exp(-v*v*.75)*(.12+2.4*st*st+1.1*pow(ray,4.))*exp(-x*2.2);
  float dw=.018+.25*x,u=(y-uCurve*.62*x*x)/dw,edge=u*uCurve>0.?1.7:.75,band=fbm(vec3(u*3.+x*7.,x*8.-uTime*.07,5.),5),dust=exp(-u*u*edge)*exp(-x*2.8)*(.45+1.1*smoothstep(.34,.72,band));
  gl_FragColor=vec4((vec3(.24,.55,1.)*ion*.8+vec3(1.,.84,.62)*dust*.62)*uAct*mix(1.,.30*smoothstep(.0,.16,x)+.05,uClose)*smoothstep(0.,.010,x)*smoothstep(1.,.7,x),1.);}`;

export function createComets(scene, { shared, coarse, onScreen }) {
  const quad = new THREE.PlaneGeometry(1, 1), strip = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0);
  const list = COMETS.map(c => {
    const uAct = { value: 0 }, uClose = { value: 0 }, uCurve = { value: 0 };
    const coma = new THREE.Mesh(quad, glow({ uniforms: { uAct, uClose, uTime: shared.uTime }, fragmentShader: COMA })), tail = new THREE.Mesh(strip, glow({ uniforms: { uTime: shared.uTime, uAct, uCurve, uClose }, fragmentShader: TAIL }));
    const pts = []; for (let k = 1; k < 900; k++) { const p = conicPoint(c, -Math.PI + (k / 450) * Math.PI); if (p) pts.push(onScreen(p, new V3())); }
    const path = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x8fc4ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    tail.matrixAutoUpdate = false; tail.frustumCulled = coma.frustumCulled = false; tail.renderOrder = coma.renderOrder = 4; scene.add(coma, tail, path);
    return { ...c, au: [1, 0, 0], pos: new V3(), away: new V3(1, 0, 0), lag: new V3(0, 0, 1), r: 0.12, act: 0, coma, tail, path, uAct, uClose, uCurve };
  });

  // Up close: a dark two-lobed core turning in the light, with dust fountains on its sunlit side and gas streaming off ----------
  const near = new THREE.Group(), core = new THREE.Group(), stone = rockMaterial([0.72, 0.68, 0.63]);
  for (const [seed, s, x, y] of [[77, 0.66, -0.34, 0], [81, 0.5, 0.46, 0.14]]) { const m = new THREE.Mesh(rockGeometry(coarse ? 14 : 40, seed), stone); m.scale.setScalar(s); m.position.set(x, y, 0); core.add(m); }
  core.scale.setScalar(list[0].r); near.add(core); scene.add(near);
  const U = { uTime: shared.uTime, uBasis: { value: new THREE.Matrix3() }, uPos: { value: new V3() }, uAct: { value: 1 }, uPx: { value: 1 }, uTurn: { value: 0 }, uR: { value: list[0].r } };
  const cloud = (n, vertexShader, colour) => {
    const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('rnd', new THREE.BufferAttribute(a, 4));
    const p = new THREE.Points(g, glow({ uniforms: U, vertexShader, fragmentShader: `varying float vA;varying float vK;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(${colour}*exp(-d*d*2.8)*vA,1.);}` }));
    p.frustumCulled = false; p.renderOrder = 5; near.add(p); return p;
  };
  const HEAD = 'attribute vec4 rnd;uniform mat3 uBasis;uniform vec3 uPos;uniform float uTime,uAct,uPx,uTurn,uR;varying float vA,vK;';
  // each grain leaves a jet at speed v and is then pushed away from the Sun: the "fountain" of comet physics
  cloud(coarse ? 9000 : 70000, `${HEAD}void main(){
    float T=26.*rnd.z*rnd.z+3.,f=fract(rnd.x+uTime/T),a=f*T,j=floor(rnd.y*9.),h=j*2.39+uTurn,tilt=sin(j*4.7)*1.1;
    vec3 jet=normalize(vec3(cos(h)*cos(tilt),sin(tilt),sin(h)*cos(tilt)));vec3 lit=normalize(vec3(-.9,0.,0.)+jet*.95);
    vec3 dir=normalize(mix(jet,lit,.55)+(vec3(fract(rnd.w*17.),fract(rnd.w*71.),fract(rnd.w*131.))-.5)*(.28+.5*step(.8,rnd.w)));
    float sun=smoothstep(.1,-.5,jet.x),v=(.10+.11*rnd.w)*(.6+.4*sun),g=.016+.020*fract(rnd.w*37.);
    vec3 p=dir*(uR*.55+v*a*exp(-a*.05))+vec3(.5*g*a*a,.0022*a*a*a*.35,0.);
    vec4 q=viewMatrix*vec4(uPos+uBasis*p,1.);vK=sun;vA=uAct*(.12+.9*sun)*smoothstep(0.,.03,f)*pow(1.-f,1.4)*.55;gl_Position=projectionMatrix*q;gl_PointSize=uPx*clamp((.6+1.6*rnd.w*rnd.w*rnd.w)*2.1/-q.z,.8,4.5);}`, 'mix(vec3(.75,.62,.5),vec3(1.,.9,.74),vK)');
  cloud(coarse ? 4000 : 26000, `${HEAD}void main(){
    float T=5.+4.*rnd.z,f=fract(rnd.x+uTime/T),a=f*T,ray=floor(rnd.y*13.)/13.*6.2832,w=.05+.16*sqrt(rnd.w);
    float x=.10*a+.17*a*a,s=w*(1.+.16*x);vec3 p=vec3(x-.12,cos(ray)*s+.03*sin(x*2.4-uTime*1.3+ray)*x*.35,sin(ray)*s);
    vec4 q=viewMatrix*vec4(uPos+uBasis*p,1.);vK=0.;vA=uAct*smoothstep(0.,.1,f)*pow(1.-f,1.6)*.30;gl_Position=projectionMatrix*q;gl_PointSize=uPx*clamp(1.8/-q.z,.8,2.4);}`, 'vec3(.34,.62,1.)');

  const X = new V3(), Y = new V3(), Z = new V3(), ahead = new V3(), s = new V3(), next = [0, 0, 0];
  return {
    list, extras: [...list.map(c => c.tail), ...near.children.filter(o => o.isPoints)],
    /** `close` is the comet being visited, if any. */
    update(days, camera, px, show, close) {
      for (const c of list) {
        onScreen(cometAt(c, days, c.au), c.pos); onScreen(cometAt(c, days + 0.02, next), ahead);
        const d = Math.hypot(...c.au), here = c === close; c.act = Math.min(1.7, (1.35 / d) ** 2 * c.gain); if (here) c.act = Math.max(c.act, 0.55);   // ice boils off with the sunlight, which falls as 1/r^2
        c.away.copy(c.pos).normalize(); c.lag.subVectors(c.pos, ahead); c.lag.addScaledVector(c.away, -c.lag.dot(c.away)).normalize();
        const on = show && c.act > 0.035; c.coma.visible = c.tail.visible = c.path.visible = on; if (!on) continue;
        c.uAct.value = c.act; c.uClose.value = here ? 1 : 0; c.path.material.opacity = here ? 0.2 : Math.min(0.13, c.act * 0.1);
        c.coma.position.copy(c.pos); c.coma.quaternion.copy(camera.quaternion); c.coma.scale.setScalar(4.4);
        Z.subVectors(camera.position, c.pos); X.copy(c.away); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y); c.uCurve.value = Y.dot(c.lag);
        const len = 30 * Math.min(1.5, c.act * 0.9 + 0.2); c.tail.matrix.makeBasis(X, Y, Z).scale(s.set(len, len * 0.6, 1)).setPosition(c.pos); c.tail.matrixWorldNeedsUpdate = true;
      }
      near.visible = !!close; if (!close) return;
      core.position.copy(close.pos); U.uTurn.value = shared.uTime.value * 0.09; core.rotation.set(0.35, shared.uTime.value * 0.09, 0.2); U.uPos.value.copy(close.pos); U.uAct.value = Math.min(1.25, close.act); U.uPx.value = px;
      Z.crossVectors(close.away, close.lag); U.uBasis.value.set(close.away.x, close.lag.x, Z.x, close.away.y, close.lag.y, Z.y, close.away.z, close.lag.z, Z.z);
    }
  };
}
