import * as THREE from 'three';
import { TRACE } from './glsl.js';
import { FAST, tNoise } from './noise3d.js';
import { STOP } from './bodies.js';
import { BAND } from './nebula.js';

// A black hole in the spirit of Interstellar's Gargantua. Every pixel fires one light ray and bends it step by step
// with the Schwarzschild equation, so the halo above and below the shadow is the far side of one thin disc of gas.
// Lengths are in Schwarzschild radii (the edge of the hole is at 1). The disc starts at 3, the last stable orbit. Its heat
// follows the thin-disc model of Shakura and Sunyaev, its colour is blackbody light, and gravity and motion shift both
// (g below). Like the film, that lopsided shift is shown at part strength so both sides stay visible.
const frag = /* glsl */`
${TRACE}
${FAST}
varying vec3 vW;uniform vec3 uC,uBand;uniform samplerCube tCube;uniform mat3 uRot;uniform float uS,uTime,uSurge;uniform vec4 uStar;   // uStar: how far out, where, how stretched, how bright
const float IN=3.,OUT=17.;
vec3 blackbody(float T){                                  // colour of a glowing body at T kelvin, linear light
  float t=T/100.;vec3 c;
  c.r=t<66.?1.:1.2929*pow(t-60.,-.1332);c.g=t<66.?.39008*log(t)-.63184:1.1299*pow(t-60.,-.0755);c.b=t>66.?1.:t<19.?0.:.5432*log(t-10.)-1.1963;
  return pow(clamp(c,0.,1.),vec3(2.2));}
// Gas density in the disc at p. Clouds shear as they orbit (inner gas laps outer gas), so two copies of the pattern
// take turns fading in fresh; otherwise it would wind up into hair-thin rings.
float gas(vec3 p,float r,out float bright){
  float h=.028+.0135*r,y=p.y/h,env=smoothstep(IN-.05,IN+.4,r)*smoothstep(OUT,OUT-8.,r);bright=0.;
  if(env<.01)return 0.;
  float a0=atan(p.z,p.x)+2.6*log(r),w=1.5*pow(r,-1.5),n=0.,m=0.,s=0.;      // 2.6 log r winds the streaks into a spiral
  for(int k=0;k<2;k++){
    float f=fract(uTime/46.+float(k)*.5),wt=1.-abs(f*2.-1.),a=a0+w*(f-.5)*46.,o=float(k)*31.;vec2 q=vec2(cos(a),sin(a));
    float bend=vn(vec3(q*2.4,r*.8+o))*1.6;
    n+=wt*fbm(vec3(q*(1.3+r*.2),r*1.5+bend+y*.2+o),4);                   // broad clouds
    s+=wt*fbm(vec3(q*(2.+r*.24),r*8.5+bend*5.+y*.6+o),5);                // fine streaks along the orbit
    m+=wt*ridged(vec3(q*(4.+r*.8),r*3.4+bend*2.+o),3);                   // torn wisps
  }
  float outer=smoothstep(4.,11.,r),mixd=n*.42+s*.4+m*.18,lump=smoothstep(.34,.66,mixd);
  env*=smoothstep(1.,.5,abs(y)/mix(1.1,.18+1.5*lump*env,outer));
  float d=mix(.7+.9*(s-.35),smoothstep(.36,.56,mixd)*1.7,outer);
  bright=clamp(smoothstep(.34,.7,s*.62+n*.38)*.8+.45*pow(smoothstep(.5,.9,m),2.),0.,1.3);
  return max(d,0.)*env;
}
vec3 galaxy(vec3 w){                                       // nebulae from the shared sky, plus sharp stars that bend with the light
  float y=dot(w,uBand),b=exp(-y*y*30.);vec3 s=vec3(0.);
  for(int k=0;k<6;k++){float f=90.+80.*float(k);vec3 p=w*f,i=floor(p),h=h33(i+float(k)*17.);
    float on=step(mix(.93,.60,b),h13(i+3.1)),l=length(fract(p)-.5-(h-.5)*.6);
    s+=on*(smoothstep(.17,0.,l)*(.07+3.4*pow(h.y,9.))+.05*exp(-l*9.)*pow(h.y,14.)*8.)*mix(vec3(1.,.72,.5),vec3(.62,.8,1.),smoothstep(.25,.75,h.x));}
  vec3 c=textureCube(tCube,w).rgb;return c*1.55+s;
}
void main(){
  vec3 ro=uRot*(cameraPosition-uC)/uS,rd=normalize(uRot*(vW-cameraPosition)),p=ro,v=rd;
  float on=rtOn(),b=length(cross(ro,rd)),h2=b*b;
  if(b>30.)discard;
  if(length(p)>34.)p+=v*(dot(-p,v)-sqrt(max(34.*34.-h2,0.)));
  vec3 acc=vec3(0.);float tr=1.;bool gone=false;
  float j=h13(vec3(gl_FragCoord.xy,fract(uTime)*61.));
  for(int i=0;i<STEPS;i++){
    float r=length(p);
    if(r<1.){gone=true;break;}
    if((r>36.&&dot(p,v)>0.)||tr<.012)break;
    float rc=length(p.xz),h=.028+.0135*rc,dt=clamp(r*(r<3.2?.055:.085),.02,2.2);
    if(rc<OUT+1.)dt=min(dt,max(h*.35,(abs(p.y)-h*1.5)*.7));  // short steps inside the disc, long ones outside
    if(i==0)dt*=j;
    v+=on*-1.5*h2*p/pow(r,5.)*dt;p+=v*dt;
    rc=length(p.xz);
    if(rc>IN-.1&&rc<OUT&&abs(p.y)<(.028+.0135*rc)*1.7){
      float br,d=gas(p,rc,br),hot=0.;
      if(uStar.w>.001){                                       // a captured star: round at first, then pulled out into a stream
        float back=fract((atan(p.z,p.x)-uStar.y)/6.2831853+.5)-.5,arc=back*6.2831853*rc,lag=back>0.?arc/(.75+uStar.z*rc):arc/.70,wide=(rc-uStar.x-max(back,0.)*uStar.z*1.1)/(.70-.02*uStar.z);
        hot=exp(-lag*lag*2.-wide*wide*2.)*uStar.w*(.75+.5*vn(vec3(arc*2.,rc*5.,uTime)));d+=hot*4.;}
      if(d<=0.)continue;
      float flux=pow(IN/rc,3.)*(1.-sqrt(IN*.94/rc))/.0567,Tr=pow(max(flux,0.),.25);   // thin-disc heating, 1 at its peak
      vec3 dir=normalize(vec3(-p.z,0.,p.x)),nv=normalize(v);float beta=sqrt(.5/(rc-1.));  // orbital speed, as a fraction of light speed
      float g=mix(1.,sqrt(1.-1.5/rc)/(1.-beta*dot(dir,-nv)*sqrt(1.-1./rc)),.45);       // gravitational redshift and Doppler shift
      vec3 S=blackbody(clamp(4700.*Tr*g*(.78+.34*br),900.,20000.))*pow(max(flux,0.),.95)*pow(g,4.)*mix(.35+2.1*br*br,.01+3.4*br*br*br,smoothstep(4.5,10.,rc))*2.5;S*=mix(vec3(1.06,1.,.93),vec3(1.16,.88,.62),smoothstep(5.,12.,rc));S+=vec3(1.,.90,.74)*exp(-pow((rc-3.25)/.22,2.))*.55;
      S*=1.+uSurge*2.4*exp(-(rc-3.)*.32);S+=vec3(1.,.95,.90)*hot*7.+vec3(1.,.50,.18)*sqrt(hot)*1.1;
      S+=vec3(1.,.27,.05)*exp(-(rc-4.)*.13)*br*br*.42;                                      // dust warmed from within
      float k=1.-exp(-d*mix(1.8,11.,smoothstep(4.,9.,rc))*length(v)*dt/(.12+.02*rc));
      acc+=tr*k*S;tr*=1.-k;
    }
  }
  vec3 bg=vec3(0.);
  if(!gone){vec3 w=normalize(transpose(uRot)*v);bg=galaxy(w);}
  float keep=smoothstep(30.,19.,b);                     // blend into the real sky where light barely bends
  gl_FragColor=vec4(acc+tr*bg*(gone?0.:keep),max(1.-tr,gone?1.:keep));
}`;

