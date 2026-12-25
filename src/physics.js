// Gravity for the whole system, in real units: astronomical units (AU), days and solar masses.
// Every body pulls on every other (Newton), and the Sun's pull carries Einstein's first correction from general
// relativity, the term that explains Mercury's slowly turning orbit. Stepped with a fourth-order symplectic
// integrator (Yoshida 1990), which keeps energy from drifting over long runs.
export const GM = 2.9591220828559e-4;      // Sun, AU^3 / day^2
export const C = 173.144632674;            // speed of light, AU / day
const D2R = Math.PI / 180;

/** Kepler's equation: mean anomaly to eccentric anomaly, both in radians. */
export function eccentric(M, e) {
  M = Math.atan2(Math.sin(M), Math.cos(M));
  let E = e > 0.7 ? Math.PI * Math.sign(M || 1) : M;
  for (let k = 0; k < 30; k++) { const step = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= step; if (Math.abs(step) < 1e-12) break; }
  return E;
}

/** Position (AU) and velocity (AU/day) round the Sun from orbital elements. x: equinox, y: ecliptic north, -z: 90 degrees on. */
export function fromElements({ a, e, incl, node, peri }, E, mu = GM) {
  const n = node * D2R, i = incl * D2R, w = (peri - node) * D2R, b = Math.sqrt(1 - e * e), r = a * (1 - e * Math.cos(E)), rate = Math.sqrt(mu * a) / r;
  const cn = Math.cos(n), sn = Math.sin(n), ci = Math.cos(i), si = Math.sin(i), cw = Math.cos(w), sw = Math.sin(w);
  const turn = (x, y) => { const p = cw * x - sw * y, q = sw * x + cw * y; return [cn * p - sn * q * ci, q * si, -(sn * p + cn * q * ci)]; };
  return { r: turn(a * (Math.cos(E) - e), a * b * Math.sin(E)), v: turn(-rate * Math.sin(E), rate * b * Math.cos(E)) };
}

/** Point on any orbit, closed or open, at true anomaly nu. Orbit: q = closest distance (AU), e, incl, node, w (degrees). Null beyond 62 AU. */
export function conicPoint(c, nu, out = [0, 0, 0]) {
  const d = 1 + c.e * Math.cos(nu), r = (c.q * (1 + c.e)) / d; if (d <= 0 || r > 62) return null;
  const n = c.node * D2R, i = c.incl * D2R, u = nu + c.w * D2R, cu = Math.cos(u), su = Math.sin(u), cn = Math.cos(n), sn = Math.sin(n), ci = Math.cos(i);
  out[0] = (cn * cu - sn * su * ci) * r; out[1] = su * Math.sin(i) * r; out[2] = -(sn * cu + cn * su * ci) * r; return out;
}
/** Where a comet is on a given day. tp = the day it is closest to the Sun. Kepler's equation for closed orbits, its hyperbolic twin for open ones. */
export function cometAt(c, day, out) {
  const M = Math.sqrt((GM * Math.abs(1 - c.e) ** 3) / c.q ** 3) * (day - c.tp); let nu;
  if (c.e < 1) { const E = eccentric(M, c.e); nu = 2 * Math.atan2(Math.sqrt(1 + c.e) * Math.sin(E / 2), Math.sqrt(1 - c.e) * Math.cos(E / 2)); }
  else {
    let H = Math.sign(M) * Math.min(Math.cbrt(6 * Math.abs(M) / c.e), Math.log(2 * Math.abs(M) / c.e + 1.8) + 1);
    for (let k = 0; k < 40; k++) { const step = (c.e * Math.sinh(H) - H - M) / (c.e * Math.cosh(H) - 1); H -= step; if (Math.abs(step) < 1e-12) break; }
    nu = 2 * Math.atan(Math.sqrt((c.e + 1) / (c.e - 1)) * Math.tanh(H / 2));
  }
  return conicPoint(c, nu, out) || (out.splice(0, 3, 60, 0, 0), out);
}

// Yoshida's coefficients
const W1 = 1 / (2 - Math.cbrt(2)), W0 = 1 - 2 * W1, DRIFT = [W1 / 2, (W0 + W1) / 2, (W0 + W1) / 2, W1 / 2], KICK = [W1, W0, W1];

