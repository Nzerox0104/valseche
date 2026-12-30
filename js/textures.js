'use strict';
/* Bruit, hasard et matériaux : toutes les textures sont calculées ici, aucun fichier image. */

const borne = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const mix = (a, b, t) => a + (b - a) * t;
const lisse = (a, b, v) => { const t = borne((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hasard = s => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
const C = hex => new THREE.Color(hex).convertSRGBToLinear();

function alea2(x, y, s) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
/* bruit de valeur ; per = période en cases (0 = infini) */
function bruit(x, y, per = 0, s = 0) {
  let xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi, xj = xi + 1, yj = yi + 1;
  if (per) { xi = ((xi % per) + per) % per; yi = ((yi % per) + per) % per; xj = ((xj % per) + per) % per; yj = ((yj % per) + per) % per; }
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = alea2(xi, yi, s), b = alea2(xj, yi, s), c = alea2(xi, yj, s), d = alea2(xj, yj, s);
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}
function fbm(x, y, oct, per = 0, s = 0) {
  let v = 0, a = .5, t = 0;
  for (let i = 0; i < oct; i++) { v += a * bruit(x, y, per, s + i); t += a; a *= .5; x *= 2; y *= 2; per *= 2; }
  return v / t;
}
/* cellules : renvoie [distance au bord, identifiant] */
const _cel = [0, 0];
function cellules(x, y, per, s) {
  const xi = Math.floor(x), yi = Math.floor(y); let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const cx = xi + i, cy = yi + j, wx = ((cx % per) + per) % per, wy = ((cy % per) + per) % per;
    const px = cx + .15 + .7 * alea2(wx, wy, s), py = cy + .15 + .7 * alea2(wx, wy, s + 7);
    const d = Math.hypot(px - x, py - y);
    if (d < d1) { d2 = d1; d1 = d; id = alea2(wx, wy, s + 13); } else if (d < d2) d2 = d;
  }
  _cel[0] = d2 - d1; _cel[1] = id; return _cel;
}

const MAT = {};
let ANISO = 4;

function texDe(canvas, srgb) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO;
  if (srgb) t.encoding = THREE.sRGBEncoding;
  return t;
}
/* f(u, v, o) remplit o = [r, g, b, hauteur, rugosité] ; ech = mètres couverts par la texture */
function matiere(nom, { n = 512, ech = 2, bosse = 2, metal = 0, env = 1, f, plus = {} }) {
  const H = new Float32Array(n * n), o = [0, 0, 0, 0, .9];
  const can = () => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
  const cc = can(), cn = can(), cr = can();
  const xc = cc.getContext('2d'), xn = cn.getContext('2d'), xr = cr.getContext('2d');
  const ic = xc.createImageData(n, n), im = xn.createImageData(n, n), ir = xr.createImageData(n, n);
  for (let y = 0, i = 0, k = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4, k++) {
    o[4] = .9; f(x / n, y / n, o);
    ic.data[i] = o[0] * 255; ic.data[i + 1] = o[1] * 255; ic.data[i + 2] = o[2] * 255; ic.data[i + 3] = 255;
    H[k] = o[3];
    ir.data[i] = 255; ir.data[i + 1] = o[4] * 255; ir.data[i + 2] = metal * 255; ir.data[i + 3] = 255;
  }
  const m = n - 1, g = bosse * n / 128;
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) {
    const dx = (H[y * n + ((x + 1) & m)] - H[y * n + ((x - 1) & m)]) * g;
    const dy = (H[((y + 1) & m) * n + x] - H[((y - 1) & m) * n + x]) * g;
    const l = 1 / Math.hypot(dx, dy, 1);
    im.data[i] = (-dx * l * .5 + .5) * 255; im.data[i + 1] = (dy * l * .5 + .5) * 255; im.data[i + 2] = (l * .5 + .5) * 255; im.data[i + 3] = 255;
  }
  xc.putImageData(ic, 0, 0); xn.putImageData(im, 0, 0); xr.putImageData(ir, 0, 0);
  const mt = new THREE.MeshStandardMaterial(Object.assign({
    map: texDe(cc, true), normalMap: texDe(cn), roughnessMap: texDe(cr), roughness: 1,
    metalness: metal, vertexColors: true, envMapIntensity: env
  }, plus));
  mt.userData.ech = ech; mt.name = nom;
  return MAT[nom] = mt;
}

