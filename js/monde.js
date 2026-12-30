'use strict';
/* Monde : relief, village de Valsèche, végétation, ciel, collisions et navigation. Tout est procédural.
   Sommaire : 1 terrain · 2 collisions · 3 maçonnerie · 4 matériaux · 5 mobilier · 6 extérieurs · 7 bâtiments
              8 lieux · 9 végétation · 10 ciel · 11 navigation · 12 carte · 13 création */

const Monde = (() => {
  const V3 = THREE.Vector3;
  const LIM = 195, DEMI = 260, PAS = 2.5, NC = DEMI * 2 / PAS, NS = NC + 1;
  const EAU_Y = -.5, LAC = { x: 105, z: 115, r: 31 };
  const alea = hasard(20417);
  const entre = (a, b) => a + (b - a) * alea();
  const choix = t => t[Math.floor(alea() * t.length)];
  const uTemps = { value: 0 }, uVent = { value: 1 };

  /* ================= 1. TERRAIN ================= */
  /* plateaux aplatis à y = 0 : centre, demi-côtés, largeur de raccord */
  const PLATS = [
    { x: 0, z: 0, a: 66, b: 30, f: 24 }, { x: 0, z: -8, a: 24, b: 58, f: 22 },
    { x: -110, z: -12, a: 17, b: 14, f: 18 }, { x: 120, z: -100, a: 31, b: 25, f: 22 },
    { x: -130, z: -115, a: 33, b: 29, f: 20 }, { x: 0, z: -165, a: 19, b: 23, f: 16 },
    { x: -110, z: 110, a: 28, b: 24, f: 22 }, { x: LAC.x, z: LAC.z, a: 34, b: 32, f: 24 }
  ];
  const CHEMINS = [
    [[-92, -2], [-90, -30], [-107, -60], [-122, -84], [-124, -104]],
    [[88, -2], [92, -30], [107, -55], [113, -78], [117, -96]],
    [[66, 2], [64, 30], [58, 60], [65, 90], [73, 107]],
    [[-72, 2], [-74, 35], [-91, 65], [-104, 88], [-109, 108]],
    [[-92, 116], [-50, 128], [0, 123], [38, 118], [68, 110]],
    [[-98, -112], [-60, -127], [-25, -138], [-2, -139]],
    [[2, -139], [40, -131], [74, -111], [100, -100]]
  ];
  /* lissage Catmull-Rom des tracés */
  const TRACES = CHEMINS.map(p => {
    const s = [];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[Math.max(i - 1, 0)], b = p[i], c = p[i + 1], d = p[Math.min(i + 2, p.length - 1)];
      for (let k = 0; k < 8; k++) { const t = k / 8, t2 = t * t, t3 = t2 * t; s.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); }
    }
    s.push(p[p.length - 1]); return s;
  });

  /* champ de distance aux chemins de terre, 0,5 m par case */
  const NM = 1024, KM = NM / (DEMI * 2);
  const DC = new Float32Array(NM * NM).fill(40);
  const caseM = (x, z) => borne(Math.floor((z + DEMI) * KM), 0, NM - 1) * NM + borne(Math.floor((x + DEMI) * KM), 0, NM - 1);
  const distChemin = (x, z) => DC[caseM(x, z)];
  const distRoute = (x, z) => Math.min(Math.abs(z), z > -143 ? Math.abs(x) : Math.hypot(x, z + 143));

  function peindreDistances() {
    const R = 14;
    for (const t of TRACES) for (let s = 0; s < t.length - 1; s++) {
      const [ax, az] = t[s], [bx, bz] = t[s + 1], ux = bx - ax, uz = bz - az, l2 = ux * ux + uz * uz;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R + DEMI) * KM)), i1 = Math.min(NM - 1, Math.ceil((Math.max(ax, bx) + R + DEMI) * KM));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - R + DEMI) * KM)), j1 = Math.min(NM - 1, Math.ceil((Math.max(az, bz) + R + DEMI) * KM));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = (i + .5) / KM - DEMI, z = (j + .5) / KM - DEMI, h = borne(((x - ax) * ux + (z - az) * uz) / l2);
        const d = Math.hypot(x - ax - ux * h, z - az - uz * h), o = j * NM + i; if (d < DC[o]) DC[o] = d;
      }
    }
  }
  function platitude(x, z) {
    let m = 0;
    for (const p of PLATS) { const d = Math.hypot(Math.max(Math.abs(x - p.x) - p.a, 0), Math.max(Math.abs(z - p.z) - p.b, 0)); if (d < p.f) m = Math.max(m, 1 - lisse(0, p.f, d)); }
    return m;
  }
  function relief(x, z) {
    const c = Math.max(Math.abs(x), Math.abs(z));
    const col = (fbm(x * .0125 + 5, z * .0125 + 9, 3, 0, 301) - .4) * 24, dt = (fbm(x * .06, z * .06, 3, 0, 311) - .5) * 2.4;
    const bord = lisse(160, 268, c + (bruit(x * .03, z * .03, 0, 320) - .5) * 26) * 36;
    const pl = platitude(x, z), pc = 1 - lisse(2.4, 11, distChemin(x, z));
    let h = (Math.max(col, -1.4 + col * .15) + bord) * (1 - pl) + dt * (1 - pl * .97) * (1 - pc);
    /* les routes percent le relief et montent doucement vers les cols */
    const re = 1 - lisse(6.2, 30, Math.abs(z)), rn = z > -146 ? 1 - lisse(6.2, 30, Math.abs(x)) : (1 - lisse(6.2, 30, Math.abs(x))) * (1 - lisse(-146, -190, z));
    if (re > 0) h = mix(h, lisse(166, 268, Math.abs(x)) * 15, re);
    if (rn > 0) h = mix(h, lisse(166, 268, Math.abs(z)) * 15, rn);
    const dl = Math.hypot(x - LAC.x, z - LAC.z), rl = LAC.r + (bruit(Math.atan2(z - LAC.z, x - LAC.x) * 1.6 + 9, 3, 0, 330) - .5) * 13;
    if (dl < rl + 6) h -= 3.1 * lisse(rl + 4, rl - 15, dl);
    return h;
  }
  const H = new Float32Array(NS * NS);
  function calculerRelief() { for (let j = 0; j < NS; j++) for (let i = 0; i < NS; i++) H[j * NS + i] = relief(i * PAS - DEMI, j * PAS - DEMI); }
  /* interpolation exacte des deux triangles de chaque maille (diagonale b-c) */
  function hauteur(x, z) {
    let u = (x + DEMI) / PAS, v = (z + DEMI) / PAS;
    u = u < 0 ? 0 : u > NC - 1e-4 ? NC - 1e-4 : u; v = v < 0 ? 0 : v > NC - 1e-4 ? NC - 1e-4 : v;
    const i = u | 0, j = v | 0, o = j * NS + i, b = H[o + 1], c = H[o + NS]; u -= i; v -= j;
    if (u + v <= 1) { const a = H[o]; return a + (b - a) * u + (c - a) * v; }
    const d = H[o + NS + 1]; return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  const eau = (x, z) => Math.hypot(x - LAC.x, z - LAC.z) > 48 ? 0 : Math.max(0, EAU_Y - hauteur(x, z));

  /* ================= 2. COLLISIONS ================= */
  /* corps orientés en lacet (rayon r : cylindre). Masque : 1 corps, 2 balles, 4 vue, 8 on peut marcher dessus */
  const corps = [], CEL = 4, NH = 132, HO = NH * CEL / 2;
  let hDeb = null, hList = null, tampon = 0;
  function ajouterCorps(o) { o.st = 0; o.c = o.c === undefined ? 1 : o.c; o.s = o.s || 0; o.r = o.r || 0; corps.push(o); return o; }
  function indexer() {
    const cases = Array.from({ length: NH * NH }, () => []);
    corps.forEach((b, k) => {
      const ex = b.r || Math.abs(b.hx * b.c) + Math.abs(b.hz * b.s), ez = b.r || Math.abs(b.hx * b.s) + Math.abs(b.hz * b.c); b.ex = ex; b.ez = ez;
      for (let j = Math.floor((b.z - ez + HO) / CEL); j <= Math.floor((b.z + ez + HO) / CEL); j++) for (let i = Math.floor((b.x - ex + HO) / CEL); i <= Math.floor((b.x + ex + HO) / CEL); i++)
        if (i >= 0 && j >= 0 && i < NH && j < NH) cases[j * NH + i].push(k);
    });
    hDeb = new Int32Array(NH * NH + 1); let n = 0; cases.forEach((c, i) => { hDeb[i] = n; n += c.length; }); hDeb[NH * NH] = n;
    hList = new Int32Array(n); n = 0; for (const c of cases) for (const k of c) hList[n++] = k;
  }
  const caseH = v => Math.floor((v + HO) / CEL);
  const dedans = (b, x, z, g) => {
    const dx = x - b.x, dz = z - b.z; if (b.r) return dx * dx + dz * dz < (b.r + g) * (b.r + g);
    return Math.abs(dx * b.c - dz * b.s) < b.hx + g && Math.abs(dx * b.s + dz * b.c) < b.hz + g;
  };
  function sol(x, z, pieds) {
    let y = hauteur(x, z); const i = caseH(x), j = caseH(z); if (i < 0 || j < 0 || i >= NH || j >= NH) return y;
    const o = j * NH + i, lim = pieds + .45;
    for (let k = hDeb[o]; k < hDeb[o + 1]; k++) { const b = corps[hList[k]]; if ((b.m & 8) && b.y1 <= lim && b.y1 > y && dedans(b, x, z, .06)) y = b.y1; }
    return y;
  }
  function plafond(x, z, tete) {
    let y = Infinity; const i = caseH(x), j = caseH(z); if (i < 0 || j < 0 || i >= NH || j >= NH) return y;
    const o = j * NH + i;
    for (let k = hDeb[o]; k < hDeb[o + 1]; k++) { const b = corps[hList[k]]; if ((b.m & 9) && b.y0 >= tete - .25 && b.y0 < y && dedans(b, x, z, .12)) y = b.y0; }
    return y;
  }
  function deplacer(pos, rayon, haut) {
    for (let it = 0; it < 4; it++) {
      let bouge = false; tampon++;
      const i0 = Math.max(0, caseH(pos.x - rayon)), i1 = Math.min(NH - 1, caseH(pos.x + rayon)), j0 = Math.max(0, caseH(pos.z - rayon)), j1 = Math.min(NH - 1, caseH(pos.z + rayon));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let o = j * NH + i, k = hDeb[o]; k < hDeb[o + 1]; k++) {
        const b = corps[hList[k]]; if (b.st === tampon) continue; b.st = tampon;
        if (!(b.m & 1) || b.y1 <= pos.y + .45 || b.y0 >= pos.y + haut - .04) continue;
        const dx = pos.x - b.x, dz = pos.z - b.z;
        if (b.r) { const d = Math.hypot(dx, dz), R = b.r + rayon; if (d < R) { const f = d > 1e-4 ? (R - d) / d : 0; pos.x += d > 1e-4 ? dx * f : R; pos.z += dz * f; bouge = true; } continue; }
        const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, qx = borne(lx, -b.hx, b.hx), qz = borne(lz, -b.hz, b.hz);
        let px = lx - qx, pz = lz - qz; const d2 = px * px + pz * pz; if (d2 >= rayon * rayon) continue;
        if (d2 > 1e-8) { const d = Math.sqrt(d2), f = (rayon - d) / d; px *= f; pz *= f; }
        else { const sx = b.hx - Math.abs(lx), sz = b.hz - Math.abs(lz); if (sx < sz) { px = (lx < 0 ? -1 : 1) * (sx + rayon); pz = 0; } else { px = 0; pz = (lz < 0 ? -1 : 1) * (sz + rayon); } }
        pos.x += px * b.c + pz * b.s; pos.z += -px * b.s + pz * b.c; bouge = true;
      }
      if (!bouge) break;
    }
    pos.x = borne(pos.x, -LIM, LIM); pos.z = borne(pos.z, -LIM, LIM); return pos;
  }

  const _r = { t: 0, point: new V3(), normale: new V3(), matiere: 'terre' }, _n = [0, 0, 0];
  /* distance d'entrée du rayon dans un corps, ou -1 ; écrit _n */
  function percer(b, o, d, max) {
    const dx = o.x - b.x, dz = o.z - b.z; let t0 = 0, t1 = max, a = 0, sg = 0;
    if (b.r) {
      const A = d.x * d.x + d.z * d.z, B = dx * d.x + dz * d.z, CC = dx * dx + dz * dz - b.r * b.r;
      if (A < 1e-9) { if (CC > 0) return -1; } else { const D = B * B - A * CC; if (D < 0) return -1; const q = Math.sqrt(D); const e = (-B - q) / A, s = (-B + q) / A; if (e > t0) { t0 = e; a = 4; } if (s < t1) t1 = s; }
    } else {
      const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, vx = d.x * b.c - d.z * b.s, vz = d.x * b.s + d.z * b.c;
      if (Math.abs(vx) < 1e-9) { if (Math.abs(lx) > b.hx) return -1; } else { const i = 1 / vx, e = (-Math.sign(vx) * b.hx - lx) * i, s = (Math.sign(vx) * b.hx - lx) * i; if (e > t0) { t0 = e; a = 1; sg = -Math.sign(vx); } if (s < t1) t1 = s; }
      if (Math.abs(vz) < 1e-9) { if (Math.abs(lz) > b.hz) return -1; } else { const i = 1 / vz, e = (-Math.sign(vz) * b.hz - lz) * i, s = (Math.sign(vz) * b.hz - lz) * i; if (e > t0) { t0 = e; a = 2; sg = -Math.sign(vz); } if (s < t1) t1 = s; }
      if (b.pl) for (const p of b.pl) { /* pans inclinés (toits, tentes) dans le repère du corps */
        const v = p[0] * vx + p[1] * d.y + p[2] * vz, q = p[3] - (p[0] * lx + p[1] * o.y + p[2] * lz);
        if (Math.abs(v) < 1e-9) { if (q < 0) return -1; } else { const t = q / v; if (v < 0) { if (t > t0) { t0 = t; a = 5; _n[0] = p[0]; _n[1] = p[1]; _n[2] = p[2]; } } else if (t < t1) t1 = t; }
      }
    }
    if (Math.abs(d.y) < 1e-9) { if (o.y < b.y0 || o.y > b.y1) return -1; } else { const i = 1 / d.y, e = ((d.y > 0 ? b.y0 : b.y1) - o.y) * i, s = ((d.y > 0 ? b.y1 : b.y0) - o.y) * i; if (e > t0) { t0 = e; a = 3; } if (s < t1) t1 = s; }
    if (t0 > t1 || a === 0) return -1;
    let nx = 0, ny = 0, nz = 0;
    if (a === 1) nx = sg; else if (a === 2) nz = sg; else if (a === 5) { nx = _n[0]; ny = _n[1]; nz = _n[2]; }
    if (a === 3) { _n[0] = 0; _n[1] = d.y > 0 ? -1 : 1; _n[2] = 0; }
    else if (a === 4) { _n[0] = (dx + d.x * t0) / b.r; _n[1] = 0; _n[2] = (dz + d.z * t0) / b.r; }
    else { _n[0] = nx * b.c + nz * b.s; _n[1] = ny; _n[2] = -nx * b.s + nz * b.c; }
    return t0;
  }
  function lancer(o, d, max, masque) {
    let best = max, touche = null, bx = 0, by = 0, bz = 0; tampon++;
    let i = caseH(o.x), j = caseH(o.z); const si = d.x > 0 ? 1 : -1, sj = d.z > 0 ? 1 : -1;
    const ix = Math.abs(d.x) < 1e-9 ? Infinity : 1 / Math.abs(d.x), iz = Math.abs(d.z) < 1e-9 ? Infinity : 1 / Math.abs(d.z);
    let tx = ix === Infinity ? Infinity : ((i + (si > 0 ? 1 : 0)) * CEL - HO - o.x) * si * ix, tz = iz === Infinity ? Infinity : ((j + (sj > 0 ? 1 : 0)) * CEL - HO - o.z) * sj * iz, t = 0;
    while (t < best && i >= 0 && j >= 0 && i < NH && j < NH) {
      for (let q = j * NH + i, k = hDeb[q]; k < hDeb[q + 1]; k++) {
        const b = corps[hList[k]]; if (b.st === tampon) continue; b.st = tampon; if (!(b.m & masque)) continue;
        const e = percer(b, o, d, best); if (e >= 0 && e < best) { best = e; touche = b; bx = _n[0]; by = _n[1]; bz = _n[2]; if (masque === 4) return 1; }
      }
      if (tx < tz) { t = tx; tx += CEL * ix; i += si; } else { t = tz; tz += CEL * iz; j += sj; }
    }
    /* terrain : pas croissants puis dichotomie */
    let ta = 0, tb = 0, sous = false;
    if (o.y > hauteur(o.x, o.z)) for (let p = .6; tb < best;) {
      tb = Math.min(ta + p, best); const y = o.y + d.y * tb; if (y > 45 && d.y >= 0) break;
      const e = y - hauteur(o.x + d.x * tb, o.z + d.z * tb); if (e < 0) { sous = true; break; }
      if (tb >= best) break; ta = tb; p = Math.max(.6, Math.min(4, e * .8));
    }
    if (sous) {
      for (let k = 0; k < 12; k++) { const c = (ta + tb) / 2; if (o.y + d.y * c < hauteur(o.x + d.x * c, o.z + d.z * c)) tb = c; else ta = c; }
      if (tb < best) { best = tb; touche = 'terre'; const x = o.x + d.x * tb, z = o.z + d.z * tb; bx = hauteur(x - .2, z) - hauteur(x + .2, z); by = .4; bz = hauteur(x, z - .2) - hauteur(x, z + .2); const l = 1 / Math.hypot(bx, by, bz); bx *= l; by *= l; bz *= l; }
    }
    if (!touche) return null; if (masque === 4) return 1;
    _r.t = best; _r.point.set(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best); _r.normale.set(bx, by, bz); _r.matiere = touche === 'terre' ? 'terre' : touche.mat; return _r;
  }
  const rayon = (o, d, max = 200) => lancer(o, d, max, 2);
  const _d = new V3();
  function vue(a, b) { _d.subVectors(b, a); const l = _d.length(); if (l < .05) return true; _d.multiplyScalar(1 / l); return !lancer(a, _d, l - .03, 4); }

  /* ================= 3. MAÇONNERIE : fusion par matériau et par bloc ================= */
  const lots = new Map(), butinsBruts = [];
  let m = new THREE.Matrix4(), bloc = '0,0', couche = 's', lum = null, typeButin = 'maison', decal = 0;
  const _e = new THREE.Euler(), couleurs = new Map(), moyennes = {};
  /* c : couleur moyenne voulue à l'écran ; la texture est compensée */
  function teinte(mat, hex) {
    if (hex === undefined) return BLANC; const k = mat + hex; let c = couleurs.get(k); if (c) return c;
    const v = C(hex), a = moyennes[mat] || BLANC; if (mat === 'planches') { const g = v.r * .3 + v.g * .55 + v.b * .15; v.r = mix(v.r, g, .42); v.g = mix(v.g, g, .42); v.b = mix(v.b, g, .42); } couleurs.set(k, c = [v.r / a[0], v.g / a[1], v.b / a[2]]); return c;
  }
  const BLANC = [1, 1, 1];
  function moyenne(mat) {
    const im = MATM[mat].map && MATM[mat].map.image; if (!im || !im.getContext) return;
    const d = im.getContext('2d').getImageData(0, 0, im.width, im.height).data, s = [0, 0, 0]; let n = 0;
    for (let i = 0; i < d.length; i += 4 * 97) { for (let k = 0; k < 3; k++) s[k] += Math.pow(d[i + k] / 255, 2.2); n++; }
    moyennes[mat] = s.map(v => Math.max(v / n, .004));
  }
  function placer(x, y, z, ry, f, rx = 0, rz = 0) {
    const av = m; m = new THREE.Matrix4().makeRotationFromEuler(_e.set(rx, ry, rz, 'YXZ')); m.setPosition(x, y, z); m.premultiply(av); f(); m = av;
  }
  function objet(x, z, ry, f, y) { bloc = Math.floor(x / 100) + ',' + Math.floor(z / 100); placer(x, y === undefined ? hauteur(x, z) : y, z, ry, f); }
  const enCouche = (c, f) => { const a = couche; couche = c; f(); couche = a; };
  function lotDe(mat) { const k = mat + '|' + couche + '|' + bloc; let l = lots.get(k); if (!l) lots.set(k, l = { mat, couche, bloc, p: [], n: [], u: [], c: [], o: [], i: [] }); return l; }
  function S(l, x, y, z, nx, ny, nz, u, v, c, k) {
    const e = m.elements, X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
    const a = e[0] * nx + e[4] * ny + e[8] * nz, b = e[1] * nx + e[5] * ny + e[9] * nz, d = e[2] * nx + e[6] * ny + e[10] * nz;
    l.p.push(X, Y, Z); l.n.push(a, b, d); l.u.push(u, v); l.c.push(c[0], c[1], c[2]); l.o.push(lum ? k * lum(X, Y, Z, a, b, d) : k); return l.p.length / 3 - 1;
  }
  const ech = mat => MATM[mat].userData.ech || 1;
  /* facette rectangulaire subdivisée ; kf(u,v en mètres) → occultation, cf → multiplicateur de couleur */
  function facette(mat, O, U, V, lu, lv, o = {}) {
    if (lu <= 0 || lv <= 0) return;
    const l = lotDe(mat), c = teinte(mat, o.c), E = ech(mat), pas = o.sub || (lum ? 1.25 : 99), nu = Math.max(1, Math.ceil(lu / pas)), nvs = o.niv || null;
    const nx = U[1] * V[2] - U[2] * V[1], ny = U[2] * V[0] - U[0] * V[2], nz = U[0] * V[1] - U[1] * V[0];
    const vs = nvs ? [0, ...nvs.filter(v => v > .02 && v < lv - .02), lv] : Array.from({ length: Math.max(1, Math.ceil(lv / pas)) + 1 }, (_, i, a) => lv * i / Math.max(1, Math.ceil(lv / pas)));
    const u0 = o.u0 === undefined ? decal : o.u0, v0 = o.v0 === undefined ? decal * .37 : o.v0, b = l.p.length / 3, cc = [0, 0, 0];
    for (const v of vs) for (let i = 0; i <= nu; i++) {
      const u = lu * i / nu, k = o.kf ? o.kf(u, v) : o.k === undefined ? 1 : o.k, f = (o.cf ? o.cf(u, v) : 1) * (o.v || 1); cc[0] = c[0] * f; cc[1] = c[1] * f; cc[2] = c[2] * f;
      const s = (u + u0) / E, t = (v + v0) / E;
      S(l, O[0] + U[0] * u + V[0] * v, O[1] + U[1] * u + V[1] * v, O[2] + U[2] * u + V[2] * v, nx, ny, nz, o.g ? t : s, o.g ? s : t, cc, k);
    }
    for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i, d = a + nu + 1; l.i.push(a, a + 1, d + 1, a, d + 1, d); }
  }
  const FIBRE = { planches: 1, noyer: 1, tole: 1 };
  /* boîte centrée en x,z, posée en y. o : c couleur, b biseau, col matière de collision, f faces à omettre, ao assombrit le bas, r lacet, g fibre 'x|y|z' */
  function boite(mat, x, y, z, lx, ly, lz, o = {}) {
    if (o.r || o.rx || o.rz) { const r = o; return placer(x, y, z, r.r || 0, () => boite(mat, 0, 0, 0, lx, ly, lz, Object.assign({}, o, { r: 0, rx: 0, rz: 0 })), r.rx || 0, r.rz || 0); }
    decal = (decal + 1.37) % 9.1;
    const b = o.b || 0, hx = lx / 2, hy = ly / 2, hz = lz / 2, cy = y + hy, om = o.f || '', d = [lx, ly, lz];
    const gr = o.g || (FIBRE[mat] ? 'xyz'[d.indexOf(Math.max(lx, ly, lz))] : '');
    const bas = o.ao === undefined ? 1 : o.ao, q = (u, v) => bas + (1 - bas) * v / ly, F = { c: o.c, v: o.v, sub: o.sub };
    const fv = Object.assign({}, F, bas < 1 ? { kf: q } : {}), X = [1, 0, 0], nX = [-1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], nZ = [0, 0, -1];
    const fa = (O, U, V, a, c, p, g) => facette(mat, O, U, V, a, c, g ? Object.assign({ g: 1 }, p) : p);
    if (!om.includes('d')) fa([x + hx, y + b, z + hz - b], nZ, Y, lz - 2 * b, ly - 2 * b, fv, gr === 'z');
    if (!om.includes('g')) fa([x - hx, y + b, z - hz + b], Z, Y, lz - 2 * b, ly - 2 * b, fv, gr === 'z');
    if (!om.includes('v')) fa([x - hx + b, y + b, z + hz], X, Y, lx - 2 * b, ly - 2 * b, fv, gr === 'x');
    if (!om.includes('r')) fa([x + hx - b, y + b, z - hz], nX, Y, lx - 2 * b, ly - 2 * b, fv, gr === 'x');
    if (!om.includes('h')) fa([x - hx + b, y + ly, z + hz - b], X, nZ, lx - 2 * b, lz - 2 * b, F, gr === 'x');
    if (!om.includes('b')) fa([x - hx + b, y, z - hz + b], X, Z, lx - 2 * b, lz - 2 * b, Object.assign({}, F, { k: bas * .6 }), gr === 'x');
    if (b) biseaux(mat, [x, cy, z], [hx, hy, hz], b, teinte(mat, o.c), o.v || 1, bas);
    if (o.col) col(x, y, z, lx, ly, lz, o.col, o.masque);
  }
  function biseaux(mat, c, h, b, co, v, bas) {
    const l = lotDe(mat), E = ech(mat), cc = [co[0] * v, co[1] * v, co[2] * v];
    const P = (i, s) => { const p = [0, 0, 0]; for (let a = 0; a < 3; a++) p[a] = c[a] + s[a] * (h[a] - (a === i ? 0 : b)); return p; };
    const som = (i, s) => { const p = P(i, s), n = [0, 0, 0]; n[i] = s[i]; return { p, n }; };
    const poly = (T, nn) => {
      const a = T[0].p, q = T[1].p, r = T[2].p, k = (q[1] - a[1]) * (r[2] - a[2]) - (q[2] - a[2]) * (r[1] - a[1]), k2 = (q[2] - a[2]) * (r[0] - a[0]) - (q[0] - a[0]) * (r[2] - a[2]), k3 = (q[0] - a[0]) * (r[1] - a[1]) - (q[1] - a[1]) * (r[0] - a[0]);
      const inv = k * nn[0] + k2 * nn[1] + k3 * nn[2] < 0, id = T.map(t => S(l, t.p[0], t.p[1], t.p[2], t.n[0], t.n[1], t.n[2], (t.p[0] + t.p[2]) / E, (t.p[1] + t.p[2] * .5) / E, cc, bas + (1 - bas) * (t.p[1] - c[1] + h[1]) / (2 * h[1])));
      for (let i = 1; i < id.length - 1; i++) inv ? l.i.push(id[0], id[i + 1], id[i]) : l.i.push(id[0], id[i], id[i + 1]);
    };
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, k = (i + 2) % 3;
      for (const si of [-1, 1]) for (const sj of [-1, 1]) {
        const s0 = [0, 0, 0], s1 = [0, 0, 0]; s0[i] = s1[i] = si; s0[j] = s1[j] = sj; s0[k] = -1; s1[k] = 1; const nn = [0, 0, 0]; nn[i] = si; nn[j] = sj;
        poly([som(i, s0), som(i, s1), som(j, s1), som(j, s0)], nn);
      } }
    for (const a of [-1, 1]) for (const d of [-1, 1]) for (const e of [-1, 1]) { const s = [a, d, e]; poly([som(0, s), som(1, s), som(2, s)], s); }
  }
  /* corps de collision dans le repère courant (lacet seul) */
  function col(x, y, z, lx, ly, lz, mat, masque = 15, plus) {
    const e = m.elements, X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14], n = Math.hypot(e[0], e[2]) || 1;
    return ajouterCorps(Object.assign({ x: X, z: Z, y0: Y, y1: Y + ly, hx: lx / 2, hz: lz / 2, c: e[0] / n, s: -e[2] / n, mat, m: masque }, plus));
  }
  function colCyl(x, y, z, r, h, mat, masque = 15) { const c = col(x, y, z, r * 2, h, r * 2, mat, masque); c.r = r; return c; }
  /* cylindre ou cône vertical */
  function cyl(mat, x, y, z, r0, r1, h, o = {}) {
    if (o.rx || o.rz || o.r) return placer(x, y, z, o.r || 0, () => cyl(mat, 0, 0, 0, r0, r1, h, Object.assign({}, o, { rx: 0, rz: 0, r: 0 })), o.rx || 0, o.rz || 0);
    const l = lotDe(mat), n = o.n || 12, E = ech(mat), c = teinte(mat, o.c), b = l.p.length / 3, pn = (r0 - r1) / h, q = 1 / Math.hypot(1, pn), nv = o.nv || 1, bas = o.ao === undefined ? 1 : o.ao, tour = Math.max(1, Math.round(6.283 * Math.max(r0, r1) / E * 4) / 4), a0 = o.a0 || 0, a1 = o.a1 || Math.PI * 2;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, t = j / nv, r = mix(r0, r1, t), s = Math.sin(a), k = Math.cos(a); S(l, x + s * r, y + h * t, z + k * r, s * q, pn * q, k * q, i / n * tour, h * t / E, c, bas + (1 - bas) * t); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < n; i++) { const a = b + j * (n + 1) + i, d = a + n + 1; l.i.push(a, a + 1, d + 1, a, d + 1, d); if (o.double) l.i.push(a, d + 1, a + 1, a, d, d + 1); }
    if (!o.nu) for (const [yy, r, ny] of [[y + h, r1, 1], [y, r0, -1]]) { if (r < .002) continue; const o0 = S(l, x, yy, z, 0, ny, 0, 0, 0, c, 1); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, s = Math.sin(a), k = Math.cos(a); S(l, x + s * r, yy, z + k * r, 0, ny, 0, s * r / E, k * r / E, c, 1); } for (let i = 1; i <= n; i++) ny > 0 ? l.i.push(o0, o0 + i, o0 + i + 1) : l.i.push(o0, o0 + i + 1, o0 + i); }
    if (o.col) colCyl(x, y, z, Math.max(r0, r1), h, o.col, o.masque);
  }
  const _a = new V3(), _b = new V3(), _u = new V3(0, 1, 0), _q = new THREE.Quaternion();
  /* tige entre deux points */
  function barre(mat, a, b, r, o = {}) {
    _a.set(...a); _b.set(...b).sub(_a); const h = _b.length(); if (h < 1e-4) return; _q.setFromUnitVectors(_u, _b.multiplyScalar(1 / h));
    const av = m; m = new THREE.Matrix4().makeRotationFromQuaternion(_q); m.setPosition(_a); m.premultiply(av); cyl(mat, 0, 0, 0, r, o.r1 || r, h, Object.assign({ n: 5, nu: 1 }, o)); m = av;
  }
  /* superellipsoïde : coussins, sacs, rochers. e petit = plus carré ; f(dir) déforme */
  function galet(mat, x, y, z, lx, ly, lz, o = {}) {
    if (o.r || o.rx || o.rz) return placer(x, y, z, o.r || 0, () => galet(mat, 0, 0, 0, lx, ly, lz, Object.assign({}, o, { r: 0, rx: 0, rz: 0 })), o.rx || 0, o.rz || 0);
    const l = lotDe(mat), n = o.n || 10, k = o.nv || 6, e = o.e || .5, E = ech(mat), c = teinte(mat, o.c), b = l.p.length / 3, P = v => Math.sign(v) * Math.pow(Math.abs(v), e), N = v => Math.sign(v) * Math.pow(Math.abs(v), 2 - e), cc = [0, 0, 0];
    decal = (decal + 1.37) % 9.1;
    for (let j = 0; j <= k; j++) for (let i = 0; i <= n; i++) {
      const t = (j / k - .5) * Math.PI, a = i / n * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t), sa = Math.sin(a), ca = Math.cos(a);
      const f = o.f ? o.f(ct * sa, st, ct * ca) : 1, px = P(ct) * P(sa) * lx / 2 * f, py = P(st) * ly / 2 * f, pz = P(ct) * P(ca) * lz / 2 * f;
      let nx = N(ct) * N(sa) / lx, ny = N(st) / ly, nz = N(ct) * N(ca) / lz; const q = 1 / (Math.hypot(nx, ny, nz) || 1);
      const v = (o.v || 1) * (o.cf ? o.cf(st) : 1); cc[0] = c[0] * v; cc[1] = c[1] * v; cc[2] = c[2] * v;
      S(l, x + px, y + ly / 2 + py, z + pz, nx * q, ny * q, nz * q, (px + pz * .9 + decal) / E, (py + pz * .5) / E, cc, o.ao === undefined ? 1 : mix(o.ao, 1, borne(st + .9)));
    }
    for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { const a = b + j * (n + 1) + i, d = a + n + 1; l.i.push(a, a + 1, d + 1, a, d + 1, d); }
    if (o.col) col(x, y, z, lx * .92, ly, lz * .92, o.col, o.masque);
  }
  /* triangles quelconques : normales lissées sous l'angle « pli », UV par projection */
  function facettes(mat, P, I, o = {}) {
    const l = lotDe(mat), E = ech(mat), c = teinte(mat, o.c), n = I.length / 3, N = new Float32Array(n * 3), sm = new Map(), cp = Math.cos((o.pli === undefined ? 38 : o.pli) * Math.PI / 180), cle = i => Math.round(P[i * 3] * 500) + ',' + Math.round(P[i * 3 + 1] * 500) + ',' + Math.round(P[i * 3 + 2] * 500);
    for (let t = 0; t < n; t++) {
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, d = I[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2];
      N[t * 3] = uy * vz - uz * vy; N[t * 3 + 1] = uz * vx - ux * vz; N[t * 3 + 2] = ux * vy - uy * vx;
      for (let k = 0; k < 3; k++) { const q = cle(I[t * 3 + k]); let s = sm.get(q); if (!s) sm.set(q, s = []); s.push(t); }
    }
    for (let t = 0; t < n; t++) {
      const fx = N[t * 3], fy = N[t * 3 + 1], fz = N[t * 3 + 2], fl = Math.hypot(fx, fy, fz) || 1e-9, id = [], ax = Math.abs(fx), ay = Math.abs(fy), az = Math.abs(fz);
      for (let k = 0; k < 3; k++) {
        const i = I[t * 3 + k], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let sx = 0, sy = 0, sz = 0;
        for (const q of sm.get(cle(i))) { const gx = N[q * 3], gy = N[q * 3 + 1], gz = N[q * 3 + 2], gl = Math.hypot(gx, gy, gz) || 1e-9; if ((gx * fx + gy * fy + gz * fz) / (gl * fl) >= cp) { sx += gx; sy += gy; sz += gz; } }
        const s = 1 / (Math.hypot(sx, sy, sz) || 1), u = ay > ax && ay > az ? [x, z] : ax > az ? [z, y] : [x, y], cv = o.cv ? o.cv(x, y, z) : null;
        id.push(S(l, x, y, z, sx * s, sy * s, sz * s, u[0] / E, u[1] / E, cv ? [c[0] * cv, c[1] * cv, c[2] * cv] : c, o.kv ? o.kv(x, y, z) : 1));
      }
      l.i.push(id[0], id[1], id[2]); if (o.double) l.i.push(id[0], id[2], id[1]);
    }
  }
  /* profil [x,y] (sens trigo) extrudé sur z, chants biseautés ; def(p) déforme le point */
  function profil(mat, pts, larg, o = {}) {
    const n = pts.length, b = o.b || 0, z = larg / 2, P = [], I = [], cou = b ? [[-z, b], [-z + b, 0], [z - b, 0], [z, b]] : [[-z, 0], [z, 0]];
    const nor = pts.map((p, i) => { const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
    for (const [zz, r] of cou) pts.forEach((p, i) => { const q = [p[0] - nor[i][0] * r, p[1] - nor[i][1] * r, zz]; if (o.def) o.def(q); P.push(...q); });
    for (let k = 0; k < cou.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * n + i, c = k * n + (i + 1) % n; I.push(a, c, c + n, a, c + n, a + n); }
    const T = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []), F = (cou.length - 1) * n;
    for (const t of T) { const s = (pts[t[1]][0] - pts[t[0]][0]) * (pts[t[2]][1] - pts[t[0]][1]) - (pts[t[1]][1] - pts[t[0]][1]) * (pts[t[2]][0] - pts[t[0]][0]) > 0; const [a, c, d] = s ? t : [t[0], t[2], t[1]]; I.push(F + a, F + c, F + d, a, d, c); }
    facettes(mat, P, I, o);
  }
  const butin = (x, y, z, type = typeButin) => { const p = new V3(x, y, z).applyMatrix4(m); butinsBruts.push({ x: p.x, y: p.y, z: p.z, type }); };
  const versMonde = (x, y, z) => new V3(x, y, z).applyMatrix4(m);

  /* ================= 4. MATÉRIAUX ================= */
  const MATM = {}, ATLAS = {};
  let texArbre, texMasque, donMasque;
  /* occultation cuite (attribut occ) : n'atténue que la lumière ambiante, la lampe torche reste efficace.
     Hors de portée de la carte d'ombre, elle masque aussi le soleil (intérieurs vus de loin). */
  function avecOcc(mt, plus) {
    mt.onBeforeCompile = s => {
      s.vertexShader = 'attribute float occ;varying float vOcc;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOcc=occ;');
      s.fragmentShader = 'varying float vOcc;\n' + s.fragmentShader.replace('#include <aomap_fragment>', `
        float loinO=smoothstep(44.,56.,length(vViewPosition)), dirO=mix(1.,smoothstep(.2,.7,vOcc),loinO);
        float ny=inverseTransformDirection(geometry.normal,viewMatrix).y, fer=1.-smoothstep(.25,.95,vOcc); reflectedLight.indirectDiffuse*=vOcc*mix(vec3(1.),(ny<0.?vec3(1.62,1.3,.93)*(1.+ny*.35)-vec3(.0,.5,1.1)*ny:vec3(1.62,1.3,.93)*(1.-ny*.3))*(1.-min(ny,0.)*1.3),fer); reflectedLight.indirectSpecular*=vOcc*min(1.,.3+vOcc);
        reflectedLight.directDiffuse*=dirO; reflectedLight.directSpecular*=dirO;`);
      if (plus) plus(s);
    };
    const k = 'monde-occ' + (plus ? mt.name : ''); mt.customProgramCacheKey = () => k; return mt;
  }
  function texAlpha(cv, tuile = 256) {
    const l = cv.width, h = cv.height, d = cv.getContext('2d').getImageData(0, 0, l, h).data, out = new Uint8Array(l * h * 4);
    for (let t = 0; t < l / tuile; t++) {
      const s = [0, 0, 0]; let n = 0;
      for (let y = 0; y < h; y += 2) for (let x = t * tuile; x < Math.min(l, (t + 1) * tuile); x += 2) { const i = (y * l + x) * 4; if (d[i + 3] > 200) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; n++; } }
      for (let y = 0; y < h; y++) for (let x = t * tuile; x < Math.min(l, (t + 1) * tuile); x++) { const i = (y * l + x) * 4, o = ((h - 1 - y) * l + x) * 4, a = d[i + 3]; for (let k = 0; k < 3; k++) out[o + k] = a > 24 ? d[i + k] : s[k] / (n || 1); out[o + 3] = a; }
    }
    const x = new THREE.DataTexture(out, l, h, THREE.RGBAFormat); x.encoding = THREE.sRGBEncoding; x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = true; x.anisotropy = ANISO; x.needsUpdate = true; return x;
  }
  const toile = (l, h) => { const c = document.createElement('canvas'); c.width = l; c.height = h; return c; };

  function dessinerAtlas() {
    const c = toile(1024, 1024), x = c.getContext('2d'), r = hasard(77); x.fillStyle = '#777'; x.fillRect(0, 0, 1024, 1024);
    const R = (nom, X, Y, L, HH, f) => { ATLAS[nom] = [X / 1024, 1 - (Y + HH) / 1024, (X + L) / 1024, 1 - Y / 1024]; x.save(); x.beginPath(); x.rect(X, Y, L, HH); x.clip(); x.translate(X, Y); f(L, HH); x.restore(); };
    const plein = (k, L, h) => { x.fillStyle = k; x.fillRect(0, 0, L, h); };
    const texte = (t, X, Y, T, k, g = '700', al = 'center', max) => { x.fillStyle = k; x.font = `${g} ${T}px "Segoe UI",Arial,sans-serif`; x.textAlign = al; x.textBaseline = 'middle'; x.fillText(t, X, Y, max); };
    const cadre = (k, e, L, h) => { x.strokeStyle = k; x.lineWidth = e; x.strokeRect(e / 2, e / 2, L - e, h - e); };
    R('valseche', 0, 0, 512, 128, (L, h) => { plein('#e9e6dc', L, h); cadre('#a8221c', 14, L, h); texte('Valsèche', L / 2, h / 2 + 2, 76, '#16161a'); });
    R('superette', 512, 0, 512, 96, (L, h) => { plein('#2f5e3f', L, h); texte('SUPÉRETTE', 200, h / 2, 58, '#ece4c6', '800'); texte('Chez Odile', 440, h / 2 + 6, 24, '#d8b754', 'italic 600'); });
    R('gendarmerie', 512, 96, 512, 96, (L, h) => { plein('#1c2f57', L, h); texte('GENDARMERIE', L / 2, h / 2 + 2, 62, '#e8e8e8', '800'); x.fillStyle = '#b3282d'; x.fillRect(0, h - 8, L, 8); });
    R('clinique', 512, 192, 512, 96, (L, h) => { plein('#dfe3dd', L, h); x.fillStyle = '#2c8a4e'; x.fillRect(36, 16, 20, 64); x.fillRect(14, 38, 64, 20); texte('CLINIQUE DU VAL', 295, h / 2, 48, '#24443a', '700', 'center', 400); });
    R('station', 512, 288, 512, 96, (L, h) => { plein('#a83124', L, h); x.fillStyle = '#e8dfc8'; x.fillRect(0, h - 18, L, 8); texte('RELAIS DU VAL', L / 2, h / 2 - 6, 54, '#f0e8d2', '800'); });
    R('danger', 0, 128, 256, 160, (L, h) => { plein('#dcd8ca', L, h); cadre('#a3201b', 10, L, h); texte('ZONE MILITAIRE', L / 2, 48, 27, '#a3201b', '800'); texte('ACCÈS INTERDIT', L / 2, 84, 25, '#1b1b1b', '800'); texte('Danger de mort', L / 2, 120, 20, '#1b1b1b', '600'); });
    R('barree', 256, 128, 256, 80, (L, h) => { plein('#e6e2d6', L, h); cadre('#a8221c', 10, L, h); texte('ROUTE BARRÉE', L / 2, h / 2 + 2, 30, '#17171a', '800'); });
    R('radio', 256, 208, 256, 80, (L, h) => { plein('#3a4038', L, h); cadre('#8a8a78', 4, L, h); texte('ÉMETTEUR', L / 2, 28, 26, '#d8d6c0', '800'); texte('Accès réservé au service', L / 2, 56, 16, '#b8b6a0', '600'); });
    R('camping', 0, 288, 256, 96, (L, h) => { plein('#5a4426', L, h); texte('CAMPING', L / 2, 34, 36, '#e9d9a6', '800'); texte('des Pins', L / 2, 70, 24, '#e9d9a6', 'italic 600'); });
    R('ferme', 256, 288, 256, 96, (L, h) => { plein('#6b5a40', L, h); texte('Ferme du Vallon', L / 2, 36, 29, '#efe6cc', '700'); texte('œufs · foin · pommes', L / 2, 70, 17, '#e0d3ae', '600'); });
    R('prix', 0, 384, 128, 224, (L, h) => { plein('#20242a', L, h); texte('GAZOLE', 64, 26, 22, '#e7c23a'); texte('–.–––', 64, 60, 34, '#c33a2a'); texte('SP 95', 64, 104, 22, '#6fbf73'); texte('–.–––', 64, 138, 34, '#c33a2a'); texte('ÉPUISÉ', 64, 192, 28, '#e8e2d0', '800'); });
    R('horloge', 128, 384, 128, 128, (L, h) => { plein('#4a463e', L, h); x.fillStyle = '#ddd6c2'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.strokeStyle = '#222'; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; x.lineWidth = i % 3 ? 3 : 7; x.beginPath(); x.moveTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); x.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56); x.stroke(); } x.lineWidth = 6; x.beginPath(); x.moveTo(64, 64); x.lineTo(44, 42); x.stroke(); x.lineWidth = 4; x.beginPath(); x.moveTo(64, 64); x.lineTo(78, 20); x.stroke(); });
    R('vitrail', 256, 384, 128, 256, (L, h) => { plein('#1a1a18', L, h); const k = ['#7c2230', '#224f7a', '#a5782a', '#2c6148', '#5b2f66', '#b9a36a']; for (let j = 0; j < 9; j++) for (let i = 0; i < 4; i++) { x.fillStyle = k[Math.floor(r() * 6)]; x.beginPath(); x.moveTo(i * 32 + 3, j * 29 + 3 + r() * 6); x.lineTo(i * 32 + 29, j * 29 + 3); x.lineTo(i * 32 + 29 - r() * 6, j * 29 + 26); x.lineTo(i * 32 + 3, j * 29 + 26); x.fill(); } });
    const avis = (nom, X, t, l1, l2, k) => R(nom, X, 384, 96, 128, (L, h) => { plein(k, L, h); texte(t, 48, 20, 17, '#8f1d18', '800', 'center', 88); texte(l1, 48, 42, 11, '#222', '700', 'center', 88); texte(l2, 48, 56, 11, '#222', '700', 'center', 88); x.fillStyle = '#5558'; for (let i = 0; i < 7; i++) x.fillRect(10, 68 + i * 7, 50 + r() * 26, 2.5); });
    avis('avis1', 384, 'ÉVACUATION', 'Rassemblement au camp', 'dès 6 h', '#dcd3b8'); avis('avis2', 480, 'QUARANTAINE', 'Ne sortez pas', 'Ne buvez pas l\'eau', '#d9cf9e'); avis('avis3', 576, 'DISPARUE', 'Jeanne, 9 ans', 'vue près de l\'étang', '#e0ddd2');
    ['#46553f', '#6b4a2e', '#3f5566'].forEach((k, i) => R('tableau' + i, 672 + i * 112, 384, 112, 84, (L, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#a8a898'); g.addColorStop(.5, '#7d7a68'); g.addColorStop(1, k); x.fillStyle = g; x.fillRect(0, 0, L, h); x.fillStyle = k; for (let j = 0; j < 9; j++) { x.beginPath(); x.ellipse(r() * L, h * .55 + r() * 20, 8 + r() * 20, 5 + r() * 10, 0, 0, 7); x.fill(); } }));
    R('livres', 672, 468, 336, 72, (L, h) => { plein('#1b1510', L, h); let X = 0; while (X < L) { const w = 6 + r() * 10, hh = 44 + r() * 24; x.fillStyle = `hsl(${r() * 360},${14 + r() * 28}%,${18 + r() * 26}%)`; x.fillRect(X, h - hh, w - 1, hh); x.fillStyle = '#c9b98a55'; x.fillRect(X + 1, h - hh + 8, w - 3, 3); x.fillRect(X + 1, h - 14, w - 3, 2); X += w; } });
    R('produits', 0, 640, 1024, 96, (L, h) => { plein('#15130f', L, h); let X = 2; while (X < L) { const t = r(), w = t < .4 ? 26 : t < .75 ? 36 : 20, hh = t < .4 ? 42 : t < .75 ? 60 + r() * 22 : 72, k = `hsl(${r() * 360},${10 + r() * 26}%,${28 + r() * 26}%)`; if (r() < .3) { X += w; continue; } x.fillStyle = k; x.fillRect(X, h - hh, w - 2, hh); x.fillStyle = '#e8e2d0bb'; x.fillRect(X + 2, h - hh * .72, w - 6, hh * .3); x.fillStyle = '#0005'; x.fillRect(X + w - 7, h - hh, 5, hh); X += w; } });
    R('plaque', 128, 512, 128, 28, (L, h) => { plein('#d9d8d0', L, h); x.fillStyle = '#25479b'; x.fillRect(0, 0, 12, h); x.fillRect(L - 12, 0, 12, h); texte('AV-714-LS', 64, 15, 22, '#17171a', '700', 'center', 96); });
    R('ecran', 384, 512, 288, 128, (L, h) => { plein('#2b2f2b', L, h); cadre('#121412', 4, L, h); x.fillStyle = '#0c1a10'; x.fillRect(12, 12, 100, 60); x.strokeStyle = '#3f7a4c'; x.lineWidth = 1.5; x.beginPath(); for (let i = 0; i < 96; i++) x.lineTo(14 + i, 42 + Math.sin(i * .4) * 10 * Math.sin(i * .07)); x.stroke(); for (let i = 0; i < 12; i++) { x.fillStyle = '#0d0e0d'; x.beginPath(); x.arc(132 + i % 6 * 26, 28 + (i / 6 | 0) * 30, 9, 0, 7); x.fill(); x.fillStyle = '#c9c7b5'; x.fillRect(131 + i % 6 * 26, 19 + (i / 6 | 0) * 30, 2, 8); } for (let i = 0; i < 9; i++) { x.fillStyle = i % 4 ? '#5c5f55' : '#8c2b20'; x.fillRect(14 + i * 30, 92, 20, 20); } });
    R('stop', 128, 540, 100, 100, (L, h) => { plein('#777', L, h); x.fillStyle = '#a5211c'; x.beginPath(); for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 6.283; x.lineTo(50 + Math.cos(a) * 52, 50 + Math.sin(a) * 52); } x.fill(); texte('STOP', 50, 52, 32, '#eee9dc', '800'); });
    R('croix', 0, 608, 32, 32, (L, h) => { plein('#dcdcd4', L, h); x.fillStyle = '#b02a26'; x.fillRect(13, 5, 6, 22); x.fillRect(5, 13, 22, 6); });
    R('journal', 32, 608, 48, 32, (L, h) => { plein('#c4bda6', L, h); x.fillStyle = '#3338'; x.fillRect(4, 3, 40, 5); for (let i = 0; i < 7; i++) { x.fillRect(4, 11 + i * 3, 18, 1.4); x.fillRect(26, 11 + i * 3, 18, 1.4); } });
    R('papier', 80, 608, 32, 32, (L, h) => { plein('#d6d0be', L, h); x.fillStyle = '#4446'; for (let i = 0; i < 8; i++) x.fillRect(4, 4 + i * 3, 12 + r() * 12, 1.2); });
    /* patine générale : coulures et poussière */
    for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(${70 + r() * 40 | 0},${58 + r() * 26 | 0},${40 + r() * 18 | 0},${r() * .16})`; const X = r() * 1024, Y = r() * 740; r() < .5 ? x.fillRect(X, Y, 1 + r() * 3, 8 + r() * 60) : (x.beginPath(), x.ellipse(X, Y, 3 + r() * 24, 2 + r() * 12, r() * 3, 0, 7), x.fill()); }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = ANISO; return t;
  }

  function creerMateriaux() {
    const D = THREE.DoubleSide;
    matiere('monde_litiere', { ech: 2.4, bosse: 2, env: .5, f(u, v, o) {
      const d = fbm(u * 10, v * 10, 2, 10, 7), c = cellules(u * 58 + d * 2.4, v * 58 + d, 58, 61), id = c[1], b = lisse(.0, .34, c[0]), q = cellules(u * 31 + 5 + d, v * 31 + d * 2, 31, 67), sur = q[1] > .55 ? lisse(.05, .25, q[0]) : 0, a = fbm(u * 5, v * 5, 4, 5, 62), g = bruit(u * 200, v * 200, 200, 63), k = mix(id, q[1], sur), s = (.52 + mix(b, 1, sur) * .26 + g * .2) * (.62 + a * .7);
      o[0] = mix(.3, .45, k) * s; o[1] = mix(.255, .335, k) * s; o[2] = mix(.18, .2, k) * s; o[3] = b * .35 + sur * .4 + g * .2; } });
    matiere('monde_terre', { ech: 3.4, bosse: 1.2, env: .5, f(u, v, o) {
      const a = fbm(u * 6, v * 6, 5, 6, 21), c = cellules(u * 70, v * 70, 70, 3), p = c[1] > .8 ? lisse(.08, .4, c[0]) : 0, e = cellules(u * 27, v * 27, 27, 13), gp = e[1] > .93 ? lisse(.12, .5, e[0]) : 0, g = bruit(u * 230, v * 230, 230, 2), h = fbm(u * 40, v * 40, 3, 40, 24), s = .62 + a * .5 + g * .16 + h * .14, k = Math.max(p * .32, gp * .6);
      o[0] = mix(.345, .42 + c[1] * .05, k) * s; o[1] = mix(.285, .375, k) * s; o[2] = mix(.205, .315, k) * s; o[3] = a * .6 + p * .16 + gp * .5 + g * .16 + h * .2; } });
    matiere('monde_ardoise', { ech: 2.2, bosse: 3, f(u, v, o) {
      const ny = 12, nx = 10, y = v * ny, r = Math.floor(y), x = u * nx + (r % 2) * .5, c = ((Math.floor(x) % nx) + nx) % nx, fx = x - Math.floor(x), fy = y - r, id = alea2(c, r, 85), g = fbm(u * 24, v * 24, 3, 24, 86), li = lisse(.6, .74, fbm(u * 6, v * 6, 4, 6, 87)), b = Math.min(fx, 1 - fx), s = (.5 + id * .3 + g * .35) * (b < .035 || fy < .07 ? .45 : 1);
      o[0] = mix(.3, .38, li) * s; o[1] = mix(.32, .38, li) * s; o[2] = mix(.35, .28, li) * s; o[3] = (1 - fy) * .6 + (b < .035 ? 0 : .35) + g * .15; o[4] = .62 + g * .3; } });
    matiere('monde_platre', { ech: 2.8, bosse: .7, f(u, v, o) {
      const a = fbm(u * 4, v * 4, 5, 4, 241), g = fbm(u * 60, v * 60, 2, 60, 242), t = lisse(.55, .78, fbm(u * 4, v * 3, 5, 1, 243)), f = lisse(.0045, 0, Math.abs(fbm(u * 4 + .4, v * 4, 4, 4, 244) - .5)) * lisse(.45, .6, a), s = (.88 + a * .1 + g * .06) * (1 - t * .15) * (1 - f * .3);
      o[0] = .8 * s; o[1] = (.77 - t * .02) * s; o[2] = (.7 - t * .06) * s; o[3] = a * .4 + g * .25 - f * .15; o[4] = .92; } });
    matiere('monde_laque', { ech: 1.8, bosse: .5, f(u, v, o) {
      const a = fbm(u * 5, v * 5, 5, 5, 251), t = lisse(.5, .8, fbm(u * 9, v * 3, 4, 3, 252)), r = lisse(.735, .765, a), g = bruit(u * 200, v * 200, 200, 253), s = (.84 + a * .14 + g * .03) * (1 - t * .22);
      o[0] = mix(.82 * s, .34, r); o[1] = mix(.81 * s, .2, r); o[2] = mix(.78 * s, .12, r); o[3] = a * .15 - r * .3; o[4] = mix(.38 + t * .3, .95, r); } });
    matiere('monde_foin', { ech: 1, bosse: 4, env: .5, f(u, v, o) {
      const a = fbm(u * 8, v * 70, 3, 8, 201), b = fbm(u * 60, v * 10, 3, 10, 202), g = a * .6 + b * .4, s = .5 + g * .75; o[0] = .66 * s; o[1] = .55 * s; o[2] = .33 * s; o[3] = g; } });
    matiere('monde_papier', { n: 512, ech: 1.2, bosse: .5, f(u, v, o) {
      const X = u * 6 % 1, Y = v * 6 % 1, k = Math.floor(u * 6) % 2, d = Math.hypot(X - .5, (Y + k * .5) % 1 - .5), p = Math.sin(Math.atan2((Y + k * .5) % 1 - .5, X - .5) * 5) * .05 + .2, mo = d < p ? 1 : 0, a = fbm(u * 4, v * 4, 5, 4, 211), t = lisse(.55, .75, fbm(u * 3, v * 5, 4, 1, 212)), s = (.8 + a * .28) * (1 - t * .35);
      o[0] = mix(.74, .6, mo) * s; o[1] = mix(.69, .52, mo) * s; o[2] = mix(.56, .4, mo) * s; o[3] = a * .5; o[4] = .92; } });
    matiere('monde_eau', { n: 256, ech: 5, bosse: 1.1, f(u, v, o) { o[0] = o[1] = o[2] = 1; o[3] = fbm(u * 5, v * 5, 4, 5, 221) + .5 * fbm(u * 11, v * 7, 3, 1, 222); } });

    /* peinture écaillée : la teinte ne colore pas la rouille */
    const rouille = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'float ro=smoothstep(.42,.66,(diffuseColor.r-diffuseColor.b)/max(diffuseColor.r,.001)); diffuseColor.rgb*=mix(vColor,vec3(clamp(dot(vColor,vec3(.33))*1.4,.3,1.)),ro);'); };
    const RELIEF = { enduit: .27, asphalte: .17, beton: .24, pierre: .75, carrelage: .5, toile: .6, planches: .7, tuiles: .85, peinture: .6 };
    for (const n of ['enduit', 'pierre', 'planches', 'tuiles', 'tole', 'beton', 'carrelage', 'toile', 'peinture', 'monde_terre', 'acier', 'asphalte', 'ecorce', 'monde_foin', 'monde_papier', 'monde_ardoise', 'monde_platre', 'monde_laque']) { const k = n.replace('monde_', ''), mt = Object.assign(MAT[n].clone(), { name: n }); if (RELIEF[k]) mt.normalScale.set(RELIEF[k], RELIEF[k]); MATM[k] = avecOcc(mt, /peinture|laque|tole/.test(k) ? rouille : null); }

    Object.assign(MATM.asphalte, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    MATM.toile.side = D;
    MATM.atlas = avecOcc(new THREE.MeshStandardMaterial({ map: dessinerAtlas(), roughness: .75, vertexColors: true, name: 'monde_atlas', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    /* vitres sales */
    const cv = toile(256, 256), x = cv.getContext('2d'), r = hasard(9); x.fillStyle = 'rgba(70,84,84,.2)'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${120 + r() * 40 | 0},${112 + r() * 36 | 0},${92 + r() * 30 | 0},${r() * .1})`; x.beginPath(); x.ellipse(r() * 256, r() * 256, 4 + r() * 34, 8 + r() * 44, r() - .5, 0, 7); x.fill(); }
    const tv = new THREE.CanvasTexture(cv); tv.wrapS = tv.wrapT = THREE.RepeatWrapping; tv.encoding = THREE.sRGBEncoding;
    MATM.verre = avecOcc(new THREE.MeshStandardMaterial({ map: tv, roughness: .12, metalness: 0, envMapIntensity: 1.6, vertexColors: true, transparent: true, depthWrite: false, side: D, name: 'monde_verre' }));
    /* grillage */
    const cg = toile(128, 128), g = cg.getContext('2d'); g.strokeStyle = '#8d8f8a'; g.lineWidth = 3.2;
    for (let i = -4; i < 9; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 128, 128); g.moveTo(i * 32 + 128, 0); g.lineTo(i * 32, 128); g.stroke(); }
    const tg = new THREE.CanvasTexture(cg); tg.wrapS = tg.wrapT = THREE.RepeatWrapping; tg.encoding = THREE.sRGBEncoding; tg.anisotropy = ANISO;
    MATM.grille = avecOcc(new THREE.MeshStandardMaterial({ map: tg, roughness: .6, metalness: .4, vertexColors: true, transparent: true, depthWrite: false, side: D, name: 'monde_grille' })); MATM.grille.userData.ech = .32;

    /* planche de végétation : pin | feuillage d'automne clairsemé | ronces | écorce */
    const ca = toile(2048, 512), y = ca.getContext('2d'), q = hasard(15); y.lineCap = 'round';
    const zone = (i, f) => { y.save(); y.beginPath(); y.rect(i * 512, 0, 512, 512); y.clip(); y.translate(i * 512, 0); f(); y.restore(); };
    zone(0, () => {
      const rameau = (x0, y0, a, L, w) => { const n = Math.max(3, Math.round(L / 7)), cb = (q() - .5) * .25; let px = x0, py = y0; y.strokeStyle = '#43352a'; for (let i = 0; i < n; i++) { const b = a + cb * i / n, nx = px + Math.cos(b) * L / n, ny = py + Math.sin(b) * L / n; y.lineWidth = w * (1 - i / n) + 1; y.beginPath(); y.moveTo(px, py); y.lineTo(nx, ny); y.stroke(); px = nx; py = ny; } px = x0; py = y0;
        for (let t = 0; t < L; t += 2.1) { const b = a + cb * t / L; px += Math.cos(b) * 2.1; py += Math.sin(b) * 2.1; for (const s of [-1, 1]) { if (q() < .16) continue; const c = b + s * (.5 + q() * .5), l = (13 + q() * 13) * (t > L * .85 ? .75 : 1), g = 40 + q() * 58, br = q() < .07; y.strokeStyle = br ? `rgb(${g * 1.7 | 0},${g * 1.25 | 0},${g * .6 | 0})` : `rgb(${g * .82 | 0},${g * 1.04 | 0},${g * .58 | 0})`; y.lineWidth = 1.7; y.beginPath(); y.moveTo(px, py); y.lineTo(px + Math.cos(c) * l, py + Math.sin(c) * l); y.stroke(); } } };
      rameau(2, 256, 0, 480, 9); for (let i = 0; i < 12; i++) { const t = 26 + i * 36; for (const s of [-1, 1]) { if (q() < .1) continue; const L = (215 - i * 15) * (.75 + q() * .35), a = s * (.92 - i * .03 + (q() - .5) * .16); rameau(t + q() * 12, 256, a, L, 4); if (L > 120) { const f = L * (.35 + q() * .2); rameau(t + Math.cos(a) * f, 256 + Math.sin(a) * f, a - s * .55, L * .42, 2.5); } } }
    });
    const feuillage2 = (n, coul, tige) => { const bouts = []; for (let i = 0; i < 9; i++) { let px = 256, py = 500, a = -Math.PI / 2 + (i - 4) * .27 + (q() - .5) * .2; for (let k = 0; k < 15; k++) { a += (q() - .5) * .34; const nx = px + Math.cos(a) * 30, ny = py + Math.sin(a) * 30; y.strokeStyle = tige; y.lineWidth = 5 * (1 - k / 15) + 1; y.beginPath(); y.moveTo(px, py); y.lineTo(nx, ny); y.stroke(); px = nx; py = ny; if (k > 2) bouts.push([px, py]); if (k > 3 && k % 2) { const b = a + (q() < .5 ? -1 : 1) * (.6 + q() * .5), L = 34 + q() * 50; y.lineWidth = 1.5; y.beginPath(); y.moveTo(px, py); y.lineTo(px + Math.cos(b) * L, py + Math.sin(b) * L); y.stroke(); bouts.push([px + Math.cos(b) * L, py + Math.sin(b) * L], [px + Math.cos(b) * L * .5, py + Math.sin(b) * L * .5]); } } }
      for (let i = 0; i < n; i++) { const b = bouts[Math.floor(q() * bouts.length)], a = q() * 6.28, d = q() * 30, X = b[0] + Math.cos(a) * d, Y = b[1] + Math.sin(a) * d; if (Math.hypot(X - 256, Y - 250) > 246) continue; const f = .55 + q() * .6, c = coul(q()); y.fillStyle = `rgb(${c[0] * f | 0},${c[1] * f | 0},${c[2] * f | 0})`; y.save(); y.translate(X, Y); y.rotate(q() * 6.28); y.beginPath(); y.moveTo(-9, 0); y.quadraticCurveTo(0, -7 - q() * 3, 10, 0); y.quadraticCurveTo(0, 6 + q() * 3, -9, 0); y.fill(); y.restore(); } };
    zone(1, () => feuillage2(950, k => k < .5 ? [150, 118, 52] : k < .8 ? [142, 92, 42] : [112, 108, 52], '#4a3c2e')); zone(2, () => feuillage2(1050, k => k < .14 ? [132, 82, 46] : k < .55 ? [78, 92, 46] : [92, 100, 52], '#4d3b2e'));
    y.drawImage(MAT.ecorce.map.image, 0, 0, 512, 512, 1536, 0, 512, 512);
    texArbre = texAlpha(ca, 512); MATM.feuille = avecOcc(feuillage(new THREE.MeshStandardMaterial({ map: texArbre, alphaTest: .45, roughness: .9, vertexColors: true, side: D, envMapIntensity: .8, name: 'monde_feuille' })), s => patchFeuille(s));
    for (const n in MATM) moyenne(n);
  }
  const feuillage = mt => mt;
  /* alpha renforcé avec le niveau de mip (les arbres lointains ne s'effilochent pas), pas d'inversion de normale, transmission à contre-jour */
  function patchFeuille(s, trans = .35) {
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', `vec4 tx=texture2D(map,vUv); vec2 dg=fwidth(vUv)*vec2(2048.,512.); float lod=max(0.,.5*log2(max(dot(dg,dg),1.)));
        tx.a*=1.+lod*.2; diffuseColor*=mapTexelToLinear(tx);`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 geometryNormal=normal;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        if(vUv.x<.75){ float cj=pow(saturate(dot(-geometry.viewDir,directionalLights[0].direction)),3.); reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*cj*${trans.toFixed(2)}*(.4+.6*saturate(geometry.normal.y+.5)); }
        #endif`);
  }

  /* terrain : herbe, terre et litière mélangées par une carte de 0,5 m, bords rongés par le relief des textures */
  function matTerrain() {
    const mt = MAT.herbe.clone(); mt.name = 'monde_terrain'; mt.vertexColors = true;
    mt.onBeforeCompile = s => {
      Object.assign(s.uniforms, { mTe: { value: MAT.monde_terre.map }, nTe: { value: MAT.monde_terre.normalMap }, mLi: { value: MAT.monde_litiere.map }, nLi: { value: MAT.monde_litiere.normalMap }, mMa: { value: texMasque } });
      s.vertexShader = 'varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;');
      s.fragmentShader = 'uniform sampler2D mTe,nTe,mLi,nLi,mMa;varying vec3 vP;vec3 nMel;\n' + s.fragmentShader
        .replace('#include <map_fragment>', `
          vec2 P=vP.xz, uH=P/3.2, uH2=mat2(.79,-.61,.61,.79)*P/8.3, uT=P/3.1, uL=mat2(.9,-.43,.43,.9)*P/2.6;
          vec4 ma=texture2D(mMa,P/520.+.5); float gr=texture2D(map,P/47.).g, gr2=texture2D(map,P/13.3).r;
          vec3 h1=mix(sRGBToLinear(texture2D(map,uH)).rgb,sRGBToLinear(texture2D(map,uH,4.)).rgb,.55), h2=mix(sRGBToLinear(texture2D(map,uH2)).rgb,sRGBToLinear(texture2D(map,uH2,4.)).rgb,.5), cT=sRGBToLinear(texture2D(mTe,uT)).rgb, cL=sRGBToLinear(texture2D(mLi,uL)).rgb;
          vec3 cH=mix(h1,h2,smoothstep(.2,.42,gr)*.8+.1)*mix(1.12,1.5,smoothstep(.15,.5,gr2));
          cT*=mix(.8,1.2,smoothstep(.15,.45,gr));
          float br=(h1.g-.08)*2.2+(gr2-.3)*.9, wL=smoothstep(.32,.6,ma.g+br*.6), wT=smoothstep(.36,.6,ma.r+br*.55);
          vec3 cc=mix(mix(cH,cL,wL),cT,wT)*mix(1.,.42,ma.b); diffuseColor.rgb*=cc;
          nMel=mix(mix(texture2D(normalMap,uH).xyz,texture2D(nLi,uL).xyz,wL),texture2D(nTe,uT).xyz,wT)*2.-1.; nMel.xy*=.6;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.95,.45,ma.b);')
        .replace('#include <normal_fragment_maps>', 'normal=perturbNormal2Arb(-vViewPosition,normal,nMel,faceDirection);');
    };
    mt.customProgramCacheKey = () => 'monde-terrain'; return mt;
  }

  /* ================= 5. MOBILIER ================= */
  /* repère : origine au sol au centre de l'emprise, dos vers -z, face vers +z */
  const BOIS = [0x7d5c3f, 0x6d5037, 0x8c6e4d, 0x614734, 0x988061], ACIER = 0x6f7370, BLANCS = 0xb9b7ab;
  function affiche(nom, x, y, z, l, h, o = {}) {
    placer(x, y, z, o.r || 0, () => {
      const li = lotDe('atlas'), [u0, v0, u1, v1] = ATLAS[nom], c = [o.v || 1, o.v || 1, o.v || 1], b = li.p.length / 3, a0 = o.u0 || 0, a1 = o.u1 === undefined ? 1 : o.u1;
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) S(li, (i - .5) * l, j * h, 0, 0, 0, 1, mix(u0, u1, mix(a0, a1, i)), mix(v0, v1, j), c, 1);
      li.i.push(b, b + 1, b + 2, b, b + 2, b + 3); if (o.dos) li.i.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }, o.rx || 0, o.rz || 0);
  }
  const pieds = (mat, lx, lz, h, e, c) => { for (const a of [-1, 1]) for (const b of [-1, 1]) boite(mat, a * (lx / 2 - e), 0, b * (lz / 2 - e), e, h, e, { c, ao: .5 }); };
  const F = {
    chaise(o = {}) {
      const c = o.c || choix(BOIS), f = () => { pieds('planches', .42, .42, .45, .04, c); boite('planches', 0, .45, 0, .44, .035, .44, { c, b: .01 }); for (const s of [-1, 1]) boite('planches', s * .19, .48, -.2, .035, .46, .035, { c }); for (const y of [.62, .78, .88]) boite('planches', 0, y, -.2, .36, .06, .02, { c }); };
      if (o.tombee) placer(0, .21, 0, 0, () => placer(0, 0, -.2, 0, f, -1.5), 0, 0); else f();
    },
    table(l = 1.5, p = .85, n = 4) {
      const c = choix(BOIS); pieds('planches', l - .1, p - .1, .72, .07, c); boite('planches', 0, .64, 0, l - .14, .08, p - .14, { c, v: .8 }); boite('planches', 0, .72, 0, l, .045, p, { c, b: .012 }); col(0, 0, 0, l, .765, p, 'bois');
      if (alea() < .8) cyl('carrelage', entre(-.4, .4), .766, entre(-.2, .2), .09, .13, .025, { c: BLANCS }); cyl('verre', entre(-.5, .5), .766, entre(-.25, .25), .035, .035, .12, { n: 8 }); affiche('journal', entre(-.4, .4), .77, entre(-.1, .2), .38, .28, { rx: -Math.PI / 2, r: entre(-.6, .6) });
      butin(-l * .3, .77, .12, 'cuisine'); if (alea() < .5) butin(l * .3, .77, -.1);
      for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, x = n > 2 ? (i < 2 ? -l * .24 : l * .24) : 0; if (alea() < .15) continue; placer(x + entre(-.08, .08), 0, s * (p / 2 + entre(.12, .3)), (s > 0 ? Math.PI : 0) + entre(-.35, .35), () => F.chaise({ c, tombee: alea() < .16 })); }
    },
    basse() { const c = choix(BOIS); pieds('planches', .95, .5, .36, .05, c); boite('planches', 0, .36, 0, 1, .04, .55, { c, b: .012 }); boite('planches', 0, .14, 0, .86, .02, .42, { c }); affiche('journal', .1, .403, .05, .36, .26, { rx: -Math.PI / 2, r: .4 }); butin(-.25, .41, 0); col(0, 0, 0, 1, .4, .55, 'bois'); },
    frigo() {
      const c = choix([0xaeb0aa, 0xa9a58f, 0x8fa39c]), ouvert = alea() < .4; boite('laque', 0, .04, -.02, .6, 1.62, .58, { c, b: .02, ao: .6 }); boite('laque', 0, 0, 0, .54, .05, .5, { c: 0x222220 });
      if (ouvert) { boite('laque', 0, .1, .275, .52, 1.02, .01, { c: 0x57564e }); for (const y of [.4, .72]) boite('acier', 0, y, .28, .5, .012, .012, { c: ACIER }); placer(-.3, 0, .29, -1.9, () => { boite('laque', .3, .08, 0, .6, 1.06, .06, { c, b: .015 }); boite('acier', .54, .7, .05, .025, .3, .03, { c: ACIER }); }); }
      else { boite('laque', 0, .08, .3, .6, 1.06, .055, { c, b: .015 }); boite('acier', .24, .72, .335, .025, .32, .025, { c: ACIER }); }
      boite('laque', 0, 1.165, .3, .6, .49, .055, { c, b: .015 }); boite('acier', .24, 1.2, .335, .025, .2, .025, { c: ACIER }); col(0, 0, 0, .6, 1.66, .62, 'metal'); butin(entre(-.15, .15), 1.67, .02, 'cuisine');
    },
    cuisine(l = 2.4) {
      const c = choix([0x8a9384, 0x9c8f73, 0x7e8a92, 0x9a9688]), n = Math.round(l / .6), pl = 0x4c463d;
      boite('laque', 0, 0, .02, l, .1, .5, { c: 0x2a2621 }); boite('laque', 0, .1, 0, l, .76, .58, { c, ao: .7, f: 'b' });
      for (let i = 0; i < n; i++) { const x = -l / 2 + (i + .5) * l / n, w = l / n - .03; if (i === 1) { boite('laque', x, .13, .3, w, .7, .02, { c: 0x2b2b29, b: .008 }); boite('verre', x, .25, .312, w * .7, .34, .008); boite('acier', x, .72, .33, w * .8, .02, .02, { c: ACIER }); for (const a of [-1, 1]) for (const b of [-1, 1]) cyl('acier', x + a * .14, .905, b * .13, .075, .075, .012, { n: 10, c: 0x1c1c1c }); continue; }
        if (alea() < .15) { boite('laque', x, .13, .291, w, .7, .004, { c: 0x171411 }); placer(x - w / 2, .13, .3, -1.1 - alea(), () => boite('laque', w / 2, 0, 0, w, .7, .02, { c, b: .006 })); } else boite('laque', x, .13, .3, w, .7, .02, { c, b: .006, v: entre(.9, 1.08) }); boite('acier', x + w * .32, .7, .32, .015, .1, .02, { c: ACIER }); }
      boite('beton', 0, .86, .01, l + .02, .045, .62, { c: pl, b: .01 }); boite('carrelage', 0, .9, -.285, l, .5, .012, { c: BLANCS, ao: .7 });
      const xe = l / 2 - .45; boite('acier', xe, .906, .02, .56, .006, .42, { c: 0x8a8d8b }); boite('acier', xe - .04, .909, .02, .38, .004, .32, { c: 0x30312f }); cyl('acier', xe, .905, -.2, .018, .018, .2, { n: 8, c: 0x9a9c9a }); boite('acier', xe, 1.09, -.11, .025, .025, .2, { c: 0x9a9c9a });
      if (alea() < .8) { const xh = -l * .12; boite('laque', xh, 1.46, -.12, l * .72, .62, .33, { c, ao: .8 }); for (let i = 0; i < 3; i++) boite('laque', xh + (i - 1) * l * .24, 1.48, .05, l * .23, .58, .018, { c, b: .006, v: entre(.9, 1.1), r: alea() < .15 ? .25 : 0 }); col(xh, 1.46, -.12, l * .72, .62, .33, 'bois', 6); }
      cyl('carrelage', -l * .1, .905, .05, .07, .1, .07, { c: 0x7a4a38, n: 10 }); col(0, 0, 0, l, .905, .62, 'bois'); butin(-l * .38, .91, .05, 'cuisine'); butin(.02 + l * .08, .91, .12, 'cuisine'); if (alea() < .5) butin(l * .12, 2.08, -.1, 'cuisine');
    },
    lit(l = 1.4, o = {}) {
      const c = choix(BOIS), d = o.c || choix([0x6d7263, 0x7a5b50, 0x5c6a78, 0x9b927c]); boite('planches', 0, .2, 0, l, .14, 2, { c, ao: .5 }); pieds('planches', l, 2, .2, .07, c); boite('planches', 0, 0, -1, l + .06, 1, .05, { c, b: .015, ao: .6, g: 'x' }); boite('planches', 0, 0, 1, l + .06, .56, .05, { c, b: .015, ao: .6, g: 'x' });
      galet('toile', 0, .3, 0, l - .04, .24, 1.92, { e: .22, c: 0xa39b85, n: 16, nv: 6 }); galet('toile', .03, .4, .26, l + .06, .19, 1.36, { e: .3, c: d, n: 18, nv: 6, f: (a, b, e) => 1 + .05 * Math.sin(a * 9 + e * 7) }); for (const s of l > 1.1 ? [-1, 1] : [0]) galet('toile', s * l * .23, .5, -.74, .58, .15, .36, { e: .6, c: BLANCS, r: entre(-.2, .2) });
      col(0, 0, 0, l, .56, 2.05, 'bois'); butin(entre(-.2, .2), .6, .2);
    },
    chevet() { const c = choix(BOIS); boite('planches', 0, .06, 0, .42, .46, .36, { c, b: .01, ao: .6 }); boite('planches', 0, .3, .185, .36, .17, .015, { c, v: 1.15 }); boite('acier', 0, .38, .2, .08, .015, .015, { c: 0x8a7448 }); cyl('carrelage', .06, .52, -.04, .05, .03, .16, { n: 8, c: 0x6d5a45 }); cyl('toile', .06, .68, -.04, .13, .08, .16, { n: 12, c: 0xb3a27c, nu: 1 }); butin(-.12, .53, .06); col(0, 0, 0, .42, .52, .36, 'bois'); },
    armoire() {
      const c = choix(BOIS), ou = alea() < .55; boite('planches', 0, .08, -.02, 1.2, 1.9, .54, { c, ao: .6 }); boite('planches', 0, 1.98, 0, 1.3, .07, .64, { c, b: .02 }); boite('planches', 0, 0, 0, 1.22, .09, .58, { c, v: .7 });
      const porte = (w, s) => { boite('planches', w, .12, 0, .57, 1.82, .025, { c, b: .008 }); for (const y of [.22, 1.06]) boite('planches', w, y, .016, .42, .72, .012, { c, v: .82, b: .005 }); boite('acier', w + s * .23, .98, .03, .02, .1, .02, { c: 0x86713f }); };
      if (ou) { boite('planches', 0, .12, .252, 1.14, 1.82, .006, { c: 0x15110d }); for (const y of [.7, 1.25]) boite('planches', 0, y, .2, 1.12, .02, .13, { c }); for (let i = 0; i < 5; i++) galet('toile', -.4 + i * .2, 1.26, .2, .17, .12, .16, { c: choix([0x54606a, 0x6d5448, 0x8c8469]), e: .5, n: 8, nv: 4 }); placer(-.59, 0, .27, -1.7, () => porte(.29, 1)); porte.call(null, .29, -1); butin(-.2, .73, .22); }
      else { placer(0, 0, .265, 0, () => { porte(-.29, 1); porte(.29, -1); }); }
      col(0, 0, 0, 1.22, 2.05, .6, 'bois');
    },
    commode() { const c = choix(BOIS); boite('planches', 0, .08, 0, 1, .74, .44, { c, b: .012, ao: .6 }); for (let i = 0; i < 3; i++) { const s = alea() < .25 ? .16 : 0; boite('planches', 0, .12 + i * .235, .22 + s / 2, .92, .21, .02 + s, { c, v: 1.12, b: .006 }); for (const a of [-.25, .25]) boite('acier', a, .21 + i * .235, .24 + s, .1, .015, .02, { c: 0x86713f }); } affiche('tableau' + (alea() * 3 | 0), .26, .823, -.05, .24, .18, { rx: -.2 }); butin(-.25, .83, .02); col(0, 0, 0, 1, .82, .46, 'bois'); },
    canape(l = 1.9) {
      const c = choix([0x5e4a3a, 0x4f5a4a, 0x6b3f36, 0x6a6353]); boite('toile', 0, .12, 0, l, .2, .82, { c, b: .04, ao: .5, v: .8 }); galet('toile', 0, .2, -.32, l, .66, .24, { c, e: .28, n: 16, rx: -.12 });
      for (const s of [-1, 1]) { galet('toile', s * (l / 2 - .1), .14, .02, .22, .5, .84, { c, e: .35, n: 12 }); galet('toile', s * l * .205, .29, .06, l * .4, .2, .64, { c, e: .3, n: 14, v: 1.08, rz: s * -.02 }); } galet('toile', -l * .28, .44, -.1, .4, .36, .14, { c: 0x8f7d57, e: .6, rx: -.4, rz: .3 });
      col(0, 0, 0, l, .5, .85, 'bois'); col(0, .5, -.32, l, .35, .22, 'bois'); if (alea() < .7) butin(l * .2, .5, .1);
    },
    fauteuil() { const c = choix([0x5e4a3a, 0x6b3f36, 0x56604f]); boite('toile', 0, .12, 0, .8, .2, .76, { c, b: .04, ao: .5 }); galet('toile', 0, .2, -.3, .78, .74, .22, { c, e: .3, rx: -.14 }); galet('toile', 0, .28, .05, .52, .2, .6, { c, e: .3, v: 1.1 }); for (const s of [-1, 1]) galet('toile', s * .34, .14, .02, .17, .46, .74, { c, e: .35 }); col(0, 0, 0, .8, .85, .78, 'bois'); },
    tele() { const c = choix(BOIS); boite('planches', 0, 0, 0, 1.1, .45, .42, { c, b: .01, ao: .6 }); boite('laque', -.05, .47, -.02, .72, .52, .36, { c: 0x1d1d1c, b: .03 }); boite('verre', -.1, .53, .165, .54, .4, .01, { c: 0x101816 }); boite('laque', -.1, .53, .158, .54, .4, .008, { c: 0x0a0d0c }); col(0, 0, 0, 1.1, .98, .42, 'bois'); butin(.45, .46, .05); },
    etagere(l = 1, h = 1.9, quoi = 'livres', type) {
      const c = choix(BOIS), n = 5; for (const s of [-1, 1]) boite('planches', s * (l / 2 - .015), 0, 0, .03, h, .3, { c, ao: .7 }); boite('planches', 0, 0, -.14, l, h, .015, { c, v: .7 });
      for (let i = 0; i < n; i++) { const y = .08 + i * (h - .12) / (n - 1); boite('planches', 0, y, 0, l - .05, .025, .28, { c }); if (i < n - 1 && alea() < .78) { const a = alea() * .4, w = entre(.5, .92) * (l - .08); affiche(quoi, -(l - .08 - w) / 2, y + .026, .06, w, .25, { u0: a, u1: a + .55 * w }); boite('planches', -(l - .08 - w) / 2, y + .026, -.04, w, .2, .18, { c: 0x2c241d }); } }
      const y = .08 + 2 * (h - .12) / (n - 1); butin(l * .3, y + .03, .06, type); col(0, 0, 0, l, h, .3, 'bois');
    },
    tapis(l = 2.2, p = 1.5) { const c = choix([0x6b3a32, 0x4a5560, 0x7a6a48]); boite('toile', 0, .003, 0, l, .012, p, { c, f: 'b' }); boite('toile', 0, .008, 0, l - .3, .012, p - .3, { c, v: 1.5, f: 'b' }); },
    cadre(k = alea() * 3 | 0) { boite('planches', 0, 0, .01, .62, .48, .025, { c: choix(BOIS), rz: entre(-.08, .08) }); affiche('tableau' + k, 0, .04, .026, .52, .4); },
    wc() { galet('carrelage', 0, 0, .08, .36, .4, .5, { c: BLANCS, e: .6, n: 14 }); cyl('carrelage', 0, .38, .1, .2, .2, .03, { c: 0x8f8a7d }); boite('carrelage', 0, .38, -.22, .4, .36, .18, { c: BLANCS, b: .03 }); col(0, 0, 0, .4, .72, .6, 'pierre'); },
    lavabo() { cyl('carrelage', 0, 0, -.05, .1, .08, .74, { c: BLANCS, n: 10, ao: .5 }); boite('carrelage', 0, .74, 0, .58, .14, .44, { c: BLANCS, b: .04 }); boite('carrelage', 0, .883, .03, .42, .004, .28, { c: 0x4a4840 }); boite('acier', 0, .88, -.16, .03, .12, .03, { c: 0x9a9c9a }); boite('acier', 0, .98, -.1, .025, .025, .14, { c: 0x9a9c9a }); boite('laque', 0, 1.25, -.2, .5, .6, .03, { c: 0x57554d, b: .008 }); boite('verre', 0, 1.29, -.182, .43, .52, .006, { c: 0xaab4b4 }); col(0, 0, 0, .58, .9, .44, 'pierre'); butin(.2, .89, -.12, 'medical'); },
    baignoire() { for (const s of [-1, 1]) { boite('carrelage', s * .33, 0, 0, .07, .56, 1.6, { c: BLANCS, b: .02, ao: .6 }); boite('carrelage', 0, 0, s * .77, .72, .56, .07, { c: BLANCS, b: .02, ao: .6 }); } boite('carrelage', 0, .1, 0, .62, .06, 1.5, { c: 0x6b6250 }); col(0, 0, 0, .74, .56, 1.62, 'pierre'); },
    poele() { boite('acier', 0, .1, 0, .55, .75, .45, { c: 0x2a2826, b: .02 }); boite('acier', 0, .22, .23, .38, .34, .02, { c: 0x1a1817, b: .008 }); pieds('acier', .5, .4, .1, .05, 0x1a1817); cyl('acier', 0, .85, -.08, .07, .07, 1.8, { c: 0x2a2826, n: 10 }); col(0, 0, 0, .55, .85, .45, 'metal'); },
    buches(l = 1.6, h = .8) { for (let y = 0, k = 0; y < h; y += .15, k++) for (let x = -l / 2 + (k % 2) * .08; x < l / 2; x += .16) if (alea() < .94) cyl('ecorce', x, y + .075, -.24, .07 + alea() * .015, .07, .48, { rx: Math.PI / 2, n: 7, v: entre(.8, 1.2) }); col(0, 0, 0, l, h, .5, 'bois'); },
    gondole(l = 2.4) {
      for (const s of [-1, 1]) boite('laque', s * l / 2, 0, 0, .04, 1.55, .72, { c: 0x8f8c80, b: .008, ao: .6 }); boite('laque', 0, .1, 0, l, 1.42, .03, { c: 0x7d7a70 }); boite('laque', 0, 0, 0, l, .12, .7, { c: 0x6a675f });
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const y = .12 + i * .37, p = i ? .29 : .34; if (i) boite('laque', 0, y, s * (p / 2 + .015), l, .02, p, { c: 0x8f8c80 }); for (let k = 0; k < 2; k++) if (alea() < .55) { const w = entre(.5, 1.05), a = alea() * .85; placer((k - .5) * l * .48, y + .022, s * (p * .62), s > 0 ? 0 : Math.PI, () => { affiche('produits', 0, 0, .06, w, .24, { u0: a, u1: a + w * .13 }); boite('planches', 0, 0, -.02, w, .17, .15, { c: 0x2a2620 }); }); } }
      if (alea() < .8) butin(entre(-.8, .8), .515, .22, 'cuisine'); if (alea() < .8) butin(entre(-.8, .8), .885, -.2, alea() < .7 ? 'cuisine' : 'maison'); col(0, 0, 0, l, 1.55, .72, 'metal');
    },
    caisse() { boite('laque', 0, 0, 0, 1.7, .86, .7, { c: 0x77796f, b: .02, ao: .6 }); boite('laque', .1, .86, .1, 1.3, .03, .4, { c: 0x1b1b1a }); boite('laque', -.62, .86, -.1, .36, .26, .34, { c: 0x34352f, b: .03 }); boite('verre', -.62, 1.1, -.04, .26, .16, .02, { c: 0x1a2a20, rx: -.4 }); butin(.45, .9, -.18); col(0, 0, 0, 1.7, .88, .7, 'metal'); },
    comptoir(l = 2.6) { boite('planches', 0, 0, 0, l, 1, .55, { c: 0x6a5138, ao: .55, g: 'y' }); boite('planches', 0, 1, .02, l + .08, .05, .68, { c: 0x4c3828, b: .015 }); affiche('papier', l * .1, 1.054, .1, .21, .3, { rx: -Math.PI / 2, r: .3 }); butin(-l * .3, 1.055, 0); col(0, 0, 0, l, 1.05, .62, 'bois'); },
    bureau() {
      const c = choix(BOIS); boite('planches', 0, .72, 0, 1.5, .04, .72, { c, b: .01 }); boite('planches', .5, .02, 0, .42, .7, .62, { c, ao: .6 }); for (let i = 0; i < 3; i++) boite('planches', .5, .06 + i * .22, .315, .37, .19, .02, { c, v: 1.12, b: .005 }); boite('planches', -.7, 0, 0, .04, .72, .62, { c, ao: .6 });
      boite('laque', -.15, .76, -.18, .44, .36, .34, { c: 0x8b8776, b: .03 }); boite('verre', -.15, .82, -.005, .34, .25, .01, { c: 0x141a18 }); boite('laque', -.15, .82, -.012, .34, .25, .01, { c: 0x0c100e }); boite('laque', -.12, .76, .2, .42, .02, .14, { c: 0x8b8776, r: .1 }); affiche('papier', .32, .765, .12, .21, .29, { rx: -Math.PI / 2, r: -.4 }); affiche('papier', .5, .767, .05, .21, .29, { rx: -Math.PI / 2, r: .5 });
      butin(.45, .77, -.18); col(0, 0, 0, 1.5, .76, .72, 'bois'); placer(-.1, 0, .72, Math.PI + entre(-.6, .6), () => F.chaise());
    },
    casiers(n = 3, type) { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * .4, ou = alea() < .35; boite('laque', x, .05, 0, .39, 1.8, .46, { c: 0x5f6a68, ao: .6 }); if (ou) { boite('laque', x, .08, .232, .35, 1.74, .004, { c: 0x141615 }); placer(x - .19, 0, .24, -1.6, () => boite('laque', .19, .07, 0, .37, 1.76, .02, { c: 0x5f6a68 })); if (alea() < .8) butin(x, .1, .17, type); } else { boite('laque', x, .07, .24, .37, 1.76, .02, { c: 0x66716f, b: .006 }); for (const y of [1.5, 1.56, 1.62]) boite('laque', x, y, .252, .2, .015, .006, { c: 0x1c1f1e }); } } boite('acier', 0, 0, 0, n * .4, .05, .44, { c: 0x222 }); col(0, 0, 0, n * .4, 1.85, .48, 'metal'); if (type) butin(0, 1.86, 0, type); },
    etabli() {
      const c = 0x6a5138; pieds('planches', 2, .7, .82, .1, c); boite('planches', 0, .82, 0, 2.1, .08, .75, { c, b: .015 }); boite('planches', 0, .22, 0, 1.9, .04, .6, { c }); boite('planches', 0, 1.15, -.36, 2, .9, .03, { c, v: .8 });
      for (let i = 0; i < 6; i++) { const x = -.8 + i * .31; boite('acier', x, 1.35, -.33, .025, .32 + .1 * alea(), .02, { c: 0x4a4a48, rz: entre(-.1, .1) }); boite(i % 2 ? 'planches' : 'acier', x, 1.72, -.33, .07, .1, .03, { c: i % 2 ? 0x7a3d28 : 0x4a4a48 }); }
      boite('acier', .78, .9, .2, .16, .12, .26, { c: 0x37474a, b: .015 }); boite('acier', .78, 1.0, .33, .05, .05, .2, { c: 0x6f7370 }); boite('laque', -.7, .26, 0, .5, .24, .28, { c: 0x7c2f24, b: .02 }); butin(-.55, .905, .05, 'atelier'); butin(.2, .905, -.1, 'atelier'); if (alea() < .6) butin(.4, .265, .05, 'atelier'); col(0, 0, 0, 2.1, .9, .75, 'bois');
    },
    caisseBois(s = .8, o = {}) { const c = o.c || 0x7a6446, h = s * .8; boite('planches', 0, 0, 0, s, h, s * .8, { c, ao: .6 }); for (const a of [-1, 1]) { boite('planches', 0, a > 0 ? h - .08 : 0, s * .4, s + .02, .08, .03, { c, v: .85 }); boite('planches', 0, a > 0 ? h - .08 : 0, -s * .4, s + .02, .08, .03, { c, v: .85 }); for (const b of [-1, 1]) boite('planches', a * s / 2, 0, b * (s * .4 - .04), .03, h, .08, { c, v: .85 }); } col(0, 0, 0, s, h, s * .8, 'bois'); },
    caisseMili(type = 'militaire') { boite('planches', 0, .03, 0, 1.1, .36, .5, { c: 0x4a5238, b: .012, ao: .6 }); boite('planches', 0, .4, 0, 1.14, .07, .54, { c: 0x525a3e, b: .012 }); for (const s of [-1, 1]) { boite('acier', s * .35, .3, .26, .06, .14, .02, { c: 0x2b2d28 }); boite('planches', s * .4, 0, 0, .08, .04, .5, { c: 0x3a3428 }); } col(0, 0, 0, 1.12, .47, .54, 'bois'); if (type && alea() < .8) butin(0, .475, 0, type); },
    litCamp(o = {}) { for (const s of [-1, 1]) { boite('acier', s * .34, .4, 0, .03, .03, 1.95, { c: 0x5a5f55 }); for (const z of [-.8, 0, .8]) { boite('acier', s * .2, .2, z, .03, .5, .03, { c: 0x5a5f55, rz: s * .9 }); } } boite('toile', 0, .41, 0, .68, .025, 1.95, { c: o.c || 0x59603f }); galet('toile', .02, .42, .2, .66, .12, 1.3, { c: o.d || 0x474d38, e: .4, r: .06 }); galet('toile', 0, .43, -.76, .48, .13, .3, { c: 0x7c7a66, e: .6 }); col(0, 0, 0, .7, .46, 1.95, 'metal'); if (alea() < .6) butin(0, .56, .2); },
    litHopital() { for (const s of [-1, 1]) { boite('acier', s * .42, .5, 0, .04, .04, 1.95, { c: 0x9a9c96 }); boite('acier', 0, 0, s * .97, .05, .95, .03, { c: 0x9a9c96 }); boite('laque', 0, .5, s * .97, .84, .42, .03, { c: 0xa8aca4, b: .01 }); for (const z of [-.8, .8]) boite('acier', s * .4, 0, z, .03, .5, .03, { c: 0x9a9c96 }); } galet('toile', 0, .5, 0, .84, .18, 1.9, { c: 0xb1ad9f, e: .22, n: 14 }); galet('toile', .04, .6, .3, .92, .12, 1.2, { c: 0x8fa09b, e: .3, n: 14, r: .08 }); galet('toile', 0, .64, -.7, .5, .13, .32, { c: 0xb9b6a8, e: .6 }); col(0, 0, 0, .88, .7, 1.98, 'metal'); if (alea() < .6) butin(.1, .73, .2, 'medical'); },
    chariot() { for (const y of [.25, .8]) boite('acier', 0, y, 0, .7, .025, .45, { c: 0x9a9c96 }); pieds('acier', .7, .45, .95, .025, 0x9a9c96); cyl('verre', .2, .825, .05, .04, .04, .13, { n: 8 }); boite('laque', -.18, .825, .02, .2, .1, .14, { c: 0xb4b4aa }); butin(.03, .826, -.05, 'medical'); col(0, 0, 0, .7, .95, .45, 'metal'); },
    banc(l = 2.6) { const c = 0x5a402b; for (const s of [-1, 1]) boite('planches', s * l / 2, 0, 0, .06, .92, .46, { c, b: .015, ao: .5, g: 'y' }); boite('planches', 0, .42, .02, l, .04, .38, { c }); boite('planches', 0, .55, -.19, l, .36, .03, { c, g: 'x' }); boite('planches', 0, .1, -.05, l, .04, .12, { c, v: .8 }); col(0, 0, 0, l, .46, .44, 'bois'); col(0, .46, -.19, l, .46, .06, 'bois'); },
    detritus(n = 10, r = 1.6) { for (let i = 0; i < n; i++) { const x = entre(-r, r), z = entre(-r, r), k = alea(); if (k < .5) affiche(k < .2 ? 'journal' : 'papier', x, .008 + i * .0006, z, .24, .3, { rx: -Math.PI / 2, r: alea() * 6, v: .8 }); else if (k < .75) boite('planches', x, 0, z, entre(.15, .6), .02, .08, { c: choix(BOIS), r: alea() * 6 }); else if (k < .88) cyl('laque', x, .035, z, .033, .033, .11, { rx: Math.PI / 2, r: alea() * 6, n: 8, c: choix([0x7a2f28, 0x5f6f5a, 0x8a8676]) }); else galet('beton', x, 0, z, entre(.06, .18), entre(.04, .1), entre(.06, .16), { c: 0x8a8272, n: 6, nv: 4 }); } }
  };

  /* ================= 6. OBJETS EXTÉRIEURS ================= */
  const SABLE = 0x8c8062;
  function sacs(l, rangs = 4, o = {}) { /* muret de sacs de sable, centré, le long de x */
    for (let y = 0; y < rangs; y++) { const n = Math.round(l / .52) - (o.pointe ? y : 0); for (let i = 0; i < n; i++) { if (y === rangs - 1 && alea() < .16) continue; const x = (i - (n - 1) / 2 + (y % 2) * .22) * .52; galet('toile', x + entre(-.02, .02), y * .165, entre(-.04, .04), .57, .2, .34, { c: SABLE, e: .55, n: 8, nv: 5, r: entre(-.1, .1), rz: entre(-.05, .05), v: entre(.8, 1.1), ao: .55 }); } }
    col(0, 0, 0, l, rangs * .165, .36, 'terre');
  }
  function pneu(r = .31, l = .19, o = {}) { /* roue, axe x */
    placer(0, 0, 0, 0, () => { const c = 0x1b1b1a; cyl('toile', 0, -l / 2, 0, r, r, l, { c, n: 18, nu: 1 }); for (const s of [-1, 1]) { cyl('toile', 0, s > 0 ? l / 2 : -l / 2 - .02, 0, s > 0 ? r : r - .035, s > 0 ? r - .035 : r, .02, { c, n: 18, v: 1.2 }); if (!o.nu) { cyl('peinture', 0, s > 0 ? l / 2 + .012 : -l / 2 - .022, 0, r * .58, r * .58, .01, { c: 0x34332f, n: 14 }); cyl('acier', 0, s > 0 ? l / 2 + .016 : -l / 2 - .036, 0, r * .2, r * .2, .02, { c: 0x3a3835, n: 8 }); } } }, 0, Math.PI / 2);
  }
  /* voiture : avant vers +x. Bas de caisse en profil extrudé avec passages de roues, pavillon à montants */
  const GABARITS = {
    compacte: { L: 3.9, l: 1.64, ra: 1.2, rr: -1.2, bas: [[1.93, .3], [1.98, .48], [1.95, .66], [1.78, .76], [.98, .93], [-1.62, .96], [-1.9, .9], [-1.96, .62], [-1.93, .32]], cab: { a: 1.02, b: -1.72, ta: .28, tb: -1.3, y: 1.43 } },
    berline: { L: 4.4, l: 1.7, ra: 1.32, rr: -1.32, bas: [[2.14, .3], [2.2, .48], [2.16, .66], [1.98, .77], [1.02, .92], [-1.45, .96], [-2.1, .94], [-2.18, .64], [-2.14, .32]], cab: { a: 1.05, b: -1.62, ta: .22, tb: -.98, y: 1.42 } },
    break: { L: 4.4, l: 1.7, ra: 1.32, rr: -1.32, bas: [[2.14, .3], [2.2, .48], [2.16, .66], [1.98, .77], [1.02, .92], [-1.9, .97], [-2.14, .92], [-2.18, .62], [-2.14, .32]], cab: { a: 1.05, b: -2.1, ta: .22, tb: -1.86, y: 1.47 } },
    fourgon: { L: 4.9, l: 1.86, ra: 1.55, rr: -1.45, bas: [[2.3, .32], [2.4, .52], [2.36, .8], [2.2, 1.02], [1.62, 1.16], [-2.35, 1.16], [-2.42, .7], [-2.38, .34]], cab: { a: 1.66, b: -2.36, ta: .98, tb: -2.3, y: 2.08, plein: 1 } }
  };
  function voiture(type, coul, o = {}) {
    const G = GABARITS[type], c = o.brule ? 0x2b211b : coul, mc = o.brule ? 'tole' : 'peinture', dec = r => { const P = []; for (let i = 0; i <= 8; i++) { const a = Math.PI * i / 8; P.push([r + Math.cos(a) * -.39, .3 + Math.sin(a) * .39]); } return P; };
    const cr = o.creve || 0, W = G.l, C = G.cab, plat = x => 1 - .1 * Math.pow(Math.abs(x) / (G.L / 2), 3.5);
    placer(0, -cr * .1, 0, 0, () => {
      const bas = [[G.rr - .39, .26], ...dec(G.rr), [G.rr + .39, .24], [G.ra - .39, .24], ...dec(G.ra), [G.ra + .39, .28], ...G.bas].filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > .02);
      profil(mc, bas, W, { c, b: .07, pli: 48, def: p => { p[2] *= plat(p[0]) * (1 - .05 * borne((.5 - p[1]) * 3)) * (p[1] > .8 ? .97 : 1); }, kv: (x, y) => .35 + .65 * lisse(.2, .6, y), cv: (x, y) => .72 + .28 * lisse(.25, .7, y) });
      boite('toile', 0, .22, 0, G.L * .82, .36, W * .8, { c: 0x0d0c0b }); /* soubassement et passages de roue sombres */
      /* habitacle */
      const w0 = W / 2 * .93, w1 = W / 2 * .74, y0 = G.bas[4][1] - .01, y1 = C.y, ep = .035, P = (x, y, s) => [x, y, s * mix(w0, w1, (y - y0) / (y1 - y0))];
      const vit = (a, b, d, e, casse) => { if (casse) return; const l = lotDe('verre'), n = l.p.length / 3, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = e[0] - a[0], vy = e[1] - a[1], vz = e[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const q = 1 / Math.hypot(nx, ny, nz); [a, b, d, e].forEach((p, i) => S(l, p[0], p[1], p[2], nx * q, ny * q, nz * q, i % 3 ? 1 : 0, i > 1 ? 1 : 0, [.35, .42, .42], 1)); l.i.push(n, n + 1, n + 2, n, n + 2, n + 3); };
      const casse = () => o.brule || alea() < .28, xm = mix(C.ta, C.tb, .42);
      vit(P(C.a, y0, 1), P(C.a, y0, -1), P(C.ta, y1, -1), P(C.ta, y1, 1), casse()); if (!C.plein) vit(P(C.b, y0, -1), P(C.b, y0, 1), P(C.tb, y1, 1), P(C.tb, y1, -1), casse());
      for (const s of [-1, 1]) {
        const cote = (xa, xb, xc, xd, k) => s > 0 ? vit(P(xa, y0, s), P(xb, y0, s), P(xc, y1, s), P(xd, y1, s), k) : vit(P(xb, y0, s), P(xa, y0, s), P(xd, y1, s), P(xc, y1, s), k);
        const xf = C.plein ? C.ta - .75 : xm; cote(xf, C.a, C.ta, xf, casse()); if (!C.plein) cote(C.b, xf, xf, C.tb, casse());
        const mo = (a, b, r = ep) => barre(mc, P(a[0], a[1], s), P(b[0], b[1], s), r, { c, n: 4 });
        mo([C.a, y0], [C.ta, y1]); mo([C.b, y0], [C.tb, y1], ep * 1.5); mo([xf, y0], [xf, y1], ep * 1.1); mo([C.ta, y1 - .015], [C.tb, y1 - .015]); mo([C.a, y0], [C.b, y0], .025);
        if (C.plein) { const l = P(0, y0, s)[2], h = P(0, y1, s)[2], x0 = C.tb - .04, x1 = xf; facettes(mc, [x0, y0, l, x1, y0, l, x1, y1, h, x0, y1, h], s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2], { c, double: 1 }); }
        /* lignes de portes, poignées, baguettes, rétroviseur */
        const zz = W / 2 * .985; for (const x of C.plein ? [C.a - .1, xf] : [C.a - .1, xf, C.b + .42]) boite('toile', x, .34, s * zz * .985, .012, y0 - .4, .02, { c: 0x0a0a09 }); for (const x of C.plein ? [xf + .16] : [xf + .14, C.b + .56]) boite('acier', x, y0 - .13, s * zz, .15, .025, .03, { c: 0x2a2a28 }); boite('toile', 0, .5, s * zz, G.ra - G.rr - .84, .05, .025, { c: 0x1a1a19 }); boite(mc, C.a - .14, y0 + .06, s * (w0 + .1), .09, .12, .17, { c, b: .03 });
      }
      if (C.plein) { facettes(mc, [C.b + .02, y0, w0, C.b + .02, y0, -w0, C.tb, y1, -w1, C.tb, y1, w1], [0, 2, 1, 0, 3, 2], { c, double: 1 }); for (const s of [-1, 1]) affiche('plaque', 0, -5, 0, .01, .01); }
      profil(mc, [[C.tb - .06, y1 - .03], [C.ta + .06, y1 - .03], [C.ta - .12, y1 + .035], [mix(C.ta, C.tb, .5), y1 + .055], [C.tb + .1, y1 + .03]], w1 * 2 + .06, { c, b: .03, pli: 60 });
      /* intérieur : sièges, planche de bord */
      const si = 0x24211d; boite('toile', C.a - .28, y0 - .16, 0, .32, .22, w0 * 1.8, { c: 0x141311, b: .03 }); for (const s of [-1, 1]) { const xs = C.ta - .28; galet('toile', xs, .42, s * .37, .5, .2, .48, { c: si, e: .4, n: 8, nv: 4 }); galet('toile', xs - .28, .5, s * .37, .16, .72, .46, { c: si, e: .4, n: 8, nv: 5, rz: .2 }); } if (!C.plein) { galet('toile', C.b + .72, .42, 0, .5, .22, 1.2, { c: si, e: .35, n: 8, nv: 4 }); galet('toile', C.b + .42, .52, 0, .16, .5, 1.2, { c: si, e: .35, n: 8, nv: 4, rz: .25 }); }
      barre('toile', [C.a - .5, y0 - .02, .37], [C.a - .44, y0 + .01, .37], .17, { c: 0x111110, n: 12, nu: 0 });
      /* faces avant et arrière */
      const xa = G.bas[1][0], xr = -G.bas[1][0]; for (const s of [-1, 1]) { boite('verre', xa - .045, .6, s * W * .33, .05, .13, .3, { c: 0xd8dcd6, b: .012 }); boite('acier', xa - .06, .6, s * W * .33, .04, .13, .29, { c: 0x6f706c }); boite('peinture', xr + .02, .66, s * W * .36, .04, .17, .2, { c: 0x5d1a15, b: .01 }); }
      boite('toile', xa - .025, .58, 0, .04, .12, W * .34, { c: 0x10100f }); boite('toile', xa - .05, .33, 0, .14, .17, W * .92, { c: 0x201f1e, b: .035 }); boite('toile', xr + .05, .33, 0, .14, .17, W * .92, { c: 0x201f1e, b: .035 }); affiche('plaque', xa + .026, .37, 0, .46, .1, { r: Math.PI / 2 }); affiche('plaque', xr - .026, .4, 0, .46, .1, { r: -Math.PI / 2 });
    }, cr * entre(-.02, .02), cr * entre(-.02, .02));
    for (const x of [G.ra, G.rr]) for (const s of [-1, 1]) { if (o.brule && alea() < .35) continue; placer(x, .3 - cr * .07, s * (W / 2 - .12), Math.PI / 2, () => pneu(cr ? .29 : .31, .19, { nu: 0 })); }
    col(0, 0, 0, G.L - .1, y0c(G), W - .1, 'metal'); col((C.ta + C.tb) / 2, y0c(G), 0, C.ta - C.tb + .5, C.y - y0c(G) + .02, W * .84, 'metal');
  }
  const y0c = G => G.bas[4][1];
  function camion() { /* camion militaire bâché, avant +x */
    const c = 0x4a5138; for (const s of [-1, 1]) boite('acier', -.4, .72, s * .4, 6.4, .16, .1, { c: 0x26271f }); boite('peinture', 2.35, .75, 0, 1.5, 1.55, 2.2, { c, b: .08, ao: .7 }); boite('peinture', 3.35, .75, 0, .7, .82, 1.9, { c, b: .08, ao: .7 }); boite('verre', 3.11, 1.62, 0, .03, .56, 1.8); boite('toile', 3.1, 1.62, 0, .012, .56, 1.8, { c: 0x0c0d0b }); for (const s of [-1, 1]) { boite('toile', 2.45, 1.62, s * 1.103, .8, .55, .01, { c: 0x0e100d }); boite('peinture', 3.3, .62, s * .98, 1, .12, .34, { c, b: .03 }); cyl('verre', 3.7, 1.12, s * .7, .12, .12, .05, { rz: -Math.PI / 2, n: 12, c: 0xd0d4cc }); }
    for (let i = 0; i < 6; i++) boite('acier', 3.71, .9, -.45 + i * .18, .03, .5, .05, { c: 0x23251d }); boite('acier', 3.78, .55, 0, .12, .24, 2.3, { c: 0x2f3226, b: .02 });
    boite('planches', -1.6, .95, 0, 5.2, .1, 2.35, { c: 0x4d4531 }); for (const s of [-1, 1]) boite('peinture', -1.6, 1.05, s * 1.16, 5.2, .55, .05, { c, ao: .7 }); boite('peinture', 1, 1.05, 0, .05, .6, 2.3, { c });
    const P = [], I = []; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 10; j++) { const a = Math.PI * j / 10, x = -4.18 + 5.2 * i / 8, sg = Math.sin(i * Math.PI / 2) ** 2 * .04; P.push(x, 1.55 + Math.pow(Math.sin(a), .55) * (1.35 - sg), Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), .45) * (1.2 - sg)); } for (let i = 0; i < 8; i++) for (let j = 0; j < 10; j++) { const a = i * 11 + j; I.push(a, a + 1, a + 12, a, a + 12, a + 11); } facettes('toile', P, I, { c: 0x565c42, pli: 60 });
    for (const x of [3.05, -1.9, -3.1]) for (const s of [-1, 1]) placer(x, .5, s * 1, Math.PI / 2, () => pneu(.5, .3)); col(-.2, 0, 0, 7.8, 2.6, 2.4, 'metal'); placer(-4.1, 1.06, 0, 0, () => { butin(.4, 0, .3, 'militaire'); });
  }
  function tracteur() {
    const c = 0x7d2f22; boite('peinture', .75, .75, 0, 1.6, .62, .62, { c, b: .06, ao: .7 }); boite('acier', 1.57, .8, 0, .03, .5, .5, { c: 0x26241f }); boite('acier', -.2, .55, 0, 2, .45, .4, { c: 0x2b2a26 }); boite('toile', -.62, 1.05, 0, .48, .1, .5, { c: 0x1f1c18, b: .03 }); boite('toile', -.86, 1.1, 0, .08, .42, .48, { c: 0x1f1c18, b: .03 });
    barre('acier', [0, 1.3, 0], [-.25, 1.5, 0], .02, { c: 0x222 }); cyl('toile', -.27, 1.5, 0, .2, .2, .03, { c: 0x161614, rz: .5 }); cyl('acier', .9, 1.37, .2, .035, .035, .8, { c: 0x2b2622, n: 8 });
    for (const s of [-1, 1]) { placer(-.6, .72, s * .72, Math.PI / 2, () => pneu(.72, .36)); placer(1.25, .4, s * .6, Math.PI / 2, () => pneu(.4, .2)); profil('peinture', [[-1.3, 1.05], [-1.15, 1.02], [-1, 1.32], [-.6, 1.48], [-.15, 1.32], [0, 1.0], [.08, 1.02], [-.08, 1.42], [-.6, 1.58], [-1.1, 1.42]], .42, { c }); }
    for (const a of [-1, 1]) { barre('acier', [-1.0, 1.4, a * .5], [-1.0, 2.35, a * .5], .025, { c }); } barre('acier', [-1, 2.35, -.5], [-1, 2.35, .5], .025, { c }); col(.2, 0, 0, 3, 1.4, 1.2, 'metal'); col(-.6, 0, 0, 1.4, 1.5, 1.8, 'metal');
  }
  function caravane(o = {}) { /* entrable : porte sur le flanc +z */
    const c = o.c || 0xa9a48f, L = 4.6, W = 2.2, h = 2.05, y = .5;
    const P = [[-L / 2, y + .1], [-L / 2 + .15, y], [L / 2 - .15, y], [L / 2, y + .1], [L / 2 + .06, y + .9], [L / 2 - .1, y + 1.7], [L / 2 - .4, y + h - .03], [0, y + h + .04], [-L / 2 + .35, y + h - .03], [-L / 2 + .02, y + 1.75], [-L / 2 - .04, y + .9]];
    profil('peinture', P, W, { c, b: .06, pli: 50, cv: (x, Y) => .7 + .3 * lisse(.5, 1, Y), kv: (x, Y) => .5 + .5 * lisse(.4, 1.2, Y) }); boite('peinture', 0, y + .55, W / 2 + .004, L - .1, .16, .008, { c: choix([0x6b3a2c, 0x3f5a63, 0x5b6a3a]) }); boite('peinture', 0, y + .55, -W / 2 - .004, L - .1, .16, .008, { c: 0x6b3a2c });
    for (const s of [-1, 1]) for (const x of s > 0 ? [-1.45] : [-1.2, 1.2]) { boite('toile', x, y + 1, s * (W / 2 + .004), 1, .58, .012, { c: 0x0d0f0e }); boite('verre', x, y + 1, s * (W / 2 + .014), 1, .58, .01); for (const b of [-1, 1]) boite('acier', x + b * .5, y + .98, s * (W / 2 + .012), .03, .62, .03, { c: 0x77776f }); }
    boite('verre', L / 2 + .02, y + 1, 0, .02, .6, 1.4); boite('toile', L / 2 + .01, y + 1, 0, .012, .6, 1.4, { c: 0x0d0f0e }); boite('peinture', .75, y + .08, W / 2 + .012, .7, 1.72, .025, { c, v: .82, b: .01 }); boite('acier', 1.02, y + .9, W / 2 + .04, .05, .1, .03, { c: 0x333 }); boite('planches', .75, 0, W / 2 + .35, .7, .22, .35, { c: 0x5a4c38 });
    for (const s of [-1, 1]) placer(-.2, .3, s * (W / 2 - .1), Math.PI / 2, () => pneu(.3, .17)); barre('acier', [L / 2, y, .4], [L / 2 + 1, y - .02, 0], .035, { c: 0x3a3a36 }); barre('acier', [L / 2, y, -.4], [L / 2 + 1, y - .02, 0], .035, { c: 0x3a3a36 }); cyl('acier', L / 2 + .95, 0, 0, .03, .03, .5, { n: 6, c: 0x3a3a36 }); col(0, 0, 0, L, y + h, W, 'metal');
    if (o.auvent) { const l = 3; for (const s of [-1, 1]) cyl('acier', s * l / 2, 0, W / 2 + 2.1, .02, .02, 1.95, { n: 6 }); facettes('toile', [-l / 2, y + 1.85, W / 2, l / 2, y + 1.85, W / 2, l / 2, 1.95, W / 2 + 2.1, 0, 1.78, W / 2 + 2.15, -l / 2, 1.95, W / 2 + 2.1, 0, y + 1.76, W / 2 + .1], [0, 4, 3, 0, 3, 5, 5, 3, 1, 1, 3, 2], { c: choix([0x6f7a5a, 0x8a6a4a]), double: 1 }); placer(-.4, 0, W / 2 + 1.2, .1, () => F.table(1, .7, 2)); }
  }
  function tenteIgloo(c, o = {}) { const P = [], I = [], a = o.effondree ? .45 : 1; for (let i = 0; i <= 6; i++) for (let j = 0; j <= 14; j++) { const t = i / 6 * Math.PI / 2, f = j / 14 * Math.PI * 2, r = Math.cos(t) * (1 + .06 * Math.cos(f * 4)); P.push(Math.sin(f) * r * 1.35, Math.sin(t) * 1.25 * a * (1 + (a < 1 ? .5 * Math.sin(f * 3) : 0)), Math.cos(f) * r * 1.15); } for (let i = 0; i < 6; i++) for (let j = 0; j < 14; j++) { const q = i * 15 + j; if ((j === 0 || j === 13) && i < 4) continue; I.push(q, q + 1, q + 16, q, q + 16, q + 15); } facettes('toile', P, I, { c, pli: 25, double: 1, kv: (x, y) => .5 + .5 * lisse(0, .6, y) }); boite('toile', 0, .01, 0, 2, .02, 1.8, { c: 0x33352c }); galet('toile', .2, .02, .1, .7, .14, 1.6, { c: 0x4c5560, e: .5 }); butin(-.5, .04, .5); colCyl(0, 0, -.35, .95, 1.2 * a, 'terre', 7); }
  function lampadaire(o = {}) { cyl('beton', 0, 0, 0, .16, .15, .25, { n: 10 }); cyl('acier', 0, .2, 0, .075, .05, 5.6, { n: 8, c: 0x4d5350, nv: 2 }); for (let i = 0; i < 5; i++) { const a = i / 5 * 1.4, b = (i + 1) / 5 * 1.4; barre('acier', [0, 5.8 + Math.sin(a) * .5, (1 - Math.cos(a)) * 1.2], [0, 5.8 + Math.sin(b) * .5, (1 - Math.cos(b)) * 1.2], .04, { c: 0x4d5350, n: 6 }); } boite('peinture', 0, 6.2, 1.2, .24, .1, .62, { c: 0x6b6f6a, b: .03 }); boite('verre', 0, 6.17, 1.25, .18, .04, .4, { c: 0xd8d2b8 }); colCyl(0, 0, 0, .12, 5.8, 'metal'); }
  const cables = [];
  function poteau() { cyl('ecorce', 0, -.3, 0, .15, .1, 8.1, { n: 8, c: 0x4a3f33, nv: 2 }); boite('planches', 0, 7.1, 0, 1.7, .12, .1, { c: 0x42382d }); const A = []; for (const x of [-.75, 0, .75]) { cyl('carrelage', x, 7.22, 0, .035, .05, .14, { n: 8, c: 0x3f5148 }); A.push(versMonde(x, 7.34, 0)); } for (const s of [-1, 1]) barre('acier', [s * .6, 7.12, .02], [0, 6.5, .1], .015, { c: 0x2c2a27 }); colCyl(0, 0, 0, .15, 7.5, 'bois'); return A; }
  function tendre(A, B, fl = .9) { A.forEach((a, i) => { const b = B[i]; if (!b) return; let p = a; for (let k = 1; k <= 14; k++) { const t = k / 14, q = new V3().lerpVectors(a, b, t); q.y -= fl * 4 * t * (1 - t); cables.push(p.x, p.y, p.z, q.x, q.y, q.z); p = q; } }); }
  function clotureBois(l, o = {}) { const n = Math.max(1, Math.round(l / 2.2)), p = l / n, c = o.c || 0x6d5d48; for (let i = 0; i <= n; i++) { if (alea() < .06) continue; boite('planches', -l / 2 + i * p, -.2, 0, .1, 1.3 + alea() * .1, .1, { c, rx: entre(-.06, .06), rz: entre(-.06, .06), g: 'y' }); } for (let i = 0; i < n; i++) for (const y of [.45, .92]) { const k = alea(); if (k < .1) continue; boite('planches', -l / 2 + (i + .5) * p, y, .06, p + .1, .11, .035, { c, v: entre(.8, 1.1), rz: k < .22 ? entre(-.2, .2) : entre(-.02, .02) }); } col(0, 0, 0, l, 1.05, .12, 'bois', 3); }
  function palissade(l, h = 1.7, c = 0x6b5e4c) { const n = Math.round(l / .16); for (let i = 0; i < n; i++) if (alea() > .05) boite('planches', -l / 2 + (i + .5) * l / n, 0, entre(-.01, .01), l / n - .012, h * entre(.95, 1.02), .022, { c, v: entre(.75, 1.15), rz: alea() < .06 ? entre(-.12, .12) : 0, ao: .6, g: 'y' }); for (const y of [.35, h - .4]) boite('planches', 0, y, -.035, l, .08, .04, { c, v: .8 }); col(0, 0, 0, l, h, .08, 'bois'); }
  function muret(l, h = .95, e = .32, o = {}) { const n = Math.max(1, Math.ceil(l / 1.6)); for (let i = 0; i < n; i++) { const hh = h * (o.ruine ? entre(.45, 1.05) : entre(.96, 1.03)); boite('pierre', -l / 2 + (i + .5) * l / n, -.15, entre(-.015, .015), l / n + .02, hh + .15, e, { ao: .5, c: 0x7d7564, f: 'b' }); if (!o.ruine) boite('beton', -l / 2 + (i + .5) * l / n, hh, 0, l / n + .01, .06, e + .08, { c: 0x7f7a6c, b: .015 }); } col(0, 0, 0, l, h, e, 'pierre'); }
  function grillage(l, h = 2.2, o = {}) { const n = Math.max(1, Math.round(l / 2.8)), p = l / n; for (let i = 0; i <= n; i++) cyl('acier', -l / 2 + i * p, 0, 0, .035, .035, h + .1, { n: 6, c: 0x6a6d68, rz: entre(-.02, .02) });
    for (let i = 0; i < n; i++) { if (o.troue && alea() < .08) { facette('grille', [-l / 2 + i * p, 0, 0], [1, 0, 0], [0, 1, 0], p, h * .45, { c: 0x8f918b }); continue; } facette('grille', [-l / 2 + i * p, 0, 0], [1, 0, 0], [0, 1, 0], p, h, { c: 0x8f918b }); } for (const y of [.1, h]) barre('acier', [-l / 2, y, 0], [l / 2, y, 0], .014, { c: 0x6a6d68, n: 4 });
    if (o.barbele) for (const [y, z] of [[h + .16, .08], [h + .3, .16], [h + .42, .24]]) { barre('acier', [-l / 2, y, z], [l / 2, y, z], .006, { c: 0x5c5a54, n: 3 }); for (let i = 0; i <= n; i++) barre('acier', [-l / 2 + i * p, h, 0], [-l / 2 + i * p, h + .44, .25], .015, { c: 0x6a6d68, n: 4 }); } col(0, 0, 0, l, h + .3, .08, 'metal', 1); }
  function conteneur(c, ouvert) { const L = 6.06, W = 2.44, h = 2.59; const t = o => Object.assign({ c, g: 'y' }, o); placer(0, .1, 0, 0, () => {
      facette('tole', [-L / 2, 0, W / 2], [1, 0, 0], [0, 1, 0], L, h, { c, kf: (u, v) => .5 + .5 * lisse(0, .8, v) }); facette('tole', [L / 2, 0, -W / 2], [-1, 0, 0], [0, 1, 0], L, h, { c, kf: (u, v) => .5 + .5 * lisse(0, .8, v) }); facette('tole', [-L / 2, 0, -W / 2], [0, 0, 1], [0, 1, 0], W, h, { c }); boite('tole', 0, h - .03, 0, L, .05, W, { c, v: .8 }); boite('planches', 0, 0, 0, L - .1, .06, W - .08, { c: 0x4c4234, k: .5 });
      for (const a of [-1, 1]) for (const b of [-1, 1]) boite('peinture', a * (L / 2 - .06), 0, b * (W / 2 - .06), .13, h, .13, { c, v: .8 }); for (const b of [-1, 1]) for (const y of [0, h - .12]) boite('peinture', 0, y, b * (W / 2 - .04), L, .12, .1, { c, v: .8 });
      if (ouvert) { const k = .28; facette('tole', [L / 2 - .1, .06, W / 2 - .06], [-1, 0, 0], [0, 1, 0], L - .2, h - .1, { c, v: .8, k }); facette('tole', [-L / 2 + .1, .06, -W / 2 + .06], [1, 0, 0], [0, 1, 0], L - .2, h - .1, { c, v: .8, k }); facette('tole', [-L / 2 + .06, .06, W / 2 - .1], [0, 0, -1], [0, 1, 0], W - .2, h - .1, { c, k: .2 }); boite('tole', 0, h - .06, 0, L - .2, .02, W - .2, { c, v: .4 }); }
      const po = s => { boite('tole', 0, .08, 0, .05, h - .16, W / 2 - .04, { c, g: 'y' }); for (const z of [-.25, .25]) cyl('acier', .05, .12, z, .018, .018, h - .3, { n: 6, c: 0x8a8a82 }); boite('acier', .07, 1.05, .25, .02, .04, .3, { c: 0x8a8a82 }); };
      if (ouvert) { placer(L / 2, 0, W / 2, -2.1, () => placer(0, 0, -W / 4, 0, () => po(1))); placer(L / 2, 0, -W / 2, 1.75, () => placer(0, 0, W / 4, 0, () => po(-1))); } else for (const s of [-1, 1]) placer(L / 2 - .02, 0, s * W / 4, 0, () => po(s)); });
    if (ouvert) { for (const s of [-1, 1]) col(0, 0, s * (W / 2 - .05), L, h, .12, 'metal'); col(-L / 2 + .05, 0, 0, .1, h, W, 'metal'); col(0, h, 0, L, .12, W, 'metal'); col(0, 0, 0, L, .16, W, 'bois', 10); } else col(0, 0, 0, L, h + .1, W, 'metal'); }
  function benne() { const c = 0x3f5a4a; profil('peinture', [[-1, .15], [1, .15], [1.15, 1.15], [-1.15, 1.15]], 1.2, { c, b: .04, kv: (x, y) => .4 + .6 * lisse(.1, .7, y) }); boite('toile', 0, 1.12, 0, 2, .05, 1.02, { c: 0x14130f }); for (const s of [-1, 1]) galet('toile', s * .5, 1.02, entre(-.2, .2), .7, .42, .6, { c: choix([0x1b1c1b, 0x2f3a44]), e: .8, n: 9, f: (a, b, d) => 1 + .14 * Math.sin(a * 6 + d * 8) }); boite('peinture', 0, 1.15, -.62, 2.3, .05, .9, { c: 0x2f332f, rx: -1.25 }); col(0, 0, 0, 2.2, 1.2, 1.2, 'metal'); if (alea() < .8) butin(0, 1.18, .3); }
  function poubelle() { cyl('peinture', 0, 0, 0, .22, .27, .8, { c: 0x4e5653, n: 14, ao: .5 }); cyl('peinture', .05, .8, 0, .29, .27, .04, { c: 0x434a47, n: 14, rz: .06 }); colCyl(0, 0, 0, .26, .82, 'metal'); }
  function fut(c = 0x3f5563, o = {}) { cyl('peinture', 0, 0, 0, .29, .29, .88, { c, n: 16, ao: .5 }); for (const y of [.28, .58, .85]) cyl('peinture', 0, y, 0, .302, .302, .03, { c, n: 16, v: .85 }); if (!o.sans) colCyl(0, 0, 0, .3, .88, 'metal'); }
  function palette(n = 1) { for (let k = 0; k < n; k++) { const y = k * .14; for (const z of [-.42, 0, .42]) boite('planches', 0, y, z, 1.2, .09, .09, { c: 0x7c6b50 }); for (let i = 0; i < 7; i++) if (alea() > .06) boite('planches', -.54 + i * .18, y + .09, 0, .12, .022, 1, { c: 0x86745a, v: entre(.8, 1.1) }); } col(0, 0, 0, 1.2, n * .14, 1, 'bois'); }
  function bloc_beton(l = 2) { profil('beton', [[-.3, 0], [.3, 0], [.28, .2], [.11, .42], [.08, .85], [-.08, .85], [-.11, .42], [-.28, .2]], l, { b: .03, kv: (x, y) => .5 + .5 * lisse(0, .5, y) }); col(0, 0, 0, .6, .85, l, 'pierre'); }
  function rocher(s, o = {}) { const g = alea() * 90; galet('pierre', 0, -.18 * s, 0, s * entre(1, 1.5), s * entre(.7, 1), s * entre(.9, 1.3), { c: 0x6d6b62, e: .8, n: 12, nv: 8, r: alea() * 6, f: (a, b, c) => .78 + .5 * fbm(a * 1.7 + g, c * 1.7 + b * 1.3, 3, 0, 401), ao: .5 }); if (s > .7) colCyl(0, 0, 0, s * .5, s * .62, 'pierre'); }
  function pompe() { boite('beton', 0, 0, 0, 1.5, .14, 1.5, { c: 0x77736a, b: .02 }); cyl('acier', 0, .14, 0, .13, .1, 1, { c: 0x2f4238, n: 12 }); cyl('acier', 0, 1.14, 0, .14, .06, .16, { c: 0x2f4238, n: 12 }); barre('acier', [0, .86, .08], [0, .8, .4], .035, { c: 0x2f4238, n: 8 }); barre('acier', [0, .8, .4], [0, .68, .43], .035, { c: 0x2f4238, n: 8 }); barre('acier', [0, 1.2, 0], [0, 1.28, -.3], .02, { c: 0x2f4238 }); barre('acier', [0, 1.28, -.3], [.02, .6, -.62], .022, { c: 0x2f4238 }); for (const s of [-1, 1]) { boite('pierre', s * .36, .14, .66, .1, .36, .6, { c: 0x77736a }); boite('pierre', 0, .14, .66 + s * .3, .8, .36, .1, { c: 0x77736a }); } boite('verre', 0, .4, .66, .64, .01, .5, { c: 0x2c3a34 }); boite('beton', 0, .15, .66, .66, .1, .5, { c: 0x37392f }); colCyl(0, 0, 0, .16, 1.3, 'metal'); col(0, 0, .66, .84, .5, .7, 'pierre'); points.puits.push(versMonde(0, .9, .35)); }
  function balle(o = {}) { cyl('foin', 0, .62, -.6, .62, .62, 1.2, { rx: Math.PI / 2, n: 20, nv: 1, v: entre(.85, 1.1) }); col(0, 0, 0, 1.15, 1.2, 1.2, 'terre'); }
  function botte(x, y, z, r = 0) { boite('foin', x, y, z, .95, .38, .46, { r, b: .03, v: entre(.85, 1.15), ao: .7 }); }
  function lierre(l, h, n) { /* plaques de lierre sur un mur, face +z */ for (let i = 0; i < n * 3; i++) { const s = entre(.55, 1.1), x = entre(-l / 2, l / 2), y = Math.pow(alea(), 1.6) * h * (1 - Math.abs(x) / l); carte(x, y + s * .3, entre(.05, .12), s, s, entre(-.35, .35), entre(-.3, .3), alea() < .75 ? 2 : 1, entre(.75, 1.1)); } }
  function carte(x, y, z, l, h, ry, rx, col_, v = 1) { placer(x, y, z, ry, () => { const q = lotDe('feuille'), b = q.p.length / 3, c = [v, v, v]; for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) S(q, (i - .5) * l, (j - .5) * h, 0, 0, .35, .94, (col_ + .02 + i * .96) / 4, .02 + j * .96, c, .55 + .45 * j); q.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }, rx); }
  function panneau(nom, l, h, o = {}) { const H0 = o.y || 1.1; for (const x of l > 1.3 ? [-l * .35, l * .35] : [0]) cyl('acier', x, 0, -.03, .03, .03, H0 + h * .9, { n: 6, c: 0x77797a }); boite('acier', 0, H0, -.008, l + .02, h + .02, .015, { c: 0x6b6d6a }); affiche(nom, 0, H0 + .01, .004, l, h); colCyl(l > 1.3 ? -l * .35 : 0, 0, 0, .05, H0 + h, 'metal'); if (l > 1.3) colCyl(l * .35, 0, 0, .05, H0 + h, 'metal'); }
  function tasTerre(s, mat = 'terre') { const g = alea() * 50; galet(mat, 0, -.4 * s, 0, s * 2.4, s * 1.5, s * 2, { e: 1, n: 14, nv: 8, r: alea() * 6, c: 0x5a4c39, f: (a, b, c) => .75 + .5 * fbm(a * 2 + g, c * 2, 3, 0, 402) }); }
  function tronc(l, r) { cyl('ecorce', 0, r * .8, -l / 2, r, r * .65, l, { rx: Math.PI / 2, n: 9, nv: 3 }); for (let i = 0; i < 5; i++) { const z = entre(-l * .1, l * .45), a = entre(-1.2, 1.2); barre('ecorce', [0, r, z], [Math.sin(a) * 1.4, r + Math.cos(a) * 1.3, z + .7], r * .22, { r1: r * .06 }); } for (let i = 0; i < 9; i++) carte(entre(-.9, .9), entre(.6, 1.4), l * entre(.15, .5), 1.4, 1.3, alea() * 6, entre(-.6, .6), 1, .8); col(0, 0, 0, r * 2, r * 1.9, l, 'bois'); }

  /* ================= 7. BÂTIMENTS ================= */
  const EP = .3, SOL = .12, emprises = [];
  /* lumière indirecte intérieure : somme des ouvertures visibles depuis le point (cloisons opaques) */
  function eclairage(jours, segs, base) {
    return (x, y, z, nx, ny, nz) => {
      let E = base;
      for (const j of jours) {
        const dx = j.x - x, dy = j.y - y, dz = j.z - z, d2 = dx * dx + dy * dy + dz * dz, i = 1 / Math.sqrt(d2 + 1e-6), co = -(dx * j.nx + dz * j.nz) * i; if (co <= 0) continue;
        let v = j.a * co * (.3 + .7 * Math.max(0, (dx * nx + dy * ny + dz * nz) * i)) / (d2 + 1.1) * 1.6; if (v < .003) continue;
        for (const s of segs) { const a = (s[2] - s[0]) * (z - s[1]) - (s[3] - s[1]) * (x - s[0]), b = (s[2] - s[0]) * (j.z - s[1]) - (s[3] - s[1]) * (j.x - s[0]); if (a * b >= 0) continue; const c = dx * (s[1] - z) - dz * (s[0] - x), d = dx * (s[3] - z) - dz * (s[2] - x); if (c * d < 0) { v *= .1; break; } }
        E += v;
      }
      return E > 1 ? 1 : E;
    };
  }
  const COTES = { av: (X, Z) => ({ O: [-X, Z], D: [1, 0], l: 2 * X, t: p => p + X, y: 0 }), dr: (X, Z) => ({ O: [X, Z], D: [0, -1], l: 2 * Z, t: p => Z - p, y: Math.PI / 2 }), ar: (X, Z) => ({ O: [X, -Z], D: [-1, 0], l: 2 * X, t: p => X - p, y: Math.PI }), ga: (X, Z) => ({ O: [-X, -Z], D: [0, 1], l: 2 * Z, t: p => p + Z, y: -Math.PI / 2 }) };

  function volet(l, h, c) { boite('planches', 0, 0, .02, l, h, .035, { c, b: .008, g: 'y' }); for (const y of [.16, .78]) boite('planches', 0, h * y, .042, l - .04, .09, .018, { c, v: .88 }); placer(0, h * .5, .042, 0, () => boite('planches', 0, -h * .33, 0, .08, h * .66, .016, { c, v: .88, g: 'y' }), 0, Math.atan2(l * .8, h * .6)); }
  function volets(l, h, c, etat) {
    for (const s of [-1, 1]) { const k = etat || (alea() < .16 ? 'ferme' : alea() < .1 ? 'absent' : 'ouvert'); if (k === 'absent') continue;
      if (k === 'ferme') placer(s * l / 4, 0, -.03, 0, () => volet(l / 2 - .01, h, c)); else { const p = alea() < .14; placer(s * (l * .75 + .03), p ? -.05 : 0, .012, s * (alea() < .3 ? -entre(.15, .5) : 0), () => volet(l / 2, h, c), 0, p ? s * -.07 : 0); } }
  }
  /* repère : bas et milieu de l'ouverture, au nu extérieur, z vers dehors */
  function fenetre(l, h, o) {
    const e = o.e || EP, z = -e * .55, c = o.bois || 0xa19d8f, k = alea(), etat = o.etat || (k < .5 ? 'ok' : k < .78 ? 'cassee' : 'planches');
    for (const s of [-1, 1]) { boite('planches', s * (l / 2 - .03), 0, z, .06, h, .07, { c, g: 'y' }); boite('planches', 0, s > 0 ? h - .06 : 0, z, l, .06, .07, { c, g: 'x' }); } if (l > .7) boite('planches', 0, 0, z, .055, h, .06, { c, g: 'y' }); if (h > .9) boite('planches', 0, h * .62, z, l, .035, .05, { c, g: 'x' });
    if (o.grille) for (let i = 1; i < l / .13; i++) barre('acier', [-l / 2 + i * .13, 0, -.05], [-l / 2 + i * .13, h, -.05], .011, { c: 0x2c2f2f, n: 5 });
    if (etat !== 'sans') for (const s of l > .7 ? [-1, 1] : [0]) for (const [y0, y1] of h > .9 ? [[.05, .62], [.62, .96]] : [[.05, .95]]) {
      if (etat === 'cassee' && alea() < .72) { const w = l > .7 ? l / 2 : l, a = lotDe('verre'); for (let i = 0; i < 4; i++) { const b = a.p.length / 3, cx = s * l / 4 + (i % 2 ? 1 : -1) * w * .42, cy = h * (i < 2 ? y0 : y1), q = i < 2 ? 1 : -1, r = i % 2 ? -1 : 1; [[0, 0], [r * w * entre(.2, .7), 0], [0, q * h * entre(.08, .3)]].forEach(p => S(a, cx + p[0], cy + p[1], z, 0, 0, 1, p[0], p[1], BLANC, 1)); a.i.push(b, b + 1, b + 2); } continue; }
      facette('verre', [s * l / 4 - (l > .7 ? l / 4 : l / 2) + .03, h * y0, z], [1, 0, 0], [0, 1, 0], (l > .7 ? l / 2 : l) - .06, h * (y1 - y0), {}); }
    if (etat === 'planches') { for (let i = 0; i < Math.ceil(h / .27); i++) if (alea() < .86) boite('planches', entre(-.04, .04), .04 + i * .27, .012, l + entre(.1, .3), .17, .025, { c: 0x7d6a4f, v: entre(.75, 1.15), rz: entre(-.09, .09) }); }
    if (!o.brut) { boite('beton', 0, -.09, -.02, l + .26, .09, e * .5 + .22, { c: 0x8f8979, b: .012 }); boite(o.linteau || 'beton', 0, h, .008, l + .36, .2, .05, { c: 0x8a8474, b: .012 }); }
    if (o.volets) volets(l, h, o.volets, o.vEtat);
    if (o.rideau && alea() < .6) { const r = choix([0x8d846f, 0x6e5a4c, 0x74806f]); for (const s of [-1, 1]) if (alea() < .75) { const P = [], I = [], n = 8, w = l * entre(.18, .5); for (let i = 0; i <= n; i++) for (const y of [-.12, h + .12]) P.push(s * (l / 2 + .1 - w * i / n), y, -e - .06 + (i % 2) * .05); for (let i = 0; i < n; i++) { const a = i * 2; I.push(a, a + 2, a + 3, a, a + 3, a + 1); } facettes('toile', P, I, { c: r, pli: 70 }); } barre('acier', [-l / 2 - .2, h + .13, -e - .05], [l / 2 + .2, h + .13, -e - .05], .012, { c: 0x5a5040 }); }
    col(0, 0, z, l, h, .06, etat === 'planches' ? 'bois' : 'verre', etat === 'planches' ? 7 : etat === 'cassee' || etat === 'sans' ? 1 : 3);
  }
  function vantail(l, h, c, vitre) { boite('planches', l / 2, 0, 0, l, h, .045, { c, b: .008, g: 'y' }); for (const s of [-1, 1]) { boite('planches', l / 2, .15, s * .026, l * .66, h * .32, .012, { c, v: .84, b: .005, g: 'y' }); if (vitre) { boite('toile', l / 2, h * .52, s * .023, l * .62, h * .38, .006, { c: 0x141614 }); boite('verre', l / 2, h * .52, s * .027, l * .62, h * .38, .004); } else boite('planches', l / 2, h * .54, s * .026, l * .66, h * .38, .012, { c, v: .84, b: .005, g: 'y' }); barre('acier', [l - .1, h * .48, s * .02], [l - .1, h * .48, s * .07], .012, { c: 0x86713f }); barre('acier', [l - .1, h * .48, s * .07], [l - .21, h * .48, s * .07], .01, { c: 0x86713f }); } }
  function porte(l, h, o) {
    const e = o.e || EP, cd = o.cadre || 0x7f7462; for (const s of [-1, 1]) boite('planches', s * (l / 2 - .03), 0, -e / 2, .07, h, e + .05, { c: cd, g: 'y' }); boite('planches', 0, h - .06, -e / 2, l, .07, e + .05, { c: cd, g: 'x' });
    const c = o.c || choix(BOIS), k = o.etat || (alea() < .72 ? 'ouverte' : alea() < .5 ? 'absente' : 'tombee'), s = o.sens || (alea() < .5 ? 1 : -1), w = l - .13;
    if (k === 'ouverte') placer(-s * (l / 2 - .06), .02, -e + .02, s > 0 ? entre(1.45, 1.9) : Math.PI - entre(1.45, 1.9), () => { vantail(w, h - .09, c, o.vitre); col(w / 2, 0, 0, w, h - .1, .06, 'bois', 6); });
    else if (k === 'tombee') placer(-w / 2, .03, -e - .4, 0, () => vantail(w, h - .09, c, o.vitre), -Math.PI / 2 + .02);
  }
  function pose(t, o, e) { /* remplit une ouverture */
    if (t.t === 'porte') porte(t.l, t.h, Object.assign({ e }, t)); else if (t.t === 'libre') { for (const s of [-1, 1]) boite('planches', s * (t.l / 2 - .02), 0, -e / 2, .05, t.h, e + .04, { c: 0x7f7462, g: 'y' }); boite('planches', 0, t.h - .04, -e / 2, t.l, .05, e + .04, { c: 0x7f7462 }); }
    else if (t.t === 'vitrine') { const n = Math.max(1, Math.round(t.l / 1.5)), w = t.l / n; for (let i = 0; i <= n; i++) boite('acier', -t.l / 2 + i * w, 0, -e / 2, .06, t.h, .09, { c: 0x6d716c }); for (const y of [0, t.h - .06]) boite('acier', 0, y, -e / 2, t.l, .06, .09, { c: 0x6d716c }); for (let i = 0; i < n; i++) { const x = -t.l / 2 + (i + .5) * w, k = alea(); if (k < .45) { facette('verre', [x - w / 2, 0, -e / 2], [1, 0, 0], [0, 1, 0], w, t.h, {}); col(x, 0, -e / 2, w, t.h, .05, 'verre', 3); } else if (k < .72) { for (let j = 0; j < t.h / .3; j++) boite('planches', x, .05 + j * .3, .02, w + .06, .2, .025, { c: 0x7d6a4f, v: entre(.75, 1.15), rz: entre(-.05, .05) }); col(x, 0, -e / 2, w, t.h, .08, 'bois', 7); } else { facette('verre', [x - w / 2, 0, -e / 2], [1, 0, 0], [0, 1, 0], w, t.h * entre(.12, .3), {}); col(x, 0, -e / 2, w, t.h, .05, 'verre', 1); } } }
    else if (t.t === 'vitrail') { for (const s of [-1, 1]) affiche('vitrail', 0, 0, -e / 2 + s * .02, t.l, t.h, { r: s < 0 ? Math.PI : 0, v: s < 0 ? 1.8 : 1 }); for (const y of [.33, .66]) boite('acier', 0, t.h * y, -e / 2, t.l, .03, .06, { c: 0x26262a }); boite('beton', 0, -.1, -e / 4, t.l + .2, .1, e * .7, { c: 0x8f8979, b: .02 }); col(0, 0, -e / 2, t.l, t.h, .08, 'verre', 7); }
    else if (t.t !== 'vide') fenetre(t.l, t.h, Object.assign({ e }, t));
  }
  /* pan de mur percé : O origine, D direction, normale extérieure (-Dz, Dx) */
  function mur(O, D, len, H, e, trous, ext, int, hi, lumi) {
    const N = [-D[1], D[0]], n3 = [N[0], 0, N[1]], T = trous.slice().sort((a, b) => a.s - b.s), lac = Math.atan2(-D[1], D[0]), u0 = alea() * 9;
    const pan = (a, b, y0, y1, dehors) => {
      if (b - a < .01 || y1 - y0 < .01) return; const M = dehors ? ext : int, d = dehors ? 0 : -e, g = lum;
      lum = dehors ? null : lumi; const u = dehors ? [D[0], 0, D[1]] : [-D[0], 0, -D[1]], q = dehors ? a : b, y00 = Math.max(0, y0);
      facette(M.mat, [O[0] + D[0] * q + N[0] * d, y0, O[1] + D[1] * q + N[1] * d], u, [0, 1, 0], b - a, y1 - y0, { c: M.c, v: dehors && M.mat !== 'planches' ? .8 : 1, u0: u0 + a, v0: y0, sub: dehors ? 1.7 : 1.1, niv: [.3, .8, 1.5, 2.3, 3.4, 5, 7].map(v => v - y0),
        kf: dehors ? (s, v) => (.5 + .5 * lisse(-.1, .7, y0 + v)) * (1 - .35 * lisse(H - .7, H, y0 + v)) : (s, v) => .72 + .28 * lisse(0, .5, y0 + v - SOL),
        cf: dehors ? (s, v) => mix(.5, 1, lisse(-.1, .5 + 1.1 * bruit((s + a) * .8 + u0, 2, 0, 71), y0 + v)) * (.88 + .24 * bruit((s + a) * .5 + u0, (y0 + v) * .5, 0, 72)) : (s, v) => mix(.66, 1, lisse(0, .55, y0 + v - SOL)) });
      lum = g;
    };
    const bloc3 = (a, b, y0, y1) => { if (b - a < .01 || y1 - y0 < .01) return; const c = (a + b) / 2; placer(O[0] + D[0] * c - N[0] * e / 2, y0, O[1] + D[1] * c - N[1] * e / 2, lac, () => col(0, 0, 0, b - a, y1 - y0, e, ext.mat === 'planches' ? 'bois' : ext.mat === 'tole' ? 'metal' : 'pierre', 7)); };
    let s = 0;
    for (const t of T) {
      const a = t.s - t.l / 2, b = t.s + t.l / 2, y0 = t.b, y1 = t.b + t.h;
      pan(s, a, -.25, H, true); pan(Math.max(s, .001), a, SOL, hi, false); bloc3(s, a, -.25, H);
      pan(a, b, -.25, t.b <= SOL ? SOL : y0, true); if (t.b > SOL) { pan(a, b, SOL, y0, false); bloc3(a, b, -.25, y0); } pan(a, b, y1, H, true); pan(a, b, y1, hi, false); bloc3(a, b, y1, H);
      /* tableaux */
      const E = Object.assign({}, ext, { v: .95 }), Q = (sv, d) => [O[0] + D[0] * sv + N[0] * d, O[1] + D[1] * sv + N[1] * d], g = lum; lum = null;
      const A = Q(a, 0), B = Q(b, -e), o2 = { c: E.c, k: .62, sub: 3 }; const yb = Math.max(y0, SOL);
      facette(E.mat, [A[0], yb, A[1]], [-N[0], 0, -N[1]], [0, 1, 0], e, y1 - yb, Object.assign({ v: .9 }, o2)); facette(E.mat, [B[0], yb, B[1]], n3, [0, 1, 0], e, y1 - yb, Object.assign({ v: .9 }, o2));
      const C2 = Q(a, 0); facette(E.mat, [C2[0], yb, C2[1]], [D[0], 0, D[1]], [-N[0], 0, -N[1]], b - a, e, o2); const D2 = Q(a, -e); facette(E.mat, [D2[0], y1, D2[1]], [D[0], 0, D[1]], n3, b - a, e, { c: E.c, k: .35, sub: 3 });
      lum = g; const mi = Q(t.s, 0); placer(mi[0], t.b <= SOL ? SOL : y0, mi[1], lac, () => { const k = lum; lum = t.t === 'porte' || t.t === 'libre' ? () => .5 : null; pose(t.b <= SOL ? Object.assign({}, t, { h: t.h - SOL + t.b }) : t, {}, e); lum = k; });
      s = b;
    }
    pan(s, len, -.25, H, true); pan(s, len, SOL, hi, false); bloc3(s, len, -.25, H);
  }
  /* toit à deux pans, faîtage selon x, un peu affaissé */
  function toit(L, P, h, pente, deb, mat, c, pig, o = {}) {
    const X = L / 2 + deb, Z = P / 2 + deb, H0 = h + P / 2 * pente, y0 = h - deb * pente, lp = Math.hypot(Z, H0 - y0), ny = Z / lp, nz = (H0 - y0) / lp, nu = Math.ceil(2 * X / 1.1), nv = 5, E = ech(mat), g = alea() * 90, af = o.af === undefined ? .13 : o.af, u0 = alea() * 5;
    const c0 = teinte(mat, c), ep = .1;
    for (const s of [-1, 1]) for (const face of [1, 0]) {
      const l = lotDe(face ? mat : 'planches'), b = l.p.length / 3, cc = face ? c0 : teinte('planches', 0x5a4a38);
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, x = -X + 2 * X * u, z = s * Z * (1 - v), y = mix(y0, H0, v) - af * Math.sin(Math.PI * u) * (.4 + .6 * v) + (bruit(u * 5 + g, v * 3 + s, 0, 88) - .5) * af * .6 + (face ? ep : 0), k = .72 + .5 * fbm(x * .5 + g, v * 2 + s * 3, 3, 0, 89); S(l, x, y, z, 0, face ? ny : -ny, face ? s * nz : -s * nz, (x * s + u0) / E, v * lp / E, face ? [cc[0] * k, cc[1] * k, cc[2] * k] : cc, face ? 1 : o.dedans ? (lum ? 1 : .22) : .4); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i, d = a + nu + 1; (s > 0) === !!face ? l.i.push(a, a + 1, d + 1, a, d + 1, d) : l.i.push(a, d + 1, a + 1, a, d, d + 1); }
    }
    for (const s of [-1, 1]) { boite('planches', 0, y0 - .06, s * (Z - .01), 2 * X, .18, .03, { c: o.rive || 0x5c4c3a }); for (const a of [-1, 1]) barre('planches', [a * X, y0 + .04, s * Z], [a * X, H0 + .04, 0], .09, { c: o.rive || 0x5c4c3a, n: 4 });
      if (o.zinc !== 0) { cyl('acier', -X, y0 + .02, s * (Z + .07), .075, .075, 2 * X, { rz: -Math.PI / 2, n: 8, c: 0x6f7472, nu: 1, double: 1 }); } }
    if (o.faitiere !== 0) for (let i = 0; i < Math.ceil(2 * X / .42); i++) { const x = -X + .21 + i * .42, u = (x + X) / (2 * X); cyl(mat, x - .22, H0 + ep - .04 - af * Math.sin(Math.PI * u) + .02 * alea(), 0, .125, .14, .46, { rz: -Math.PI / 2, n: 8, nu: 1, c, v: entre(.8, 1.2) }); }
    if (pig) for (const s of [-1, 1]) { const x = s * (L / 2), P0 = [], I = [], n = 6; for (let i = 0; i <= n; i++) { const t = i / n, z = -P / 2 + P * t, y = h + (P / 2 - Math.abs(z)) * pente + .02; P0.push(x, h - .01, z, x, y, z); } for (let i = 0; i < n; i++) { const a = i * 2; s > 0 ? I.push(a, a + 1, a + 3, a, a + 3, a + 2) : I.push(a, a + 3, a + 1, a, a + 2, a + 3); } facettes(pig.mat, P0, I, { c: pig.c, kv: (a, y) => 1 - .3 * lisse(H0 - .8, H0, y), double: o.dedans ? 1 : 0 }); }
    const Y = versMonde(0, 0, 0).y, q = 1 / Math.hypot(1, pente); col(0, h - .05, 0, L + 2 * deb, H0 - h + .15, 2 * Z, mat === 'tole' ? 'metal' : 'pierre', 6, { pl: [[0, q, pente * q, (H0 + ep + Y) * q], [0, q, -pente * q, (H0 + ep + Y) * q]] });
    return H0;
  }
  function toitPlat(L, P, h, c = 0x6e6b63) { boite('beton', 0, h, 0, L + .1, .22, P + .1, { c, ao: .8 }); for (const s of [-1, 1]) { boite('beton', 0, h + .22, s * P / 2, L + .16, .32, .22, { c: 0x807b70, b: .02 }); boite('beton', s * L / 2, h + .22, 0, .22, .32, P - .2, { c: 0x807b70, b: .02 }); } boite('tole', L * .22, h + .22, -P * .15, 1.1, .7, .8, { c: 0x70746f }); cyl('acier', -L * .3, h + .22, P * .1, .1, .1, .7, { n: 8 }); col(0, h, 0, L + .1, .5, P + .1, 'pierre'); }
  function cheminee(x, y, z, h, c) { boite(c ? 'enduit' : 'pierre', x, y, z, .62, h, .5, { c: c || 0x7b6a58, ao: .7 }); boite('beton', x, y + h, z, .76, .08, .64, { c: 0x77736a, b: .02 }); for (const s of [-1, 1]) cyl('tuiles', x + s * .15, y + h + .08, z, .1, .08, .3, { n: 8, c: 0x8a4f38 }); }

  /* coque complète : murs percés, cloisons, sols, plafond ; appelle ensuite o.dedans() avec l'éclairage intérieur actif */
  function batiment(o) {
    const { L, P, h } = o, hp = o.hp === undefined ? 2.6 : o.hp, X = L / 2, Z = P / 2, e = o.e || EP, hi = hp ? hp + SOL : h, jours = [], segs = [], murs = [];
    const jour = (x, y, z, nx, nz, a) => { const p = versMonde(x, y, z), q = m.elements; jours.push({ x: p.x, y: p.y, z: p.z, nx: q[0] * nx + q[8] * nz, nz: q[2] * nx + q[10] * nz, a }); };
    for (const k in COTES) {
      const C = COTES[k](X, Z), T = (o[k] || []).map(t => Object.assign({ b: t.t === 'porte' || t.t === 'libre' || t.t === 'vide' ? 0 : .95, h: t.t === 'porte' || t.t === 'libre' ? 2.22 : 1.25, l: 1.1 }, t, { s: C.t(t.p) }));
      for (const t of T) { const x = C.O[0] + C.D[0] * t.s, z = C.O[1] + C.D[1] * t.s; if (t.t === 'fen' && !t.etat && alea() < .2) t.etat = 'planches'; jour(x, t.b + t.h * .55, z, C.D[1], -C.D[0], t.l * t.h * (t.etat === 'planches' ? .3 : t.vEtat === 'ferme' ? .1 : 1)); }
      murs.push([C, T]);
    }
    const cl = (o.cloisons || []).map(c => {
      const V = c.x !== undefined, len = c.b - c.a, T = (c.trous || []).map(t => Object.assign({ b: 0, l: 1.4, h: 2.18, t: 'porte' }, t, { s: V ? c.b - t.p : t.p - c.a }));
      const O = V ? [c.x + .06, c.b] : [c.a, c.z + .06], D = V ? [0, -1] : [1, 0]; let a = 0;
      const seg = (p, q) => { if (q - p < .05) return; const A = versMonde(O[0] + D[0] * p, 0, O[1] + D[1] * p), B = versMonde(O[0] + D[0] * q, 0, O[1] + D[1] * q); segs.push([A.x, A.z, B.x, B.z]); };
      for (const t of T.slice().sort((u, v) => u.s - v.s)) { seg(a, t.s - t.l / 2); a = t.s + t.l / 2; } seg(a, len); return [O, D, len, T, c];
    });
    const li = eclairage(jours, segs, o.base || Math.min(.3, .15 + jours.reduce((s, j) => s + j.a, 0) / (L * P) * .5)), M = o.int || { mat: 'platre', c: 0x9c9684 };
    for (const [C, T] of murs) mur(C.O, C.D, C.l, h, e, T, o.ext, M, hi, li);
    for (const [O, D, len, T, c] of cl) { const N = [-D[1], D[0]], g = lum; const A = c.int || M; lum = li; mur2(O, D, len, hi, .12, T, A, c.int2 || A, li); lum = g; }
    const g = lum; lum = li;
    for (const s of o.sols || [{ mat: 'planches', c: 0x7a634a }]) { const x0 = s.x0 === undefined ? -X + .02 : s.x0, x1 = s.x1 === undefined ? X - .02 : s.x1, z0 = s.z0 === undefined ? -Z + .02 : s.z0, z1 = s.z1 === undefined ? Z - .02 : s.z1; facette(s.mat, [x0, SOL + (s.dy || 0), z1], [1, 0, 0], [0, 0, -1], x1 - x0, z1 - z0, { c: s.c, sub: .9, cf: (u, v) => .7 + .5 * fbm(u * .7 + x0, v * .7, 3, 0, 73) }); }
    if (hp) facette(o.plaf ? o.plaf.mat : 'platre', [-X, hi, -Z], [1, 0, 0], [0, 0, 1], L, P, { c: o.plaf ? o.plaf.c : 0x9a9587, sub: 1.1, k: .85 });
    col(0, -.4, 0, L, .4 + SOL, P, o.sols && o.sols[0].mat !== 'planches' ? 'pierre' : 'bois', 10); if (hp) col(0, hi, 0, L - .1, .2, P - .1, 'bois', 7);
    placer(0, SOL, 0, 0, () => enCouche('i', () => { if (o.dedans) o.dedans(); }));
    lum = g; { const p = versMonde(0, 0, 0), q = m.elements; emprises.push({ x: p.x, z: p.z, hx: X, hz: Z, c: q[0], s: -q[2], nom: o.nom }); }
  }
  /* cloison : mur dont les deux faces sont intérieures */
  function mur2(O, D, len, H, e, trous, A, B, li) {
    const N = [-D[1], D[0]], lac = Math.atan2(-D[1], D[0]), u0 = alea() * 9; lum = li;
    const pan = (a, b, y0, y1) => { if (b - a < .01 || y1 - y0 < .01) return; const o = M => ({ c: M.c, u0: u0 + a, v0: y0, sub: 1.1, niv: [.3, .8, 1.5, 2.2].map(v => v - y0), kf: (s, v) => .72 + .28 * lisse(0, .5, y0 + v - SOL), cf: (s, v) => mix(.66, 1, lisse(0, .55, y0 + v - SOL)) });
      facette(A.mat, [O[0] + D[0] * a, y0, O[1] + D[1] * a], [D[0], 0, D[1]], [0, 1, 0], b - a, y1 - y0, o(A)); facette(B.mat, [O[0] + D[0] * b - N[0] * e, y0, O[1] + D[1] * b - N[1] * e], [-D[0], 0, -D[1]], [0, 1, 0], b - a, y1 - y0, o(B));
      const c = (a + b) / 2; placer(O[0] + D[0] * c - N[0] * e / 2, y0, O[1] + D[1] * c - N[1] * e / 2, lac, () => col(0, 0, 0, b - a, y1 - y0, e, 'pierre', 7)); };
    let s = 0; for (const t of trous.slice().sort((a, b) => a.s - b.s)) { const a = t.s - t.l / 2, b = t.s + t.l / 2; pan(s, a, SOL, H); if (t.b > 0) pan(a, b, SOL, t.b); pan(a, b, t.b + t.h, H); placer(O[0] + D[0] * t.s, t.b || SOL, O[1] + D[1] * t.s, lac, () => { if (t.t === 'barreaux') { for (let i = 0; i <= t.l / .13; i++) barre('acier', [-t.l / 2 + i * .13, 0, -e / 2], [-t.l / 2 + i * .13, t.h, -e / 2], .014, { c: 0x34383a, n: 6 }); col(0, 0, -e / 2, t.l, t.h, .06, 'metal', 3); } else pose(t.b ? t : Object.assign({}, t, { h: t.h - SOL }), {}, e); }); s = b; } pan(s, len, SOL, H);
  }

  /* ---------- maisons ---------- */
  const INTER = [{ mat: 'papier', c: 0x8f8468 }, { mat: 'papier', c: 0x7d8a7c }, { mat: 'platre', c: 0xa39c88 }, { mat: 'platre', c: 0x8d9488 }, { mat: 'papier', c: 0x93756a }];
  function maison(o) {
    const L = o.L || 10.4, P = o.P || 8.2, k = o.m || 1, h = o.etage ? 5.5 : 3.05, X = L / 2 - EP, Z = P / 2 - EP, v = o.volet, ext = { mat: o.mur || 'enduit', c: o.c }, plan = o.plan || 'A';
    const f = (p, l = 1.1, h = 1.3, plus) => Object.assign({ t: 'fen', p: k * p, l, h, volets: v, rideau: 1 }, plus), PL = (x, z, r, fn) => placer(k * x, 0, z, k * r, fn), pa = choix(INTER), pb = choix(INTER);
    const B = { L, P, h, ext, int: pa, nom: 'maison', sols: [{ mat: 'planches', c: choix([0x7a634a, 0x6b523b, 0x83705a]) }] };
    if (plan === 'A') {
      const px = L * .09, wx = X - px; B.av = [{ t: 'porte', p: k * -L * .13, c: o.porte || v, etat: o.porteEtat, l: 1.4, vitre: alea() < .5 }, f(-L * .355), f(L * .3)]; B.ar = [f(-L * .3, 1.2, 1.05, { b: 1.12 }), f(L * .3, .8, .8, { b: 1.3, volets: 0 })]; B.ga = k > 0 ? [f(0).p !== undefined && Object.assign(f(0), { p: .9 })] : []; B.dr = k > 0 ? [] : [Object.assign(f(0), { p: .9 })];
      B.cloisons = [{ x: k * px, a: -Z, b: Z, trous: [{ p: Z - 1.15 }, { p: -Z + 1.25 }], int: pa, int2: pb }, { z: 0, a: k > 0 ? px : -X, b: k > 0 ? X : -px, int: pb }];
      const bx = k > 0 ? [px, X] : [-X, -px]; B.sols.push({ mat: 'carrelage', c: 0x86806f, x0: bx[0], x1: bx[1], z0: -Z, z1: 0, dy: .004 });
      B.dedans = () => {
        PL(-L * .3, -Z + .33, 0, () => F.cuisine(2.4)); PL(-L * .3 + 1.62, -Z + .34, 0, () => F.frigo()); PL(-L * .25, -.55, entre(-.12, .12), () => F.table()); PL(-X + .48, 1.9, Math.PI / 2, () => F.canape(1.8)); PL(-X + 1.55, 1.9, Math.PI / 2 + .05, () => F.basse()); PL(px - .32, .35, -Math.PI / 2, () => F.tele()); PL(-X + .18, -.75, Math.PI / 2, () => F.etagere(1, 1.9)); PL(-X + 1.6, 1.9, .06, () => F.tapis()); placer(k * (-X + .015), 1.45, 1.9, k * Math.PI / 2, () => F.cadre());
        PL(-1.6, 1, 0, () => F.detritus(9, 1.5));
        PL(X - .78, Z - 1.1, Math.PI, () => F.lit()); PL(X - 1.75, Z - .25, Math.PI, () => F.chevet()); PL(X - .34, .75, -Math.PI / 2, () => F.armoire()); if (wx > 3.3) PL(px + 1.35, .3, 0, () => F.commode());
        PL(X - .42, -Z + .95, 0, () => F.baignoire()); PL(X - .4, -.45, -Math.PI / 2, () => F.wc()); PL(px + wx * .45, -.32, Math.PI, () => F.lavabo()); if (alea() < .8) PL(px + wx * .42, -Z + .2, 0, () => F.etagere(.8, 1.5, 'produits', 'medical')); PL(px + 1.4, -1.6, 0, () => F.detritus(5, .8));
      };
    } else {
      const pz = -.35, px = L * .04; B.av = [{ t: 'porte', p: k * L * .1, c: o.porte || v, etat: o.porteEtat, l: 1.4, vitre: alea() < .5 }, f(-L * .28, 1.3), f(L * .36)]; B.ar = [f(-L * .28, 1.1, 1.05, { b: 1.12 }), f(L * .28)]; B.ga = [Object.assign(f(0), { p: Z * .5 })]; B.dr = alea() < .5 ? [Object.assign(f(0), { p: Z * .5 })] : [];
      B.cloisons = [{ z: pz, a: -X, b: X, trous: [{ p: k * (px - 1.5) }, { p: k * (px + 1.6) }], int: pa, int2: pb }, { x: k * px, a: -Z, b: pz, int: pb }]; const bx = k > 0 ? [-X, px] : [-px, X]; B.sols.push({ mat: 'carrelage', c: 0x8c7c64, x0: bx[0], x1: bx[1], z0: -Z, z1: pz, dy: .004 });
      B.dedans = () => {
        PL(-X + 1.35, 1.75, .08, () => F.table(1.7, .9)); PL(-X + .24, pz + .85, Math.PI / 2, () => F.etagere(1, 1.8)); PL(X - .48, 1.45, -Math.PI / 2, () => F.canape(2)); PL(X - 1.6, 1.45, -Math.PI / 2, () => F.basse()); PL(X - 1.7, 1.4, .05, () => F.tapis(2.3, 1.7)); PL(.5, pz + .3, 0, () => F.poele()); PL(X - .75, pz + .32, 0, () => F.commode()); PL(-X + 2.9, Z - .42, Math.PI, () => F.fauteuil()); placer(k * (X - .6), 1.45, pz + .02, 0, () => F.cadre()); PL(1.2, 1.2, 0, () => F.detritus(9, 1.4));
        PL(-X + 1.5, -Z + .33, 0, () => F.cuisine(2.4)); PL(-X + .36, pz - 1.1, Math.PI / 2, () => F.frigo()); PL(px - .3, -Z + 1.1, -Math.PI / 2, () => F.etagere(1, 1.7, 'produits', 'cuisine'));
        PL(X - .78, -Z + 1.1, 0, () => F.lit()); PL(X - 1.72, -Z + .25, 0, () => F.chevet()); PL(px + .42, -Z + .95, Math.PI / 2, () => F.armoire()); PL(X - .6, pz - .3, Math.PI, () => F.commode()); PL(px + 1.6, -1.8, 0, () => F.detritus(4, .7));
      };
    }
    B.ga = (B.ga || []).filter(Boolean); batiment(B);
    /* façade : étage, seuil, faux jour, chaînes d'angle, descente */
    const Xo = L / 2, Zo = P / 2; if (o.etage) for (const [z, r] of [[Zo, 0], [-Zo, Math.PI]]) for (const p of [-.33, .02, .34]) placer(p * L, 3.55, z, r, () => { if (alea() < .12) return; boite('toile', 0, 0, .004, 1.02, 1.3, .012, { c: 0x121311 }); placer(0, 0, .16, 0, () => fenetre(1.02, 1.3, { volets: 0, etat: alea() < .7 ? 'ok' : 'cassee', brut: 1 })); placer(0, 0, .02, 0, () => { boite('beton', 0, -.09, .06, 1.3, .09, .18, { c: 0x8f8979, b: .012 }); boite('beton', 0, 1.3, .008, 1.4, .2, .05, { c: 0x8a8474, b: .012 }); if (v) volets(1.02, 1.3, v); }); });
    if (ext.mat === 'enduit') for (const a of [-1, 1]) for (const b of [-1, 1]) for (let i = 0; i < h / .34 - .3; i++) boite('pierre', a * (Xo - (i % 2 ? .12 : .2) + .03), i * .34, b * (Zo - (i % 2 ? .2 : .12) + .03), i % 2 ? .26 : .42, .32, i % 2 ? .42 : .26, { c: 0x877d69, v: entre(.85, 1.1), b: .015 }); else boite('beton', 0, -.1, 0, L + .06, .25, P + .06, { c: 0x6b665a, f: 'hb' });
    const pt = (B.av[0].p); boite('beton', pt, 0, Zo + .28, 1.9, .1, .6, { c: 0x7b766a, b: .02 }); col(pt, -.2, Zo + .28, 1.9, .3, .6, 'pierre', 10); if (o.auvent) { boite('planches', pt, 2.42, Zo + .5, 2.1, .06, 1, { c: 0x5c4c3a, rx: .28 }); boite('tuiles', pt, 2.5, Zo + .52, 2.2, .05, 1.05, { c: o.toitC, rx: .28 }); for (const s of [-1, 1]) barre('planches', [pt + s * .9, 1.7, Zo], [pt + s * .9, 2.36, Zo + .8], .04, { c: 0x5c4c3a, n: 4 }); }
    const pente = o.pente || .78, H0 = toit(L, P, h, pente, .42, 'tuiles', o.toitC, ext); cheminee(k * L * .3, h + P * .2 * pente, -P * .12, H0 - h - P * .2 * pente + .9, alea() < .4 ? 0xa89a84 : 0);
    for (const s of [-1, 1]) barre('acier', [s * (Xo + .06), .2, Zo + .08], [s * (Xo + .06), h - .35, Zo + .08], .04, { c: 0x6f7472, n: 7 }); placer(k * (Xo + .01), 0, 0, k * Math.PI / 2, () => { if (o.lierre) lierre(P * .8, h, o.lierre * 22); });
    if (alea() < .5) placer(-k * Xo, h - .8, -Zo * .5, 0, () => { barre('acier', [0, 0, 0], [-k * .3, .1, 0], .015, { c: 0x4a4a46 }); cyl('acier', -k * .3, .1, 0, .3, .3, .02, { c: 0x8a8a82, rz: k * 1.2, n: 14 }); });
  }

  /* ---------- bâtiments particuliers ---------- */
  function eglise() {
    const L = 10, P = 22, h = 6.4, ext = { mat: 'pierre', c: 0x8d8573 }, vi = p => ({ t: 'vitrail', p, l: 1.15, b: 2, h: 3 });
    batiment({ L, P, h, hp: 0, e: .55, nom: 'eglise', ext, int: { mat: 'platre', c: 0x9a927e }, base: .2, sols: [{ mat: 'carrelage', c: 0x7b7668 }],
      av: [{ t: 'porte', p: 0, l: 2, h: 3.1, c: 0x4a3222, etat: 'ouverte' }], dr: [-7, -2.4, 2.2, 6.8].map(vi), ga: [-7, -2.4, 2.2].map(vi), ar: [{ t: 'porte', p: -3.4, l: 1.35, c: 0x4a3222 }],
      dedans() {
        for (let i = 0; i < 6; i++) for (const s of [-1, 1]) if (!(i === 2 && s > 0)) placer(s * 2.35 + entre(-.1, .1), 0, 6.4 - i * 1.65 + entre(-.1, .1), Math.PI + entre(-.06, .06), () => placer(0, 0, 0, 0, () => F.banc(2.9)));
        placer(2.9, .23, 3.1, .5, () => F.banc(2.9), -1.5); boite('beton', 0, 0, -8, 8.6, .18, 4.6, { c: 0x7d7869, b: .03, col: 'pierre', masque: 10 });
        placer(0, .18, -8.2, 0, () => { boite('pierre', 0, 0, 0, 2.2, .9, .8, { c: 0x918a78 }); boite('toile', 0, .9, 0, 2.5, .04, .95, { c: 0xaaa392 }); col(0, 0, 0, 2.3, .94, .85, 'pierre'); butin(-.6, .95, .1, 'medical'); butin(.5, .95, 0, 'maison'); for (const s of [-1, 1]) { cyl('acier', s * .95, .94, -.15, .06, .03, .3, { c: 0x86713f, n: 8 }); cyl('enduit', s * .95, 1.24, -.15, .025, .025, .2, { n: 8 }); } });
        placer(0, 1.9, -10.35, 0, () => { boite('planches', 0, 0, 0, .16, 2.4, .1, { c: 0x3f2d1f }); boite('planches', 0, 1.55, 0, 1.3, .16, .1, { c: 0x3f2d1f }); });
        placer(-3.6, .18, -6.8, .5, () => { boite('planches', 0, 0, 0, .5, 1.1, .4, { c: 0x4a3222, b: .02 }); boite('planches', 0, 1.1, .03, .6, .04, .5, { c: 0x4a3222, rx: .3 }); col(0, 0, 0, .5, 1.1, .4, 'bois'); }); cyl('pierre', 3.4, 0, 8.6, .22, .3, .95, { c: 0x857d6b, n: 10, col: 'pierre' }); cyl('verre', 3.4, .93, 8.6, .25, .25, .01, { n: 10 });
        for (let i = 0; i < 5; i++) { const z = 8 - i * 4; boite('planches', 0, 6.1, z, 9, .24, .22, { c: 0x4a3828 }); boite('planches', 0, 6.3, z, .2, 5, .2, { c: 0x4a3828, g: 'y' }); for (const s of [-1, 1]) barre('planches', [s * 4.4, 6.3, z], [0, 11.4, z], .11, { c: 0x4a3828, n: 4 }); }
        F.detritus(16, 3.6); for (let i = 0; i < 4; i++) placer(entre(-3.4, -1), 0, entre(-4, 6), alea() * 6, () => galet('toile', 0, 0, 0, .7, .09, 1.8, { c: choix([0x54606a, 0x5f5a48]), e: .5 })); butin(-3.6, .02, 7.6, 'maison'); butin(3.5, .02, -3, 'medical');
      } });
    placer(0, 0, 0, Math.PI / 2, () => toit(P, L, h, 1.12, .4, 'ardoise', 0x55595c, ext, { dedans: true, af: .09 }));
    for (const s of [-1, 1]) for (const z of [-9.4, -4.7, -.1, 4.5, 9.3]) { boite('pierre', s * (L / 2 + .3), -.2, z, .75, 4.2, .7, { c: 0x857d6b, ao: .5 }); boite('pierre', s * (L / 2 + .2), 4, z, .5, .7, .7, { c: 0x857d6b, rz: s * -.5 }); col(s * (L / 2 + .3), 0, z, .75, 4.3, .7, 'pierre'); }
    for (let i = 0; i < 9; i++) { const a = (i + .5) / 9 * Math.PI; boite('pierre', Math.cos(a) * 1.25, 2.95 + Math.sin(a) * 1.15, P / 2 + .03, .46, .34, .16, { rz: a - Math.PI / 2, c: 0x9a917c, b: .02 }); } placer(0, 6.8, P / 2 + .04, 0, () => { cyl('pierre', 0, 0, 0, .95, .95, .08, { rx: Math.PI / 2, n: 20, c: 0x9a917c }); affiche('vitrail', 0, -.62, .1, 1.24, 1.24); });
    boite('beton', 0, -.05, P / 2 + .8, 4, .12, 1.7, { c: 0x77736a, b: .02, col: 'pierre', masque: 10 });
    /* clocher */
    placer(-L / 2 - 2.35, 0, P / 2 - 2.6, 0, () => {
      const c = 0x8a8271, W = 4.7, HT = 16.5, ni = { niv: [.4, 1.2, 3, 6, 9, 12, 15], sub: 1.7 };
      for (const [O, U] of [[[-W / 2, -.2, W / 2], [1, 0, 0]], [[W / 2, -.2, W / 2], [0, 0, -1]], [[W / 2, -.2, -W / 2], [-1, 0, 0]], [[-W / 2, -.2, -W / 2], [0, 0, 1]]]) facette('pierre', O, U, [0, 1, 0], W, HT + .2, Object.assign({ c, u0: alea() * 5, kf: (u, v) => .5 + .5 * lisse(0, .9, v), cf: (u, v) => (.8 + .35 * fbm(u * .6, v * .3, 3, 0, 91)) * mix(.75, 1, lisse(0, 2, v)) }, ni));
      for (const y of [5.6, 11, HT - .1]) boite('pierre', 0, y, 0, W + .3, .28, W + .3, { c: 0x9a917c, b: .04 });
      for (let i = 0; i < 4; i++) placer(0, 0, 0, i * Math.PI / 2, () => { boite('toile', 0, 12, W / 2 - .02, 1.3, 2.7, .06, { c: 0x0b0a09 }); for (let k = 0; k < 9; k++) boite('planches', 0, 12.1 + k * .28, W / 2 + .03, 1.26, .03, .24, { c: 0x4c4034, rx: .6 }); for (const s of [-1, 1]) boite('pierre', s * .74, 11.9, W / 2 + .02, .2, 2.9, .16, { c: 0x9a917c }); boite('pierre', 0, 14.7, W / 2 + .02, 1.7, .25, .16, { c: 0x9a917c }); if (i !== 2) { cyl('pierre', 0, 9.6, W / 2, .85, .85, .06, { rx: Math.PI / 2, n: 24, c: 0x9a917c }); affiche('horloge', 0, 9.6 - .72, W / 2 + .075, 1.44, 1.44); } });
      const a = W / 2 + .35, hf = 8.2, k = 4; for (let i = 0; i < 4; i++) placer(0, 0, 0, i * Math.PI / 2, () => { const P0 = [], I = []; for (let j = 0; j <= k; j++) { const t = j / k, r = a * (1 - t) * (1 - .18 * Math.sin(t * Math.PI)); P0.push(-r, HT + .1 + hf * t, r, r, HT + .1 + hf * t, r); } for (let j = 0; j < k; j++) { const b = j * 2; I.push(b, b + 1, b + 3, b, b + 3, b + 2); } facettes('ardoise', P0, I, { c: 0x4b5154, pli: 20 }); });
      barre('acier', [0, HT + 8, 0], [0, HT + 10, 0], .04, { c: 0x26262a }); barre('acier', [-.45, HT + 9.4, 0], [.45, HT + 9.4, 0], .035, { c: 0x26262a }); col(0, 0, 0, W, HT + 2, W, 'pierre'); placer(0, 0, W / 2, 0, () => { boite('planches', 0, 0, .02, 1.1, 2.1, .06, { c: 0x4a3222, g: 'y' }); for (const y of [.4, 1.5]) boite('acier', 0, y, .055, 1, .07, .015, { c: 0x26262a }); });
    });
  }
  function enseigne(nom, l, h, y, z, x = 0) { boite('peinture', x, y, z + .06, l + .1, h + .08, .12, { c: 0x5c5d58, b: .02 }); affiche(nom, x, y + .04, z + .124, l, h); }
  function superette() {
    const L = 16, P = 11, X = 7.7, Z = 5.2;
    batiment({ L, P, h: 3.9, hp: 3, nom: 'superette', ext: { mat: 'enduit', c: 0x9b917a }, int: { mat: 'platre', c: 0x9da093 }, sols: [{ mat: 'carrelage', c: 0x8d8a7e }], base: .16,
      av: [{ t: 'vitrine', p: -4.3, l: 5.6, b: .5, h: 2.3 }, { t: 'libre', p: .6, l: 1.9, h: 2.5 }, { t: 'vitrine', p: 5, l: 4.6, b: .5, h: 2.3 }], ar: [{ t: 'porte', p: 5.4, l: 1.4, c: 0x5c625d }, { t: 'fen', p: -4, l: 1.2, h: .7, b: 1.9 }],
      cloisons: [{ z: -2.6, a: -X, b: X, trous: [{ p: 3.4, l: 1.5 }] }],
      dedans() {
        for (const x of [-5.4, -3.1, -.8]) for (const z of [-.2, 2.3]) placer(x + entre(-.05, .05), 0, z, Math.PI / 2 + entre(-.03, .03), () => F.gondole());
        placer(2.6, .38, .5, Math.PI / 2 + .3, () => F.gondole(), 1.35); placer(3.2, 0, 2.9, Math.PI / 2, () => F.caisse()); placer(5.4, 0, 2.7, Math.PI / 2 + .05, () => F.caisse());
        for (let i = 0; i < 2; i++) placer(X - .42, 0, -1.5 + i * 2.1, -Math.PI / 2, () => { boite('laque', 0, 0, -.1, 2, 2, .6, { c: 0x8c8f88, b: .02, ao: .6, f: 'v' }); boite('laque', 0, .3, .17, 1.9, 1.6, .02, { c: 0x23241f }); for (const y of [.35, .8, 1.25]) { boite('acier', 0, y, .25, 1.9, .02, .2, { c: 0x80827a }); if (alea() < .5) affiche('produits', entre(-.4, .4), y + .02, .3, .8, .22, { u0: .3, u1: .42 }); } col(0, 0, 0, 2, 2, .7, 'metal'); butin(.3, .82, .28, 'cuisine'); });
        placer(-X + .2, 0, 1, Math.PI / 2, () => F.etagere(2, 1.7, 'produits', 'cuisine')); placer(-6, 0, 4.4, .2, () => palette(1)); F.detritus(26, 4.4); placer(1, 0, 3, 0, () => F.detritus(10, 1.6));
        for (const [x, r] of [[-6.3, .1], [-4.8, -.2]]) placer(x, 0, -4.2, r, () => { palette(1); placer(0, .23, 0, .1, () => F.caisseBois(.7)); }); placer(-2.6, 0, -4.95, 0, () => F.etagere(1.6, 2, 'produits', 'cuisine')); placer(-.7, 0, -4.95, 0, () => F.etagere(1.6, 2, 'produits', 'maison')); placer(1.3, 0, -4.4, .4, () => F.caisseBois(.8)); placer(6.8, 0, -3.6, -Math.PI / 2, () => F.casiers(2, 'maison')); butin(-6.3, .8, -4.2, 'cuisine');
      } });
    toitPlat(L, P, 3.9); enseigne('superette', 5.2, .85, 2.98, P / 2, -.4); boite('toile', 0, 2.94, P / 2 + .7, L - 1, .03, 1.4, { c: 0x4a5d46, rx: .22 }); for (const x of [-6.5, 0, 6.5]) barre('acier', [x, 2.6, P / 2], [x, 2.82, P / 2 + 1.3], .02, { c: 0x4a4c48 });
    placer(-6.6, 0, P / 2 + .9, .3, () => { for (let i = 0; i < 3; i++) placer(i * .22, 0, 0, 0, () => chariotCourses()); }); placer(2.6, .3, P / 2 + 2.2, 1, () => chariotCourses(), 0, 1.5);
  }
  function chariotCourses() { const c = 0x74777a; for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) barre('acier', [s * .24, .5, -.35 + i * .13], [s * .28, .95, -.4 + i * .15], .005, { c, n: 4 }); barre('acier', [s * .24, .5, -.35], [s * .24, .5, .35], .01, { c }); barre('acier', [s * .28, .95, -.4], [s * .28, .95, .42], .012, { c }); barre('acier', [s * .28, .98, -.42], [s * .22, .15, -.25], .012, { c }); barre('acier', [s * .22, .15, -.3], [s * .2, .15, .35], .012, { c }); for (const z of [-.28, .33]) cyl('toile', s * .21 - .015, .06, z, .06, .06, .03, { rz: -Math.PI / 2, n: 8, c: 0x1c1c1c }); } for (let i = 0; i < 5; i++) barre('acier', [-.24, .5, -.35 + i * .17], [.24, .5, -.35 + i * .17], .005, { c, n: 4 }); barre('toile', [-.28, .98, -.42], [.28, .98, -.42], .018, { c: 0x7a2a22 }); }
  function gendarmerie() {
    const L = 15, P = 11, X = 7.2, Z = 5.2, h = 6.2; const g = (p, l = 1.2) => ({ t: 'fen', p, l, h: 1.35, b: 1, grille: 1 });
    typeButin = 'police';
    batiment({ L, P, h, hp: 2.8, nom: 'gendarmerie', ext: { mat: 'enduit', c: 0xa29a86 }, int: { mat: 'platre', c: 0x8f978f }, sols: [{ mat: 'carrelage', c: 0x7a786d }],
      av: [g(-5.4), { t: 'porte', p: -3, l: 1.6, c: 0x2b3f63, vitre: 1, etat: 'ouverte' }, g(1.4), g(5)], ar: [g(-4.6), g(1, .8), g(5.4, .6)], ga: [g(2.4)], dr: [g(2.6), g(-2.6, .7)],
      cloisons: [{ x: -1, a: -Z, b: Z, trous: [{ p: 3.7 }, { p: -3.6 }] }, { z: 0, a: -X, b: -1, trous: [{ p: -5.6 }] }, { z: 0, a: -1, b: X, trous: [{ p: 1.2 }] }, { x: 3.2, a: -Z, b: 0, trous: [{ p: -.95, l: 1.35, t: 'libre' }, { p: -3.3, l: 2.6, h: 2.3, t: 'barreaux' }] }],
      dedans() {
        placer(-3, 0, 1.5, 0, () => F.comptoir(3)); for (let i = 0; i < 3; i++) placer(-X + .4, 0, 3.6 - i * .6, Math.PI / 2 + entre(-.2, .2), () => F.chaise({ c: 0x4a5058, tombee: i === 1 })); placer(-4, 0, .3, 0, () => F.etagere(1, 1.9, 'livres')); placer(-X + .02, 1.3, 1.2, Math.PI / 2, () => affiche('avis1', 0, 0, 0, .6, .8)); placer(-2, 0, 3.4, 0, () => F.detritus(14, 1.8));
        placer(2.2, 0, 3.4, Math.PI, () => F.bureau()); placer(5.4, 0, 1.6, .1, () => F.bureau()); placer(X - .25, 0, 4.2, -Math.PI / 2, () => F.casiers(3, 'police')); placer(3.3, 0, .3, 0, () => F.etagere(1, 1.9, 'livres')); placer(3, 0, 2.5, 0, () => F.detritus(14, 1.7)); placer(-.98, 1.3, 1.8, Math.PI / 2, () => affiche('avis3', 0, 0, 0, .5, .68));
        placer(-X + .3, 0, -3.1, Math.PI / 2, () => F.casiers(4, 'police')); placer(-3.6, 0, -Z + .3, 0, () => F.casiers(4, 'police')); placer(-1.8, 0, -4.6, .1, () => F.caisseMili('police')); placer(-3.4, 0, -2.2, .05, () => { F.table(1.6, .8, 2); butin(.1, .77, .2, 'police'); });
        placer(X - .42, 0, -3.6, 0, () => F.litCamp({ c: 0x6b6e6a, d: 0x5d5648 })); placer(4, 0, -4.6, 0, () => F.wc()); placer(.6, 0, -4.8, 0, () => F.etagere(1, 1.9, 'livres', 'police')); placer(4.6, .55, -1, 1, () => butin(0, -.53, 0, 'police'));
      } });
    typeButin = 'maison'; for (const p of [-5.4, -2.4, 1.4, 5]) for (const [z, r] of [[P / 2, 0], [-P / 2, Math.PI]]) placer(p, 3.9, z, r, () => { boite('toile', 0, 0, .004, 1.1, 1.35, .012, { c: 0x121311 }); placer(0, 0, .16, 0, () => fenetre(1.1, 1.35, { etat: 'ok', brut: 1 })); boite('beton', 0, -.09, .08, 1.36, .09, .18, { c: 0x8f8979, b: .012 }); if (alea() < .6) volets(1.1, 1.35, 0x3a4c66); });
    toit(L, P, h, .62, .45, 'tuiles', 0x7d4a38, { mat: 'enduit', c: 0xa29a86 }); cheminee(4, h + 1.5, -1.2, 3); enseigne('gendarmerie', 3.6, .62, 2.75, P / 2, -3); boite('beton', -3, -.02, P / 2 + .5, 2.6, .13, 1, { c: 0x7b766a, b: .02, col: 'pierre', masque: 10 });
    placer(-5.8, 3.3, P / 2 + .05, 0, () => { barre('acier', [0, 0, 0], [0, 1, 1.1], .02, { c: 0x8a8a82 }); const P0 = [], I = []; for (let i = 0; i <= 6; i++) for (const y of [0, 1]) P0.push(Math.sin(i * 1.3) * .05, .62 + i * .02 + y * -.55 + .35 * (i / 6) , .55 + i * .1); for (let i = 0; i < 6; i++) { const a = i * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); } facettes('toile', P0, I, { c: 0x5a5f78, double: 1, pli: 70 }); });
  }
  function clinique() {
    const L = 16, P = 12, X = 7.7, Z = 5.7; typeButin = 'medical';
    batiment({ L, P, h: 3.8, hp: 2.8, nom: 'clinique', ext: { mat: 'enduit', c: 0xb0ab9c }, int: { mat: 'platre', c: 0xa4aba2 }, sols: [{ mat: 'carrelage', c: 0x97988e }],
      av: [{ t: 'vitrine', p: -4.4, l: 4.4, b: .6, h: 2 }, { t: 'libre', p: 0, l: 1.9, h: 2.5 }, { t: 'fen', p: 4.6, l: 1.8, h: 1.3 }], ar: [{ t: 'fen', p: -5.2, l: 1.5 }, { t: 'fen', p: 0, l: .8, h: .7, b: 1.6 }, { t: 'porte', p: 3.6, l: 1.4, c: 0x7f8c88 }, { t: 'fen', p: 6.2, l: 1.3 }], dr: [{ t: 'fen', p: 3.4, l: 1.3 }, { t: 'fen', p: -2.4, l: 1.3 }], ga: [{ t: 'fen', p: -2.4, l: 1.4 }],
      cloisons: [{ z: 1.1, a: -X, b: X, trous: [{ p: -5, c: 0x8f9a94 }, { p: 0, c: 0x8f9a94 }, { p: 5, l: 1.6, c: 0x8f9a94 }] }, { x: -2.6, a: -Z, b: 1.1 }, { x: 2.4, a: -Z, b: 1.1 }],
      dedans() {
        placer(3.4, 0, 2.7, 0, () => F.comptoir(2.6)); for (let i = 0; i < 7; i++) if (alea() < .85) placer(-X + .4 + (i > 3 ? 1.6 + (i - 4) * .62 : 0), 0, i > 3 ? 1.5 : 4.8 - i * .66, (i > 3 ? 0 : Math.PI / 2) + entre(-.3, .3), () => F.chaise({ c: 0x5d7a78, tombee: alea() < .2 })); placer(-3, 0, 3.6, .3, () => F.basse()); placer(X - .2, 0, 4.4, -Math.PI / 2, () => F.etagere(1, 1.8, 'livres')); placer(0, 0, 3.4, 0, () => F.detritus(22, 2.6)); placer(1.6, 0, 4.2, .6, () => F.litHopital());
        placer(-X + .8, 0, -.4, .1, () => F.bureau()); placer(-X + .5, 0, -3.7, 0, () => F.litHopital()); placer(-3, 0, -3.2, -Math.PI / 2, () => F.etagere(1.2, 1.9, 'produits', 'medical')); placer(-4.4, 0, -4.4, .3, () => F.chariot()); placer(-5.4, 0, -2.4, 0, () => F.detritus(9, 1.2));
        for (const [x, z, r] of [[-2.35, -1.2, Math.PI / 2], [-2.35, -3, Math.PI / 2], [2.15, -1.4, -Math.PI / 2], [2.15, -3.2, -Math.PI / 2]]) placer(x, 0, z, r, () => F.etagere(1.5, 2, 'produits', 'medical')); placer(0, 0, -4.9, 0, () => { F.table(1.6, .7, 0); points.pieces[3] = versMonde(.1, .77, .05); }); placer(0, 0, -2.4, 0, () => F.detritus(16, 1.4));
        for (const [x, r] of [[3.3, .05], [5.1, -.1], [6.9, 0]]) placer(x + (x < 4 ? -.1 : 0), 0, x < 4 ? -1.2 : -3.9 + (x > 6 ? .1 : 0), r + (x < 4 ? .2 : 0), () => F.litHopital()); placer(X - .4, 0, -.4, 0, () => F.chariot()); placer(4.6, 0, .75, Math.PI, () => butin(-1.4, .02, .4, 'medical')); placer(4.8, 0, -1.6, 0, () => F.detritus(10, 1.4));
      } });
    typeButin = 'maison'; toitPlat(L, P, 3.8, 0x7a776d); enseigne('clinique', 4.2, .78, 2.95, P / 2, -.2); placer(-7.2, 3.1, P / 2 + .1, 0, () => { boite('laque', 0, 0, 0, .8, .26, .14, { c: 0x2c7a48, b: .02 }); boite('laque', 0, -.27, 0, .26, .8, .14, { c: 0x2c7a48, b: .02 }); });
  }
  function boutique() {
    const L = 10, P = 7, X = 4.7, Z = 3.2;
    batiment({ L, P, h: 3.5, hp: 2.7, nom: 'station', ext: { mat: 'enduit', c: 0x9c9482 }, int: { mat: 'platre', c: 0x9a9b8c }, sols: [{ mat: 'carrelage', c: 0x817d70 }],
      av: [{ t: 'vitrine', p: -2.7, l: 3.6, b: .6, h: 2 }, { t: 'porte', p: .5, l: 1.5, c: 0x6d716c, vitre: 1, etat: 'ouverte' }, { t: 'vitrine', p: 3.2, l: 2.4, b: .6, h: 2 }], ar: [{ t: 'fen', p: 3, l: .8, h: .6, b: 1.8 }], dr: [{ t: 'porte', p: -2, l: 1.35, c: 0x5c625d }], cloisons: [{ x: 1.7, a: -Z, b: .4, trous: [{ p: -.75 }] }],
      dedans() {
        placer(-3.1, 0, .2, Math.PI / 2, () => F.gondole(2.2)); placer(-1.1, 0, -.9, Math.PI / 2 + .04, () => F.gondole(2.2)); placer(-1.4, 0, -Z + .2, 0, () => F.etagere(1.8, 1.8, 'produits', 'cuisine')); placer(3.4, 0, 1.3, Math.PI, () => { F.caisse(); }); placer(-X + .2, 0, -1.6, Math.PI / 2, () => F.etagere(1.4, 1.8, 'produits', 'atelier'));
        placer(3.3, 0, -Z + .42, 0, () => { F.etabli(); points.pieces[0] = versMonde(-.2, .905, .12); }); placer(2.05, 0, -2.3, Math.PI / 2, () => F.etagere(1, 1.8, 'produits', 'atelier')); placer(-2, 0, 1.8, 0, () => F.detritus(16, 1.8));
      } });
    toitPlat(L, P, 3.5); enseigne('station', 4.6, .72, 2.72, P / 2, -.6); placer(-5.4, 0, 1, 0, () => { for (let i = 0; i < 4; i++) placer(0, i * .2 + .1, entre(-.04, .04), alea() * 3, () => pneu(.32, .2, { nu: 1 }), Math.PI / 2 * 0, Math.PI / 2); col(0, 0, 0, .64, .85, .64, 'bois'); });
  }
  function auvent() {
    for (const x of [-4, 4]) { boite('acier', x, 0, 0, .28, 4.5, .28, { c: 0x8d8f89, ao: .6 }); boite('beton', x, 0, 0, .6, .5, .6, { c: 0x857f70, b: .03 }); col(x, 0, 0, .5, 4.5, .5, 'metal'); }
    boite('laque', 0, 4.5, 0, 12.5, .16, 7, { c: 0x8f8f86 }); for (const s of [-1, 1]) { boite('laque', 0, 4.42, s * 3.5, 12.6, .62, .1, { c: 0x9a3024, b: .02 }); boite('laque', s * 6.25, 4.42, 0, .1, .62, 7, { c: 0x9a3024, b: .02 }); boite('peinture', 0, 4.62, s * 3.556, 12.4, .1, .01, { c: 0xb7b09c }); } affiche('station', 0, 4.44, 3.56, 3.2, .58); col(0, 4.42, 0, 12.5, .6, 7, 'metal', 14);
    for (const [x, z] of [[-3, 1.2], [0, -1.4], [3, .7]]) boite('verre', x, 4.46, z, 1.4, .05, .4, { c: 0xd6d2be });
    boite('beton', 0, 0, 0, 9.4, .16, 1.2, { c: 0x858071, b: .03, col: 'pierre', masque: 10 }); for (const x of [-2, 0, 2]) { if (x === 2) { placer(x, .32, .5, .4, () => pompeEss(), -1.4); continue; } placer(x, .16, 0, entre(-.05, .05), pompeEss); }
  }
  function pompeEss() { boite('peinture', 0, 0, 0, .72, 1.5, .46, { c: 0x9c988a, b: .03, ao: .6 }); boite('peinture', 0, 1.5, 0, .8, .26, .5, { c: 0x9a3024, b: .03 }); for (const s of [-1, 1]) { boite('toile', 0, .98, s * .232, .52, .34, .01, { c: 0x141714 }); boite('verre', 0, .98, s * .24, .52, .34, .006); } boite('toile', .4, .7, 0, .1, .3, .16, { c: 0x1b1b1a }); let p = [.43, .75, .05]; for (let i = 1; i <= 8; i++) { const t = i / 8, q = [.43 + Math.sin(t * 3.14) * .16, .75 - Math.sin(t * 3.14) * .55 + t * .6, .05 - t * .1]; barre('toile', p, q, .016, { c: 0x151514 }); p = q; } col(0, 0, 0, .75, 1.7, .48, 'metal'); }
  function grange() {
    const L = 16, P = 11, h = 4.7, c = 0x6d5a43; typeButin = 'ferme';
    batiment({ L, P, h, hp: 0, e: .16, nom: 'grange', base: .24, ext: { mat: 'planches', c }, int: { mat: 'planches', c: 0x5d4c39 }, sols: [{ mat: 'terre', c: 0x5d4f3c }], av: [{ t: 'vide', p: -2.5, l: 4.4, h: 3.9 }], ar: [{ t: 'libre', p: 5, l: 1.5 }], dr: [{ t: 'vide', p: 1, l: 1, b: 2.2, h: .8 }], ga: [{ t: 'vide', p: 0, l: 1, b: 2.2, h: .8 }],
      dedans() {
        for (const x of [-4, 0, 4]) for (const z of [-2.6, 2.6]) { boite('planches', x, 0, z, .24, 6, .24, { c: 0x4a3a2a, g: 'y', ao: .6 }); col(x, 0, z, .26, 5, .26, 'bois'); barre('planches', [x, 4, z], [x, 5, z - Math.sign(z) * 1], .08, { c: 0x4a3a2a, n: 4 }); }
        for (const x of [-8 + .3, -4, 0, 4, 8 - .3]) { boite('planches', x, 4.6, 0, .2, .24, 10.8, { c: 0x4a3a2a }); for (const s of [-1, 1]) barre('planches', [x, 4.8, s * 5.2], [x, 8, 0], .1, { c: 0x4a3a2a, n: 4 }); }
        for (let y = 0; y < 5; y++) for (let i = 0; i < 6 - (y > 2 ? y - 2 : 0); i++) for (let k = 0; k < 4; k++) if (alea() < .95) botte(-7.3 + i * .97 + entre(-.03, .03), y * .38, -4.9 + k * .48, entre(-.05, .05)); col(-4.9, 0, -4.2, 5.8, 1.5, 2, 'terre'); col(-5.4, 1.5, -4.2, 4.6, .4, 2, 'terre'); for (let i = 0; i < 5; i++) botte(entre(-3, 0), 0, entre(-3.4, -1.6), alea() * 3); butin(-3, 1.15, -4, 'ferme');
        placer(5.4, 0, -4.7, 0, () => { F.etabli(); points.pieces[1] = versMonde(-.2, .905, .16); }); placer(7.3, 0, -.5, -Math.PI / 2, () => F.etagere(1.8, 1.9, 'produits', 'atelier')); for (const [x, z] of [[6.9, 1.8], [7.1, 2.6], [6.3, 2.4]]) placer(x, 0, z, 0, () => fut(choix([0x3f5563, 0x6a3426, 0x54603c]))); placer(4.6, 0, 3.9, .3, () => F.caisseBois(.9)); placer(5.5, 0, 4.2, -.2, () => { F.caisseBois(.7); butin(0, .57, 0, 'ferme'); });
        placer(-6.5, 0, 3, .2, () => { boite('planches', 0, .5, 0, 2.6, .1, 1.4, { c: 0x6b5236 }); for (const s of [-1, 1]) { boite('planches', 0, .6, s * .7, 2.6, .35, .04, { c: 0x6b5236 }); placer(-.2, .42, s * .85, Math.PI / 2, () => pneu(.42, .12)); } barre('planches', [1.3, .5, 0], [2.7, .1, 0], .05, { c: 0x6b5236 }); col(0, 0, 0, 2.6, .95, 1.6, 'bois'); butin(-.4, .61, .1, 'ferme'); });
        for (const s of [-1, 1]) barre('planches', [-1.6 + s * .22, 0, -2.4], [-1.6 + s * .22, 4, -4], .035, { c: 0x6b5236 }); for (let i = 1; i < 11; i++) barre('planches', [-1.84, i * .36, -2.4 - i * .144], [-1.36, i * .36, -2.4 - i * .144], .02, { c: 0x6b5236 }); F.detritus(8, 4); for (let i = 0; i < 6; i++) barre('planches', [7.7, 0, -3 + i * .14], [7.8, 1.5, -3 + i * .15], .018, { c: 0x7a6446 });
      } });
    toit(L, P, h, .62, .55, 'tole', 0x6f5a4a, { mat: 'planches', c }, { dedans: true, faitiere: 0, af: .16 }); for (const s of [-1, 1]) placer(-2.5 + s * 3.35, .15, P / 2 + .12, 0, () => { boite('planches', 0, 0, 0, 2.2, 3.9, .07, { c: 0x5d4632, g: 'y' }); for (const y of [.3, 3.3]) boite('planches', 0, y, .05, 2.2, .18, .04, { c: 0x4c3826 }); placer(0, 1.95, .05, 0, () => boite('planches', 0, -1.7, 0, .16, 3.4, .035, { c: 0x4c3826, g: 'y' }), 0, .6 * s); col(0, 0, 0, 2.2, 3.9, .08, 'bois', 6); }, 0, s > 0 ? -.03 : 0); barre('acier', [-7.2, 4.15, P / 2 + .12], [2.4, 4.15, P / 2 + .12], .03, { c: 0x3a3a36 });
    typeButin = 'maison';
  }
  function silo() { cyl('tole', 0, 0, 0, 2.3, 2.3, 8.6, { n: 26, nv: 4, ao: .7, c: 0x8b8a80 }); for (let i = 1; i < 8; i++) cyl('acier', 0, i * 1.1, 0, 2.33, 2.33, .07, { n: 26, nu: 1, c: 0x73736b }); cyl('tole', 0, 8.6, 0, 2.45, .3, 1.5, { n: 26, c: 0x7d7a70 }); cyl('acier', 0, 10.1, 0, .32, .3, .25, { n: 12 }); for (const s of [-1, 1]) barre('acier', [s * .22, .3, 2.42], [s * .22, 8.9, 2.42], .025, { c: 0x5a5a54 }); for (let i = 0; i < 28; i++) barre('acier', [-.22, .5 + i * .3, 2.42], [.22, .5 + i * .3, 2.42], .015, { c: 0x5a5a54 }); colCyl(0, 0, 0, 2.35, 10, 'metal'); }
  const points = { depart: { x: 85, z: 2, lacet: Math.PI / 2 }, radio: { x: 0, y: 0, z: 0 }, pieces: [], puits: [] };
  function localRadio() {
    typeButin = 'atelier'; batiment({ L: 7.4, P: 5.6, h: 3.3, hp: 2.6, nom: 'radio', ext: { mat: 'beton', c: 0x8b877b }, int: { mat: 'platre', c: 0x858c80 }, sols: [{ mat: 'carrelage', c: 0x6f6d63 }], av: [{ t: 'fen', p: -1.9, l: 1.4, grille: 1 }, { t: 'porte', p: 1.6, l: 1.45, c: 0x5c6a60, etat: 'ouverte' }], dr: [{ t: 'fen', p: -.6, l: 1, grille: 1 }], ga: [{ t: 'fen', p: .4, l: 1, grille: 1 }],
      dedans() {
        placer(-1.7, 0, -2.05, 0, () => { boite('laque', 0, 0, 0, 2.4, .74, .75, { c: 0x5d635b, b: .02, ao: .6 }); boite('laque', 0, .74, -.16, 2.4, .6, .42, { c: 0x4c524b, b: .02 }); for (const s of [-1, 1]) affiche('ecran', s * .6, .78, .056, 1.12, .5); cyl('acier', .3, .74, .2, .05, .05, .02, { n: 10, c: 0x1a1a1a }); barre('acier', [.3, .75, .2], [.34, .98, .24], .012, { c: 0x1a1a1a }); galet('toile', .345, .96, .245, .05, .09, .05, { c: 0x1a1a1a, n: 8, nv: 5 }); col(0, 0, 0, 2.4, 1.34, .75, 'metal'); const p = versMonde(0, .95, .2); Object.assign(points.radio, { x: p.x, y: p.y, z: p.z }); placer(.2, 0, .8, Math.PI - .4, () => F.chaise({ c: 0x3a4048 })); });
        for (const x of [.6, 1.3]) placer(x, 0, -2.1, 0, () => { boite('laque', 0, 0, 0, .62, 2, .6, { c: 0x3a3f3a, b: .015, ao: .6 }); for (let i = 0; i < 5; i++) { boite('laque', 0, .15 + i * .36, .305, .54, .3, .015, { c: 0x555b53, b: .004 }); if (i % 2) affiche('ecran', 0, .17 + i * .36, .32, .5, .26, { u0: .4 }); } col(0, 0, 0, .62, 2, .6, 'metal'); }); placer(2.9, 0, -.4, -Math.PI / 2, () => F.etagere(1.4, 1.9, 'livres', 'atelier')); placer(-2.6, 0, 1.4, .1, () => F.litCamp()); placer(2.6, 0, -2.1, 0, () => F.caisseMili('atelier')); placer(0, 0, .6, 0, () => F.detritus(12, 1.5));
      } }); typeButin = 'maison'; toitPlat(7.4, 5.6, 3.3); enseigne('radio', 1.9, .6, 2.62, 2.8, 1.6);
  }
  function pylone(H = 40) {
    const n = 18, w = t => mix(1.5, .28, t), c = i => Math.floor(i / 3) % 2 ? 0x9a9a92 : 0x8c3a2a; for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, y0 = a * H, y1 = b * H, wa = w(a), wb = w(b), k = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (let j = 0; j < 4; j++) { const p = k[j], q = k[(j + 1) % 4]; barre('acier', [p[0] * wa, y0, p[1] * wa], [p[0] * wb, y1, p[1] * wb], .055, { c: c(i), n: 4 }); barre('acier', [p[0] * wa, y0, p[1] * wa], [q[0] * wb, y1, q[1] * wb], .025, { c: c(i), n: 3 }); barre('acier', [q[0] * wa, y0, q[1] * wa], [p[0] * wb, y1, p[1] * wb], .025, { c: c(i), n: 3 }); barre('acier', [p[0] * wb, y1, p[1] * wb], [q[0] * wb, y1, q[1] * wb], .03, { c: c(i), n: 4 }); } }
    barre('acier', [0, H, 0], [0, H + 4, 0], .04, { c: 0x8c3a2a }); for (const [y, r, s] of [[26, .4, .7], [31, 2.6, .55], [34, 4.4, .6]]) placer(0, y, 0, r, () => placer(0, 0, .9, 0, () => { cyl('peinture', 0, 0, 0, s * .3, s, .25, { rx: Math.PI / 2, n: 18, c: 0x9d9b90, double: 1 }); barre('acier', [0, 0, 0], [0, 0, -.6], .05, { c: 0x5a5a54 }); }));
    for (let i = 0; i < 4; i++) for (const y of [36, 38]) placer(0, y, 0, i * Math.PI / 2, () => boite('peinture', 0, 0, .55, .16, 1.5, .08, { c: 0x9d9b90 })); for (const s of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { boite('beton', s[0] * 1.5, -.2, s[1] * 1.5, .7, .5, .7, { c: 0x77736a, b: .03 }); col(s[0] * 1.5, 0, s[1] * 1.5, .7, 3, .7, 'metal'); } col(0, 3, 0, 1.6, 34, 1.6, 'metal', 2);
  }
  function cabane() {
    batiment({ L: 6.4, P: 5.2, h: 2.75, hp: 2.35, e: .16, nom: 'cabane', ext: { mat: 'planches', c: 0x66543f }, int: { mat: 'planches', c: 0x6a5640 }, plaf: { mat: 'planches', c: 0x5a4835 }, av: [{ t: 'porte', p: -.8, l: 1.35, c: 0x4a5a4c, etat: 'ouverte' }, { t: 'fen', p: 1.7, l: 1, h: .9, brut: 1 }], ar: [{ t: 'fen', p: 0, l: 1, h: .9, brut: 1 }], ga: [{ t: 'fen', p: .4, l: .9, h: .9, brut: 1 }],
      dedans() { placer(2.55, 0, -1.4, 0, () => F.lit(.95)); placer(-2.6, 0, -.6, Math.PI / 2, () => F.poele()); placer(1.6, 0, 1.4, 0, () => F.table(1.2, .8, 2)); placer(-.6, 0, -2.2, 0, () => F.etagere(1.2, 1.7, 'produits', 'cuisine')); placer(-2.4, 0, 1.9, .2, () => { F.caisseBois(.6); butin(0, .49, 0, 'atelier'); }); for (let i = 0; i < 4; i++) barre('planches', [2.95, 0, .5 + i * .1], [3, 2.1, .4 + i * .13], .012, { c: 0x7a6446 }); placer(0, 0, .3, 0, () => F.detritus(6, 1.2)); } });
    toit(6.4, 5.2, 2.75, .55, .45, 'tole', 0x67625a, { mat: 'planches', c: 0x66543f }, { faitiere: 0, zinc: 0 }); boite('planches', 0, 0, 3.3, 6.4, .12, 1.5, { c: 0x6b5a44, col: 'bois', masque: 10 }); cyl('acier', -2.6, 2.6, -.68, .08, .08, 1.7, { n: 10, c: 0x2f2c29 });
  }
  function sanitaires() { batiment({ L: 8, P: 4.8, h: 2.95, hp: 2.5, nom: 'sanitaires', ext: { mat: 'enduit', c: 0x9c9a86 }, int: { mat: 'carrelage', c: 0x8f9a94 }, sols: [{ mat: 'carrelage', c: 0x77756a }], av: [{ t: 'porte', p: -2.2, l: 1.4, c: 0x5a6a5a }, { t: 'porte', p: 2.2, l: 1.4, c: 0x5a6a5a }], ar: [{ t: 'fen', p: -2, l: 1.4, h: .5, b: 1.9 }, { t: 'fen', p: 2, l: 1.4, h: .5, b: 1.9 }], cloisons: [{ x: 0, a: -2.1, b: 2.1 }], dedans() { for (const s of [-1, 1]) { for (const x of [.8, 1.7, 2.6]) placer(s * x, 0, -1.85, 0, () => F.wc()); placer(s * 3.4, 0, .4, s * -Math.PI / 2, () => F.lavabo()); placer(s * 1.8, 0, .3, 0, () => F.detritus(6, 1)); } } }); toit(8, 4.8, 2.95, .4, .4, 'tole', 0x6d6a60, { mat: 'enduit', c: 0x9c9a86 }, { faitiere: 0 }); }
  function abri(c = 0x5d4d3b) { boite('planches', 0, 0, 0, 2.6, 2.1, 2, { c, g: 'y', ao: .5, f: 'b' }); boite('planches', .4, .02, 1.01, .85, 1.85, .04, { c, v: .8, g: 'y' }); for (const y of [.3, 1.4]) boite('planches', .4, y, 1.04, .8, .1, .02, { c, v: .7 }); boite('tole', 0, 2.12, 0, 3, .05, 2.5, { c: 0x6a5548, rx: .12 }); boite('planches', 0, 2.05, 1, 2.6, .14, .06, { c, v: .8 }); col(0, 0, 0, 2.6, 2.2, 2, 'bois'); }
  /* grande tente militaire ouverte aux deux bouts */
  function tente(L, c, dedans) {
    const Z = 2.6, he = 1.75, hr = 3, n = 6, P = [], I = [], coupe = [[-Z, 0], [-Z + .06, he * .5], [-Z + .1, he], [-Z * .5, mix(he, hr, .47)], [0, hr], [Z * .5, mix(he, hr, .47)], [Z - .1, he], [Z - .06, he * .5], [Z, 0]];
    for (let i = 0; i <= n * 2; i++) coupe.forEach(([z, y], j) => { const s = (i % 2) * (j > 1 && j < 7 ? .07 : .02); P.push(-L / 2 + L * i / (n * 2), y - s, z * (1 - s * .4)); }); const k = coupe.length; for (let i = 0; i < n * 2; i++) for (let j = 0; j < k - 1; j++) { const a = i * k + j; I.push(a, a + k + 1, a + 1, a, a + k, a + k + 1); }
    facettes('toile', P, I, { c, pli: 32, double: 1, kv: (x, y) => .55 + .45 * lisse(0, .8, y) });
    for (const s of [-1, 1]) { for (const b of [-1, 1]) { const Q = [s * L / 2, 0, b * Z, s * L / 2, he, b * (Z - .1), s * L / 2, hr - .1, b * .15, s * (L / 2 + .02), .9, b * 1.45, s * (L / 2 + .1), 0, b * 1.7]; facettes('toile', Q, [0, 1, 2, 0, 2, 3, 0, 3, 4], { c, double: 1, v: .9 }); barre('toile', [s * L / 2, he, b * (Z - .1)], [s * (L / 2 + 1.2), 0, b * (Z + .6)], .01, { c: 0x5a5444, n: 3 }); } cyl('acier', s * (L / 2 - .1), 0, 0, .03, .03, hr - .05, { n: 6, c: 0x4b4d40 }); colCyl(s * (L / 2 - .1), 0, 0, .04, hr, 'metal', 2); }
    for (const b of [-1, 1]) { for (let i = 0; i <= 3; i++) { const x = -L / 2 + L * i / 3; barre('toile', [x, he, b * (Z - .1)], [x, 0, b * (Z + 1.1)], .01, { c: 0x5a5444, n: 3 }); } col(0, 0, b * (Z - .04), L, he, .1, 'terre', 7); for (const s of [-1, 1]) col(s * L / 2, 0, b * 2.05, .1, 1.7, 1, 'terre', 7); }
    const q = 1 / Math.hypot(1, (hr - he) / Z), pe = (hr - he) / Z, Y = versMonde(0, 0, 0).y; col(0, he, 0, L, hr - he, Z * 2, 'terre', 6, { pl: [[0, q, pe * q, (hr + Y) * q], [0, q, -pe * q, (hr + Y) * q]] });
    const p = versMonde(0, 0, 0), e = m.elements; emprises.push({ x: p.x, z: p.z, hx: L / 2 - .2, hz: Z - .15, c: e[0], s: -e[2], nom: 'tente' });
    const g = lum; lum = eclairage([-1, 1].map(s => { const j = versMonde(s * L / 2, 1.2, 0); return { x: j.x, y: j.y, z: j.z, nx: -s * e[0], nz: -s * e[2], a: 4.5 }; }), [], .3); enCouche('i', dedans); lum = g;
  }
  function mirador() {
    const c = 0x5d4d3b, H0 = 5; for (const a of [-1, 1]) for (const b of [-1, 1]) { barre('planches', [a * 1.6, -.2, b * 1.6], [a * 1.15, H0 + 2.4, b * 1.15], .1, { c, n: 6 }); colCyl(a * 1.5, 0, b * 1.5, .14, 3, 'bois'); }
    for (const y of [.4, 2.6]) for (let i = 0; i < 4; i++) placer(0, 0, 0, i * Math.PI / 2, () => { const w = y0 => 1.6 - .45 * y0 / 7.4; barre('planches', [-w(y), y, w(y)], [w(y + 2), y + 2, w(y + 2)], .05, { c, n: 4 }); barre('planches', [w(y), y, w(y)], [-w(y + 2), y + 2, w(y + 2)], .05, { c, n: 4 }); });
    boite('planches', 0, H0, 0, 3.2, .12, 3.2, { c, col: 'bois' }); for (let i = 0; i < 4; i++) placer(0, H0 + .12, 0, i * Math.PI / 2, () => { if (i === 2) { placer(1, 0, 1.5, 0, () => sacs(1, 5)); return; } placer(0, 0, 1.45, 0, () => sacs(3, 5)); }); placer(0, H0 + 2.3, 0, 0, () => { boite('tole', 0, 0, 0, 3.6, .06, 3.6, { c: 0x5b5a4c, rx: .08 }); }); placer(1.2, H0 + 1.15, 1.4, .6, () => { cyl('peinture', 0, 0, 0, .16, .22, .3, { rx: Math.PI / 2 + .3, n: 14, c: 0x3a3d34 }); });
    for (const s of [-1, 1]) barre('planches', [s * .25, 0, -2.3], [s * .25, H0 + .8, -1.6], .04, { c }); for (let i = 0; i < 15; i++) { const t = i / 15; barre('planches', [-.25, .3 + t * 5, -2.27 + t * .62], [.25, .3 + t * 5, -2.27 + t * .62], .022, { c }); }
  }

  /* ================= 8. LIEUX ================= */
  function ruban(axe, a, b, dem) { /* chaussée épousant les mailles du terrain */
    const g = alea() * 90; for (let p = a; p < b; p += PAS) {
      const x = axe === 'x' ? p : 0, z = axe === 'x' ? 0 : p; bloc = Math.floor(x / 100) + ',' + Math.floor(z / 100); const l = lotDe('asphalte'), E = 4, bo = (q, s) => dem + (bruit(q * .37 + g, s * 9 + 20, 0, 501) - .6) * .7, b0 = l.p.length / 3;
      for (const q of [p, p + PAS]) for (const [f, k] of [[-1, .55], [-.92, .8], [-.55, 1.05], [-.22, .92], [.22, .92], [.55, 1.05], [.92, .8], [1, .55]]) { const o = f * bo(q, Math.sign(f)), X = axe === 'x' ? q : o, Z = axe === 'x' ? o : q, t = k * (.8 + .4 * fbm(q * .16 + g, f * 1.7, 3, 0, 502)); S(l, X, hauteur(X, Z) + (Math.abs(f) === 1 ? -.015 : .03), Z, 0, 1, 0, q / E, o / E, [t * 1.05, t, t * .93], 1); }
      for (let i = 0; i < 7; i++) { const A = b0 + i, D = A + 8; axe === 'x' ? l.i.push(A, A + 1, D + 1, A, D + 1, D) : l.i.push(A, D + 1, A + 1, A, D, D + 1); }
    }
  }
  function marque(x, z, l, p, k = .7) { const y = hauteur(x, z) + .034, c = 0xa5a090; bloc = Math.floor(x / 100) + ',' + Math.floor(z / 100); facette('asphalte', [x - l / 2, y, z + p / 2], [1, 0, 0], [0, 0, -1], l, p, { c, v: k, sub: 1.2, cf: (u, v) => .55 + .7 * bruit(u * 2 + x, z, 0, 55) }); }
  function routes() {
    ruban('x', -DEMI, DEMI, 3.3); ruban('z', 3.2, DEMI, 3.1); ruban('z', -142.5, -3.2, 3.1);
    for (let p = -192; p < 192; p += 5.2) { if (Math.abs(p) > 6 && alea() < .8) marque(p, 0, 2.3, .12); if (Math.abs(p) > 7 && p > -138 && alea() < .7) marque(0, p, .12, 2.3); } for (let i = 0; i < 7; i++) marque(-9, -2.7 + i * .9, 2.6, .5, .8); for (const s of [-1, 1]) marque(s * 1.6, s * 4.4, 2.6, .35, .8);
    /* trottoirs descellés */
    const T = [['x', 6, 62], ['x', -64, -6], ['z', 6, 46], ['z', -46, -6]]; for (const [ax, a, b] of T) for (const s of [-1, 1]) { for (let p = a; p < b; p += 2) { if (alea() < .06) continue; const x = ax === 'x' ? p + 1 : s * 4.05, z = ax === 'x' ? s * 4.05 : p + 1; objet(x, z, ax === 'x' ? 0 : Math.PI / 2, () => boite('beton', 0, -.1, 0, 1.985, .23 + entre(-.012, .012), 1.5, { c: 0x7a766b, v: entre(.85, 1.1), rx: entre(-.008, .008), rz: entre(-.006, .006), b: .02, f: 'b' })); } objet(ax === 'x' ? (a + b) / 2 : s * 4.05, ax === 'x' ? s * 4.05 : (a + b) / 2, ax === 'x' ? 0 : Math.PI / 2, () => col(0, -.2, 0, b - a, .33, 1.5, 'pierre', 10)); }
  }
  const V = { compacte: [0x6d3a30, 0x4c5f6b, 0x8d8a7e, 0x5d6650], berline: [0x3b434a, 0x7c786c, 0x4f3a34], break: [0x5a4a3a, 0x59696a, 0x7d7a6e], fourgon: [0x9a978b, 0x6d6a5e] };
  function epave(x, z, r, type, o = {}) { objet(x, z, r, () => { voiture(type, o.c || choix(V[type]), Object.assign({ creve: alea() < .7 ? 1 : 0 }, o)); if (alea() < .55) { const G = GABARITS[type]; butin(-G.L / 2 - .35, .02, entre(-.4, .4), o.but || (alea() < .6 ? 'maison' : 'atelier')); } }); }

  function village() {
    const MA = [
      { x: 36, z: -12.3, r: .03, L: 10.6, P: 8.2, plan: 'A', m: 1, c: 0xa89a7f, volet: 0x4f6a78, toitC: 0x7a4635, etage: 1, lierre: 1 },
      { x: 52.5, z: -13.4, r: -.05, L: 9.8, P: 8, plan: 'B', m: -1, mur: 'pierre', c: 0x8a806b, volet: 0x6a3a30, toitC: 0x6d4636, auvent: 1 },
      { x: -37.5, z: -12.6, r: -.03, L: 11, P: 8.4, plan: 'B', m: 1, c: 0xb0a68e, volet: 0x54684f, toitC: 0x7f4a38, etage: 1 },
      { x: -55, z: -13.6, r: .06, L: 10, P: 8, plan: 'A', m: -1, mur: 'pierre', c: 0x857b68, volet: 0x5a6b74, toitC: 0x68493c, lierre: 1.6 },
      { x: 37, z: 12.8, r: Math.PI - .04, L: 10.4, P: 8.2, plan: 'B', m: 1, c: 0x9e8f7a, volet: 0x7a4436, toitC: 0x74432f, auvent: 1 },
      { x: 54, z: 13.6, r: Math.PI + .06, L: 10.8, P: 8.4, plan: 'A', m: 1, c: 0xaaa393, volet: 0x3f5a52, toitC: 0x7b4b3b, etage: 1 },
      { x: -37, z: 12.8, r: Math.PI + .02, L: 10.4, P: 8, plan: 'A', m: -1, mur: 'pierre', c: 0x8d8370, volet: 0x6d6a4a, toitC: 0x704534 },
      { x: -54, z: 14, r: Math.PI - .07, L: 10, P: 8.2, plan: 'B', m: -1, c: 0xa89880, volet: 0x4c5d70, toitC: 0x7d4d3a, lierre: 1 },
      { x: 12.6, z: -38, r: -Math.PI / 2 + .03, L: 10.4, P: 8, plan: 'A', m: 1, c: 0xa39a86, volet: 0x6a3f34, toitC: 0x6f4433, etage: 1 },
      { x: -13, z: -52, r: Math.PI / 2 - .05, L: 9.8, P: 8, plan: 'B', m: 1, mur: 'pierre', c: 0x877d6a, volet: 0x4e6456, toitC: 0x66463a, lierre: 1.4 },
      { x: -13, z: 40, r: Math.PI / 2 + .04, L: 10.6, P: 8.2, plan: 'A', m: -1, c: 0xaca08a, volet: 0x55707a, toitC: 0x79492f, auvent: 1 },
      { x: 13.2, z: 38, r: -Math.PI / 2 - .03, L: 10.2, P: 8.2, plan: 'B', m: -1, c: 0x9f927c, volet: 0x5b4a3a, toitC: 0x73462f, etage: 1 }
    ];
    for (const o of MA) objet(o.x, o.z, o.r, () => {
      maison(o); const d = o.P / 2, D2 = o.L / 2;
      /* devant : muret ou clôture avec passage ; derrière : jardin */
      placer(0, 0, d + 2.5, 0, () => { if (o.x * o.x + o.z * o.z > 900) for (const s of [-1, 1]) placer(s * (D2 / 2 + 1), 0, 0, 0, () => alea() < .6 ? muret(D2 - 1.4, .8, .3, { ruine: alea() < .3 }) : clotureBois(D2 - 1.4)); });
      placer(0, 0, -d - 9, 0, () => { const k = alea() < .5; for (const s of [-1, 1]) placer(s * (D2 + 1.2), 0, 1, Math.PI / 2, () => k ? palissade(11) : clotureBois(11)); placer(-1.5, 0, -4.4, 0, () => k ? palissade(o.L - 2) : clotureBois(o.L - 2)); placer((alea() < .5 ? -1 : 1) * (D2 - 1.2), 0, -2, entre(-.1, .1), () => abri(choix([0x5d4d3b, 0x4f5a4a, 0x6a5a45])));
        if (alea() < .6) placer(0, 0, 0, 0, () => { for (let i = 0; i < 4; i++) { tasRang(i * .9 - 1.3); } }); else placer(.5, 0, 1, .2, () => { for (const s of [-1, 1]) { cyl('acier', s * 1.9, 0, 0, .03, .03, 1.9, { n: 6 }); barre('acier', [s * 1.9, 1.85, -.4], [s * 1.9, 1.85, .4], .02, {}); } for (const z of [-.3, .3]) barre('toile', [-1.9, 1.85, z], [1.9, 1.78, z], .006, { c: 0x8a8a82, n: 3 }); const P = [], I = []; for (let i = 0; i <= 8; i++) for (const y of [1.8, .8]) P.push(-1 + i * .16, y - .02 * i * (y > 1 ? 1 : 0), .3 + Math.sin(i * 1.7) * .06); for (let i = 0; i < 8; i++) { const a = i * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); } facettes('toile', P, I, { c: 0xa09a88, double: 1, pli: 70 }); }); });
      placer(-D2 * .75, 0, -d - .35, Math.PI, () => { if (alea() < .6) F.buches(1.8, .9); else fut(0x46555a); }); placer(D2 + .7, 0, d - 1.2, 0, () => { poubelle(); if (alea() < .5) placer(.1, 0, -.8, 0, poubelle); }); if (alea() < .5) placer(D2 * .55, 0, d + .5, 0, () => boite('planches', 0, .38, 0, 1.4, .06, .34, { c: 0x6b5a44 }));
    });
    objet(-17, -27, .015, eglise); objet(17, -14, 0, superette); objet(17, 14.2, Math.PI, gendarmerie); objet(-17, 14.8, Math.PI, clinique);
    /* place de l'église, pompe, bancs, cimetière */
    objet(-7.6, -10, .4, () => { pompe(); }); for (const [x, z, r] of [[-12, -8.2, 0], [-20, -8.2, .1]]) objet(x, z, r, () => { for (const s of [-1, 1]) boite('pierre', s * .7, 0, 0, .12, .42, .42, {}); for (const p of [-.13, 0, .13]) boite('planches', 0, .42, p, 1.8, .05, .11, { c: 0x5f6a4e }); col(0, 0, 0, 1.8, .47, .45, 'bois'); });
    for (let i = 0; i < 16; i++) { const a = Math.floor(i / 4), b = i % 4; if (alea() < .1) continue; objet(-30.5 - a * 1.9 + entre(-.12, .12), -36 + b * 3.1 - 14, entre(-.08, .08), () => { boite('beton', 0, 0, .7, .85, .16, 1.8, { c: 0x6d6b62, b: .02, rz: entre(-.03, .03) }); const k = alea(); if (k < .6) boite('pierre', 0, 0, -.3, .75, 1.05, .14, { c: 0x77736a, rx: entre(-.1, .06), b: .03 }); else { boite('pierre', 0, .15, -.3, .13, 1.3, .13, { c: 0x77736a, rz: entre(-.06, .06) }); boite('pierre', 0, .95, -.3, .62, .13, .13, { c: 0x77736a, rz: entre(-.06, .06) }); } col(0, 0, .2, .85, .9, 2, 'pierre', 3); }); } objet(-33.5, -53.4, 0, () => muret(11, .9)); objet(-39, -46, Math.PI / 2, () => muret(15, .9)); objet(-28, -48, Math.PI / 2, () => muret(9, .9));
    /* route : panneau d'entrée, véhicules, barrage, mobilier urbain */
    objet(70, -5, Math.PI / 2 - .06, () => panneau('valseche', 1.9, .48, { y: 1.35 })); objet(-70, 5, -Math.PI / 2, () => panneau('valseche', 1.9, .48, { y: 1.35 })); objet(-5, 66, .05, () => panneau('valseche', 1.9, .48, { y: 1.35 }), hauteur(-5, 66)); objet(4.7, 5, Math.PI / 2, () => panneau('stop', .7, .7, { y: 1.8 }));
    epave(75.5, -1.8, 2.75, 'compacte', { c: 0x6d3a30 }); epave(63.5, 2, .12, 'break'); epave(44, -1.6, 3.3, 'berline'); epave(27.5, 1.3, .5, 'compacte', { brule: 1 }); epave(6.5, 7.2, 1.1, 'fourgon', { c: 0x33476a, but: 'police' }); epave(-3, -8.5, 1.7, 'break'); epave(-26, 1.9, 3.05, 'compacte'); epave(-47, -1.5, .2, 'fourgon'); epave(-66, 1.2, 2.5, 'berline', { brule: 1 }); epave(1.8, 27, 1.45, 'compacte'); epave(-1.7, -28, 1.7, 'berline'); epave(1.6, -62, 1.4, 'break'); epave(29.8, -9.5, 1.55, 'compacte'); epave(-29.5, 9.8, 1.6, 'break'); epave(45.2, 10.5, 1.5, 'compacte'); epave(-1.6, 56, 1.66, 'fourgon');
    objet(-7, 1.2, Math.PI / 2, () => { sacs(3, 4); placer(2.6, 0, .4, .3, () => sacs(1.6, 3)); }); objet(6.2, -5.6, .4, () => bloc_beton(2)); objet(5.4, -8, -.2, () => bloc_beton(2)); objet(-5.5, 6, 1.1, () => F.caisseMili('police'));
    for (const x of [-60, -44, -28, 28, 45, 61]) objet(x, -5.2, entre(-.05, .05), () => placer(0, 0, 0, 0, lampadaire, 0, alea() < .2 ? .14 : 0)); for (const z of [-46, -28, 24, 48]) objet(5.2, z, -Math.PI / 2, lampadaire);
    objet(26.5, -7.6, .1, benne); objet(27.2, 9.4, Math.PI / 2, benne); objet(-27.3, -20, .3, benne); objet(30, 6.2, Math.PI, () => { /* abribus */ for (const x of [-1.5, 1.5]) for (const z of [-.6, .6]) cyl('acier', x, 0, z, .035, .035, 2.4, { n: 6, c: 0x3f4a44 }); boite('peinture', 0, 2.4, 0, 3.3, .07, 1.5, { c: 0x4a5a50 }); facette('verre', [-1.5, .3, -.6], [1, 0, 0], [0, 1, 0], 3, 1.9, {}); boite('planches', 0, .42, -.38, 2.6, .05, .34, { c: 0x6b5a44 }); affiche('avis2', 1.1, 1, -.57, .6, .8); col(0, 0, -.6, 3, 2.3, .06, 'verre', 3); col(0, 0, -.38, 2.6, .47, .34, 'bois'); });
    for (const [x, z, r, n] of [[9.2, -8.42, 0, 'avis1'], [-8.86, 14, Math.PI / 2, 'avis2'], [24.55, 13, Math.PI / 2, 'avis3']]) objet(x, z, r, () => affiche(n, 0, 1.25, .04, .6, .8));
    for (const [x, z] of [[20, -5], [-14, 6], [40, 5.4], [-40, -5.8], [6, 20], [-6, -20], [57, -5]]) objet(x, z, 0, () => F.detritus(9, 1.6)); for (const [x, z, s] of [[24, -7.2, .7], [31, -20, 1], [-8, 22.5, .8]]) objet(x, z, 0, () => tasTerre(s, 'beton')); objet(28.5, -17, .2, () => { palette(4); placer(1.4, 0, .1, .3, () => palette(2)); });
    /* ligne électrique */
    let av = null; for (let x = -190; x <= 190; x += 38) { let A; objet(x + entre(-1, 1), 6.7, Math.PI / 2 + entre(-.05, .05), () => placer(0, 0, 0, 0, () => { A = poteau(); }, 0, entre(-.03, .03))); if (av) tendre(av, A); av = A; }
  }
  const tasRang = z => { for (let i = 0; i < 6; i++) galet('terre', -2.2 + i * .85, -.12, z, 1.05, .34, .5, { c: 0x4d3f2f, e: .9, n: 8, nv: 4 }); for (let i = 0; i < 5; i++) if (alea() < .5) carte(-2 + i * .9, .3, z, .5, .5, alea() * 6, 0, 2, .9); };

  function station() {
    objet(-112, -20, 0, boutique); objet(-109, -10.5, 0, auvent); epave(-106, -7.4, .1, 'compacte'); epave(-117.5, -11, 1.4, 'break', { brule: 1 }); objet(-120.5, -5.5, .3, () => { for (const s of [-1, 1]) cyl('acier', s * .55, 0, -.06, .05, .05, 4.4, { n: 8, c: 0x7f817c }); boite('peinture', 0, 2.1, -.06, 1.35, 2.4, .1, { c: 0x5c5d58, b: .02 }); affiche('prix', 0, 2.15, .0, 1.25, 2.28); colCyl(-.55, 0, 0, .06, 4, 'metal'); colCyl(.55, 0, 0, .06, 4, 'metal'); });
    objet(-101.5, -19, .2, benne); for (const [x, z] of [[-119, -18], [-119.4, -19], [-118.5, -19.4]]) objet(x, z, 0, () => fut(choix([0x6a3426, 0x3f5563]))); objet(-103, -15, .5, () => { palette(2); }); objet(-111, -5.3, 0, () => F.detritus(16, 4)); objet(-110, -27.5, 0, () => palissade(16, 1.9)); objet(-104, -22.5, .2, () => { cyl('peinture', -1.6, .9, 0, .75, .75, 3.2, { rz: -Math.PI / 2, n: 20, c: 0x9a978b }); for (const s of [-1, 1]) boite('beton', s * 1, 0, 0, .3, .4, 1.2, {}); col(0, 0, 0, 3.2, 1.7, 1.5, 'metal'); });
  }
  function ferme() {
    objet(103, -106, Math.PI / 2 + .03, () => { maison({ L: 11.6, P: 8.6, plan: 'A', m: 1, mur: 'pierre', c: 0x857a66, volet: 0x4f6350, toitC: 0x6c4535, etage: 1, lierre: 1.5, auvent: 1 }); }); objet(135, -107, -Math.PI / 2 - .04, grange); objet(140.5, -90, 0, silo); objet(122, -101, 2.2, () => { tracteur(); butin(-1.9, .02, 0, 'atelier'); }); objet(112.5, -117, .1, () => { pompe(); });
    for (const [x, z, r] of [[128, -84, .3], [129.6, -83.2, .5], [131.4, -84.5, 1.2], [128.8, -81.6, 0], [92, -82, .4], [89, -76, 1.6], [98, -78, 2.4]]) objet(x, z, r, balle); objet(118, -119.5, 0, () => { abri(); placer(4, 0, 0, .1, () => { F.buches(2.6, 1.3); }); placer(7.4, 0, .4, 0, () => { palette(3); }); }); objet(107, -85, Math.PI / 2, () => panneau('ferme', 1.7, .62, { y: 1 }));
    for (const [x, z, l, r] of [[112, -124, 40, 0], [150, -103, 38, Math.PI / 2], [139, -78.5, 22, 0], [98, -86.5, 14, .12]]) objet(x, z, r, () => clotureBois(l)); for (const [x, z] of [[110, -99], [111, -98.4], [124.6, -112]]) objet(x, z, 0, () => fut()); epave(110.5, -90, 1.9, 'break', { but: 'ferme' }); objet(125, -93, 0, () => { for (const [x, z, s] of [[0, 0, 1], [1.2, .7, .7], [-1.1, -.6, .75], [.3, -1.2, .6]]) galet('foin', x, -.5 * s, z, 3.4 * s, 2.3 * s, 3 * s, { e: 1, n: 18, nv: 10, r: x, f: (a, b, c) => .72 + .6 * fbm(a * 3 + x, c * 3 + b * 2, 3, 0, 403), ao: .5 }); colCyl(0, 0, 0, 1.6, 1.5, 'terre'); });
    objet(116.5, -112, .2, () => { boite('pierre', 0, 0, 0, 2.2, .55, .8, { ao: .5 }); boite('verre', 0, .45, 0, 1.9, .01, .55, { c: 0x2c3a34 }); boite('beton', 0, .56, 0, 1.9, .002, .55, { c: 0x37392f }); col(0, 0, 0, 2.2, .57, .8, 'pierre'); butin(.8, .57, .2, 'ferme'); }); objet(126.5, -104, .4, () => { F.caisseBois(.8); butin(0, .65, 0, 'ferme'); }); objet(108.5, -111, 0, () => butin(0, .02, 0, 'ferme'));
  }
  function camp() {
    const X0 = -161, X1 = -99, Z0 = -142, Z1 = -89, G = (x, z, l, r, o) => objet(x, z, r, () => grillage(l, 2.4, Object.assign({ barbele: 1, troue: 1 }, o)));
    G((X0 - 127.5) / 2, Z1, -127.5 - X0, 0); G((-120.5 + X1) / 2, Z1, X1 + 120.5, 0); G((X0 + X1) / 2, Z0, X1 - X0, Math.PI); G(X0, (Z0 + Z1) / 2, Z1 - Z0, -Math.PI / 2); G(X1, (Z0 - 115.5) / 2, -115.5 - Z0, Math.PI / 2); G(X1, (-108.5 + Z1) / 2, Z1 + 108.5, Math.PI / 2);
    const V0 = 0x666c4d, V1 = 0x6e7154;
    for (const [x, z, r, t] of [[-147, -133, .02, 0], [-147, -123.5, -.03, 1], [-147, -114, .03, 0], [-109, -124.5, .04, 2]]) objet(x, z, r, () => { tente(9, choix([V0, V1]), () => { if (t === 2) { for (const s of [-1, 1]) for (const x of [-2.8, 0]) placer(x, 0, s * 1.85, Math.PI / 2, () => F.litHopital()); placer(2.6, 0, -1.8, 0, () => F.chariot()); placer(2.8, 0, 1.8, 0, () => F.caisseMili('medical')); butin(3.6, .02, -1.6, 'medical'); } else if (t === 1) { placer(-1, 0, 0, 0, () => { F.table(2, .9, 4); points.pieces[2] = versMonde(.35, .77, .05); butin(-.8, .77, .2, 'militaire'); }); placer(3, 0, -1.9, 0, () => F.casiers(3, 'militaire')); placer(2.8, 0, 1.85, .1, () => F.caisseMili()); placer(-3.4, 0, 1.8, 0, () => F.caisseMili()); } else { for (const s of [-1, 1]) for (const x of [-2.9, -.4, 2.1]) if (alea() < .85) placer(x, 0, s * 1.9, Math.PI / 2 + entre(-.08, .08), () => F.litCamp()); placer(3.8, 0, 1.7, .3, () => F.caisseMili()); } placer(0, 0, 0, 0, () => F.detritus(9, 1.6)); }); });
    objet(-117, -137, .03, () => { conteneur(0x4d5540, true); placer(-2, .16, -.6, 0, () => F.caisseMili()); placer(-1.9, .16, .6, .1, () => F.caisseMili()); placer(-.2, .16, -.7, 0, () => F.caisseMili()); }); objet(-108.4, -136.6, -.05, () => conteneur(0x6a4032, false)); objet(-125.5, -137.4, .05, () => conteneur(0x3f515a, true)); objet(-108.2, -133.8, -.04, () => conteneur(0x5a5a4c, false));
    objet(-133, -104, .35, camion); objet(-103.5, -93.5, 0, mirador); objet(-156.5, -93.5, Math.PI / 2, mirador); objet(-129.5, -91.5, .1, () => { sacs(3.2, 6); placer(-1.7, 0, -.9, Math.PI / 2, () => sacs(1.6, 6)); placer(-.2, 0, -1, 0, () => butin(0, .02, 0, 'militaire')); }); objet(-118.5, -91.5, -.1, () => sacs(3, 6)); objet(-118.7, -86.5, .15, () => panneau('danger', 1.3, .82, { y: 1.1 })); objet(-124.8, -84.2, .5, () => { barre('peinture', [-2.8, 1, 0], [2.4, 1.6, 0], .05, { c: 0xa8a294 }); boite('beton', -2.8, 0, 0, .4, 1.05, .4, { col: 'pierre' }); });
    for (const [x, z, r] of [[-137, -127, .2], [-136.2, -127.9, .1], [-128, -128, .5], [-139, -100, 1.2], [-113, -114, .3]]) objet(x, z, r, () => { F.caisseMili(); if (alea() < .4) placer(0, .47, 0, .1, () => F.caisseMili(null)); }); for (const [x, z] of [[-138, -108], [-138.7, -107.2], [-137.9, -106.6], [-104, -118]]) objet(x, z, 0, () => fut(0x4a5038));
    objet(-128, -118, .1, () => { boite('peinture', 0, .25, 0, 2.2, 1.1, 1, { c: 0x5a5f48, b: .04, ao: .6 }); for (let i = 0; i < 7; i++) boite('toile', -.6 + i * .12, .5, .51, .05, .6, .01, { c: 0x141511 }); cyl('acier', .8, 1.35, 0, .05, .05, .5, { n: 8 }); for (const s of [-1, 1]) placer(.2, .22, s * .52, Math.PI / 2, () => pneu(.22, .14)); col(0, 0, 0, 2.2, 1.35, 1.05, 'metal'); }); objet(-122.5, -121, 0, () => { for (let i = 0; i < 3; i++) { const a = i * 2.1; barre('acier', [Math.sin(a) * .8, 0, Math.cos(a) * .8], [0, 1.2, 0], .025, { c: 0x4a4d40 }); } cyl('acier', 0, 1, 0, .035, .035, 3, { n: 6, c: 0x4a4d40 }); for (const s of [-1, 1]) placer(s * .35, 3.9, 0, s * .3, () => { boite('peinture', 0, 0, 0, .5, .36, .16, { c: 0x3a3d34, b: .02 }); boite('verre', 0, .04, .085, .42, .28, .01, { c: 0xcfd2c6 }); }); colCyl(0, 0, 0, .1, 3, 'metal'); });
    for (const [x, z, l, r, n] of [[-131, -110, 4, 1.2, 4], [-141, -106, 3, .2, 5], [-114, -106, 4, .1, 4]]) objet(x, z, r, () => sacs(l, n)); epave(-112, -97, 2.9, 'fourgon', { c: 0x4a5138, but: 'militaire' }); objet(-125, -112, 0, () => F.detritus(16, 4));
  }
  function radio() {
    objet(-8, -173, 0, localRadio); objet(9, -174, .1, () => pylone()); for (const [x, z, l, r] of [[-11, -145, 16, 0], [11, -145, 16, 0], [0, -186, 38, Math.PI], [-19, -165.5, 41, -Math.PI / 2], [19, -165.5, 41, Math.PI / 2]]) objet(x, z, r, () => grillage(l, 2.1, { troue: 1 })); objet(5, -143.8, .1, () => panneau('radio', 1.4, .44, { y: 1.1 }));
    objet(1, -171, 0, () => { boite('beton', 0, 0, 0, 2, .12, 1.4, {}); boite('peinture', 0, .12, 0, 1.7, 1.2, 1, { c: 0x5f6a5c, b: .03, ao: .7 }); for (let i = 0; i < 6; i++) boite('toile', -.5 + i * .14, .4, .51, .06, .6, .01, { c: 0x141511 }); col(0, 0, 0, 1.8, 1.32, 1.1, 'metal'); }); epave(13.2, -153, 1.2, 'fourgon', { but: 'atelier' }); for (const [x, z] of [[-15, -160], [-15.6, -161]]) objet(x, z, 0, () => fut()); objet(14, -164, .3, () => { cyl('planches', 0, 0, 0, .7, .7, .08, { n: 20 }); cyl('toile', 0, .08, 0, .4, .4, .5, { n: 16, c: 0x1c1c1b }); cyl('planches', 0, .58, 0, .7, .7, .08, { n: 20 }); colCyl(0, 0, 0, .7, .66, 'bois'); butin(.1, .665, .1, 'atelier'); });
    objet(-14.5, -152, .2, () => { sacs(2.6, 4); placer(0, 0, -.8, 0, () => butin(.3, .02, 0, 'militaire')); });
  }
  const ponts = [];
  function etang() {
    objet(61.5, 101, Math.PI / 2 + .05, cabane); objet(80, 108, 0, () => { placer(0, .02, 0, 0, () => { for (let i = 0; i < 58; i++) if (alea() > .05) boite('planches', -7 + i * .245, 0, entre(-.03, .03), .215, .05, 1.7, { c: 0x6d6150, v: entre(.75, 1.15), rz: entre(-.012, .012) }); for (const s of [-1, 1]) { boite('planches', 0, -.12, s * .65, 14.2, .12, .1, { c: 0x4d4336 }); for (let i = 0; i < 6; i++) cyl('ecorce', -6.6 + i * 2.7, -3.2, s * .85, .09, .08, 3.2 + (i % 2 ? .9 : .15), { n: 8, c: 0x4a4034 }); } col(0, -.12, 0, 14.2, .17, 1.8, 'bois', 10); }); butin(6, .08, .3, 'maison'); }, 0); ponts.push({ x0: 72.7, x1: 87.3, z0: 107.1, z1: 108.9 });
    objet(74.6, 100.4, .9, () => { const P = [], I = [], n = 10, k = 6; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1, w = .62 * Math.pow(1 - Math.abs(t) ** 2.4, .6) + .03; for (let j = 0; j <= k; j++) { const a = (j / k - .5) * 2; P.push(t * 1.9, .5 * Math.pow(Math.abs(a), 1.8) + .12 * t * t + .04, w * a); } } for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = i * (k + 1) + j; I.push(a, a + 1, a + k + 2, a, a + k + 2, a + k + 1); } facettes('planches', P, I, { c: 0x5a6a62, double: 1, pli: 60 }); for (const x of [-.8, .5]) boite('planches', x, .34, 0, .24, .04, 1, { c: 0x6b5a44 }); col(0, 0, 0, 3.4, .5, 1, 'bois'); butin(0, .16, 0, 'maison'); });
    objet(66, 97, .3, () => F.buches(2, 1)); objet(57, 107, .2, () => { abri(); }); objet(70, 112, 1, () => { rocher(1.1); }); for (let i = 0; i < 26; i++) { const a = alea() * 6.28, r = LAC.r + entre(-2, 7), x = LAC.x + Math.cos(a) * r, z = LAC.z + Math.sin(a) * r; if (x < 78 && z > 94 && z < 114) continue; objet(x, z, 0, () => rocher(entre(.25, 1.1))); }
  }
  function camping() {
    objet(-129, 122, Math.PI / 2 + .1, sanitaires); objet(-100, 91, -.4, () => panneau('camping', 1.8, .68, { y: 1.1 })); for (const [x, z, r, a, c] of [[-122, 100, .5, 1, 0xa9a48f], [-125, 111, .15, 0, 0x9a9f98], [-115, 127, 2.9, 1, 0xa79a80], [-101, 125, -2.7, 1, 0xa5a598], [-92, 106, -1.2, 0, 0x9c9480]]) objet(x, z, r, () => { caravane({ auvent: a, c }); placer(1.5, 0, 2, 0, () => butin(0, .02, .3, alea() < .5 ? 'cuisine' : 'maison')); placer(-1.9, 0, 1.7, 0, () => { if (alea() < .6) { F.caisseBois(.5); butin(0, .41, 0, 'maison'); } }); });
    for (const [x, z, r, c, e] of [[-112, 116, .3, 0x7a5a34, 0], [-106, 114.5, -.5, 0x4a5f6a, 1], [-115, 108, 1.2, 0x5f6a45, 0], [-97, 116, 2.6, 0x7a3f34, 0]]) objet(x, z, r, () => tenteIgloo(c, { effondree: e })); objet(-108.5, 110.5, 0, () => { for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; galet('pierre', Math.sin(a) * .55, -.05, Math.cos(a) * .55, .28, .24, .24, { r: a, c: 0x55524a, e: .8 }); } cyl('terre', 0, 0, 0, .5, .5, .03, { c: 0x1d1b19, n: 12 }); for (let i = 0; i < 4; i++) barre('ecorce', [Math.sin(i * 1.6) * .4, .03, Math.cos(i * 1.6) * .4], [0, .2, 0], .04, { c: 0x201b17 }); for (const [x, z, r] of [[1.8, .3, 1.5], [-1.5, 1.2, .7]]) placer(x, 0, z, r, () => { cyl('ecorce', -.8, .2, 0, .2, .18, 1.6, { rz: -Math.PI / 2, n: 9 }); col(0, 0, 0, 1.6, .4, .4, 'bois'); }); });
    for (const [x, z, r] of [[-119, 117, .4], [-104, 104, 1.1]]) objet(x, z, r, () => { boite('planches', 0, .72, 0, 1.8, .06, .75, { c: 0x6b5a44 }); for (const s of [-1, 1]) { boite('planches', 0, .42, s * .72, 1.8, .05, .28, { c: 0x6b5a44 }); for (const b of [-1, 1]) barre('planches', [s * .7, 0, b * .7], [s * .7, .74, b * .2], .04, { c: 0x5a4a38, n: 4 }); } col(0, 0, 0, 1.8, .78, 1.6, 'bois'); butin(.3, .785, 0, 'cuisine'); }); objet(-97, 98.5, .4, pompe); epave(-95, 121, .7, 'break'); epave(-119, 93, 2, 'compacte'); objet(-88, 98, .2, benne); objet(-108, 122, 0, () => F.detritus(16, 4)); objet(-110, 134.5, 0, () => clotureBois(40)); objet(-138, 113, Math.PI / 2, () => clotureBois(36));
  }
  function barrages() {
    for (const [x, z, r] of [[182, 0, 0], [-182, 0, Math.PI], [0, 182, -Math.PI / 2]]) objet(x, z, r, () => { for (let i = 0; i < 4; i++) placer(entre(-.3, .3) - 1, 0, -3.6 + i * 2.4, entre(-.12, .12), () => bloc_beton(2.1)); placer(-3.6, 0, 1.6, -Math.PI / 2, () => panneau('barree', 1.5, .47, { y: .9 })); placer(2.6, 0, -1.5, .4, () => voiture('berline', 0x4a4a44, { brule: 1, creve: 1 })); placer(2.6, 0, 2.7, 1.3, () => voiture('fourgon', 0x77756a, { creve: 1 })); placer(7, 0, 0, .15, () => tronc(13, .34)); placer(-2.4, 0, -4.6, .2, () => sacs(2.6, 4)); placer(-3, 0, -2, 0, () => F.detritus(8, 1.4)); }, Math.max(hauteur(x, z) - .05, 0));
  }
  function sauvage() { /* petites trouvailles hors des chemins */
    for (const [x, z, r] of [[-60, -80, .4], [52, -70, 2], [-150, 40, 1], [150, 45, 2.6], [40, 160, .3], [-45, 165, 1.4]]) objet(x, z, r, () => { const c = 0x5d4d3b; for (const a of [-1, 1]) for (const b of [-1, 1]) { barre('planches', [a * .9, -.4, b * .9], [a * .65, 4.6, b * .65], .06, { c }); colCyl(a * .85, 0, b * .85, .08, 3, 'bois'); } boite('planches', 0, 3, 0, 1.6, .08, 1.6, { c, col: 'bois' }); for (let i = 0; i < 4; i++) if (i !== 2) placer(0, 3.1, 0, i * Math.PI / 2, () => boite('planches', 0, .1, .72, 1.5, .75, .04, { c })); boite('tole', 0, 4.6, 0, 1.9, .05, 1.9, { c: 0x5b5a4c, rx: .15 }); for (const s of [-1, 1]) barre('planches', [s * .22, 0, -1.8], [s * .22, 3.4, -.75], .035, { c }); for (let i = 0; i < 10; i++) barre('planches', [-.22, .3 + i * .3, -1.7 + i * .093], [.22, .3 + i * .3, -1.7 + i * .093], .02, { c }); butin(.2, .03, .3, alea() < .5 ? 'maison' : 'atelier'); });
    for (let i = 0; i < 46; i++) { const x = entre(-185, 185), z = entre(-185, 185); if (distRoute(x, z) < 9 || distChemin(x, z) < 4 || platitude(x, z) > .3) continue; objet(x, z, alea() * 6, () => { if (alea() < .62) rocher(entre(.4, 1.8)); else tronc(entre(4, 8), entre(.16, .28)); }); }
  }

  /* ================= 9. VÉGÉTATION ================= */
  const DH = new Uint8Array(NM * NM), arbres = [], buissons = [];
  const foret = (x, z) => { const c = Math.max(Math.abs(x), Math.abs(z)); return borne(lisse(.46, .6, fbm(x * .017 + 31, z * .017 + 7, 3, 0, 601)) + lisse(150, 185, c) * .75); };
  const _tc = [0, 0];
  function degage(x, z, r) { const i0 = caseH(x - r), i1 = caseH(x + r), j0 = caseH(z - r), j1 = caseH(z + r); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (i < 0 || j < 0 || i >= NH || j >= NH) continue; for (let o = j * NH + i, k = hDeb[o]; k < hDeb[o + 1]; k++) if (dedans(corps[hList[k]], x, z, r)) return false; } return true; }
  function semer() {
    const G = new Map(), pris = (x, z, d) => { const i = Math.floor(x / 4), j = Math.floor(z / 4); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = G.get((i + a) * 999 + j + b); if (l) for (const p of l) if (Math.hypot(p[0] - x, p[1] - z) < d) return true; } return false; }, note = (x, z) => { const k = Math.floor(x / 4) * 999 + Math.floor(z / 4); let l = G.get(k); if (!l) G.set(k, l = []); l.push([x, z]); };
    const poser = (x, z, dense) => {
      const pl = platitude(x, z), f = foret(x, z), pr = pl > .3 ? .05 : .035 + .965 * f; if (alea() > pr) return false;
      if (distRoute(x, z) < (dense ? 7.5 : 8.5) || distChemin(x, z) < 3 || eau(x, z) > 0 || Math.hypot(x - points.radio.x, z - points.radio.z - 16) < 10 || pris(x, z, pl > .3 ? 7 : entre(2.4, 4.2)) || !degage(x, z, pl > .3 ? 3.4 : 1.4)) return false;
      const k = fbm(x * .02, z * .02, 2, 0, 620) + entre(-.16, .16), t = pl > .3 ? (alea() < .75 ? 2 : 0) : k > .47 ? (alea() < .5 ? 0 : 1) : alea() < .84 ? 2 : 0;
      arbres.push({ x, z, t, s: (t === 2 ? entre(.75, 1.25) : entre(.72, 1.4)) * (pl > .3 ? .9 : 1), r: alea() * 6.283 }); note(x, z); return true;
    };
    let n = 0; for (let i = 0; i < 26000 && n < 900; i++) if (poser(entre(-LIM, LIM), entre(-LIM, LIM))) n++;
    n = 0; for (let i = 0; i < 16000 && n < 760; i++) { const a = entre(LIM, 252) * (alea() < .5 ? -1 : 1), b = entre(-252, 252), v = alea() < .5; if (poser(v ? a : b, v ? b : a, true)) n++; }
    for (const a of arbres) if (Math.max(Math.abs(a.x), Math.abs(a.z)) < 200) ajouterCorps({ x: a.x, z: a.z, r: (a.t === 2 ? .2 : .19) * a.s, y0: hauteur(a.x, a.z) - .5, y1: hauteur(a.x, a.z) + 5, mat: 'bois', m: 7 });
    for (let i = 0, k = 0; i < 9000 && k < 620; i++) { const x = entre(-200, 200), z = entre(-200, 200), f = foret(x, z), pl = platitude(x, z), li = f > .1 && f < .85 ? .5 : .12; if (alea() > (pl > .3 ? .3 : li) || distRoute(x, z) < 5.4 || distChemin(x, z) < 2.3 || eau(x, z) > 0 || !degage(x, z, .5)) continue; buissons.push({ x, z, t: 3, s: entre(.55, 1.35), r: alea() * 6.283 }); k++; }
  }
  /* géométries d'arbres : une seule matière (planche texArbre), attribut vent = [amplitude, phase] */
  function geoArbre(remplir) {
    const P = [], N = [], U = [], Cc = [], W = [], I = [];
    const v = (x, y, z, nx, ny, nz, u, t, c, w, ph) => { P.push(x, y, z); const l = Math.hypot(nx, ny, nz) || 1; N.push(nx / l, ny / l, nz / l); U.push(u, t); Cc.push(c, c, c); W.push(w, ph); return P.length / 3 - 1; };
    const tube = (A, r, n, k) => { for (let i = 0; i < A.length; i++) for (let j = 0; j <= n; j++) { const a = j / n * 6.283, s = Math.sin(a), c = Math.cos(a), R = r(i / (A.length - 1)); v(A[i][0] + s * R, A[i][1], A[i][2] + c * R, s, .1, c, .76 + .23 * j / n, i % 2 ? .97 : .03, k * mix(.7, 1, borne(A[i][1])), A[i][3] || 0, 0); } const b = P.length / 3 - A.length * (n + 1); for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < n; j++) { const a = b + i * (n + 1) + j, d = a + n + 1; I.push(a, a + 1, d + 1, a, d + 1, d); } };
    remplir({ v, tube, I, nb: () => P.length / 3 });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setAttribute('vent', new THREE.Float32BufferAttribute(W, 2)); g.setIndex(I); return g;
  }
  const geoPin = (graine, H0, bas, fin) => geoArbre(({ v, tube, I }) => {
    const r = hasard(graine), e = (a, b) => a + (b - a) * r(), A = []; for (let i = 0; i <= (fin ? 5 : 2); i++) { const t = i / (fin ? 5 : 2); A.push([Math.sin(t * 2.2) * .12, t * H0 - .3 * (1 - t), Math.sin(t * 3) * .08]); } tube(A, t => .19 * (1 - t) + .025, fin ? 7 : 4, .95);
    const carte = (y, a, L, l, pt, k) => { /* rameau plié en V et retombant */
      const ca = Math.sin(a), sa = Math.cos(a), n = fin ? 2 : 1, ph = r() * 6.28, id = [], cx = Math.sin(y / H0 * 2.2) * .12;
      for (let i = 0; i <= n; i++) { const t = i / n, d = L * t, yy = y + d * pt - .16 * d * t; for (const s of [-1, 0, 1]) { const w = s * l * .5; id.push(v(cx + ca * d + sa * w, yy - Math.abs(s) * l * .16, sa * d - ca * w, ca * .8 + sa * s * .25, .75, sa * .8 - ca * s * .25, .004 + .242 * t, .5 + s * .48, k * mix(.42, 1.08, t), .25 + t, ph)); } }
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const q = i * 3 + j; I.push(id[q], id[q + 3], id[q + 4], id[q], id[q + 4], id[q + 1]); }
    };
    const nb = fin ? 18 : 10; for (let i = 0; i < nb; i++) { const t = i / (nb - 1), y = mix(bas, H0 - .5, Math.pow(t, .92)), L = (2.75 * Math.pow(1 - t, .75) + .42) * e(.82, 1.12), n = fin ? (t < .12 ? 3 : t > .85 ? 4 : 6) : 4, a0 = e(0, 6.28); for (let k = 0; k < n; k++) carte(y + e(-.15, .15), a0 + k / n * 6.283 + e(-.25, .25), L * e(.8, 1.1), L * (fin ? 1.02 : 1.5), mix(-.12, .5, t * t), mix(.72, 1.12, t)); }
    for (let k = 0; k < 2; k++) carte(H0 - .75, k * 1.6, 1, .8, 1.7, 1.1);
  });
  const geoFeuillu = (graine, fin) => geoArbre(({ v, tube, I }) => {
    const r = hasard(graine), e = (a, b) => a + (b - a) * r(); tube([[0, -.3, 0], [.05, 1.4, .04], [-.06, 2.9, .1], [.1, 4.6, 0], [.05, 7, .1, .2]], t => .2 * (1 - t) + .03, fin ? 8 : 5, 1);
    const bouts = []; for (let i = 0; i < (fin ? 8 : 4); i++) { const a = i * 2.4 + e(-.3, .3), y = 2.1 + i * (fin ? .5 : .9), R = e(1.7, 2.7) * (1 - i * .05); const B = []; for (let k = 0; k <= 3; k++) { const t = k / 3; B.push([Math.sin(a) * R * t, y + 1.9 * t + .4 * t * t, Math.cos(a) * R * t, t * .3]); } tube(B, t => .075 * (1 - t) + .014, fin ? 5 : 3, .9); bouts.push(B[2], B[3]); }
    const n = fin ? 128 : 44; for (let i = 0; i < n; i++) {
      let x, y, z; if (i < bouts.length) [x, y, z] = bouts[i]; else { const a = e(0, 6.28), p = Math.acos(e(-.75, 1)), d = Math.pow(r(), .45); x = Math.sin(a) * Math.sin(p) * 2.9 * d; z = Math.cos(a) * Math.sin(p) * 2.9 * d; y = 5.3 + Math.cos(p) * 2.7 * d; }
      const T = (fin ? e(1.15, 1.7) : e(1.9, 2.5)), ry = (r() < .7 ? Math.atan2(x, z) + e(-.8, .8) : e(0, 6.28)), rx = e(-.6, .35), ux = Math.cos(ry), uz = -Math.sin(ry), vx = Math.sin(ry) * Math.sin(rx), vy = Math.cos(rx), vz = Math.cos(ry) * Math.sin(rx), ph = e(0, 6.28), k = mix(.55, 1.1, borne(Math.hypot(x, (y - 5) * 1.1, z) / 3)) * mix(.75, 1.05, borne((y - 2.5) / 4)), id = [];
      for (const [a, b] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) { const X = x + (ux * a + vx * b) * T, Y = y + vy * b * T, Z = z + (uz * a + vz * b) * T; id.push(v(X, Y, Z, X, (Y - 4.4) * 1.1 + .6, Z, .252 + .246 * (a + .5), .02 + .96 * (b + .5), k, .8, ph)); } I.push(id[0], id[1], id[2], id[0], id[2], id[3]);
    }
  });
  const geoBuisson = fin => geoArbre(({ v, I }) => { const r = hasard(5), e = (a, b) => a + (b - a) * r(); for (let i = 0; i < (fin ? 17 : 6); i++) { const a = e(0, 6.28), d = i ? e(.15, .62) : 0, x = Math.sin(a) * d, z = Math.cos(a) * d, T = fin ? e(.8, 1.25) : 1.4, y = T * .42 - .06, ry = e(0, 6.28), rx = e(-.4, .4), ph = e(0, 6), id = []; for (const [p, q] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) { const X = x + Math.cos(ry) * p * T, Y = y + q * T, Z = z - Math.sin(ry) * p * T + q * rx * T * .5; id.push(v(X, Y, Z, X, .5 + Y, Z, .502 + .246 * (p + .5), .01 + .98 * (q + .5), mix(.42, 1.08, q + .5), q > 0 ? .5 : 0, ph)); } I.push(id[0], id[1], id[2], id[0], id[2], id[3]); } });
  const VENT_ARBRE = `#include <begin_vertex>
    #ifdef USE_INSTANCING
      vec3 ip=instanceMatrix[3].xyz;
    #else
      vec3 ip=vec3(0.);
    #endif
    float pv=uT*.9+ip.x*.11+ip.z*.14; float bv=(sin(pv)+.5*sin(pv*2.17+1.3))*uV;
    transformed.xz+=vec2(1.,.55)*bv*.0011*position.y*position.y;
    transformed+=vent.x*uV*.045*vec3(sin(uT*2.3+vent.y+ip.x),.8*sin(uT*3.1+vent.y*2.+ip.z),cos(uT*2.+vent.y*1.3));`;
  const blocsArbres = [];
  function planterArbres(scene) {
    const mt = new THREE.MeshStandardMaterial({ map: texArbre, alphaTest: .45, roughness: .95, metalness: 0, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: .75, name: 'monde_arbre' });
    mt.onBeforeCompile = s => { s.uniforms.uT = uTemps; s.uniforms.uV = uVent; s.vertexShader = 'attribute vec2 vent;uniform float uT,uV;\n' + s.vertexShader.replace('#include <begin_vertex>', VENT_ARBRE); patchFeuille(s, .5); }; mt.customProgramCacheKey = () => 'monde-arbre';
    const md = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: texArbre, alphaTest: .4, side: THREE.DoubleSide });
    md.onBeforeCompile = s => { s.uniforms.uT = uTemps; s.uniforms.uV = uVent; s.vertexShader = 'attribute vec2 vent;uniform float uT,uV;\n' + s.vertexShader.replace('#include <begin_vertex>', VENT_ARBRE); }; md.customProgramCacheKey = () => 'monde-arbre-prof';
    const mdl = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: texArbre, alphaTest: .4, side: THREE.DoubleSide });
    const G = [[geoPin(3, 10.5, 1.7, true), geoPin(3, 10.5, 1.7, false)], [geoPin(8, 12.5, 3.6, true), geoPin(8, 12.5, 3.6, false)], [geoFeuillu(4, true), geoFeuillu(4, false)], [geoBuisson(true), geoBuisson(false)]];
    const ml = mt.clone(); ml.onBeforeCompile = s => patchFeuille(s, .5); ml.customProgramCacheKey = () => 'monde-arbre-loin';
    const B = new Map(), TA = 87; for (const a of arbres.concat(buissons)) { const k = Math.floor((a.x + 261) / TA) + ',' + Math.floor((a.z + 261) / TA); let l = B.get(k); if (!l) B.set(k, l = []); l.push(a); }
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new V3(), s = new V3(), co = new THREE.Color();
    B.forEach(l => {
      const bb = new THREE.Box3(); for (const a of l) bb.expandByPoint(p.set(a.x, hauteur(a.x, a.z), a.z)); bb.min.x -= 3.5; bb.min.z -= 3.5; bb.max.x += 3.5; bb.max.z += 3.5; bb.max.y += 17; const sp = bb.getBoundingSphere(new THREE.Sphere());
      l.forEach((a, i) => { const u = alea2(Math.round(a.x * 10), Math.round(a.z * 10), 9), w = alea2(Math.round(a.x * 10), Math.round(a.z * 10), 19), f = .8 + .4 * w; if (a.t === 2) co.setRGB(mix(.8, 1.3, u) * f, mix(1.05, .92, u) * f, mix(.95, .7, u) * f); else if (a.t === 3) co.setRGB(mix(.85, 1.25, u) * f, f, .9 * f); else co.setRGB(mix(1, 1.35, u) * f, mix(1.05, 1.2, u) * f, f); a.co = [co.r, co.g, co.b]; e.set((u - .5) * .1, a.r, (w - .5) * .1); a.M = new THREE.Matrix4().compose(p.set(a.x, hauteur(a.x, a.z) - .05, a.z), q.setFromEuler(e), s.set(a.s, a.s * (.9 + .2 * alea2(i, 3, 5)), a.s)); });
      const pres = []; for (let t = 0; t < 4; t++) { const lt = l.filter(a => a.t === t); if (!lt.length) continue; const g = new THREE.BufferGeometry(), src = G[t][0]; for (const n in src.attributes) g.setAttribute(n, src.attributes[n]); g.setIndex(src.index); g.boundingSphere = sp; const im = new THREE.InstancedMesh(g, mt, lt.length); lt.forEach((a, i) => { im.setMatrixAt(i, a.M); im.setColorAt(i, co.setRGB(...a.co)); }); im.castShadow = im.receiveShadow = true; im.customDepthMaterial = md; im.matrixAutoUpdate = false; im.name = 'arbre près'; scene.add(im); pres.push(im); }
      let nv = 0, ni = 0; for (const a of l) { nv += G[a.t][1].attributes.position.count; ni += G[a.t][1].index.count; } const P = new Float32Array(nv * 3), N = new Int8Array(nv * 3), U = new Float32Array(nv * 2), K = new Float32Array(nv * 3), I = new Uint32Array(ni); let o = 0, oi = 0;
      for (const a of l) { const g = G[a.t][1], A = g.attributes, x = g.index.array, E = a.M.elements, n = A.position.count; for (let i = 0; i < n; i++) { const X = A.position.getX(i), Y = A.position.getY(i), Z = A.position.getZ(i), nx = A.normal.getX(i), ny = A.normal.getY(i), nz = A.normal.getZ(i), j = o + i; for (let c = 0; c < 3; c++) { P[j * 3 + c] = E[c] * X + E[4 + c] * Y + E[8 + c] * Z + E[12 + c]; N[j * 3 + c] = 126 * (E[c] * nx + E[4 + c] * ny + E[8 + c] * nz) / a.s / 1.12; K[j * 3 + c] = A.color.getX(i) * a.co[c]; } U[j * 2] = A.uv.getX(i); U[j * 2 + 1] = A.uv.getY(i); } for (let i = 0; i < x.length; i++) I[oi + i] = x[i] + o; o += n; oi += x.length; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = sp; const loin = new THREE.Mesh(g, ml); loin.receiveShadow = loin.castShadow = true; loin.customDepthMaterial = mdl; loin.matrixAutoUpdate = false; loin.name = 'arbre loin'; scene.add(loin); blocsArbres.push({ bb, pres, loin }); for (const a of l) a.M = a.co = null;
    });
  }

  /* carte des sols : R terre nue, G litière, B humidité ; et densité d'herbe */
  const SOLS = [[-110, -12, 16, 12, 1.1], [122, -100, 26, 20, .62], [-130, -115, 29, 24, .6], [0, -165, 17, 19, .55], [-109, 111, 14, 12, .5]];
  function peindreSols() {
    donMasque = new Uint8Array(NM * NM * 4);
    for (let j = 0, o = 0; j < NM; j++) for (let i = 0; i < NM; i++, o++) {
      const x = (i + .5) / KM - DEMI, z = (j + .5) / KM - DEMI, dc = DC[o], dr = distRoute(x, z), n = bruit(x * .35, z * .35, 0, 701), n2 = fbm(x * .07, z * .07, 3, 0, 702); let r = 0, b = 0, g = foret(x, z) * .5;
      if (dc < 3.4) { r = lisse(3.1, 1.3, dc + (n - .5) * 1.2); if (dc < .55) r = Math.min(r, .3 + n * .35); b = lisse(.45, .05, Math.abs(dc - .95)) * lisse(.42, .7, n2) * .9; }
      r = Math.max(r, lisse(5, 3.4, dr + (n - .5) * 1.5) * .85);
      for (const s of SOLS) { const d = Math.hypot(Math.max(Math.abs(x - s[0]) - s[2], 0), Math.max(Math.abs(z - s[1]) - s[3], 0)); if (d < 8) r = Math.max(r, (1 - d / 8) * s[4] * (.55 + .8 * n2)); }
      const v = Math.min(Math.hypot(Math.max(Math.abs(x) - 60, 0), Math.max(Math.abs(z) - 16, 0)), Math.hypot(Math.max(Math.abs(x) - 18, 0), Math.max(Math.abs(z) - 55, 0))); if (v < 8) r = Math.max(r, (1 - v / 8) * lisse(.42, .68, n2 * .7 + n * .3) * .75);
      r = Math.max(r, lisse(.68, .8, n2) * .7); const dl = Math.hypot(x - LAC.x, z - LAC.z); if (dl < 46) { const h = hauteur(x, z); r = Math.max(r, lisse(.0, -.35, h + (n - .5) * .25)); b = Math.max(b, lisse(-.2, -.5, h)); }
      donMasque[o * 4] = borne(r) * 255; donMasque[o * 4 + 1] = borne(g) * 255; donMasque[o * 4 + 2] = borne(b) * 255; donMasque[o * 4 + 3] = 255;
    }
    const tampon2 = (x, z, R, c, q) => { const i0 = Math.floor((x - R + DEMI) * KM), i1 = Math.ceil((x + R + DEMI) * KM), j0 = Math.floor((z - R + DEMI) * KM), j1 = Math.ceil((z + R + DEMI) * KM); for (let j = Math.max(0, j0); j <= Math.min(NM - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(NM - 1, i1); i++) { const d = Math.hypot((i + .5) / KM - DEMI - x, (j + .5) / KM - DEMI - z); if (d < R) { const o = (j * NM + i) * 4 + c; donMasque[o] = Math.min(255, donMasque[o] + q * 255 * (1 - d / R)); } } };
    for (const a of arbres) tampon2(a.x, a.z, 3.6 * a.s, 1, a.t === 2 ? .75 : .6);
    for (let o = 0; o < NM * NM; o++) DH[o] = 255 * borne((1 - donMasque[o * 4] / 255 * 1.25) * (1 - donMasque[o * 4 + 1] / 255 * .72)) * (distRoute((o % NM + .5) / KM - DEMI, (Math.floor(o / NM) + .5) / KM - DEMI) < 3.3 ? 0 : 1);
    /* rien ne pousse sous les bâtiments ni dans les gros objets */
    const gomme = (b, g) => { const ex = b.r || Math.abs(b.hx * b.c) + Math.abs(b.hz * b.s), ez = b.r || Math.abs(b.hx * b.s) + Math.abs(b.hz * b.c); for (let j = Math.max(0, Math.floor((b.z - ez - g + DEMI) * KM)); j <= Math.min(NM - 1, (b.z + ez + g + DEMI) * KM); j++) for (let i = Math.max(0, Math.floor((b.x - ex - g + DEMI) * KM)); i <= Math.min(NM - 1, (b.x + ex + g + DEMI) * KM); i++) if (dedans(b, (i + .5) / KM - DEMI, (j + .5) / KM - DEMI, g)) DH[j * NM + i] = 0; };
    for (const e of emprises) gomme(e, .12); for (const b of corps) if ((b.r || Math.min(b.hx, b.hz)) > .34 && b.y0 < hauteur(b.x, b.z) + .4) gomme(b, 0); else if ((b.m & 8) && !(b.m & 1)) gomme(b, 0);
    texMasque = new THREE.DataTexture(donMasque, NM, NM, THREE.RGBAFormat); texMasque.magFilter = THREE.LinearFilter; texMasque.minFilter = THREE.LinearMipmapLinearFilter; texMasque.generateMipmaps = true; texMasque.needsUpdate = true;
  }
  function creerTerrain(scene) {
    const mt = matTerrain(), NB = 4, K = NC / NB, COL = new Float32Array(NS * NS * 3);
    for (let j = 0, o = 0; j < NS; j++) for (let i = 0; i < NS; i++, o++) { const x = i * PAS - DEMI, z = j * PAS - DEMI, a = fbm(x * .03, z * .03, 3, 0, 801), b = bruit(x * .11, z * .11, 0, 802), s = .82 + b * .34; COL[o * 3] = mix(.84, 1.28, a) * s; COL[o * 3 + 1] = mix(1.02, 1.06, a) * s; COL[o * 3 + 2] = mix(.82, .92, a) * s; }
    for (let bj = 0; bj < NB; bj++) for (let bi = 0; bi < NB; bi++) {
      const n = K + 1, P = new Float32Array(n * n * 3), N = new Float32Array(n * n * 3), U = new Float32Array(n * n * 2), Cc = new Float32Array(n * n * 3), I = [];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const gi = bi * K + i, gj = bj * K + j, o = gj * NS + gi, k = j * n + i, x = gi * PAS - DEMI, z = gj * PAS - DEMI, g = (a, b) => H[borne(b, 0, NC) * NS + borne(a, 0, NC)]; P.set([x, H[o], z], k * 3); const dx = g(gi - 1, gj) - g(gi + 1, gj), dz = g(gi, gj - 1) - g(gi, gj + 1), l = Math.hypot(dx, 2 * PAS, dz); N.set([dx / l, 2 * PAS / l, dz / l], k * 3); U.set([x / 3.2, z / 3.2], k * 2); Cc.set([COL[o * 3], COL[o * 3 + 1], COL[o * 3 + 2]], k * 3); if (i < K && j < K) I.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); g.setIndex(I);
      const me = new THREE.Mesh(g, mt); me.receiveShadow = true; me.matrixAutoUpdate = false; me.name = 'terrain'; scene.add(me);
    }
  }

  /* herbe : blocs de 14 m recyclés autour du joueur */
  const TB = 14, NT = 640, pool = [], actifs = new Map(); let matHerbe, geoHerbe, rayonHerbe = 55, partHerbe = 1;
  function creerHerbe(scene) {
    const cv = toile(512, 128), x = cv.getContext('2d'), r = hasard(23); x.drawImage(texTouffe().image, 0, 0); x.lineCap = 'round';
    for (let i = 0; i < 46; i++) { const px = 270 + r() * 226, h = 70 + r() * 54, f = .62 + r() * .5, d = (r() - .5) * 74, c = `rgb(${168 * f | 0},${146 * f | 0},${96 * f | 0})`; for (let s = 0; s < 7; s++) { const a = s / 7, b = (s + 1.1) / 7; x.strokeStyle = c; x.lineWidth = 2.6 * (1 - a) + .9; x.beginPath(); x.moveTo(px + d * a * a, 128 - h * a); x.lineTo(px + d * b * b, 128 - h * b); x.stroke(); } if (r() < .5) { x.fillStyle = c; x.beginPath(); x.ellipse(px + d, 130 - h, 2.6, 8, d * .02, 0, 7); x.fill(); } }
    matHerbe = new THREE.MeshStandardMaterial({ map: texAlpha(cv), alphaTest: .4, roughness: .95, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: .55, name: 'monde_herbe' });
    matHerbe.onBeforeCompile = s => { s.uniforms.uT = uTemps; s.uniforms.uV = uVent; s.uniforms.uR = { get value() { return rayonHerbe; } };
      s.vertexShader = 'attribute vec4 iA,iB;uniform float uT,uV,uR;\n' + s.vertexShader.replace('#include <uv_vertex>', 'vUv=vec2((uv.x+iB.w)*.5,uv.y);').replace('#include <color_vertex>', 'vColor=color*vec3(iB.z,1.,1.-.3*(iB.z-1.))*(.62+.36*fract(iA.w*7.3));').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(vec3(sin(iA.w)*.22,1.,cos(iA.w)*.22));')
        .replace('#include <begin_vertex>', `float dc=distance(iA.xyz,cameraPosition), fd=1.-smoothstep(uR*.72,uR,dc+fract(iA.w*3.7)*uR*.12); vec3 q=position*vec3(iB.x,iB.y*fd,iB.x); float ca=cos(iA.w),sa=sin(iA.w);
          vec3 transformed=vec3(ca*q.x+sa*q.z,q.y,-sa*q.x+ca*q.z)+iA.xyz; float pv=uT*1.7+iA.x*.31+iA.z*.23; float raf=.5+.5*sin(uT*.6+iA.x*.05+iA.z*.04);
          transformed.xz+=vec2(1.,.55)*(sin(pv)*.5+.35+.25*sin(pv*2.7+iA.w))*q.y*q.y*.32*uV*(.4+raf);`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 geometryNormal=normal;').replace('#include <map_fragment>', 'vec4 tx=texture2D(map,vUv); vec2 dg=fwidth(vUv)*vec2(512.,128.); tx.a*=1.+max(0.,.5*log2(max(dot(dg,dg),1.)))*.3; diffuseColor*=mapTexelToLinear(tx);')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse*=1.+1.1*pow(saturate(dot(-geometry.viewDir,directionalLights[0].direction)),4.);
          #endif`); };
    matHerbe.customProgramCacheKey = () => 'monde-herbe';
    const P = [], U = [], Cc = [], I = [], N = []; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3, b = P.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(Math.cos(a) * (u - .5), v, Math.sin(a) * (u - .5)); N.push(0, 1, 0); U.push(.01 + u * .98, v * .985); const k = v ? 1.12 : .5; Cc.push(k, k, k); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    geoHerbe = { position: new THREE.Float32BufferAttribute(P, 3), normal: new THREE.Float32BufferAttribute(N, 3), uv: new THREE.Float32BufferAttribute(U, 2), color: new THREE.Float32BufferAttribute(Cc, 3), index: new THREE.Uint16BufferAttribute(I, 1) };
    for (let k = 0; k < 96; k++) { const g = new THREE.InstancedBufferGeometry(); for (const n of ['position', 'normal', 'uv', 'color']) g.setAttribute(n, geoHerbe[n]); g.setIndex(geoHerbe.index); for (const n of ['iA', 'iB']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(NT * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); } g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new V3(), 12); const me = new THREE.Mesh(g, matHerbe); me.receiveShadow = true; me.matrixAutoUpdate = false; me.visible = false; scene.add(me); pool.push(me); }
  }
  function remplirHerbe(me, bi, bj) {
    const A = me.geometry.attributes.iA, B = me.geometry.attributes.iB, x0 = bi * TB, z0 = bj * TB, r = hasard((Math.imul(bi + 500, 7919) ^ Math.imul(bj + 500, 104729)) >>> 0); r(); let n = 0, y0 = 1e9, y1 = -1e9;
    for (let k = 0; k < NT * partHerbe; k++) { const x = x0 + r() * TB, z = z0 + r() * TB, a = r(), b = r(), c = r(); if (Math.abs(x) > 250 || Math.abs(z) > 250 || r() * 255 > DH[caseM(x, z)]) continue; const y = hauteur(x, z); if (y < EAU_Y - .06) continue; const f = bruit(x * .09, z * .09, 0, 901), hte = f > .6 && b < .34, g = mix(.55, 1.15, bruit(x * .05 + 9, z * .05, 0, 902));
      A.setXYZW(n, x, y - .03, z, a * 6.283); B.setXYZW(n, mix(.55, .95, c) * (hte ? 1.05 : 1), (hte ? mix(.5, .85, c) : mix(.2, .46, c)) * g, mix(.8, 1.18, bruit(x * .06, z * .06, 0, 903)), hte ? 1 : 0); n++; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    me.geometry.instanceCount = n; me.visible = n > 0; A.needsUpdate = B.needsUpdate = true; A.updateRange.count = B.updateRange.count = Math.max(4, n * 4); me.geometry.boundingSphere.center.set(x0 + TB / 2, n ? (y0 + y1) / 2 : 0, z0 + TB / 2); me.geometry.boundingSphere.radius = TB * .72 + (n ? (y1 - y0) / 2 : 0) + 1;
  }
  let hx = 1e9, hz = 1e9, attente = false;
  function majHerbe(pos, tout) {
    if (!attente && Math.abs(pos.x - hx) + Math.abs(pos.z - hz) < 1.5) return; hx = pos.x; hz = pos.z; attente = false;
    const R = rayonHerbe, dist = (i, j) => Math.hypot(Math.max(Math.abs(i * TB + TB / 2 - pos.x) - TB / 2, 0), Math.max(Math.abs(j * TB + TB / 2 - pos.z) - TB / 2, 0));
    actifs.forEach((me, k) => { if (dist(me.userData.i, me.userData.j) > R + 5) { me.visible = false; pool.push(me); actifs.delete(k); } });
    let faits = 0; const ci = Math.floor(pos.x / TB), cj = Math.floor(pos.z / TB), D = Math.ceil(R / TB);
    for (let a = 0; a <= D; a++) for (let j = cj - a; j <= cj + a; j++) for (let i = ci - a; i <= ci + a; i++) { if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== a || dist(i, j) > R) continue; const k = i * 1000 + j; if (actifs.has(k)) continue; if (!pool.length) return; if (faits >= (tout ? 200 : 3)) { attente = true; return; } const me = pool.pop(); me.userData.i = i; me.userData.j = j; remplirHerbe(me, i, j); actifs.set(k, me); faits++; }
  }

  /* étang */
  function creerEau(scene) {
    const n = 40, T = 92, P = [], N = [], U = [], Cc = [], I = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = LAC.x + (i / n - .5) * T, z = LAC.z + (j / n - .5) * T; P.push(x, EAU_Y, z); N.push(0, 1, 0); U.push(x / 5, z / 5); const p = EAU_Y - hauteur(x, z); Cc.push(borne(p / 1.1), 0, 0); if (i < n && j < n) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I);
    const mt = new THREE.MeshStandardMaterial({ color: C(0x2f3a2c), normalMap: MAT.monde_eau.normalMap, normalScale: new THREE.Vector2(.55, .55), roughness: .07, metalness: 0, envMapIntensity: 1.15, vertexColors: true, transparent: true, depthWrite: false, name: 'monde_etang' });
    mt.onBeforeCompile = s => { s.uniforms.uT = uTemps; s.fragmentShader = 'uniform float uT;\n' + s.fragmentShader.replace('#include <color_fragment>', '').replace('#include <normal_fragment_maps>', 'vec3 mapN=texture2D(normalMap,vUv+uT*vec2(.011,.017)).xyz+texture2D(normalMap,vUv*2.7-uT*vec2(.023,.009)).xyz-1.; mapN.xy*=normalScale; mapN.z=1.; normal=perturbNormal2Arb(-vViewPosition,normal,normalize(mapN),faceDirection);').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n float fre=pow(1.-saturate(dot(normal,geometry.viewDir)),4.); float hr=inverseTransformDirection(reflect(-geometry.viewDir,normal),viewMatrix).y; reflectedLight.indirectSpecular*=mix(vec3(.2,.2,.15),vec3(.85),smoothstep(.05,.42,hr)); diffuseColor.a=smoothstep(0.,.75,vColor.r)*mix(.86,1.,fre); '); }; mt.customProgramCacheKey = () => 'monde-etang';
    const me = new THREE.Mesh(g, mt); me.receiveShadow = true; me.renderOrder = 1; scene.add(me);
  }

  /* ================= 10. CIEL ================= */
  /* clés selon la hauteur du soleil (rad) : zénith, horizon, halo, soleil direct, intensité */
  const CLES = [
    { e: -.32, z: [.009, .017, .042], h: [.02, .031, .058], g: [0, 0, 0], s: [1, .4, .2], i: 0 },
    { e: -.15, z: [.018, .031, .078], h: [.062, .07, .105], g: [.05, .02, .015], s: [1, .4, .2], i: 0 },
    { e: -.04, z: [.055, .085, .18], h: [.36, .25, .22], g: [.55, .2, .07], s: [1, .42, .2], i: 0 },
    { e: .05, z: [.12, .185, .34], h: [.68, .5, .37], g: [.95, .42, .15], s: [1, .5, .23], i: 1.5 },
    { e: .2, z: [.19, .29, .5], h: [.72, .65, .56], g: [.7, .46, .25], s: [1, .74, .48], i: 2.7 },
    { e: .45, z: [.24, .35, .56], h: [.68, .7, .7], g: [.42, .36, .27], s: [1, .87, .7], i: 3 },
    { e: .8, z: [.25, .37, .59], h: [.68, .72, .74], g: [.36, .33, .27], s: [1, .92, .8], i: 3.1 }
  ];
  const cle = { z: [0, 0, 0], h: [0, 0, 0], g: [0, 0, 0], s: [0, 0, 0], i: 0 };
  function lireCles(e, soir) {
    let k = 0; while (k < CLES.length - 2 && e > CLES[k + 1].e) k++; const a = CLES[k], b = CLES[k + 1], t = lisse(a.e, b.e, e);
    for (const n of ['z', 'h', 'g', 's']) for (let j = 0; j < 3; j++) cle[n][j] = mix(a[n][j], b[n][j], t); cle.i = mix(a.i, b.i, t);
    const q = soir * lisse(-.2, -.02, e) * (1 - lisse(.15, .4, e)); cle.h[0] *= 1 + .06 * q; cle.h[1] *= 1 - .1 * q; cle.h[2] *= 1 + .1 * q; cle.z[0] *= 1 + .25 * q;
  }
  const uCiel = { sol: { value: new V3(0, 1, 0) }, lune: { value: new V3() }, cZ: { value: new V3() }, cH: { value: new V3() }, cG: { value: new V3() }, cS: { value: new V3() }, nuit: uCielNuit(), temps: uTemps, couv: { value: .5 } };
  function uCielNuit() { return { value: 0 }; }
  const FRAG_CIEL = `
    varying vec3 vD; uniform vec3 sol,lune,cZ,cH,cG,cS; uniform float nuit,temps,couv,env;
    float ha(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float br(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(ha(i),ha(i+vec2(1,0)),f.x),mix(ha(i+vec2(0,1)),ha(i+vec2(1,1)),f.x),f.y); }
    float fb(vec2 p){ float v=0.,a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<5;i++){ v+=a*br(p); p=m*p; a*=.5; } return v; }
    void main(){
      vec3 d=normalize(vD); float h=max(d.y,0.), mu=max(dot(d,sol),0.);
      vec3 c=mix(cH,cZ,1.-exp(-h*3.4));
      float bas=exp(-h*5.); c+=cG*(.32*pow(mu,5.)*(.35+.65*bas)+.55*pow(mu,40.)+.5*pow(mu,350.));
      float cov=0.;
      if(d.y>.012){
        vec2 p=d.xz/(d.y+.16)*1.15+vec2(temps*.0035,temps*.0018); float n=fb(p+fb(p*.6)*.7), n2=fb(p+sol.xz*.16+.05+fb(p*.6)*.7);
        cov=smoothstep(1.-couv,1.-couv+.34,n)*smoothstep(.012,.2,d.y); float lu=clamp(.55+(n-n2)*3.2,0.,1.);
        vec3 som=mix(cH,cZ,.45)*.62, cla=mix(cH*1.12,vec3(dot(cH,vec3(.34)))*1.25,.4)+cS*.16*(.5+pow(mu,3.)); vec3 nu=mix(som,cla,lu)+cG*pow(mu,10.)*.35*(1.-cov*.6);
        c=mix(c,nu,cov*.88);
      }
      if(env<.5){
        c+=cS*22.*smoothstep(.9997,.99998,dot(d,sol))*(1.-cov*.92);
        float ml=dot(d,lune); if(ml>.9995&&nuit>.05){ vec3 a=normalize(cross(lune,vec3(0,1,0))),b=cross(a,lune); vec2 q=vec2(dot(d,a),dot(d,b))/.0135; float r2=dot(q,q); if(r2<1.){ float ph=smoothstep(-.35,.5,q.x*.75+sqrt(1.-r2)*.65); c+=vec3(.62,.66,.72)*(.55+.45*br(q*3.2+4.))*ph*smoothstep(1.,.9,r2)*nuit*(1.-cov*.8); } }
        c+=vec3(.05,.07,.11)*pow(max(ml,0.),90.)*nuit;
        if(nuit>.02&&d.y>0.){ vec3 a=abs(d); vec2 uv=a.y>max(a.x,a.z)?d.xz/a.y:(a.x>a.z?d.zy/a.x:d.xy/a.z); vec2 g=uv*70.,id=floor(g); float s=ha(id+(a.y>max(a.x,a.z)?0.:(a.x>a.z?37.:91.))); vec2 o=vec2(ha(id+3.1),ha(id+7.7))*.7+.15; float ds=length(fract(g)-o); c+=vec3(.75,.85,1.)*step(.86,s)*pow((s-.86)/.14,3.)*smoothstep(.09,.01,ds)*nuit*(1.-cov)*smoothstep(.02,.25,d.y)*1.1; }
      }
      c=mix(c,cH,smoothstep(.055,0.,d.y)*(env<.5?1.:.6));
      if(d.y<0.) c=mix(cH,env>.5?cH*vec3(.2,.18,.13)+cS*vec3(.035,.032,.022)*max(sol.y,0.):cH,smoothstep(0.,-.12,d.y));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      if(env<.5) gl_FragColor.rgb+=(ha(gl_FragCoord.xy*.013+fract(temps))-.5)/255.;
    }`;
  let dome, sceneEnv, pmrem, rtEnv = null, sigEnv = null, soleil, hemi, brume, rendu;
  function creerCiel(scene) {
    const mk = env => new THREE.ShaderMaterial({ uniforms: Object.assign({ env: { value: env } }, uCiel), vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);gl_Position=p.xyww;gl_Position.z=p.w*.99999;}', fragmentShader: FRAG_CIEL, side: THREE.BackSide, depthWrite: false, fog: false });
    const g = new THREE.SphereGeometry(50, 40, 24); dome = new THREE.Mesh(g, mk(0)); dome.frustumCulled = false; dome.renderOrder = 5; dome.name = 'ciel'; scene.add(dome);
    sceneEnv = new THREE.Scene(); const d2 = new THREE.Mesh(g, mk(1)); d2.frustumCulled = false; sceneEnv.add(d2); pmrem = new THREE.PMREMGenerator(rendu);
    soleil = new THREE.DirectionalLight(0xffffff, 3); soleil.castShadow = true; soleil.shadow.mapSize.set(2048, 2048); Object.assign(soleil.shadow.camera, { left: -DOMB, right: DOMB, top: DOMB, bottom: -DOMB, near: 1, far: 260 }); soleil.shadow.bias = -.0004; soleil.shadow.normalBias = .045; soleil.shadow.radius = 1.6; scene.add(soleil, soleil.target);
    hemi = new THREE.HemisphereLight(0xffffff, 0x444444, .12); scene.add(hemi); brume = scene.fog = new THREE.FogExp2(0x888888, .0048);
  }
  const DOMB = 56;
  /* même courbe que le rendu (ACES r128 puis sRGB) : en r128 le brouillard est ajouté après ces étapes */
  const _f = [0, 0, 0];
  function couleurEcran(c, exp) {
    const e = exp / .6, r = c[0] * e, g = c[1] * e, b = c[2] * e, a = [.59719 * r + .35458 * g + .04823 * b, .076 * r + .90834 * g + .01566 * b, .0284 * r + .13383 * g + .83777 * b];
    for (let i = 0; i < 3; i++) a[i] = (a[i] * (a[i] + .0245786) - .000090537) / (a[i] * (.983729 * a[i] + .432951) + .238081);
    const o = [1.60475 * a[0] - .53108 * a[1] - .07367 * a[2], -.10208 * a[0] + 1.10813 * a[1] - .00605 * a[2], -.00327 * a[0] - .07276 * a[1] + 1.07602 * a[2]];
    for (let i = 0; i < 3; i++) { const v = borne(o[i]); _f[i] = v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055; } return _f;
  }
  let matCable;
  const _dir = new V3(), _dr = new V3(), _up = new V3(), _c = new V3(), AXE_Y = new V3(0, 1, 0); let tEnv = 0;
  function ambiance(heure, pos) {
    const a = (heure - 7) / 24 * Math.PI * 2, el = .66 * Math.sin(a) + .05, ce = Math.cos(el), S0 = uCiel.sol.value.set(Math.cos(a) * ce, Math.sin(el), Math.sin(a) * ce).normalize();
    const am = a + Math.PI, em = .6 * Math.sin(am) + .16; uCiel.lune.value.set(Math.cos(am) * Math.cos(em), Math.sin(em), Math.sin(am) * Math.cos(em)).normalize();
    lireCles(el, heure > 13 ? 1 : 0); const nuit = 1 - lisse(-.24, -.03, el); api.nuit = nuit; uCiel.nuit.value = nuit;
    uCiel.cZ.value.set(...cle.z); uCiel.cH.value.set(...cle.h); uCiel.cG.value.set(...cle.g); uCiel.cS.value.set(cle.s[0], cle.s[1], cle.s[2]).multiplyScalar(cle.i / 3); uCiel.couv.value = .47 + .1 * Math.sin(heure * .9 + 1.2);
    /* soleil le jour, lune la nuit ; bascule quand les deux sont éteints */
    const jour = el > -.05; _dir.copy(jour ? S0 : uCiel.lune.value); if (_dir.y < .06) { _dir.y = .06; _dir.normalize(); }
    if (jour) { soleil.color.setRGB(cle.s[0], cle.s[1], cle.s[2]); soleil.intensity = cle.i * lisse(-.03, .07, el); } else { soleil.color.setRGB(.5, .66, 1); soleil.intensity = .5 * lisse(-.07, -.22, el) * lisse(-.02, .16, em); }
    if (matCable) matCable.color.setScalar(.012 * mix(1, .06, nuit));
    hemi.color.setRGB(cle.z[0] + cle.h[0], cle.z[1] + cle.h[1], cle.z[2] + cle.h[2]).multiplyScalar(.5); hemi.groundColor.setRGB(cle.h[0] * .3, cle.h[1] * .26, cle.h[2] * .2); hemi.intensity = .16 + nuit * .5;
    /* carte d'ombre calée sur la grille de texels */
    const tx = 2 * DOMB / soleil.shadow.mapSize.x; _dr.crossVectors(AXE_Y, _dir).normalize(); _up.crossVectors(_dir, _dr); const u = Math.round(pos.dot(_dr) / tx) * tx, v = Math.round(pos.dot(_up) / tx) * tx, w = Math.round(pos.dot(_dir)); _c.set(0, 0, 0).addScaledVector(_dr, u).addScaledVector(_up, v).addScaledVector(_dir, w); soleil.target.position.copy(_c); soleil.position.copy(_c).addScaledVector(_dir, 130); soleil.target.updateMatrixWorld(); soleil.updateMatrixWorld();
    const f = couleurEcran(cle.h, rendu.toneMappingExposure); brume.color.setRGB(f[0], f[1], f[2]); brume.density = .0046 + .0016 * lisse(.35, 0, Math.abs(el)) ;
    /* environnement : recalculé quand la lumière a assez changé, au plus toutes les 4 s sauf saut d'heure */
    const L = cle.h[0] + cle.h[1] + cle.z[2] + cle.i * .1, t = performance.now(), saut = sigEnv && Math.abs(heure - sigEnv.heure) > .6;
    if (!sigEnv || saut || (t - tEnv > 4000 && (Math.abs(L - sigEnv.L) > .05 * sigEnv.L + .0008 || Math.abs(heure - sigEnv.heure) > .5))) { sigEnv = { L, heure }; tEnv = t; const n = pmrem.fromScene(sceneEnv, 0, .1, 100); api.envMap = sceneP.environment = n.texture; if (rtEnv) rtEnv.dispose(); rtEnv = n; }
  }

  /* ================= 11. NAVIGATION ================= */
  const NG = 800, HG = NG / 4, BLOQUE = 1, DEDANS = 2, EAU = 4, SERRE = 8, grille = new Uint8Array(NG * NG);
  const caseG = (x, z) => { const i = Math.floor((x + HG) * 2), j = Math.floor((z + HG) * 2); return i < 1 || j < 1 || i >= NG - 1 || j >= NG - 1 ? -1 : j * NG + i; };
  function tracerGrille() {
    const peindre = (b, g, bit) => { const ex = (b.r || Math.abs(b.hx * b.c) + Math.abs(b.hz * b.s)) + g, ez = (b.r || Math.abs(b.hx * b.s) + Math.abs(b.hz * b.c)) + g; for (let j = Math.max(0, Math.floor((b.z - ez + HG) * 2)); j <= Math.min(NG - 1, (b.z + ez + HG) * 2); j++) for (let i = Math.max(0, Math.floor((b.x - ex + HG) * 2)); i <= Math.min(NG - 1, (b.x + ex + HG) * 2); i++) if (dedans(b, (i + .5) / 2 - HG, (j + .5) / 2 - HG, g)) grille[j * NG + i] |= bit; };
    for (const b of corps) if (b.m & 1) { const y = hauteur(b.x, b.z); if (b.y1 > y + .55 && b.y0 < y + 1.6) peindre(b, .27, BLOQUE); }
    for (const e of emprises) peindre(e, 0, DEDANS);
    for (let j = 0, o = 0; j < NG; j++) for (let i = 0; i < NG; i++, o++) { const x = (i + .5) / 2 - HG, z = (j + .5) / 2 - HG; if (Math.abs(x) > LIM || Math.abs(z) > LIM) grille[o] |= BLOQUE; if (eau(x, z) > .85) { let s = false; for (const p of ponts) if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) s = true; if (!s) grille[o] |= EAU | BLOQUE; } }
    for (let j = 1; j < NG - 1; j++) for (let i = 1; i < NG - 1; i++) { const o = j * NG + i; if (!(grille[o] & BLOQUE) && ((grille[o - 1] | grille[o + 1] | grille[o - NG] | grille[o + NG]) & BLOQUE)) grille[o] |= SERRE; }
  }
  const libre = (x, z) => { const o = caseG(x, z); return o >= 0 && !(grille[o] & BLOQUE); };
  const interieur = (x, z) => { const o = caseG(x, z); return o >= 0 && (grille[o] & DEDANS) !== 0; };
  const FN = 168, INF = 65535, champ = new Uint16Array(FN * FN), seaux = Array.from({ length: 16 }, () => new Int32Array(24000)), nSeaux = new Int32Array(16);
  let fi = 0, fj = 0, jx = 0, jz = 0, champPret = false;
  const VI = [1, -1, 0, 0, 1, 1, -1, -1], VJ = [0, 0, 1, -1, 1, -1, 1, -1], VC = [5, 5, 5, 5, 7, 7, 7, 7];
  const chemin = {
    duree: 0,
    maj(x, z) { /* parcours par coût croissant (files circulaires), 40 m autour du joueur */
      const t0 = performance.now(), ci = Math.floor((x + HG) * 2), cj = Math.floor((z + HG) * 2); fi = ci - FN / 2; fj = cj - FN / 2; jx = x; jz = z; champ.fill(INF); nSeaux.fill(0);
      const mur = (i, j) => { const a = i + fi, b = j + fj; return a < 1 || b < 1 || a >= NG - 1 || b >= NG - 1 || (grille[b * NG + a] & BLOQUE) !== 0; };
      let reste = 0; const graine = (i, j, c) => { const o = j * FN + i; if (c < champ[o]) { champ[o] = c; const s = c & 15; seaux[s][nSeaux[s]++] = o; reste++; } };
      const h = FN / 2; if (!mur(h, h)) graine(h, h, 0); else for (let r = 1; r <= 4 && !reste; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r && !mur(h + i, h + j)) graine(h + i, h + j, Math.min(15, Math.round(Math.hypot(i, j) * 3)));
      for (let c = 0; reste > 0 && c < 4000; c++) { const s = c & 15, S1 = seaux[s]; for (let q = 0; q < nSeaux[s]; q++) { const o = S1[q]; reste--; if (champ[o] !== c) continue; const i = o % FN, j = (o - i) / FN; if (i < 1 || j < 1 || i >= FN - 1 || j >= FN - 1) continue;
        for (let k = 0; k < 8; k++) { const a = i + VI[k], b = j + VJ[k], g = (b + fj) * NG + a + fi; if (a + fi < 1 || b + fj < 1 || a + fi >= NG - 1 || b + fj >= NG - 1 || (grille[g] & BLOQUE)) continue; if (k > 3 && ((grille[(j + fj) * NG + a + fi] | grille[(b + fj) * NG + i + fi]) & BLOQUE)) continue; const v = c + VC[k] + ((grille[g] & SERRE) ? 3 : 0), p = b * FN + a; if (v < champ[p]) { champ[p] = v; const w = v & 15; if (nSeaux[w] < 24000) { seaux[w][nSeaux[w]++] = p; reste++; } } } } nSeaux[s] = 0; }
      champPret = true; chemin.duree = performance.now() - t0;
    },
    /* direction unitaire vers le joueur : suit la pente du champ et vise le point visible le plus loin */
    direction(x, z, sortie) {
      if (!champPret) return false; let i = Math.floor((x + HG) * 2) - fi, j = Math.floor((z + HG) * 2) - fj; if (i < 2 || j < 2 || i >= FN - 2 || j >= FN - 2) return false;
      let o = j * FN + i; if (champ[o] === INF) { let b = INF, m2 = -1; for (let r = 1; r <= 2 && m2 < 0; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { const q = (j + a) * FN + i + c; if (champ[q] < b) { b = champ[q]; m2 = q; } } if (m2 < 0) return false; o = m2; return viser(x, z, o, sortie); }
      let cible = o; for (let n = 0; n < 7; n++) { i = o % FN; j = (o - i) / FN; if (i < 1 || j < 1 || i >= FN - 1 || j >= FN - 1) break; let b = champ[o], m2 = -1; for (let k = 0; k < 8; k++) { const q = (j + VJ[k]) * FN + i + VI[k]; if (champ[q] >= b) continue; if (k > 3 && (champ[j * FN + i + VI[k]] === INF || champ[(j + VJ[k]) * FN + i] === INF)) continue; b = champ[q]; m2 = q; } if (m2 < 0) break; o = m2; if (n === 0 || droit(x, z, o)) cible = o; else break; }
      if (champ[cible] === 0) { const dx = jx - x, dz = jz - z, l = Math.hypot(dx, dz); if (l < 1e-3) return false; sortie.x = dx / l; sortie.y = dz / l; return true; } return viser(x, z, cible, sortie);
    }
  };
  const viser = (x, z, o, s) => { const i = o % FN, j = (o - i) / FN, dx = (i + fi + .5) / 2 - HG - x, dz = (j + fj + .5) / 2 - HG - z, l = Math.hypot(dx, dz); if (l < 1e-3) return false; s.x = dx / l; s.y = dz / l; return true; };
  function droit(x, z, o) { const i = o % FN, j = (o - i) / FN, X = (i + fi + .5) / 2 - HG, Z = (j + fj + .5) / 2 - HG, l = Math.hypot(X - x, Z - z), n = Math.ceil(l / .2); for (let k = 1; k < n; k++) { const t = k / n; if (!libre(x + (X - x) * t, z + (Z - z) * t)) return false; } return true; }

  /* ================= 12. CARTE ================= */
  function dessinerCarte(ctx, T) {
    const E = 400, X = x => (x + E / 2) / E * T, im = ctx.createImageData(T, T), D = im.data; ctx.save();
    for (let j = 0, o = 0; j < T; j++) for (let i = 0; i < T; i++, o += 4) { const x = (i + .5) / T * E - E / 2, z = (j + .5) / T * E - E / 2, h = hauteur(x, z), hd = hauteur(x + 1.2, z), hb = hauteur(x, z + 1.2), om = borne(1 + (h - hd + h - hb) * -.12, .8, 1.1), f = donMasque[caseM(x, z) * 4 + 1] / 255; let r = mix(236, 196, f), g = mix(229, 212, f), b = mix(204, 168, f);
      const c = Math.floor(h / 2), k = Math.floor(hd / 2) !== c || Math.floor(hb / 2) !== c; if (k) { const q = Math.max(c, Math.floor(hd / 2), Math.floor(hb / 2)) % 5 === 0 ? .6 : .28; r = mix(r, 150, q); g = mix(g, 98, q); b = mix(b, 58, q); } if (h < EAU_Y && Math.hypot(x - LAC.x, z - LAC.z) < 48) { r = 158; g = 190; b = 205; } const gr = (alea2(i, j, 1) - .5) * 7; D[o] = r * om + gr; D[o + 1] = g * om + gr; D[o + 2] = b * om + gr; D[o + 3] = 255; }
    ctx.putImageData(im, 0, 0); ctx.lineCap = ctx.lineJoin = 'round'; const e = T / E;
    ctx.setLineDash([5 * e, 3 * e]); ctx.strokeStyle = '#7a5f3f'; ctx.lineWidth = Math.max(1.2, 1.5 * e); for (const t of TRACES) { ctx.beginPath(); t.forEach(p => ctx.lineTo(X(p[0]), X(p[1]))); ctx.stroke(); } ctx.setLineDash([]);
    for (const [k, l] of [['#5a4634', 6.4], ['#e9b65c', 4.2]]) { ctx.strokeStyle = k; ctx.lineWidth = l * e; ctx.beginPath(); ctx.moveTo(0, X(0)); ctx.lineTo(T, X(0)); ctx.moveTo(X(0), X(-142)); ctx.lineTo(X(0), T); ctx.stroke(); }
    ctx.strokeStyle = '#555'; ctx.lineWidth = Math.max(1, .7 * e); ctx.strokeRect(X(-161), X(-142), 62 * e, 53 * e);
    for (const b of emprises) { ctx.save(); ctx.translate(X(b.x), X(b.z)); ctx.rotate(-Math.atan2(b.s, b.c)); ctx.fillStyle = b.nom === 'tente' ? '#6b7050' : b.nom === 'eglise' ? '#7a2f28' : '#3a332c'; ctx.fillRect(-b.hx * e, -b.hz * e, b.hx * 2 * e, b.hz * 2 * e); ctx.restore(); }
    ctx.strokeStyle = '#7a2f28'; ctx.lineWidth = Math.max(1.5, 1.2 * e); const cr = (x, z, r) => { ctx.beginPath(); ctx.moveTo(X(x), X(z) - r); ctx.lineTo(X(x), X(z) + r); ctx.moveTo(X(x) - r * .7, X(z) - r * .3); ctx.lineTo(X(x) + r * .7, X(z) - r * .3); ctx.stroke(); }; cr(-24.3, -18.5, 5 * e); ctx.fillStyle = '#7a2f28'; ctx.beginPath(); ctx.moveTo(X(9), X(-174) - 6 * e); ctx.lineTo(X(9) - 3 * e, X(-174) + 3 * e); ctx.lineTo(X(9) + 3 * e, X(-174) + 3 * e); ctx.fill();
    ctx.fillStyle = '#2f6f96'; for (const p of points.puits) { ctx.beginPath(); ctx.arc(X(p.x), X(p.z), Math.max(2, 1.8 * e), 0, 7); ctx.fill(); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; for (const z of zones) { const t = z.type === 'village' ? 11 : 7.6; ctx.font = `${z.type === 'eau' ? 'italic 600' : '700'} ${Math.max(10, t * e)}px Georgia,serif`; ctx.lineWidth = Math.max(2.5, 2.2 * e); ctx.strokeStyle = 'rgba(240,234,214,.85)'; const y = X(z.z) + (z.dy || 0) * e; ctx.strokeText(z.nom, X(z.x), y); ctx.fillStyle = z.type === 'eau' ? '#2f5f80' : '#2b241c'; ctx.fillText(z.nom, X(z.x), y); }
    ctx.strokeStyle = '#4a3f32'; ctx.lineWidth = Math.max(2, 1.4 * e); ctx.strokeRect(1, 1, T - 2, T - 2); ctx.restore();
  }

  /* ================= 13. CRÉATION ================= */
  const zones = [
    { nom: 'Valsèche', x: 0, z: 0, r: 66, type: 'village', dy: 27 }, { nom: 'Relais du Val', x: -110, z: -14, r: 20, type: 'station', dy: 19 }, { nom: 'Ferme du Vallon', x: 120, z: -100, r: 32, type: 'ferme', dy: 31 }, { nom: 'Camp militaire', x: -130, z: -115, r: 36, type: 'militaire', dy: 34 },
    { nom: 'Émetteur', x: 0, z: -165, r: 22, type: 'radio', dy: -25 }, { nom: 'Étang', x: LAC.x, z: LAC.z, r: 34, type: 'eau' }, { nom: 'Cabane', x: 62, z: 101, r: 9, type: 'cabane', dy: -10 }, { nom: 'Camping des Pins', x: -110, z: 110, r: 28, type: 'camping', dy: 28 }
  ];
  const butins = [], apparitions = [], blocsInt = []; let sceneP;
  /* géométrie d'ombre : tout le bloc en un seul appel, jamais dessinée à l'écran */
  function ombreBloc(scene, l) {
    const S4 = new Map(); for (const q of l) for (let k = 0; k < q.i.length; k += 3) { const a = q.i[k] * 3, cle = Math.floor(q.p[a] / 50) + ',' + Math.floor(q.p[a + 2] / 50); let s = S4.get(cle); if (!s) S4.set(cle, s = []); s.push(q, k); }
    S4.forEach(s => {
      const P = [], I = [], vus = new Map(); for (let k = 0; k < s.length; k += 2) { const q = s[k]; let v = vus.get(q); if (!v) vus.set(q, v = new Map()); for (let c = 0; c < 3; c++) { const i = q.i[s[k + 1] + c]; let j = v.get(i); if (j === undefined) { v.set(i, j = P.length / 3); P.push(q.p[i * 3], q.p[i * 3 + 1], q.p[i * 3 + 2]); } I.push(j); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeBoundingSphere(); const me = new THREE.Mesh(g, matOmbre); me.castShadow = true; me.matrixAutoUpdate = false; me.name = 'ombre'; me.renderOrder = -5;
      me.onBeforeRender = () => g.setDrawRange(0, 0); me.onAfterRender = () => g.setDrawRange(0, Infinity); scene.add(me);
    });
  }
  const matOmbre = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  function assembler(scene) {
    const parBloc = new Map(), unis = new Map();
    lots.forEach((l, k) => {
      if (l.couche !== 's' || !l.i.length) return; if (!/verre|grille|atlas|asphalte/.test(l.mat)) { let q = parBloc.get(l.bloc); if (!q) parBloc.set(l.bloc, q = []); q.push(l); }
      if (l.i.length > 5400) return; let u = unis.get(l.mat); if (!u) unis.set(l.mat, u = { mat: l.mat, couche: 's', bloc: 'tout', p: [], n: [], u: [], c: [], o: [], i: [] }); const b = u.p.length / 3; for (const n of ['p', 'n', 'u', 'c', 'o']) for (const v of l[n]) u[n].push(v); for (const v of l.i) u.i.push(v + b); lots.delete(k);
    });
    unis.forEach((u, k) => lots.set('uni' + k, u));
    lots.forEach(l => {
      if (!l.i.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(l.p, 3)); const n = new Int8Array(l.n.length); for (let i = 0; i < n.length; i++) n[i] = Math.round(borne(l.n[i], -1, 1) * 127); g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(l.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(l.c, 3)); const oc = new Uint8Array(l.o.length); for (let i = 0; i < oc.length; i++) oc[i] = borne(l.o[i]) * 255; g.setAttribute('occ', new THREE.BufferAttribute(oc, 1, true)); g.setIndex(l.i); g.computeBoundingSphere(); g.computeBoundingBox();
      const me = new THREE.Mesh(g, MATM[l.mat]); me.receiveShadow = true; me.matrixAutoUpdate = false; me.name = l.mat + ' ' + l.couche + ' ' + l.bloc; if (l.mat === 'verre' || l.mat === 'grille') me.renderOrder = 2; scene.add(me);
      if (l.couche === 'i') blocsInt.push(me);
    });
    parBloc.forEach(l => ombreBloc(scene, l)); lots.clear();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(cables, 3)); const li = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x1c1b1a })); li.matrixAutoUpdate = false; matCable = li.material; scene.add(li); cables.length = 0;
  }
  function choisirButins() { /* ~160 points, en gardant la variété des types et la dispersion */
    const r = hasard(99), T = {}; for (const b of butinsBruts) (T[b.type] = T[b.type] || []).push(b); const quota = { cuisine: 42, maison: 34, atelier: 24, medical: 22, police: 14, militaire: 18, ferme: 9 };
    for (const t in T) { const l = T[t], pris = []; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[l[i], l[j]] = [l[j], l[i]]; } for (const d of [3, 1.2, .3]) for (const b of l) { if (pris.length >= (quota[t] || 10)) break; if (!pris.includes(b) && pris.every(p => Math.hypot(p.x - b.x, p.z - b.z) > d)) pris.push(b); } butins.push(...pris); }
  }
  function choisirApparitions() {
    const aj = (x, z, type) => { if (libre(x, z) && libre(x + .5, z) && libre(x, z + .5) && Math.hypot(x - points.depart.x, z - points.depart.z) > 22) { apparitions.push({ x, z, type }); return true; } return false; }, serie = (n, x, z, a, b, t, f) => { for (let i = 0, k = 0; i < n * 30 && k < n; i++) { const X = x + entre(-a, a), Z = z + entre(-b, b); if ((!f || f(X, Z)) && aj(X, Z, t)) k++; } };
    serie(34, 0, 0, 66, 24, 'civil', (x, z) => !interieur(x, z)); serie(14, 0, 0, 20, 60, 'civil', (x, z) => !interieur(x, z)); serie(14, 0, 0, 64, 50, 'civil', interieur); serie(5, -110, -12, 16, 13, 'civil'); serie(8, 120, -100, 30, 24, 'civil'); serie(10, -110, 110, 27, 23, 'civil'); serie(4, 64, 102, 14, 14, 'civil');
    serie(18, -130, -115, 29, 25, 'militaire'); serie(4, 0, -163, 17, 18, 'militaire'); serie(30, 0, 0, 185, 185, 'foret', (x, z) => platitude(x, z) < .1 && foret(x, z) > .35 && !eau(x, z));
  }
  const pause = () => new Promise(r => setTimeout(r, 0));
  async function creer(scene, rd, progres = () => {}) {
    sceneP = scene; rendu = rd; const T0 = performance.now(), et = async (p, t) => { progres(p, t); await pause(); };
    await et(0, 'Relevé du terrain'); peindreDistances(); calculerRelief();
    await et(.08, 'Enduits, tuiles et panneaux'); creerMateriaux();
    const L = [['Routes', routes], ['Village', village], ['Station-service', station], ['Ferme', ferme], ['Camp militaire', camp], ['Émetteur', radio], ['Étang', etang], ['Camping', camping], ['Barrages', barrages], ['Sous-bois', sauvage]];
    for (let i = 0; i < L.length; i++) { await et(.16 + i * .045, L[i][0]); L[i][1](); m = new THREE.Matrix4(); lum = null; couche = 's'; }
    await et(.62, 'Forêt'); indexer(); semer(); indexer();
    await et(.7, 'Sols'); peindreSols(); creerTerrain(scene);
    await et(.8, 'Assemblage'); choisirButins(); assembler(scene);
    await et(.88, 'Végétation'); planterArbres(scene); creerHerbe(scene); creerEau(scene);
    await et(.94, 'Navigation'); tracerGrille(); choisirApparitions();
    await et(.97, 'Ciel'); creerCiel(scene); api.soleil = soleil; api.ciel = hemi; const d = new V3(points.depart.x, 0, points.depart.z); ambiance(8.4, d); maj(0, d, 0); majHerbe(d, true); chemin.maj(d.x, d.z);
    api.dureeCreation = performance.now() - T0; await et(1, 'Valsèche est prête');
  }
  let lodArbre = 34, distInt = 34;
  const distBoite = (b, p) => Math.hypot(Math.max(b.min.x - p.x, p.x - b.max.x, 0), Math.max(b.min.z - p.z, p.z - b.max.z, 0));
  function maj(dt, pos, temps) {
    uTemps.value = temps % 3600; uVent.value = .75 + .35 * Math.sin(temps * .13) + .2 * Math.sin(temps * .41 + 1);
    for (const b of blocsInt) b.visible = distBoite(b.geometry.boundingBox, pos) < distInt;
    for (const b of blocsArbres) { const pr = distBoite(b.bb, pos) < lodArbre; for (const p of b.pres) p.visible = pr; b.loin.visible = !pr; }
    majHerbe(pos, false);
  }
  function qualite(q) {
    const h = q === 'haut', n = h ? 2048 : 1024; rayonHerbe = h ? 55 : 36; partHerbe = h ? 1 : .55; lodArbre = h ? 34 : 6; distInt = h ? 34 : 20;
    if (soleil.shadow.mapSize.x !== n) { soleil.shadow.mapSize.set(n, n); if (soleil.shadow.map) { soleil.shadow.map.dispose(); soleil.shadow.map = null; } }
    actifs.forEach((me, k) => { me.visible = false; pool.push(me); }); actifs.clear(); hx = 1e9;
  }
  const api = { creer, hauteur, sol, plafond, deplacer, rayon, vue, chemin, libre, eau, interieur, zones, butins, apparitions, points, ambiance, maj, dessinerCarte, qualite, nuit: 0, envMap: null, soleil: null, ciel: null, stats: () => ({ corps: corps.length, arbres: arbres.length, butinsBruts: butinsBruts.length, herbe: actifs.size, duree: api.dureeCreation }) };
  return api;
})();
