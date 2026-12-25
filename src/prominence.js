import * as THREE from 'three';
import { FAST, tNoise } from './noise3d.js';

// Prominences: arches of glowing plasma held up by the Sun's magnetism. Each one is a volume that light is traced through,
// not a surface: a bright, folded arch with curtains of cooler gas raining back down beneath it.
const V3 = THREE.Vector3;
const frag = steps => /* glsl */`${FAST}
varying vec3 vL;uniform vec3 uEye,uSunAt;uniform float uTime,uGrow,uLife,uSeed,uSunR;uniform vec2 uSize;
void main(){
  vec3 o=uEye,d=normalize(vL-o);float b=dot(o,d),h=b*b-dot(o,o)+1.;if(h<0.)discard;float t0=max(-b-sqrt(h),0.),t1=-b+sqrt(h);
  vec3 s=o-uSunAt;float sb=dot(s,d),sh=sb*sb-dot(s,s)+uSunR*uSunR;if(sh>0.&&-sb-sqrt(sh)>0.)t1=min(t1,-sb-sqrt(sh));if(t1<=t0)discard;
  float ds=(t1-t0)/float(${steps}),t=t0+ds*h13(vec3(gl_FragCoord.xy,fract(uTime)*53.)),T=1.;vec3 col=vec3(0.);
  for(int i=0;i<${steps};i++,t+=ds){
    vec3 p=o+d*t;float up=length(p-uSunAt)-uSunR;if(up<0.)continue;                                       // height above the surface
    float ey=up/(uSize.y*uGrow),er=length(vec2(p.x/uSize.x,ey));if(er>1.75||abs(p.z)>.55)continue;                 // far outside: skip the costly part
    vec3 w=p*2.6+uSeed;vec3 fold=vec3(fbm(w+vec3(0.,uTime*.05,0.),2),fbm(w+vec3(5.,-uTime*.04,9.),2),fbm(w+vec3(uTime*.03,17.,3.),2))-.5;
    vec3 q=p+fold*vec3(.34,.30,.30);float y=max(up+fold.y*.26,0.),x=q.x/uSize.x,v=y/(uSize.y*uGrow),e=length(vec2(x,v)),a=atan(v,x);
    float thick=.055+.085*v,arch=exp(-pow((e-1.)/(thick*1.5),2.))*exp(-pow(q.z/(.07+.10*v),2.));if(arch<.004&&e>1.)continue;
    vec3 f=vec3(a*3.2-uTime*.10*sign(x),(e-1.)*8.,q.z*9.)+uSeed+fold*2.;float n=fbm(f,4),r=ridged(f*vec3(.9,1.5,1.5)+n*1.5,4),silk=smoothstep(.42,.82,n*.45+r*.62);
    // plasma that slides back down along the field, in soft ragged curtains
    vec3 g=vec3(q.x*13.+fold.x*5.,y*2.3+uTime*.16,q.z*10.)+uSeed;float fall=pow(ridged(g+n,4),2.6)*smoothstep(1.02,.72,e)*smoothstep(.0,.5,v)*exp(-pow(q.z/.075,2.))*step(e,1.05);
    float foot=exp(-v*3.2),den=(arch*(.015+3.4*silk*silk*silk)+fall*fall*1.1)*smoothstep(1.,.86,length(p));
    vec3 c=mix(vec3(1.,.09,.008),vec3(1.,.28,.035),silk);c=mix(c,vec3(1.,.74,.34),clamp(foot*.5+pow(silk,5.)*.40,0.,1.));
    col+=T*c*den*ds*(3.2+2.2*foot);T*=exp(-den*ds*2.2);if(T<.03)break;}
  gl_FragColor=vec4(col*uLife,(1.-T)*uLife*.45);}`;

/** list: [latitude direction, sideways direction, half width, height] in solar radii. */
export function createProminences(sun, list, shared, coarse) {
  const geometry = new THREE.SphereGeometry(1, 32, 20), fragmentShader = frag(coarse ? 14 : 28), M = new THREE.Matrix4(), eye = new V3();
  const all = list.map(({ n, side, wide, high }, k) => {
    const size = Math.max(wide * 1.7, high * 2.5), across = new V3().crossVectors(side, n).normalize(), U = { tNoise, uTime: shared.uTime, uSplit: shared.uSplit, uResW: shared.uResW, uEye: { value: new V3() }, uSunAt: { value: new V3(0, -(1 + high * 0.55) / size, 0) }, uSunR: { value: 1 / size }, uSize: { value: new THREE.Vector2(wide / size, high / size) }, uGrow: { value: 1 }, uLife: { value: 0 }, uSeed: { value: k * 13.7 } };
    const m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'varying vec3 vL;void main(){vL=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader }));
    m.quaternion.setFromRotationMatrix(M.makeBasis(side, n, across)); m.position.copy(n).multiplyScalar(1 + high * 0.55); m.scale.setScalar(size); m.renderOrder = 3; sun.add(m); return { m, U, k };
  });
  const S = THREE.MathUtils.smoothstep;
  return {
    meshes: all.map(a => a.m),
    /** Each swells, tears loose, fades, and starts again. */
    update(show, camera) {
      for (const { m, U, k } of all) {
        const T = (shared.uTime.value / 52 + k * 0.37) % 1; U.uLife.value = S(T, 0, 0.12) * (1 - S(T, 0.72, 1)); m.visible = show && U.uLife.value > 0.01; if (!m.visible) continue;
        U.uGrow.value = 0.35 + 0.75 * S(T, 0, 0.5) + 0.55 * S(T, 0.5, 1) ** 2; m.updateWorldMatrix(true, false); U.uEye.value.copy(m.worldToLocal(eye.copy(camera.position)));
      }
    }
  };
}
