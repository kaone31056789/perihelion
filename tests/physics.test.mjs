import test from 'node:test';
import { circular, createTide } from '../src/tidal.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { C, GM, SQUEEZE, cometAt, createGravity, eccentric, squeeze } from '../src/physics.js';
import { PLANETS, currentElements } from '../src/bodies.js';

const system = o => createGravity(PLANETS.map(b => currentElements(b, 9855)), o);

test('Kepler solver is exact, even for a very stretched orbit', () => {
  for (const e of [0, 0.2, 0.9, 0.97]) for (let M = -3; M <= 3; M += 0.37) { const E = eccentric(M, e); assert.ok(Math.abs(E - e * Math.sin(E) - M) < 1e-9); }
});

test('energy of the whole system is conserved over ten years', () => {
  const g = system({ relativity: false }), before = g.energy(); g.advance(3652.5);
  assert.ok(Math.abs(g.energy() / before - 1) < 1e-7, `drift ${g.energy() / before - 1}`);
});

test('Earth moves at about 29.8 km/s and is back after a year', () => {
  const g = system(), k = PLANETS.findIndex(p => p.id === 'earth'), kms = 149597870.7 / 86400, a = g.at(k), v = g.speed(k) * kms;
  assert.ok(v > 29.2 && v < 30.4, `${v} km/s`);
  g.advance(365.256); const b = g.at(k);
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.01);
});

test('planets pull on each other: Jupiter shifts Saturn', () => {
  const s = PLANETS.findIndex(p => p.id === 'saturn'), all = system(), alone = createGravity([currentElements(PLANETS[s], 9855)]);
  all.advance(3000); alone.advance(3000);
  const a = all.at(s), b = alone.at(0); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 0.005);
});

test('relativity turns Mercury’s orbit by 43 arcseconds a century', () => {
  const mercury = { ...currentElements(PLANETS[0], 9855), m: 1e-12 }, mu = GM;
  const angle = relativity => {              // direction of the perihelion, from the eccentricity vector, after ten years
    const g = createGravity([mercury], { relativity }), read = () => {
      const r = g.at(0), v = g.velocity(0), d = Math.hypot(...r), v2 = v[0] ** 2 + v[1] ** 2 + v[2] ** 2, rv = r[0] * v[0] + r[1] * v[1] + r[2] * v[2];
      return r.map((q, c) => ((v2 - mu / d) * q - rv * v[c]) / mu);
    };
    const mean = () => { const s = [0, 0, 0]; for (let k = 0; k < 400; k++) { g.advance(87.9691 / 400, 0.1); read().forEach((q, c) => (s[c] += q)); } return s; };
    const a = mean(); g.advance(87.9691 * 40, 0.1); const b = mean();
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], cross = Math.hypot(...c) * Math.sign(c[1]); // positive = the way planets go round
    return (Math.asin(cross / (Math.hypot(...a) * Math.hypot(...b))) * 206264.8 * 36525) / (87.9691 * 41);
  };
  const shift = angle(true) - angle(false), theory = (6 * Math.PI * GM / (C * C * 0.38710 * (1 - 0.20564 ** 2))) * 206264.8 * (36525 / 87.9691);
  assert.ok(Math.abs(theory - 43) < 0.1); assert.ok(Math.abs(shift - 43) < 1.5, `${shift} arcseconds`); assert.ok(Math.abs(angle(false)) < 3, `numerical drift ${angle(false)}`);
});

test('the squeeze never folds back and keeps the order of the planets', () => {
  let last = -1; for (let r = 0; r < 60; r += 0.05) { const s = squeeze(r); assert.ok(s > last); last = s; }
  assert.equal(squeeze(SQUEEZE[4][0]), SQUEEZE[4][1]);
});

test('time can run backwards: the planets retrace their paths', () => {
  for (const [relativity, limit] of [[false, 1e-9], [true, 0.02]]) {      // the relativity term depends on speed, so it retraces a little less exactly
    const g = system({ relativity }), a = PLANETS.map((_, k) => g.at(k)); g.advance(12700, 0.5); g.advance(-12700, 0.5);
    PLANETS.forEach((p, k) => { const b = g.at(k); assert.ok(Math.hypot(a[k][0] - b[0], a[k][1] - b[1], a[k][2] - b[2]) < limit, p.id); });
  }
});

test('every comet is closest to the Sun on its day, at the right distance and speed', () => {
  for (const [id, c] of Object.entries(JSON.parse(readFileSync(new URL('../src/comets.json', import.meta.url))))) {
    const p = cometAt(c, c.tp, [0, 0, 0]), n = cometAt(c, c.tp + 0.001, [0, 0, 0]), r = Math.hypot(...p);
    assert.ok(Math.abs(r - c.q) < 1e-6, `${id} ${r}`);
    for (const d of [-30, 30]) assert.ok(Math.hypot(...cometAt(c, c.tp + d, [0, 0, 0])) > r, id);
    const v = Math.hypot(n[0] - p[0], n[1] - p[1], n[2] - p[2]) / 0.001, want = Math.sqrt((GM * (1 + c.e)) / c.q);
    assert.ok(Math.abs(v / want - 1) < 1e-3, `${id} speed ${v} ${want}`);
  }
  const halley = JSON.parse(readFileSync(new URL('../src/comets.json', import.meta.url)))['1P'], far = Math.hypot(...cometAt(halley, halley.tp - (halley.years * 365.25) / 2, [0, 0, 0]));
  assert.ok(far > 34 && far < 36.5, `Halley at its farthest: ${far} AU`);
});

test('a star that falls to the black hole is torn apart near its tidal radius and mostly swallowed', () => {
  const t = createTide(1500); t.start(0); let torn = 0;
  for (let i = 0; i < 2400; i++) { t.step(0.3); if (!torn && t.loose) torn = t.star.r; }
  assert.ok(torn > 7.5 && torn < 9.9, `torn at ${torn}`); assert.equal(t.loose, 1500); const eaten = t.swallowed / 1500; assert.ok(eaten > 0.7 && eaten < 0.98, `eaten ${eaten}`);
});
test('the pull near the hole has its last stable orbit at three radii', () => {
  const spin = r => r * circular(r); assert.ok(spin(3) < spin(2.8) && spin(3) < spin(3.2));
});
