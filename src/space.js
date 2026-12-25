import * as THREE from 'three';
import { PLANETS, STOP } from './bodies.js';
import { SQUEEZE_GLSL } from './physics.js';
import { rockGeometry, rockMaterial } from './rocks.js';

const V3 = THREE.Vector3, D2R = Math.PI / 180;

// Asteroids and Kuiper belt objects. Each rock has its own ellipse, tilt and year, and the GPU solves
// Kepler's equation for all of them every frame, so inner rocks really do overtake outer ones.
const ORBITERS = /* glsl */`
attribute vec4 oA;attribute vec4 oB;                 // AU, e, incl, node | perihelion, mean anomaly, speed, size
uniform float uDays,uMin;varying vec3 vN,vL;varying float vS;
${SQUEEZE_GLSL}
void main(){
  float M=oB.y+uDays*oB.z,E=M;for(int i=0;i<4;i++)E-=(E-oA.y*sin(E)-M)/(1.-oA.y*cos(E));
  float nu=2.*atan(sqrt(1.+oA.y)*sin(E*.5),sqrt(1.-oA.y)*cos(E*.5)),r=oA.x*(1.-oA.y*cos(E)),u=nu+oB.x;
  float cu=cos(u),su=sin(u),cn=cos(oA.w),sn=sin(oA.w),ci=cos(oA.z);
  vec3 c=vec3(cn*cu-sn*su*ci,su*sin(oA.z),-(sn*cu+cn*su*ci))*squeeze(r);
  float a=oB.y*9.+uDays*(.4+fract(oB.y*7.)*1.2),s=sin(a),k=cos(a);vec3 p=position,n=normal;
  p=vec3(k*p.x+s*p.z,p.y,-s*p.x+k*p.z);n=vec3(k*n.x+s*n.z,n.y,-s*n.x+k*n.z);
  p=vec3(p.x,k*p.y-s*p.z,s*p.y+k*p.z);n=vec3(n.x,k*n.y-s*n.z,s*n.y+k*n.z);
  float far=length((viewMatrix*vec4(c,1.)).xyz);
  vec3 w=c+p*max(oB.w,far*uMin);                     // never thinner than about a pixel
  vN=n;vL=normalize(-c);vS=fract(oB.y*3.7);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;

// The same orbits drawn as single points: far cheaper, so there can be many more.
const DUST = ORBITERS.replace('uniform float uDays,uMin;', 'uniform float uDays,uMin,uPx;').replace(/float a=oB\.y\*9\.[\s\S]*$/, `
  vec4 v=viewMatrix*vec4(c,1.);vS=fract(oB.y*3.7);vN=vec3(.35+1.3*pow(fract(oB.y*13.1),5.));vL=vec3(0.);
  gl_Position=projectionMatrix*v;gl_PointSize=uPx*clamp(26./-v.z,.85,2.1);}`);
function dust(count, make, colour) {
  const g = new THREE.BufferGeometry(), A = new Float32Array(count * 4), B = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) { const o = make(); A.set([o.au, o.e, o.i, Math.random() * 6.2832], i * 4); B.set([Math.random() * 6.2832, Math.random() * 6.2832, 6.2832 / o.P, o.s], i * 4); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute('oA', new THREE.BufferAttribute(A, 4)); g.setAttribute('oB', new THREE.BufferAttribute(B, 4));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uDays: { value: 0 }, uMin: { value: 0 }, uPx: { value: 1 } }, vertexShader: DUST,
    fragmentShader: `varying vec3 vN,vL;varying float vS;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(${colour[0]},${colour[1]},vS)*vN.x*1.7,exp(-d*d*2.2)*.8);}` }));
  m.frustumCulled = false; return m;
}

function orbiters(count, make, colour) {
  const g = new THREE.InstancedBufferGeometry().copy(rockGeometry(1, 3)); g.instanceCount = count;
  const A = new Float32Array(count * 4), B = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) { const o = make(); A.set([o.au, o.e, o.i, Math.random() * 6.2832], i * 4); B.set([Math.random() * 6.2832, Math.random() * 6.2832, 6.2832 / o.P, o.s], i * 4); }
  g.setAttribute('oA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('oB', new THREE.InstancedBufferAttribute(B, 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uDays: { value: 0 }, uMin: { value: 0.0004 } }, vertexShader: ORBITERS,
    fragmentShader: `varying vec3 vN,vL;varying float vS;void main(){float d=max(dot(normalize(vN),vL),0.);gl_FragColor=vec4(mix(${colour[0]},${colour[1]},vS)*(d*2.4+.006),1.);}` }));
  m.frustumCulled = false; return m;
}

export function createSpace(scene, { coarse, shared, bodies }) {
  // Main belt: 2.1 to 3.3 astronomical units, with the real gaps that Jupiter's pull has cleared.
  const GAPS = [2.5, 2.82, 2.95];
  const mainBelt = () => {
    let au; do au = 2.12 + 1.2 * (Math.random() * 0.6 + Math.random() * 0.4); while (GAPS.some(g => Math.abs(au - g) < 0.022));
    return { au, e: Math.random() * 0.12, i: Math.abs(Math.random() + Math.random() - 1) * 14 * D2R, P: 365.25 * au ** 1.5, s: 0.014 + 0.11 * Math.random() ** 7 };
  }, tan = ['vec3(.2,.17,.14)', 'vec3(.38,.31,.24)'];
  const belt = orbiters(coarse ? 800 : 4000, mainBelt, tan), beltDust = dust(coarse ? 14000 : 90000, mainBelt, tan);
  const outerBelt = () => {
    const au = 39.4 + Math.random() * 9;
    return { au, e: Math.random() * 0.1, i: Math.abs(Math.random() + Math.random() - 1) * 22 * D2R, P: 365.25 * au ** 1.5, s: 0.04 + 0.3 * Math.random() ** 9 };
  }, ice1 = ['vec3(.26,.22,.2)', 'vec3(.34,.38,.44)'];
  const kuiper = orbiters(coarse ? 400 : 1800, outerBelt, ice1), kuiperDust = dust(coarse ? 9000 : 60000, outerBelt, ice1), swarms = [belt, beltDust, kuiper, kuiperDust];
  scene.add(...swarms);

  // Detailed asteroids drifting around Ceres, close to the camera -------------
  const ceres = bodies.find(b => b.id === 'ceres'), near = new THREE.Group(), M = new THREE.Matrix4();
  const phase = PLANETS.find(p => p.id === 'ceres').view.phase * D2R, cam = new V3(-Math.cos(phase), 0.16, Math.sin(phase)).normalize(), eye = cam.clone().multiplyScalar(3.9);
  for (let k = 0; k < 3; k++) {
    const n = coarse ? 12 : 90, mesh = new THREE.InstancedMesh(rockGeometry(coarse ? 10 : 34, 21 + k * 5), rockMaterial([1.1, 1.06, 1], { defines: { SPIN: '' }, uniforms: { uTime: shared.uTime } }), n), turn = [];
    for (let i = 0; i < n; i++) {
      const p = new V3(); do p.randomDirection().multiplyScalar(1.7 + 17 * Math.random() ** 1.3).setY(p.y * 0.42); while ((new V3().crossVectors(p, cam).length() < 1.05 && p.dot(cam) > 0) || p.distanceTo(eye) < 2.6);
      const k = 0.02 + 0.32 * Math.random() ** 5, axis = new V3().randomDirection(); mesh.setMatrixAt(i, M.makeScale(k, k, k).setPosition(p)); turn.push(axis.x, axis.y, axis.z, 0.05 + Math.random() * 0.25);
    }
    mesh.geometry.setAttribute('aSpin', new THREE.InstancedBufferAttribute(new Float32Array(turn), 4)); mesh.frustumCulled = false; near.add(mesh);
  }
  scene.add(near);

  // Saturn's rings up close: chunks of ice, each on its own orbit, so the inner ones run ahead ---------------
  const saturn = bodies.find(b => b.id === 'saturn'), nIce = coarse ? 9000 : 110000, ice = new Float32Array(nIce * 3);
  for (let i = 0; i < nIce; i++) ice.set([Math.random(), Math.random() * 6.2832, Math.random()], i * 3);
  const ig = new THREE.BufferGeometry(); ig.setAttribute('position', new THREE.BufferAttribute(ice, 3));
  const iceU = { uTime: shared.uTime, uPx: { value: 1 }, tRing: { value: saturn.ringTex }, uIn: { value: saturn.rings[0] * saturn.r }, uOut: { value: saturn.rings[1] * saturn.r }, uR: { value: saturn.r }, uSun: { value: new V3() } };
  const chunks = new THREE.Points(ig, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: iceU,
    vertexShader: `uniform sampler2D tRing;uniform float uTime,uPx,uIn,uOut,uR;uniform vec3 uSun;varying vec4 vC;void main(){
      float k=position.x,r=mix(uIn,uOut,k),a=position.y+uTime*.05*pow(uIn/r,1.5);vec3 p=vec3(cos(a)*r,(fract(position.z*97.)-.5)*.018,sin(a)*r);
      vec4 t=texture2D(tRing,vec2(k,.5)),v=modelViewMatrix*vec4(p,1.);float along=dot(p,uSun),off=length(p-uSun*along),shade=along<0.?smoothstep(uR*.97,uR*1.03,off):1.;
      vC=vec4(mix(t.rgb,vec3(1.),.25),t.a*shade*(.25+1.6*pow(position.z,7.)));gl_Position=projectionMatrix*v;gl_PointSize=uPx*clamp((9.+22.*pow(position.z,9.))/-v.z,.7,5.);}`,
    fragmentShader: 'varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC.rgb*exp(-d*d*2.6)*vC.a*.5,1.);}' }));
  chunks.renderOrder = 3; chunks.frustumCulled = false; saturn.group.add(chunks);

  const q = new THREE.Quaternion();
  return {
    extras: [beltDust, kuiperDust, kuiper, chunks],
    update(days, epoch, camera, stop, px, dot) {
      chunks.visible = Math.abs(stop - bodies.indexOf(saturn) - 1) < 1; iceU.uPx.value = dot; iceU.uSun.value.copy(saturn.pos).normalize().negate().applyQuaternion(q.copy(saturn.tiltQ).invert());
      for (const m of swarms) { m.material.uniforms.uDays.value = days - epoch; m.visible = stop < STOP.all + 0.8 && (stop < 1 || stop > STOP.last - 0.6 || Math.abs(stop - bodies.indexOf(ceres) - 1) < 1); }   // small numbers keep GPU precision
      beltDust.material.uniforms.uPx.value = kuiperDust.material.uniforms.uPx.value = dot;
      belt.material.uniforms.uMin.value = px * 0.34; kuiper.material.uniforms.uMin.value = px * 0.5;
      near.visible = Math.abs(stop - bodies.indexOf(ceres) - 1) < 1;
      if (near.visible) {
        near.position.copy(ceres.pos); near.rotation.y = Math.atan2(-ceres.pos.z, ceres.pos.x);
      }
    }
  };
}