/** bodies: [{ a, e, incl, node, peri, M (radians, now), m (solar masses) }]. The Sun is added as body 0. */
export function createGravity(bodies, { relativity = true } = {}) {
  const n = bodies.length + 1, x = new Float64Array(n * 3), v = new Float64Array(n * 3), f = new Float64Array(n * 3), m = new Float64Array(n);
  m[0] = 1;
  bodies.forEach((b, k) => { m[k + 1] = b.m; const s = fromElements(b, eccentric(b.M, b.e), GM * (1 + b.m)); x.set(s.r, k * 3 + 3); v.set(s.v, k * 3 + 3); });
  // move to the centre of mass, so the Sun wobbles as it really does
  const total = m.reduce((p, q) => p + q);
  for (const arr of [x, v]) for (let c = 0; c < 3; c++) { let s = 0; for (let k = 0; k < n; k++) s += m[k] * arr[k * 3 + c]; for (let k = 0; k < n; k++) arr[k * 3 + c] -= s / total; }

  function forces() {
    f.fill(0);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = x[j * 3] - x[i * 3], dy = x[j * 3 + 1] - x[i * 3 + 1], dz = x[j * 3 + 2] - x[i * 3 + 2], r2 = dx * dx + dy * dy + dz * dz, g = GM / (r2 * Math.sqrt(r2));
      f[i * 3] += g * m[j] * dx; f[i * 3 + 1] += g * m[j] * dy; f[i * 3 + 2] += g * m[j] * dz;
      f[j * 3] -= g * m[i] * dx; f[j * 3 + 1] -= g * m[i] * dy; f[j * 3 + 2] -= g * m[i] * dz;
    }
    if (!relativity) return;
    for (let i = 1; i < n; i++) {           // first post-Newtonian term of the Sun's field
      const r = [0, 1, 2].map(c => x[i * 3 + c] - x[c]), u = [0, 1, 2].map(c => v[i * 3 + c] - v[c]);
      const d = Math.hypot(...r), k = GM / (C * C * d ** 3), near = (4 * GM) / d - (u[0] ** 2 + u[1] ** 2 + u[2] ** 2), out = 4 * (r[0] * u[0] + r[1] * u[1] + r[2] * u[2]);
      for (let c = 0; c < 3; c++) f[i * 3 + c] += k * (near * r[c] + out * u[c]);
    }
  }
  function step(dt) {
    for (let s = 0; s < 4; s++) {
      for (let k = 0; k < x.length; k++) x[k] += DRIFT[s] * dt * v[k];
      if (s < 3) { forces(); for (let k = 0; k < x.length; k++) v[k] += KICK[s] * dt * f[k]; }
    }
  }
  return {
    advance(days, max = 0.2) { const c = Math.ceil(Math.abs(days) / max); for (let k = 0; k < c; k++) step(days / c); },
    /** Where body k is, relative to the Sun, in AU. */
    at(k, out = [0, 0, 0]) { for (let c = 0; c < 3; c++) out[c] = x[k * 3 + 3 + c] - x[c]; return out; },
    speed(k) { return Math.hypot(...[0, 1, 2].map(c => v[k * 3 + 3 + c] - v[c])); },
    velocity(k) { return [0, 1, 2].map(c => v[k * 3 + 3 + c] - v[c]); },
    energy() {
      let e = 0;
      for (let i = 0; i < n; i++) { e += 0.5 * m[i] * (v[i * 3] ** 2 + v[i * 3 + 1] ** 2 + v[i * 3 + 2] ** 2); for (let j = i + 1; j < n; j++) e -= (GM * m[i] * m[j]) / Math.hypot(x[j * 3] - x[i * 3], x[j * 3 + 1] - x[i * 3 + 1], x[j * 3 + 2] - x[i * 3 + 2]); }
      return e;
    }
  };
}

// The one thing that is not to scale: distance from the Sun is squeezed so that everything fits on screen.
// Directions stay true. Each pair is [real distance in AU, distance in the scene].
export const SQUEEZE = [[0, 10.5], [0.31, 19], [0.387, 22], [0.723, 31], [1, 42], [1.524, 54], [2.77, 71.5], [5.203, 97], [9.537, 131], [19.19, 163], [30.07, 191], [39.5, 226], [60, 300]];
export function squeeze(r) {
  let k = 1; while (k < SQUEEZE.length - 1 && r > SQUEEZE[k][0]) k++;
  const [a, p] = SQUEEZE[k - 1], [b, q] = SQUEEZE[k];
  return p + ((r - a) / (b - a)) * (q - p);
}
/** The same function for shaders. */
export const SQUEEZE_GLSL = `float squeeze(float r){${SQUEEZE.slice(1).map(([b, q], i) => { const [a, p] = SQUEEZE[i], s = ((q - p) / (b - a)).toFixed(6); return `${i < SQUEEZE.length - 2 ? `if(r<${b.toFixed(5)})` : ''}return ${p.toFixed(3)}+(r-${a.toFixed(5)})*${s};`; }).join('')}}`;
