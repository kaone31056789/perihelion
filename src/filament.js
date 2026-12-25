import * as THREE from 'three';
import { NOISE } from './glsl.js';

// A filament eruption, after the one NASA's Solar Dynamics Observatory filmed on 31 August 2012: a rope of cooler, darker
// plasma lifts off the surface, twists, arches past the edge of the Sun and frays into fire at its far end.
const V3 = THREE.Vector3, LAST = 44;
// the rope's course as [across, up, towards us], in solar radii: from the face of the Sun, over its edge, to a tangle in space
const COURSE = [[0.52, -0.36, 0.775], [0.30, -0.235, 0.955], [0.04, -0.06, 1.05], [-0.26, 0.14, 1.05], [-0.56, 0.35, 0.94], [-0.84, 0.545, 0.72], [-1.08, 0.70, 0.45], [-1.30, 0.80, 0.25], [-1.47, 0.95, 0.14], [-1.50, 1.12, 0.10], [-1.36, 1.17, 0.12], [-1.27, 1.05, 0.16]];

export function createFilament(sun, shared, coarse) {
  const curve = new THREE.CatmullRomCurve3(COURSE.map(p => new V3(...p))), SEG = coarse ? 110 : 260, RING = coarse ? 18 : 40, shells = coarse ? [1, 0.6] : [1.3, 0.95, 0.6];
  const { normals, binormals } = curve.computeFrenetFrames(SEG), pos = [], off = [], uv = [], ix = [], c = new V3(), o = new V3();
  for (const s of shells) {
    const base = pos.length / 3;
    for (let i = 0; i <= SEG; i++) { curve.getPointAt(i / SEG, c); for (let j = 0; j <= RING; j++) { const a = (j / RING) * Math.PI * 2; o.copy(normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(binormals[i], Math.sin(a)); pos.push(c.x, c.y, c.z); off.push(o.x, o.y, o.z); uv.push(i / SEG, a, s); } }
    for (let i = 0; i < SEG; i++) for (let j = 0; j < RING; j++) { const q = base + i * (RING + 1) + j; ix.push(q, q + 1, q + RING + 1, q + 1, q + RING + 2, q + RING + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('off', new THREE.Float32BufferAttribute(off, 3)); g.setAttribute('info', new THREE.Float32BufferAttribute(uv, 3)); g.setIndex(ix);
  const U = { ...shared, uT: { value: 0 }, uFlip: { value: 1 }, uSeed: { value: 0 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `${NOISE}attribute vec3 off,info;uniform float uT,uTime,uFlip,uSeed;varying vec3 vI,vN,vW;varying float vRise;void main(){
      vI=info;float u=info.x,wide=mix(.012,.060,smoothstep(0.,.16,u))*(1.-.32*smoothstep(.35,.62,u))+.105*smoothstep(.66,.93,u);
      vec3 wob=vec3(vn(vec3(u*5.,uTime*.10,uSeed)),vn(vec3(u*5.,uTime*.10,uSeed+9.)),vn(vec3(u*5.,uTime*.10,uSeed+21.)))-.5;
      vec3 c=position+wob*.17*smoothstep(.1,.9,u),p=c+off*wide*info.z*(.62+.85*vn(vec3(u*9.-uTime*.05,info.y*1.3,uSeed)));
      // it starts lying along the surface, then lifts, and at the end lets go
      float grow=mix(.05,1.,smoothstep(0.,.42,uT))+1.1*pow(smoothstep(.58,1.,uT),2.)*smoothstep(.15,1.,u),l=length(p);p=p/l*(.992+(l-1.)*grow+.012);vRise=grow;p.x*=uFlip;
      vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*vec3(off.x*uFlip,off.yz));gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `${NOISE}varying vec3 vI,vN,vW;varying float vRise;uniform float uT,uTime,uSeed;void main(){
      float u=vI.x,a=vI.y+u*9.-uTime*.14,f=abs(dot(normalize(vN),normalize(cameraPosition-vW)));
      vec3 q=vec3(cos(a)*1.15,sin(a)*1.15,u*19.-uTime*.10)+vI.z*7.+uSeed;q+=(vec3(fbm(q*.9,3),fbm(q*.9+7.,3),fbm(q*.9+19.,3))-.5)*2.4;float n=fbm(q*1.1,5),s=ridged(q*vec3(1.5,1.5,.95)+n*1.8,5),t=ridged(q*vec3(3.2,3.2,1.9)+n*2.4,4);
      float fray=smoothstep(.60,.95,u),hole=smoothstep(.30+.20*fray,.62+.10*fray,n*.75+s*.38),soft=smoothstep(.05,.85,f);
      float body=hole*soft*(.88-.42*fray)*smoothstep(0.,.05,u)*smoothstep(1.,.90,u);
      float strand=pow(s,8.)*2.6+pow(t,9.)*1.2,root=exp(-u*7.),hot=exp(-pow((u-.52)*7.,2.));
      // dark, cool gas laced with glowing threads; brighter where it leaves the Sun and where it breaks up
      vec3 c=mix(vec3(.020,.004,.001),vec3(.16,.020,.003),smoothstep(.35,.75,n)+.5*fray);
      c+=vec3(1.,.27,.035)*strand*(.34+1.5*fray+.55*hot)+vec3(1.,.62,.22)*pow(t*s,5.)*(.9+1.8*hot+1.4*root+1.6*fray)+vec3(1.,.20,.02)*(1.-f)*(1.-f)*.10*(1.+2.*fray);
      c+=vec3(1.,.16,.015)*fray*smoothstep(.45,.8,n)*.55;
      float life=smoothstep(0.,.07,uT)*smoothstep(1.,.80,uT-.10*u);
      gl_FragColor=vec4(c*body*life,body*life);}` }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 5; sun.add(mesh);
  const q = new THREE.Quaternion(), M = new THREE.Matrix4(), dir = new V3(); let from = -99;
  return {
    mesh,
    get idle() { return shared.uTime.value - from > LAST + 5; },
    /** Lift off, on the side of the Sun that faces the camera. flip = 1 heads left, -1 right. Returns where the flare belongs, at its root on the Sun's edge. */
    erupt(right, up, toward, flip = 1) {
      from = shared.uTime.value - 7; U.uFlip.value = flip; U.uSeed.value = Math.random() * 60;
      mesh.quaternion.setFromRotationMatrix(M.makeBasis(right, up, toward)).premultiply(q.copy(sun.quaternion).invert());
      return dir.set(-0.90 * flip, 0.20, 0.36).normalize().applyQuaternion(mesh.quaternion);
    },
    update(show) { const t = (shared.uTime.value - from) / LAST; U.uT.value = t; mesh.visible = show && t > 0 && t < 1.1; }
  };
}
