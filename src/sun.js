import * as THREE from 'three';
import { createFilament } from './filament.js';
import { createProminences } from './prominence.js';
import { NOISE, TRACE, surfaceVert } from './glsl.js';
import { STOP } from './bodies.js';

// The Sun as NASA's Solar Dynamics Observatory sees it in extreme ultraviolet: golden fibres shaped by magnetism,
// blazing active regions, a bright edge (the gas is see-through, so we look through more of it there), and eruptions.
const V3 = THREE.Vector3;
const GOLD = /* glsl */`vec3 gold(float i){i=max(i,0.);return vec3(1.28*pow(i,.95),.55*pow(i,1.45),.08*pow(i,2.9));}`;

const sunFrag = /* glsl */`
${TRACE}
${NOISE}
${GOLD}
float fi_(int k){return float(k)*13.7;}
varying vec3 vW,vN,vP;varying vec2 vUv;uniform float uTime;uniform vec4 uSpot[12],uFlare[2];
void main(){
  float on=rtOn(),t=uTime;vec3 n=normalize(vP),V=normalize(cameraPosition-vW);
  float px=length(fwidth(vP)),mu=max(dot(normalize(vN),V),0.);
  vec3 w=vec3(fbm(n*4.+vec3(0.,t*.016,0.),4),fbm(n*4.+vec3(7.,0.,t*.016),4),fbm(n*4.+vec3(t*.016,13.,3.),4))-.5;
  vec3 w2=vec3(vn(n*17.+w*7.+t*.05),vn(n*17.+w*7.+9.-t*.05),vn(n*17.+w*7.+21.))-.5;
  // short curled fibres over a mottled floor
  float floorTone=fbm(n*5.+w*2.2,5);
  float curl=fbm(n*30.+w*6.+w2*1.6+t*.02,5),fib=1.-abs(2.*fbm(n*47.+w*9.+w2*2.6-t*.03,4)-1.);
  float thread=ridged(n*58.+w*22.+w2*9.+t*.05,3)*(1.-smoothstep(.006,.016,px));
  float I=.1+.62*pow(smoothstep(.3,.72,curl),1.9)+.34*pow(smoothstep(.66,.98,fib),2.4)+.16*pow(thread,3.);
  I*=.62+.75*smoothstep(.32,.68,floorTone);
  // long dark filaments: cooler gas hanging above the surface
  float line=abs(fbm(n*2.3+w*.9+5.,4)-.5),mask=smoothstep(.5,.6,fbm(n*3.1+11.,3));
  I*=1.-.72*smoothstep(.028,.006,line+.012*(curl-.5))*mask;
  // active regions: loops fan out from a white-hot core, with small dark sunspots beneath
  for(int i=0;i<12;i++){
    vec3 c=uSpot[i].xyz;float s=uSpot[i].w,d=length(n-c)/s;if(d>5.)continue;
    vec3 e=normalize(cross(vec3(.13,1.,.07),c)),f=cross(c,e);vec2 q=vec2(dot(n-c,e),dot(n-c,f))/s;
    float fi=float(i),a=atan(q.y,q.x)+.5*sin(d*1.7+fi),bend=vn(vec3(q*1.6,fi*5.+t*.05));
    float fan=pow(vn(vec3(cos(a)*7.+bend*2.,sin(a)*7.,d*.8-t*.12+fi*9.)),2.2)+.7*pow(vn(vec3(cos(a)*17.,sin(a)*17.+bend*3.,d*1.4-t*.2)),3.);
    float knot=pow(smoothstep(.45,.85,fbm(vec3(q*2.6,fi*3.+t*.06),4)),1.4);
    float flare=pow(max(0.,sin(t*.13+fi*2.39)),36.);
    I+=(exp(-d*1.25)*(.12+3.9*fan)+exp(-d*d*1.6)*(1.6*knot+.2))*(.8+.35*sin(t*.4+fi*4.))+flare*exp(-d*d*2.2)*5.;
    float sp=length(q-vec2(.62*sin(fi*3.1),.5*cos(fi*2.3)))+(bend-.5)*.55,sp2=length(q+vec2(.8*cos(fi*1.7),.42*sin(fi*4.)))*1.5+(bend-.5)*.6;
    I*=1.-.95*(1.-flare)*max(smoothstep(.42,.24,sp),smoothstep(.42,.26,sp2));
  }
  // flares: a white flash, two ribbons that slide apart, and a shock wave rolling out across the surface
  for(int k=0;k<2;k++){
    float A=t-uFlare[k].w;if(A<0.||A>18.)continue;
    vec3 c=uFlare[k].xyz,e=normalize(cross(vec3(.3,1.,.2),c)),f=cross(c,e);float d=length(n-c);vec2 q=vec2(dot(n-c,e),dot(n-c,f));
    float rise=smoothstep(0.,.35,A)*exp(-max(A-.35,0.)*.36),flick=.8+.35*vn(vec3(A*9.,fi_(k),0.));
    float rib=exp(-pow((abs(q.x+.01*sin(q.y*60.))-.010-.0055*A)/.0065,2.))*exp(-pow(q.y/.085,2.))*(.4+1.4*vn(vec3(q*90.,A*.7)));
    float R=.04+A*.1,front=exp(-pow((d-R-.012*(curl-.5))/(.011+.0035*A),2.))*exp(-A*.24);
    I*=1.-.38*smoothstep(R,R-.2,d)*smoothstep(.05,.12,d)*exp(-A*.22);
    I+=rise*flick*(6.*exp(-d*d/.0009)+1.1*exp(-d*d/.013))+6.*rib*smoothstep(0.,.8,A)*exp(-A*.2)+front*(.5+1.5*curl)*1.15;
  }
  I*=.85+.7*pow(1.-mu,2.4);                                // limb brightening
  I+=.55*pow(1.-mu,9.)*(.6+.8*curl);
  gl_FragColor=vec4(gold(I)*mix(1.05,1.2,on),1.);
}`;

