import * as THREE from 'three';
import { TRACE } from './glsl.js';
import { FAST, tNoise } from './noise3d.js';
import { STOP } from './bodies.js';
import { SIZE, createTide } from './tidal.js';
import { BAND } from './nebula.js';

// A black hole in the spirit of Interstellar's Gargantua. Every pixel fires one light ray and bends it step by step
// with the Schwarzschild equation, so the halo above and below the shadow is the far side of one thin disc of gas.
// Lengths are in Schwarzschild radii (the edge of the hole is at 1). The disc starts at 3, the last stable orbit. Its heat
// follows the thin-disc model of Shakura and Sunyaev, its colour is blackbody light, and gravity and motion shift both
// (g below). Like the film, that lopsided shift is shown at part strength so both sides stay visible.
const frag = /* glsl */`
${TRACE}
${FAST}
varying vec3 vW;uniform vec3 uC,uBand;uniform samplerCube tCube;uniform mat3 uRot;uniform float uS,uTime,uSurge,uFeed,uJet,uStretch;uniform vec4 uStar;uniform sampler2D tDebris;   // uStar: the star's place and size, in the disc's own frame
const float IN=3.,OUT=17.;
vec3 blackbody(float T){                                  // colour of a glowing body at T kelvin, linear light
  float t=T/100.;vec3 c;
  c.r=t<66.?1.:1.2929*pow(t-60.,-.1332);c.g=t<66.?.39008*log(t)-.63184:1.1299*pow(t-60.,-.0755);c.b=t>66.?1.:t<19.?0.:.5432*log(t-10.)-1.1963;
  return pow(clamp(c,0.,1.),vec3(2.2));}
// Gas density in the disc at p. Clouds shear as they orbit (inner gas laps outer gas), so two copies of the pattern
// take turns fading in fresh; otherwise it would wind up into hair-thin rings.
float gas(vec3 p,float r,out float bright){
  float h=.028+.0135*r,y=p.y/h,env=smoothstep(IN-.05,IN+.4,r)*smoothstep(OUT,OUT-8.,r);bright=0.;
  if(env<.01||abs(y)>1.1)return 0.;
  float a0=atan(p.z,p.x)+2.6*log(r),w=1.5*pow(r,-1.5),n=0.,m=0.,s=0.;      // 2.6 log r winds the streaks into a spiral
  for(int k=0;k<2;k++){
    float f=fract(uTime/46.+float(k)*.5),wt=1.-abs(f*2.-1.),a=a0-w*(f-.5)*46.,o=float(k)*31.;vec2 q=vec2(cos(a),sin(a));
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
    if(rc<OUT+1.)dt=min(dt,max(h*.35,(abs(p.y)-h*1.15)*.75));  // short steps inside the disc, long ones outside
    if(uJet>.01&&rc<1.6)dt=min(dt,.30);
    if(i==0)dt*=j;
    v+=on*-1.5*h2*p/pow(r,5.)*dt;
    if(uStar.w>.01){                                        // the star itself: a solid, glowing ball, pulled long as it nears the hole
      vec3 e=normalize(uStar.xyz),m=p-uStar.xyz,vv=v;float long_=1./uStretch,thin=sqrt(uStretch);m=m*thin+e*dot(m,e)*(long_-thin);vv=vv*thin+e*dot(vv,e)*(long_-thin);
      float A=dot(vv,vv),B=dot(m,vv),D=B*B-A*(dot(m,m)-uStar.w*uStar.w),away=sqrt(max(dot(m,m)-B*B/A,0.));
      if(D>0.){float s=(-B-sqrt(D))/A;if(s>0.&&s<=dt){
        vec3 n=normalize(m+vv*s);float mu=max(dot(n,-normalize(vv)),0.);
        // a boiling surface: hot cells with cool dark lanes between them, a few starspots, and long bright filaments
        vec3 q=n*4.6+vec3(uTime*.06,uTime*.04,uTime*.09),w=vec3(fbm(q*1.1,3),fbm(q*1.1+9.,3),fbm(q*1.1+21.,3))-.5;
        float cells=fbm(q*2.6+w*3.2,5),lanes=ridged(q*2.1+w*2.6,5),spots=smoothstep(.36,.25,fbm(n*2.6+uTime*.012+7.,4)),vein=pow(ridged(q*1.2+w*3.8+4.,5),5.);
        float heat=clamp(.10+.95*smoothstep(.28,.70,cells)-.42*smoothstep(.55,.90,lanes)+1.1*vein,0.,1.4)*(1.-.72*spots);
        vec3 c=mix(vec3(.62,.055,.006),vec3(1.,.33,.045),smoothstep(0.,.5,heat));c=mix(c,vec3(1.,.70,.28),smoothstep(.45,1.05,heat));c+=vec3(1.,.80,.50)*vein*.7;
        c*=mix(.42,1.12,pow(mu,.55));c+=vec3(1.,.36,.07)*pow(1.-mu,3.5)*.45;                    // darker towards its edge, with a thin fiery rim
        acc+=tr*c*1.45;tr=0.;break;}}
      float near=-B/A;if(near>0.&&near<=dt&&D<=0.){                  // passing just outside it: flames licking off the edge, and a soft glow
        vec3 side=normalize(m+vv*near);float out_=(away-uStar.w)/uStar.w;
        float lick=ridged(vec3(side*4.2+vec3(0.,uTime*.10,out_*1.4-uTime*.32)),5),reach=.05+.40*pow(lick,3.);
        acc+=tr*(mix(vec3(1.,.40,.09),vec3(1.,.12,.012),smoothstep(0.,reach*.8,out_))*pow(smoothstep(reach,0.,out_),1.6)*(.18+1.5*pow(lick,4.))*.85+vec3(1.,.38,.10)*exp(-out_*3.4)*.24);}
    }
    p+=v*dt;
    rc=length(p.xz);
    if(uJet>.01){float y=abs(p.y),wide=.10+.045*y,core=exp(-pow(rc/wide,2.))*smoothstep(1.,2.2,y)*exp(-y*.10);if(core>.003)acc+=tr*mix(vec3(.55,.72,1.),vec3(1.,.9,.8),exp(-y*.35))*core*uJet*dt*(.35+1.5*pow(vn(vec3(rc*6.,y*1.1-uTime*9.,3.)),2.));}
    if(rc>(uFeed>.01?1.7:IN-.1)&&rc<OUT&&abs(p.y)<(.028+.0135*rc)*1.7&&(abs(p.y)<(.028+.0135*rc)*1.1||uFeed>.01)){
      float br,d=gas(p,rc,br),hot=0.,strand=0.;
      if(uFeed>.01){float w=textureLod(tDebris,p.xz/40.+.5,0.).r,a=atan(p.z,p.x)+2.2*log(rc)-uTime*.35;                    // strands wound along the stream
        strand=ridged(vec3(cos(a)*3.+rc*2.4,sin(a)*3.-rc*1.7,rc*4.2+p.y*3.),4);hot=(1.-exp(-w*1.25))*uFeed*exp(-pow(p.y/(h*.8),2.))*(.30+1.05*smoothstep(.35,.85,strand));d+=hot*3.4;}
      float lamp=uStar.w>.01?1.15*uStar.w/(1.+dot(p-uStar.xyz,p-uStar.xyz)*.55):0.;                // the star lights the gas it passes over
      if(d<=0.)continue;
      float flux=pow(IN/rc,3.)*(1.-sqrt(IN*.94/rc))/.0567,Tr=pow(max(flux,0.),.25);   // thin-disc heating, 1 at its peak
      vec3 dir=normalize(vec3(-p.z,0.,p.x)),nv=normalize(v);float beta=sqrt(.5/(rc-1.));  // orbital speed, as a fraction of light speed
      float g=mix(1.,sqrt(max(1.-1.5/rc,.02))/(1.-beta*dot(dir,-nv)*sqrt(1.-1./rc)),.45);       // gravitational redshift and Doppler shift
      vec3 S=blackbody(clamp(4700.*Tr*g*(.78+.34*br),900.,20000.))*pow(max(flux,0.),.95)*pow(g,4.)*mix(.35+2.1*br*br,.01+3.4*br*br*br,smoothstep(4.5,10.,rc))*2.5;S*=mix(vec3(1.06,1.,.93),vec3(1.16,.88,.62),smoothstep(5.,12.,rc));S+=vec3(1.,.90,.74)*exp(-pow((rc-3.25)/.22,2.))*.55;
      S*=(1.-.50*uFeed)*(1.+uSurge*1.5*exp(-(rc-3.)*.45));S=mix(S,mix(vec3(1.,.27,.045),mix(vec3(1.,.62,.24),vec3(1.,.90,.74),smoothstep(7.,2.6,rc)),smoothstep(.25,.95,hot))*(1.5+4.6*hot*hot),min(hot*1.9,.96));S+=vec3(1.,.42,.12)*lamp*(.18+br);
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

export function createHole({ scene, renderer, shared, cube, coarse, sphere }) {
  const pos = new THREE.Vector3(-260, 520, -1500), S = 3, tilt = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(Math.sin(0.55), 0, Math.cos(0.55)), 0.42);
  const mat = new THREE.ShaderMaterial({
    defines: { STEPS: coarse ? 130 : 430 }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...shared, uC: { value: pos }, uS: { value: S }, tNoise, uStar: { value: new THREE.Vector4() }, uStretch: { value: 1 }, uFeed: { value: 0 }, uJet: { value: 0 }, tDebris: { value: null }, uSurge: { value: 0 }, uBand: { value: BAND }, tCube: { value: cube }, uRot: { value: new THREE.Matrix3().setFromMatrix4(tilt.clone().invert()) } },
    vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: frag
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(62 * S, 62 * S), mat); quad.position.copy(pos); quad.frustumCulled = false; quad.renderOrder = 5;
  // the small dark world that drifts past the disc in the film
  const world = new THREE.Mesh(sphere, new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vN,vW;void main(){vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    uniforms: { uC: { value: pos } }, fragmentShader: 'varying vec3 vN,vW;uniform vec3 uC;void main(){float l=max(dot(normalize(vN),normalize(uC-vW)),0.);gl_FragColor=vec4(vec3(.5,.34,.24)*pow(l,1.5)*.5+.0015,1.);}' }));
  world.scale.setScalar(0.62); world.renderOrder = 6; quad.visible = world.visible = false; scene.add(quad, world);
  // The debris is drawn from above into a small picture of the disc's plane. The traced rays read it, so the stream bends round the hole like everything else.
  const tide = createTide(coarse ? 1500 : 5200), plan = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, depthBuffer: false }), above = new THREE.Scene(), flat = new THREE.Camera(), grains = new THREE.BufferGeometry();
  const spot = new THREE.BufferAttribute(new Float32Array(tide.n * 3), 3); spot.setUsage(THREE.DynamicDrawUsage); grains.setAttribute('position', spot);
  const dots = new THREE.Points(grains, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uW: { value: 5200 / tide.n } }, vertexShader: 'void main(){gl_Position=position.y>.5?vec4(position.x/20.,position.z/20.,0.,1.):vec4(9.,9.,9.,1.);gl_PointSize=9.;}', fragmentShader: 'uniform float uW;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(exp(-d*d*3.2)*.085*uW*smoothstep(1.,.7,d)),1.);}' }));
  dots.frustumCulled = false; above.add(dots); mat.uniforms.tDebris.value = plan.texture;
  function chart() { for (let i = 0; i < tide.n; i++) spot.setXYZ(i, tide.pos[i * 2], tide.state[i] === 1 ? 1 : 0, tide.pos[i * 2 + 1]); spot.needsUpdate = true; const was = renderer.getRenderTarget(); renderer.setRenderTarget(plan); renderer.clear(); renderer.render(above, flat); renderer.setRenderTarget(was); }
  let last = 0, part = 0, tell = null, tilted = 0; const eye = new THREE.Vector3(), smooth = THREE.MathUtils.smoothstep;
  return {
    pos, S,
    /** Let a star fall in, past the viewer's shoulder. `news` is told as the story moves on: 1 falling, 2 torn apart, 3 swallowed, 4 over. */
    feed(news) { const c = eye.clone().sub(pos).applyMatrix3(mat.uniforms.uRot.value); tide.start(Math.atan2(c.z, c.x) + 0.2); tilted = 5.2; part = 1; tell = news; news?.(1); },
    warm() { quad.visible = world.visible = true; chart(); },
    /** Did a click land on the hole or its disc? */
    hit(ray) { return ray.distanceToPoint(pos) < S * 9; },
    update(camera, at) {
      quad.visible = world.visible = at > STOP.all + 0.02; if (!quad.visible) return;
      quad.quaternion.copy(camera.quaternion); eye.copy(camera.position);
      const now = shared.uTime.value, dt = Math.min(0.05, Math.max(0, now - last)), U = mat.uniforms, star = tide.star; last = now;
      if (tide.on) {
        // time runs faster once the star is gone, so the feast does not drag on
        const T = tide.time; tide.step(dt * (star.whole > 0 ? 4.2 + 5.5 * smooth(star.r, 7, 17) : 6 + 21 * smooth(T, 84, 170))); if (tide.loose) chart();
        const lift = tilted * smooth(star.r, 7, 20) + SIZE * 1.2 * smooth(star.whole, 0.05, 0.75); U.uStar.value.set(star.x, lift, star.z, star.whole > 0 ? SIZE * star.whole ** 0.55 * smooth(T, 0, 6) : 0); U.uStretch.value = star.stretch;
        const rest = 1 - smooth(T, 430, 520); U.uFeed.value = tide.loose ? rest : 0; U.uSurge.value = Math.min(1, tide.rate * 330) * rest; U.uJet.value += ((T > 105 ? Math.min(1, tide.rate * 420) * rest : 0) - U.uJet.value) * Math.min(1, dt * 1.6);
        if (part === 1 && star.whole < 0.55) tell?.(part = 2); else if (part === 2 && T > 125) tell?.(part = 3); else if (part === 3 && T > 470) tell?.(part = 4); if (T > 525) { tide.on = false; U.uFeed.value = U.uSurge.value = U.uJet.value = U.uStar.value.w = 0; }
      }
      const a = 1.05 + shared.uTime.value * 0.006;
      world.position.set(Math.sin(a) * 17.5, 1.7, Math.cos(a) * 17.5).applyMatrix4(tilt).multiplyScalar(S).add(pos);
    }
  };
}
