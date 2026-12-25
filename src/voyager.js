import * as THREE from 'three';
import PATHS from './voyager.json';
import { box, createCraft, rod, truss, tube } from './craft.js';
import { createStreaks, createTrail } from './rocket.js';
import { toward, turned } from './flight.js';

const V3 = THREE.Vector3, S = 0.05, UP = new V3(0, 1, 0), mix = THREE.MathUtils.lerp;   // one model unit is 1.85 m, half the width of the big dish
export const TINT = { v1: '#ffb35c', v2: '#6fb7ff' };

/** Voyager to scale: a 3.7 m dish, a ten-sided body, three nuclear generators, the camera arm, two whip antennas, a long boom and the Golden Record. */
function model() {
  const p = [], add = (g, mat) => p.push([g, mat]), bowl = [];
  for (let i = 0; i <= 28; i++) { const r = 0.05 + 0.95 * (i / 28); bowl.push(new THREE.Vector2(r, 0.36 + 0.27 * r * r)); }
  add(new THREE.LatheGeometry(bowl, 128).rotateX(Math.PI / 2), 12); add(new THREE.TorusGeometry(1, 0.012, 10, 128).translate(0, 0, 0.63), 0); add(new THREE.TorusGeometry(0.52, 0.02, 10, 96).translate(0, 0, 0.41), 0);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.3; add(rod([Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.5], [Math.cos(a) * 0.1, Math.sin(a) * 0.1, 1.06], 0.009), 0); }
  add(tube(0, 0, 1.07, 0.15, 0.022, 1, { r2: 0.11 }), 12); add(tube(0, 0, 0.47, 0.075, 0.12, 1, { r2: 0.05 }), 0); add(tube(0, 0, 0.62, 0.03, 0.05), 2);
  // body: ten bays, some with louvres, some in gold or black blankets
  add(tube(0, 0, 0.02, 0.485, 0.14, 1, { seg: 10 }).rotateZ(Math.PI / 10), 9);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + Math.PI / 10, at = g => g.rotateZ(a); add(at(box(0.468, 0, 0.02, 0.008, 0.13, 0.12)), [4, 9, 2, 4, 9, 4, 2, 9, 4, 9][k]);
    if (k % 3 === 0) for (let j = -3; j <= 3; j++) add(at(box(0.482, 0, 0.02 + j * 0.03, 0.006, 0.11, 0.005)), 0);
    add(rod([Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.16], [Math.cos(a + (k % 2 ? 0.3 : -0.3)) * 0.52, Math.sin(a + (k % 2 ? 0.3 : -0.3)) * 0.52, 0.41], 0.008), 0);
  }
  add(new THREE.SphereGeometry(0.2, 48, 32).translate(0, 0, -0.08), 4); add(tube(0, 0, -0.13, 0.36, 0.02, 1, { seg: 64 }), 2);
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.6; add(rod([Math.cos(a) * 0.42, Math.sin(a) * 0.42, -0.1], [Math.cos(a) * 0.5, Math.sin(a) * 0.5, -0.42], 0.011), 0); add(tube(Math.cos(a) * 0.5, Math.sin(a) * 0.5, -0.44, 0.02, 0.025, 1, { r2: 0.03, seg: 16 }), 0); }
  // the Golden Record, on the side that faces +y
  add(tube(0, 0.482, 0.02, 0.112, 0.006, 3, { seg: 96 }), 0); add(tube(0, 0.491, 0.02, 0.1, 0.005, 3, { seg: 128 }), 11); add(tube(0, 0.498, 0.02, 0.008, 0.004, 3, { seg: 24 }), 0);
  // three generators on their boom
  add(rod([-0.45, 0, 0], [-0.98, -0.05, -0.05], 0.02), 0);
  for (let k = 0; k < 3; k++) { const x = -1.14 - k * 0.33; add(tube(x, -0.05, -0.05, 0.075, 0.145, 2, { seg: 32 }), 9); for (let j = 0; j < 6; j++) add(box(0, 0.1, 0, 0.135, 0.035, 0.004).rotateX((j / 6) * Math.PI * 2).translate(x, -0.05, -0.05), 3); for (const s of [-1, 1]) add(tube(x + s * 0.15, -0.05, -0.05, 0.085, 0.008, 2, { seg: 32 }), 0); }
  // the science arm and its steerable platform: two cameras, spectrometers, and an infrared telescope
  truss(add, [0.46, 0, 0], [1.55, 0.12, 0.05], 0.05, 9);
  add(box(1.66, 0.13, 0.05, 0.11, 0.1, 0.12), 4); add(tube(1.6, 0.13, 0.32, 0.055, 0.2, 1), 9); add(tube(1.6, 0.13, 0.523, 0.058, 0.01, 1, { open: true }), 0); add(tube(1.73, 0.2, 0.26, 0.036, 0.12), 0); add(tube(1.6, 0.13, 0.5, 0.046, 0.004), 6);
  add(tube(1.8, 0.03, 0.2, 0.1, 0.09, 1, { r2: 0.125 }), 2); add(new THREE.CircleGeometry(0.1, 48).translate(1.8, 0.03, 0.292), 6); add(box(1.55, -0.02, 0.12, 0.04, 0.045, 0.16), 3); add(box(1.1, 0.14, 0.03, 0.09, 0.07, 0.07), 2);
  // the long magnetometer boom, and two ten-metre whips
  truss(add, [0, -0.46, 0], [-1.9, -6.2, -1.6], 0.055, 30); add(box(-1.9, -6.2, -1.6, 0.05, 0.05, 0.05), 4); add(box(-0.95, -3.33, -0.8, 0.045, 0.045, 0.045), 4);
  add(rod([-0.2, 0.42, -0.1], [-2.6, 4.1, -3.2], 0.0065), 0); add(rod([0.2, 0.42, -0.1], [3.2, 3.6, -3.0], 0.0065), 0);
  return { pieces: p, solids: [[0, 0, 0.02, 0.47, 0.47, 0.14, 9, 1], [0, 0, 0.31, 0.92, 0.92, 0.03, 12, 1], [-1.47, -0.05, -0.05, 0.5, 0.09, 0.09, 9, 2], [1.66, 0.13, 0.05, 0.11, 0.1, 0.12, 4], [1.6, 0.13, 0.32, 0.055, 0.055, 0.2, 9, 1]] };
}
/** A line of even width on screen that grows along its path as the date moves on. */
function track(scene, points, days, colour, shared) {
  const n = points.length, pos = [], next = [], t = [], ix = [];
  points.forEach((p, i) => { const q = points[Math.min(i + 1, n - 1)], o = i < n - 1 ? q : p.clone().multiplyScalar(2).sub(points[i - 1]); for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); next.push(o.x, o.y, o.z); t.push(days[i], s); } if (i < n - 1) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } });
  const g = new THREE.BufferGeometry(), U = { uDate: { value: 0 }, uAmt: { value: 0 }, uAspect: { value: 1 }, uTime: shared.uTime, uCol: { value: new THREE.Color(colour) } };
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('next', new THREE.Float32BufferAttribute(next, 3)); g.setAttribute('info', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: 'attribute vec3 next;attribute vec2 info;uniform float uAspect;varying vec2 vI;void main(){vI=info;vec4 a=projectionMatrix*viewMatrix*vec4(position,1.),b=projectionMatrix*viewMatrix*vec4(next,1.);vec2 d=b.xy/max(b.w,.01)-a.xy/max(a.w,.01);d.x*=uAspect;d=normalize(d+1e-6);a.xy+=vec2(-d.y/uAspect,d.x)*info.y*.0075*a.w;gl_Position=a;}',
    fragmentShader: 'varying vec2 vI;uniform float uDate,uAmt,uTime;uniform vec3 uCol;void main(){if(vI.x>uDate)discard;float y=vI.y*vI.y,head=exp((vI.x-uDate)*.0022),p=pow(fract(vI.x*.0011-uTime*.22),14.);gl_FragColor=vec4(uCol*(exp(-y*30.)*(.55+1.6*head+1.1*p)+exp(-y*4.)*(1.-y)*(.12+.5*head)),uAmt);}' }));
  m.frustumCulled = false; m.visible = false; m.renderOrder = 4; scene.add(m); return { m, U };
}

