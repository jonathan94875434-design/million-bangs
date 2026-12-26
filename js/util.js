import * as THREE from 'three';
// 幾個檔案共用的小工具
export const q = new URLSearchParams(location.search), NOLOCK = q.has('nolock');
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rnd = (a, b) => a + Math.random() * (b - a), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const esc = (s) => String(s).replace(/[<>&"]/g, '');
