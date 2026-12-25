import * as THREE from 'three';
import { FAST, tNoise } from './noise3d.js';

// The sky is made of real pictures: ESO's 360-degree photograph of the Milky Way, and nebulae photographed by Hubble,
// shown larger than they appear from Earth. No photograph is sharp enough to fill a whole sky, so the big picture only
// guides the glow and colour. The dust, wisps and faint stars over it are worked out for every pixel, and stay crisp at any size.
const MICRO = /* glsl */`float specks(vec3 d,float cells,float chance,float px){vec3 q=d*cells,i=floor(q),h=h33(i+3.);if(h.x>chance)return 0.;vec3 c=normalize(i+.25+.5*h33(i+17.));float r=length(d-c)/px,b=pow(h.y,5.);return (.10+1.5*b)*exp(-r*r*(1.5-.9*b));}`;
const VIEW = 0.55, V3 = THREE.Vector3;   // the direction the camera faces at the black hole, so that the galaxy's band crosses behind it
const D = new V3(-Math.sin(VIEW), -0.12, -Math.cos(VIEW)).normalize(), X = new V3().crossVectors(D, new V3(0, 1, 0)).normalize(), Y = new V3().crossVectors(X, D);
/** Unit vector at right angles to the plane of the Milky Way. */
export const BAND = new V3().crossVectors(D.clone().addScaledVector(X, -0.3).addScaledVector(Y, 0.12), X.clone().multiplyScalar(0.72).addScaledVector(Y, 0.7)).normalize();

// name, place along the galaxy (degrees), height above it (degrees), half its size (degrees), turn, brightness
const NEBULAE = [
  ['carina', 24, 9, 19, 0.2, 0.62], ['veil', 62, -15, 15, -0.5, 0.6], ['orion', 98, 13, 15, 0.3, 0.85], ['crab', 138, -11, 9, 0.1, 0.62], ['lagoon', 172, 11, 16, -0.9, 0.62],
  ['tarantula', 212, -13, 17, 0.4, 0.55], ['helix', 246, 17, 9, 0, 0.72], ['horsehead', 282, -12, 13, 0.2, 0.6], ['bubble', 322, 15, 12, 0.7, 0.85],
  ['orion', 304, -34, 9, 2.2, 0.6], ['carina', 118, -42, 12, 2.7, 0.5], ['veil', 190, 44, 12, 1.4, 0.5], ['lagoon', 40, 46, 11, 2.4, 0.5], ['helix', 228, -48, 6, 1, 0.6], ['tarantula', 336, 48, 12, 2, 0.45]
];
export const NEBULA_NAMES = [...new Set(NEBULAE.map(n => n[0]))];

