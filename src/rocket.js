import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { box, createCraft, tube } from './craft.js';

const V3 = THREE.Vector3, N = 24;

/** A soft ribbon through 24 points that always faces the camera. uv.x runs along it, uv.y across. */
function ribbon(scene, uniforms, fragmentShader, options) {
  const points = Array.from({ length: N }, () => new V3());
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, N - 1, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...uniforms, uP: { value: points }, uW: { value: new THREE.Vector2(0.01, 0.03) } },
    vertexShader: `uniform vec3 uP[${N}];uniform vec2 uW;varying vec2 vUv;void main(){vUv=uv;int a=int(uv.x*${N - 1}.+.5);vec3 c=uP[a],t=normalize(uP[min(a+1,${N - 1})]-uP[max(a-1,0)]+1e-7),s=cross(t,normalize(cameraPosition-c));
      s/=max(length(s),.05);gl_Position=projectionMatrix*viewMatrix*vec4(c+s*(uv.y-.5)*2.*mix(uW.x,uW.y,pow(uv.x,.6)),1.);}`,
    fragmentShader, ...options
  }));
  mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);
  return { mesh, points, width: mesh.material.uniforms.uW.value };
}

/** Rocket exhaust: a white-hot core with shock diamonds, a torn, flickering edge, and a glow round the nozzle. */
export function createFlame(scene, shared, hot, cool) {
  const U = { uTime: shared.uTime, uPow: { value: 0 }, uSeed: { value: Math.random() * 50 }, uHot: { value: new V3(...hot) }, uCool: { value: new V3(...cool) }, uSize: { value: 0.02 }, uAt: { value: new V3() } };
  const r = ribbon(scene, U, `${NOISE}varying vec2 vUv;uniform float uTime,uPow,uSeed;uniform vec3 uHot,uCool;void main(){
    float x=vUv.x,y=(vUv.y-.5)*2.,n=fbm(vec3(x*6.-uTime*7.,y*2.,uSeed+uTime*.8),5),n2=fbm(vec3(x*17.-uTime*15.,y*4.6,uSeed*3.),4);
    float edge=abs(y)*mix(1.9,1.25,x)+(n-.5)*1.5*sqrt(x)+(n2-.5)*.7*sqrt(x),body=smoothstep(1.,.15,edge)*exp(-x*3.1)*smoothstep(1.,.6,x)*(.45+.9*n2);
    float core=exp(-y*y*mix(30.,12.,x))*exp(-x*5.),shock=pow(.5+.5*cos(x*95.),5.)*exp(-y*y*46.)*exp(-x*9.);
    gl_FragColor=vec4((uCool*body*1.7+uHot*(core*2.1+shock*1.4))*uPow*smoothstep(0.,.012,x)*(.92+.16*vn(vec3(uTime*31.,uSeed,0.))),1.);}`, { blending: THREE.AdditiveBlending });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: 'uniform vec3 uAt;uniform float uSize;varying vec2 vUv;void main(){vUv=uv*2.-1.;vec4 v=viewMatrix*vec4(uAt,1.);v.xy+=position.xy*uSize;gl_Position=projectionMatrix*v;}',
    fragmentShader: 'varying vec2 vUv;uniform float uPow;uniform vec3 uHot,uCool;void main(){float r=length(vUv);gl_FragColor=vec4((uHot*exp(-r*11.)*1.3+uCool*exp(-r*4.2)*.32)*uPow*smoothstep(1.,.5,r),1.);}' }));
  glow.frustumCulled = false; glow.visible = false; r.mesh.renderOrder = glow.renderOrder = 6; scene.add(glow);
  return {
    /** Fire from `at` along `way`. All sizes are in world units; power 0 is off. */
    fire(at, way, length, wide, power) {
      r.mesh.visible = glow.visible = power > 0.003; if (power <= 0.003) return;
      r.points.forEach((p, i) => p.copy(at).addScaledVector(way, (i / (N - 1)) * length)); r.width.set(wide, wide * 3.4); U.uPow.value = power; U.uSize.value = wide * 9; U.uAt.value.copy(at).addScaledVector(way, wide * 0.8);
    }
  };
}

/** The path just flown, as a thread of light behind the craft. */
export function createTrail(scene, shared, colour) {
  const U = { uTime: shared.uTime, uAmt: { value: 0 }, uCol: { value: new V3(...colour) } }, r = ribbon(scene, U, 'varying vec2 vUv;uniform float uAmt,uTime;uniform vec3 uCol;void main(){float y=(vUv.y-.5)*2.,x=vUv.x;y*=y;gl_FragColor=vec4(uCol*(exp(-y*26.)*1.3+exp(-y*4.)*(1.-y)*.28)*pow(1.-x,1.6)*smoothstep(0.,.05,x)*uAmt,1.);}', { blending: THREE.AdditiveBlending });
  return { draw(at, amount, width) { r.mesh.visible = true; U.uAmt.value = amount; r.width.set(width, width * 0.35); r.points.forEach((p, i) => p.copy(at(i))); }, hide() { r.mesh.visible = false; } };
}

