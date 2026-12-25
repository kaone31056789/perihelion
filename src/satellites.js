import * as THREE from 'three';

// Every active satellite in CelesTrak's catalogue (https://celestrak.org), each on its own real orbit. Heights use the same
// squeeze as the magnetic field, so the distant geostationary ring fits on screen. Time is Earth's own spin, which is why
// geostationary satellites stay parked over one spot.
export const GROUPS = [['Starlink', '#7fb4ff'], ['Other low orbits', '#ffd08a'], ['Navigation, such as GPS', '#7ff0b4'], ['Geostationary', '#ff8f9e'], ['High, stretched orbits', '#c79bff']];
const SQUASH = 0.36;

export async function createSatellites(scene, { url, earth, coarse }) {
  const raw = new Uint16Array(await (await fetch(url)).arrayBuffer()), n = raw.length / 7, tally = [0, 0, 0, 0, 0], step = coarse ? 3 : 1, T = Math.PI * 2;
  const A = [], B = [], tail = [];
  for (let k = 0; k < n; k++) {
    const [a, e, i, node, w, M, g] = raw.subarray(k * 7, k * 7 + 7); tally[g]++; if (k % step && g < 2) continue;
    const size = (a / 65535) * 8.5, turns = Math.sqrt(398600.4418 / (size * 6378.137) ** 3) * 86400;   // radians a day, from Kepler's third law
    for (const end of [0, 1]) { A.push(size, e / 65535, (i / 65535) * Math.PI, (node / 65535) * T); B.push((w / 65535) * T, (M / 65535) * T, turns, g); tail.push(end); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tail.length * 3), 3));
  geo.setAttribute('oA', new THREE.Float32BufferAttribute(A, 4)); geo.setAttribute('oB', new THREE.Float32BufferAttribute(B, 4)); geo.setAttribute('tail', new THREE.Float32BufferAttribute(tail, 1));
  const heads = geo.clone(); heads.setIndex(Array.from({ length: tail.length / 2 }, (_, k) => k * 2));
  const U = { uDays: { value: 0 }, uR: { value: earth.r }, uAmt: { value: 0 }, uPx: { value: 1 }, uSun: { value: new THREE.Vector3() }, uCol: { value: GROUPS.map(g => { const c = new THREE.Color(g[1]); return new THREE.Vector3(c.r, c.g, c.b); }) } };
  const vert = head => /* glsl */`
attribute vec4 oA,oB;attribute float tail;uniform float uDays,uR,uAmt,uPx;uniform vec3 uCol[5],uSun;varying vec4 vC;
void main(){
  int g=int(oB.w+.5);float M=oB.y+uDays*oB.z-tail*(g==0||g==1?.07:.10),E=M;for(int i=0;i<5;i++)E-=(E-oA.y*sin(E)-M)/(1.-oA.y*cos(E));
  float nu=2.*atan(sqrt(1.+oA.y)*sin(E*.5),sqrt(1.-oA.y)*cos(E*.5)),r=oA.x*(1.-oA.y*cos(E)),u=nu+oB.x,cu=cos(u),su=sin(u),cn=cos(oA.w),sn=sin(oA.w),ci=cos(oA.z);
  vec3 p=vec3(cn*cu-sn*su*ci,su*sin(oA.z),-(sn*cu+cn*su*ci))*(1.+(r-1.)*${SQUASH}+.012);
  float along=dot(p,uSun),shade=along<0.&&length(p-uSun*along)<1.?.22:1.;                      // dimmer in Earth's shadow
  vec4 v=modelViewMatrix*vec4(p*uR,1.);vC=vec4(uCol[g],uAmt*shade*(1.-tail)*(g==0?.55:g==1?.7:1.));
  gl_Position=projectionMatrix*v;${head ? 'gl_PointSize=uPx*clamp(uR*(g<2?7.5:13.)/-v.z,1.1,g<2?2.4:4.);' : ''}}`;
  const mat = head => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: vert(head),
    fragmentShader: `varying vec4 vC;void main(){${head ? 'float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(vC.rgb,vec3(1.),.35)*exp(-d*d*2.4)*vC.a*1.5,1.);' : 'gl_FragColor=vec4(vC.rgb*vC.a*.42,1.);'}}` });
  const group = new THREE.Group(); group.add(new THREE.LineSegments(geo, mat(false)), new THREE.Points(heads, mat(true)));
  group.children.forEach(o => { o.frustumCulled = false; o.renderOrder = 4; }); group.quaternion.copy(earth.tiltQ); group.visible = false; scene.add(group);
  const back = earth.tiltQ.clone().invert(), base = { days: null };
  return {
    total: n, tally, amt: U.uAmt,
    update(spin, px, show) {
      group.visible = show && U.uAmt.value > 0.002; if (!group.visible) return;
      base.days ??= spin; U.uDays.value = spin - base.days; U.uPx.value = px; group.position.copy(earth.pos); U.uSun.value.copy(earth.pos).normalize().negate().applyQuaternion(back);
    }
  };
}
