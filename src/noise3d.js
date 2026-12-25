import * as THREE from 'three';
import { NOISE } from './glsl.js';

// The clouds, the black hole's gas and the sky ask for noise hundreds of times per pixel. Working each value out takes
// eight hashes. Here the same kind of random lattice is stored once in a small 3D texture, and the graphics card blends
// between its points in hardware, which is many times faster and looks the same.
const N = 64, data = new Uint16Array(N ** 3); for (let i = 0; i < data.length; i++) data[i] = THREE.DataUtils.toHalfFloat(Math.random());
const texture = new THREE.Data3DTexture(data, N, N, N);
Object.assign(texture, { format: THREE.RedFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1 });
texture.needsUpdate = true;
export const tNoise = { value: texture };
const at = NOISE.indexOf('float vn(vec3 x){'), end = NOISE.indexOf('float fbm(');
export const FAST = `uniform highp sampler3D tNoise;${NOISE.slice(0, at)}float vn(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*f*(f*(f*6.-15.)+10.);return textureLod(tNoise,(i+f+.5)/${N}.,0.).r;}\n${NOISE.slice(end)}`;