/** Stars drawn out into streaks around the camera while the rocket burns. */
export function createStreaks(scene, count) {
  const rnd = new Float32Array(count * 6), tip = new Float32Array(count * 2), U = { uDir: { value: new V3(0, 0, 1) }, uMove: { value: new V3() }, uAmt: { value: 0 } };
  for (let i = 0; i < count; i++) { for (let k = 0; k < 3; k++) rnd[i * 6 + k] = rnd[i * 6 + 3 + k] = Math.random(); tip[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(rnd, 3)); g.setAttribute('tip', new THREE.BufferAttribute(tip, 1));
  const mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: `attribute float tip;uniform vec3 uDir,uMove;uniform float uAmt;varying float vA;void main(){vec3 q=fract(position-uMove)*2.-1.,p=q*1.3;float off=length(p-uDir*dot(p,uDir)),rim=max(max(abs(q.x),abs(q.y)),abs(q.z));
      vA=uAmt*uAmt*smoothstep(1.,.6,rim)*smoothstep(.07,.3,off)*(1.-tip)*(.15+.85*pow(fract(position.x*57.),2.));gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p+uDir*tip*(.02+.5*uAmt),1.);}`,
    fragmentShader: 'varying float vA;void main(){gl_FragColor=vec4(vec3(.72,.84,1.)*vA*.9,1.);}' }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; scene.add(mesh); let last = 0;
  return { set(dir, amount, time) { const dt = Math.min(0.05, Math.max(0, time - last)); last = time; mesh.visible = amount > 0.01; U.uAmt.value = amount; if (!mesh.visible) return; U.uDir.value.copy(dir); U.uMove.value.addScaledVector(dir, dt * 1.15 * amount); for (const k of 'xyz') U.uMove.value[k] %= 1; } };
}

const ball = (x, y, z, r, sx, sy, sz) => new THREE.SphereGeometry(r, 56, 36).scale(sx, sy, sz).translate(x, y, z);
const slab = (pts, thick) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: thick, bevelEnabled: false });
const shell = (r, z0, z1, from, sweep) => new THREE.CylinderGeometry(r, r, z1 - z0, 40, 1, true, from, sweep).rotateX(Math.PI / 2).translate(0, 0, (z0 + z1) / 2);
const cone = (rows, x = 0) => new THREE.LatheGeometry(rows.map(p => new THREE.Vector2(...p)), 72).rotateX(Math.PI / 2).translate(x, 0, 0);