const coronaFrag = /* glsl */`
${TRACE}
${NOISE}
varying vec2 vUv;uniform float uTime,uNear;uniform vec4 uCme[2];
void main(){
  vec2 p=(vUv-.5)*2.;float r=length(p)*6.;if(r>6.)discard;
  vec2 d=p/max(length(p),1e-4);float x=max(r-.985,0.),edge=smoothstep(.955,1.,r),t=uTime;
  if(rtOn()<.5){gl_FragColor=vec4(vec3(1.,.5,.09)*(exp(-x*8.)*.5+exp(-x*2.2)*.1)*smoothstep(6.,3.,r)*edge,1.);return;}
  // fine rays rooted at the edge, with gas streaming outward along them
  float broad=smoothstep(.34,.68,fbm(vec3(d*2.7,t*.013),4)),ray=fbm(vec3(d*13.,t*.03),4),hair=pow(ridged(vec3(d*38.,x*.6-t*.03),3),2.);
  float run=fbm(vec3(d*9.,log(r+.12)*7.-t*.42),4);
  float g=exp(-x*15.)*(.55+.9*hair)+exp(-x*5.2)*(.1+1.15*broad*ray)*(.45+1.1*hair)*(.5+run)+exp(-x*1.9)*.17*broad*broad*(.3+1.2*run)*(.5+hair);
  // an eruption leaves the Sun as a glowing loop: bright front, dark hollow, and a dense core behind it
  float blast=0.,ember=0.;
  for(int k=0;k<2;k++){
    float A=uCme[k].z;if(A<0.||A>16.||uCme[k].w<.05)continue;
    float ca=max(dot(d,uCme[k].xy),0.),reach=A*(.2+.012*A),lobe=pow(ca,3.4),Rf=1.+reach*lobe,thick=.03+.055*reach,cone=smoothstep(.45,.9,ca);
    float grain=.35+1.5*fbm(vec3(d*21.,r*5.-t*.3),4)*(.5+hair),fade=exp(-A*.2)*smoothstep(0.,.7,A)*uCme[k].w;
    blast+=cone*fade*grain*(exp(-pow((r-Rf)/thick,2.))*1.5+.3*smoothstep(Rf,Rf-reach*.5,r)*smoothstep(1.,1.+reach*.3,r));
    ember+=cone*fade*exp(-pow((r-1.-reach*.5*lobe)/(.05+reach*.14),2.))*pow(ridged(vec3(d*17.,r*4.-t*.35),4),2.2)*2.2;
  }
  g*=smoothstep(6.,3.2,r)*edge;blast*=smoothstep(6.,4.,r)*edge;ember*=smoothstep(6.,4.,r)*edge;
  gl_FragColor=vec4(mix(vec3(1.,.40,.05),vec3(1.,.66,.2),exp(-x*7.))*g*mix(1.3,.66,uNear)+vec3(1.,.55,.16)*blast+vec3(1.,.2,.03)*ember,1.);
}`;

