import * as THREE from 'three';
import { box, createCraft, tube } from './craft.js';
import { createFlame, createShuttle, createStreaks } from './rocket.js';
import { toward, turned } from './flight.js';

const V3 = THREE.Vector3, S = 0.05;   // one model unit is 6.6 m, so the 13.2 m telescope is 2 units long

/** The Hubble Space Telescope to scale: tube, lid, equipment ring, rear shroud, solar wings, dishes, rails, baffles and mirrors. */
function model() {
  const solids = [
    [0, 0, 0.39, 0.235, 0.235, 0.61, 4, 1], [0, 0, -0.335, 0.31, 0.31, 0.115, 4, 1], [0, 0, -0.725, 0.326, 0.326, 0.275, 4, 1],
    [0.66, 0, 0, 0.197, 0.004, 0.538, 1, 4], [-0.66, 0, 0, 0.197, 0.004, 0.538, 1, 4], [0.35, 0, 0, 0.12, 0.014, 0.014, 0, 4], [-0.35, 0, 0, 0.12, 0.014, 0.014, 0, 4],
    [0, 0.55, 0.12, 0.1, 0.012, 0.1, 0, 3], [0, -0.55, 0.12, 0.1, 0.012, 0.1, 0, 3], [0, 0, -1.52, 0.27, 0.27, 0.4, 8, 1]
  ];
  const p = [], ring = (r, z, thick, mat) => p.push([new THREE.TorusGeometry(r, thick, 10, 96).translate(0, 0, z), mat]);
  const add = (g, mat, part) => p.push([g, mat, part]);
  // forward tube, open at the front, with its joint, rim and black light baffles
  add(tube(0, 0, 0.39, 0.235, 0.61, 1, { open: true, seg: 128 }), 4); add(tube(0, 0, 0.39, 0.224, 0.61, 1, { open: true, seg: 96 }), 5);
  ring(0.2295, 1.0, 0.0062, 0); ring(0.236, 0.33, 0.005, 0); ring(0.236, -0.2, 0.007, 0);
  for (let z = -0.3; z < 0.97; z += 0.062) add(new THREE.RingGeometry(0.193, 0.225, 96).translate(0, 0, z), 5);
  // mirrors: the 2.4 m primary at the bottom, the small secondary held by four thin vanes
  const dish = []; for (let i = 0; i <= 30; i++) { const r = 0.028 + (0.182 - 0.028) * (i / 30); dish.push(new THREE.Vector2(r, 0.42 * r * r)); }
  add(new THREE.LatheGeometry(dish, 128).rotateX(Math.PI / 2).translate(0, 0, -0.36), 6); add(tube(0, 0, -0.24, 0.03, 0.12, 1, { r2: 0.022, open: true }), 5); add(new THREE.CircleGeometry(0.225, 96).translate(0, 0, -0.375), 5);
  add(tube(0, 0, 0.42, 0.028, 0.035), 5); add(new THREE.CircleGeometry(0.024, 48).rotateY(Math.PI).translate(0, 0, 0.3845), 6);
  for (let k = 0; k < 4; k++) add(box(0.125, 0, 0, 0.098, 0.0016, 0.02).rotateZ(k * Math.PI / 2 + Math.PI / 4).translate(0, 0, 0.42), 5);
  // the lid
  add(tube(0, 0, 1.012, 0.238, 0.007, 1, { seg: 96 }), 4, 2); add(new THREE.CircleGeometry(0.228, 96).rotateY(Math.PI).translate(0, 0, 1.0045), 5, 2); add(box(0, 0.24, 1.004, 0.05, 0.012, 0.012), 0, 2);
  // equipment ring: twelve bays with doors, latches and foil
  add(tube(0, 0, -0.335, 0.31, 0.115, 1, { seg: 12 }).rotateZ(Math.PI / 12), 4);
  for (let k = 0; k < 12; k++) { const g = box(0.302, 0, -0.335, 0.008, 0.066, 0.094); g.rotateZ((k / 12) * Math.PI * 2); add(g, k % 4 === 1 ? 2 : k % 3 === 0 ? 0 : 4); for (const z of [-0.262, -0.408]) add(box(0.313, 0, z, 0.004, 0.03, 0.005).rotateZ((k / 12) * Math.PI * 2), 3); }
  ring(0.316, -0.217, 0.009, 0); ring(0.324, -0.452, 0.009, 0);
  // rear shroud and its stern
  add(tube(0, 0, -0.725, 0.326, 0.275, 1, { open: true, seg: 128 }), 4); add(tube(0, 0, -1.006, 0.29, 0.008, 1, { r2: 0.326, seg: 128 }), 4); add(new THREE.CircleGeometry(0.29, 96).rotateY(Math.PI).translate(0, 0, -1.0145), 4);
  for (const z of [-0.6, -0.78, -0.94]) ring(0.3275, z, 0.0034, 0);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; add(box(Math.cos(a) * 0.17, Math.sin(a) * 0.17, -1.022, 0.042, 0.042, 0.01), k % 2 ? 0 : 3); }
  // yellow handrails, so that astronauts can climb over it
  for (const [r, z] of [[0.25, 0.02], [0.25, 0.62], [0.342, -0.55], [0.342, -0.88]]) for (let k = 0; k < 6; k++) add(new THREE.TorusGeometry(r, 0.0032, 8, 28, 0.62).rotateZ(k * Math.PI / 3 + 0.2).translate(0, 0, z), 7);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.52; add(tube(Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0.3, 0.0032, 0.2, 1, { seg: 8 }), 7); add(tube(Math.cos(a) * 0.342, Math.sin(a) * 0.342, -0.72, 0.0032, 0.14, 1, { seg: 8 }), 7); }
  // star trackers and a sunshade
  for (const a of [2.0, 2.45, 2.9]) add(tube(Math.cos(a) * 0.3, Math.sin(a) * 0.3, -0.16, 0.034, 0.06, 1, { r2: 0.046 }), 0);
  // solar wings: two panels a side, a frame, a mast and its drive
  for (const s of [-1, 1]) {
    for (const dx of [-0.099, 0.099]) { add(box(s * 0.66 + dx, 0, 0, 0.095, 0.0035, 0.535), 1, 1); add(box(s * 0.66 + dx, -0.0052, 0, 0.095, 0.0012, 0.535), 3, 1); }
    for (const dx of [-0.197, 0, 0.197]) add(box(s * 0.66 + dx, 0, 0, 0.0045, 0.0075, 0.54), 0, 1);
    for (const z of [-0.538, -0.27, 0, 0.27, 0.538]) add(box(s * 0.66, -0.002, z, 0.2, 0.0065, 0.004), 0, 1);
    add(tube(s * 0.35, 0, 0, 0.013, 0.12, 2, { seg: 24 }), 0, 1); add(tube(s * 0.25, 0, 0, 0.034, 0.025, 2, { seg: 32 }), 2, 0);
  }
  // two high-gain dishes on long booms
  for (const s of [-1, 1]) {
    const cup = []; for (let i = 0; i <= 18; i++) { const r = (i / 18) * 0.1; cup.push(new THREE.Vector2(r + 0.0001, r * r * 3.4)); }
    const g = new THREE.LatheGeometry(cup, 64); if (s < 0) g.rotateX(Math.PI); add(g.translate(0, s * 0.55, 0.12), 3, 6);
    add(tube(0, s * 0.4, 0.12, 0.008, 0.16, 3, { seg: 16 }), 0, 6); add(box(0, s * 0.545, 0.12, 0.022, 0.014, 0.022), 2, 6); add(tube(0, s * 0.605, 0.12, 0.005, 0.03, 3, { seg: 12 }), 0, 6); add(box(0, s * 0.64, 0.12, 0.011, 0.006, 0.011), 2, 6);
  }
  // the rocket stage we lend it for the tour: a docking ring, a tank and one large engine
  add(tube(0, 0, -1.05, 0.235, 0.028, 1, { seg: 96, open: true }), 2, 3); for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; add(tube(0, 0, 0, 0.007, 0.055, 1, { seg: 10 }).rotateX(k % 2 ? 0.5 : -0.5).translate(0.24, 0, -1.12).rotateZ(a), 0, 3); }
  add(tube(0, 0, -1.52, 0.27, 0.36, 1, { seg: 128, open: true }), 8, 3); add(new THREE.SphereGeometry(0.27, 72, 36).scale(1, 1, 0.34).translate(0, 0, -1.16), 4, 3); add(new THREE.SphereGeometry(0.27, 72, 36).scale(1, 1, 0.42).translate(0, 0, -1.88), 4, 3);
  for (const [z, m] of [[-1.2, 0], [-1.42, 9], [-1.66, 9], [-1.84, 0]]) add(tube(0, 0, z, 0.2735, m ? 0.022 : 0.014, 1, { seg: 128, open: true }), m, 3);
  add(new THREE.LatheGeometry([[0.05, -1.97], [0.062, -2.03], [0.05, -2.07], [0.09, -2.15], [0.14, -2.26], [0.175, -2.38], [0.195, -2.5]].map(p => new THREE.Vector2(...p)), 96).rotateX(Math.PI / 2), 0, 3); add(new THREE.CircleGeometry(0.052, 32).translate(0, 0, -2.06), 5, 3);
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; add(box(0.285, 0, -1.78, 0.022, 0.03, 0.05).rotateZ(a), 2, 3); for (const z of [-1.83, -1.73]) add(tube(0.318, 0, z, 0.012, 0.014, 2, { r2: 0.006, seg: 16 }).rotateZ(a), 0, 3); add(tube(0.281, 0, -1.52, 0.009, 0.33, 1, { seg: 10 }).rotateZ(a + 0.75), 0, 3); }
  return { solids, pieces: p };
}