// Sizes are real: one unit is 6.6 m, as for Hubble. The orbiter is 37 m long, its orange tank 47 m, each booster 45 m.
function orbiter() {
  const p = [], R = 0.39, wing = [[0.3, 1.35], [0.62, 0.15], [1.8, -1.42], [1.8, -1.86], [0.3, -2.05]], both = f => [1, -1].forEach(f);
  p.push([shell(R, -2.2, -1.62, 0, Math.PI * 2), 8], [shell(R, 1.24, 1.62, 0, Math.PI * 2), 8], [shell(R, -1.62, 1.24, -Math.PI / 2, Math.PI), 8], [shell(R - 0.012, -1.62, 1.24, -Math.PI / 2, Math.PI), 4]);
  p.push([shell(R, -1.62, 1.24, Math.PI / 2, Math.PI / 2), 8, 4], [shell(R, -1.62, 1.24, Math.PI, Math.PI / 2), 8, 5], [shell(R - 0.01, -1.62, 1.24, Math.PI / 2, Math.PI / 2), 3, 4], [shell(R - 0.01, -1.62, 1.24, Math.PI, Math.PI / 2), 3, 5]);
  p.push([new THREE.CircleGeometry(R - 0.005, 64).translate(0, 0, -1.62), 4], [new THREE.CircleGeometry(R - 0.005, 64).translate(0, 0, 1.24), 4], [new THREE.CircleGeometry(R, 64).translate(0, 0, -2.2), 9]);
  p.push([ball(0, -0.02, 1.6, R, 1, 0.94, 3.05), 8], [ball(0, 0.15, 1.62, 0.27, 1, 1, 1.75), 8], [ball(0, -0.055, 2.52, 0.165, 1.02, 0.95, 1.75), 9], [box(0, -0.335, -0.3, 0.375, 0.06, 1.92), 9]);
  for (const [x, s] of [[0.055, 0.16], [-0.055, 0.16], [0.155, 0.5], [-0.155, -0.5]]) p.push([box(0, 0, 0, 0.044, 0.028, 0.006).rotateX(-0.72).rotateY(s * (x < 0 && s > 0 ? -1 : 1)).translate(x, 0.315 - Math.abs(x) * 0.28, 1.985 - Math.abs(x) * 0.55), 5]);
  both(s => {
    const w = wing.map(([x, z]) => [x * s, z]); p.push([slab(w, 0.05).rotateX(Math.PI / 2).translate(0, -0.25, 0), 8], [slab(w, 0.03).rotateX(Math.PI / 2).translate(0, -0.3, 0), 9]);
    p.push([tube(0, 0, 0, 0.032, 0.99, 1, { seg: 20 }).rotateY(-0.646 * s).translate(1.21 * s, -0.29, -0.635), 9], [ball(0.25 * s, 0.3, -2.02, 0.165, 1, 1, 2.6), 8], [tube(0.25 * s, 0.32, -2.5, 0.085, 0.06, 1, { r2: 0.045, open: true }), 0]);
  });
  p.push([slab([[-1.35, 0.36], [-2.05, 1.5], [-2.5, 1.5], [-2.3, 0.36]], 0.055).rotateY(-Math.PI / 2).translate(0.0275, 0, 0), 8]);
  for (const [x, y] of [[0, 0.17], [0.19, -0.12], [-0.19, -0.12]]) p.push([tube(x, y, -2.36, 0.165, 0.17, 1, { r2: 0.075, open: true }), 0], [new THREE.CircleGeometry(0.1, 32).translate(x, y, -2.28), 5]);
  return { pieces: p, solids: [[0, 0, -0.3, 0.38, 0.38, 1.9, 8, 1], [0, -0.28, -1.35, 1.15, 0.03, 0.55, 8], [0, 0.95, -2.0, 0.027, 0.5, 0.35, 8], [0, 0, 2.0, 0.24, 0.24, 0.5, 8, 1]] };
}
function boosters() {
  const p = [[tube(0, 0, -0.35, 0.636, 2.6, 1, { open: true, seg: 128 }), 10], [cone([[0.636, 2.25], [0.61, 2.6], [0.5, 2.98], [0.33, 3.28], [0.14, 3.48], [0.03, 3.56], [0, 3.66]]), 10], [ball(0, 0, -2.95, 0.636, 1, 1, 0.62), 10]];
  for (let k = 0; k < 40; k++) p.push([box(0.638, 0, 1.55, 0.006, 0.022, 0.42).rotateZ((k / 40) * Math.PI * 2), 10]);
  p.push([tube(0.42, 0.5, -0.3, 0.032, 2.5, 1, { seg: 16 }), 10], [box(0, 0.72, 1.35, 0.1, 0.12, 0.02), 0], [box(0.22, 0.72, -2.7, 0.03, 0.14, 0.03), 0], [box(-0.22, 0.72, -2.7, 0.03, 0.14, 0.03), 0]);
  for (const s of [1, -1]) {
    const x = 0.955 * s; p.push([tube(x, 0, -0.35, 0.28, 2.75, 1, { open: true, seg: 96 }), 8, 3], [cone([[0.28, 2.4], [0.24, 2.6], [0.12, 2.92], [0.05, 3.06], [0, 3.1]], x), 8, 3], [tube(x, 0, -3.3, 0.4, 0.2, 1, { r2: 0.28, open: true }), 8, 3], [tube(x, 0, -3.56, 0.29, 0.1, 1, { r2: 0.16, open: true }), 0, 3], [new THREE.CircleGeometry(0.28, 48).translate(x, 0, -3.4), 5, 3]);
    for (const z of [-2.4, -1.1, 0.2, 1.5, 2.2]) p.push([tube(x, 0, z, 0.287, 0.022, 1, { open: true }), z > 2 ? 9 : 3, 3]);
  }
  return { pieces: p, solids: [[0, 0, -0.1, 0.63, 0.63, 2.9, 10, 1], [0.955, 0, -0.3, 0.28, 0.28, 2.9, 8, 1], [-0.955, 0, -0.3, 0.28, 0.28, 2.9, 8, 1]] };
}

