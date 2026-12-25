import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { createEjection } from './cme.js';

// Figures from NASA's planetary fact sheets (https://nssdc.gsfc.nasa.gov/planetary/factsheet/).
// gases: [name, percent, colour]. layers: [name, height range, colour], lowest first.
const G = { n2: '#7f9cf5', o2: '#7fe0d2', co2: '#e8b27a', h2: '#f0d9a8', he: '#e59ab0', ch4: '#6fd0e8', ar: '#b79bea', rest: '#8a8a94' };
export const AIR = {
  mercury: { text: 'Almost nothing: a few stray atoms knocked loose by sunlight and meteoroids. With no air to spread heat, day and night are 600 degrees apart.', facts: [['Pressure', 'About zero'], ['Day to night', '430 to −180 °C']] },
  venus: { text: 'A crushing blanket of carbon dioxide under clouds of sulphuric acid. It traps so much heat that Venus is the hottest planet.', gases: [['Carbon dioxide', 96.5, G.co2], ['Nitrogen', 3.5, G.n2]], facts: [['Surface pressure', '92 × Earth’s'], ['Average temperature', '464 °C']],
    layers: [['Clouds and lower air', 'to 70 km', '#f2c879'], ['Mesosphere', 'to 110 km', '#e39a62'], ['Thermosphere', 'above that', '#a8658c']] },
  earth: { text: 'The only air we know of that is kept rich in oxygen by living things.', gases: [['Nitrogen', 78.08, G.n2], ['Oxygen', 20.95, G.o2], ['Argon and others', 0.97, G.ar]], facts: [['Surface pressure', '1,014 millibars'], ['Average temperature', '15 °C']],
    layers: [['Troposphere: weather', 'to 12 km', '#7fc4ff'], ['Stratosphere: ozone', 'to 50 km', '#5a8dff'], ['Mesosphere: meteors burn up', 'to 85 km', '#7a66e8'], ['Thermosphere: auroras', 'to 600 km', '#57d6a0']] },
  moon: { text: 'So thin that its atoms rarely meet: helium, neon, hydrogen and argon, blown in by the solar wind or leaking from the rock.', facts: [['Pressure', '3 million billionths of a bar'], ['Temperature', '−178 to 117 °C']] },
  mars: { text: 'Thin, dusty carbon dioxide. A person would need a pressure suit, yet its winds raise storms that can cover the whole planet.', gases: [['Carbon dioxide', 95.1, G.co2], ['Nitrogen', 2.59, G.n2], ['Argon and others', 2.31, G.ar]], facts: [['Surface pressure', '6.4 millibars'], ['Average temperature', '−59 °C']],
    layers: [['Lower air: dust and clouds', 'to 40 km', '#e6a06e'], ['Mesosphere', 'to 100 km', '#b8737f'], ['Thermosphere', 'to 200 km', '#7a66b8']] },
  jupiter: { text: 'No ground, only gas that thickens into liquid. The bands are clouds of ammonia ice, stretched out by jet streams.', gases: [['Hydrogen', 89.8, G.h2], ['Helium', 10.2, G.he]], facts: [['Temperature at 1 bar', '−108 °C'], ['Trace gases', 'Methane, ammonia']],
    layers: [['Troposphere: clouds', 'to 50 km', '#f0c48c'], ['Stratosphere', 'to 320 km', '#c98a6a'], ['Thermosphere: auroras', 'to 1,000 km', '#6f7be0']] },
  saturn: { text: 'Like Jupiter’s air but colder, with a haze that softens its bands.', gases: [['Hydrogen', 96.3, G.h2], ['Helium', 3.25, G.he], ['Methane and others', 0.45, G.ch4]], facts: [['Temperature at 1 bar', '−139 °C'], ['Fastest winds', 'About 1,800 km/h']] },
  uranus: { text: 'Methane high in the air soaks up red light, which leaves the planet blue-green.', gases: [['Hydrogen', 82.5, G.h2], ['Helium', 15.2, G.he], ['Methane', 2.3, G.ch4]], facts: [['Temperature at 1 bar', '−197 °C'], ['Fastest winds', '900 km/h']] },
  neptune: { text: 'The fastest winds in the solar system drive clouds of frozen methane across a deep blue sky.', gases: [['Hydrogen', 80, G.h2], ['Helium', 19, G.he], ['Methane', 1.5, G.ch4]], facts: [['Temperature at 1 bar', '−201 °C'], ['Fastest winds', '2,100 km/h']] },
  pluto: { text: 'A thin veil of nitrogen with blue haze. As Pluto drifts away from the Sun, the air slowly freezes onto the ground.', gases: [['Nitrogen', 99, G.n2], ['Methane', 0.5, G.ch4], ['Others', 0.5, G.rest]], facts: [['Surface pressure', '13 millionths of a bar'], ['Surface temperature', '−247 to −233 °C']] }
};
// tilt = angle between magnetic and spin axis (degrees), off = how far the field sits from the planet's centre (radii),
// nose = where the solar wind is held off, in planet radii (squeezed on screen).
export const FIELD = {
  mercury: { tilt: 0, off: 0.17, nose: 1.5, text: 'Weak, about 1% of Earth’s, but enough to hold off the solar wind just above the ground.', facts: [['At the surface', '0.0025 to 0.007 gauss'], ['Tilt from spin', '0°']] },
  earth: { tilt: 9.4, off: 0.076, nose: 10, text: 'Molten iron churning in the core makes this shield. It turns the solar wind aside, traps particles in two belts and steers some to the poles, where they light the auroras.', facts: [['At the surface', '0.24 to 0.66 gauss'], ['Tilt from spin', 'About 9°'], ['Reach towards the Sun', '10 Earth radii']] },
  jupiter: { tilt: 9.4, off: 0.119, nose: 60, text: 'The mightiest of any planet, about 20,000 times Earth’s in total. If we could see it, it would look bigger than the full Moon in our sky.', facts: [['At the cloud tops', '4 to 13 gauss'], ['Tilt from spin', '9.4°']] },
  saturn: { tilt: 0, off: 0.038, nose: 22, text: 'Lined up almost perfectly with the planet’s spin, which no theory fully explains.', facts: [['At the cloud tops', '0.18 to 0.84 gauss'], ['Tilt from spin', '0°'], ['Total strength', 'About 590 × Earth’s']] },
  uranus: { tilt: 58.6, off: 0.352, nose: 18, text: 'Tipped far over and off-centre, so it tumbles like a badly thrown ball as the planet turns.', facts: [['At the cloud tops', '0.1 to 1 gauss'], ['Tilt from spin', '58.6°'], ['Off-centre by', '35% of the radius']] },
  neptune: { tilt: 46.9, off: 0.485, nose: 24, text: 'Another lopsided field, made not in a metal core but in a thin shell of salty, high-pressure fluid.', facts: [['At the cloud tops', '0.1 to 0.9 gauss'], ['Tilt from spin', '46.9°'], ['Off-centre by', 'Almost half the radius']] }
};

