import * as THREE from 'three';
import DATA from './moons.json';
import { eccentric } from './physics.js';
import { daysNow } from './bodies.js';
import { rockGeometry, rockMaterial } from './rocks.js';

// Every moon in JPL's satellite tables. Orbits use the real shape, tilt and period. Distances are squeezed
// (on a log scale past the rings) so the far swarm fits on screen, and small moons are drawn larger than life.
const D2R = Math.PI / 180, V3 = THREE.Vector3, UP = new V3(0, 1, 0);
// How bright each moon is, as a tint over its own map (public/maps/moons). Earth's Moon uses the sharper planet map.
const LOOK = {
  Moon: [0.62, 0.61, 0.6], Io: [1.05, 0.98, 0.85], Europa: [1.12, 1.05, 0.95], Ganymede: [0.86, 0.79, 0.7], Callisto: [0.6, 0.53, 0.46], Titan: [1.0, 0.86, 0.55], Enceladus: [1.35, 1.38, 1.4], Mimas: [1.05, 1.05, 1.04],
  Tethys: [1.18, 1.18, 1.16], Dione: [1.1, 1.1, 1.08], Rhea: [1.05, 1.03, 0.99], Iapetus: [1.05, 0.98, 0.88], Triton: [1.2, 1.1, 1.04], Charon: [0.86, 0.84, 0.82], Miranda: [0.85, 0.85, 0.86], Ariel: [0.95, 0.94, 0.93],
  Umbriel: [0.5, 0.5, 0.52], Titania: [0.78, 0.74, 0.7], Oberon: [0.7, 0.64, 0.6], Phobos: [0.44, 0.4, 0.36], Deimos: [0.52, 0.48, 0.42]
};
const SHAPE = { Phobos: [1.18, 0.82, 0.98], Deimos: [1.16, 0.8, 0.94] };   // too small for gravity to pull into a ball

function onOrbit(m, E, out) {
  const nu = 2 * Math.atan2(Math.sqrt(1 + m.e) * Math.sin(E / 2), Math.sqrt(1 - m.e) * Math.cos(E / 2)), x = m.x * (1 - m.e * Math.cos(E));
  const u = nu + m.w, d = m.scale * (x <= m.near ? x : m.near + 0.55 * Math.log(x / m.near));
  const cu = Math.cos(u), su = Math.sin(u), cn = Math.cos(m.node), sn = Math.sin(m.node), ci = Math.cos(m.i);
  return out.set((cn * cu - sn * su * ci) * d, su * Math.sin(m.i) * d, -(sn * cu + cn * su * ci) * d).applyQuaternion(m.frame);
}
const place = (m, days, out) => onOrbit(m, eccentric(((m.M + (days / m.P) * 360) % 360) * D2R, m.e), out);

