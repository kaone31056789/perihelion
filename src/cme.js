import * as THREE from 'three';
import { FAST, tNoise } from './noise3d.js';

// A coronal mass ejection as a real volume of thin, glowing gas, shaped the way spacecraft see one: a bright loop swelling
// out from the Sun with both feet still rooted there, a dark hollow behind it, and a twisted rope of plasma at its heart.
// When it meets Earth's shield it has to go round.
const frag = steps => /* glsl */`${FAST}
varying vec3 vW;uniform vec3 uC,uAxis,uSide,uEarth;uniform float uR,uFar,uER,uNose,uAmt,uTime,uSunR;
float enter(vec3 o,vec3 d,vec3 c,float r){vec3 q=o-c;float b=dot(q,d),h=b*b-dot(q,q)+r*r;return h<0.||-b-sqrt(h)<0.?1e9:-b-sqrt(h);}
void main(){
  vec3 o=cameraPosition,d=normalize(vW-o),q0=o-uC,up=cross(uAxis,uSide);float b=dot(q0,d),h=b*b-dot(q0,q0)+uR*uR;if(h<0.)discard;
  float t0=max(-b-sqrt(h),0.),t1=min(-b+sqrt(h),min(enter(o,d,uEarth,uER),enter(o,d,vec3(0.),uSunR)));if(t1<=t0)discard;
  float ds=(t1-t0)/float(${steps}),T=1.;vec3 col=vec3(0.);float t=t0+ds*h13(vec3(gl_FragCoord.xy,fract(uTime)*77.));
  for(int i=0;i<${steps};i++,t+=ds){
    vec3 w=o+d*t;float R=length(w);vec3 n=w/R,l=vec3(dot(n,uAxis),dot(n,uSide),dot(n,up));if(l.x<.35)continue;
    vec3 warp=vec3(fbm(l*4.+vec3(0.,uTime*.03,R*.03),3),fbm(l*4.+vec3(9.,3.,R*.03-uTime*.02),3),0.)-.5;
    float th=acos(min(l.x,1.))*(1.+.10*l.z*l.z)+warp.x*.16,s=R/uFar+warp.y*.10;
    // the loop: furthest out along the axis, curving back to its two feet on the Sun
    float edge=pow(max(cos(min(th*1.95,1.5707)),0.),.42),gap=s-edge*.94,inside=smoothstep(.02,-.05,gap);
    float front=exp(-pow(gap/.022,2.))*step(th,.80);
    if(front<.004&&inside<.004)continue;
    vec3 e=(w-uEarth)/uER;float el=length(e),rm=uNose*pow(2./(1.03+dot(e,-uAxis)/el),.58),room=smoothstep(rm*.98,rm*1.07,el),pile=exp(-pow((el-rm*1.08)/(.10*uNose+.1),2.))*step(-3.,dot(e,-uAxis));
    if(room<=0.)continue;
    // hair-fine rays that all point away from the Sun, and folds that ripple along the front
    float ray=pow(ridged(vec3(l.yz*34.+warp.xy*5.,R*.045-uTime*.05),4),3.),fold=pow(ridged(vec3(l.yz*13.+warp.yx*7.,s*7.-uTime*.06),5),2.4);
    // the rope: an arch across the hollow, wound like a cable
    float a=atan(l.y*uFar*s,(s-.30)*uFar),ru=length(vec2(l.y*s*1.5,max(s-.30,0.)))-.33,rad=length(vec2(ru,l.z*s*1.25+warp.y*.10)),tw=atan(l.z*s,ru)+a*8.-uTime*.6;
    float rope=exp(-pow(rad/.060,2.))*(.10+1.9*pow(.5+.5*cos(tw*2.+warp.x*9.),4.))*inside*(.35+fold);
    float den=(front*(.03+4.2*fold*fold+1.1*ray)+rope*3.4+inside*ray*.10*(1.-s*.4))*room*(1.+2.2*pile)*smoothstep(uER*1.2,uER*7.,t);
    vec3 hot=mix(vec3(1.,.11,.012),vec3(1.,.32,.045),clamp(fold*1.3+front*.4,0.,1.));hot=mix(hot,vec3(1.,.80,.46),clamp(fold*front*1.1+rope*.35,0.,1.));hot=mix(hot,vec3(.55,.68,1.),clamp(pile*.8,0.,.85));
    col+=T*hot*den*ds/uFar*1.35;T*=exp(-den*ds/uFar*.9);if(T<.03)break;}
  float top=max(col.r,max(col.g,col.b));col*=1.25/(1.+top*.55);gl_FragColor=vec4(col*uAmt,(1.-T)*uAmt*.45);}`;

export function createEjection(scene, shared, coarse) {
  const U = { tNoise, uTime: shared.uTime, uC: { value: new THREE.Vector3() }, uAxis: { value: new THREE.Vector3(1, 0, 0) }, uSide: { value: new THREE.Vector3(0, 0, 1) }, uEarth: { value: new THREE.Vector3() }, uR: { value: 1 }, uFar: { value: 12 }, uER: { value: 1 }, uNose: { value: 3 }, uAmt: { value: 0 }, uSunR: { value: 10 } };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.02, 48, 32), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: frag(coarse ? 18 : 34) }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 7; scene.add(mesh);
  /** front: how far its leading edge still is from Earth, in Earth radii. It swells as it travels, as the real ones do. */
  return function update(earth, front, nose, amount) {
    mesh.visible = amount > 0.004; if (!mesh.visible) return;
    const far = Math.max(10.5, earth.pos.length() - front * earth.r), R = far * 0.66;
    U.uAxis.value.copy(earth.pos).normalize(); U.uSide.value.set(-U.uAxis.value.z, 0.9, U.uAxis.value.x).normalize(); U.uSide.value.addScaledVector(U.uAxis.value, -U.uSide.value.dot(U.uAxis.value)).normalize();
    U.uC.value.copy(U.uAxis.value).multiplyScalar(far * 0.52); U.uEarth.value.copy(earth.pos); U.uR.value = R; U.uFar.value = far; U.uER.value = earth.r; U.uNose.value = nose; U.uAmt.value = amount;
    mesh.position.copy(U.uC.value); mesh.scale.setScalar(R);
  };
}
