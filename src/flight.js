import * as THREE from 'three';

// Shared by the Hubble and Voyager films: how to turn from one view to another without the camera whipping round.
const eye = new THREE.Vector3(), high = new THREE.Vector3(), swing = new THREE.Quaternion(), still = new THREE.Quaternion();
const length = (p, q, f) => Math.exp(THREE.MathUtils.lerp(Math.log(p.length()), Math.log(q.length()), f));

/** Part of the way from p to q: the direction turns and the length eases on a log scale. */
export const turned = (p, q, f, out) => { const l = length(p, q, f); return out.copy(p).normalize().lerp(eye.copy(q).normalize(), f).normalize().multiplyScalar(l); };
/** Swing v round towards another direction by k, the short way, and ease its length along. */
export const toward = (v, to, k) => { const l = length(v, to, k); swing.setFromUnitVectors(high.copy(v).normalize(), eye.copy(to).normalize()); return v.copy(high.applyQuaternion(still.identity().slerp(swing, k))).multiplyScalar(l); };
