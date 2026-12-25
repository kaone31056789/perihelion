import * as THREE from 'three';
import { NOISE, TRACE } from './glsl.js';

// Spacecraft shaded by tracing rays: one towards the Sun (is Earth or another part of the craft in the way?) and several
// mirrored ones that find Earth, the craft itself, the nebulae or the Sun.
// Materials: 0 hull, 1 solar cells, 2 gold foil, 3 radiator, 4 silver foil, 5 black interior, 6 mirror, 7 handrail.
const frag = n => /* glsl */`
${TRACE}
${NOISE}
varying vec3 vW,vL,vP,vN;varying float vM;
uniform vec3 uEarth;uniform float uR,uTime,uPlain;uniform mat3 uTurn,uSpin,uWing;uniform vec4 uC[${n}],uH[${n}];
uniform sampler2D tMap,tCloud,tNight;uniform samplerCube tSky;
// 8 white tile, 9 black tile, 10 orange foam, 11 the Golden Record, 12 white paint
// nearest part along a ray, in the craft's own space. uH.w: 0 box, 1 2 3 cylinder along z x y, 4 box that turns with the solar wings
float parts(vec3 o,vec3 d,out vec3 nn,out float mat){
  float best=1e9;nn=vec3(0.);mat=0.;
  for(int i=0;i<${n};i++){
    float k=uH[i].w;vec3 a=o-uC[i].xyz,v=d,h=uH[i].xyz,m=vec3(0.);float t=-1.;
    if(k>3.5){a=transpose(uWing)*o-uC[i].xyz;v=transpose(uWing)*d;}
    if(k<.5||k>3.5){
      vec3 inv=1./(v+vec3(1e-6)),c=-a*inv,s=abs(inv)*h,t1=c-s,t2=c+s;float lo=max(max(t1.x,t1.y),t1.z),hi=min(min(t2.x,t2.y),t2.z);
      if(lo<hi)t=lo;m=-sign(v)*step(t1.yzx,t1.xyz)*step(t1.zxy,t1.xyz);if(k>3.5)m=uWing*m;
    }else{
      if(k>2.5){a=a.zxy;v=v.zxy;}else if(k>1.5){a=a.yzx;v=v.yzx;}
      float A=dot(v.xy,v.xy),B=dot(a.xy,v.xy),D=B*B-A*(dot(a.xy,a.xy)-h.x*h.x);
      if(D>0.){float q=(-B-sqrt(D))/max(A,1e-7);if(q>0.&&abs(a.z+q*v.z)<h.z){t=q;m=vec3((a.xy+q*v.xy)/h.x,0.);}
        float cz=(-sign(v.z)*h.z-a.z)/(abs(v.z)<1e-6?1e-6:v.z);vec2 e=a.xy+cz*v.xy;if(cz>0.&&dot(e,e)<h.x*h.x&&(t<0.||cz<t)){t=cz;m=vec3(0.,0.,-sign(v.z));}}
      if(k>2.5)m=m.yzx;else if(k>1.5)m=m.zxy;
    }
    if(t>.004&&t<best){best=t;mat=uC[i].w;nn=m;}
  }
  return best;}
float seam(float x,float w){float f=abs(fract(x+.5)-.5),a=fwidth(x);return smoothstep(w+a,w,f)*clamp(w/max(a,1e-5)*2.,0.,1.);}
vec3 paint(float m,vec3 p,float fine){
  if(m>12.5)return vec3(.50,.27,.10)*(.9+.2*vn(floor(vec3(p.x*60.,1.,p.z*26.))));
  if(m>11.5)return vec3(.36,.36,.35)*(.95+.08*vn(p*14.));
  if(m>10.5){vec2 q=vec2(p.x,p.z-.02)/.1;float r=length(q),a=atan(q.y,q.x),g=.5+.5*sin(r*260.),l=0.;                // engraved: the pulsar map, and how to play it
    vec2 c=q-vec2(-.32,-.30);float ca=atan(c.y,c.x),cr=length(c);for(int i=0;i<14;i++){float t=float(i)*.4488+sin(float(i)*5.)*.17,L=.18+.42*fract(sin(float(i)*12.9)*43.7);l=max(l,smoothstep(.012,.004,abs(sin(ca-t))*cr)*step(0.,cos(ca-t))*step(cr,L));}
    l=max(l,smoothstep(.014,.005,abs(length(q-vec2(-.36,.42))-.24)));l=max(l,smoothstep(.014,.005,abs(length(q-vec2(-.36,.42))-.05)));l=max(l,smoothstep(.014,.005,abs(length(q-vec2(.42,-.50))-.11)));l=max(l,smoothstep(.014,.005,abs(length(q-vec2(.66,-.36))-.11)));
    vec2 b=abs(q-vec2(.42,.36))-vec2(.26,.20);l=max(l,smoothstep(.014,.005,abs(max(b.x,b.y))));l=max(l,smoothstep(.02,.008,abs(q.y-.36-.10*sin(q.x*34.)))*step(max(b.x,b.y),0.));
    return vec3(1.,.66,.24)*(.90+.10*g)*(1.-.72*l*step(r,.95));}
  if(m>9.5)return vec3(.74,.27,.075)*(.84+.28*vn(p*vec3(9.,9.,30.)))*(1.-.22*(fine>.5?seam(p.z*2.4,.012):0.));
  if(m>8.5)return vec3(.022,.024,.03)*(1.-.5*(fine>.5?max(seam(p.x*16.,.03),seam(p.z*16.,.03)):0.));
  if(m>7.5)return vec3(.47,.47,.46)*(.93+.12*vn(floor(p*vec3(9.,9.,7.)+.5)*3.1))*(1.-.35*(fine>.5?max(seam(p.z*7.,.014),seam(p.x*9.,.014)):0.));
  if(m>6.5)return vec3(.85,.6,.12);
  if(m>5.5)return vec3(.93,.94,.96);
  if(m>4.5)return vec3(.012);
  if(m>3.5){float a=atan(p.y,p.x)*1.9099,l=fine>.5?max(seam(p.z*8.5,.018),seam(a,.012)):0.,q=vn(vec3(floor(p.z*8.5+.5),floor(a+.5),3.)*7.3);return mix(vec3(.80,.81,.83)*(.84+.24*q),vec3(.86,.72,.46),step(.86,q)*.55)*(1.-.6*l);}
  if(m>2.5)return vec3(.52,.53,.55);
  if(m>1.5)return vec3(.95,.62,.24);
  if(m>.5){float l=fine>.5?max(seam(p.x*26.,.05),seam(p.z*18.,.05)):.12,bus=fine>.5?seam(p.x*5.2,.012):0.;return mix(vec3(.026,.052,.17)*(.8+.5*vn(floor(vec3(p.x*26.+.5,p.z*18.+.5,1.)))),vec3(.30,.27,.22),max(l*.8,bus));}
  return vec3(.72,.73,.75)*(.82+.3*step(.5,fract(p.z*9.+p.x*7.)))*(.9+.2*vn(p*60.));}
vec3 around(vec3 o,vec3 d,vec3 sun){                            // what a ray sees when it leaves the craft
  vec3 q=o-uEarth;float b=dot(q,d),c=dot(q,q)-uR*uR,h=b*b-c;
  float edge=max(0.,1.-abs(sqrt(max(dot(q,q)-b*b,0.))/uR-1.)*22.)*step(b,0.);
  if(h<0.||b>0.)return textureCube(tSky,d).rgb*1.5+vec3(.25,.5,1.)*edge*edge*.6*smoothstep(-.2,.5,dot(normalize(q),sun));
  vec3 n=normalize(q+d*(-b-sqrt(h))),e=uSpin*n;vec2 u=vec2(fract(atan(e.z,-e.x)/6.2831853),1.-acos(clamp(e.y,-1.,1.))/3.1415927);
  float g=dot(n,sun),cl=clamp(textureLod(tCloud,u,1.).r*1.3-.05,0.,1.)*(1.-uPlain);vec3 day=mix(textureLod(tMap,u,1.).rgb*.9,vec3(.62),cl);
  float rim=pow(1.-max(dot(n,-d),0.),3.);
  return day*1.9*max(g,0.)+vec3(.2,.42,.9)*(.08+rim)*smoothstep(-.15,.5,g)*(1.-.8*uPlain)+(1.-uPlain)*pow(max(textureLod(tNight,u,1.).r-.03,0.),.9)*vec3(3.,1.8,.7)*smoothstep(.05,-.15,g);}
void main(){
  float on=rtOn();vec3 sun=normalize(-vW),V=normalize(cameraPosition-vW),n=normalize(vN),l=vL;if(dot(n,V)<0.)n=-n;
  mat3 back=transpose(uTurn);bool inner=vM>4.5&&vM<6.5;
  if((vM>1.5&&vM<2.5)||(vM>3.5&&vM<4.5)){                      // crinkled foil
    float s=vM<3.?.40:.15;vec3 a=vP*(vM<3.?85.:46.),w=vec3(vn(a),vn(a+9.),vn(a+31.))-.5,w2=vec3(vn(a*2.7),vn(a*2.7+5.),vn(a*2.7+19.))-.5;n=normalize(n+uTurn*(w+w2*.5)*s);}
  vec3 base=paint(vM,vP,1.),nn;float mm;
  float lit=max(dot(n,sun),0.)*sphereShadow(vW,sun,vec4(uEarth,uR));
  if(inner)lit*=smoothstep(.9,.98,dot(back*sun,vec3(0.,0.,1.)));
  else if(on>.5&&lit>0.&&parts(l+back*n*.006,back*sun,nn,mm)<1e8)lit=0.;                    // shadow from another part
  float metal=vM<.5?.35:vM<1.5?.5:vM<2.5?1.:vM<3.5?.1:vM<4.5?.58:vM<5.5?0.:vM<6.5?1.:vM<7.5?.3:vM>10.5&&vM<11.5?.42:0.,rough=vM<.5?.22:vM<1.5?.05:vM<2.5?.12:vM<3.5?.4:vM<4.5?.24:vM<5.5?.5:vM<6.5?.004:vM<7.5?.2:vM>10.5&&vM<11.5?.26:.55;
  vec3 F0=mix(vec3(.04),base,metal);if(vM>.5&&vM<1.5)F0=vec3(.09,.11,.2);if(vM>4.5&&vM<5.5)F0=vec3(.006);
  vec3 toE=normalize(uEarth-vW);float day=smoothstep(-.3,.8,dot(-toE,sun));
  vec3 col=base*(1.-metal)*(vec3(2.35,2.26,2.12)*lit+(inner?.15:1.)*vec3(.34,.44,.62)*day*max(dot(n,toE)*.6+.4,0.)*1.5+base*vec3(.020,.024,.034)*(1.+n.y*.5));
  vec3 F=F0+(1.-F0)*pow(1.-max(dot(n,V),0.),5.)*(vM>4.5&&vM<5.5?.1:1.);
  if(on>.5){
    vec3 sum=vec3(0.);
    for(int i=0;i<4;i++){                                       // four mirrored rays, spread by how rough the surface is
      vec3 r=h33(vec3(gl_FragCoord.xy,float(i)*17.+fract(uTime)*91.))-.5;vec3 d=normalize(reflect(-V,n)+r*rough*1.1);
      float t=parts(l+back*n*.006,back*d,nn,mm);
      if(t<1e8){vec3 hit=l+back*n*.006+back*d*t;float s=max(dot(uTurn*nn,sun),0.);sum+=paint(mm,hit,0.)*(1.9*s+.10*day);}
      else sum+=around(vW,d,sun);
    }
    col+=F*sum*.25;
    vec3 H=normalize(sun+V);float a=max(rough*rough,.006),nh=max(dot(n,H),0.),dd=nh*nh*(a*a-1.)+1.;
    col+=F*min(a*a/(3.14159*dd*dd),24.)*lit*.55;
  }else col+=F*mix(vec3(.05,.07,.11),vec3(.5,.55,.62),smoothstep(-.2,.9,dot(reflect(-V,n),toE))*day);
  gl_FragColor=vec4(col,1.);
}`;