export function createVoyager(scene, tools) {
  const { earth, shared, bodies, onScreen } = tools, parts = model(), craft = createCraft(scene, { ...tools, ...parts, size: S }), twin = createCraft(scene, { ...tools, ...parts, size: S }), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const streaks = createStreaks(scene, tools.coarse ? 700 : 2200), trail = createTrail(scene, shared, [1, 0.72, 0.36]), V = () => new V3(), amount = { value: 0 };
  /** Where a Voyager was, or will be, on a given day, in Earth distances. */
  function au(id, day) {
    const P = PATHS[id]; let lo = 0, hi = P.length - 1; if (day <= P[0][0]) return P[0].slice(1); while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m][0] <= day) lo = m; else hi = m; }
    const a = P[lo], b = P[hi], f = (day - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * f);
  }
  const lines = Object.keys(PATHS).map(id => track(scene, PATHS[id].map(p => onScreen(p.slice(1), V())), PATHS[id].map(p => p[0]), TINT[id], shared));
  const planet = id => bodies.find(b => b.id === id), w = V(), side = V(), eye = V(), right = V(), high = V(), X = V(), Y = V(), sun = V(), spare = V(), home = V();
  let today = 0, flying = false;
  // Where the film goes. Camera places are [x, y, z] in the craft's own axes: z is the way the dish looks, back towards Earth.
  const START = [{ near: true, wide: true, shift: 0.06 }, { near: true, cam: [0.26, 1.02, 0.30], look: [0, 0.48, 0.02], shift: 0.1 }], END = [{ far: true, cam: [3.0, 1.1, 1.2], look: [0, 0, 0] }, { far: true, cam: [3.0, 1.5, 5.6], look: [0.5, 0.2, -5] }];
  const by = (b, lean) => ({ b, shift: -0.14, lean }), ROUTES = {
    v1: [...START, by('jupiter', 0.74), by('saturn', 0.7), { map: true }, { far: true, cam: [1.35, 1.0, -3.1], look: [0, 0.1, 6], shift: -0.12 }, ...END],
    v2: [...START, by('jupiter', -0.7), by('saturn', -0.72), by('uranus', -0.72), by('neptune', 0.74), { map: true }, ...END]
  };
  let id = 'v1', STOPS = ROUTES.v1;
  function place(s, o, t) {
    o.host = earth; o.ref.copy(UP);
    if (s.b) {                                                             // sweeping past a planet, with the Sun over one shoulder
      const p = planet(s.b); w.copy(p.pos).normalize().negate(); side.crossVectors(UP, w).normalize(); eye.copy(w).multiplyScalar(0.66).addScaledVector(side, s.lean).addScaledVector(UP, 0.2).normalize();
      right.crossVectors(UP, eye).normalize(); high.crossVectors(eye, right); const pass = Math.sign(s.lean);
      o.pos.copy(p.pos).addScaledVector(eye, p.r * (p.rings && !p.faint ? 6.4 : 4)).addScaledVector(right, p.r * 1.9 * t * pass);
      o.Z.copy(w).multiplyScalar(0.66).addScaledVector(right, 0.62 * -pass).addScaledVector(eye, 0.34).addScaledVector(high, 0.24).normalize();
      o.cam.copy(eye).multiplyScalar(0.40).addScaledVector(right, 0.07 * pass).addScaledVector(high, 0.012);
      o.look.subVectors(p.pos, o.pos).normalize().addScaledVector(eye, -1).normalize().multiplyScalar(0.4).add(o.cam); o.host = p; return;
    }
    if (s.map) {                                                           // high above everything, with both paths drawn in
      onScreen(au(id, today), o.pos); o.Z.copy(o.pos).normalize().negate(); const far = innerWidth > 820 ? 1 : 1.7; o.cam.set(150, 330, 430).multiplyScalar(far).sub(o.pos); o.look.set(20, 10, -40).sub(o.pos); return;
    }
    if (s.near) { w.copy(earth.pos).normalize(); side.crossVectors(UP, w).normalize(); o.pos.copy(earth.pos).addScaledVector(w, -earth.r * 1.7).addScaledVector(side, earth.r * (1.9 + 0.2 * t)).addScaledVector(UP, earth.r * 0.55); o.Z.copy(side).multiplyScalar(-0.9).addScaledVector(UP, 0.36).addScaledVector(w, -0.12).normalize(); o.ref.copy(w).negate(); }   // the Golden Record faces the Sun here
    else { onScreen(au(id, today), o.pos); o.Z.copy(o.pos).normalize().negate(); }
    if (s.wide) { o.look.subVectors(earth.pos, o.pos).normalize(); o.cam.copy(o.look).multiplyScalar(-0.30).addScaledVector(eye.crossVectors(UP, o.look).normalize(), -0.10).addScaledVector(UP, 0.10); o.look.multiplyScalar(0.25).addScaledVector(UP, -0.02); return; }
    Y.copy(o.ref).addScaledVector(o.Z, -o.ref.dot(o.Z)).normalize(); X.crossVectors(Y, o.Z);
    for (const [v, k] of [[o.cam, s.cam], [o.look, s.look]]) v.set(0, 0, 0).addScaledVector(X, k[0] * S).addScaledVector(Y, k[1] * S).addScaledVector(o.Z, k[2] * S);
  }
  const a = { pos: V(), Z: V(), cam: V(), look: V(), ref: V() }, b = { pos: V(), Z: V(), cam: V(), look: V(), ref: V() }, base = V(), dir = V(), before = V(), after = V(), chase = V();
  return {
    amount, au, tint: TINT,
    /** Which of the two the film follows. */
    follow(which) { id = which; STOPS = ROUTES[which]; },
    update(show, day, aspect) {
      today = day; craft.mesh.visible = show; if (!show) twin.mesh.visible = false;
      for (const { m, U } of lines) { m.visible = amount.value > 0.003; U.uAmt.value = amount.value; U.uDate.value = day; U.uAspect.value = aspect; }
      if (!show && flying) { flying = false; streaks.set(base, 0, 0); trail.hide(); }
    },
    /** Fly the probe and the camera to moment k of the film. */
    shot(k, out) {
      const i = Math.min(STOPS.length - 2, Math.floor(k)), f = k - i, e = THREE.MathUtils.smootherstep(f, 0, 1), time = shared.uTime.value; flying = true;
      place(STOPS[i], a, f); place(STOPS[i + 1], b, f - 1);
      const span = a.pos.distanceTo(b.pos), map = STOPS[i].map || STOPS[i + 1].map; w.subVectors(b.pos, a.pos); const n = THREE.MathUtils.clamp(-a.pos.dot(w) / Math.max(w.lengthSq(), 1e-6), 0, 1), miss = side.copy(a.pos).addScaledVector(w, n).length();
      const rise = span > 5 ? span * 0.08 + Math.max(0, 40 - miss) * 1.2 : 0, go = (x, o) => { x = THREE.MathUtils.clamp(x, 0, 1); o.lerpVectors(a.pos, b.pos, x); o.y += Math.sin(Math.PI * x) * rise; return o; };
      go(e, base); craft.pos.copy(base); craft.beside(e < 0.5 ? a.host : b.host); right.copy(a.Z); toward(right, b.Z, e).normalize();
      const run = span > 5 && !map ? THREE.MathUtils.smootherstep(e, 0.004, 0.2) * (1 - THREE.MathUtils.smootherstep(e, 0.74, 0.985)) : 0;
      if (run > 0) { dir.subVectors(go(e + 0.004, after), go(e - 0.004, before)).normalize(); toward(right, spare.copy(dir).negate().addScaledVector(UP, 0.35).normalize(), run * 0.85).normalize(); }
      // the dish keeps watching home while the rest rolls very slowly
      spare.copy(a.ref).lerp(b.ref, e).normalize(); Y.copy(spare).addScaledVector(right, -spare.dot(right)).normalize(); X.crossVectors(Y, right); const roll = 0.18 * Math.sin(time * 0.07); high.copy(X).multiplyScalar(Math.cos(roll)).addScaledVector(Y, Math.sin(roll)); Y.crossVectors(right, high); craft.set(high, Y, right);
      turned(a.cam, b.cam, e, out.pos); w.subVectors(a.look, a.cam); side.subVectors(b.look, b.cam); turned(w, side, e, out.target);
      if (run > 0) {
        before.crossVectors(UP, dir).normalize(); const s = out.pos.dot(before) < 0 ? -1 : 1, close = innerWidth > 820 ? 1 : 1.5;
        chase.copy(dir).multiplyScalar(-0.27 * close).addScaledVector(before, 0.15 * s * close).addScaledVector(UP, 0.085 * close); toward(out.pos, chase, run); after.copy(dir).multiplyScalar(0.12).sub(chase); toward(out.target, after, run);
      }
      streaks.set(run > 0 ? dir : right, calm ? 0 : run * 0.85, time); out.rush = calm ? 0 : run * 0.8;
      if (run > 0.01) trail.draw(j => go(e - 0.0006 * j - 0.0004, before), run * 0.9, S * 0.09); else trail.hide();
      // its twin flies alongside for the first scene
      twin.mesh.visible = i === 0; if (i === 0) { home.copy(earth.pos).normalize(); twin.pos.copy(craft.pos).addScaledVector(home, 0.34).addScaledVector(UP, 0.22).addScaledVector(before.crossVectors(UP, home), 0.55); twin.beside(earth); twin.set(high, Y, right); }
      out.pos.addScaledVector(X, 0.004 * Math.sin(time * 0.23)).addScaledVector(UP, 0.003 * Math.sin(time * 0.31)); out.pos.add(base); out.target.add(out.pos);
      out.shift = innerWidth > 820 ? mix(STOPS[i].shift || 0, STOPS[i + 1].shift || 0, e) : 0; out.lift = innerWidth > 820 ? 0 : -0.06; return out;
    }
  };
}
