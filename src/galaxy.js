import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { FAST, tNoise } from './noise3d.js';

// The flight between the black hole and home: in from outside the Milky Way, down through its arms, to the Sun.
// The Milky Way is drawn here the way large spiral galaxies look in photographs: old golden stars at the heart, dark dust
// along the inside of each arm, pink clouds where stars are being born, and young blue stars further out. The picture is
// painted once, at high resolution. Every star, and the gas that light is traced through close up, follows it.
const V3 = THREE.Vector3, HALF = 100, SUN = new V3(0, 0.05, 38);   // the map is 200 units wide, about 136,000 light-years; the Sun sits 26,000 from the centre
const add = o => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, ...o });
const DOT = 'varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC.rgb*(exp(-d*d*3.)+exp(-d*d*22.)*.8)*vC.a,1.);}';
const at = SUN.toArray().map(v => v.toFixed(3)).join(',');

const gas = steps => /* glsl */`${FAST}
varying vec2 vUv;uniform sampler2D t;uniform mat4 uInv;uniform float uCover,uTime,uFar;
void main(){
  vec4 a=uInv*vec4(vUv*2.-1.,1.,1.);vec3 o=cameraPosition,d=normalize(a.xyz/a.w-o);const float H=3.4;
  float iy=1./(abs(d.y)<1e-4?1e-4:d.y),ta=(-H-o.y)*iy,tb=(H-o.y)*iy,A=dot(d.xz,d.xz),B=dot(o.xz,d.xz),D=B*B-A*(dot(o.xz,o.xz)-9400.);if(D<0.)discard;
  float t0=max(max(min(ta,tb),(-B-sqrt(D))/A),0.),t1=min(max(ta,tb),(-B+sqrt(D))/A);if(t1<=t0)discard;
  float bend=mix(1.,2.3,smoothstep(12.,0.,t0)),T=1.,last=t0,j=h13(vec3(gl_FragCoord.xy,fract(uTime)*61.));vec3 col=vec3(0.);
  for(int i=0;i<${steps};i++){
    float s=t0+(t1-t0)*pow((float(i)+j)/float(${steps}),bend),ds=min(s-last,9.);last=s;vec3 p=o+d*s;
    vec2 at=vec2(p.x,-p.z)/200.+.5;vec3 c=textureLod(t,at,2.5).rgb;c*=c;float l=dot(c,vec3(.33)),keep=smoothstep(.004,.05,l);if(keep<.01)continue;
    int oc=s<9.?6:s<40.?5:4;vec3 q=p*vec3(.40,.72,.40),wp=vec3(fbm(q*1.2+7.,3),fbm(q*1.2+31.,3),fbm(q*1.2+53.,3))-.5;q+=wp*1.4;       // folded by turbulence, so no cloud is ever round
    float n=fbm(q*1.8,oc),fil=ridged(q*2.4+n,oc),thick=.10+1.0*n*n+5.*exp(-dot(p.xz,p.xz)/120.),lift=p.y+wp.y*1.3,v=exp(-lift*lift/thick),fine=smoothstep(.36,.66,n)*(.35+1.1*fil*fil);
    vec3 near=textureLod(t,at+wp.xz*.006,0.).rgb;near*=near;float pink=smoothstep(.02,.22,near.r-max(near.g,near.b*.8))*smoothstep(.0,.12,near.b);
    float dust=smoothstep(.50,.76,ridged(q*1.25+vec3(4.,9.,2.),oc))*keep*exp(-p.y*p.y/.20),open=smoothstep(.10,2.6,length(p-vec3(${at})));
    vec3 e=mix(c,near,.55)*v*(.10+3.4*fine)+vec3(1.,.22,.42)*pink*v*(.15+2.*fil*fil*fine)*.55+vec3(.40,.62,1.)*keep*v*pow(fil,6.)*smoothstep(.5,.7,n)*.30;
    col+=T*e*ds*.50*open;T*=exp(-(dust*2.3+fine*keep*v*.06)*ds*open);if(T<.02)break;}
  float top=max(col.r,max(col.g,col.b));col*=1./(1.+top*.75);gl_FragColor=vec4(col*uCover*mix(1.,.10,uFar),(1.-T)*uCover);}`;

