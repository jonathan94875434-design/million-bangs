import { W, D, DOOR } from './data.js';
// 哪裡算「屋裡」：天光、煙、反射都要分屋裡屋外，所有著色器共用這兩個函式。
const HX = W / 2, HZ = D / 2;
export const INSIDE = `float insideK(vec3 p) { float dr = smoothstep(${(DOOR + 4).toFixed(1)}, ${(DOOR - 1).toFixed(1)}, abs(p.x)); return step(abs(p.x), ${(HX + 0.12).toFixed(2)}) * step(p.y, 11.08) * step(${(-HZ - 0.12).toFixed(2)}, p.z) * mix(step(p.z, ${(HZ + 0.1).toFixed(2)}), smoothstep(${(HZ + 2.5).toFixed(1)}, 2., p.z), dr); }
float smokeIn(vec3 p) { float dz = clamp((p.z - ${HZ.toFixed(2)}) / 9., 0., 1.), wb = sin(p.x * 1.3 + p.z * .9) * .13 + sin(p.y * 1.7 - p.x * .8 + p.z * 1.9) * .11; float o = (1. - dz) * (1. - dz) * smoothstep(1., .45, length(vec2(p.x / ${(DOOR + 0.3).toFixed(1)}, (p.y - 3.0 - dz * dz * 5.) / 4.4)) * (1. - dz * .25) + wb * (.4 + dz * 2.)); return smoothstep(${(HX + 0.1).toFixed(2)}, ${(HX - 0.1).toFixed(2)}, abs(p.x)) * step(p.y, 11.) * step(${(-HZ).toFixed(2)}, p.z) * (p.z < ${HZ.toFixed(2)} ? 1. : o); }`;