export function createSky(renderer, scene, { milky, nebulae, coarse }) {
  // turn the panorama so that the bright heart of the galaxy hangs near the black hole
  const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), BAND), heart = D.clone().addScaledVector(X, 0.55).applyQuaternion(q.clone().invert());
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.atan2(-heart.z, heart.x)));
  const group = new THREE.Group(), R = 2000, dim = { value: 1 }, stars = { value: 1 };   // the sky steps back while a diagram is open
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 40), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { tNoise, t: { value: milky }, dim, stars },
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `${FAST}${MICRO}varying vec3 p;uniform sampler2D t;uniform float dim,stars;void main(){vec3 d=normalize(p);float a=atan(d.z,d.x)/6.2831853,b=fract(a+1.)-.5+.5;vec2 u=vec2(a+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5);
      vec2 w=vec2(b,u.y);vec3 c=textureLod(t,u,5.).rgb*.55+textureLod(t,u,3.6).rgb*.45;c=max(c-.012,0.);float l=dot(c,vec3(.33)),band=smoothstep(.004,.075,l),px=length(fwidth(d))*.62;
      vec3 q=d*9.+vec3(fbm(d*7.,4),fbm(d*7.+9.,4),fbm(d*7.+21.,4))*2.2;float n=fbm(q,7),r=ridged(q*1.6+3.,7),lane=smoothstep(.50,.78,r)*smoothstep(.30,.62,n+.12);
      vec3 glow=c*(.30+2.1*n*n)*(1.-.80*lane*band)+c*pow(ridged(q*2.7,6),5.)*.9;glow*=mix(vec3(1.),vec3(1.12,.90,.74),smoothstep(.45,.8,n));
      float s=specks(d,210.,.06+.42*band,px)+specks(d.yzx,330.,.04+.60*band*(1.-lane),px)*.75+specks(d.zxy,520.,.75*band*(1.-lane),px)*.45;vec3 hue=mix(vec3(1.,.80,.60),vec3(.70,.82,1.),h13(floor(d*210.)));
      gl_FragColor=vec4((glow*vec3(.74,.70,.78)+hue*s*.34*stars)*dim+vec3(.0004,.0006,.0012),1.);}` }));
  dome.renderOrder = 10;   /* after everything solid, so hidden sky costs nothing */ group.add(dome);
  const plate = new THREE.PlaneGeometry(2, 2, 12, 12);
  NEBULAE.forEach(([name, along, up, half, turn, gain], k) => {
    const tex = nebulae[name], a = (along * Math.PI) / 180, b = (up * Math.PI) / 180, size = R * 0.98 * Math.tan((half * 0.58 * Math.PI) / 180), aspect = tex.image.width / tex.image.height;
    const m = new THREE.Mesh(plate, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: tex }, g: { value: gain * 0.42 }, dim, tNoise, seed: { value: k * 3.7 } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      // an uneven, feathered edge, so that no picture ever shows its frame
      fragmentShader: `${FAST}varying vec2 u;uniform sampler2D t;uniform float g,seed,dim;void main(){vec2 p=(u-.5)*2.;float a=atan(p.y,p.x),r=max(length(p),max(abs(p.x),abs(p.y))*1.04);
        r+=.10*sin(a*3.+seed)+.07*sin(a*7.+seed*2.3)+.04*sin(a*13.-seed);float m=smoothstep(.98,.34,r);vec3 q=vec3(p*3.4,seed);q.xy+=vec2(fbm(q+5.,4),fbm(q+13.,4))*1.3-.65;float n=fbm(q*2.2,7),f=ridged(q*2.4+7.,7);
        vec3 c=texture2D(t,u).rgb,soft=textureLod(t,u,4.).rgb;c=max(c+(c-textureLod(t,u,2.2).rgb)*.9,0.);float l=dot(soft,vec3(.33));c*=.80+.45*n;c+=soft*pow(f,5.)*.7*smoothstep(.02,.25,l);   // sharpen, then add wisps finer than the photograph
        gl_FragColor=vec4(c*m*m*g*1.35*dim,1.);}` }));
    m.position.set(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)).multiplyScalar(R * 0.98); m.lookAt(0, 0, 0); m.rotateZ(turn); m.scale.set(size * Math.sqrt(aspect), size / Math.sqrt(aspect), 1); m.renderOrder = -9; m.name = name; group.add(m);
  });
  group.quaternion.copy(q);
  // a small copy of the whole sky as a cube, for mirrored metal and for light bent by the black hole
  const cube = new THREE.WebGLCubeRenderTarget(coarse ? 512 : 1536, { type: THREE.HalfFloatType }), stage = new THREE.Scene(); stage.add(group);
  stars.value = 0; new THREE.CubeCamera(1, 5000, cube).update(renderer, stage); stars.value = 1;   // the black hole draws its own stars, sharp
  scene.add(group);
  return { sharpen(name, tex) { for (const m of group.children) if (m.name === name) m.material.uniforms.t.value = tex; nebulae[name].dispose(); }, cube: cube.texture, dim, group, extras: group.children.slice(1) };
}