/** Thin arcs merged into one mesh. Each arc: { n: foot direction, side: along the arc, wide, high, lean, thick, id }. */
function arcs(list, seg, ring) {
  const pos = [], nor = [], uv = [], index = [], v = new V3();
  for (const a of list) {
    const pts = Array.from({ length: 21 }, (_, i) => {
      const f = i / 20, s = Math.sin(f * Math.PI), up = 0.985 + Math.pow(s, a.shape || 1) * a.high;
      v.copy(a.n).addScaledVector(a.side, (f * 2 - 1) * a.wide * (1 + (a.puff || 0) * s)).addScaledVector(a.lean, s).normalize().multiplyScalar(up);
      if (a.rough) v.add(new V3(Math.sin(f * 11 + a.id * 9), Math.sin(f * 14 + a.id * 17), Math.sin(f * 9 + a.id * 23)).multiplyScalar(a.rough * s));
      return v.clone();
    });
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, a.thick, ring), base = pos.length / 3, { position: P, normal: N, uv: U } = tube.attributes;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(U.getX(i), a.id); }
    for (const i of tube.index.array) index.push(base + i);
    tube.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  return g;
}

export function createSun({ scene, shared, R, sphere, coarse }) {
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const dir = (lat, lon) => { const a = (lat * Math.PI) / 180, b = (lon * Math.PI) / 180; return new V3(Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b)); };
  // sunspot groups sit in two belts, north and south of the equator
  const spots = [[15, 18, 0.085], [-18, 58, 0.07], [22, 97, 0.06], [-11, 140, 0.095], [12, 182, 0.075], [-24, 226, 0.06], [18, 272, 0.09], [-14, 318, 0.075], [27, 335, 0.05], [-27, 100, 0.05], [8, 60, 0.045], [-6, 270, 0.05]].map(([la, lo, w]) => { const d = dir(la, lo); return new THREE.Vector4(d.x, d.y, d.z, w); });
  const flares = { value: [new THREE.Vector4(0, 1, 0, -99), new THREE.Vector4(0, 1, 0, -99)] };   // direction and starting time
  const mesh = new THREE.Mesh(sphere, new THREE.ShaderMaterial({ vertexShader: surfaceVert, fragmentShader: sunFrag, uniforms: { ...shared, uSpot: { value: spots }, uFlare: flares } }));
  mesh.scale.setScalar(R);
  const frame = (n, turn) => { const e = new V3(0, 1, 0).cross(n).normalize(); return e.applyAxisAngle(n, turn); };
  const glow = o => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, ...o });

  // Coronal loops over the active regions: many hair-thin arcs at slightly different angles ----------
  const loops = [], per = coarse ? 8 : 40;
  spots.forEach((s, k) => {
    const n = new V3(s.x, s.y, s.z), base = rnd() * 3;
    for (let j = 0; j < per; j++) {
      const f = j / per, side = frame(n, base + (rnd() - 0.5) * 1.5), wide = s.w * (0.3 + 1.15 * f), across = new V3().crossVectors(n, side);
      const root = n.clone().addScaledVector(side, (rnd() - 0.5) * s.w * 0.7).addScaledVector(across, (rnd() - 0.5) * s.w * 0.9).normalize();
      loops.push({ n: root, side, wide, high: wide * (0.75 + rnd() * 0.9) + 0.012, lean: across.multiplyScalar((rnd() - 0.5) * wide), thick: 0.00075 + rnd() * 0.0011, id: k + rnd() * 0.95 });
    }
  });
  const loopMesh = new THREE.Mesh(arcs(loops, 30, 5), glow({ uniforms: { ...shared, uFlare: flares }, vertexShader: surfaceVert, fragmentShader: `${TRACE}${NOISE}varying vec3 vW,vN,vP;varying vec2 vUv;uniform float uTime;uniform vec4 uFlare[2];void main(){
    float hot=0.;for(int k=0;k<2;k++){float A=uTime-uFlare[k].w,q=length(normalize(vP)-uFlare[k].xyz);if(A>0.&&A<18.)hot+=smoothstep(.2,1.6,A)*exp(-A*.2)*exp(-q*q/.012);}
    float g=floor(vUv.y),j=fract(vUv.y),life=pow(.5+.5*sin(uTime*(.1+.05*j)+j*31.),1.5),f=abs(dot(normalize(vN),normalize(cameraPosition-vW)));
    float flow=vn(vec3(vUv.x*11.-uTime*(.5+j)*sign(sin(j*91.)),j*57.,g)),foot=.75+1.5*pow(abs(vUv.x*2.-1.),5.),flare=pow(max(0.,sin(uTime*.13+g*2.39)),20.);
    gl_FragColor=vec4(mix(vec3(1.,.44,.05),vec3(1.,.82,.4),flow*flow+flare)*f*(.12+1.1*flow*flow+flare*1.6)*(life+hot*2.4)*foot*(.95+hot*2.),1.);}` }));
  loopMesh.renderOrder = 3; mesh.add(loopMesh);

  const plumes = createProminences(mesh, [[24, 40, 0.24, 0.30, 0.4], [-31, 120, 0.20, 0.24, 1.9], [9, 205, 0.27, 0.34, 0.9], [38, 290, 0.21, 0.26, 2.4], [-20, 345, 0.25, 0.32, 0.1], [-4, 80, 0.19, 0.25, 1.2]].map(([la, lo, wide, high, turn]) => { const n = dir(la, lo); return { n, side: frame(n, turn), wide, high }; }), shared, coarse);

  // Spray: plasma thrown up by a flare in strands. It slows under the Sun's gravity, cools from white to red, and rains back.
  const many = coarse ? 5000 : 26000, r1 = new Float32Array(many * 3), r2 = new Float32Array(many * 2);
  for (let i = 0; i < many; i++) { const strand = Math.floor(Math.random() * 420); let h = strand * 12.9898; const hash = () => { h = Math.sin(h * 1.31 + 4.7) * 43758.5453; return (h -= Math.floor(h)); }; r1.set([hash(), hash(), hash()], i * 3); r2.set([Math.random(), Math.random()], i * 2); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(r1, 3)); fg.setAttribute('rnd', new THREE.BufferAttribute(r2, 2));
  const sprayU = { ...shared, uFlare: flares, uPx: { value: 1 } };
  const spray = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: sprayU,
    vertexShader: `attribute vec2 rnd;uniform float uTime,uPx;uniform vec4 uFlare[2];varying vec4 vC;void main(){
      vec4 F=gl_VertexID%2==0?uFlare[0]:uFlare[1];float A=uTime-F.w-.25-rnd.x*2.6,v=.12+.36*position.x*position.x,life=2.*v/.062;
      vec3 c=F.xyz,e=normalize(cross(vec3(.3,1.,.2),c)),f=cross(c,e);float a=position.y*6.2832+.25*A*(position.z-.5),s=.03+.2*position.z;
      float h=v*A-.031*A*A;vec3 p=normalize(c+(e*cos(a)+f*sin(a))*(s*(1.-exp(-A*.5))+.035*(rnd.y-.5)))*(1.+max(h,0.));
      vec4 q=modelViewMatrix*vec4(p,1.);float on=step(0.,A)*step(0.,h),cool=clamp(A/life,0.,1.);
      vC=vec4(mix(mix(vec3(1.,.93,.75),vec3(1.,.5,.1),smoothstep(0.,.3,cool)),vec3(1.,.13,.02),smoothstep(.3,.9,cool)),on*smoothstep(0.,.2,A)*smoothstep(1.,.8,cool));
      gl_Position=on>.5?projectionMatrix*q:vec4(9.,9.,9.,1.);gl_PointSize=uPx*clamp(64./-q.z,1.,2.6)*(.6+.8*rnd.y);}`,
    fragmentShader: 'varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC.rgb*exp(-d*d*2.8)*vC.a*.8,1.);}' }));
  spray.frustumCulled = false; spray.renderOrder = 4; mesh.add(spray);

  const filament = createFilament(mesh, shared, coarse);

  const coronaU = { ...shared, uNear: { value: 0 }, uCme: { value: [new THREE.Vector4(1, 0, -1, 0), new THREE.Vector4(1, 0, -1, 0)] } };
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glow({ vertexShader: surfaceVert, fragmentShader: coronaFrag, uniforms: coronaU }));
  corona.scale.setScalar(R * 12);

  // Solar wind: particles leave in every direction and trail into a spiral, because the Sun turns beneath them.
  const n = coarse ? 4000 : 60000, at0 = new Float32Array(n * 3), vary = new Float32Array(n * 2), v = new V3();
  for (let i = 0; i < n; i++) { v.randomDirection(); v.y *= 0.62; v.normalize(); at0.set([v.x, v.y, v.z], i * 3); vary.set([Math.random(), 0.35 + Math.random() ** 2], i * 2); }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(at0, 3)); wg.setAttribute('rnd', new THREE.BufferAttribute(vary, 2));
  const windU = { ...shared, uPx: { value: 1 }, uAmt: { value: 1 } };
  const wind = new THREE.Points(wg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: windU,
    vertexShader: `attribute vec2 rnd;uniform float uTime,uPx,uAmt;varying float vA;void main(){
      float f=fract(rnd.x+uTime*.034*rnd.y),r=${R.toFixed(1)}*(1.01+f*(.8+3.6*f)),a=-f*1.5+uTime*.01;vec3 d=position;
      d=vec3(cos(a)*d.x-sin(a)*d.z,d.y,sin(a)*d.x+cos(a)*d.z);vec4 p=modelViewMatrix*vec4(d*r,1.);
      vA=smoothstep(0.,.05,f)*pow(1.-f,2.2)*uAmt;gl_Position=projectionMatrix*p;gl_PointSize=uPx*clamp(44./-p.z,.9,1.9)*(.6+.6*rnd.y);}`,
    fragmentShader: 'varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.58,.16)*exp(-d*d*3.)*vA*.34,1.);}' }));
  wind.frustumCulled = false; wind.renderOrder = 4;
  scene.add(mesh, corona, wind);

  // One flare at a time, every few seconds, from a sunspot group the camera can see (or wherever the Sun is clicked).
  let turn = 0, due = 3; const dirNow = new V3(), right = new V3(), up = new V3(), toward = new V3();
  const ignite = local => { flares.value[turn].set(local.x, local.y, local.z, shared.uTime.value); turn = 1 - turn; due = shared.uTime.value + 5.5 + Math.random() * 4; };
  return {
    mesh, extras: [loopMesh, spray, wind, filament.mesh, ...plumes.meshes],
    /** Set off a flare at a point in the scene. */
    flare(point) { ignite(mesh.worldToLocal(point.clone()).normalize()); },
    /** Tear a whole filament loose, towards the side of the picture that `point` is on. */
    erupt(point) { const root = filament.erupt(right, up, toward, point && dirNow.copy(point).dot(right) > 0 ? -1 : 1); ignite(root); },
    update(spin, camera, at, px) {
      mesh.rotation.y = ((spin / 25.38) % 1) * Math.PI * 2; corona.lookAt(camera.position); windU.uPx.value = px;
      coronaU.uNear.value = Math.max(0, 1 - Math.abs(at - 1)); windU.uAmt.value = Math.max(0.35, 1 - Math.max(0, Math.abs(at - 1) - 0.4));
      wind.visible = at < STOP.all + 0.7; loopMesh.visible = spray.visible = at < 3 || at > STOP.last - 0.5; plumes.update(spray.visible, camera); sprayU.uPx.value = px;
      toward.copy(camera.position).normalize();
      if (shared.uTime.value > due && spray.visible) {
        const seen = spots.map(s => ({ s, f: dirNow.set(s.x, s.y, s.z).applyQuaternion(mesh.quaternion).dot(toward) })).filter(o => o.f > -0.1), rim = seen.filter(o => o.f < 0.55), list = rim.length && Math.random() < 0.65 ? rim : seen;
        if (list.length) ignite(list[Math.floor(Math.random() * list.length)].s); else due += 1;
      }
      const face = Math.abs(at - 1) < 0.9; filament.update(face); if (face && at === 1 && filament.idle && shared.uTime.value > 2) this.erupt();
      right.setFromMatrixColumn(corona.matrixWorld, 0).normalize(); up.setFromMatrixColumn(corona.matrixWorld, 1).normalize();
      flares.value.forEach((f, k) => { dirNow.set(f.x, f.y, f.z).applyQuaternion(mesh.quaternion); const x = dirNow.dot(right), y = dirNow.dot(up), l = Math.hypot(x, y) || 1; coronaU.uCme.value[k].set(x / l, y / l, shared.uTime.value - f.w, dirNow.dot(toward) > -0.35 ? l ** 3 : 0); });
    }
  };
}
