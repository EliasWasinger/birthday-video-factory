// Plush characters: smooth blended shapes (signed distance fields) turned into meshes, plus short shell fur.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
// Blob: {c:[x,y,z], r:[rx,ry,rz], q?:[ax,ay,az]} (q = rotation in radians), or a limb {a:[..], b:[..], r:[ra,rb]}.
function compileBlob(b) {
  if (b.a) { const a = V(...b.a), d = V(...b.b).sub(a), L = d.lengthSq(); return p => { const x = p.x - a.x, y = p.y - a.y, z = p.z - a.z, t = Math.min(1, Math.max(0, (x * d.x + y * d.y + z * d.z) / L)); return Math.hypot(x - d.x * t, y - d.y * t, z - d.z * t) - (b.r[0] + (b.r[1] - b.r[0]) * t); }; }
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(b.q || [0, 0, 0]))).invert(), v = V(0, 0, 0), [rx, ry, rz] = b.r;
  return p => { v.set(p.x - b.c[0], p.y - b.c[1], p.z - b.c[2]).applyMatrix4(m); const k0 = Math.hypot(v.x / rx, v.y / ry, v.z / rz), k1 = Math.hypot(v.x / rx / rx, v.y / ry / ry, v.z / rz / rz); return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
}
// Naive surface nets: one vertex per crossed cell, averaged edge crossings.
export function blobGeometry(blobs, { k = .12, res = 44, color = '#ffffff', paint = [] } = {}) {
  const fs = blobs.map(compileBlob), sdf = p => { let d = 1e9; for (const f of fs) d = smin(d, f(p), k); return d; };
  const box = new THREE.Box3(); for (const b of blobs) for (const [c, r] of b.a ? [[b.a, b.r[0]], [b.b, b.r[1]]] : [[b.c, Math.max(...b.r)]]) { box.expandByPoint(V(...c).addScalar(r + .06)); box.expandByPoint(V(...c).addScalar(-r - .06)); }
  const size = box.getSize(V(0, 0, 0)), h = Math.max(size.x, size.y, size.z) / res, n = [size.x, size.y, size.z].map(s => Math.ceil(s / h) + 2), at = (i, j, l) => i + n[0] * (j + n[1] * l), g = new Float32Array(n[0] * n[1] * n[2]), p = V(0, 0, 0);
  for (let l = 0; l < n[2]; l++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) g[at(i, j, l)] = sdf(p.set(box.min.x + i * h, box.min.y + j * h, box.min.z + l * h));
  const pos = [], idx = [], cell = new Int32Array(g.length).fill(-1);
  for (let l = 0; l < n[2] - 1; l++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let x = 0, y = 0, z = 0, c = 0; const v = (a, b, d) => g[at(i + a, j + b, l + d)];
    for (let e = 0; e < 12; e++) { const ax = e >> 2, u = e & 1, w = (e >> 1) & 1, s = ax === 0 ? [0, u, w] : ax === 1 ? [u, 0, w] : [u, w, 0], t = [...s]; t[ax] = 1; const p0 = v(...s), p1 = v(...t); if ((p0 < 0) !== (p1 < 0)) { const f = p0 / (p0 - p1); x += s[0] + (t[0] - s[0]) * f; y += s[1] + (t[1] - s[1]) * f; z += s[2] + (t[2] - s[2]) * f; c++; } }
    if (c) { cell[at(i, j, l)] = pos.length / 3; pos.push(box.min.x + (i + x / c) * h, box.min.y + (j + y / c) * h, box.min.z + (l + z / c) * h); }
  }
  const quad = (a, b, c, d, f) => { if (Math.min(a, b, c, d) < 0) return; f ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); };
  for (let l = 1; l < n[2] - 1; l++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) { const s = g[at(i, j, l)] < 0;
    if (s !== g[at(i + 1, j, l)] < 0) quad(cell[at(i, j - 1, l - 1)], cell[at(i, j, l - 1)], cell[at(i, j, l)], cell[at(i, j - 1, l)], s);
    if (s !== g[at(i, j + 1, l)] < 0) quad(cell[at(i - 1, j, l - 1)], cell[at(i - 1, j, l)], cell[at(i, j, l)], cell[at(i, j, l - 1)], s);
    if (s !== g[at(i, j, l + 1)] < 0) quad(cell[at(i - 1, j - 1, l)], cell[at(i, j - 1, l)], cell[at(i, j, l)], cell[at(i - 1, j, l)], s); }
  const nor = [], col = [], base = new THREE.Color(color), e = h * .7, q = V(0, 0, 0), marks = paint.map(m => ({ f: compileBlob(m), c: new THREE.Color(m.col), s: m.soft ?? .05 }));
  for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], d = (a, b, c) => sdf(q.set(x + a, y + b, z + c)) - sdf(q.set(x - a, y - b, z - c)), v = V(d(e, 0, 0), d(0, e, 0), d(0, 0, e)).normalize(); nor.push(v.x, v.y, v.z);
    const c = base.clone(); q.set(x, y, z); for (const m of marks) c.lerp(m.c, THREE.MathUtils.smoothstep(-m.f(q), -m.s, m.s)); col.push(c.r, c.g, c.b); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); return geo;
}
const SHELLS = 22;
export function furMesh(geo, { len = .05, density = 60, droop = .35, rough = .85 } = {}) {
  const grp = new THREE.Group(), core = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); core.material.color.setScalar(.72); core.castShadow = core.receiveShadow = true; grp.add(core);
  if (len > 0) for (let i = 1; i <= SHELLS; i++) { const h = i / SHELLS, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough });
    m.onBeforeCompile = s => { Object.assign(s.uniforms, { uH: { value: h }, uL: { value: len }, uD: { value: density }, uG: { value: droop } });
      s.vertexShader = 'uniform float uH,uL,uG; varying vec3 vB;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vB=position; vec3 transformed=position+normalize(normal+vec3(0.,-uG*uH,0.))*uL*uH;');
      s.fragmentShader = `uniform float uH,uD; varying vec3 vB; vec3 h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 g=vB*uD,c0=floor(g);float keep=0.,tone=1.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 c=c0+vec3(x,y,z),r=h3(c+17.);float d=length(g-c-r);float t=(.55+.45*r.x)*(1.-d*1.05);if(t>uH){keep=1.;tone=.9+.2*r.y;}}
        if(keep<.5)discard; diffuseColor.rgb*=mix(.74,1.13,uH)*tone;`); };
    m.customProgramCacheKey = () => 'fur'; const s = new THREE.Mesh(geo, m); s.receiveShadow = true; grp.add(s); }
  return grp;
}
export const smooth = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .45, clearcoat: .3, clearcoatRoughness: .4, ...o });
export function ball(r, mat, pos = [0, 0, 0], sc = [1, 1, 1]) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), mat); m.position.set(...pos); m.scale.set(...sc); m.castShadow = true; return m; }
// Big glossy eye with lid. look(x,y) in -1..1, open 0..1
export function eye(r, iris, lid) {
  const g = new THREE.Group(), gl = smooth('#fff', { roughness: .08, clearcoat: 1, clearcoatRoughness: .03 }); g.add(ball(r, gl));
  const p = new THREE.Group(), cap = (ang, rr, mat) => { const m = new THREE.Mesh(new THREE.SphereGeometry(rr, 40, 20, 0, 7, 0, ang), mat); m.rotation.x = Math.PI / 2; return m; };
  p.add(cap(.86, r * 1.012, smooth(iris, { roughness: .15, clearcoat: 1 })), cap(.58, r * 1.024, smooth('#0d0a0c', { roughness: .1, clearcoat: 1 })));
  const w = new THREE.MeshBasicMaterial({ color: '#fff' }); g.add(ball(r * .2, w, [r * .34, r * .42, r * .86]), ball(r * .09, w, [-r * .3, -r * .22, r * .96])); g.add(p);
  const mk = s => { const m = new THREE.Mesh(new THREE.SphereGeometry(r * 1.07, 36, 18, 0, 7, 0, Math.PI / 2), smooth(lid, { roughness: .8, clearcoat: 0, side: 2 })); const h = new THREE.Group(); h.add(m); if (s < 0) m.rotation.x = Math.PI; g.add(h); return h; }; const up = mk(1), lo = mk(-1);
  g.userData = { look: (x, y) => p.rotation.set(-y * .45, x * .5, 0), open: o => { up.rotation.x = THREE.MathUtils.lerp(.1, -1.25, o); lo.rotation.x = THREE.MathUtils.lerp(0, 1.35, Math.min(1, o * 1.1)); } }; g.userData.open(.85); return g;
}