const PAINT = /* glsl */`${NOISE}varying vec2 vUv;
void main(){vec2 p=vUv*2.-1.;float r=length(p)+1e-4,w=log(r)*4.3;
  vec2 wob=vec2(fbm(vec3(p*5.,1.),5),fbm(vec3(p*5.,7.),5))-.5;p+=wob*.075*smoothstep(.02,.4,r);r=length(p)+1e-4;w=log(r)*4.3;
  vec2 d=p/r,u=vec2(d.x*cos(w)-d.y*sin(w),d.x*sin(w)+d.y*cos(w));                       // unwound: along an arm this stays the same
  float a=atan(u.y,u.x),two=.5+.5*cos(2.*a),four=.5+.5*cos(4.*a+1.1),arm=pow(two,2.2)*.75+pow(four,3.)*.42,lane=pow(.5+.5*cos(2.*a+1.15),7.)+.75*pow(.5+.5*cos(4.*a+2.5),9.);
  vec3 f=vec3(u*5.5,log(r)*5.);float silk=fbm(f+vec3(0.,0.,wob.x*3.),7),web=ridged(f*vec3(1.9,1.9,1.5)+silk*1.5,7),clump=fbm(vec3(p*34.,3.),6),tear=ridged(f*vec3(2.7,2.7,2.)+silk*2.4+vec3(p*4.,0.),7);
  float disc=exp(-r*2.7)*smoothstep(1.,.78,r),bulge=exp(-r*r*46.),mid=exp(-r*8.5);
  vec3 old=vec3(1.,.50,.17),young=vec3(.30,.47,1.),grey=vec3(.86,.68,.62);vec3 tone=mix(mix(old,grey,smoothstep(.14,.40,r)),young,smoothstep(.30,.64,r));
  vec3 c=tone*disc*(.26+1.75*arm*(.35+1.1*silk))*(.72+.56*clump);
  c+=vec3(1.,.54,.18)*mid*(.62+.5*silk)+vec3(1.,.80,.48)*bulge*.9+vec3(1.,.93,.78)*exp(-r*r*420.)*1.2;
  float knots=smoothstep(.60,.80,vn(vec3(p*52.,9.)))*smoothstep(.35,.75,arm+.25*lane)*smoothstep(.10,.24,r)*smoothstep(.86,.55,r),bead=pow(vn(vec3(p*120.,4.)),3.);
  vec3 nursery=vec3(1.,.22,.46)*knots*(.25+2.2*bead)*.85+vec3(1.,.72,.82)*knots*bead*bead*2.6;
  float blue=smoothstep(.62,.84,vn(vec3(p*64.,21.)))*arm*smoothstep(.25,.5,r)*disc;c+=vec3(.42,.66,1.)*blue*2.6;
  float dust=clamp((lane*(.35+1.5*web*web)+.55*smoothstep(.55,.85,tear)*(.35+arm))*smoothstep(.035,.13,r)*smoothstep(.95,.5,r),0.,1.);
  c*=mix(vec3(1.),vec3(.13,.058,.030),clamp(dust*(.62+.6*tear),0.,1.));
  c+=nursery*(1.-.45*dust);
  // stars bright enough to stand out one by one
  for(int k=0;k<3;k++){float s=k==0?900.:k==1?520.:260.;vec2 q=vUv*s,i=floor(q);vec3 h=h33(vec3(i,float(k)*7.+2.));float on=step(h.x,(k==2?.05:.22)*(.25+arm+disc))*step(r,.97),b=pow(h.y,k==2?3.:5.);
    c+=mix(vec3(1.,.72,.46),vec3(.66,.82,1.),step(.42,h.z+.35*r-.12))*on*b*exp(-dot(fract(q)-.5,fract(q)-.5)*26.)*(k==2?1.7:.8)*(.25+disc*2.2);}
  gl_FragColor=vec4(sqrt(clamp(c*.92,0.,1.)),1.);}`;