const RECETTES = [
  ['herbe', { ech: 3.2, bosse: 3, env: .5, f(u, v, o) {
    const a = fbm(u * 6, v * 6, 4, 6, 1), b = fbm(u * 60, v * 24, 3, 12, 5), c = bruit(u * 128, v * 128, 128, 9);
    const p = lisse(.35, .7, a * .55 + b * .45), s = .62 + b * .5 + c * .16;
    o[0] = mix(.27, .43, p) * s; o[1] = mix(.29, .38, p) * s; o[2] = mix(.15, .22, p) * s; o[3] = b * .7 + c * .3; o[4] = .95; } }],
  ['terre', { ech: 3, bosse: 4, env: .5, f(u, v, o) {
    const a = fbm(u * 5, v * 5, 5, 5, 21), c = cellules(u * 26, v * 26, 26, 3), g = bruit(u * 200, v * 200, 200, 2);
    const cail = c[1] > .72 ? lisse(.05, .4, c[0]) : 0, s = .7 + a * .55 + g * .12;
    o[0] = mix(.36, .5, cail) * s; o[1] = mix(.29, .46, cail) * s; o[2] = mix(.2, .4, cail) * s; o[3] = a * .6 + cail * .5 + g * .1; } }],
  ['asphalte', { ech: 4, bosse: 2.2, env: .6, f(u, v, o) {
    const g = bruit(u * 256, v * 256, 256, 4), a = fbm(u * 4, v * 4, 4, 4, 31), r = Math.abs(fbm(u * 5 + .3, v * 5, 5, 5, 77) - .5);
    const f = r < .009 ? 1 : 0, s = .155 + a * .11 + g * .07;
    o[0] = o[1] = s * (f ? .4 : 1); o[1] *= .99; o[2] = o[0] * .97; o[3] = g * .35 + a * .3 - f * .8; o[4] = .82 + g * .15; } }],
  ['enduit', { ech: 3, bosse: 1.6, f(u, v, o) {
    const a = fbm(u * 4, v * 4, 5, 4, 41), g = fbm(u * 40, v * 40, 3, 40, 42), t = lisse(.56, .74, fbm(u * 3, v * 6, 4, 3, 43));
    const s = (.8 + g * .2) * (1 - t * .33) * (.86 + a * .26);
    o[0] = .8 * s; o[1] = .755 * s; o[2] = .67 * s; o[3] = g * .7 + a * .6 - (t > .85 ? .25 : 0); } }],
  ['pierre', { ech: 2.4, bosse: 5, f(u, v, o) {
    const w = fbm(u * 6, v * 6, 2, 6, 60) * .5, c = cellules(u * 7 + w, v * 11 + w, 77, 5), g = fbm(u * 50, v * 50, 3, 50, 61);
    const j = lisse(.02, .13, c[0]), k = (.62 + c[1] * .4) * (.75 + g * .45);
    o[0] = mix(.5, .66 * k, j); o[1] = mix(.46, .61 * k, j); o[2] = mix(.39, .52 * k, j); o[3] = j * .8 + g * .35; } }],
  ['planches', { ech: 1.6, bosse: 3, f(u, v, o) {
    const n = 8, p = Math.floor(u * n), x = u * n - p, r = alea2(p, 0, 71), b = Math.min(x, 1 - x);
    const g = fbm(u * 48 + r * 9, v * 3 + r * 5, 4, 48, 72), j = b < .035 ? .25 : 1, s = (.55 + r * .3 + g * .5) * j;
    o[0] = .56 * s; o[1] = .43 * s; o[2] = .3 * s; o[3] = (b < .035 ? 0 : .7) + g * .3; o[4] = .75 + g * .2; } }],
  ['tuiles', { ech: 2.6, bosse: 5, f(u, v, o) {
    const nx = 12, ny = 8, y = v * ny, r = Math.floor(y), x = u * nx, c = Math.floor(x), fx = x - c, fy = y - r;
    const id = alea2(c, r, 81), g = fbm(u * 30, v * 30, 3, 30, 82), m = lisse(.58, .72, fbm(u * 5, v * 5, 4, 5, 83));
    const a = Math.sin(fx * Math.PI), s = (.5 + id * .38 + g * .3) * (.45 + a * .55) * (fy < .1 ? .45 : 1);
    o[0] = mix(.63, .34, m) * s; o[1] = mix(.35, .33, m) * s; o[2] = mix(.25, .23, m) * s; o[3] = a + (1 - fy) * .5; } }],
  ['tole', { ech: 2, bosse: 3, metal: .35, f(u, v, o) {
    const a = Math.sin(u * Math.PI * 2 * 12) * .5 + .5, r = lisse(.5, .66, fbm(u * 5, v * 5, 5, 5, 91)), g = bruit(u * 128, v * 128, 128, 92);
    const s = .85 + g * .15;
    o[0] = mix(.62, .4, r) * s; o[1] = mix(.63, .22, r) * s; o[2] = mix(.62, .12, r) * s; o[3] = a; o[4] = mix(.45, .95, r); } }],
  ['beton', { ech: 3, bosse: 1.6, f(u, v, o) {
    const a = fbm(u * 5, v * 5, 5, 5, 101), g = bruit(u * 180, v * 180, 180, 102), t = lisse(.55, .75, fbm(u * 8, v * 2, 4, 2, 103));
    const s = (.5 + a * .22 + g * .07) * (1 - t * .3);
    o[0] = s; o[1] = s * .985; o[2] = s * .95; o[3] = a * .5 + g * .3; } }],
  ['carrelage', { ech: 1.6, bosse: 1.5, f(u, v, o) {
    const n = 4, x = u * n, y = v * n, fx = x % 1, fy = y % 1, b = Math.min(fx, fy, 1 - fx, 1 - fy), id = alea2(Math.floor(x), Math.floor(y), 111);
    const s = fbm(u * 6, v * 6, 5, 6, 112), j = b < .018 ? .4 : 1, k = (.55 + id * .08 + s * .3) * j;
    o[0] = .86 * k; o[1] = .84 * k; o[2] = .78 * k; o[3] = j; o[4] = .35 + s * .5; } }],
  ['toile', { ech: .8, bosse: 1.6, f(u, v, o) {
    const t = Math.sin(u * 402) * Math.sin(v * 402) * .5 + .5, a = fbm(u * 4, v * 4, 5, 4, 121), s = .55 + a * .5 + t * .1;
    o[0] = o[1] = o[2] = .72 * s; o[3] = t * .4 + a; } }],
  ['peinture', { ech: 2.2, bosse: 1.2, metal: .1, f(u, v, o) {
    const a = fbm(u * 5, v * 5, 5, 5, 131), r = lisse(.58, .66, a), g = bruit(u * 160, v * 160, 160, 132), d = fbm(u * 3, v * 3, 4, 3, 133);
    const s = .7 + d * .35;
    o[0] = mix(.85 * s, .33, r); o[1] = mix(.85 * s, .18, r); o[2] = mix(.85 * s, .1, r); o[3] = r * .5 * g; o[4] = mix(.32 + d * .35, .95, r); } }],
  ['ecorce', { ech: 1, bosse: 5, env: .5, f(u, v, o) {
    const a = fbm(u * 16, v * 4, 5, 4, 141), r = 1 - Math.abs(a - .5) * 2, s = .45 + a * .6;
    o[0] = .38 * s; o[1] = .31 * s; o[2] = .25 * s; o[3] = r; } }],
  ['acier', { n: 256, ech: .25, bosse: .5, metal: .85, f(u, v, o) {
    const g = fbm(u * 6, v * 90, 3, 6, 151), a = fbm(u * 7, v * 7, 4, 7, 152), us = lisse(.62, .78, a);
    const s = mix(.2, .36, us) + g * .05;
    o[0] = s; o[1] = s * 1.01; o[2] = s * 1.03; o[3] = g * .5; o[4] = mix(.5, .3, us) + g * .12; } }],
  ['polymere', { n: 256, ech: .06, bosse: 1.3, f(u, v, o) {
    const g = bruit(u * 64, v * 64, 64, 161), s = .085 + g * .035; o[0] = o[1] = o[2] = s; o[3] = g; o[4] = .72; } }],
  ['noyer', { n: 256, ech: .22, bosse: .8, f(u, v, o) {
    const g = fbm(u * 3 + fbm(u * 4, v * 4, 3, 4, 171) * .6, v * 40, 4, 0, 172), r = Math.sin((v * 7 + g * 2.2) * 6.283) * .5 + .5, s = .5 + g * .55 + r * .12;
    o[0] = .52 * s; o[1] = .27 * s; o[2] = .13 * s; o[3] = g; o[4] = .42 + g * .25; } }]
];

