import * as THREE from 'three';
import { NOISE } from './glsl.js';

// Ceres has no photographic map here, so its surface is painted once by the GPU.
const vert = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const frag = /* glsl */`
precision highp float;precision highp int;
${NOISE}
varying vec2 vUv;uniform int uType;uniform float uSeed;
float crater(vec3 p,float s,float den){
  p*=s;vec3 i=floor(p);float h=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 c=i+vec3(x,y,z),r=h33(c+uSeed);if(r.x>den)continue;
    float R=.16+.34*h13(c+9.7),d=length(p-(c+.5+(r-.5)*.8))/R;
    if(d<1.6){float bowl=(d*d-1.)*step(d,1.),rim=exp(-pow((d-1.)*5.,2.))*.55;h+=(max(bowl,-.75)*.7+rim)*R;}
  }return h;}
void main(){
  float ph=vUv.x*6.2831853,th=(1.-vUv.y)*3.14159265;
  vec3 p=vec3(-cos(ph)*sin(th),cos(th),sin(ph)*sin(th)),q=p+uSeed,c;
  { // Ceres: dark and cratered, with bright salt in one crater
    float b=fbm(q*3.,6),f=fbm(q*22.,5),cr=crater(p,2.6,.5)*.5+crater(p,6.,.6)*.5+crater(p,14.,.65)*.4+crater(p,34.,.7)*.28+crater(p,75.,.7)*.16;
    c=vec3(.52,.50,.48)*(.8+.35*b)+(f-.5)*.1+cr*.3;
    c=mix(c,vec3(1.),smoothstep(.05,.015,length(p-normalize(vec3(-.5,.34,.8))))+.6*smoothstep(.03,.01,length(p-normalize(vec3(-.42,.33,.84)))));
  }
  gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(2.2)),1.);
}`;

export function createBaker(renderer) {
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { uType: { value: 0 }, uSeed: { value: 0 } } });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  return (type, width) => {
    const rt = new THREE.WebGLRenderTarget(width, width / 2, {
      type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, anisotropy: 8
    });
    mat.uniforms.uType.value = type; mat.uniforms.uSeed.value = 7.7 + type;
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null);
    return rt.texture;
  };
}

/** Uranus has narrow, dark rings: five thin ones and the brighter epsilon ring at the edge. */
export function uranusRings() {
  const n = 2048, data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = [0.05, 0.2, 0.33, 0.46, 0.6, 0.97].reduce((m, c, j) => m + Math.exp(-(((i / (n - 1) - c) / (j === 5 ? 0.014 : 0.005)) ** 2)) * (j === 5 ? 0.8 : 0.4), 0);
    data.set([102, 108, 115, 255 * Math.min(0.97, a)], i * 4);
  }
  const t = new THREE.DataTexture(data, n, 1);
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