function paint(renderer, size) {
  const target = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); target.texture.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: PAINT }));
  const was = renderer.getRenderTarget(); renderer.setRenderTarget(target); renderer.render(new THREE.Scene().add(mesh), new THREE.Camera()); renderer.setRenderTarget(was); mesh.geometry.dispose(); mesh.material.dispose(); return target.texture;
}

export function createGalaxy({ renderer, coarse }) {
  const map = paint(renderer, coarse ? 2048 : 4096);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(48, 1, 0.002, 3000), U = { tNoise, t: { value: map }, uPx: { value: 1 }, uCover: { value: 0 }, uNear: { value: 0 }, uTime: { value: 0 }, uInv: { value: new THREE.Matrix4() }, uFar: { value: 1 }, uVel: { value: new V3() } };
  const random = (n, k = 4) => { const a = new Float32Array(n * k); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return a; };
  const cloud = (n, vertexShader) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('rnd', new THREE.BufferAttribute(random(n), 4)); const p = new THREE.Points(g, add({ uniforms: U, vertexShader, fragmentShader: DOT })); p.frustumCulled = false; scene.add(p); return p; };
  const screen = (order, o) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: U, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', ...o })); m.renderOrder = order; m.frustumCulled = false; scene.add(m); return m; };

  screen(-20, { fragmentShader: 'uniform float uCover;void main(){gl_FragColor=vec4(.0006,.0008,.0016,uCover);}' });
  // from far away the map itself carries the fine detail; it melts into the volume on the way in
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), add({ side: THREE.DoubleSide, uniforms: U, vertexShader: 'varying vec2 u;varying vec3 w;void main(){u=uv;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 u;varying vec3 w;uniform sampler2D t;uniform float uCover;void main(){vec3 c=texture2D(t,u).rgb;c*=c;float far=length(cameraPosition-w);vec3 v=normalize(cameraPosition-w);gl_FragColor=vec4(c*2.0*smoothstep(16.,80.,far)*smoothstep(0.,.22,abs(v.y))*uCover,1.);}' }));
  disc.renderOrder = -5; scene.add(disc);
  screen(-4, { fragmentShader: gas(coarse ? 18 : 38), blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  // stars of the disc and the bulging bar
  cloud(coarse ? 90000 : 560000, `attribute vec4 rnd;uniform sampler2D t;uniform float uPx,uCover;varying vec4 vC;void main(){
    float r=sqrt(rnd.x)*96.,a=rnd.y*6.2832;vec2 p=vec2(cos(a),sin(a))*r;vec3 c=textureLod(t,vec2(p.x,-p.y)/200.+.5,1.).rgb;c*=c;float l=dot(c,vec3(.35,.4,.25)),keep=step(rnd.z*.30,l);
    float g=(fract(rnd.w*13.)+fract(rnd.w*71.)+fract(rnd.w*157.)-1.5);float y=g*(.62+7.5*exp(-r*r/260.));
    vec4 q=modelViewMatrix*vec4(p.x,y,p.y,1.);float big=pow(fract(rnd.w*331.),16.);
    vC=vec4(mix(c/max(max(c.r,max(c.g,c.b)),.03),mix(vec3(.62,.80,1.),vec3(1.,.80,.56),step(.62,fract(rnd.w*47.))),.15+big*.6)*(.20+3.2*big)*smoothstep(1.5,16.,r+big*30.),keep*uCover*(.45+.7*rnd.w)*smoothstep(.02,.4,-q.z));gl_Position=keep>.5?projectionMatrix*q:vec4(9.,9.,9.,1.);gl_PointSize=uPx*clamp((.10+.62*big)*620./-q.z*.06,1.,9.);}`);
  // our own neighbourhood: more and more stars the closer to the Sun, drawn out into streaks by our speed
  const m = coarse ? 9000 : 36000, one = random(m), two = new Float32Array(m * 8), tip = new Float32Array(m * 2);
  for (let i = 0; i < m; i++) { for (let k = 0; k < 4; k++) two[i * 8 + k] = two[i * 8 + 4 + k] = one[i * 4 + k]; tip[i * 2 + 1] = 1; }
  const NEAR = `uniform float uPx,uCover;uniform vec3 uVel;varying vec4 vC;vec4 star(vec4 rnd,float tip,out float b){float r=9.*pow(rnd.x,2.6)+.012,z=rnd.y*2.-1.,a=rnd.z*6.2832,s=sqrt(1.-z*z);vec3 p=vec3(s*cos(a),z*(r>1.5?1.5/r:1.),s*sin(a))*r;b=.3+2.6*pow(rnd.w,9.);return viewMatrix*vec4(vec3(${at})+p+uVel*tip,1.);}`;
  cloud(m, `attribute vec4 rnd;${NEAR}void main(){float b;vec4 q=star(rnd,0.,b);vC=vec4(mix(vec3(1.,.74,.5),vec3(.68,.83,1.),fract(rnd.w*7.))*b,uCover*smoothstep(34.,9.,-q.z)*smoothstep(.0,.03,-q.z)*.85*min(uPx*uPx,1.));gl_Position=projectionMatrix*q;gl_PointSize=uPx*clamp(.045*b/-q.z*40.,1.,6.);}`);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m * 6), 3)); sg.setAttribute('rnd', new THREE.BufferAttribute(two, 4)); sg.setAttribute('tip', new THREE.BufferAttribute(tip, 1));
  const streaks = new THREE.LineSegments(sg, add({ uniforms: U, vertexShader: `attribute vec4 rnd;attribute float tip;${NEAR}void main(){float b;vec4 q=star(rnd,tip,b);vC=vec4(mix(vec3(1.,.8,.6),vec3(.72,.86,1.),fract(rnd.w*7.))*b,uCover*smoothstep(12.,1.5,-q.z)*smoothstep(.0,.03,-q.z)*(1.-tip)*.55*min(uPx,1.));gl_Position=projectionMatrix*q;}`, fragmentShader: 'varying vec4 vC;void main(){gl_FragColor=vec4(vC.rgb*vC.a,1.);}' }));
  streaks.frustumCulled = false; scene.add(streaks);
  // other galaxies, far beyond
  cloud(coarse ? 1500 : 5000, `attribute vec4 rnd;uniform float uPx,uCover;varying vec4 vC;void main(){float z=rnd.x*2.-1.,a=rnd.y*6.2832,s=sqrt(1.-z*z);vec4 q=viewMatrix*vec4(cameraPosition+vec3(s*cos(a),z,s*sin(a))*2000.,1.);
    vC=vec4(mix(vec3(1.,.75,.5),vec3(.6,.75,1.),rnd.z)*(.12+.9*pow(rnd.w,12.)),uCover);gl_Position=projectionMatrix*q;gl_PointSize=uPx*(1.+2.6*pow(rnd.w,10.));}`).renderOrder = -10;
  const spark = (pos, size, frag, order) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), add({ uniforms: U, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 u;uniform float uCover,uNear;void main(){float r=length(u);${frag}}` })); m.position.copy(pos); m.scale.setScalar(size); m.renderOrder = order; m.frustumCulled = false; scene.add(m); return m; };
  const heart = spark(new V3(), 82, 'gl_FragColor=vec4((vec3(1.,.74,.40)*exp(-r*11.)*.75+vec3(1.,.52,.20)*exp(-r*3.8)*.15)*uCover*smoothstep(1.,.5,r),1.);', 2);
  const home = spark(SUN, 1, 'gl_FragColor=vec4((vec3(1.,.93,.78)*exp(-r*30.)*5.+vec3(1.,.72,.36)*exp(-r*8.)*.55+vec3(1.,.8,.5)*(exp(-abs(u.y)*90.)*exp(-abs(u.x)*5.)+exp(-abs(u.x)*90.)*exp(-abs(u.y)*5.))*.35)*uNear*uCover*smoothstep(1.,.6,r),1.);', 3);

  // a few neighbours: small spirals tilted every way, far behind our own
  [[-420, 210, -760, 26, 1.2, 0.4], [520, 260, -620, 20, 0.9, 2.1], [-640, -240, -380, 24, 1.35, 1.2], [300, -330, -700, 30, 0.7, 2.7], [700, -60, 320, 26, 1.1, 0.2], [-280, 420, 700, 34, 0.5, 1.9], [120, 520, -300, 18, 1.3, 0.9]].forEach(([x, y, z, size, tilt, turn]) => {
    const n = new THREE.Mesh(disc.geometry, add({ side: THREE.DoubleSide, uniforms: U, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform float uCover;void main(){vec3 c=texture2D(t,u).rgb;gl_FragColor=vec4((c*c*.9+vec3(1.,.8,.55)*exp(-length(u-.5)*13.)*.5)*uCover,1.);}' }));
    n.position.set(x, y, z); n.scale.setScalar(size / HALF); n.rotation.set(tilt, turn, turn * 1.7); n.renderOrder = -9; scene.add(n);
  });
  const smooth = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp, target = new V3(), was = new V3(); let clock = 0;
  return {
    scene, camera, cover: 0,
    /** u = 1 is out at the black hole, u = 0 is home. `look` turns the view while the visitor drags. */
    update(u, px, aspect, time, look) {
      this.cover = smooth(u, 0.015, 0.12) * (1 - smooth(u, 0.9, 0.985)); if (!this.cover) { clock = 0; return; }
      const v = 1 - (u - 0.03) / 0.93, e = Math.min(1, Math.max(0, v)), dive = e * e * (1.6 - 0.6 * e);
      // a long bank over the bright bar, then low along our own arm
      const dist = Math.exp(mix(Math.log(215), Math.log(0.02), dive)), az = 0.35 + 2.75 * e + look.yaw, el = THREE.MathUtils.clamp(mix(0.86, 0.13, smooth(e, 0.1, 0.72)) + look.pitch, -1.4, 1.4);
      target.set(0, 0, 0).lerp(SUN, smooth(e, 0.06, 0.46));
      camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(target); camera.aspect = aspect; camera.fov = 46 + 20 * smooth(e, 0.4, 0.85) * (1 - 0.5 * smooth(e, 0.9, 1)); camera.near = Math.max(0.002, dist * 0.004);
      camera.up.set(Math.sin(0.5 * (1 - e) + 0.34 * Math.sin(Math.PI * smooth(e, 0.3, 0.95))), 1, 0).normalize(); camera.lookAt(target); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      // how far we moved in the last twentieth of a second sets the length of the streaks
      const dt = time - clock; if (clock && dt > 0) U.uVel.value.lerp(was.sub(camera.position).multiplyScalar(-Math.min(6, 0.055 / dt)), 0.3); U.uVel.value.clampLength(0, dist * 0.16); clock = time; was.copy(camera.position); streaks.visible = dist < 14;
      U.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); U.uFar.value = smooth(dist, 60, 220);
      U.uPx.value = px; U.uCover.value = this.cover; U.uTime.value = time; U.uNear.value = smooth(e, 0.35, 0.75);
      heart.quaternion.copy(camera.quaternion); home.quaternion.copy(camera.quaternion); home.scale.setScalar(Math.max(camera.position.distanceTo(SUN) * 0.5, 0.001) * (0.35 + 0.65 * smooth(e, 0.6, 1)));
      heart.visible = dist > 3;
    }
  };
}