/* végétation : textures dessinées, avec transparence */
function dessin(l, h, f) { const c = document.createElement('canvas'); c.width = l; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = ANISO; return t; }
const texPin = () => dessin(256, 256, x => {
  const r = hasard(11); x.lineCap = 'round';
  const rameau = (x0, y0, a, L, w) => {
    const x1 = x0 + Math.cos(a) * L, y1 = y0 + Math.sin(a) * L;
    x.strokeStyle = '#3d3022'; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke();
    for (let t = .06; t < 1.03; t += .028) for (const s of [-1, 1]) {
      const px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t, b = a + s * (.75 + r() * .45), l = 13 + r() * 13, g = 34 + r() * 46;
      x.strokeStyle = `rgb(${g * .72 | 0},${g * 1.05 | 0},${g * .62 | 0})`; x.lineWidth = 2.1;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(b) * l, py + Math.sin(b) * l); x.stroke();
    }
  };
  rameau(2, 128, 0, 238, 6);
  for (let i = 0; i < 8; i++) { const t = 22 + i * 25; for (const s of [-1, 1]) rameau(t, 128, s * (.85 - i * .03), 108 - i * 11, 3); }
});
const texFeuilles = () => dessin(256, 256, x => {
  const r = hasard(5);
  for (let i = 0; i < 9; i++) { x.strokeStyle = '#4a3b2c'; x.lineWidth = 3; x.beginPath(); x.moveTo(128, 250); x.quadraticCurveTo(128 + (r() - .5) * 80, 150, 20 + r() * 216, 20 + r() * 150); x.stroke(); }
  for (let i = 0; i < 330; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 112, px = 128 + Math.cos(a) * d, py = 122 + Math.sin(a) * d, g = .55 + r() * .6, k = r();
    x.fillStyle = `rgb(${mix(96, 128, k) * g | 0},${mix(92, 84, k) * g | 0},${mix(44, 34, k) * g | 0})`;
    x.save(); x.translate(px, py); x.rotate(r() * 6.28); x.beginPath(); x.ellipse(0, 0, 9 + r() * 5, 4.500 + r() * 2, 0, 0, 6.3); x.fill(); x.restore();
  }
});
const texTouffe = () => dessin(256, 128, x => {
  const r = hasard(3); x.lineCap = 'round';
  for (let i = 0; i < 95; i++) {
    const px = 14 + r() * 228, h = 40 + r() * 80, k = r(), g = .6 + r() * .55, d = (r() - .5) * 60;
    x.strokeStyle = `rgb(${mix(104, 158, k) * g | 0},${mix(104, 138, k) * g | 0},${mix(58, 84, k) * g | 0})`;
    for (let s = 0; s < 6; s++) { const t0 = s / 6, t1 = (s + 1.1) / 6; x.lineWidth = 4 * (1 - t0) + .7;
      x.beginPath(); x.moveTo(px + d * t0 * t0, 128 - h * t0); x.lineTo(px + d * t1 * t1, 128 - h * t1); x.stroke(); }
  }
});
