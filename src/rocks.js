import * as THREE from 'three';
import { NOISE } from './glsl.js';

/** A lumpy, cratered rock about 1 unit in radius. Higher detail means more triangles. */
export function rockGeometry(detail, seed = 1) {
  let s = seed * 7919 + 13;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const dir = () => new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  const pits = Array.from({ length: 16 }, () => ({ c: dir(), r: 0.16 + rnd() ** 2 * 0.5 }));
  const wave = Array.from({ length: 7 }, (_, i) => ({ d: dir().multiplyScalar(1.6 + i * 1.3), p: rnd() * 6.28, a: 0.16 / (1 + i * 0.55) }));
  const squash = new THREE.Vector3(1.15, 0.72 + rnd() * 0.2, 0.86 + rnd() * 0.2);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let h = 1;
    for (const w of wave) h += w.a * Math.sin(v.dot(w.d) + w.p);
    for (const { c, r } of pits) { const d = v.distanceTo(c) / r; if (d < 1.4) h += (d < 1 ? r * (d * d - 1) * 0.34 : 0) + r * 0.09 * Math.exp(-(((d - 1) * 5) ** 2)); }
    v.multiplyScalar(h).multiply(squash); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  // each triangle has its own corners: average the normals of corners that share a position for smooth shading
  const sum = new Map(), key = i => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); if (!sum.has(k)) sum.set(k, new THREE.Vector3()); sum.get(k).add(v.fromBufferAttribute(n, i)); }
  for (let i = 0; i < p.count; i++) { v.copy(sum.get(key(i))).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

/** Works for single and instanced meshes. Fine relief fades out before it gets smaller than a pixel. */
// ORBIT: each instance follows its own orbit round a planet. SPIN: each instance turns about its own axis. Both run on the GPU.
export const rockMaterial = (tint = [1, 1, 1], { defines = {}, uniforms = {} } = {}) => new THREE.ShaderMaterial({
  defines, uniforms: { ...uniforms, uTint: { value: new THREE.Vector3(...tint) } },
  vertexShader: /* glsl */`
varying vec3 vW,vP,vN;varying mat3 vR;varying float vS;
mat3 about(vec3 a,float t){float s=sin(t),c=cos(t),k=1.-c;return mat3(c+a.x*a.x*k,a.y*a.x*k+a.z*s,a.z*a.x*k-a.y*s,a.x*a.y*k-a.z*s,c+a.y*a.y*k,a.z*a.y*k+a.x*s,a.x*a.z*k+a.y*s,a.y*a.z*k-a.x*s,c+a.z*a.z*k);}
#ifdef SPIN
attribute vec4 aSpin;uniform float uTime;
#endif
#ifdef ORBIT
attribute vec4 oA,oB;attribute float oF;uniform float uTime,uDays,uScale,uNear;uniform mat3 uTilt;uniform vec3 uPlanet;   // x, e, incl, node | w, M, speed, size
#endif
void main(){
  mat4 m=modelMatrix;
  #ifdef USE_INSTANCING
  m=m*instanceMatrix;vS=fract(float(gl_InstanceID)*.61803);
  #ifdef SPIN
  m=m*mat4(about(aSpin.xyz,aSpin.w*uTime+vS*40.));
  #endif
  #else
  vS=.37;
  #endif
  #ifdef ORBIT
  float M=mod(oB.y+oB.z*uDays,6.2831853),E=M+oA.y*sin(M);for(int i=0;i<6;i++)E-=(E-oA.y*sin(E)-M)/(1.-oA.y*cos(E));
  float x=oA.x*(1.-oA.y*cos(E)),u=2.*atan(sqrt(1.+oA.y)*sin(E*.5),sqrt(1.-oA.y)*cos(E*.5))+oB.x,d=uScale*(x<=uNear?x:uNear+.55*log(x/uNear));
  float cu=cos(u),su=sin(u),cn=cos(oA.w),sn=sin(oA.w),ci=cos(oA.z);vec3 c=vec3(cn*cu-sn*su*ci,su*sin(oA.z),-(sn*cu+cn*su*ci))*d;if(oF<.5)c=uTilt*c;
  vS=fract(float(gl_InstanceID)*.61803);m=mat4(about(normalize(vec3(.3,.9,.2)),float(gl_InstanceID)+uTime*(.05+.12*vS))*oB.w);m[3]=vec4(uPlanet+c,1.);
  #endif
  vR=mat3(normalize(m[0].xyz),normalize(m[1].xyz),normalize(m[2].xyz));
  vP=position;vN=normal;vec4 w=m*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: /* glsl */`
${NOISE}
varying vec3 vW,vP,vN;varying mat3 vR;varying float vS;uniform vec3 uTint;
float relief(vec3 p,float px){float s=0.,a=.5,f=5.;for(int i=0;i<6;i++){float w=1.-smoothstep(.2,.5,f*px);if(w<=0.)break;s+=a*w*(vn(p*f+vS*40.)-.5);f*=2.2;a*=.56;}return s;}
void main(){
  float px=length(fwidth(vP)),e=max(px,.002),h=0.;
  vec3 n=normalize(vN);
  if(px<.09){
    h=relief(vP,px);
    vec3 g=(vec3(relief(vP+vec3(e,0,0),px),relief(vP+vec3(0,e,0),px),relief(vP+vec3(0,0,e),px))-h)/e;
    n=normalize(n-.16*(g-n*dot(g,n)));
  }
  n=normalize(vR*n);
  vec3 L=normalize(-vW),V=normalize(cameraPosition-vW);
  float nl=max(dot(n,L),0.),nv=max(dot(n,V),0.);
  vec3 c=mix(vec3(.17,.155,.14),vec3(.34,.29,.235),fract(vS*7.3))*uTint*(1.+h*1.1);
  gl_FragColor=vec4(c*(3.6*nl/(nl+nv+.15)*smoothstep(0.,.1,nl)+.008),1.);
}` });
