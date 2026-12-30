'use strict';
/* Socle commun : événements entre modules et fabrication de formes organiques. */

const Evt = {
  _l: {},
  sur(nom, f) { (this._l[nom] = this._l[nom] || []).push(f); },
  emettre(nom, d) { const l = this._l[nom]; if (l) for (const f of l) f(d); }
};

/* Champs de distance (SDF) : négatif à l'intérieur. */
const SDF = {
  /* capsule de A à B, rayon ra vers rb */
  capsule(x, y, z, ax, ay, az, bx, by, bz, ra, rb = ra) {
    const ux = bx - ax, uy = by - ay, uz = bz - az, px = x - ax, py = y - ay, pz = z - az;
    const h = borne((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz || 1e-9));
    return Math.hypot(px - ux * h, py - uy * h, pz - uz * h) - (ra + (rb - ra) * h);
  },
  ellipsoide(x, y, z, cx, cy, cz, rx, ry, rz) {
    const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k = Math.hypot(a, b, c);
    const g = Math.hypot(a / rx, b / ry, c / rz);
    return g < 1e-6 ? -Math.min(rx, ry, rz) : k * (k - 1) / g;
  },
  sphere(x, y, z, cx, cy, cz, r) { return Math.hypot(x - cx, y - cy, z - cz) - r; },
  boite(x, y, z, cx, cy, cz, hx, hy, hz, r = 0) {
    const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r, c = Math.abs(z - cz) - hz + r;
    return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r;
  },
  union(a, b, k) { if (!k) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; },
  creuse(a, b, k) { return -SDF.union(-a, b, k); } /* a moins b */
};

/* Transforme un champ f(x,y,z) en maillage lisse (surface nets).
   min, max : [x,y,z] ; pas : taille de cellule en mètres. Renvoie une BufferGeometry indexée avec position et normal. */
function mailler({ min, max, pas, f }) {
  const nx = Math.ceil((max[0] - min[0]) / pas) + 2, ny = Math.ceil((max[1] - min[1]) / pas) + 2, nz = Math.ceil((max[2] - min[2]) / pas) + 2;
  const V = new Float32Array(nx * ny * nz), sx = 1, sy = nx, sz = nx * ny, B = 6;
  const X = i => min[0] + (i - .5) * pas, Y = j => min[1] + (j - .5) * pas, Z = k => min[2] + (k - .5) * pas;
  /* blocs loin de la surface : une seule évaluation */
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(X(i + B / 2 - .5), Y(j + B / 2 - .5), Z(k + B / 2 - .5)), loin = Math.abs(c) > B * pas * 1.5;
    for (let c3 = k; c3 < Math.min(k + B, nz); c3++) for (let c2 = j; c2 < Math.min(j + B, ny); c2++) for (let c1 = i; c1 < Math.min(i + B, nx); c1++)
      V[c1 + c2 * sy + c3 * sz] = loin ? c : f(X(c1), Y(c2), Z(c3));
  }
  const id = new Int32Array(V.length).fill(-1), P = [], I = [];
  const aretes = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const co = [0, sx, sy, sx + sy, sz, sz + sx, sz + sy, sz + sx + sy];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + j * sy + k * sz; let m = 0;
    for (let c = 0; c < 8; c++) if (V[o + co[c]] < 0) m |= 1 << c;
    if (m === 0 || m === 255) continue;
    let px = 0, py = 0, pz = 0, n = 0;
    for (const [a, b] of aretes) {
      const va = V[o + co[a]], vb = V[o + co[b]]; if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      px += (a & 1) + ((b & 1) - (a & 1)) * t; py += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; pz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++;
    }
    id[o] = P.length / 3; P.push(X(i) + px / n * pas, Y(j) + py / n * pas, Z(k) + pz / n * pas);
  }
  const quad = (a, b, c, d, inv) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; inv ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = i + j * sy + k * sz, s = V[o] < 0;
    if (s !== V[o + sx] < 0) quad(id[o - sy - sz], id[o - sz], id[o], id[o - sy], !s);
    if (s !== V[o + sy] < 0) quad(id[o - sx - sz], id[o - sx], id[o], id[o - sz], !s);
    if (s !== V[o + sz] < 0) quad(id[o - sx - sy], id[o - sy], id[o], id[o - sx], !s);
  }
  const N = new Float32Array(P.length), e = pas * .5;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1;
    N[i] = a / l; N[i + 1] = b / l; N[i + 2] = c / l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setIndex(I);
  return g;
}
