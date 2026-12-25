// A star meets a black hole. Lengths are in Schwarzschild radii and light covers one per unit of time.
// Gravity follows Paczynski and Wiita's formula, which gives the right last stable orbit (3) and the right plunge without
// solving Einstein's equations. The star holds together until the pull on its near side beats its own gravity. From then
// on every bit of it falls on its own path, with the speed it had when it was torn off: the usual model of such events.
export const GM = 0.5, TIDAL = 6.6, TORN = 4.3, SIZE = 1.05;
const START = 21, NEAREST = 3.75;
/** Pull towards the hole at distance r. */
export const pull = r => GM / Math.max(r - 1, 0.05) ** 2;
/** Speed of a circular orbit at distance r. */
export const circular = r => Math.sqrt(r * pull(r));

export function createTide(n) {
  const pos = new Float32Array(n * 2), vel = new Float32Array(n * 2), own = new Float32Array(n * 3), state = new Uint8Array(n);   // state: 0 in the star, 1 loose, 2 swallowed
  // scatter the particles through a ball, denser towards its middle
  for (let i = 0; i < n; i++) { const r = Math.random() ** 0.62, z = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - z * z); own.set([r * s * Math.cos(a), r * s * Math.sin(a), r], i * 3); }
  const star = { x: 0, z: 0, vx: 0, vz: 0, whole: 0, r: START, stretch: 1 }, tide = { n, pos, vel, state, star, loose: 0, swallowed: 0, rate: 0, time: 0, on: false, start, step };

  /** Let a star fall from far away, starting in this direction (radians), on a path that swings close past the hole. */
  function start(angle) {
    const v = Math.sqrt((2 * GM) / (START - 1)), spin = NEAREST * Math.sqrt((2 * GM) / (NEAREST - 1)), side = spin / START, inward = Math.sqrt(Math.max(v * v - side * side, 0)), c = Math.cos(angle), s = Math.sin(angle);
    Object.assign(star, { x: START * c, z: START * s, vx: -inward * c - side * s, vz: -inward * s + side * c, whole: 1, r: START, stretch: 1 });
    state.fill(0); Object.assign(tide, { loose: 0, swallowed: 0, rate: 0, time: 0, on: true });
  }
  /** One particle of the swirling disc's drag: it is swept up to the speed of the gas around it, a little short of an orbit, so it sinks. */
  function kick(b, o, dt, drag) {
    const x = b[o], z = b[o + 1], r = Math.hypot(x, z), a = -pull(r) / r, V = tide.vel; let vx = V[o] + a * x * dt, vz = V[o + 1] + a * z * dt;
    if (drag && r < 16) { const k = Math.min(0.5, 0.030 * (5 / r) ** 1.4 * dt), c = circular(r) * 0.965, sink = 0.035 * (4 / r); vx += (-(z / r) * c - (x / r) * sink - vx) * k; vz += ((x / r) * c - (z / r) * sink - vz) * k; }
    V[o] = vx; V[o + 1] = vz;
  }
  function step(dt) {
    if (!tide.on) return; const parts = Math.max(1, Math.ceil(dt / 0.35)), h = dt / parts, before = tide.swallowed;
    for (let q = 0; q < parts; q++) {
      if (star.whole > 0) {
        let a = -pull(star.r) / star.r; star.vx += a * star.x * h * 0.5; star.vz += a * star.z * h * 0.5; star.x += star.vx * h; star.z += star.vz * h; star.r = Math.hypot(star.x, star.z); a = -pull(star.r) / star.r; star.vx += a * star.x * h * 0.5; star.vz += a * star.z * h * 0.5;
        // the outer layers go first; closest in, nothing holds
        star.whole = Math.min(star.whole, Math.max(0, (star.r - TORN) / (TIDAL - TORN))); star.stretch = 1 + 0.85 * Math.min(1, (TIDAL / star.r) ** 3);
        if (star.r < TIDAL + 0.5) {
          const keep = star.whole ** 0.55, ux = star.x / star.r, uz = star.z / star.r;
          for (let i = 0; i < n; i++) if (!state[i] && own[i * 3 + 2] > keep) {
            const along = own[i * 3] * SIZE * star.stretch, across = (own[i * 3 + 1] * SIZE) / Math.sqrt(star.stretch);
            pos[i * 2] = star.x + ux * along - uz * across; pos[i * 2 + 1] = star.z + uz * along + ux * across; vel[i * 2] = star.vx; vel[i * 2 + 1] = star.vz; state[i] = 1; tide.loose++;
          }
          if (star.whole <= 0.02) { star.whole = 0; for (let i = 0; i < n; i++) if (!state[i]) { pos[i * 2] = star.x; pos[i * 2 + 1] = star.z; vel[i * 2] = star.vx; vel[i * 2 + 1] = star.vz; state[i] = 1; tide.loose++; } }
        }
      }
      for (let i = 0; i < n; i++) if (state[i] === 1) {
        const o = i * 2; kick(pos, o, h, true); pos[o] += vel[o] * h; pos[o + 1] += vel[o + 1] * h;
        if (pos[o] * pos[o] + pos[o + 1] * pos[o + 1] < 1.21) { state[i] = 2; tide.swallowed++; }
      }
    }
    tide.time += dt; tide.rate += ((tide.swallowed - before) / n / Math.max(dt, 1e-6) - tide.rate) * Math.min(1, dt * 0.12);
  }
  return tide;
}
