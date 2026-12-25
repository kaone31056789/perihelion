import * as THREE from 'three';

// Einstein's gravity as a stretched sheet: each mass presses a dip into it, and the dips travel with the planets.
// The depth of a dip grows with mass, but gently, or only the Sun's would show. All of them are hugely exaggerated.
export function createSheet(scene, bodies, shared, coarse) {
  const heavy = bodies.filter(b => !b.dwarf && !b.parent), n = heavy.length, SIZE = 640, cells = coarse ? 240 : 560;
  const U = { uTime: shared.uTime, uAmt: { value: 0 }, uAt: { value: heavy.map(() => new THREE.Vector3()) }, uDip: { value: heavy.map(b => (b.id === 'sun' ? new THREE.Vector2(56, 15) : new THREE.Vector2(2.6 + 36 * b.m ** 0.24, b.r * 1.5 + 0.9))) } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE, cells, cells).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: U,
    vertexShader: /* glsl */`uniform vec3 uAt[${n}];uniform vec2 uDip[${n}];uniform float uAmt;varying vec2 vG;varying vec3 vW,vN;varying float vD;void main(){
      vec3 p=position;vG=p.xz;float down=0.;vec2 g=vec2(0.);
      for(int i=0;i<${n};i++){vec2 d=p.xz-uAt[i].xz;float s=uDip[i].y,q=1.+dot(d,d)/(s*s),w=uDip[i].x*pow(q,-.58);down+=w;g+=w*1.16/q*d/(s*s);}
      p.y=mix(-1.2,3.-down,uAmt);vD=down;vW=p;vN=vec3(-g.x*uAmt,1.,-g.y*uAmt);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: /* glsl */`varying vec2 vG;varying vec3 vW,vN;varying float vD;uniform float uAmt,uTime;uniform vec3 uAt[${n}];
      float line(float x,float w){float a=fwidth(x);return smoothstep(a*(w+.8),a*w*.35,abs(fract(x-.5)-.5))*(1.-smoothstep(.22,.6,a));}
      float grid(float s,float w){return max(line(vG.x/s,w),line(vG.y/s,w));}
      void main(){
        float k=smoothstep(3.,46.,vD),R=length(vG),edge=smoothstep(315.,120.,R);
        vec3 V=normalize(cameraPosition-vW),N=normalize(vN),L=normalize(-vW),H=normalize(L+V);if(dot(N,V)<0.)N=-N;
        vec3 hue=mix(mix(mix(vec3(.035,.13,.52),vec3(.26,.13,.86),smoothstep(0.,.3,k)),vec3(.95,.22,.42),smoothstep(.25,.62,k)),vec3(1.,.68,.24),smoothstep(.58,1.,k));
        float near=1./(1.+dot(vW,vW)/5200.),lit=abs(dot(N,L))*near,sheen=pow(max(dot(N,H),0.),26.)*near,rim=pow(1.-abs(dot(N,V)),2.5);
        // the cloth itself: a satin surface lit by the Sun that hangs over it
        float under=gl_FrontFacing?1.:.42,hollow=mix(1.,.55,smoothstep(.45,1.,k));vec3 c=(hue*(.07+.95*lit*hollow+.40*rim*(.25+k))+vec3(1.,.8,.55)*sheen*.35)*under;
        float g=grid(20.,1.25)+grid(5.,.55)*.34,depth=line(vD/5.,.55)*smoothstep(.10,.4,k)*.55;
        c+=(hue*1.15+vec3(.04,.09,.20))*(g+depth)*(.55+.55*lit+.35*k)*(.55+.45*under);
        // each planet's path round the well, brightest just behind it
        float ring=0.,halo=0.,a=fwidth(R),turn=atan(-vG.y,vG.x);
        for(int i=1;i<${n};i++){float r=length(uAt[i].xz),d=abs(R-r),back=fract((atan(-uAt[i].z,uAt[i].x)-turn)/6.2831853),t=pow(1.-back,5.);ring+=smoothstep(a*2.,a*.5,d)*(.10+.9*t);halo+=exp(-d*.85)*t*.30+exp(-length(vG-uAt[i].xz)*.42)*.5;}
        c+=vec3(1.,.86,.58)*ring*1.25+vec3(.55,.62,1.)*halo*.55;
        // starlight crossing from the left: the closer it passes the Sun, the more its path turns
        float ray=0.,glow=0.;
        for(int i=0;i<6;i++){float b=(i<3?-1.:1.)*(17.+float(i<3?i:i-3)*15.),q=sqrt(vG.x*vG.x+500.),sl=-sign(b)*(11.5/abs(b))*.5*(1.+vG.x/q),z=b-sign(b)*(11.5/abs(b))*.5*(vG.x+q),d=abs(vG.y-z)/sqrt(1.+sl*sl),p=fract(vG.x*.0052-uTime*.16+float(i)*.37),w=fwidth(vG.y)+.02;
          float f=.12+1.5*pow(p,7.);ray+=smoothstep(w*2.2,w*.4,d)*f;glow+=exp(-d*.75)*f*.24;}
        c+=(vec3(1.,.97,.86)*ray*1.35+vec3(1.,.78,.42)*glow)*smoothstep(260.,170.,R);
        float mask=clamp(.52+.22*k+.45*(g+ring+ray),0.,.95);
        gl_FragColor=vec4(c,mask*edge*uAmt);}`
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.visible = false; scene.add(mesh);
  // a thread from every planet to the bottom of its own dip shows how high it floats
  const threads = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((n - 1) * 6), 3)), new THREE.LineBasicMaterial({ color: 0xffdca8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  threads.frustumCulled = false; threads.renderOrder = 2; threads.visible = false; scene.add(threads);
  const height = (x, z) => 3 - heavy.reduce((sum, b, i) => { const { x: deep, y: s } = U.uDip.value[i]; return sum + deep * (1 + ((x - b.pos.x) ** 2 + (z - b.pos.z) ** 2) / (s * s)) ** -0.58; }, 0);
  return { amount: U.uAmt, update() {
    const on = U.uAmt.value; mesh.visible = threads.visible = on > 0.002; if (!mesh.visible) return;
    const p = threads.geometry.attributes.position; threads.material.opacity = 0.42 * on;
    heavy.forEach((b, i) => { U.uAt.value[i].copy(b.pos); if (i) { p.setXYZ(i * 2 - 2, b.pos.x, b.pos.y - b.r, b.pos.z); p.setXYZ(i * 2 - 1, b.pos.x, height(b.pos.x, b.pos.z), b.pos.z); } }); p.needsUpdate = true;
  } };
}