// What Hubble sees: its own photographs, hung in the sky ahead of it.
const sight = /* glsl */`varying vec2 vUv;uniform sampler2D tA,tB;uniform float uShow,uMix;void main(){
  vec2 p=(vUv-.5)*2.;float r=max(length(p),max(abs(p.x),abs(p.y))),m=smoothstep(1.,.62,r);vec3 a=texture2D(tA,vUv).rgb,b=texture2D(tB,vUv).rgb;
  gl_FragColor=vec4(mix(a*.72,max(b-.004,0.)*1.7,uMix)*uShow*m,1.);}`;

export function createHubble(scene, tools) {
  const { earth, shared } = tools, craft = createCraft(scene, { ...tools, ...model(), size: S }), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const shuttle = createShuttle(scene, tools, S), engine = createFlame(scene, shared, [0.8, 0.9, 1], [0.2, 0.42, 1]), streaks = createStreaks(scene, tools.coarse ? 700 : 2600), tank = craft.solids.length - 1;
  // where the film's props are: how far the shuttle has climbed, its engines, its doors, how far Hubble has risen out of it, how far it has backed away, and whether the rocket stage is docked
  const act = { rise: 1, thrust: 0, doors: 0, lift: 1, gone: 1, stage: 0 };
  const up = new V3(), along = new V3(), X = new V3(1, 0, 0), Y = new V3(), Z = new V3(), sun = new V3(), q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), started = { on: false };
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
  const show = { uShow: { value: 0 }, uMix: { value: 0 }, tA: { value: blank }, tB: { value: blank } };
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(58 * S, 58 * S), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: show, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: sight }));
  plate.frustumCulled = false; plate.renderOrder = 1; scene.add(plate);
  const m = { name: 'Hubble', r: S * 1.02, close: 3.4, pos: craft.pos, planet: earth, craft: true, film: true, text: 'A telescope the size of a bus, above the air that blurs our view from the ground.', facts: [['Launched', '24 April 1990'], ['Length', '13.2 m'], ['Main mirror', '2.4 m wide'], ['One orbit', '95 minutes']] };
  const TOUR = ['mars', 'jupiter', 'saturn', 'uranus', 'neptune'].map(id => tools.bodies.find(b => b.id === id)), far = TOUR[4], V = () => new V3();
  // Where the film goes. Near Earth the camera sits at [x, y, z] in the telescope's own axes (y is its sunny side, z the way it looks),
  // plus a height above the ground, in units of 6.6 m. `shift` slides the picture aside to leave room for a photograph.
  const STOPS = [
    { launch: true },                                                     // riding up on Discovery
    { cam: [2.2, 1.8, 1.7, 1.2], look: [0, 0, 0, 0] },                    // in orbit, wings opening
    { cam: [1.25, 0.6, 3.0, 0], look: [0, 0, 0.42, 0] },                  // looking down the barrel at the mirror
    { cam: [2.0, 1.7, -1.9, 0.3], look: [0, 0, -0.3, 0], shift: -0.15 },  // the service bay
    { cam: [1.0, 1.3, -3.6, 0], look: [0.1, 0.3, 9, 0] },                 // over its shoulder, at the sky
    ...TOUR.map(b => ({ b, shift: -0.14 })),
    { deep: true, cam: [0.75, 1.0, -3.3, 0], look: [0, 0.35, 16, 0] },    // beyond Neptune: the Pillars of Creation
    { deep: true, cam: [0, 1.0, 10, 0], look: [0, 1.0, 44, 0] },          // into the Ultra Deep Field
    { cam: [2.4, 2.0, -2.8, 1.3], look: [0, 0, 0, 0] }                    // home again
  ];
  const mix = THREE.MathUtils.lerp, a = { pos: V(), Z: V(), cam: V(), look: V() }, b = { pos: V(), Z: V(), cam: V(), look: V() }, w = V(), side = V(), eye = V(), right = V(), high = V(), UP = new V3(0, 1, 0);
  const axes = Zed => { sun.copy(craft.pos).normalize().negate(); X.crossVectors(sun, Zed).normalize(); Y.crossVectors(Zed, X); };
  /** Discovery's path: straight up at first, then over on its back into orbit, and away once Hubble is free. */
  function climb(u, o) {
    const f = 0.55 * (1 - u) ** 1.4, tip = (1 - THREE.MathUtils.smootherstep(u, 0, 0.94)) * Math.PI / 2; ring(angle() - f, o.up, eye);
    o.Z.copy(eye).multiplyScalar(Math.cos(tip)).addScaledVector(o.up, Math.sin(tip)); o.Y.copy(o.up).multiplyScalar(Math.cos(tip)).addScaledVector(eye, -Math.sin(tip));
    const g = act.gone * act.gone; o.pos.copy(earth.pos).addScaledVector(o.up, earth.r * mix(1.078, 1.14, Math.sin(u * Math.PI / 2)) - S * (1.35 * u + 7 * g)).addScaledVector(o.Z, -S * 9 * g);
  }
  /** Everything about one stop: where the telescope is, which way it points, and the camera and its aim relative to it. */
  function frame(s, o, t) {
    if (s.b) {                                                            // sail past a planet, telescope in front, sunlight over the shoulder
      const p = s.b; w.copy(p.pos).normalize().negate(); side.crossVectors(UP, w).normalize(); eye.copy(w).multiplyScalar(0.66).addScaledVector(side, 0.74).addScaledVector(UP, 0.16).normalize();
      right.crossVectors(UP, eye).normalize(); high.crossVectors(eye, right);
      o.pos.copy(p.pos).addScaledVector(eye, p.r * (p.rings && !p.faint ? 6.6 : 4.3)).addScaledVector(right, p.r * 1.7 * t);
      o.Z.copy(right).multiplyScalar(0.8).addScaledVector(eye, -0.48).addScaledVector(high, 0.2).normalize();
      o.cam.copy(eye).multiplyScalar(0.36).addScaledVector(right, 0.052).addScaledVector(high, -0.034);
      o.look.subVectors(p.pos, o.pos).normalize().addScaledVector(eye, -1).normalize().multiplyScalar(0.4).add(o.cam); o.host = p; return;
    }
    if (s.launch) {                                                       // beside the shuttle, on its sunny side
      const g = shuttle.frame, u = act.rise, c = S * shuttle.scaleAt(u); w.copy(g.pos).normalize().negate(); w.addScaledVector(g.up, -w.dot(g.up)).normalize(); side.crossVectors(g.up, w);
      o.pos.copy(home); o.Z.copy(aim); o.host = earth; o.cam.copy(w).multiplyScalar(0.5).addScaledVector(side, 0.86).addScaledVector(g.up, mix(-0.06, 0.5, u)).normalize().multiplyScalar(mix(20, 8.4, u) * c).add(g.pos).sub(home);
      o.look.copy(g.pos).addScaledVector(g.Z, -mix(1.7, 0, u) * c).sub(home); return;
    }
    if (s.deep) { o.pos.copy(far.pos).multiplyScalar(1.32).addScaledVector(UP, 16); o.Z.copy(far.pos).normalize().multiplyScalar(0.75).addScaledVector(side.crossVectors(UP, far.pos).normalize(), 0.5).addScaledVector(UP, 0.42).normalize(); o.host = far; }
    else { o.pos.copy(home); o.Z.copy(aim); o.host = earth; }
    craft.pos.copy(o.pos); axes(o.Z);
    for (const [v, k] of [[o.cam, s.cam], [o.look, s.look]]) v.set(0, 0, 0).addScaledVector(X, k[0] * S).addScaledVector(Y, k[1] * S).addScaledVector(o.Z, k[2] * S).addScaledVector(up, k[3] * S);
  }
  let flying = false; const home = V(), aim = V();
  const clock = { from: 0 }, angle = () => m.start + 0.42 + (shared.uTime.value - clock.from) * 0.004, ring = (t, u, a) => { u.set(Math.sin(t), 0, Math.cos(t)).applyQuaternion(q).normalize(); a.set(Math.cos(t), 0, -Math.sin(t)).applyQuaternion(q).normalize(); };
  function orbit() {
    if (m.start == null) { m.start = Math.atan2(-earth.pos.x, -earth.pos.z) + (earth.view.phase * Math.PI) / 180; clock.from = shared.uTime.value; }
    q.setFromAxisAngle(Y.set(Math.sin(m.start), 0, Math.cos(m.start)), -0.5); ring(angle(), up, along); home.copy(up).multiplyScalar(earth.r * 1.14).add(earth.pos);
    // it holds steady on one point in the sky while the Earth turns below
    if (!started.on) { aim.copy(up).multiplyScalar(0.62).addScaledVector(along, 0.78).addScaledVector(sun.copy(earth.pos).normalize(), 0.35).normalize(); started.on = true; }
  }
  function settle(Zed) {
    axes(Zed); craft.wing.setFromMatrix4(M4.makeRotationX(Math.atan2(sun.dot(Zed), sun.dot(Y)))); craft.set(X, Y, Zed);
    plate.position.copy(craft.pos).addScaledVector(Zed, 44 * S); plate.quaternion.setFromRotationMatrix(M4.makeBasis(X, Y, Zed)); plate.rotateY(Math.PI);
  }
  const dir = V(), before = V(), after = V(), chase = V(), base = V(), out2 = V();
  /** The rocket stage slides up behind the telescope and docks, or drops away. */
  function dock() { const s = act.stage, on = s > 0.002; craft.away.set(0, -2.6 * (1 - s) ** 2, -5 * (1 - s), on ? 1 : 0); craft.solids[tank].set(0, on ? craft.away.y : 99, -1.52 + craft.away.z, 8); }
  return {
    m, craft, sky: show, stage: act,
    /** Set the scene for the film: Discovery on the way up, Hubble in its hold. */
    begin() { m.start = null; started.on = false; Object.assign(act, { rise: 0, thrust: 0, doors: 0, lift: 0, gone: 0, stage: 0 }); },
    /** Fetch the photographs that hang in the sky, the first time the film plays. */
    async photographs() { if (show.tA.value !== blank) return; show.tA.value = (await tools.picture('photos/pillars.webp', true)) || blank; show.tB.value = (await tools.picture(`photos/deepfield${tools.coarse ? '-2k' : ''}.webp`, true)) || blank; },
    update(visible, filming) {
      craft.mesh.visible = visible; plate.visible = visible && show.uShow.value > 0.002; if (!visible) { started.on = false; m.start = null; }
      if (filming) { craft.mesh.visible = act.doors > 0.04 || act.lift > 0.5; return; }   // during the film, shot() has already placed it
      if (flying) { flying = false; Object.assign(act, { rise: 1, thrust: 0, doors: 0, lift: 1, gone: 1, stage: 0 }); shuttle.hide(); engine.fire(base, base, 0, 0, 0); streaks.set(base, 0, 0); dock(); }
      if (!visible) return;
      orbit(); craft.pos.copy(home); craft.beside(earth); settle(aim); craft.open.value = 1; craft.door.value = -1.9;
    },
    /** Fly the telescope and the camera to moment k of the film. */
    shot(k, out) {
      const i = Math.min(STOPS.length - 2, Math.floor(k)), f = k - i, e = THREE.MathUtils.smootherstep(f, 0, 1), time = shared.uTime.value; flying = true; orbit(); dock();
      if (act.gone < 0.985) shuttle.update(climb, act.rise, act.thrust, act.doors); else shuttle.hide();
      frame(STOPS[i], a, f); frame(STOPS[i + 1], b, f - 1);
      const span = a.pos.distanceTo(b.pos); w.subVectors(b.pos, a.pos); const near = THREE.MathUtils.clamp(-a.pos.dot(w) / Math.max(w.lengthSq(), 1e-6), 0, 1), miss = side.copy(a.pos).addScaledVector(w, near).length();
      const rise = span > 5 ? span * 0.1 + Math.max(0, 40 - miss) * 1.2 : 0, place = (x, o) => { o.lerpVectors(a.pos, b.pos, x); o.y += Math.sin(Math.PI * x) * rise; return o; };
      place(e, base); craft.pos.copy(base).addScaledVector(up, -1.35 * S * (1 - act.lift)); craft.beside(e < 0.5 ? a.host : b.host); right.copy(a.Z).lerp(b.Z, e).normalize();
      if (act.lift < 1) { out2.copy(shuttle.frame.Z); right.copy(toward(out2, right, THREE.MathUtils.smootherstep(act.lift, 0.35, 1))).normalize(); }
      // on the long legs the rocket burns: turn to face the way we are going, and let the camera fall in behind
      const burn = span > 5 && act.stage > 0.5 ? THREE.MathUtils.smootherstep(e, 0.004, 0.2) * (1 - THREE.MathUtils.smootherstep(e, 0.72, 0.985)) : 0;
      if (burn > 0) { dir.subVectors(place(Math.min(1, e + 0.004), after), place(Math.max(0, e - 0.004), before)).normalize(); toward(right, dir, burn).normalize(); }
      settle(right); turned(a.cam, b.cam, e, out.pos); w.subVectors(a.look, a.cam); side.subVectors(b.look, b.cam); turned(w, side, e, out.target);
      if (burn > 0) {
        before.crossVectors(UP, dir).normalize(); const s = out.pos.dot(before) < 0 ? -1 : 1, close = innerWidth > 820 ? 1 : 1.5;
        chase.copy(dir).multiplyScalar(-0.185 * close).addScaledVector(before, 0.135 * s * close).addScaledVector(UP, 0.062 * close); toward(out.pos, chase, burn);
        after.copy(dir).multiplyScalar(0.10).sub(chase); toward(out.target, after, burn);
      }
      engine.fire(after.copy(craft.pos).addScaledVector(right, -2.44 * S), before.copy(right).negate(), S * (2.2 + 6 * burn), S * 0.13, burn * 1.15); streaks.set(burn > 0 ? dir : right, calm ? 0 : burn, time); out.rush = calm ? 0 : burn;
      if (!calm) { const j = 0.0011 * burn + 0.0035 * act.thrust * shuttle.scaleAt(act.rise) * (1 - THREE.MathUtils.smoothstep(act.rise, 0.4, 0.75)) * (i === 0 ? 1 : 0); out.pos.x += j * Math.sin(time * 61); out.pos.y += j * Math.sin(time * 53 + 1); out.pos.z += j * Math.sin(time * 47 + 2); }
      out.pos.addScaledVector(up, 0.004 * Math.sin(time * 0.31)).addScaledVector(X, 0.005 * Math.sin(time * 0.23)); out.pos.add(base); out.target.add(out.pos);
      out.shift = innerWidth > 820 ? mix(STOPS[i].shift || 0, STOPS[i + 1].shift || 0, e) : 0; out.lift = innerWidth > 820 ? 0 : -0.06; if (i === 0) out.up.copy(shuttle.frame.up).lerp(UP, e).normalize(); return out;
    }
  };
}
