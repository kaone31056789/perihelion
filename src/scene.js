import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SUN, PLANETS, MOON, STOP, currentElements, daysNow } from './bodies.js';
import { createGravity, fromElements, squeeze } from './physics.js';
import * as G from './glsl.js';
import { createBaker, uranusRings } from './bake.js';
import { createMoons } from './moons.js';
import { createSpace } from './space.js';
import { createSun } from './sun.js';
import { createHole } from './hole.js';
import { createStation } from './craft.js';
import { createHubble } from './hubble.js';
import { createVoyager } from './voyager.js';
import { createSatellites } from './satellites.js';
import { createFields } from './fields.js';
import { createComets } from './comets.js';
import { createGalaxy } from './galaxy.js';
import { createSheet } from './sheet.js';
import { BAND, NEBULA_NAMES, createSky } from './nebula.js';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), D2R = Math.PI / 180;
const nextFrame = () => new Promise(r => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); r(); }); });
const KIND = { dust: 0, rock: 1, gas: 2, earth: 3 };

export async function createScene(canvas, onProgress) {
  const coarse = matchMedia('(pointer: coarse)').matches, epoch = daysNow();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.1, 5000);
  const shared = { uSplit: { value: 0 }, uResW: { value: 1 }, uTime: { value: 0 } };
  const bake = createBaker(renderer);
  const gravity = createGravity(PLANETS.map(b => currentElements(b, epoch)));
  const onScreen = ([x, y, z], out) => { const r = Math.hypot(x, y, z); return out.set(x, y, z).multiplyScalar(squeeze(r) / r); };

  // Maps -------------------------------------------------------------------
  const BASE = import.meta.env.BASE_URL, size = coarse ? '2k' : '4k';
  // Pictures are unpacked on background threads and sent straight to the graphics card, which also makes their smaller copies.
  const loader = new THREE.TextureLoader(), bitmaps = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const setup = (t, srgb) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 16; return t; };
  const LINEAR = ['clouds', 'water', 'relief'], SAY = { night: 'cities', relief: 'mountains', water: 'oceans', clouds: 'clouds' };
  const NAMES = ['pluto', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'moon', 'night', ...LINEAR];
  let done = 0; const total = NAMES.length + 6 + PLANETS.length;
  const step = label => onProgress(++done / total, label);
  async function picture(path, srgb) {
    const image = await bitmaps.loadAsync(BASE + path).catch(() => null); if (!image) return setup(await loader.loadAsync(BASE + path), srgb);
    const t = setup(new THREE.Texture(image), srgb); t.flipY = false; t.needsUpdate = true; renderer.initTexture(t); return t;
  }
  /** For pictures that arrive while someone is watching: they go to the graphics card in thin strips, one a frame, so the motion never stops. */
  let queue = Promise.resolve();
  const gently = (path, srgb) => (queue = queue.then(async () => {
    const image = await bitmaps.loadAsync(BASE + path).catch(() => null); if (!image) return null;
    const { width: w, height: h } = image, t = setup(new THREE.FramebufferTexture(w, h), srgb); Object.assign(t, { flipY: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); t.needsUpdate = true; renderer.initTexture(t);
    const tall = Math.max(64, Math.round(1.6e6 / w)), spot = new THREE.Vector2();
    for (let y = 0; y < h; y += tall) {
      const part = await createImageBitmap(image, 0, y, w, Math.min(tall, h - y), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), s = new THREE.Texture(part); s.flipY = false; s.colorSpace = t.colorSpace;
      t.generateMipmaps = y + tall >= h; renderer.copyTextureToTexture(s, t, null, spot.set(0, y)); part.close(); s.dispose(); await nextFrame();
    }
    image.close(); return t;
  }).catch(() => null));
  const load = async (path, srgb, label) => { const t = await picture(`maps/${path}`, srgb); step(label); return t; };
  const maps = {};   // one shared uniform per map, so swapping in an 8K version updates everything that uses it
  const nebulae = {}, [saturnRing, milky] = await Promise.all([load('ring.png', true, 'rings'), picture(`sky/milkyway${coarse ? '-2k' : ''}.webp`, true),
    ...NEBULA_NAMES.map(async n => { nebulae[n] = await picture(`sky/${n}.webp`, true); }),
    ...NAMES.map(async n => { maps[n] = { value: await load(`${n}-${size}.webp`, !LINEAR.includes(n), SAY[n] || n[0].toUpperCase() + n.slice(1)) }; })]);
  saturnRing.wrapS = THREE.ClampToEdgeWrapping;
  const painted = {}, texture = o => (o.map ? maps[o.map] : (painted[o.type] ||= { value: bake(o.type, coarse ? 1024 : o.type > 10 ? 4096 : 2048) }));

  const sphere = new THREE.SphereGeometry(1, coarse ? 96 : 256, coarse ? 64 : 160), smallSphere = new THREE.SphereGeometry(1, 96, 64);
  const blankOcc = () => Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)), noRing = new THREE.Vector4(0, 1, 0, 0), v3 = a => new V3(...a);
  const surface = o => new THREE.ShaderMaterial({
    vertexShader: G.surfaceVert, fragmentShader: G.surfaceFrag,
    uniforms: {
      ...shared, tMap: o.tex, tNight: maps.night, tTopo: maps.relief, tWater: maps.water, tCloud: maps.clouds, tRing: { value: o.ringTex || saturnRing },
      uAxis: { value: o.axis }, uCenter: { value: o.center }, uTint: { value: v3(o.tint || [1, 1, 1]) }, uLimb: { value: v3(o.limb || [1, 1, 1]) },
      uOcc: { value: o.occ }, uRing: { value: o.ring || noRing }, uBump: { value: o.bump || 0 }, uKind: { value: KIND[o.kind] }, uCloudShift: { value: 0 },
      uFlow: { value: coarse ? 0 : o.flow || 0 }, uHover: { value: 0 }, uShine: { value: v3(o.shine || [0, 0, 0]) }, uAurora: { value: new THREE.Vector4(...(o.aurora || [0, 0, 0, 0])) }, uStorm: { value: 0 }, uCirrus: { value: o.id === 'neptune' ? 1 : 0 }, uBolt: { value: o.id === 'jupiter' || o.id === 'saturn' ? 1 : o.id === 'earth' ? 0.6 : 0 },
      uRim: { value: o.atmo ? v3(o.atmo.beta).normalize().multiplyScalar(o.atmo.gain) : new V3() }
    }
  });

  // Sun, planets and moons -----------------------------------------------------
  const sun = createSun({ scene, shared, R: SUN.r, sphere, coarse });
  const bodies = [{ ...SUN, pos: new V3(), mesh: sun.mesh, moons: [], view: { phase: 0, elev: 10, dist: 4.3 } }];
  const orbitO = { value: 1 };
  for (const [slot, p] of PLANETS.entries()) {
    const pos = new V3(), tiltQ = new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), -p.tilt * D2R), axis = UP.clone().applyQuaternion(tiltQ), occ = blankOcc();
    const ringTex = p.rings && (p.faint ? uranusRings() : saturnRing), ring = p.rings && new THREE.Vector4(p.rings[0] * p.r, p.rings[1] * p.r, p.faint ? 0.45 : 1, 0);
    const mat = surface({ ...p, tex: texture(p), axis, center: pos, occ, ring, ringTex }), mesh = new THREE.Mesh(sphere, mat), group = new THREE.Group();
    mesh.scale.setScalar(p.r); group.quaternion.copy(tiltQ); group.add(mesh); scene.add(group);
    const b = { ...p, pos, axis, tiltQ, group, mesh, mat, occ, slot, ringTex, orbitA: { value: 0 } };
    if (p.atmo) {
      b.shell = new THREE.Mesh(sphere, new THREE.ShaderMaterial({
        vertexShader: G.surfaceVert, fragmentShader: G.atmoFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { ...shared, uCenter: { value: pos }, uBeta: { value: v3(p.atmo.beta) }, uR: { value: p.r }, uTop: { value: p.atmo.top }, uH: { value: p.atmo.h }, uGain: { value: p.atmo.gain }, uOcc: { value: occ } } }));
      b.shell.scale.setScalar(p.r * p.atmo.top); b.shell.renderOrder = 3; scene.add(b.shell);
    }
    if (p.rings) {
      const m = new THREE.Mesh(new THREE.RingGeometry(ring.x, ring.y, 320, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        vertexShader: G.surfaceVert, fragmentShader: G.ringFrag, side: THREE.DoubleSide, transparent: true, depthWrite: false,
        uniforms: { ...shared, tRing: { value: ringTex }, uAxis: { value: axis }, uCenter: { value: pos }, uRing: { value: ring }, uOcc: { value: occ }, uR: { value: p.r } } }));
      m.renderOrder = 2; group.add(m);
    }
    const shine = (p.tint || [0.5, 0.7, 1]).map(c => c * 1.6);
    b.system = createMoons(b, { scene, shared, maps, picture: gently, blankOcc, sphere: smallSphere, fine: sphere, coarse, surface: o => surface({ ...o, shine }) });
    b.moons = b.system.list;
    // the orbit: a thin ellipse that is brightest just behind the planet
    const n = 720, pts = [], an = [];
    for (let k = 0; k <= n; k++) { const E = (k / n) * Math.PI * 2; pts.push(onScreen(fromElements(p, E).r, new V3())); an.push(E); }
    const lg = new THREE.BufferGeometry().setFromPoints(pts); lg.setAttribute('a', new THREE.Float32BufferAttribute(an, 1));
    scene.add(new THREE.Line(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float a;varying float vA;void main(){vA=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying float vA;uniform float uA,uO,uG;void main(){float d=mod(uA-vA,6.2831853)/6.2831853;float gap=smoothstep(uG*.35,uG,min(d,1.-d));gl_FragColor=vec4(vec3(1.,.9,.74)*(.12+.55*pow(1.-d,3.)),uO*gap);}',
      uniforms: { uA: b.orbitA, uO: orbitO, uG: { value: Math.min(0.12, (p.r * (p.rings ? 3 : 2.4)) / (squeeze(p.a) * 6.2832)) * 1.6 } } })));
    bodies.push(b); step(p.name); await nextFrame();
    if (p.id === 'earth') { const m = b.moons[0]; bodies.push({ ...MOON, r: m.r, pos: m.pos, mesh: m.mesh, mat: m.mesh.material, moons: [], parent: b }); }
  }
  const space = createSpace(scene, { coarse, shared, bodies }), comets = createComets(scene, { shared, coarse, onScreen });

  // Stars and Milky Way ----------------------------------------------------
  const sn = coarse ? 9000 : 60000, sp = new Float32Array(sn * 3), sc = new Float32Array(sn * 3), gal = new THREE.Quaternion().setFromUnitVectors(UP, BAND);
  for (let i = 0; i < sn; i++) {
    const v = new V3().randomDirection(); if (i % 3) { v.y *= i % 3 === 1 ? 0.24 : 0.07; v.normalize(); }
    v.applyQuaternion(gal).multiplyScalar(2400); sp.set([v.x, v.y, v.z], i * 3);
    const m = 0.07 + 2 * Math.random() ** 11, t = Math.random();
    sc.set([m * (t < 0.3 ? 1 : 0.8), m * 0.86, m * (t < 0.3 ? 0.68 : 1)], i * 3);
  }
  const sg = new THREE.BufferGeometry(), starU = { uPx: { value: 1 }, uSplit: shared.uSplit, uResW: shared.uResW };
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  const stars = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: starU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec3 color;varying vec3 vC;uniform float uPx;void main(){vC=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=uPx*(1.1+1.2*min(max(color.r,color.b),1.5));}',
    fragmentShader: 'varying vec3 vC;uniform float uSplit,uResW;void main(){if(gl_FragCoord.x/uResW<uSplit&&max(vC.r,vC.b)<.35)discard;float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*exp(-d*d*3.5)*1.3,1.);}' }));
  stars.frustumCulled = false;
  step('nebulae'); await nextFrame();
  const heavens = createSky(renderer, scene, { milky, nebulae, coarse }), cube = heavens.cube; scene.add(stars);
  const galaxy = createGalaxy({ renderer, coarse }), warp = { on: false, u: 0 };
  const home = bodies.find(b => b.id === 'earth'), tools = { earth: home, shared, maps, sky: cube, bodies, picture: gently, coarse, onScreen }, station = createStation(scene, tools), hubble = createHubble(scene, tools), voyager = createVoyager(scene, tools);
  let sats = null; createSatellites(scene, { url: `${BASE}maps/satellites.bin`, earth: home, coarse }).then(s => { sats = s; }, () => {});   // the page works without them
  const fields = createFields(scene, { shared, coarse }), sheet = createSheet(scene, bodies, shared, coarse);
  const hole = createHole({ scene, renderer, shared, cube, coarse, sphere: smallSphere });
  step('the black hole'); await nextFrame();

  // These only exist with ray tracing on. Left of the slider they are not drawn at all.
  for (const o of [...space.extras, ...comets.extras, ...sun.extras, ...heavens.extras]) {
    const m = o.material; if (!m.fragmentShader || m.fragmentShader.includes('/*traced*/')) continue;
    if (!/uniform float uSplit/.test(m.fragmentShader)) { m.fragmentShader = `uniform float uSplit,uResW;\n${m.fragmentShader}`; Object.assign(m.uniforms, { uSplit: shared.uSplit, uResW: shared.uResW }); }
    m.fragmentShader = m.fragmentShader.replace('void main(){', 'void main(){/*traced*/if(gl_FragCoord.x/uResW<uSplit)discard;');
  }

  // Frame pipeline: scene, bloom, film response. Nothing is ever out of focus -----------------------
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const flat = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.34, 0.7, 1.15);
  const finalU = { tScene: { value: flat.texture }, uTime: shared.uTime, uSplit: shared.uSplit, uFade: { value: 0 }, uSun: { value: new V3() }, uRes: { value: new THREE.Vector2() } };
  const postCam = new THREE.Camera(), fullscreen = (fragmentShader, uniforms) => new THREE.Scene().add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader, uniforms, depthTest: false, depthWrite: false })));
  const copy = fullscreen(G.copyFrag, { tScene: { value: target.texture } }), post = fullscreen(G.finalFrag, finalU);

  let W = 1, H = 1, dpr = 1, scale = coarse ? 0.8 : 1;
  function applyScale() {
    const w = Math.max(2, Math.round(W * dpr * scale)), h = Math.max(2, Math.round(H * dpr * scale));
    target.setSize(w, h); flat.setSize(w, h); bloom.setSize(w >> 1, h >> 1); finalU.uRes.value.set(w, h); shared.uResW.value = w; starU.uPx.value = dpr * scale;
  }
  // Adaptive resolution. Fast GPUs render up to twice the screen size and are scaled down; slow ones render below it and
  // are sharpened up. If a drop does not help, the GPU was not the bottleneck, so the size is put back.
  const top = () => (coarse ? 1 : Math.max(1, Math.min(2, Math.sqrt(8.3e6 / (W * H * dpr * dpr)))));
  let acc = 0, frames = 0, fps = 60, bad = 0, good = 0, ceiling = 9, wait = 0, hz = 60, before = null;
  const setScale = v => { scale = THREE.MathUtils.clamp(v, 0.5, top()); applyScale(); };
  function resize() {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); setScale(scale);
  }
  function adapt(dt) {
    acc += dt; frames++;
    if (acc < 0.7) return;
    fps = frames / acc; acc = 0; frames = 0;
    if (document.hidden || wait-- > 0) return;
    if (before) { if (fps < before.fps * 1.12) { setScale(Math.min(1, before.scale)); wait = 20; } before = null; bad = 0; return; }
    // aim for smooth motion first: a fast screen gets extra sharpness only when there is speed to spare
    hz = Math.max(hz, Math.min(fps, 240)); const quick = hz > 90; bad = fps < (quick ? 68 : 48) ? bad + 1 : 0; good = fps > (quick ? 105 : 57) ? good + 1 : 0;
    if (bad >= 2) { before = { fps, scale }; ceiling = scale; setScale(scale - (fps < 28 ? 0.35 : 0.2)); bad = 0; }
    else if (good >= 3 && scale < top() - 0.01 && scale + 0.25 < ceiling + 0.01) { setScale(scale + 0.25); good = 0; }
  }

  // Motion -----------------------------------------------------------------
  /** The turn that has a body's first landmark facing the camera when you arrive. */
  const greeting = (b, spin) => { const face = Math.atan2(-b.pos.x, -b.pos.z) + b.view.phase * D2R * 1.08; return face - Math.PI / 2 - ((b.face ?? b.spots[0].lon) * D2R) - ((spin / b.day) % 1) * Math.PI * 2; };
  /** How far round its starting ellipse a body has come, as an eccentric anomaly, to shade the orbit line. */
  function around(b, au) {
    const p = fromElements(b, 0).r, q = fromElements(b, Math.PI / 2).r, c = p.map(v => (-v * b.e) / (1 - b.e)), P = p.map((v, k) => v - c[k]), Q = q.map((v, k) => v - c[k]), d = au.map((v, k) => v - c[k]);
    const dot = (u, w) => u[0] * w[0] + u[1] * w[1] + u[2] * w[2]; return Math.atan2(dot(d, Q) / dot(Q, Q), dot(d, P) / dot(P, P));
  }
  const tmp = new V3(), tmp2 = new V3(), focus = { m: null, k: 0 }, film = { shot: null, k: 0, sun: false, craft: false, probe: false, comet: null, near: null, clear: false, look: { yaw: 0, pitch: 0 }, turn: { yaw: 0, pitch: 0 } };
  let at = 0, now = epoch, spun = epoch, cleared = false, giants = 1;
  const ceresAt = bodies.findIndex(b => b.id === 'ceres');
  function updateBodies(days, spin) {
    spun = spin; if (days !== now) gravity.advance(days - now, Math.abs(days - now) > 2 ? 0.5 : 0.2);   // time can run either way
    now = days;
    // distances are squeezed here, so the giants would loom over the asteroid belt; from Ceres they are really just dots
    const full = THREE.MathUtils.smoothstep(Math.abs(at - ceresAt - 1), 0.1, 0.6); giants = Math.abs(full - giants) < 0.002 ? full : giants + (full - giants) * 0.07;
    bodies.forEach((b, i) => {
      if (!i || b.parent) return;
      const au = gravity.at(b.slot, b.au ||= [0, 0, 0]); onScreen(au, b.pos); b.orbitA.value = around(b, au);
      b.group.position.copy(b.pos); if (b.shell) b.shell.position.copy(b.pos);
      const close = Math.abs(at - i - 1) < 1; if (b.turn === undefined || (b.greet && close && !b.close)) b.turn = b.greet ? greeting(b, spin) : 2.2;   // greet you on every visit
      b.close = close;
      b.mesh.rotation.y = ((spin / b.day) % 1) * Math.PI * 2 + b.turn;
      if (b.kind === 'earth') b.mat.uniforms.uCloudShift.value = (-spin * 0.012) % 1;
      if (i > ceresAt && !b.dwarf) { const k = Math.max(0.015, giants); b.group.scale.setScalar(k); b.shell?.scale.setScalar(b.r * b.atmo.top * k); if (!cleared) b.system.show?.(k > 0.6); }
      b.system.update(spin, Math.abs(at - i - 1) < 1);
    });
  }

  // One camera pose per scroll stop: the opening wide shot, each body in turn, the whole system, then the black hole.
  function pose(i, user, out) {
    const tall = H > W, fit = tall ? Math.min(1.9, 0.92 * (H / W)) : 1;
    let yaw, elev, dist;
    if (i === 0 || i === STOP.all) {
      out.target.set(0, 0, 0);
      yaw = i ? 0.5 : -0.62; elev = i ? 48 : 11.5; dist = (i ? 690 : 215) * (tall ? 1.5 : 1);
      out.shift = !i ? 0.17 : tall ? 0 : 0.14; out.lift = i ? 0.03 : 0.05;
    } else if (i === STOP.hole) {
      const sway = coarse ? 0 : shared.uTime.value * 0.045; out.target.copy(hole.pos); yaw = 0.55 + 0.10 * Math.sin(sway); elev = 7 + 2.4 * Math.sin(sway * 1.3); dist = hole.S * 31 * (tall ? 1.35 : 1); out.shift = tall ? 0 : 0.13; out.lift = 0;
    } else {
      const b = bodies[i - 1];
      out.target.copy(b.pos);
      // at the Sun, stand where Mercury falls outside the frame
      yaw = i === 1 ? Math.atan2(-bodies[1].pos.z, bodies[1].pos.x) : Math.atan2(-b.pos.x, -b.pos.z) + b.view.phase * D2R;
      elev = b.view.elev; dist = b.r * b.view.dist * (tall ? fit : 1.12); out.shift = tall ? 0 : 0.165; out.lift = 0;
      if (focus.m && focus.k > 0 && focus.m.planet === b) {
        const k = focus.k; out.target.lerp(focus.m.pos, k);
        dist = Math.exp(THREE.MathUtils.lerp(Math.log(dist), Math.log(Math.max(focus.m.r * (focus.m.close || 7.5), 0.16) * (tall ? 1.3 : 1)), k)); out.shift *= 1 - k * 0.45;
      }
    }
    if (tall) out.lift = 0.15;
    yaw += user.yaw; elev = THREE.MathUtils.clamp(elev * D2R + user.pitch, -1.5, 1.55); dist *= user.zoom;
    out.pos.set(Math.sin(yaw) * Math.cos(elev), Math.sin(elev), Math.cos(yaw) * Math.cos(elev)).multiplyScalar(dist).add(out.target);
    return out;
  }
  const A = { pos: new V3(), target: new V3() }, B = { pos: new V3(), target: new V3() }, C = { pos: new V3(), target: new V3(), up: new V3(0, 1, 0) }, look = new V3();
  const lerp = THREE.MathUtils.lerp, neutral = { yaw: 0, pitch: 0, zoom: 1 };

  /** Glide from one view to another: ease off slowly near A, cross the gap at speed, settle gently at B.
   *  Speed grows with distance from either end, so neither planet is ever left or reached with a jolt. */
  const spread = l => l / (1 - Math.exp(-l)), curve = (x, l) => (Math.exp(l * x) - 1) / (Math.exp(l) - 1);
  function travel(A, B, u, out) {
    const span = A.pos.distanceTo(B.pos), la = Math.log(1 + span / A.pos.distanceTo(A.target)) * 1.15 + 0.01, lb = Math.log(1 + span / B.pos.distanceTo(B.target)) * 1.15 + 0.01, m = spread(la) / (spread(la) + spread(lb));
    const s = u < m ? 0.5 * curve(u / m, la) : 1 - 0.5 * curve((1 - u) / (1 - m), lb);
    // rise over the middle of the trip, and higher if the straight line would pass close to the Sun
    tmp.subVectors(B.pos, A.pos); const t = THREE.MathUtils.clamp(-A.pos.dot(tmp) / Math.max(tmp.lengthSq(), 1e-6), 0, 1), miss = tmp2.copy(A.pos).addScaledVector(tmp, t).length();
    out.pos.lerpVectors(A.pos, B.pos, s); out.pos.y += Math.sin(Math.PI * s) * (span * 0.1 + Math.max(0, 36 - miss) * 1.3);
    // turn between the two view directions while still slow, so the view never whips round
    const k = THREE.MathUtils.smootherstep(u, 0.08, 0.86);
    tmp.subVectors(A.target, A.pos).normalize(); tmp2.subVectors(B.target, out.pos); const reach = tmp2.length(); tmp2.normalize();
    turnA.setFromRotationMatrix(M4.lookAt(zero, tmp, UP)); turnB.setFromRotationMatrix(M4.lookAt(zero, tmp2, UP));
    tmp.set(0, 0, -1).applyQuaternion(turnA.slerp(turnB, k)); out.target.copy(out.pos).addScaledVector(tmp, lerp(A.pos.distanceTo(A.target), reach, k));
    out.shift = lerp(A.shift, B.shift, k); out.lift = lerp(A.lift, B.lift, k);
    return out;
  }
  const turnA = new THREE.Quaternion(), turnB = new THREE.Quaternion(), M4 = new THREE.Matrix4(), zero = new V3(), view = { pos: new V3(), target: new V3(), shift: 0, lift: 0 }, trip = { on: false, u: 0, from: { pos: new V3(), target: new V3(), up: new V3(0, 1, 0), shift: 0, lift: 0 } };
  /** Remember the current view: from now on trip.u (0 to 1) carries the camera from here to wherever the page is. */
  function depart() { trip.from.up.copy(camera.up); trip.from.pos.copy(view.pos); trip.from.target.copy(view.target); trip.from.shift = view.shift; trip.from.lift = view.lift; trip.on = true; trip.u = 0; focus.k = 0; }

  /** Fly beside a comet: the view turns, tilts and zooms with the user, on the side where both its lit face and its tails show. */
  const beside = (c, user) => (k, out) => {
    const tall = H > W, yaw = Math.atan2(c.away.x, c.away.z) + 2.0 + user.yaw, elev = THREE.MathUtils.clamp(0.2 + user.pitch, -1.45, 1.45), d = Math.max(0.3, 1.15 * user.zoom ** 2.4) * (tall ? 1.4 : 1);
    out.pos.set(Math.sin(yaw) * Math.cos(elev), Math.sin(elev), Math.cos(yaw) * Math.cos(elev)).multiplyScalar(d).add(c.pos); out.target.copy(c.pos).addScaledVector(c.away, d * 0.16); out.shift = tall ? 0 : -0.06; out.lift = tall ? 0.14 : 0; return out;
  };
  /** Start a flight home from far outside, for the end of the journey through the galaxy. */
  function arrive() { depart(); trip.from.target.set(0, 0, 0); trip.from.pos.set(520, 640, 1180); trip.from.shift = trip.from.lift = 0; }

  /** During a film, dragging swings the camera round whatever it is looking at. */
  function lookAround(v) {
    const { yaw, pitch } = film.turn; if (Math.abs(yaw) + Math.abs(pitch) < 1e-4) return;
    tmp.subVectors(v.pos, v.target); const d = tmp.length(), e = THREE.MathUtils.clamp(Math.asin(tmp.y / d) + pitch, -1.45, 1.45), y = Math.atan2(tmp.x, tmp.z) + yaw;
    v.pos.set(Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e)).multiplyScalar(d).add(v.target);
  }
  function updateCamera(stop, s, user) {
    at = stop + s; comets.update(now, camera, dpr * scale, at < STOP.all + 0.6 && !film.clear, film.comet);
    if (film.clear !== cleared) { cleared = film.clear; bodies.forEach(b => { if (b.parent || b.id === 'earth') b.system?.show?.(!cleared); else { b.mesh.visible = !cleared || b.id === 'sun'; if (b.group) b.group.visible = !cleared; if (b.shell) b.shell.visible = !cleared; b.system?.show?.(!cleared); } }); }
    pose(stop, user, A);
    C.rush = 0; C.up.copy(UP); if (film.shot) { film.shot(film.k, C); lookAround(C); } else if (s > 0) travel(A, pose(stop + 1, neutral, B), s, C); else { C.pos.copy(A.pos); C.target.copy(A.target); C.shift = A.shift; C.lift = A.lift; }
    let pace = Math.sin(Math.PI * s) * Math.min(1, A.pos.distanceTo(C.pos) / 40);
    if (trip.on) { travel(trip.from, C, trip.u, view); pace = Math.sin(Math.PI * trip.u); } else { view.pos.copy(C.pos); view.target.copy(C.target); view.shift = C.shift; view.lift = C.lift; }
    camera.position.copy(view.pos); look.copy(view.target); A.shift = view.shift; A.lift = view.lift;
    const sd = camera.position.length(), keep = SUN.r * (film.shot ? 1.08 : 1.7); if (sd < keep) camera.position.multiplyScalar(keep / Math.max(sd, 0.01)); // never fly through the Sun
    camera.fov = 36 + 9 * pace * pace + 17 * C.rush * C.rush;                        // the view widens a little at speed
    const gap = camera.position.distanceTo(look);
    camera.aspect = W / H; camera.near = Math.max(focus.k > 0.02 || film.shot || trip.on ? 0.004 : 0.1, gap * 0.02);
    camera.setViewOffset(W, H, -A.shift * W, A.lift * H, W, H); if (trip.on) camera.up.lerpVectors(trip.from.up, C.up, THREE.MathUtils.smootherstep(trip.u, 0, 1)).normalize(); else camera.up.copy(C.up); camera.lookAt(look); camera.updateMatrixWorld();

    bloom.strength = lerp(0.34, 0.25, THREE.MathUtils.clamp(at - STOP.all, 0, 1));
    galaxy.update(warp.on ? warp.u : THREE.MathUtils.clamp(at - STOP.all, 0, 1), dpr * scale, W / H, shared.uTime.value, film.turn); heavens.dim.value = 1 - 0.74 * sheet.amount.value - 0.62 * fields.state.fieldAmt; heavens.group.position.copy(camera.position);
    stars.position.copy(camera.position); sun.update(spun, camera, film.sun ? 1 : at, dpr * scale); hole.update(camera, at);
    const near = Math.abs(at - 4) < 1; station.update(near && !film.craft); hubble.update(near || film.craft, film.craft); voyager.update(film.probe, now, W / H); fields.update(dpr * scale, (2 * Math.tan((camera.fov * D2R) / 2)) / Math.max(1, target.height), home); sheet.update(); sats?.update(spun, dpr * scale, near); home.mat.uniforms.uStorm.value = fields.state.storm;
    // the lens flare follows the Sun on screen and fades as a planet or moon covers it
    tmp.set(0, 0, 0).project(camera); let seen = 0;
    if (tmp.z < 1 && Math.abs(tmp.x) < 1.25 && Math.abs(tmp.y) < 1.25 && at < STOP.all - 0.5) {
      const edge = Math.min(1, (1.25 - Math.max(Math.abs(tmp.x), Math.abs(tmp.y))) * 4), sx = tmp.x * 0.5 + 0.5, sy = tmp.y * 0.5 + 0.5;
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4, r = SUN.r * 0.95 * Math.sqrt(k / 9); tmp2.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(Math.cos(a) * r).addScaledVector(tmp.setFromMatrixColumn(camera.matrixWorld, 1), Math.sin(a) * r).sub(camera.position);
        const L = tmp2.length(); tmp2.divideScalar(L);
        if (!bodies.some((b, j) => j && (tmp.subVectors(b.pos, camera.position), tmp.dot(tmp2) > 0 && tmp.dot(tmp2) < L && tmp.lengthSq() - tmp.dot(tmp2) ** 2 < b.r * b.r))) seen += edge / 9;
      }
      finalU.uSun.value.x = sx; finalU.uSun.value.y = sy;
    }
    const want = seen * (at < 0.5 ? 0.4 : Math.min(1, Math.abs(at - 1) * 0.9)); finalU.uSun.value.z += (want - finalU.uSun.value.z) * 0.12;
    space.update(now, epoch, camera, at, (2 * Math.tan((camera.fov * D2R) / 2)) / Math.max(1, target.height), dpr * scale);
    orbitO.value = film.clear ? 0 : film.craft || film.probe ? Math.max(0.045, voyager.amount.value * 0.5) : at > STOP.all ? Math.max(0, 1 - (at - STOP.all) * 3) : Math.max(1 - Math.min(at, 1), Math.max(0, at - STOP.last), 0.16);
  }

  // Full 8K maps for the planet you stop at, decoded off the main thread, and only where the GPU keeps up.
  let sharp = [], want = -1;
  async function sharpen(i) {
    if (shared.uSplit.value > 0.9) i = 0;                    // the plain picture keeps the small maps
    if (i === want) return;
    want = i;
    for (const s of sharp) { maps[s.name].value = s.low; s.tex.dispose(); } sharp = [];
    const list = bodies[i - 1]?.hi;
    if (coarse || !list || shared.uSplit.value > 0.9 || fps < 50 || renderer.capabilities.maxTextureSize < 8192) return;
    for (const name of list) {
      if (want !== i) return;
      const tex = await gently(`maps/${name}-8k.webp`, !LINEAR.includes(name)); if (!tex) continue;
      if (want !== i) { tex.dispose(); return; }
      sharp.push({ name, tex, low: maps[name].value }); maps[name].value = tex; await nextFrame();
    }
  }

  // Picking and labels --------------------------------------------------------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  /** Screen position of a point, or null when it is behind the camera or hidden by `cover`. k = pixels per unit there. */
  function project(pos, cover) {
    tmp.copy(pos).project(camera);
    if (tmp.z > 1 || Math.abs(tmp.x) > 1 || Math.abs(tmp.y) > 1) return null;
    if (cover) {
      tmp2.subVectors(pos, camera.position); const L = tmp2.length(); tmp2.divideScalar(L); look.subVectors(cover.pos, camera.position);
      const t = look.dot(tmp2); if (t < L && look.lengthSq() - t * t < cover.r * cover.r) return null;
    }
    return { x: (tmp.x * 0.5 + 0.5) * W, y: (0.5 - tmp.y * 0.5) * H, k: H / (2 * Math.tan((camera.fov * D2R) / 2) * camera.position.distanceTo(pos)) };
  }
  /** What is under the pointer: { body } or { moon } or { comet }, nearest first. Small moons get a generous target. */
  function pick(x, y, slack = 9) {
    if (at > STOP.all + 0.3) return null;
    const i = Math.round(at), here = i >= 2 && i <= STOP.last ? bodies[i - 1] : null;
    let best = null, dist = 1e9;
    here?.system?.locate();
    for (const m of [...(here?.moons || []), ...(here?.id === 'earth' ? [station.m, hubble.m] : [])]) {
      const p = project(m.pos, here); if (!p) continue;
      const d = Math.hypot(p.x - x, p.y - y) - Math.max(slack, m.r * p.k); if (d < 0 && d < dist) { dist = d; best = { moon: m }; }
    }
    if (best) return best;
    ray.setFromCamera(ndc.set((x / W) * 2 - 1, 1 - (y / H) * 2), camera);
    if (at > STOP.all + 0.9) return hole.hit(ray.ray) ? { hole: true } : null;
    const hit = ray.intersectObjects(bodies.map(b => b.mesh), false)[0];
    if (hit) return { body: bodies.findIndex(b => b.mesh === hit.object), point: hit.point };
    for (const c of comets.list) { const p = c.act > 0.05 && project(c.pos); if (p && Math.hypot(p.x - x, p.y - y) < slack + 12) return { comet: c }; }
    return null;
  }
  const spotDir = s => { const a = s.lat * D2R, l = (s.lon / 360 + 0.5) * Math.PI * 2; return tmp.set(-Math.cos(l) * Math.cos(a), Math.sin(a), Math.sin(l) * Math.cos(a)); };
  /** Where a landmark is on screen, or null when it has turned away. */
  function spotAt(b, s) {
    const p = spotDir(s).applyMatrix4(b.mesh.matrixWorld).clone(), n = p.clone().sub(b.pos).normalize();
    return n.dot(tmp2.subVectors(camera.position, p).normalize()) > 0.22 ? project(p) : null;
  }
  /** How many days of spin bring a landmark round to face the camera on the daylight side. */
  function spinTo(b, s) {
    const n = spotDir(s).applyMatrix4(b.mesh.matrixWorld).sub(b.pos), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    const cam = Math.atan2(camera.position.x - b.pos.x, camera.position.z - b.pos.z), day = Math.atan2(-b.pos.x, -b.pos.z);
    return (wrap(cam + THREE.MathUtils.clamp(wrap(day - cam), -0.25, 0.25) - Math.atan2(n.x, n.z)) / (Math.PI * 2)) * b.day;
  }

  function render(dt, rate = 1) {
    shared.uTime.value += dt * rate; adapt(dt);
    renderer.setRenderTarget(target);
    if (galaxy.cover < 1) renderer.render(scene, camera); else renderer.clear();
    if (galaxy.cover > 0) { renderer.autoClear = false; renderer.render(galaxy.scene, galaxy.camera); renderer.autoClear = true; }
    renderer.setRenderTarget(flat); renderer.render(copy, postCam);
    bloom.render(renderer, null, flat, dt, false);
    renderer.setRenderTarget(null); renderer.render(post, postCam);
  }
  // the largest nebula pictures arrive quietly once everything else is running
  if (!coarse && renderer.capabilities.maxTextureSize >= 4096) setTimeout(async () => { for (const n of NEBULA_NAMES) { const t = await gently(`sky/${n}-l.webp`, true); if (t) heavens.sharpen(n, t); await nextFrame(); } }, 4000);
  resize();
  // build every shader now, side by side on the graphics driver's own threads, so that nothing stutters later
  step('everything'); renderer.setRenderTarget(target); await Promise.race([Promise.all([renderer.compileAsync(scene, camera), renderer.compileAsync(galaxy.scene, galaxy.camera)]).catch(() => {}), new Promise(r => setTimeout(r, 12000))]); renderer.setRenderTarget(null);
  // Graphics cards finish building a shader only when it is first drawn. So draw every hidden thing once now, in a tiny picture nobody sees,
  // instead of making the first visit to a place freeze.
  {
    const tiny = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 4 }), hidden = []; hole.warm();
    for (const world of [scene, galaxy.scene]) world.traverse(o => { if (!o.visible || o.frustumCulled) { hidden.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } });
    const parts = []; scene.traverse(o => { if (o.isMesh || o.isPoints || o.isLine) parts.push(o); }); renderer.setRenderTarget(tiny); camera.position.set(0, 30, 160); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); scene.updateMatrixWorld();
    // a few at a time, so the loading bar keeps moving
    const show = parts.map(o => o.layers.mask); parts.forEach(o => o.layers.set(5)); camera.layers.set(1);
    for (let k = 0; k < parts.length; k += 24) { const some = parts.slice(k, k + 24); some.forEach(o => o.layers.set(1)); renderer.render(scene, camera); some.forEach(o => o.layers.set(5)); await nextFrame(); }
    parts.forEach((o, k) => { o.layers.mask = show[k]; }); camera.layers.set(0); renderer.render(galaxy.scene, galaxy.camera); renderer.setRenderTarget(null); tiny.dispose();
    for (const [o, v, c] of hidden) { o.visible = v; o.frustumCulled = c; }
  }
  const gl = renderer.getContext(), named = gl.getExtension('WEBGL_debug_renderer_info'), raw = String(gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const gpu = { name: (raw.match(/ANGLE \([^,]+, (.+?)(?: \(0x| Direct3D| OpenGL|, )/)?.[1] || raw).trim(), software: /swiftshader|llvmpipe|basic render|software/i.test(raw) };
  return { gpu, sheet: sheet.amount, comets: comets.list, beside, arrive, warp, now: () => now, bodies, camera, renderer, shared, focus, trip, depart, span: i => trip.from.pos.distanceTo(pose(i, neutral, B).pos), fields: fields.state, layerAt: fields.layerAt, film, station: station.m, hubble, voyager, sats: () => sats, fade: finalU.uFade, resize, updateBodies, updateCamera, flare: p => sun.flare(p), erupt: p => sun.erupt(p), feed: news => hole.feed(news), pick, project, spotAt, spinTo, render, sharpen,
    stats: () => ({ fps: Math.round(fps), w: target.width, h: target.height, outW: Math.round(W * dpr), outH: Math.round(H * dpr), sharp: sharp.map(s => s.name) }) };
}