export function createMoons(b, { scene, shared, surface, maps, picture, blankOcc, sphere, fine, coarse }) {
  const flat = new THREE.Quaternion(), list = (DATA[b.id] || []).map(([name, a, e, w, M, i, node, P, ecliptic, km, year]) => ({
    name, a, e, P, km, year, M, w: w * D2R, i: i * D2R, node: node * D2R, x: a / b.km, scale: b.r, near: b.rings && !b.faint ? 2.4 : 1.3,
    frame: ecliptic ? flat : b.tiltQ, r: Math.max(0.013, 0.028 * Math.sqrt((km || 2) / 10)), pos: new V3(), big: !!LOOK[name], planet: b
  }));
  if (!list.length) return { list, highlight() {}, watch() {}, locate() {}, update() {} };
  let last = 0, watched = null, dressed = b.id === 'earth';
  const dress = () => { dressed = true; for (const m of big) picture(`maps/moons/${m.name.toLowerCase()}.webp`, true).then(t => { if (t) m.tex.value = t; }, () => {}); };

  const big = list.filter(m => m.big), small = list.filter(m => !m.big);
  for (const m of big) {
    m.occ = blankOcc(); m.tex = b.id === 'earth' ? maps.moon : { value: maps.moon.value };
    m.mesh = new THREE.Mesh(b.id === 'earth' ? fine : sphere, surface({ tex: m.tex, axis: UP, center: m.pos, occ: m.occ, kind: 'dust', bump: b.id === 'earth' ? 1.2 : 0.55, tint: LOOK[m.name] }));
    m.mesh.scale.set(...(SHAPE[m.name] || [1, 1, 1])).multiplyScalar(m.r); scene.add(m.mesh);
  }
  const casters = [...big].sort((p, q) => q.r - p.r).slice(0, 4);   // the shader traces shadows from four moons

  // the small ones: their orbits are solved on the GPU, all at once
  let U = null, swarm = null; const live = new Set(), epoch = daysNow();
  if (small.length) {
    U = { uTime: shared.uTime, uDays: { value: 0 }, uScale: { value: b.r }, uNear: { value: small[0].near }, uTilt: { value: new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(b.tiltQ)) }, uPlanet: { value: b.pos } };
    const g = new THREE.InstancedBufferGeometry().copy(rockGeometry(coarse ? 2 : 7, 5)), buf = (f, k) => new THREE.InstancedBufferAttribute(new Float32Array(small.flatMap(f)), k); g.instanceCount = small.length;
    g.setAttribute('oA', buf(m => [m.x, m.e, m.i, m.node], 4)); g.setAttribute('oB', buf(m => [m.w, ((m.M + (epoch / m.P) * 360) % 360) * D2R, (Math.PI * 2) / m.P, m.r], 4)); g.setAttribute('oF', buf(m => [m.frame === flat ? 1 : 0], 1));
    swarm = new THREE.Mesh(g, rockMaterial([1.25, 1.2, 1.15], { defines: { ORBIT: '' }, uniforms: U })); swarm.frustumCulled = false; scene.add(swarm);
    if (small.length < 8) small.forEach(m => live.add(m));        // these have name tags, so their places are needed here too
  }

  // thin guide lines for the larger moons, and a brighter one for whichever moon is picked
  const line = o => new THREE.LineBasicMaterial({ color: 0xffe6bd, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });
  const loop = m => Array.from({ length: 257 }, (_, k) => onOrbit(m, (k / 256) * Math.PI * 2, new V3()));
  const group = new THREE.Group(), mark = new THREE.Line(new THREE.BufferGeometry(), line(0.4));
  (big.length ? big : small).forEach(m => group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(loop(m)), line(0.07))));
  mark.visible = false; mark.frustumCulled = false; group.add(mark); scene.add(group);

  return {
    list, show(on) { for (const m of big) m.mesh.visible = on; },
    highlight(m) { this.watch(m); mark.visible = !!m; if (m) { mark.geometry.dispose(); mark.geometry = new THREE.BufferGeometry().setFromPoints(loop(m)); } },
    /** Keep one small moon's place up to date here, for the camera and its name. */
    watch(m) { if (watched && small.length >= 8) live.delete(watched); watched = m && !m.big ? m : null; if (watched) { live.add(watched); place(watched, last, watched.pos).add(b.pos); } },
    /** Work out where every small moon is right now, to see which one is under the pointer. */
    locate() { for (const m of small) place(m, last, m.pos).add(b.pos); },
    update(days, active) {
      last = days;
      if (active && !dressed) dress();
      group.position.copy(b.pos); group.visible = active;
      for (const m of big) {
        place(m, days, m.pos); m.mesh.rotation.y = Math.atan2(m.pos.z, -m.pos.x);   // tidally locked: the same side always faces the planet
        m.mesh.position.copy(m.pos.add(b.pos));
        m.occ[0].set(b.pos.x, b.pos.y, b.pos.z, b.r);
      }
      casters.forEach((m, i) => b.occ[i].set(m.pos.x, m.pos.y, m.pos.z, m.r));
      if (!swarm) return;
      swarm.visible = active; if (!active) return;
      U.uDays.value = days - epoch; for (const m of live) place(m, days, m.pos).add(b.pos);
    }
  };
}