/** Space shuttle Discovery, with its tank, two boosters, flames and smoke. `path(u, out)` places it at moment u (0 to 1) of the climb. */
export function createShuttle(scene, tools, unit) {
  const { shared, earth } = tools, ship = createCraft(scene, { ...tools, ...orbiter(), size: unit }), stack = createCraft(scene, { ...tools, ...boosters(), size: unit });
  const left = createFlame(scene, shared, [1, 0.86, 0.6], [1, 0.36, 0.07]), right = createFlame(scene, shared, [1, 0.86, 0.6], [1, 0.36, 0.07]), main = createFlame(scene, shared, [0.72, 0.84, 1], [0.24, 0.4, 1]);
  const U = { uTime: shared.uTime, uAmt: { value: 0 }, uSun: { value: 1 } }, smoke = ribbon(scene, U, `${NOISE}varying vec2 vUv;uniform float uTime,uAmt,uSun;void main(){
    float x=vUv.x,y=(vUv.y-.5)*2.,q=x*26.+uTime*.35,n=fbm(vec3(q,y*2.4,3.),6),n2=fbm(vec3(q*2.7,y*6.,9.),5),e=abs(y)+(n-.5)*1.25+(n2-.5)*.45,a=smoothstep(.72,.28,e)*smoothstep(.0,.05,x)*smoothstep(1.,.45,x);
    float lit=clamp(.62+(n-.5)*1.5+(n2-.5)*.8-y*.32,.12,1.2);gl_FragColor=vec4(vec3(.95,.92,.9)*lit*uSun+vec3(1.,.42,.1)*exp(-x*22.)*1.6,a*uAmt*.9);}`);
  smoke.mesh.renderOrder = 5;
  const X = new V3(), back = new V3(), at = new V3(), tail = new V3(), f = { pos: ship.pos, Y: new V3(), Z: new V3(), up: new V3() }, sun = new V3();
  const ramp = THREE.MathUtils.smoothstep;
  return {
    ship, frame: f, scaleAt: u => 0.3 + 0.7 * u,
    hide() { ship.mesh.visible = stack.mesh.visible = smoke.mesh.visible = false; for (const x of [left, right, main]) x.fire(at, back, 0, 0, 0); },
    update(path, u, thrust, doors) {
      const s = unit * this.scaleAt(u); path(u, f); X.crossVectors(f.Y, f.Z); ship.mesh.visible = true; ship.open.value = doors; ship.mesh.scale.setScalar(s); ship.set(X, f.Y, f.Z); back.copy(f.Z).negate();
      // the boosters peel off first, then the empty tank falls behind
      const peel = ramp(u, 0.5, 0.74), drop = ramp(u, 0.7, 1); stack.mesh.visible = drop < 0.98; stack.mesh.scale.setScalar(s); stack.away.set(peel * 5.5, 0, -peel * 9, peel < 0.98 ? 1 : 0);
      for (const [k, side] of [[1, 1], [2, -1]]) stack.solids[k].set(side * (0.955 + (peel < 0.98 ? stack.away.x : 99)), 0, -0.3 + stack.away.z, 8);   // so their shadows leave with them
      stack.pos.copy(f.pos).addScaledVector(f.Y, (-1.2 - 9 * drop * drop) * s).addScaledVector(f.Z, (0.6 - 13 * drop * drop) * s); stack.set(X, f.Y, f.Z);
      const burn = thrust * (1 - ramp(u, 0.44, 0.52)), cruise = thrust * (1 - ramp(u, 0.66, 0.74));
      [[left, 1], [right, -1]].forEach(([fl, k]) => fl.fire(at.copy(stack.pos).addScaledVector(X, 0.955 * k * s).addScaledVector(f.Z, -3.6 * s), back, (4.2 + 5.5 * ramp(u, 0.05, 0.4)) * s, 0.3 * s, burn));
      main.fire(at.copy(f.pos).addScaledVector(f.Z, -2.5 * s), back, 3.4 * s, 0.24 * s, cruise * 0.8);
      const trail = burn * 0.95; smoke.mesh.visible = trail > 0.01; if (!smoke.mesh.visible) return;
      U.uAmt.value = trail; U.uSun.value = THREE.MathUtils.clamp(sun.copy(f.pos).normalize().negate().dot(f.up) * 1.4 + 0.35, 0.06, 1); smoke.width.set(0.75 * s, 2.7 * s);
      tail.copy(f.pos).addScaledVector(f.Y, -1.2 * s).addScaledVector(f.Z, -5.2 * s); const g = { pos: at, Y: new V3(), Z: new V3(), up: new V3() };
      smoke.points.forEach((p, i) => { path(Math.max(0, u - i * 0.03), g); p.copy(g.pos).sub(f.pos).add(tail).addScaledVector(f.Z, -i * 0.75 * s).addScaledVector(f.up, -Math.max(0, i * 0.03 - u) * earth.r * 0.3); });
    }
  };
}