/** solids: [x, y, z, half width, half height, half depth, material, kind] for tracing. pieces: [geometry, material, moving part]. */
export function createCraft(scene, { solids, pieces, size, earth, shared, maps, sky }) {
  const geo = new THREE.BufferGeometry(), all = { position: [], normal: [], mat: [], part: [] };
  for (const [g, m, part = 0] of pieces) {
    const f = g.index ? g.toNonIndexed() : g, n = f.attributes.position.count;
    for (const v of f.attributes.position.array) all.position.push(v); for (const v of f.attributes.normal.array) all.normal.push(v);
    for (let i = 0; i < n; i++) { all.mat.push(m); all.part.push(part); }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(all.position, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(all.normal, 3));
  geo.setAttribute('mat', new THREE.Float32BufferAttribute(all.mat, 1)); geo.setAttribute('part', new THREE.Float32BufferAttribute(all.part, 1));
  const pos = new THREE.Vector3(), turn = new THREE.Matrix3(), spin = new THREE.Matrix3(), wing = new THREE.Matrix3(), open = { value: 1 }, door = { value: 0 }, away = new THREE.Vector4(0, 0, 0, 1);
  // cylinders are stored with their length last, whichever way they point
  const half = s => { const k = s[7] || 0, [w, h, d] = s.slice(3, 6); return k === 2 ? new THREE.Vector4(h, h, w, 2) : k === 3 ? new THREE.Vector4(w, w, h, 3) : new THREE.Vector4(w, h, d, k); };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...shared, uEarth: { value: earth.pos }, uR: { value: earth.r }, uPlain: { value: 0 }, uTurn: { value: turn }, uSpin: { value: spin }, uWing: { value: wing }, uOpen: open, uDoor: door, uAway: { value: away },
      tMap: maps.earth, tCloud: maps.clouds, tNight: maps.night, tSky: { value: sky }, uC: { value: solids.map(p => new THREE.Vector4(p[0], p[1], p[2], p[6])) }, uH: { value: solids.map(half) } },
    vertexShader: `attribute float mat,part;uniform mat3 uWing;uniform float uOpen,uDoor;uniform vec4 uAway;varying vec3 vW,vL,vP,vN;varying float vM;void main(){
      vec3 p=position,n=normal;vP=position;vM=mat;
      if(part>.5&&part<1.5){p.x=sign(p.x)*(.26+(abs(p.x)-.26)*uOpen);p=uWing*p;n=uWing*n;}                     // solar wings slide out and face the Sun
      if(part>5.5){p.y=sign(p.y)*(.29+(abs(p.y)-.29)*uOpen);}                                                  // dishes fold flat for launch
      else if(part>3.5){float s=part>4.5?-1.:1.,a=-s*uOpen*2.5,c=cos(a),k=sin(a);vec3 h=vec3(s*.39,0.,0.);p-=h;p=vec3(c*p.x-k*p.y,k*p.x+c*p.y,p.z)+h;n=vec3(c*n.x-k*n.y,k*n.x+c*n.y,n.z);}   // cargo doors
      else if(part>2.5){p=(p+vec3(sign(p.x)*uAway.x,uAway.yz))*uAway.w;}                                        // a stage that docks or drops away
      else if(part>1.5){float c=cos(uDoor),s=sin(uDoor);vec3 h=vec3(0.,.24,1.005);p-=h;p=vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z)+h;n=vec3(n.x,c*n.y-s*n.z,s*n.y+c*n.z);}  // the lid swings on its hinge
      vL=p;vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*n);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: frag(solids.length)
  }));
  mesh.scale.setScalar(size); mesh.frustumCulled = false; scene.add(mesh);
  const M = new THREE.Matrix4(); let host = earth;
  return {
    mesh, pos, wing, open, door, away, solids: mesh.material.uniforms.uC.value,
    /** Which planet casts the shadow and shows in the metal. */
    beside(b) { if (b === host) return; host = b; const u = mesh.material.uniforms; u.uEarth.value = b.pos; u.uR.value = b.r; u.tMap = maps[b.map] || maps.moon; u.uPlain.value = b.kind === 'earth' ? 0 : 1; },
    /** Place the craft with its own x, y and z axes along these directions. */
    set(X, Y, Z) { M.makeBasis(X, Y, Z); mesh.quaternion.setFromRotationMatrix(M); mesh.position.copy(pos); turn.setFromMatrix4(M); spin.setFromMatrix4(M.extractRotation(host.mesh.matrixWorld)).transpose(); }
  };
}

export const box = (x, y, z, w, h, d) => new THREE.BoxGeometry(w * 2, h * 2, d * 2).translate(x, y, z);
/** Cylinder along an axis: 1 z, 2 x, 3 y. */
export function tube(x, y, z, r, len, axis = 1, { r2 = r, open = false, seg = 72 } = {}) {
  const g = new THREE.CylinderGeometry(r2, r, len * 2, seg, 1, open); if (axis === 1) g.rotateX(Math.PI / 2); else if (axis === 2) g.rotateZ(-Math.PI / 2);
  return g.translate(x, y, z);
}

export function rod(a, b, r) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), g = new THREE.CylinderGeometry(r, r, d.length(), 10); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  const m = p.add(q).multiplyScalar(0.5); return g.translate(m.x, m.y, m.z);
}
/** An open lattice boom: three rails, with rungs and braces between them. */
export function truss(add, a, b, r, bays) {
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), z = D.clone().normalize(), x = new THREE.Vector3(0.3, 0.2, 1).cross(z).normalize(), y = z.clone().cross(x);
  const at = (k, j) => { const t = (j / 3) * Math.PI * 2; return A.clone().addScaledVector(D, k / bays).addScaledVector(x, Math.cos(t) * r).addScaledVector(y, Math.sin(t) * r).toArray(); };
  for (let j = 0; j < 3; j++) { add(rod(at(0, j), at(bays, j), 0.0055), 0); for (let k = 0; k <= bays; k++) { add(rod(at(k, j), at(k, j + 1), 0.0035), 0); if (k < bays) add(rod(at(k, j), at(k + 1, j + 1), 0.003), 0); } }
}

/** The International Space Station: its lattice backbone, sixteen solar blankets, radiators and the modules people live in. */
export function createStation(scene, tools) {
  const pieces = [], add = (g, m) => pieces.push([g, m]), Y = -0.085, solids = [[0, 0, 0, 0.97, 0.018, 0.018, 4]], both = f => [1, -1].forEach(f);
  // the backbone: an open lattice 109 m long, packed with equipment
  truss(add, [-0.98, 0, 0], [0.98, 0, 0], 0.034, 52); for (let k = 0; k < 26; k++) { const x = -0.94 + k * 0.0752; add(box(x, 0.002 * (k % 3 - 1), 0, 0.022, 0.013 + 0.004 * (k % 2), 0.015), [4, 12, 2, 4, 3][k % 5]); }
  for (const x of [-0.8, -0.5, -0.24, 0.24, 0.5, 0.8]) add(tube(x, 0, 0, 0.041, 0.006, 2, { seg: 6 }), 0);
  // eight wings, each a pair of blankets either side of a folding mast, all turned towards the Sun
  for (const x of [-0.93, -0.64, 0.64, 0.93]) {
    add(tube(x, 0, 0, 0.03, 0.05, 1, { seg: 32 }), 0);
    both(s => {
      const wing = [], put = (g, m) => wing.push([g, m]);
      for (const d of [-0.054, 0.054]) { put(box(d, 0, s * 0.39, 0.044, 0.0011, 0.315), 1); put(box(d, -0.0022, s * 0.39, 0.0435, 0.0007, 0.314), 13); for (let k = 1; k < 8; k++) put(box(d, 0.0014, s * (0.075 + k * 0.0788), 0.044, 0.0006, 0.0009), 3); for (const z of [0.072, 0.708]) put(box(d, 0, s * z, 0.046, 0.005, 0.005), 0); }
      truss(put, [0, -0.002, s * 0.05], [0, -0.002, s * 0.715], 0.0075, 26); put(tube(0, 0, s * 0.058, 0.017, 0.022, 1, { seg: 24 }), 12); put(box(0, 0, s * 0.712, 0.10, 0.004, 0.004), 0);
      for (const [g, m] of wing) add(g.rotateZ(0.42).translate(x, 0, 0), m);
    });
  }
  // radiators: ribbed white panels that carry waste heat away
  both(s => { for (let r = -1; r <= 1; r++) { const x = s * 0.23 + r * 0.068; for (let k = 0; k < 8; k++) { const g = [[box(0, 0, 0.09 + k * 0.047, 0.031, 0.0016, 0.0222), 12]]; for (let q = -3; q <= 3; q++) g.push([box(q * 0.0088, 0.0021, 0.09 + k * 0.047, 0.0007, 0.0007, 0.0215), 0]); for (const [m, mat] of g) add(m.rotateX(-0.30 + (k % 2 ? 0.03 : -0.03)).translate(x, -0.004, 0), mat); } add(rod([x, 0, 0.02], [x, 0.022, 0.07], 0.004), 0); } });
  both(s => { for (let k = 0; k < 6; k++) add(box(s * 0.70, -0.055 - k * 0.036, -0.03, 0.03, 0.0165, 0.0016), 12); });
  // a module: hull, tapered ends, bands, handrails and a blanket patch or two
  const unit = (axis, x, y, z, r, half, end = 0.72) => {
    const at = (d, rr, h, o) => axis === 1 ? tube(x, y, z + d, rr, h, 1, o) : axis === 2 ? tube(x + d, y, z, rr, h, 2, o) : tube(x, y + d, z, rr, h, 3, o);
    add(at(0, r, half, { seg: 72, open: true }), 12); for (const d of [-1, 1]) add(at(d * (half + r * 0.16), d > 0 ? r : r * end, r * 0.16, { r2: d > 0 ? r * end : r, seg: 72 }), 4);
    for (const d of [-0.86, -0.3, 0.3, 0.86]) add(at(d * half, r * 1.025, r * 0.045, { seg: 72, open: true }), d * d < 0.2 ? 3 : 0);
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.6, u = Math.cos(a) * r * 1.09, v = Math.sin(a) * r * 1.09, e = half * 0.74; add(axis === 1 ? rod([x + u, y + v, z - e], [x + u, y + v, z + e], 0.0011) : axis === 2 ? rod([x - e, y + u, z + v], [x + e, y + u, z + v], 0.0011) : rod([x + u, y - e, z + v], [x + u, y + e, z + v], 0.0011), 7); }
    solids.push(axis === 1 ? [x, y, z, r, r, half, 12, 1] : axis === 2 ? [x, y, z, half, r, r, 12, 2] : [x, y, z, r, half, r, 12, 3]);
  };
  unit(1, 0, Y, 0.045, 0.043, 0.042); unit(1, 0, Y, 0.165, 0.041, 0.062); unit(1, 0, Y, 0.285, 0.043, 0.044); unit(1, 0, Y, -0.095, 0.038, 0.078); unit(1, 0, Y, -0.285, 0.039, 0.086, 0.6);
  unit(2, 0.115, Y, 0.285, 0.042, 0.054); unit(2, -0.155, Y, 0.285, 0.042, 0.088); unit(3, -0.165, Y + 0.075, 0.285, 0.036, 0.024); unit(2, 0.095, Y, 0.045, 0.034, 0.036); unit(2, -0.105, Y, 0.045, 0.042, 0.046); unit(3, 0, Y - 0.09, 0.045, 0.040, 0.034); unit(3, 0, Y - 0.085, -0.2, 0.024, 0.034);
  add(tube(0, Y, -0.20, 0.028, 0.02, 1, { r2: 0.036, seg: 48 }), 2); add(box(-0.30, Y - 0.02, 0.285, 0.048, 0.012, 0.045), 4); for (let k = 0; k < 6; k++) add(box(-0.33 + (k % 3) * 0.032, Y + 0.004, 0.265 + (k > 2 ? 0.045 : 0), 0.012, 0.014, 0.014), [2, 12, 9][k % 3]);
  // the seven-windowed cupola, facing Earth
  add(tube(-0.105, Y - 0.052, 0.045, 0.018, 0.010, 3, { r2: 0.026, seg: 6 }), 12); add(new THREE.CircleGeometry(0.014, 32).rotateX(Math.PI / 2).translate(-0.105, Y - 0.0635, 0.045), 6);
  // visiting ships: a Dragon at the front, Soyuz and Progress behind and below
  add(tube(0, Y, 0.372, 0.030, 0.026, 1, { r2: 0.016, seg: 64 }), 12); add(tube(0, Y, 0.352, 0.031, 0.014, 1, { seg: 64 }), 9);
  for (const [x, y, z, ax] of [[0, Y, -0.42, 1], [0, Y - 0.17, -0.2, 3]]) {
    const o = ax === 1 ? [0, 0, -1] : [0, -1, 0], p = d => [x + o[0] * d, y + o[1] * d, z + o[2] * d]; add(new THREE.SphereGeometry(0.018, 32, 24).translate(...p(0)), 4); add(tube(...p(0.034), 0.02, 0.014, ax, { r2: 0.016, seg: 40 }), 4); add(tube(...p(0.066), 0.021, 0.018, ax, { seg: 40 }), 12);
    both(s => add(ax === 1 ? box(x + s * 0.075, y, z - 0.066, 0.05, 0.0008, 0.012) : box(x + s * 0.075, y - 0.066, z, 0.05, 0.012, 0.0008), 1));
  }
  both(s => { for (const [z, w] of [[-0.30, 0.13], [-0.10, 0.09]]) { add(box(s * (0.055 + w), Y, z, w, 0.001, 0.024), 1); add(rod([s * 0.035, Y, z], [s * (0.055 + 2 * w), Y, z], 0.002), 0); } });
  // struts to the backbone, antennas and the robot arm
  for (const [x, z] of [[-0.05, 0.13], [0.05, 0.13], [-0.05, 0.20], [0.05, 0.20]]) add(rod([x * 1.6, -0.02, 0.0], [x * 0.5, Y + 0.036, z], 0.0032), 0);
  const elbow = [[0.05, -0.03, 0.03], [0.14, 0.09, 0.10], [0.10, 0.12, 0.27], [0.055, 0.03, 0.33]]; for (let k = 0; k < 3; k++) { add(rod(elbow[k], elbow[k + 1], 0.0052), 12); add(new THREE.SphereGeometry(0.0085, 24, 16).translate(...elbow[k + 1]), 3); }
  both(s => { add(rod([s * 0.12, 0.03, 0], [s * 0.12, 0.10, 0.02], 0.002), 0); const cup = []; for (let k = 0; k <= 12; k++) { const r = (k / 12) * 0.022; cup.push(new THREE.Vector2(r + 1e-4, r * r * 14)); } add(new THREE.LatheGeometry(cup, 40).translate(s * 0.12, 0.10, 0.02), 12); });
  const S = 0.05, earth = tools.earth, craft = createCraft(scene, { ...tools, solids, pieces, size: S }), up = new THREE.Vector3(), along = new THREE.Vector3(), side = new THREE.Vector3(), tilt = new THREE.Quaternion();
  const m = { name: 'Space station', view: { yaw: 0.62, pitch: -0.42 }, r: S * 1.05, close: 2.15, pos: craft.pos, planet: earth, craft: true, text: 'People have lived here without a break since November 2000. Look for Earth and its clouds mirrored in the metal.', facts: [['Orbit height', 'About 400 km'], ['One orbit', '93 minutes'], ['Speed', '7.7 km/s'], ['Width', '109 m']] };
  return {
    m,
    update(show) {
      craft.mesh.visible = show; if (!show) { m.start = null; return; }
      // slowed down about sixty times, and started on the side the camera sees
      m.start ??= Math.atan2(-earth.pos.x, -earth.pos.z) + (earth.view.phase * Math.PI) / 180 - tools.shared.uTime.value * 0.018;
      const a = m.start - 0.35 + tools.shared.uTime.value * 0.018;
      tilt.setFromAxisAngle(side.set(Math.sin(m.start), 0, Math.cos(m.start)), 0.9);
      up.set(Math.sin(a), 0, Math.cos(a)).applyQuaternion(tilt).normalize(); along.set(Math.cos(a), 0, -Math.sin(a)).applyQuaternion(tilt); side.crossVectors(along, up).normalize(); along.crossVectors(up, side);
      craft.pos.copy(up).multiplyScalar(earth.r * 1.13).add(earth.pos); craft.set(side.negate(), up, along);
    }
  };
}