export function createHole({ scene, shared, cube, coarse, sphere }) {
  const pos = new THREE.Vector3(-260, 520, -1500), S = 3, tilt = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(Math.sin(0.55), 0, Math.cos(0.55)), 0.42);
  const mat = new THREE.ShaderMaterial({
    defines: { STEPS: coarse ? 130 : 430 }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...shared, uC: { value: pos }, uS: { value: S }, tNoise, uStar: { value: new THREE.Vector4() }, uSurge: { value: 0 }, uBand: { value: BAND }, tCube: { value: cube }, uRot: { value: new THREE.Matrix3().setFromMatrix4(tilt.clone().invert()) } },
    vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: frag
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(62 * S, 62 * S), mat); quad.position.copy(pos); quad.frustumCulled = false; quad.renderOrder = 5;
  // the small dark world that drifts past the disc in the film
  const world = new THREE.Mesh(sphere, new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vN,vW;void main(){vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    uniforms: { uC: { value: pos } }, fragmentShader: 'varying vec3 vN,vW;uniform vec3 uC;void main(){float l=max(dot(normalize(vN),normalize(uC-vW)),0.);gl_FragColor=vec4(vec3(.5,.34,.24)*pow(l,1.5)*.5+.0015,1.);}' }));
  world.scale.setScalar(0.62); world.renderOrder = 6; quad.visible = world.visible = false; scene.add(quad, world);
  let fed = -99, turn = 0, last = 0; const eye = new THREE.Vector3();
  return {
    pos, S,
    /** Throw it a star. The star circles in, is pulled apart into a stream, and the inner disc flares as it is swallowed. */
    feed() { fed = shared.uTime.value; const c = eye.clone().sub(pos).applyMatrix3(mat.uniforms.uRot.value); turn = Math.atan2(c.z, c.x) + 0.42; },   // it always enters in front of the viewer
    /** Did a click land on the hole or its disc? */
    hit(ray) { return ray.distanceToPoint(pos) < S * 9; },
    update(camera, at) {
      quad.visible = world.visible = at > STOP.all + 0.02; if (!quad.visible) return;
      quad.quaternion.copy(camera.quaternion); eye.copy(camera.position);
      const now = shared.uTime.value, f = (now - fed) / 12, dt = Math.min(0.1, now - last), U = mat.uniforms, smooth = THREE.MathUtils.smoothstep; last = now;
      if (f < 1.15) { const r = 14.5 - 11.4 * Math.min(1, f) ** 1.35; turn -= 3.4 * r ** -1.5 * dt * 2.3; U.uStar.value.set(r, turn, 0.15 + 5.5 * smooth(f, 0.22, 0.95) ** 2, smooth(f, 0, 0.06) * (1 - smooth(f, 0.86, 1.02))); U.uSurge.value = smooth(f, 0.72, 0.95) * (1 - smooth(f, 0.98, 1.15)); } else U.uStar.value.w = U.uSurge.value = 0;
      const a = 1.05 + shared.uTime.value * 0.006;
      world.position.set(Math.sin(a) * 17.5, 1.7, Math.cos(a) * 17.5).applyMatrix4(tilt).multiplyScalar(S).add(pos);
    }
  };
}