const SQUASH = 0.36;          // distances above the surface are drawn at this fraction, so the whole shield fits on screen
const add = o => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, ...o });
// A dipole field line is r = L cos^2(latitude). The solar wind squashes it on the day side and drags it out on the night side.
const BEND = `uniform mat3 uMag;uniform vec3 uPos,uSun,uOff;uniform float uR,uTime,uAmt,uSq;
vec3 bend(vec3 m){vec3 p=uMag*m;float r=length(p);p*=(1.+(r-1.)*${SQUASH})/r;p+=uOff*smoothstep(3.,1.,r);float x=dot(p,uSun),l=length(p),s=smoothstep(1.15,3.2,l);vec3 q=p-uSun*x;
  x=x>0.?x*(1.-(.24+.30*uSq)*s):x*(1.+(1.5+.8*uSq)*s*s);q*=1.-(.10+.12*uSq)*s;q+=uSq*s*.05*vec3(sin(uTime*9.+x*3.),cos(uTime*8.+x*4.),sin(uTime*7.+x*2.));float far=smoothstep(1.2,4.5,l);q+=far*.055*vec3(sin(uTime*.55+x*1.1),cos(uTime*.47+x*.9),sin(uTime*.61+x*1.3));x*=1.+far*.035*sin(uTime*.42+l*.8);return uPos+uR*(q+uSun*x);}`;

export function createFields(scene, { shared, coarse }) {
  const U = { uTime: shared.uTime, uMag: { value: new THREE.Matrix3() }, uPos: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uOff: { value: new THREE.Vector3() }, uR: { value: 1 }, uAmt: { value: 0 }, uPx: { value: 1 }, uSq: { value: 0 }, uSnap: { value: 0 }, uFront: { value: 30 }, uCloud: { value: 0 }, uNose: { value: 3 }, uPix: { value: 0.001 } }, eject = createEjection(scene, shared, coarse);
  const group = new THREE.Group(); group.visible = false; scene.add(group);

  // field lines: smooth glowing ribbons, brightest where a loop is seen face on, so that the nested shells read clearly
  const SEG = 72, own = [], ids = [], ix = [];
  [[1.32, 10], [1.75, 14], [2.4, 18], [3.4, 20], [4.9, 22], [7.2, 22]].forEach(([L, n], shell) => {
    for (let j = 0; j < n; j++) { const lon = ((j + 0.5 * (shell % 2)) / n) * Math.PI * 2, id = Math.random(), o = ids.length / 2; for (let k = 0; k <= SEG; k++) for (const s of [-1, 1]) { own.push(L, lon, k / SEG, s); ids.push(id, shell / 5); } for (let k = 0; k < SEG; k++) { const q = o + k * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
  });
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((own.length / 4) * 3), 3)); lg.setAttribute('own', new THREE.Float32BufferAttribute(own, 4)); lg.setAttribute('info', new THREE.Float32BufferAttribute(ids, 2)); lg.setIndex(ix);
  const lines = new THREE.Mesh(lg, add({ uniforms: U, vertexShader: `${BEND}attribute vec4 own;attribute vec2 info;uniform float uPix;varying vec4 vI;varying float vT,vF;
      vec3 at(float t){float top=acos(sqrt(1./own.x)),la=mix(-top,top,t),r=own.x*cos(la)*cos(la);return bend(vec3(r*cos(la)*cos(own.y),r*sin(la),r*cos(la)*sin(own.y)));}
      void main(){vec3 w=at(own.z),T=at(min(own.z+.012,1.))-at(max(own.z-.012,0.)),V=cameraPosition-w;float far=length(V);V/=far;vec3 S=normalize(cross(T,V)+1e-6);
        vF=abs(dot(normalize(uMag*vec3(-sin(own.y),0.,cos(own.y))),V));vI=vec4(own.z,info.x,info.y,own.w);vT=dot(w-uPos,uSun)/uR;w+=S*own.w*uPix*far*mix(3.4,6.2,vF)*(1.+.7*uSq);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `varying vec4 vI;varying float vT,vF;uniform float uTime,uAmt,uSq,uSnap;void main(){float y=vI.w*vI.w,core=exp(-y*26.),glow=exp(-y*4.2)*(1.-y);
      float p=fract(vI.x*1.35-uTime*.11+vI.y),pulse=pow(p,5.)*smoothstep(1.,.86,p)*1.5,q2=fract(vI.x*2.4-uTime*.17+vI.y*7.),spark=pow(q2,16.)*smoothstep(1.,.95,q2),pole=pow(abs(vI.x*2.-1.),5.),face=.07+.93*pow(vF,2.4);
      vec3 c=mix(mix(vec3(.30,.95,1.),vec3(.16,.44,1.),smoothstep(0.,.55,vI.z)),vec3(.50,.24,1.),smoothstep(.45,1.,vI.z));c=mix(c,vec3(.82,.95,1.),pole*.65);
      float front=-9.+8.2*uSnap,snap=exp(-pow((vT-front)*1.1,2.))*step(.01,uSnap)*step(uSnap,.995)*smoothstep(.35,.8,vI.z);
      c=mix(c,vec3(1.,.42,.30),uSq*.55*smoothstep(.6,2.6,vT));c=mix(c,vec3(.80,.34,1.),uSq*.5*smoothstep(-.5,-4.,vT));
      float a=(.26+.48*pole+.22*uSq)*face*(.82+.18*sin(uTime*.8+vI.y*40.))+pulse*(.22+1.15*face)*(1.-.45*uSq);
      gl_FragColor=vec4((c*(core*.95+glow*.30)*a+vec3(1.,.95,.9)*core*(pulse*.55+spark*1.5)*face+vec3(1.,.6,1.)*(core+glow*.6)*snap*3.)*uAmt*smoothstep(0.,.10,uAmt*1.35-vI.z*.32-min(vI.x,1.-vI.x)*1.9)*smoothstep(0.,.035,vI.x)*smoothstep(1.,.965,vI.x),1.);}` }));

  // radiation belts: particles that bounce between the poles while drifting round
  const n = coarse ? 5000 : 30000, a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = Math.random();
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); bg.setAttribute('rnd', new THREE.BufferAttribute(a, 4));
  const belts = new THREE.Points(bg, add({ uniforms: U, vertexShader: `${BEND}attribute vec4 rnd;uniform float uPx;varying vec4 vC;void main(){
      float outer=step(.42,rnd.x),L=mix(1.45+.95*rnd.y,3.5+2.1*rnd.y,outer),top=acos(sqrt(1./L))*(.25+.55*rnd.z),la=top*sin(uTime*(1.1+rnd.w)+rnd.w*40.);
      float lon=rnd.z*61.+rnd.w*17.+uTime*(outer>.5?.10:-.07)*(1.+rnd.y),r=L*cos(la)*cos(la);vec3 m=vec3(r*cos(la)*cos(lon),r*sin(la),r*cos(la)*sin(lon));
      vec4 v=viewMatrix*vec4(bend(m),1.);vC=vec4(mix(vec3(1.,.42,.16),vec3(.25,.75,1.),outer),uAmt*(.35+.65*rnd.w));gl_Position=projectionMatrix*v;gl_PointSize=uPx*clamp(uR*7./-v.z,1.,2.4);}`,
    fragmentShader: 'varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC.rgb*exp(-d*d*2.6)*vC.a*.42,1.);}' }));

  // the edge of the shield, using the shape measured by Shue and colleagues: r = r0 (2 / (1 + cos t))^0.58, and the shock ahead of it
  const NOSE = 3.05;
  const wall = (r0, power, reach) => {
    const T = 70, F = 96, p = [], uv = [], ix = [];
    for (let i = 0; i <= T; i++) for (let j = 0; j <= F; j++) { const t = (i / T) * reach, f = (j / F) * Math.PI * 2, r = r0 * (2 / (1 + Math.cos(t))) ** power; p.push(r * Math.cos(t), r * Math.sin(t) * Math.cos(f), r * Math.sin(t) * Math.sin(f)); uv.push(i / T, j / F); }
    for (let i = 0; i < T; i++) for (let j = 0; j < F; j++) { const q = i * (F + 1) + j; ix.push(q, q + 1, q + F + 1, q + 1, q + F + 2, q + F + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
  };
  const skin = (colour, gain, only = 0) => add({ uniforms: { ...U, uCol: { value: new THREE.Vector3(...colour) }, uGain: { value: gain }, uOnly: { value: only } },
    vertexShader: 'varying vec3 vN,vW,vP;varying vec2 vUv;void main(){vUv=uv;vP=position;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `${NOISE}varying vec3 vN,vW,vP;varying vec2 vUv;uniform vec3 uCol;uniform float uTime,uAmt,uGain,uSq;uniform float uOnly,uCloud;void main(){float f=1.-abs(dot(normalize(vN),normalize(cameraPosition-vW))),an=vUv.y*6.2831853;
      vec3 q=vec3(cos(an)*9.,sin(an)*9.,vUv.x*3.2-uTime*.30);float st=pow(vn(q*vec3(6.,6.,1.3)),3.)*1.1+pow(vn(q*vec3(15.,15.,1.8)+7.),4.)*1.5,soft=smoothstep(.12,.72,f)*smoothstep(1.,.80,f);
      float hit=uSq*smoothstep(.42,0.,vUv.x)*(.25+1.6*pow(vn(vec3(vP*2.6+uTime*1.4)),2.));
      gl_FragColor=vec4((uCol*st*soft*(.34+.3*uSq)+mix(uCol,vec3(1.,.8,.6),.5)*hit*(.25+soft)*.8)*mix(1.,uCloud,uOnly)*smoothstep(1.,.5,vUv.x)*smoothstep(.4,3.,length(cameraPosition-vW))*uGain*uAmt,1.);}` });
  const shield = new THREE.Group(), pause = new THREE.Mesh(wall(NOSE, 0.58, 2.25), skin([0.24, 0.5, 1], 0.36)), shock = new THREE.Mesh(wall(NOSE * 1.36, 0.7, 1.9), skin([1, 0.55, 0.24], 0.5, 1)); shield.add(pause, shock);

  // solar wind: streams from the Sun that slide round the shield instead of hitting the planet
  const w = coarse ? 4000 : 22000, wr = new Float32Array(w * 4); for (let i = 0; i < w * 4; i++) wr[i] = Math.random();
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(w * 3), 3)); wg.setAttribute('rnd', new THREE.BufferAttribute(wr, 4));
  const flowing = cloud => new THREE.Points(wg, add({ uniforms: U, vertexShader: `${NOISE}attribute vec4 rnd;uniform float uTime,uAmt,uPx,uR,uNose,uFront,uCloud,uSq;varying vec4 vC;void main(){
      float f=fract(rnd.x+uTime*(.075+.03*rnd.y)),x=${cloud ? 'uFront+7.5*rnd.x*rnd.x+.35*sin(rnd.w*31.+uTime)' : '10.-20.*f'},rho=${cloud ? '8.6*sqrt(rnd.z)*mix(1.,.42,smoothstep(3.,20.,x))' : '7.5*sqrt(rnd.z)'},an=rnd.w*6.2832+${cloud ? '.3*sin(x*.8+uTime*.4)' : '0.'};
      ${cloud ? 'x-=.05*rho*rho*smoothstep(12.,2.,x)*.4;' : ''}
      float lift=max(0.,uNose*1.04-x)*(5.6-min(max(0.,uNose-x),9.)*.12)*(1.-.35*uSq),wide=sqrt(rho*rho+lift),graze=exp(-pow((wide-sqrt(lift))/.6,2.))*step(x,uNose);
      vec3 p=vec3(x,cos(an)*wide,sin(an)*wide);${cloud ? 'float lump=smoothstep(.36,.72,fbm(vec3(p.yz*.55,p.x*.45-uTime*.1),4));' : ''}
      vec4 v=modelViewMatrix*vec4(p,1.);
      ${cloud ? 'vC=vec4(mix(vec3(1.,.30,.07),vec3(1.,.78,.36),lump*.7+graze*.6),uCloud*uAmt*(.05+.42*lump)*(1.+1.6*graze)*smoothstep(1.,7.,-v.z/uR)*smoothstep(-11.,-6.,x));' : 'vC=vec4(1.,.66,.3,smoothstep(0.,.08,f)*smoothstep(1.,.75,f)*uAmt*(.3+.7*rnd.y)*(1.+1.6*graze)*.7);'}
      gl_Position=projectionMatrix*v;gl_PointSize=uPx*clamp(uR*${cloud ? '8.' : '6.'}/-v.z,.9,${cloud ? '3.' : '2.'});}`,
    fragmentShader: 'varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC.rgb*exp(-d*d*2.8)*vC.a*.5,1.);}' }));
  const sw = coarse ? 1800 : 7500, sr = new Float32Array(sw * 8), st = new Float32Array(sw * 2); for (let i = 0; i < sw; i++) { for (let k = 0; k < 4; k++) sr[i * 8 + k] = sr[i * 8 + 4 + k] = Math.random(); st[i * 2 + 1] = 1; }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sw * 6), 3)); sg.setAttribute('rnd', new THREE.BufferAttribute(sr, 4)); sg.setAttribute('tip', new THREE.BufferAttribute(st, 1));
  const wind = new THREE.LineSegments(sg, add({ uniforms: U, vertexShader: `attribute vec4 rnd;attribute float tip;uniform float uTime,uAmt,uNose,uSq;varying vec4 vC;void main(){
      float f=fract(rnd.x+uTime*(.075+.03*rnd.y)),x=10.-20.*f+tip*(.22+.5*rnd.y)*(1.+uSq),rho=7.8*sqrt(rnd.z),an=rnd.w*6.2832;
      float lift=max(0.,uNose*1.04-x)*(5.6-min(max(0.,uNose-x),9.)*.12)*(1.-.35*uSq),wide=sqrt(rho*rho+lift),graze=exp(-pow((wide-sqrt(lift))/.7,2.))*step(x,uNose);
      vC=vec4(mix(vec3(1.,.60,.24),vec3(.62,.72,1.),graze*.55),smoothstep(0.,.08,f)*smoothstep(1.,.7,f)*uAmt*(.07+.55*pow(rnd.y,3.))*(1.+2.2*graze)*(1.-tip));gl_Position=projectionMatrix*modelViewMatrix*vec4(x,cos(an)*wide,sin(an)*wide,1.);}`,
    fragmentShader: 'varying vec4 vC;void main(){gl_FragColor=vec4(vC.rgb*vC.a*.85,1.);}' })), storm = flowing(true); shield.add(storm);
  shield.add(wind); group.add(lines, belts, shield);
  group.traverse(o => { o.frustumCulled = false; o.renderOrder = 4; });

  // layers of air, drawn much thicker than life, around the edge of the planet
  const airU = { uC: { value: new THREE.Vector3() }, uRad: { value: 1 }, uShow: { value: 0 }, uCount: { value: 0 }, uCols: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uTime: shared.uTime, uEarth: { value: 0 }, uAxis: { value: new THREE.Vector3(0, 1, 0) } };
  const air = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), add({ uniforms: airU, vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `${NOISE}varying vec3 vW;uniform vec3 uC,uCols[4],uAxis;uniform float uRad,uShow,uTime,uEarth;uniform int uCount;
    void main(){
      if(!gl_FrontFacing)discard;
      vec3 o=cameraPosition-uC,d=normalize(vW-cameraPosition),q=o-d*dot(o,d);float b=length(q)/uRad,px=max(fwidth(b),1e-4),step_=.062*uShow,x=(b-1.)/max(step_,1e-4),top=float(uCount);
      if(b<.9||x>top+.6)discard;   // nothing to work out over the disc or beyond the last layer
      vec3 n=q/max(length(q),1e-4),sun=normalize(-uC);float g=dot(n,sun),day=smoothstep(-.45,.35,g),c=0.;vec3 col=vec3(0.);
      float drift=fbm(vec3(n*7.+vec3(uTime*.012,0.,uTime*.008))*vec3(1.,1.,1.),5),fine=fbm(n*34.+vec3(0.,uTime*.03,b*30.),4);
      for(int i=0;i<4;i++){if(i>=uCount)break;                 // each layer: dense at its floor, thinning upwards, and melting into the next
        float f=float(i),y=x-f,body=smoothstep(-.18,.10,y)*exp(-max(y,0.)*1.9)*smoothstep(1.55,.7,y);
        col+=uCols[i]*uCols[i]*body*(.55+.75*drift)*mix(.10,1.,day)*(i==0?1.25:.8)*exp(-f*.22);
        col+=uCols[i]*smoothstep(px*1.6,0.,abs(b-1.-step_*(f+1.)))*.16*mix(.35,1.,day);   // a hairline where one layer ends
      }
      col+=uCols[0]*uCols[0]*smoothstep(.9,1.,b)*step(b,1.)*.10*day;
      // sunset colours where day turns to night
      col+=vec3(1.,.34,.08)*exp(-pow((g+.02)*6.5,2.))*exp(-max(x,0.)*2.6)*smoothstep(-.1,.05,x)*.55;
      if(uEarth>.5){
        float lat=abs(dot(n,uAxis));vec3 e=normalize(cross(uAxis,n)+1e-4);
        // weather in the lowest layer, and thin silver clouds at the edge of space
        col+=vec3(.9,.95,1.)*smoothstep(.5,.78,fine)*smoothstep(0.,.12,x)*smoothstep(.75,.35,x)*day*.34;
        col+=vec3(.5,.75,1.)*smoothstep(.45,.8,fbm(n*22.+vec3(0.,x*2.+uTime*.05,0.),4))*exp(-pow((x-2.82)*9.,2.))*.22*smoothstep(.45,.8,lat);
        col+=vec3(.25,.9,.38)*exp(-pow((x-3.08)*11.,2.))*(1.-day)*.32;               // airglow: the faint green line astronauts see at night
        float curtain=pow(vn(vec3(n*60.+uTime*.25)),2.)*fbm(n*16.+vec3(uTime*.12),3)*4.2,oval=smoothstep(.72,.86,lat)*smoothstep(1.,.95,lat);
        col+=mix(vec3(.12,1.,.42),vec3(1.,.16,.34),smoothstep(3.15,3.95,x))*curtain*oval*smoothstep(2.95,3.12,x)*exp(-max(x-3.1,0.)*1.9)*(1.15-.8*day)*1.3;
        for(int k=0;k<4;k++){                                   // meteors flare and die in the mesosphere
          float T=uTime*.42+float(k)*.37,id=floor(T),f=fract(T);vec3 h=h33(vec3(id,float(k)*7.,3.));float a=h.x*6.2832,ang=atan(dot(n,vec3(0.,1.,0.)),dot(n,normalize(cross(vec3(0.,1.,0.),d))));
          float da=(mod(ang-a+3.1416,6.2832)-3.1416)*16.+(h.y>.5?1.:-1.)*(1.7*f-.6),dy=x-(2.92-.75*f);
          float along=da*.9+dy*(h.y>.5?-.45:.45),across=dy*.9+da*(h.y>.5?.40:-.40);
          col+=vec3(1.,.86,.62)*exp(-across*across*900.)*smoothstep(-.02,.0,along)*exp(-max(along,0.)*3.4)*smoothstep(0.,.1,f)*smoothstep(1.,.55,f)*2.2;}
      }
      gl_FragColor=vec4(col*uShow*smoothstep(top+.55,top-.2,x),1.);}` }));
  air.visible = false; air.renderOrder = 5; scene.add(air);

  const state = { field: null, fieldAmt: 0, air: null, airAmt: 0, squeeze: 0, snap: 0, storm: 0, front: 30, cloud: 0, jolt: 0 }, tiltQ = new THREE.Quaternion(), q = new THREE.Quaternion(), X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(), M = new THREE.Matrix4(), colour = new THREE.Color();
  return {
    state,
    /** Where to write each layer's name: on the upper left edge of the planet. */
    layerAt(i, camera, out) { const p = state.air, a = 2.62 - i * 0.12, r = p.r * (1 + 0.062 * (i + 0.45)) ; return out.copy(p.pos).addScaledVector(Z.setFromMatrixColumn(camera.matrixWorld, 0), Math.cos(a) * r).addScaledVector(X.setFromMatrixColumn(camera.matrixWorld, 1), Math.sin(a) * r); },
    update(px, pix, home) {
      const b = state.field; group.visible = !!b && state.fieldAmt > 0.002; U.uPx.value = px; U.uPix.value = pix * px; eject(home, state.front, NOSE * (1 - 0.32 * state.squeeze), state.cloud);
      if (group.visible) {
        const f = FIELD[b.id]; U.uAmt.value = state.fieldAmt; U.uPos.value.copy(b.pos); U.uR.value = b.r;
        U.uSq.value = state.squeeze; U.uSnap.value = state.snap; U.uFront.value = state.front; U.uCloud.value = state.cloud; U.uNose.value = NOSE * (1 - 0.32 * state.squeeze); storm.visible = state.cloud > 0.002; pause.scale.setScalar(1 - 0.32 * state.squeeze); shock.scale.setScalar(1 - 0.28 * state.squeeze);
        X.copy(b.pos).normalize().negate(); U.uSun.value.copy(X);
        b.mesh.updateMatrixWorld(); q.setFromRotationMatrix(M.extractRotation(b.mesh.matrixWorld)).multiply(tiltQ.setFromAxisAngle(Z.set(0, 0, 1), (f.tilt * Math.PI) / 180));
        U.uMag.value.setFromMatrix4(M.makeRotationFromQuaternion(q)); U.uOff.value.set(f.off * 0.4, f.off * 0.7, 0).applyQuaternion(q);
        Z.crossVectors(X, Y).normalize(); shield.quaternion.setFromRotationMatrix(M.makeBasis(X, new THREE.Vector3().crossVectors(Z, X), Z)); shield.position.copy(b.pos); shield.scale.setScalar(b.r);
      }
      const p = state.air, layers = p && AIR[p.id].layers; air.visible = !!layers && state.airAmt > 0.002;
      if (air.visible) {
        airU.uC.value.copy(p.pos); airU.uRad.value = p.r; airU.uShow.value = state.airAmt; airU.uCount.value = layers.length; airU.uEarth.value = p.id === 'earth' ? 1 : 0; airU.uAxis.value.copy(p.axis); air.position.copy(p.pos); air.scale.setScalar(p.r * 1.5);
        layers.forEach((l, i) => { colour.set(l[2]); airU.uCols.value[i].set(colour.r, colour.g, colour.b); });
      }
    }
  };
}
