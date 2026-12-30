'use strict';
/* Zombies : corps organiques procéduraux, animation, perception et comportement. */

const Zombies = (() => {
  const { sqrt, abs, min, max, sin, cos, PI, floor, exp, atan2, random } = Math;

  /* ------------------------------------------------------------------ */
  /* Squelette (repos : face à -z, bras à 45° vers l'avant, aucune rotation) */
  /* ------------------------------------------------------------------ */
  const DB = (() => { const l = Math.hypot(.13, .7, .7); return [.13 / l, -.7 / l, -.7 / l]; })();
  const EP = [.170, 1.418, .008], L1 = .285, L2 = .262;
  const surBras = t => [EP[0] + DB[0] * t, EP[1] + DB[1] * t, EP[2] + DB[2] * t];
  const CO = surBras(L1), PO = surBras(L1 + L2);
  const HAN = .1, HY = .92, GY = .5, AY = .085, LC = HY - GY, LT = GY - AY;
  const g3 = a => [-a[0], a[1], a[2]];
  const B = { bassin: 0, colonne: 1, thorax: 2, cou: 3, tete: 4, machoire: 5, brasD: 6, avantD: 7, mainD: 8, brasG: 9, avantG: 10, mainG: 11, cuisseD: 12, tibiaD: 13, piedD: 14, cuisseG: 15, tibiaG: 16, piedG: 17 };
  const OS = [ /* origine au repos, parent */
    [[0, .95, 0], -1], [[0, 1.06, .012], 0], [[0, 1.22, .016], 1], [[0, 1.46, .022], 2], [[0, 1.555, .008], 3], [[0, 1.592, -.012], 4],
    [EP, 2], [CO, 6], [PO, 7], [g3(EP), 2], [g3(CO), 9], [g3(PO), 10],
    [[HAN, HY, 0], 0], [[HAN, GY, 0], 12], [[HAN, AY, 0], 13], [[-HAN, HY, 0], 0], [[-HAN, GY, 0], 15], [[-HAN, AY, 0], 16]
  ];
  /* capsules de touche : os, a, b (repère de repos), rayon, zone */
  const CORPS = [];
  {
    const c = (o, a, b, r, z) => CORPS.push({ o, a: a.map((v, i) => v - OS[o][0][i]), b: b.map((v, i) => v - OS[o][0][i]), r, z });
    c(4, [0, 1.67, .012], [0, 1.58, -.03], .088, 'tete');
    c(3, [0, 1.46, .02], [0, 1.54, .012], .058, 'tete');
    c(2, [.09, 1.36, .005], [-.09, 1.36, .005], .115, 'torse');
    c(2, [.06, 1.24, 0], [-.06, 1.24, 0], .115, 'torse');
    c(1, [.05, 1.10, 0], [-.05, 1.10, 0], .11, 'torse');
    c(0, [.075, .95, 0], [-.075, .95, 0], .115, 'torse');
    for (const s of [0, 1]) {
      const m = s ? g3 : v => v, b = s ? 9 : 6, j = s ? 15 : 12;
      c(b, m(EP), m(CO), .058, 'bras'); c(b + 1, m(CO), m(PO), .045, 'bras'); c(b + 2, m(PO), m(surBras(L1 + L2 + .13)), .042, 'bras');
      c(j, m([HAN, HY - .03, 0]), m([HAN, GY, 0]), .082, 'jambes'); c(j + 1, m([HAN, GY, 0]), m([HAN, AY, 0]), .062, 'jambes');
      c(j + 2, m([HAN, .05, .06]), m([HAN + .015, .045, -.14]), .05, 'jambes');
    }
  }

  /* ------------------------------------------------------------------ */
  /* Champs de distance                                                   */
  /* ------------------------------------------------------------------ */
  const TB = new Float32Array(4096); { const r = hasard(77); for (let i = 0; i < 4096; i++) TB[i] = r(); }
  function b3(x, y, z) { /* bruit de valeur 3D */
    const i = floor(x), j = floor(y), k = floor(z); let a = x - i, b = y - j, c = z - k;
    a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
    const h0 = Math.imul(i, 73) + Math.imul(j, 1549) + Math.imul(k, 3011);
    const v = o => TB[(h0 + o ^ (h0 + o >> 7)) & 4095];
    const p = v(0), q = v(1549), r = v(3011), s = v(4560);
    const e = p + (v(73) - p) * a, f = q + (v(1622) - q) * a, g = r + (v(3084) - r) * a, h = s + (v(4633) - s) * a;
    const m = e + (f - e) * b, n = g + (h - g) * b; return m + (n - m) * c;
  }
  const crete = n => { const u = 2 * n - 1, r = max(0, 1 - u * u * 1.6); return r * r; };
  function cap(x, y, z, ax, ay, az, bx, by, bz, ra, rb) {
    const ux = bx - ax, uy = by - ay, uz = bz - az, px = x - ax, py = y - ay, pz = z - az;
    let h = (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz); h = h < 0 ? 0 : h > 1 ? 1 : h;
    const a = px - ux * h, b = py - uy * h, c = pz - uz * h;
    return sqrt(a * a + b * b + c * c) - ra - (rb - ra) * h;
  }
  function ell(x, y, z, cx, cy, cz, rx, ry, rz) {
    const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k = sqrt(a * a + b * b + c * c);
    const d = a / rx, e = b / ry, f = c / rz, g = sqrt(d * d + e * e + f * f);
    return g < 1e-6 ? -min(rx, ry, rz) : k * (k - 1) / g;
  }
  function uni(a, b, k) { const h = k - abs(a - b); return (a < b ? a : b) - (h > 0 ? h * h * .25 / k : 0); }
  const sou = (a, b, k) => -uni(-a, b, k); /* a moins b */
  const gau = (x, s) => exp(-x * x / (s * s));

  /* tronc : sections elliptiques interpolées ; [y, demi-largeur, demi-profondeur, avancée] */
  function profil(pts) {
    const n = 181, T = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const y = .75 + i * .005; let k = 0; while (k < pts.length - 2 && y > pts[k + 1][0]) k++;
      const a = pts[max(k - 1, 0)], b = pts[k], c = pts[k + 1], d = pts[min(k + 2, pts.length - 1)];
      const t = borne((y - b[0]) / (c[0] - b[0]));
      for (let q = 1; q < 4; q++) {
        const m0 = (c[q] - a[q]) / (c[0] - a[0]) * (c[0] - b[0]), m1 = (d[q] - b[q]) / (d[0] - b[0]) * (c[0] - b[0]), t2 = t * t, t3 = t2 * t;
        T[i * 3 + q - 1] = (2 * t3 - 3 * t2 + 1) * b[q] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[q] + (t3 - t2) * m1;
      }
    }
    return T;
  }
  function tronc(T, x, y, f) {
    let u = (y - .75) / .005; u = u < 0 ? 0 : u > 179.99 ? 179.99 : u;
    const i = u | 0, t = u - i, o = i * 3;
    const rx = T[o] + (T[o + 3] - T[o]) * t, rz = T[o + 1] + (T[o + 4] - T[o + 1]) * t, cz = T[o + 2] + (T[o + 5] - T[o + 2]) * t;
    const a = x / rx, b = (f - cz) / rz, k = sqrt(a * a + b * b), g = sqrt(a * a / (rx * rx) + b * b / (rz * rz));
    let d = g < 1e-5 ? -min(rx, rz) : k * (k - 1) / g;
    if (y > 1.45) d = max(d, (y - 1.45) * .8); if (y < .8) d = max(d, .8 - y);
    return d;
  }
  const bras = (a, y, z, r) => min(cap(a, y, z, EP[0], EP[1], EP[2], CO[0], CO[1], CO[2], .056 * r, .044 * r), cap(a, y, z, CO[0], CO[1], CO[2], PO[0], PO[1], PO[2], .044 * r, .030 * r));
  const leLong = (a, y, z) => (a - EP[0]) * DB[0] + (y - EP[1]) * DB[1] + (z - EP[2]) * DB[2];

  /* ---- vêtements ---- */
  function haut(v, x, y, z) {
    const h = v.haut, a = abs(x), f = -z, e = h.ep;
    let t = tronc(v.T, a, y, f) - e - h.ample * lisse(1.25, .95, y);
    if (y < 1.05) { t = uni(t, cap(a, y, f, HAN - .004, HY - .03, .004, HAN, GY, .008, .083 * v.cuisse, .06) - e - .012, .03); t = uni(t, ell(a, y, f, .07, .905, -.052, .072, .085, .072) - e - .006, .03); }
    if (h.poitrine) t = uni(t, ell(a, y, f, .068, 1.285, .085, .062, .062, .055) - e, .05);
    t = uni(t, cap(a, y, f, .03, 1.498, -.03, .155, 1.452, -.012, .03, .034) - e, .05);
    const s = leLong(a, y, z);
    let m = cap(a, y, z, EP[0], EP[1], EP[2], CO[0], CO[1], CO[2], .056 * v.gros, .046 * v.gros + h.manche) - e;
    if (h.longue) m = uni(m, cap(a, y, z, CO[0], CO[1], CO[2], PO[0], PO[1], PO[2], .046 * v.gros + h.manche, .034 * v.gros + h.manche) - e, .02);
    if (m < .05) { /* plis de la manche */
      const c = gau(s - L1, .07), n = b3(x * 16 + 4, s * 34 + a * 12, z * 16 - y * 16);
      m -= (crete(n) - .35) * (.006 + .012 * c) * h.pli;
      if (h.longue) m -= .006 * h.pli * gau(s - h.fin + .035, .04) * sin(s * 125 + x * 20);
    }
    m = max(m, s - h.fin);
    let d = uni(t, m, .045);
    if (d < .06) {
      const bas = lisse(1.32, 1.02, y), n = b3(x * 15 + y * 7 + v.id * 9, y * 13 - a * 14, f * 11);
      d -= (crete(n) - .3) * (.004 + .013 * bas) * h.pli;
      const ais = gau(sqrt((a - .14) ** 2 + (y - 1.31) ** 2), .07) * lisse(0, .05, f); /* tension vers l'aisselle */
      d -= ais * .006 * sin((y * .8 + a * .6) * 110) * h.pli;
      if (h.poches) for (const [px, py, hx, hy] of h.poches) if (f > 0) { const q = max(abs(a - px) - hx, abs(y - py) - hy); d -= .009 * lisse(.006, -.006, q); }
    }
    if (h.col) { /* col montant */
      const r = sqrt(a * a + (f + .012) ** 2 * 1.1), hy = 1.485 - f * .28;
      d = uni(d, max(abs(r - .083) - .008, abs(y - hy) - .026) - .005, .014);
      if (f > 0) d = max(d, .02 - a - (1.40 - y) * .2);
    }
    const oy = h.bas + .012 * sin(x * 17 + v.id) + (f > 0 ? h.pan || 0 : 0) * a;
    d = max(d, oy - y);
    /* encolure */
    d = max(d, h.enc - .004 - cap(a, y, f, 0, 1.40 + h.enc * .6, h.col ? .0 : .045, 0, 1.62, -.012, h.enc, h.enc) - h.enc);
    return d;
  }
  function bas(v, x, y, z) {
    const h = v.bas, a = abs(x), f = -z, e = h.ep;
    let d = max(tronc(v.T, a, y, f) - e, .84 - y);
    d = uni(d, ell(a, y, f, .07, .905, -.052, .072, .085, .072) - e * .5, .04); /* fessier */
    const c = min(cap(a, y, f, HAN - .004, HY - .03, .004, HAN, GY, .008, .083 * v.cuisse, .056 * v.cuisse + h.jambe * .5),
      cap(a, y, f, HAN, GY, .006, HAN, .07, -.006, .056 * v.cuisse + h.jambe * .5, .046 + h.jambe)) - e;
    d = uni(d, c, .035);
    if (d < .05) {
      const g = gau(y - GY, .075), ch = gau(y - .13, .08), hanche = gau(y - .86, .06) * lisse(-.02, .06, f);
      const n = b3(x * 13 + 3 + v.id * 5, y * 26 + a * 9, f * 13);
      d -= (crete(n) - .3) * (.004 + .009 * g + .013 * ch + .006 * hanche) * h.pli;
      d -= hanche * .004 * sin((y - a * .9) * 85);
      if (h.cargo) { const q = max(abs(y - .60) - .075, abs(f) - .062); if (a > HAN) d -= .012 * lisse(.008, -.008, q); }
      if (y > .985 && y < 1.02) d -= .003;
    }
    d = max(d, y - 1.03); return max(d, h.fin - y);
  }
  function gilet(v, x, y, z) {
    const a = abs(x), f = -z, t = tronc(v.T, a, y, f);
    let d = t - .036;
    d = max(d, 1.075 - y, y - 1.395 + (a > .06 ? 0 : 0)); /* corps */
    d = max(d, a * .9 + (y - 1.27) * .75 - .185);
    d = uni(d, max(cap(a, y, f, .095, 1.36, .13, .1, 1.455, -.01, .026, .026), t - .05), .012);
    d = uni(d, max(cap(a, y, f, .1, 1.455, -.01, .095, 1.36, -.14, .026, .026), t - .05), .012);
    if (f > 0) for (let i = -1; i < 2; i++) { const q = SDF.boite(x, y, f, i * .078, 1.135, .150, .033, .052, .024, .008); d = uni(d, q, .006); }
    else d = uni(d, SDF.boite(x, y, f, 0, 1.25, -.145, .11, .10, .03, .02), .01);
    if (d < .03) d -= .003 * lisse(.35, .65, sin(y * 210) * .5 + .5) * lisse(1.2, 1.22, y);
    return d;
  }
  function chaussure(botte, x, y, z) { /* droite */
    const f = -z, u = x - HAN - max(f, 0) * .10, r = botte ? 1.09 : 1;
    let d = cap(u, y, f, 0, .058, -.045, 0, .052, .06, .043 * r, .042 * r);
    d = uni(d, ell(u, y, f, .004, .040, .128, .047 * r, .040 * r, .068), .04);
    d = uni(d, cap(u, y, f, 0, .09, -.022, 0, botte ? .20 : .115, -.012, .046 * r, .045 * r), .03);
    if (d < .02) {
      const lac = lisse(.028, .018, abs(u)) * lisse(.0, .03, f) * lisse(.11, .08, f);
      d -= lac * (.004 + .003 * sin(f * 420)); d -= .003 * crete(b3(u * 40, y * 60, f * 30));
    }
    /* semelle */
    const w = .040 * r + .007 * lisse(.03, .12, f) - .006 * gau(f - .03, .04);
    const s = max(abs(u - .003) - w, abs(f - .052) - .146 * (botte ? 1.03 : 1));
    const coin = sqrt(max(abs(u - .003) - w + .035, 0) ** 2 + max(abs(f - .052) - .146 + .035, 0) ** 2) - .035;
    d = min(d, max(max(s, coin), abs(y - .015) - .015));
    return max(d, .001 - y);
  }
  /* ---- main et avant-bras, repère droit : doigts vers -y, paume vers -x, pouce vers +f ---- */
  const DOIGTS = [];
  {
    const base = [[.030, .070, .0088, .16, .30], [.0095, .079, .0090, .03, .22], [-.0105, .073, .0086, -.09, .36], [-.029, .057, .0076, -.24, .46]];
    for (const [f0, L, r, ev, cr] of base) {
      let x = .002, y = -(L1 + L2) - .083, f = f0, an = cr * .5; const s = [];
      [.45, .31, .26].forEach((q, i) => {
        const l = L * q * 1.06, nx = x - sin(an) * l, ny = y - cos(an) * cos(ev) * l, nf = f + sin(ev) * l;
        s.push([x, y, f, nx, ny, nf, r * (1 - i * .09), r * (.93 - i * .1)]); x = nx; y = ny; f = nf; an += cr * 1.15;
      }); DOIGTS.push(s);
    }
  }
  function brasNu(x, y, z, gonfle, debut) {
    const f = -z, W = -(L1 + L2);
    let d = cap(x, y, f, 0, -.08, 0, 0, -L1, -.002, .047, .040);
    d = uni(d, cap(x, y, f, .004, -L1 + .01, .002, .003, -L1 - .12, .002, .038, .034), .03);
    d = uni(d, cap(x, y, f, .003, -L1 - .1, .002, 0, W, 0, .033, .0245), .03);
    if (y < W + .06) {
      d = uni(d, SDF.boite(x, y, f, .001, W - .045, .001, .0125, .043, .036, .012), .02);
      d = uni(d, ell(x, y, f, -.008, W - .035, .024, .014, .032, .016), .012); /* éminence du pouce */
      for (let i = 0; i < 4; i++) {
        const s = DOIGTS[i]; let q = 1;
        for (let k = 0; k < 3; k++) { const c = s[k]; q = min(q, cap(x, y, f, c[0], c[1], c[2], c[3], c[4], c[5], c[6] + gonfle, c[7] + gonfle)); }
        q = uni(q, sqrt((x - s[1][0] - .002) ** 2 + (y - s[1][1]) ** 2 + (f - s[1][2]) ** 2) - s[1][6] * 1.08 - gonfle, .004); /* phalange */
        d = uni(d, q, .007);
        d = uni(d, cap(x, y, f, .0125, W - .02, s[0][2] * .5, .0125, W - .08, s[0][2], .0025, .004), .008); /* tendons */
      }
      let p = cap(x, y, f, -.004, W - .028, .030, -.017, W - .062, .055, .0125, .0105);
      p = uni(p, cap(x, y, f, -.017, W - .062, .055, -.030, W - .094, .062, .0102, .0078), .004);
      d = uni(d, p - gonfle, .010);
    }
    return max(d, y + debut);
  }

  /* ---- tête ---- */
  const TY = 1.642, TF = -.008;
  function crane(v, a, yy, f) {
    let d = ell(a, yy, f, 0, .040, -.014, .0735, .090, .094);
    d = uni(d, ell(a, yy, f, 0, -.012, .024, .0585, .085, .064), .035);
    return sou(d, ell(a, yy, f, .088, .012, .042, .018, .032, .028), .018); /* tempes */
  }
  function tete(v, x, y, z) {
    const t = v.tete, yy = y - TY, f = -z + TF, xs = x - t.biais * lisse(-.03, -.11, yy), a = abs(xs) / t.l;
    /* cou */
    let c = cap(a, yy, f, 0, -.055, -.028, 0, -.25, -.030, .0465 * t.cou, .060 * t.cou);
    c = uni(c, cap(a, yy, f, .056, -.030, -.026, .014, -.205, .018, .010, .011), .014);
    c = uni(c, ell(a, yy, f, 0, -.150, .021 * t.cou, .010, .016, .011), .016);
    if (y < 1.485) { const ax = abs(x), fz = -z; c = uni(c, max(tronc(v.T, ax, y, fz) - .001, sqrt(ax * ax + (fz - .02) ** 2) - .092, 1.365 - y), .03); c = uni(c, cap(ax, y, fz, .012, 1.432, .062, .10, 1.452, .035, .006, .007), .02); /* haut de poitrine, clavicules */ }
    if (yy < -.17) return c * .95;
    let d = crane(v, a, yy, f);
    d = uni(d, cap(a, yy, f, .0565 * t.mach, -.040, -.004, .051 * t.mach, -.066, .016, .012, .0135), .026); /* angle de la mâchoire */
    d = uni(d, cap(a, yy, f, .050 * t.mach, -.067, .016, .014, -.105, .064, .0135, .0145), .022);
    d = uni(d, ell(a, yy, f, 0, -.104, .070, .018, .013, .013), .014); /* menton */
    if (t.gras) d = uni(d, ell(a, yy, f, .035, -.075, .035, .035, .038, .042), .03);
    d = uni(d, cap(a, yy, f, .008, .030, .082, .046, .028, .060, .0095 * t.arc, .0085 * t.arc), .016); /* arcades */
    d = uni(d, ell(a, yy, f, .046, -.013, .055, .019, .0125, .021), .024); /* pommettes */
    if (!t.gras) d = sou(d, ell(a, yy, f, .060, -.052, .044, .0125, .023, .022), .022 * t.creux); /* joues creuses */
    d = uni(d, ell(a, yy, f, 0, -.066, .070, .027, .026, .022), .016); /* pourtour de la bouche */
    /* orbites */
    d = sou(d, ell(a, yy, f, .0315, .004, .091, .0185, .0145, .021), .012);
    d = uni(d, max(sqrt((a - .0315) ** 2 + (yy - .003) ** 2 + (f - .0655) ** 2) - .0158, .0046 - abs(yy - .0012 + (a - .03) * .15)), .003); /* paupières */
    d = uni(d, cap(a, yy, f, .020, -.013, .080, .044, -.011, .070, .0032, .003), .006); /* poches */
    /* nez */
    const nx = a - t.nezt * 0;
    d = uni(d, cap(nx, yy, f, 0, .020, .082, 0, -.022, .1035 * t.nez, .0062, .0088), .011);
    d = uni(d, ell(nx, yy, f, 0, -.026, .1035 * t.nez, .0095, .0085, .0095), .006);
    d = uni(d, ell(nx, yy, f, .0115, -.030, .0925, .0072, .0072, .0105), .006);
    d = sou(d, ell(nx, yy, f, .0062, -.038, .1000, .0036, .0055, .0058), .003);
    /* sillons */
    d = sou(d, cap(a, yy, f, .019, -.031, .093, .034, -.066, .079, .0018, .0014), .009);
    if (t.vieux) d = sou(d, min(cap(a, yy, f, 0, .056, .0885, .034, .053, .075, .001, .001), cap(a, yy, f, 0, .071, .085, .032, .068, .073, .001, .001)), .006);
    /* lèvres puis ouverture */
    const ym = yy + .0675 + a * a * 5;
    d = uni(d, cap(a, ym, f, 0, .0125, .0905, .020, .004, .0815, .0052, .0035), .005);
    d = uni(d, cap(a, ym, f, 0, -.0165, .0865, .019, -.006, .0800, .0058, .0035), .005);
    d = sou(d, ell(a, ym, f, 0, -.002, .078, .0215, .0125 * t.ouvre, .034), .004);
    /* oreilles */
    if (a > .055) {
      const oz = f + .012 + (yy) * .25, ox = a - .0755 - max(-oz, 0) * .35;
      let o = ell(ox, yy, oz, 0, -.004, 0, .0055, .031, .0185);
      o = sou(o, ell(ox, yy, oz, .006, .002, .002, .0048, .019, .0105), .003);
      o = uni(o, ell(ox, yy, oz, .001, -.012, .012, .004, .008, .004), .003);
      d = uni(d, o, .007);
    }
    return uni(d, c, .022);
  }
  function cheveux(v, x, y, z) {
    const t = v.tete, yy = y - TY, f = -z + TF, a = abs(x) / t.l, c = v.chev;
    const cr = crane(v, a, yy, f);
    let L = mix(-.085, c.front, lisse(-.035, .068, f)); if (a > .05) L = max(L, mix(-.085, .035, lisse(-.012, .02, f)));
    const h = yy - L + (b3(x * 60, yy * 30, f * 60) - .5) * .014, br = b3(x * 110 + yy * 30, yy * 26, f * 110);
    let d = cr + .003 - (c.ep * (.55 + .9 * br) + .004) * lisse(-.004, .022, h);
    if (c.calv) d += .02 * lisse(.05, .075, yy);
    if (c.long) {
      const o = sin(yy * 38 + x * 40) * .004, m = (b3(x * 130, yy * 9, f * 130) - .5) * .018 + (b3(x * 50, yy * 5, f * 50) - .5) * .02;
      let g = cap(a, yy, f, .060 + o, .055, .012, .073 + o, -.060, .004, .016, .017);
      g = uni(g, cap(a, yy, f, .073 + o, -.060, .004, .066 + o, -.185, .018, .017, .006), .012);
      g = uni(g, ell(a, yy, f, 0, -.055, -.062, .074, .155, .036), .03);
      d = max(d, -(h + .012) * .7); return uni(d, g - m, .014);
    }
    return max(d, -(h + .012) * .7);
  }
  function casque(v, x, y, z) {
    const yy = y - TY, f = -z + TF, a = abs(x);
    let d = ell(a, yy, f, 0, .036, -.012, .099, .115, .122);

    const L = f > .02 ? .046 + (f - .02) * .12 : mix(-.028, .046, lisse(-.03, .02, f)); /* bord découpé aux oreilles */
    d = max(d, (L - yy) * .9);
    return uni(d, max(ell(a, yy, f, 0, .036, -.012, .107, .123, .131), abs(yy - L - .004) - .006), .006); /* rebord */
  }

  /* ------------------------------------------------------------------ */
  /* Variantes                                                            */
  /* ------------------------------------------------------------------ */
  const PH = [[.78, .15, .10, 0], [.88, .162, .108, -.008], [.96, .160, .108, -.004], [1.06, .140, .094, .004], [1.16, .142, .096, .006], [1.28, .160, .112, .006], [1.37, .163, .108, .0], [1.42, .140, .088, -.008], [1.47, .085, .064, -.014]];
  const PF = [[.78, .16, .105, 0], [.88, .172, .112, -.012], [.96, .163, .108, -.006], [1.07, .126, .086, .004], [1.16, .128, .088, .006], [1.28, .144, .102, .006], [1.37, .149, .098, .0], [1.42, .130, .082, -.008], [1.47, .078, .060, -.014]];
  const PC = [[.78, .17, .12, .01], [.88, .188, .135, .012], [.96, .200, .155, .032], [1.06, .204, .172, .048], [1.16, .198, .165, .044], [1.28, .190, .140, .022], [1.37, .178, .120, .005], [1.42, .150, .095, -.006], [1.47, .092, .070, -.014]];
  const TETE = { l: 1, cou: 1, mach: 1, creux: 1, arc: 1, nez: 1, nezt: 0, ouvre: 1, biais: .003, vieux: 0, gras: 0 };
  const VAR = [
    { nom: 'homme', T: PH, gros: 1, cuisse: 1, ech: [1, 1, 1], bras: 1, botte: false, motif: 0,
      tete: { creux: 1.1, biais: .004 }, chev: { front: .076, ep: .010 },
      haut: { ep: .011, ample: .012, manche: .011, longue: false, fin: .185, bas: .885, enc: .066, pli: 1 },
      bas: { ep: .010, jambe: .012, fin: .055, pli: 1 } },
    { nom: 'femme', T: PF, gros: .86, cuisse: .98, ech: [.93, .94, .93], bras: .87, botte: false, motif: 0,
      tete: { l: .95, cou: .86, mach: .88, arc: .72, nez: .98, creux: .95, biais: -.003, ouvre: .9 }, chev: { front: .074, ep: .012, long: true },
      haut: { ep: .012, ample: .010, manche: .012, longue: true, fin: .50, bas: .90, enc: .072, pli: .95, poitrine: true },
      bas: { ep: .007, jambe: .000, fin: .075, pli: .75 } },
    { nom: 'corpulent', T: PC, gros: 1.24, cuisse: 1.17, ech: [1.08, 1.06, 1.08], bras: 1.18, botte: true, motif: 1,
      tete: { l: 1.07, cou: 1.2, mach: 1.1, creux: .35, gras: 1, ouvre: 1.1, biais: .002 }, chev: { front: .083, ep: .006, calv: true },
      haut: { ep: .011, ample: .006, manche: .012, longue: true, fin: .40, bas: .90, enc: .07, pli: .8, col: true, poches: [[.085, 1.30, .045, .05]] },
      bas: { ep: .011, jambe: .014, fin: .06, pli: 1 } },
    { nom: 'ouvrier', T: PH, gros: 1.05, cuisse: 1.03, ech: [1.01, .985, 1.01], bras: 1.03, botte: true, motif: 2,
      tete: { l: .99, cou: .95, mach: .96, creux: 1.3, nez: 1.06, vieux: 1, ouvre: 1.15, biais: -.005 }, chev: { front: .098, ep: .007, calv: true },
      haut: { ep: .017, ample: .014, manche: .013, longue: true, fin: .535, bas: .865, enc: .07, pli: 1.15, col: true, poches: [[.085, .97, .05, .045], [.082, 1.31, .04, .04]] },
      bas: { ep: .012, jambe: .016, fin: .05, pli: 1.1, cargo: true } },
    { nom: 'militaire', T: PH, gros: 1.08, cuisse: 1.05, ech: [1.02, 1.02, 1.02], bras: 1.05, botte: true, motif: 3, gilet: true, casque: true,
      tete: { l: 1.02, cou: 1.08, mach: 1.07, arc: 1.12, creux: .9, biais: .003 }, chev: null,
      haut: { ep: .013, ample: .010, manche: .012, longue: true, fin: .53, bas: .875, enc: .07, pli: 1.1, col: true },
      bas: { ep: .012, jambe: .015, fin: .075, pli: 1.1, cargo: true } }
  ];
  VAR.forEach((v, i) => { v.id = i; v.T = profil(v.T); v.tete = Object.assign({}, TETE, v.tete); });

  /* ------------------------------------------------------------------ */
  /* Assemblage : maillage, poids, peinture                               */
  /* ------------------------------------------------------------------ */
  const pd = new Float32Array(18), pt = [0, 0, 0]; /* poids ; peinture = [ombre, sang, teinte] */
  function poidsTronc(v, x, y, z) {
    pd.fill(0);
    const a = abs(x), s = x < 0 ? 3 : 0;
    const dT = tronc(v.T, a, y, -z), dB = bras(a, y, z, v.gros), br = lisse(-.025, .035, dT - dB) * lisse(.07, .13, a);
    const th = lisse(1.24, 1.12, y), ba = lisse(1.08, .98, y), co = lisse(1.455, 1.53, y);
    const cu = lisse(.985, .83, y - .02 * lisse(.05, .15, a)), dr = lisse(-.03, .03, x);
    const t = 1 - br, bb = t * ba;
    pd[0] = bb * (1 - cu); pd[12] = bb * cu * dr; pd[15] = bb * cu * (1 - dr);
    pd[1] = t * (1 - ba) * th; pd[2] = t * (1 - ba) * (1 - th) * (1 - co); pd[3] = t * (1 - ba) * (1 - th) * co;
    const av = lisse(L1 - .045, L1 + .045, leLong(a, y, z));
    pd[6 + s] = br * (1 - av); pd[7 + s] = br * av;
  }
  function poidsBas(v, x, y, z) {
    poidsTronc(v, x, y, z); const br = pd[6] + pd[7] + pd[9] + pd[10]; pd[0] += br; pd[6] = pd[7] = pd[9] = pd[10] = 0;
    const ge = lisse(GY + .055, GY - .055, y); pd[13] = pd[12] * ge; pd[12] *= 1 - ge; pd[16] = pd[15] * ge; pd[15] *= 1 - ge;
  }
  function poidsTete(v, x, y, z) {
    pd.fill(0); const yy = y - TY, f = -z + TF, u = y + max(f, 0) * 1.3 * lisse(1.47, 1.53, y), t = lisse(1.48, 1.555, u), c = lisse(1.41, 1.48, y);
    const m = lisse(-.062, -.074, yy + .0675 - .0675 + abs(x) * abs(x) * 5 - .004) * lisse(.0, .05, f) * lisse(-.15, -.115, yy);
    pd[5] = t * m; pd[4] = t * (1 - m); pd[3] = (1 - t) * c; pd[2] = (1 - t) * (1 - c);
  }
  function poidsCheveux(v, x, y) { pd.fill(0); const t = lisse(1.42, 1.54, y); pd[4] = t; pd[3] = (1 - t) * .6; pd[2] = (1 - t) * .4; }
  const seul = o => () => { pd.fill(0); pd[o] = 1; };

  const M0 = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(DB[0], DB[1], DB[2]))).setPosition(EP[0], EP[1], EP[2]);

  class Assemblage {
    constructor() { this.P = []; this.N = []; this.I = []; this.F = []; this.SI = []; this.SW = []; }
    /* geo ; mat = identifiant ; poids(v,x,y,z) écrit pd ; peint(x,y,z,nx,ny,nz) écrit pt ; miroir */
    ajoute(v, geo, mat, poids, peint, miroir) {
      const p = geo.attributes.position.array, n = geo.attributes.normal.array, id = geo.index.array, b = this.P.length / 3, m = miroir ? -1 : 1;
      for (let i = 0; i < p.length; i += 3) {
        const x = p[i] * m, y = p[i + 1], z = p[i + 2], nx = n[i] * m, ny = n[i + 1], nz = n[i + 2];
        this.P.push(x, y, z); this.N.push(nx, ny, nz);
        pt[0] = pt[1] = pt[2] = 0; if (peint) peint(x, y, z, nx, ny, nz);
        this.F.push(mat, pt[0], pt[1], pt[2]);
        poids(v, x, y, z);
        let s = 0; const ii = [0, 0, 0, 0], ww = [0, 0, 0, 0];
        for (let k = 0; k < 4; k++) { let q = -1, w = .004; for (let j = 0; j < 18; j++) if (pd[j] > w) { w = pd[j]; q = j; } if (q < 0) break; ii[k] = q; ww[k] = w; s += w; pd[q] = 0; }
        this.SI.push(ii[0], ii[1], ii[2], ii[3]); this.SW.push(ww[0] / s, ww[1] / s, ww[2] / s, ww[3] / s);
      }
      for (let i = 0; i < id.length; i += 3) miroir ? this.I.push(b + id[i], b + id[i + 2], b + id[i + 1]) : this.I.push(b + id[i], b + id[i + 1], b + id[i + 2]);
    }
    geometrie() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
      g.setAttribute('info', new THREE.Float32BufferAttribute(this.F, 4));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.SI, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.SW, 4));
      g.setIndex(this.I);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .8, 0), 1.7);
      return g;
    }
  }

  /* peintures */
  function peintTete(v) {
    return (x, y, z, nx, ny, nz) => {
      const yy = y - TY, f = -z + TF, a = abs(x), ym = yy + .0675 + a * a * 5;
      const oeil = gau(sqrt(((a - .0305) / 1.2) ** 2 + ((yy - .001) * 1.15) ** 2), .0205) * lisse(.03, .06, f);
      const bouche = lisse(1.12, .86, sqrt((a / .0215) ** 2 + ((ym + .002) / (.0125 * v.tete.ouvre)) ** 2)) * lisse(.05, .06, f);
      const nar = gau(sqrt((a - .0062) ** 2 + (yy + .038) ** 2 + (f - .099) ** 2), .006);
      pt[0] = min(1, max(oeil * .80, bouche * lisse(.092, .078, f) + bouche * .25, nar * .85, lisse(-.09, -.13, yy) * lisse(.07, .0, f) * .35));
      const e = sqrt((a * .85) ** 2 + max(-yy - .070, (yy + .070) * 1.7) ** 2 * .42);
      pt[1] = f > .01 ? lisse(.052, .012, e) + .55 * lisse(.05, .0, a) * lisse(-.09, -.12, yy) : 0;
      pt[2] = max(gau(sqrt(a * a * .28 + (abs(ym + .002) - .0135) ** 2), .006) * lisse(.06, .07, f), oeil * .7, bouche);
    };
  }
  function peintBras(x, y, z) { /* repère local */
    const l = -y - L1 - L2; pt[0] = lisse(.115, .165, l) * .55; pt[1] = lisse(.02, .15, l) * .75; pt[2] = lisse(.06, .1, l) * .35;
  }
  function peintHaut(v) {
    const h = v.haut;
    return (x, y, z, nx, ny, nz) => {
      const a = abs(x), f = -z, s = leLong(a, y, z), na = nx * (x < 0 ? -1 : 1) * DB[0] + ny * DB[1] + nz * DB[2];
      const bout = max(lisse(.7, .95, na) * lisse(h.fin - .012, h.fin - .004, s) * lisse(.13, .17, a), lisse(-.6, -.95, ny) * lisse(h.bas + .035, h.bas + .015, y));
      const enc = lisse(-.004, .004, h.enc + .003 - cap(a, y, f, 0, 1.44, h.col ? 0 : .045, 0, 1.62, -.012, 0, 0)) * lisse(.3, .8, ny + (f > 0 ? 0 : .4));
      pt[0] = max(bout * .92, enc * .7, gau(sqrt((a - .15) ** 2 + (y - 1.3) ** 2), .05) * .35);
      pt[1] = lisse(-.02, .08, f) * (gau(sqrt(x * x + ((y - 1.38) * .62) ** 2), .11) * .95 + .35 * gau(x - .05 * sin(y * 21), .06)) + lisse(h.fin - .16, h.fin, s) * lisse(.13, .17, a) * .55;
    };
  }
  function peintBas(v) {
    return (x, y, z, nx, ny) => {
      const a = abs(x), f = -z;
      pt[0] = max(lisse(-.6, -.95, ny) * lisse(v.bas.fin + .03, v.bas.fin + .012, y) * .92, gau(a, .035) * lisse(.93, .80, y) * lisse(.55, .7, y) * .5);
      pt[1] = lisse(0, .07, f) * .35 * lisse(.6, .8, y); pt[2] = lisse(0, .08, f) * gau(y - .72, .16) + .7 * lisse(.03, .06, f) * gau(y - GY, .06);
    };
  }
  const peintPied = (x, y) => { pt[2] = y < .0295 ? 1 : 0; pt[0] = lisse(.02, 0, y) * .3; };
  const peintChev = (x, y, z, nx, ny) => { pt[0] = lisse(-.2, -.9, ny) * .5; };

  const dentsGeo = v => { /* deux arcades de petites dents arrondies */
    const r = hasard(31 + v.id), out = [];
    for (const h of [1, -1]) for (let i = 0; i < 8; i++) {
      if (r() < .1) continue;
      const an = (i - 3.5) * .30, R = .0215 * (h > 0 ? 1 : .94), x = sin(an) * R, f = .0575 + cos(an) * R * 1.15, l = h > 0 ? .0088 : .0075;
      const g = new THREE.SphereGeometry(1, 6, 4); const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const q = c => Math.sign(c) * abs(c) ** .55; p.setXYZ(k, q(p.getX(k)) * .0031, q(p.getY(k)) * l * .5, q(p.getZ(k)) * .0022); }
      g.computeVertexNormals();
      const y0 = TY - .0675 - x * x * 5 + (h > 0 ? .0064 : -.0108) * v.tete.ouvre + (r() - .5) * .0014;
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((r() - .5) * .2, -an, (r() - .5) * .28)).setPosition(x * v.tete.l, y0, -(f - TF))); out.push([g, h]);
    }
    return out;
  };
  const oeilGeo = (() => { const g = new THREE.SphereGeometry(.0132, 14, 10); return g; })();

  const PAS = [ /* tête, cheveux, bras, vêtement, chaussure, gilet */
    { tete: .0051, chev: .0078, bras: .0060, tissu: .0145, pied: .011, gilet: .0125, gonfle: 0 },
    { tete: .0135, chev: .017, bras: .015, tissu: .031, pied: .021, gilet: .028, gonfle: .003 }
  ];
  const commun = [{}, {}];
  let geos = [], progresser = null;
  const souffler = () => new Promise(r => setTimeout(r, 0));

  async function fabriquer(progres) {
    let fait = 0; const total = 2 + VAR.length * 5, pas = async () => { progres && progres(++fait / total, 'Réveil des infectés'); await souffler(); };
    for (let l = 0; l < 2; l++) {
      const p = PAS[l], W = L1 + L2;
      for (const s of [.10, .33, .45]) commun[l]['bras' + s] = mailler({ min: [-.085, -W - .185, -.085], max: [.06, .01 - s, .06], pas: p.bras, f: (x, y, z) => brasNu(x, y, z, p.gonfle, s) });
      for (const b of [0, 1]) commun[l]['pied' + b] = mailler({ min: [HAN - .07, -.01, -.22], max: [HAN + .09, b ? .24 : .16, .11], pas: p.pied, f: (x, y, z) => chaussure(b, x, y, z) });
      await pas();
    }
    for (const v of VAR) {
      const as = [new Assemblage(), new Assemblage()];
      for (let l = 0; l < 2; l++) {
        const p = PAS[l], A = as[l];
        A.ajoute(v, mailler({ min: [-.10, 1.355, -.13], max: [.10, 1.79, .13], pas: p.tete, f: (x, y, z) => tete(v, x, y, z) }), 0, poidsTete, peintTete(v));
        if (!l) await pas();
        if (v.chev) A.ajoute(v, mailler({ min: [-.12, v.chev.long ? 1.43 : 1.55, -.12], max: [.12, 1.82, .14], pas: p.chev, f: (x, y, z) => cheveux(v, x, y, z) }), 4, poidsCheveux, peintChev);
        if (v.casque) A.ajoute(v, mailler({ min: [-.12, 1.50, -.15], max: [.12, 1.83, .15], pas: p.chev, f: (x, y, z) => casque(v, x, y, z) }), 7, seul(4), (x, y, z) => { pt[0] = lisse(-.006, -.016, ell(abs(x), y - TY, -z + TF, 0, .036, -.012, .099, .115, .122)) * .97; });
        for (const s of [1, -1]) {
          const g = oeilGeo.clone().translate(s * .0315 * v.tete.l, TY + .003, -(.0655 - TF));
          A.ajoute(v, g, 5, seul(4), (x, y) => { pt[0] = (abs(x) - .0315 * v.tete.l) / .0132; pt[1] = (y - TY - .003) / .0132; });
        }
        if (!l) for (const [g, h] of dentsGeo(v)) A.ajoute(v, g, 6, seul(h > 0 ? 4 : 5), null);
        if (!l) await pas();
        A.ajoute(v, mailler({ min: [-.33, .84, -.47], max: [.33, 1.56, .22], pas: p.tissu, f: (x, y, z) => haut(v, x, y, z) }), 1, poidsTronc, peintHaut(v));
        if (!l) await pas();
        A.ajoute(v, mailler({ min: [-.26, .03, -.23], max: [.26, 1.05, .2], pas: p.tissu, f: (x, y, z) => bas(v, x, y, z) }), 2, poidsBas, peintBas(v));
        if (v.gilet) A.ajoute(v, mailler({ min: [-.24, 1.05, -.2], max: [.24, 1.51, .2], pas: p.gilet, f: (x, y, z) => gilet(v, x, y, z) }), 7, poidsTronc, null);
        if (!l) await pas();
        /* bras : mis à l'échelle en épaisseur puis posés dans le repère du corps */
        const gb = commun[l]['bras' + (v.haut.fin > .48 ? .45 : v.haut.fin > .38 ? .33 : .10)].clone(), q = gb.attributes.position; const F0 = [];
        for (let i = 0; i < q.count; i++) { const e = mix(v.bras, 1 + (v.bras - 1) * .5, lisse(L1 + L2 - .06, L1 + L2, -q.getY(i))); peintBras(q.getX(i), q.getY(i), q.getZ(i)); F0.push(pt[0], pt[1], pt[2]); q.setX(i, q.getX(i) * e); q.setZ(i, q.getZ(i) * e); }
        gb.applyMatrix4(M0);
        for (const m of [false, true]) {
          let i = 0; const s = m ? 3 : 0;
          A.ajoute(v, gb, 0, (w, x, y, z) => {
            pd.fill(0); const t = leLong(abs(x), y, z), av = lisse(L1 - .045, L1 + .045, t), ma = lisse(L1 + L2 - .025, L1 + L2 + .022, t);
            pd[6 + s] = 1 - av; pd[7 + s] = av * (1 - ma); pd[8 + s] = ma;
          }, () => { pt[0] = F0[i++]; pt[1] = F0[i++]; pt[2] = F0[i++]; }, m);
          A.ajoute(v, commun[l]['pied' + (v.botte ? 1 : 0)], 3, (w, x, y) => { pd.fill(0); const t = lisse(.15, .085, y); pd[14 + s] = t; pd[13 + s] = 1 - t; }, peintPied, m);
        }
      }
      geos.push([as[0].geometrie(), as[1].geometrie()]);
      await pas();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Matériau                                                             */
  /* ------------------------------------------------------------------ */
  let texBruit = null;
  function creerBruit() {
    const n = 256, R = new Uint8Array(n * n), d = new Uint8Array(n * n * 4), r = hasard(9);
    for (let i = 0; i < n * n; i++) R[i] = r() * 256;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; d[i * 4] = R[i]; d[i * 4 + 1] = R[((y - 17 & 255) * n) + (x - 37 & 255)]; d[i * 4 + 3] = 255; }
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }
  const NP = 6;
  const FRAG_TETE = `
varying vec3 vRepos; varying vec4 vInfo;
uniform sampler2D uBruit; uniform vec3 uPeau, uHaut, uBas, uPied, uChev, uGil; uniform vec4 uPlaies[${NP}]; uniform vec4 uIndiv; /* graine, sang, saleté, motif */
float zb(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); vec2 rg=texture2D(uBruit,(i.xy+vec2(37.,17.)*i.z+f.xy+.5)/256.).yx; return mix(rg.x,rg.y,f.z); }
float zf(vec3 p){ return zb(p)*.55+zb(p*2.13+7.)*.3+zb(p*4.31+3.)*.15; }
float zMat, zSang, zPlaie, zPx;
float zHaut(vec3 p){ float r=0.;
  if(zMat<.5) r= (zb(p*750.)*.00018+zb(p*260.)*.0003+zb(p*90.)*.0006)*(1.-.4*zSang)+zSang*.0004-zPlaie*.004;
  else if(zMat<2.5){ float t=sin(p.x*2600.+p.z*1500.)*sin(p.y*2600.+p.z*700.); float pl=zb(vec3(p.x*30.+p.y*22.,p.y*42.-p.z*20.,p.z*30.)); pl=max(0.,1.-1.6*(2.*pl-1.)*(2.*pl-1.));
    r=t*.00012*smoothstep(.0011,.0004,zPx)+pl*pl*.0020+zb(p*160.)*.0005-zPlaie*.003; }
  else if(zMat<3.5) r=zb(p*300.)*.0004+zb(p*70.)*.001;
  else if(zMat<4.5) r=zb(p*vec3(620.,55.,620.))*.0016+zb(p*vec3(210.,20.,210.))*.0022;
  else if(zMat>6.5) r=zb(p*420.)*.0003;
  return r; }
`;
  const FRAG_COUL = `
zMat=floor(vInfo.x+.5); zPx=length(fwidth(vRepos)); zSang=0.; zPlaie=0.;
vec3 zp=vRepos, zq=zp+uIndiv.x*3.7; float zr=.9, zg=zf(zq*9.), zh=zf(zq*46.); vec3 zc;
if(zMat<.5){
  zc=uPeau*(.66+.34*zh);
  zc=mix(zc,uPeau*vec3(.62,.50,.56),smoothstep(.46,.72,zg)*.75);           /* lividités */
  zc=mix(zc,uPeau*vec3(.96,.92,.70),smoothstep(.5,.28,zg)*.55);
  float ve=abs(zb(zq*24.+zb(zq*60.)*.7)-.5)+abs(zb(zq*11.)-.5)*.35; zc=mix(zc,uPeau*vec3(.36,.38,.50),smoothstep(.075,.0,ve)*.42*smoothstep(.42,.62,zf(zq*7.+2.))); /* veines */
  zc*=.88+.24*zb(zq*520.); 
  zc=mix(zc,uPeau*vec3(.55,.24,.21),vInfo.w*.55);
  zc=mix(zc,vec3(.012,.004,.004),clamp(vInfo.y,0.,1.)*.93);
  zr=.56+.2*zh;
} else if(zMat<1.5||(zMat>1.5&&zMat<2.5)||zMat>6.5){
  bool h=zMat<1.5; vec3 b=h?uHaut:zMat<2.5?uBas:uGil; float m=uIndiv.w;
  if(m>2.5){ float k1=zf(zq*13.), k2=zf(zq*15.+20.); if(zMat<6.5){ b=mix(b,b*vec3(.45,.40,.30),smoothstep(.50,.53,k1)); b=mix(b,b*vec3(.26,.32,.20),smoothstep(.55,.58,k2)); b=mix(b,b*vec3(1.7,1.55,1.3),smoothstep(.36,.34,k1)*.7); } }
  else if(h&&m>1.5){ float y=zp.y; bool br=abs(zp.x)>.19&&zp.z<-.06; float s=br?dot(vec3(abs(zp.x),zp.y,zp.z)-vec3(${EP.join(',')}),vec3(${DB.map(d => d.toFixed(5)).join(',')})):y;
    float bd=br?step(abs(s-.36),.025):max(step(abs(y-1.04),.025),step(abs(y-1.17),.025)); bd=max(bd,br?0.:step(abs(abs(zp.x)-.105),.022)*step(1.17,y)); b=mix(b,vec3(.42,.43,.41),bd); zr-=.35*bd; }
  else if(h&&m>.5){ vec2 c=vec2(zp.x+zp.z*.6,zp.y)/.085; vec2 g=step(.5,fract(c)); b*=mix(1.,.34,(g.x+g.y)*.5); vec2 l=step(abs(fract(c+.25)-.5),vec2(.03)); b=mix(b,vec3(.34,.30,.22),max(l.x,l.y)*.5); }
  if(h&&m>.5&&zp.z<-.05&&zp.y<1.42) b*=1.-.55*smoothstep(.0035,.0015,abs(zp.x));                                   /* fermeture */
  if(!h&&zMat<2.5){ b=mix(b,b*1.55+.012,vInfo.w*.6); if(abs(abs(zp.x)-.1)<.09){ float co=abs(zp.z+.004); b*=1.-.35*smoothstep(.0035,.0015,co)*step(.1,abs(zp.x)); } }
  zc=b*(.70+.55*zh)*(.9+.2*zb(zq*vec3(900.,300.,900.)));
  float sa=smoothstep(.50,.72,zf(zq*5.+4.)*.75+zh*.25+uIndiv.z*.14+(zMat>1.5?smoothstep(.55,.05,zp.y)*.20:0.)); zc=mix(zc,vec3(.060,.045,.030)*(.6+.7*zh),sa*.62); /* boue */
  zc=mix(zc,vec3(.004),clamp(vInfo.y,0.,1.)); zr=.93;
} else if(zMat<3.5){ zc=mix(uPied,uPied*.3+.02,step(.5,vInfo.w)*.8)*(.6+.7*zh); zc=mix(zc,vec3(.065,.050,.034),smoothstep(.42,.62,zg+smoothstep(.09,.0,zp.y)*.22)*.75); zc*=1.-vInfo.y; zr=.75; }
else if(zMat<4.5){ zc=uChev*(.45+1.1*zb(zp*vec3(620.,40.,620.)))*(.7+.6*zg); zc*=1.-vInfo.y; zr=.62; }
else if(zMat<5.5){ float r=length(vInfo.yz); zc=mix(vec3(.36,.33,.25),vec3(.22,.04,.03),smoothstep(.55,.95,r+zb(zq*500.)*.35)*.6); zc=mix(zc,vec3(.23,.26,.25),smoothstep(.50,.44,r)); zc=mix(zc,vec3(.09,.10,.10),smoothstep(.21,.15,r)*.65); zc=mix(zc,vec3(.06),smoothstep(.52,.49,r)*smoothstep(.42,.47,r)*.5); zr=.16; }
else { zc=vec3(.36,.29,.16)*(.6+.6*zb(zp*600.)); zc=mix(zc,vec3(.10,.012,.008),smoothstep(.45,.7,zb(zq*170.))*.6); zr=.3; }
if(zMat<4.5||zMat>6.5){
  float bn=zf(zq*38.+9.); if(zMat<3.5) zSang=smoothstep(.50,.60,vInfo.z*uIndiv.y*.62+bn*.80-.30);
  for(int i=0;i<${NP};i++){ vec4 w=uPlaies[i]; if(w.w<=0.) continue; float d=distance(zp,w.xyz)/w.w+(zh-.5)*.9; zPlaie=max(zPlaie,smoothstep(.52,.26,d)); zSang=max(zSang,smoothstep(1.15,.55,d));
    vec3 e=zp-w.xyz; zSang=max(zSang,smoothstep(.55,.15,abs(e.x+(zb(zq*22.)-.5)*.02)/w.w)*smoothstep(-6.5*w.w,-1.*w.w,e.y)*step(e.y,0.)*smoothstep(1.3,.8,abs(e.z)/w.w)*smoothstep(.35,.6,zb(vec3(zq.x*90.,zq.y*8.,zq.z*90.)))); }
  vec3 sg=mix(vec3(.060,.008,.006),vec3(.020,.006,.005),smoothstep(.3,.7,bn)); if(zMat>.5) sg*=.75;
  zc=mix(zc,sg,zSang*.9); zc=mix(zc,vec3(.055,.004,.004)*(.5+zh),zPlaie); zr=mix(zr,zMat<.5?.33:.6,max(zSang*.8,zPlaie));
}
diffuseColor.rgb=zc;
`;
  const FRAG_NORM = `
if(zPx<.006){ vec3 dx=dFdx(vRepos), dy=dFdy(vRepos); float h0=zHaut(vRepos); vec2 dh=vec2(zHaut(vRepos+dx),zHaut(vRepos+dy))-h0; dh*=smoothstep(.006,.0015,zPx);
  vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), zr1=cross(sy,normal), zr2=cross(normal,sx); float dt=dot(sx,zr1);
  normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*zr1+dh.y*zr2)); }
`;
  /* fonction unique pour tous : même source, donc programme GPU partagé */
  function greffe(sh) {
    Object.assign(sh.uniforms, this.userData.u);
    sh.vertexShader = 'attribute vec4 info; varying vec3 vRepos; varying vec4 vInfo;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRepos=position; vInfo=info;');
    sh.fragmentShader = FRAG_TETE + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_COUL)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=zr;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FRAG_NORM);
  }
  function creerMateriau() {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, skinning: true, envMapIntensity: .8 });
    const c = () => ({ value: new THREE.Color() });
    m.userData.u = { uBruit: { value: texBruit }, uPeau: c(), uHaut: c(), uBas: c(), uPied: c(), uChev: c(), uGil: c(), uPlaies: { value: Array.from({ length: NP }, () => new THREE.Vector4()) }, uIndiv: { value: new THREE.Vector4() } };
    m.onBeforeCompile = greffe; return m;
  }
  const PEAUX = [0xaaa08e, 0x9f9782, 0xb0a08f, 0x979580, 0x7a6250, 0xa39488, 0x5f4a3c], CHEV = [0x2b2119, 0x1a1613, 0x4a3522, 0x6b5a45, 0x7d7a74, 0x3a2418];
  const HAUTS = [
    [0x6b6f74, 0x7d3a33, 0x3d4a3c, 0x8c8472, 0x33404f, 0xa39c8c], [0x7a5560, 0x4d5a6b, 0x8b8578, 0x5c4a3b, 0x474747, 0x6d7a5e],
    [0x8a3a30, 0x3f5f78, 0x5a6b42, 0x7d6a4a], [0xc2601c, 0x33485f, 0xb8a02c], [0x5f6647, 0x676a50]];
  const BASP = [[0x38475c, 0x2c3440, 0x4b4a45, 0x5a4d3c], [0x2b3546, 0x26262a, 0x4d5b70], [0x3d3a33, 0x4a4436, 0x37424f], [0x2f3b4c, 0x4c463a, 0x3b3b3b], [0x5f6647]];
  const PIEDS = [[0x8a8680, 0x3a3a3c, 0x5b4a3c], [0x6b6560, 0x2a2626, 0x7a6a5c], [0x3b2a1e, 0x241f1b], [0x6b4a2a, 0x3a2b1f], [0x241f1a]];

  let scene = null, matOmbre = null, matProf = null; /* l'ombre vient toujours du maillage léger, un peu rentré */
  const _m = new THREE.Matrix4(), inverses = OS.map(([o]) => new THREE.Matrix4().makeTranslation(-o[0], -o[1], -o[2]));
  const reserve = [], actifs = [], corps = [];
  let compteur = 0;

  function fabriqueIndividu() {
    const g = new THREE.Group(); g.visible = false;
    const os = OS.map(([o, p], i) => { const b = new THREE.Bone(); const q = p < 0 ? [0, 0, 0] : OS[p][0]; b.position.set(o[0] - q[0], o[1] - q[1], o[2] - q[2]); return b; });
    OS.forEach(([, p], i) => p < 0 ? g.add(os[i]) : os[p].add(os[i]));
    for (const i of [6, 9]) os[i].rotation.order = 'ZXY';
    const sk = new THREE.Skeleton(os, inverses), mat = creerMateriau();
    const pres = new THREE.SkinnedMesh(geos[0][0], mat), loin = new THREE.SkinnedMesh(geos[0][1], mat);
    for (const m of [pres, loin]) { m.bind(sk, _m); m.receiveShadow = true; g.add(m); }
    loin.customDepthMaterial = matProf; pres.castShadow = false; loin.castShadow = true; pres.visible = false;
    scene.add(g);
    return {
      g, os, mat, pres, loin, n: compteur++, p: new THREE.Vector3(), q: new Float32Array(NC), c: new Float32Array(NC), pied: [new Float32Array(4), new Float32Array(4)],
      bp: new THREE.Vector3(), bq: new THREE.Quaternion(), but: new THREE.Vector3(), vu: new THREE.Vector3(), foyer: new THREE.Vector3(), pente: new THREE.Quaternion()
    };
  }

  const pioche = l => l[random() * l.length | 0];
  function habiller(z, varId) {
    const v = VAR[varId], u = z.mat.userData.u; z.v = v;
    z.pres.geometry = geos[varId][0]; z.loin.geometry = geos[varId][1];
    const teinte = (c, hex, j) => { c.setHex(hex).convertSRGBToLinear().multiplyScalar(.85 + random() * .3); if (j) c.offsetHSL((random() - .5) * j, j > .015 ? -.12 : 0, 0); };
    teinte(u.uPeau.value, pioche(PEAUX), .01); teinte(u.uHaut.value, pioche(HAUTS[varId]), .02); teinte(u.uBas.value, pioche(BASP[varId]), .02);
    teinte(u.uPied.value, pioche(PIEDS[varId])); teinte(u.uChev.value, pioche(CHEV)); teinte(u.uGil.value, 0x4a4c38);
    if (varId === 4) u.uBas.value.copy(u.uHaut.value);
    for (const w of u.uPlaies.value) w.set(0, 0, 0, 0); z.nPlaies = 0;
    u.uIndiv.value.set(random() * 9, .55 + random() * .6, random(), v.motif);
    const e = .965 + random() * .07; z.ech = e * v.ech[1]; z.g.scale.set(v.ech[0] * e * (.98 + random() * .04), z.ech, v.ech[2] * e);
  }

  /* ------------------------------------------------------------------ */
  /* Animation                                                            */
  /* ------------------------------------------------------------------ */
  /* canaux de pose lissés */
  const K = {}; ['by', 'bx', 'brx', 'bry', 'brz', 'crx', 'cry', 'crz', 'trx', 'try', 'trz', 'nrx', 'nry', 'nrz', 'hrx', 'hry', 'hrz', 'mac',
    'Dx', 'Dy', 'Dz', 'Dax', 'Day', 'Dmx', 'Dmz', 'Gx', 'Gy', 'Gz', 'Gax', 'Gay', 'Gmx', 'Gmz'].forEach((n, i) => K[n] = i);
  const NC = Object.keys(K).length;
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3(), v6 = new THREE.Vector3();
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), e1 = new THREE.Euler(), m1 = new THREE.Matrix4(), HAUTV = new THREE.Vector3(0, 1, 0);
  const onde = (t, s) => sin(t * 1.13 + s) * .5 + sin(t * 2.31 + s * 2.7) * .3 + sin(t * 4.7 + s * 5.1) * .2;

  /* jambe : cinématique inverse à deux os, dans le repère du groupe */
  function jambe(z, s, tx, ty, tz, tang, lacetPied, roulis) {
    const o = z.os, i = s ? 15 : 12;
    const H = v1.set(s ? -HAN : HAN, HY - .95, 0).applyQuaternion(z.bq).add(z.bp), u = v2.set(tx, ty, tz).sub(H);
    let D = u.length(); const Dm = (LC + LT) * .9975; if (D > Dm) D = Dm; if (D < .22) D = .22; u.normalize();
    const F = v3.set(0, 0, -1).applyQuaternion(z.bq); F.x += (s ? -1 : 1) * .12; const w = F.addScaledVector(u, -F.dot(u)).normalize();
    const ca = borne((LC * LC + D * D - LT * LT) / (2 * LC * D), -1, 1), sa = sqrt(1 - ca * ca), cb = borne((LT * LT + D * D - LC * LC) / (2 * LT * D), -1, 1), sb = sqrt(1 - cb * cb);
    const Y = v4.copy(u).multiplyScalar(-ca).addScaledVector(w, -sa), Z = v5.copy(w).multiplyScalar(-ca).addScaledVector(u, sa), X = v6.crossVectors(Y, Z);
    q1.setFromRotationMatrix(m1.makeBasis(X, Y, Z));
    o[i].quaternion.copy(q2.copy(z.bq).invert()).multiply(q1);
    Y.copy(u).multiplyScalar(-cb).addScaledVector(w, sb); Z.copy(w).multiplyScalar(-cb).addScaledVector(u, -sb); X.crossVectors(Y, Z);
    q3.setFromRotationMatrix(m1.makeBasis(X, Y, Z));
    o[i + 1].quaternion.copy(q2.copy(q1).invert()).multiply(q3);
    q1.setFromEuler(e1.set(tang, lacetPied, roulis, 'YXZ'));
    o[i + 2].quaternion.copy(q2.copy(q3).invert()).multiply(q1);
  }

  const AXE = new THREE.Vector3(DB[0], DB[1], DB[2]).normalize(), AXEG = new THREE.Vector3(-AXE.x, AXE.y, AXE.z);
  function appliquer(z) {
    const q = z.q, o = z.os, R = (i, x, y, zz) => o[i].rotation.set(x, y, zz);
    R(1, q[K.crx], q[K.cry], q[K.crz]); R(2, q[K.trx], q[K.try], q[K.trz]); R(3, q[K.nrx], q[K.nry], q[K.nrz]); R(4, q[K.hrx], q[K.hry], q[K.hrz]); R(5, -q[K.mac], 0, 0);
    R(6, q[K.Dx], q[K.Dy], q[K.Dz]); R(7, q[K.Dax], 0, 0); R(8, q[K.Dmx], 0, q[K.Dmz]);
    R(9, q[K.Gx], -q[K.Gy], -q[K.Gz]); R(10, q[K.Gax], 0, 0); R(11, q[K.Gmx], 0, -q[K.Gmz]);
    /* pronation répartie entre l'avant-bras et la main */
    q1.setFromAxisAngle(AXE, -q[K.Day] * .5); o[7].quaternion.multiply(q1); o[8].quaternion.premultiply(q1);
    q1.setFromAxisAngle(AXEG, q[K.Gay] * .5); o[10].quaternion.multiply(q1); o[11].quaternion.premultiply(q1);
  }

  /* ressort amorti pour les chocs */
  function ressort(z, dt) {
    const k = 95, a = 11; z.chx = z.chx || 0;
    z.vchx += (-k * z.chx - a * z.vchx) * dt; z.chx += z.vchx * dt; z.vchz += (-k * z.chz - a * z.vchz) * dt; z.chz += z.vchz * dt;
    z.vtx += (-150 * z.tx - 12 * z.vtx) * dt; z.tx += z.vtx * dt; z.chx = borne(z.chx, -.7, .7); z.chz = borne(z.chz, -.6, .6); z.tx = borne(z.tx, -.7, .7);
  }

  function animer(z, dt, dist) {
    const c = z.c, t = z.temps, s = z.graine, rapide = lisse(2.4, 4, z.vr), N = z.nerf;
    /* --- démarche --- */
    const v = z.vr / z.ech, mv = lisse(.04, .35, z.vr), app = mix(mix(.70, .62, lisse(.6, 1.6, v)), .36, rapide); /* fraction d'appui */
    const T = mix(mix(1.75, 1.12, lisse(.3, 1.5, v)), .60, rapide); /* durée d'un cycle */
    const pivote = min(abs(z.vlac) * .12, .25);
    z.ph = (z.ph + dt / T * max(mv, pivote > .06 ? .8 : 0)) % 1;
    const L = min(v * app * T, mix(1.0, 1.15, rapide)), bo = z.boite * (1 - rapide * .7), cb = z.coteBoite; /* 0 : droite */
    const phG = (z.ph + .5 + bo * .07) % 1, a2 = z.ph * 2 * PI;
    z.attA = z.att ? z.att.t : -1;
    let solMin = 0;
    for (let i = 0; i < 2; i++) {
      const f = z.pied[i], ph = i ? phG : z.ph, mal = i === cb ? bo : 0; let zz, h, ta;
      if (ph < app) { const k = ph / app; zz = (k - .5) * L; h = 0; ta = lisse(.12, 0, k) * .22 * mv * (1 - mal); const r = lisse(.74, 1, k) * mv * (1 - mal * .5); ta -= r * .45; h = r * .055; }
      else { const k = (ph - app) / (1 - app), e = k * k * (3 - 2 * k); zz = (.5 - e) * L; h = sin(k * PI) * mix(.075, .20, rapide) * (1 - mal * .8) * max(mv, pivote * 2) + .055 * (1 - lisse(0, .5, k)) * mv * (1 - mal * .5) + .2 * rapide * sin(min(k * 1.7, 1) * PI); ta = mix(-.45 - rapide * .7, .22, lisse(0, .85, k)) * mv * (1 - mal * .45); }
      f[0] = (i ? -1 : 1) * mix(.125, .085, max(mv * .5, rapide)) + (i === cb ? (i ? -1 : 1) * .035 * bo : 0); f[1] = h; f[2] = zz + (i ? .05 : -.05) * (1 - mv) * z.asym; f[3] = ta;
      /* terrain sous le pied */
      let dy = 0;
      if (dist < 38) { const cl = cos(z.lacet), sl = sin(z.lacet), wx = z.p.x + (f[0] * cl + f[2] * sl) * z.ech, wz = z.p.z + (-f[0] * sl + f[2] * cl) * z.ech; dy = borne((sol(wx, wz, z.p.y) - z.p.y) / z.ech, -.28, .28); }
      z.dyp[i] += (dy - z.dyp[i]) * min(1, dt * 14); solMin = min(solMin, z.dyp[i]);
    }
    /* --- bassin --- */
    const reb = cos(a2 * 2 + .6), malAppui = (cb ? phG : z.ph) < app ? 1 : 0;
    c[K.by] = -.010 - .010 * z.voute - .024 * mv + reb * mix(.012, .035, rapide) * mv - malAppui * .035 * bo * mv - rapide * .055 + solMin * .9 - z.flechi * .22;
    c[K.bx] = sin(a2 + PI) * -.028 * mv * (1 - rapide * .5) + (cb ? 1 : -1) * malAppui * -.02 * bo * mv + onde(t * .45, s) * .018 * (1 - mv);
    c[K.brx] = -.05 - rapide * .24; c[K.bry] = cos(a2) * mix(.10, .20, rapide) * mv; c[K.brz] = sin(a2) * -.045 * mv + (cb ? 1 : -1) * malAppui * .07 * bo * mv;
    /* --- buste et tête --- */
    const pou = z.poursuit, tr = z.tressaille;
    c[K.crx] = -.10 - .10 * z.voute - pou * .06 - rapide * .14 + onde(t * .8, s) * .025; c[K.cry] = -c[K.bry] * .7 + z.asym * .06; c[K.crz] = -c[K.brz] * .7 + z.asym * .07 + sin(a2) * .05 * bo * mv;
    c[K.trx] = -.12 - .16 * z.voute - rapide * .06 + sin(t * 1.5 + s) * .018; c[K.try] = -c[K.bry] * .9 + z.asym * .08 + tr * .22 * N; c[K.trz] = z.asym * .06 + tr * .10;
    const vise = z.tangTete;
    c[K.nrx] = -.10 + .20 * z.voute + rapide * .22 + vise * .4; c[K.nry] = z.lacTete * .45; c[K.nrz] = z.penche * .5 * (1 - pou * .6) + tr * .18;
    c[K.hrx] = .02 + .14 * z.voute - z.abattu * .24 * (1 - pou) + rapide * .20 + vise * .6 + onde(t * 1.7, s + 2) * .045; c[K.hry] = z.lacTete * .55 + onde(t * .9, s + 4) * .10 * (1 - pou * .7) + tr * .30; c[K.hrz] = z.penche * (1 - pou * .5) + onde(t * 1.3, s + 1) * .04;
    c[K.mac] = .05 + .09 * max(0, onde(t * 1.9, s + 7)) + pou * .10;
    /* --- bras --- */
    for (let i = 0; i < 2; i++) {
      const o = i ? K.Gx : K.Dx, sw = sin(a2 + (i ? PI : 0) + PI * .5), as = i ? 1 - z.asym : 1 + z.asym; /* bras opposé à la jambe */
      const mort = z.brasMort === i ? 1 : 0, n1 = onde(t * 1.1, s + i * 3), n2 = onde(t * 1.9, s + i * 5);
      /* errance : pendants, un peu en avant à cause du dos voûté */
      let x = -.62 + .18 * z.voute + sw * .16 * mv * (1 - mort * .7) + n1 * .04, y = 0, zz = .03 + .05 * z.voute, ax = .22 + .30 * z.voute * (1 - mort) + .08 * as + n2 * .05, ay = .35, mx = -.10, mz = 0;
      if (rapide > 0) { x = mix(x, -.45 + sw * .75, rapide * (1 - pou * .45)); ax = mix(ax, .95 + sw * .25, rapide * (1 - pou * .3)); }
      const p = pou * (mort ? .45 : 1) * (1 - rapide * .35); /* bras tendus vers la proie */
      x = mix(x, .62 + (i ? .10 : -.06) * z.asym + n1 * .13 + sw * .07 * mv, p); y = mix(y, .04 + n2 * .06, p); zz = mix(zz, .02 + n2 * .05, p); ax = mix(ax, .16 + .16 * as * .5 + n2 * .12, p); ay = mix(ay, 1.25 + n1 * .2, p); mx = mix(mx, .28 + n1 * .2, p); mz = mix(mz, -.10 + n2 * .1, p);
      if (tr) { x += tr * .22 * (i ? 1 : -.4) * N; ax += tr * .5 * (i ? .3 : 1); mx += tr * .4; }
      c[o] = x; c[o + 1] = y; c[o + 2] = zz; c[o + 3] = ax; c[o + 4] = ay; c[o + 5] = mx; c[o + 6] = mz;
    }
    /* --- attaque --- */
    let vit = 11;
    if (z.att) {
      const A = z.att, arme = lisse(0, A.arme, A.t), fr = lisse(A.arme, A.arme + .16, A.t), re = lisse(A.arme + .26, A.fin, A.t), b = A.bras, o = b ? K.Gx : K.Dx, o2 = b ? K.Dx : K.Gx, sg = b ? -1 : 1; vit = 20;
      if (A.type === 'coup') {
        const k = 1 - re;
        c[o] = mix(c[o], mix(mix(c[o], 1.72, arme), .10, fr), k); c[o + 1] = mix(c[o + 1], mix(.1, .3, fr), k); c[o + 2] = mix(c[o + 2], mix(.60 * arme, -.42, fr), k); c[o + 3] = mix(c[o + 3], mix(1.15 * arme, .20, fr), k); c[o + 5] = mix(c[o + 5], mix(.35, -.25, fr), k);
        c[K.try] += sg * mix(-.42 * arme, .55, fr) * k; c[K.cry] += sg * mix(-.18 * arme, .24, fr) * k; c[K.crx] += mix(.10 * arme, -.26, fr) * k; c[K.trx] += mix(.08 * arme, -.14, fr) * k; c[K.nry] -= sg * mix(-.3 * arme, .35, fr) * k; c[K.hrx] += .12 * fr * k;
        c[K.by] -= .05 * fr * k; c[K.mac] += .18 * arme * k;
      } else { /* agrippe et mord */
        const k = 1 - re;
        for (const q of [o, o2]) { c[q] = mix(c[q], mix(.75, .55, fr), arme * k); c[q + 2] = mix(c[q + 2], mix(.28, -.12, fr), arme * k); c[q + 3] = mix(c[q + 3], mix(.12, .85, fr), arme * k); }
        c[K.crx] += mix(.10 * arme, -.32, fr) * k; c[K.trx] += mix(.06 * arme, -.20, fr) * k; c[K.nrx] += mix(.18 * arme, -.10, fr) * k; c[K.hrx] += mix(.26 * arme, .05, fr) * k; c[K.mac] += mix(.30 * arme, -.10, fr) * k; c[K.by] -= .07 * fr * k;
      }
    }
    lisser(z, dt, vit); const q = z.q;
    /* chocs ajoutés après lissage */
    ressort(z, dt);
    z.bp.set(q[K.bx], .95 + q[K.by], rapide * .03); z.bq.setFromEuler(e1.set(q[K.brx] + z.chx * .25, q[K.bry], q[K.brz] + z.chz * .25, 'YXZ'));
    z.os[0].position.copy(z.bp); z.os[0].quaternion.copy(z.bq);
    const x0 = q[K.crx], x1 = q[K.trx], x2 = q[K.crz], x3 = q[K.trz], x4 = q[K.nrx], x5 = q[K.hrx], x6 = q[K.nrz];
    q[K.crx] += z.chx * .5; q[K.trx] += z.chx * .5; q[K.crz] += z.chz * .5; q[K.trz] += z.chz * .45; q[K.nrx] += -z.chx * .35 + z.tx * .5; q[K.hrx] += -z.chx * .25 + z.tx * .6; q[K.nrz] -= z.chz * .3;
    appliquer(z);
    q[K.crx] = x0; q[K.trx] = x1; q[K.crz] = x2; q[K.trz] = x3; q[K.nrx] = x4; q[K.hrx] = x5; q[K.nrz] = x6;
    for (let i = 0; i < 2; i++) { const f = z.pied[i]; jambe(z, i, f[0], AY + f[1] + z.dyp[i], f[2], f[3], (i ? 1 : -1) * mix(.16, .04, rapide) + (i === cb ? (i ? 1 : -1) * bo * .3 : 0), 0); }
  }
  function lisser(z, dt, k) { const a = 1 - exp(-k * dt), q = z.q, c = z.c; for (let i = 0; i < NC; i++) q[i] += (c[i] - q[i]) * a; }

  /* ---- chute ---- */
  const chute = (t, d) => { const k = borne(t / d); return k * k * (1.55 - .55 * k); }; /* accélération de la pesanteur */
  const rebond = (t, d, a) => t < d ? 0 : a * exp(-(t - d) * 9) * abs(sin((t - d) * 15));
  function animerMort(z, dt) {
    const m = z.mort, t = m.t += dt, c = z.c, s = m.cote; if (t > 3.2 && m.pose) return; m.pose = t > 3.2;
    const d0 = m.d0, set = (n, v) => { c[K[n]] = v; };
    let y, zz, tg, ro = 0, fy, fz, ft, ec = .13, xx = 0, k;
    /* bras : relâchement commun */
    const mou = lisse(0, .25, t);
    if (m.type === 'arriere') {
      k = chute(t, .82); const g = lisse(0, .30, t);
      y = mix(d0, .125, k) + rebond(t, .82, .035); zz = mix(0, .52, lisse(0, .8, t) * .5 + k * .5); tg = mix(-.1, 1.50, borne(k * 1.02)) - rebond(t, .82, .10); ro = s * .12 * k;
      fy = [0, 0]; fz = [mix(z.pied[0][2], -.20 - s * .05, k), mix(z.pied[1][2], -.27 + s * .06, k)]; ft = [mix(0, .75, k), mix(0, .55, k)];
      const ap = lisse(.85, 1.7, t); fz[0] -= ap * .06; fz[1] -= ap * .02;
      set('crx', mix(-.30 * g, .02, k)); set('trx', mix(-.30 * g, .06, k)); set('crz', s * .06); set('trz', s * .10 * k); set('cry', 0); set('try', s * .1 * k);
      set('nrx', mix(-.45 * g, .10, k)); set('hrx', mix(-.35 * g, .12, k) + rebond(t, .84, .2)); set('hry', s * .75 * k); set('nry', s * .3 * k); set('hrz', 0); set('nrz', s * .1 * k); set('mac', .16);
      const vol = sin(borne(t / .75) * PI);
      set('Dx', mix(-.70, -.98, k) + vol * .75); set('Dz', mix(.1, .95, k) + (s > 0 ? .55 * k : 0)); set('Dy', .2); set('Dax', mix(.25, .10, k) + vol * .4); set('Day', .4 * k); set('Dmx', .1); set('Dmz', 0);
      set('Gx', mix(-.70, -.98, k) + vol * .55); set('Gz', mix(.1, .60, k) + (s < 0 ? .5 * k : 0)); set('Gy', .2); set('Gax', mix(.35, .14, k) + vol * .3); set('Gay', .4 * k); set('Gmx', .1); set('Gmz', 0);
    } else {
      const agen = m.type === 'genoux', t1 = agen ? .50 : .34, ta = agen ? .42 : .06, t2 = agen ? .72 : .62, k1 = chute(t, t1), k2 = chute(t - t1 - ta + .1, t2), fin = t1 + ta - .1 + t2;
      const yg = agen ? .53 : .62;
      y = mix(mix(d0, yg, k1), .162, k2) + rebond(t, fin, .025) - (agen ? rebond(t, t1, .03) : 0); zz = mix(mix(0, agen ? -.12 : -.22, k1), agen ? -.42 : -.62, k2);
      tg = mix(mix(-.05, agen ? -.12 : -.45, k1), -1.52, k2) + rebond(t, fin, .07); ro = s * mix(0, .16, k2);
      /* pieds : pointes tirées en arrière */
      const kz = agen ? .34 : .10, fzf = (agen ? -.42 : -.62) + .857; k = k2;
      fy = [mix(.0, .02, k1), mix(0, .02, k1)]; fz = [mix(mix(z.pied[0][2], kz, k1), fzf, k2), mix(mix(z.pied[1][2], kz + .06, k1), fzf - .008, k2)]; ft = [mix(0, -1.05, max(k1 * .9, k2)) - .25 * k2, mix(0, -1.05, max(k1 * .9, k2)) - .2 * k2]; ec = .14;
      const af = agen ? lisse(.35, .8, t) * (1 - k2) : 0;
      set('crx', mix(-.16 - af * .10, .06, k2)); set('trx', mix(-.22 - af * .16, .06, k2)); set('crz', s * .05 + s * .08 * k2); set('trz', s * .08 * k2); set('cry', 0); set('try', s * .14 * k2);
      set('nrx', mix(-.30 - af * .25, .16, k2)); set('hrx', mix(-.30 - af * .2, .05, k2) + rebond(t, fin, .12)); set('nry', s * .62 * k2); set('hry', s * .70 * k2); set('nrz', 0); set('hrz', s * .15 * k2); set('mac', .14);
      set('Dx', mix(-.75, s > 0 ? -.70 : -.72, k2) + .45 * k1 * (1 - k2)); set('Dz', mix(.12, s > 0 ? 2.05 : .45, k2)); set('Dy', 0); set('Dax', mix(.25, s > 0 ? .55 : .15, k2)); set('Day', 0); set('Dmx', 0); set('Dmz', 0);
      set('Gx', mix(-.75, s < 0 ? -.70 : -.72, k2) + .35 * k1 * (1 - k2)); set('Gz', mix(.12, s < 0 ? 2.05 : .45, k2)); set('Gy', 0); set('Gax', mix(.25, s < 0 ? .55 : .15, k2)); set('Gay', 0); set('Gmx', 0); set('Gmz', 0);
      if (!m.bruit2 && t > t1) { m.bruit2 = true; }
    }
    if (!m.auSol && k > .96) { m.auSol = true; son('chute', z, .55, .8); if (typeof Effets !== 'undefined' && Effets.flaque && m.zone !== 'jambes') { v1.set(0, 0, 0); z.os[2].getWorldPosition(v1); Effets.flaque(v1.x, sol(v1.x, v1.z, z.p.y + .2), v1.z); } }
    lisser(z, dt, mix(9, 16, mou)); ressort(z, dt); appliquer(z);
    z.bp.set(xx, y, zz); z.bq.setFromEuler(e1.set(tg, s * .15 * k, ro, 'YXZ'));
    if (m.fondu < 1) { m.fondu = min(1, m.fondu + dt * 6); z.bq.slerp(q3.copy(m.q0), 1 - m.fondu); z.bp.x = mix(m.x0, z.bp.x, m.fondu); }
    z.os[0].position.copy(z.bp); z.os[0].quaternion.copy(z.bq);
    for (let i = 0; i < 2; i++) jambe(z, i, (i ? -1 : 1) * mix(abs(z.pied[i][0]), ec, k), AY + fy[i] + mix(z.dyp[i], 0, k) + (m.type === 'arriere' ? -.02 * k : -.02 * k), fz[i], ft[i], (i ? 1 : -1) * mix(.16, .55, k), 0);
    /* épouse la pente */
    const e = .5, hx = sol(z.p.x + e, z.p.z, z.p.y) - sol(z.p.x - e, z.p.z, z.p.y), hz = sol(z.p.x, z.p.z + e, z.p.y) - sol(z.p.x, z.p.z - e, z.p.y);
    v1.set(-borne(hx, -.8, .8), 1, -borne(hz, -.8, .8)).normalize(); q1.setFromUnitVectors(HAUTV, v1); z.pente.identity().slerp(q1, k); z.g.quaternion.setFromAxisAngle(HAUTV, z.lacet).premultiply(z.pente);
  }

  /* ------------------------------------------------------------------ */
  /* Monde, sons                                                          */
  /* ------------------------------------------------------------------ */
  const sol = (x, z, y) => Monde.sol ? Monde.sol(x, z, y) : Monde.hauteur(x, z);
  const libre = (x, z) => !Monde.libre || Monde.libre(x, z);
  const sonPos = { x: 0, y: 0, z: 0, vol: 1, ton: 1 };
  function son(nom, z, vol = 1, ton = 1) {
    if (typeof Sons === 'undefined' || !Sons.jouer) return;
    sonPos.x = z.p.x; sonPos.y = z.p.y + (z.mort ? .3 : 1.55); sonPos.z = z.p.z; sonPos.vol = vol; sonPos.ton = ton * (z.voix || 1); Sons.jouer(nom, sonPos);
  }

  /* ------------------------------------------------------------------ */
  /* Population                                                           */
  /* ------------------------------------------------------------------ */
  let assaut = false, tApparition = 0, joueur = null, premiere = true;
  const oeilJ = new THREE.Vector3(), oeilZ = new THREE.Vector3(), dirCh = { x: 0, y: 0 };

  function placer(z, x, zz, type, lieu) {
    const v = type === 'costaud' ? 2 : lieu === 'militaire' ? (random() < .8 ? 4 : 0) : pioche([0, 0, 1, 1, 3]);
    habiller(z, v);
    z.type = type; z.lieu = lieu; z.pv = type === 'costaud' ? 300 : type === 'coureur' ? 85 : 100; z.pvMax = z.pv; z.p.set(x, sol(x, zz, Monde.hauteur(x, zz) + .3), zz);
    z.lacet = random() * 2 * PI; z.vlac = 0; z.vit = z.vr = 0; z.etat = 'errer'; z.foyer.copy(z.p); z.but.copy(z.p); z.pause = random() * 6; z.temps = random() * 50; z.graine = random() * 40;
    z.ph = random(); z.boite = type === 'coureur' ? .15 + random() * .25 : .35 + random() * .65; z.coteBoite = random() < .5 ? 0 : 1; z.asym = (random() - .5) * 1.7; z.voute = .3 + random() * .8; z.penche = (random() - .5) * .5; z.abattu = random(); z.nerf = random() < .5 ? -1 : 1; z.brasMort = random() < .35 ? (random() * 2 | 0) : -1;
    z.vMarche = .55 + random() * .3; z.vPoursuite = type === 'coureur' ? 4.5 + random() * .6 : type === 'costaud' ? 1.55 + random() * .25 : 1.25 + random() * .35; z.voix = type === 'costaud' ? .78 : v === 1 ? 1.25 : .92 + random() * .16;
    z.chx = z.chz = z.vchx = z.vchz = z.tx = z.vtx = 0; z.flechi = 0; z.tressaille = 0; z.tTress = 2 + random() * 6; z.tSon = 3 + random() * 14; z.soupcon = 0; z.tVue = random() * .4; z.voit = false; z.tPerdu = 0; z.poursuit = 0; z.lacTete = z.tangTete = 0; z.regard = 0;
    z.att = null; z.repos = 0; z.sonne = 0; z.mort = null; z.bloque = 0; z.detour = 0; z.contourne = random() < .5 ? 1 : -1; z.tContourne = 0; z.dyp = z.dyp || [0, 0]; z.dyp[0] = z.dyp[1] = 0; z.attA = -1;
    z.g.visible = true; z.g.quaternion.setFromAxisAngle(HAUTV, z.lacet); z.g.position.copy(z.p); z.detail = false;
    animer(z, .001, 99); z.q.set(z.c); animer(z, .001, 99);
    actifs.push(z); return z;
  }
  function liberer(z) { z.g.visible = false; let i = actifs.indexOf(z); if (i >= 0) actifs.splice(i, 1); i = corps.indexOf(z); if (i >= 0) corps.splice(i, 1); reserve.push(z); }

  const essai = new THREE.Vector3();
  function apparaitre(j) {
    const A = Monde.apparitions; if (!A || !A.length) return false;
    for (let n = 0; n < 7; n++) {
      const a = pioche(A), x = a.x + (random() - .5) * 9, zz = a.z + (random() - .5) * 9, d = Math.hypot(x - j.pos.x, zz - j.pos.z);
      if (d < 45 || d > 100 || !libre(x, zz)) continue;
      let pr = 0; for (const o of actifs) if ((o.p.x - x) ** 2 + (o.p.z - zz) ** 2 < 400) pr++; /* pas d'entassement */
      if (pr > (assaut ? 9 : a.type === 'foret' ? 1 : 4)) continue;
      essai.set(x, Monde.hauteur(x, zz) + 1.5, zz); oeilJ.set(j.pos.x, j.pos.y + 1.6, j.pos.z);
      if (d < 82 && Monde.vue(oeilJ, essai)) continue;
      if (!reserve.length) return false;
      const nuit = Zombies.nuit || 0, pc = assaut ? .38 : mix(.12, .32, nuit), r = random(), type = r < pc ? 'coureur' : r < pc + .10 ? 'costaud' : 'trainard';
      const z = placer(reserve.pop(), x, zz, type, a.type); if (assaut) alerter(z, j.pos.x, j.pos.z, true); return true;
    }
    return false;
  }

  function alerter(z, x, zz, muet) {
    if (z.mort) return; z.but.set(x, 0, zz); if (z.etat !== 'poursuivre') { z.etat = 'poursuivre'; if (!muet) { son('zombie_alerte', z, .9); z.tSon = 3 + random() * 4; /* prévient ses voisins */ for (const o of actifs) if (o !== z && o.etat === 'errer' && o.p.distanceToSquared(z.p) < 144) enqueter(o, x, zz, 3); } }
    z.tPerdu = 0; z.att = z.att || null;
  }
  function enqueter(z, x, zz, flou) { if (z.mort || z.etat === 'poursuivre') return; z.etat = 'enqueter'; z.but.set(x + (random() - .5) * flou * 2, 0, zz + (random() - .5) * flou * 2); z.pause = .3 + random() * .9; z.tEnq = 0; z.fouille = 0; }

  function bruitEntendu(e) {
    if (!e) return;
    for (const z of actifs) { const d = Math.hypot(z.p.x - e.x, z.p.z - e.z); if (d < e.portee * (.75 + random() * .3)) { enqueter(z, e.x, e.z, 1 + d * .06); if (z.etat === 'poursuivre' && !z.voit) z.but.set(e.x, 0, e.z); } }
  }

  /* ---- perception ---- */
  function percevoir(z, j, d, dt) {
    const dx = j.pos.x - z.p.x, dz = j.pos.z - z.p.z; z.tVue -= dt;
    if (z.tVue <= 0) {
      z.tVue = .22 + random() * .2 + (d > 50 ? .5 : 0); z.voit = false;
      const nuit = Zombies.nuit || 0; let po = mix(42, 15, nuit); if (j.accroupi) po *= .5; if (j.lampe) po = max(po * (1 + nuit), 34 * nuit); if (z.etat === 'poursuivre') po *= 1.5;
      if (j.vivant && d < po) {
        const angle = abs(diff(atan2(-dx, -dz), z.lacet + z.lacTete)), cone = z.etat === 'poursuivre' ? 1.9 : 1.05, contact = j.accroupi ? 1.7 : 3.2;
        if (angle < cone || d < contact) { oeilZ.set(z.p.x, z.p.y + 1.6, z.p.z); oeilJ.set(j.pos.x, j.pos.y + (j.accroupi ? .95 : 1.55), j.pos.z); z.voit = Monde.vue(oeilZ, oeilJ); }
        if (z.voit && z.etat !== 'poursuivre') { z.soupcon += .30 + 1.3 * (1 - d / po) ** 1.5 + (d < 6 ? 1 : 0); if (z.soupcon >= 1) { alerter(z, j.pos.x, j.pos.z); z.soupcon = 0; } else if (z.soupcon > .5 && z.etat === 'errer') enqueter(z, j.pos.x, j.pos.z, 2); }
      }
      if (!z.voit) z.soupcon = max(0, z.soupcon - .12);
      if (z.voit) z.vu.set(j.pos.x, j.pos.y, j.pos.z);
      /* pas du joueur */
      const ouie = !j.vivant ? 0 : j.allure > 1.5 ? 20 : j.allure > .3 ? (j.accroupi ? 2.6 : 8) : 0;
      if (d < ouie && z.etat !== 'poursuivre' && random() < .55) enqueter(z, j.pos.x, j.pos.z, 1 + d * .12);
      if (d < ouie && z.etat === 'poursuivre') z.but.set(j.pos.x, 0, j.pos.z);
    }
    if (assaut && j.vivant) { if (z.etat !== 'poursuivre') alerter(z, j.pos.x, j.pos.z, random() < .5); z.but.set(j.pos.x, 0, j.pos.z); z.tPerdu = 0; }
  }
  const diff = (a, b) => { let d = (a - b) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return d; };

  /* cap souhaité, dévié devant les obstacles */
  const ANG = [0, .5, -.5, 1, -1, 1.6, -1.6, 2.3, -2.3];
  function capLibre(z, cap) {
    if (!Monde.libre) return cap;
    for (const a of ANG) { const c = cap + a * z.contourne; if (libre(z.p.x - sin(c) * .8, z.p.z - cos(c) * .8) && libre(z.p.x - sin(c) * 1.5, z.p.z - cos(c) * 1.5)) return c; }
    return cap;
  }

  function penser(z, dt, j, dist) {
    const dx = j.pos.x - z.p.x, dz = j.pos.z - z.p.z; let vise = 0, cap = z.lacet, tourne = 2.2;
    percevoir(z, j, dist, dt); z.sonne = max(0, z.sonne - dt); z.repos = max(0, z.repos - dt);
    const bx = z.but.x - z.p.x, bz = z.but.z - z.p.z, bd = Math.hypot(bx, bz); let regarde = false;
    if (z.etat === 'errer') {
      z.pause -= dt;
      if (z.pause <= 0) {
        if (bd < .7 || z.bloque > 1.2) { z.pause = 3 + random() * 11; z.bloque = 0; for (let n = 0; n < 6; n++) { const a = random() * 6.283, r = 3 + random() * 12, x = z.foyer.x + cos(a) * r, zz = z.foyer.z + sin(a) * r; if (libre(x, zz)) { z.but.set(x, 0, zz); break; } } }
        else { vise = z.vMarche; cap = capLibre(z, atan2(-bx, -bz)); tourne = 1.3; }
      }
    } else if (z.etat === 'enqueter') {
      z.pause -= dt; z.tEnq += dt; cap = atan2(-bx, -bz); regarde = true;
      if (z.pause <= 0) { if (bd > 1.2 && z.tEnq < 45 && z.bloque < 2.5) { vise = z.type === 'coureur' ? 2.1 : z.vMarche * 1.55; cap = capLibre(z, cap); tourne = 2; } else chercher(z); }
    } else if (z.etat === 'chercher') {
      z.pause -= dt; z.tEnq += dt;
      if (z.tEnq > 16) { z.etat = 'errer'; z.foyer.copy(z.p); z.but.copy(z.p); z.pause = 2; }
      else if (z.pause <= 0) { if (bd < .8 || z.bloque > 1) { z.pause = 1 + random() * 1.8; z.bloque = 0; const a = random() * 6.283, r = 3 + random() * 6; z.but.set(z.vu.x + cos(a) * r, 0, z.vu.z + sin(a) * r); } else { vise = z.vMarche * 1.5; cap = capLibre(z, atan2(-bx, -bz)); } }
      else cap = z.lacet + sin(z.temps * 1.4) * .5;
    } else if (z.etat === 'poursuivre') {
      if (!j.vivant) { z.etat = 'chercher'; z.tEnq = 0; z.pause = 2; z.vu.copy(z.p); }
      if (z.voit) { z.but.set(j.pos.x, 0, j.pos.z); z.tPerdu = 0; } else z.tPerdu += dt;
      regarde = true; vise = z.vPoursuite; tourne = z.type === 'coureur' ? 4.6 : 3;
      const direct = z.voit && dist < 16 && z.detour <= 0; z.detour -= dt;
      if (z.bloque > .45) { z.detour = 1.6 + random(); z.bloque = 0; z.contourne = -z.contourne; }
      if (direct) cap = atan2(-dx, -dz);
      else if (z.tPerdu < 7 && Monde.chemin && Monde.chemin.direction(z.p.x, z.p.z, dirCh)) cap = atan2(-dirCh.x, -dirCh.y);
      else cap = capLibre(z, atan2(-bx, -bz));
      if (z.tPerdu > 9 || (!z.voit && bd < 1.3 && z.tPerdu > 1.5)) { z.vu.set(z.but.x, 0, z.but.z); chercher(z); }
      const hy = abs(j.pos.y - z.p.y);
      if (dist < 1.25 && hy < 1.3) vise = 0; else if (dist < 2.2 && z.type !== 'coureur') vise *= .8;
      if (!z.att && dist < 1.34 && hy < 1.3 && z.repos <= 0 && z.sonne <= 0 && j.vivant && abs(diff(atan2(-dx, -dz), z.lacet)) < .75) {
        const ar = z.type === 'coureur' ? .32 : z.type === 'costaud' ? .55 : .43; z.att = { t: 0, arme: ar, fin: ar + .75, bras: z.brasMort === 0 ? 1 : z.brasMort === 1 ? 0 : random() * 2 | 0, type: random() < .28 ? 'morsure' : 'coup', fait: false }; son('zombie_attaque', z);
      }
    }
    if (z.att) {
      const A = z.att; A.t += dt; cap = atan2(-dx, -dz); if (dist < 1.0) vise = 0; else vise = min(vise, 1.1); tourne = 2.6;
      if (!A.fait && A.t > A.arme + .10) { A.fait = true;
        if (j.vivant && dist < 1.62 && abs(j.pos.y - z.p.y) < 1.4 && abs(diff(cap, z.lacet)) < .85) { oeilZ.set(z.p.x, z.p.y + 1.35, z.p.z); oeilJ.set(j.pos.x, j.pos.y + (j.accroupi ? .8 : 1.35), j.pos.z);
          if (Monde.vue(oeilZ, oeilJ)) Evt.emettre('joueur:blesse', { degats: Math.round(min(16, 9 + random() * 7 + (z.type === 'costaud' ? 2 : 0))), x: z.p.x, z: z.p.z, saigne: random() < (A.type === 'morsure' ? .55 : .2) }); } }
      if (A.t > A.fin) { z.att = null; z.repos = .35 + random() * .55; }
    }
    if (z.sonne > 0) { vise *= .12; tourne *= .4; }
    /* rotation limitée */
    const e = diff(cap, z.lacet), vl = borne(e * 4, -tourne, tourne); z.vlac += (vl - z.vlac) * min(1, dt * 8); z.lacet += z.vlac * dt;
    vise *= lisse(1.9, .5, abs(e)) * .85 + .15 * (abs(e) < 1.2 ? 1 : 0);
    z.vit += borne(vise - z.vit, -7 * dt, (z.type === 'coureur' ? 5 : 2) * dt);
    /* regard */
    let lt = 0, tt = 0; if (regarde && dist < 30 && (z.voit || z.etat === 'poursuivre')) { lt = borne(diff(atan2(-dx, -dz), z.lacet), -1.1, 1.1); tt = borne(atan2(j.pos.y + (j.accroupi ? 1 : 1.6) - z.p.y - 1.6 * z.ech, max(dist, .6)), -.5, .4); } else if (z.etat !== 'poursuivre') lt = z.regard;
    z.lacTete += (lt - z.lacTete) * min(1, dt * 5); z.tangTete += (tt - z.tangTete) * min(1, dt * 5);
    z.poursuit += ((z.etat === 'poursuivre' && dist < 24 ? 1 : 0) - z.poursuit) * min(1, dt * 3);
  }
  function chercher(z) { z.etat = 'chercher'; z.tEnq = 0; z.pause = 1.2 + random(); z.bloque = 0; if (!z.voit) z.vu.set(z.p.x, 0, z.p.z); }

  function bouger(z, dt) {
    const x0 = z.p.x, z0 = z.p.z; let vx = -sin(z.lacet) * z.vit, vz = -cos(z.lacet) * z.vit;
    for (const o of actifs) { if (o === z) continue; const dx = z.p.x - o.p.x, dz = z.p.z - o.p.z, d2 = dx * dx + dz * dz; if (d2 < .64 && d2 > 1e-6) { const d = sqrt(d2), f = (.8 - d) * 2.2; vx += dx / d * f; vz += dz / d * f; } }
    if (joueur) { const dx = z.p.x - joueur.pos.x, dz = z.p.z - joueur.pos.z, d = Math.hypot(dx, dz); if (d < .75 && d > 1e-4 && abs(z.p.y - joueur.pos.y) < 1.6) { vx += dx / d * (.75 - d) * 6; vz += dz / d * (.75 - d) * 6; } }
    z.p.x += vx * dt; z.p.z += vz * dt; if (Monde.deplacer) Monde.deplacer(z.p, .28, 1.75);
    const y = sol(z.p.x, z.p.z, z.p.y); z.p.y += (y - z.p.y) * min(1, dt * (y > z.p.y ? 14 : 9));
    const rx = z.p.x - x0, rz = z.p.z - z0, av = dt > 0 ? max(0, -(rx * sin(z.lacet) + rz * cos(z.lacet)) / dt) : 0;
    z.vr += (av - z.vr) * min(1, dt * 14);
    if (z.vit > .3 && av < z.vit * .3) z.bloque += dt; else z.bloque = max(0, z.bloque - dt * 2);
  }

  /* ------------------------------------------------------------------ */
  /* Touches                                                              */
  /* ------------------------------------------------------------------ */
  const ra = new THREE.Vector3(), rb = new THREE.Vector3(), touche = { z: null, t: 0, point: new THREE.Vector3(), zone: 'torse', os: 0 };
  function rayCapsule(o, d, a, b, r) {
    const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, ox = o.x - a.x, oy = o.y - a.y, oz = o.z - a.z;
    const baba = bx * bx + by * by + bz * bz, bard = bx * d.x + by * d.y + bz * d.z, baoa = bx * ox + by * oy + bz * oz, rdoa = d.x * ox + d.y * oy + d.z * oz, oaoa = ox * ox + oy * oy + oz * oz;
    const A = baba - bard * bard; let B2 = baba * rdoa - baoa * bard, C2 = baba * oaoa - baoa * baoa - r * r * baba, h = B2 * B2 - A * C2;
    if (h < 0) return -1;
    if (A > 1e-9) { const t = (-B2 - sqrt(h)) / A, y = baoa + t * bard; if (y > 0 && y < baba) return t; const px = y <= 0 ? ox : o.x - b.x, py = y <= 0 ? oy : o.y - b.y, pz = y <= 0 ? oz : o.z - b.z; B2 = d.x * px + d.y * py + d.z * pz; C2 = px * px + py * py + pz * pz - r * r; h = B2 * B2 - C2; return h > 0 ? -B2 - sqrt(h) : -1; }
    return -1;
  }
  function rayon(o, d, portee = 200) {
    let mt = portee, tr = false;
    for (const z of actifs) {
      const cx = z.p.x - o.x, cy = z.p.y + .95 - o.y, cz = z.p.z - o.z, p = cx * d.x + cy * d.y + cz * d.z; if (p < -1.5 || p - 1.5 > mt || cx * cx + cy * cy + cz * cz - p * p > 1.9) continue;
      const e = z.ech;
      for (const c of CORPS) {
        const m = z.os[c.o].matrixWorld; ra.set(c.a[0], c.a[1], c.a[2]).applyMatrix4(m); rb.set(c.b[0], c.b[1], c.b[2]).applyMatrix4(m);
        let r = c.r * e * (c.z === 'tete' ? 1 : z.v.gros); const t = rayCapsule(o, d, ra, rb, r);
        if (t >= 0 && t < mt) { mt = t; tr = true; touche.z = z; touche.zone = c.z; touche.os = c.o; }
      }
    }
    if (!tr) return null; touche.t = mt; touche.point.set(o.x + d.x * mt, o.y + d.y * mt, o.z + d.z * mt); return touche;
  }

  const M0I = M0.clone().invert();
  function surface(v, zone, p) { /* champ du corps au repos, limité à la zone touchée */
    const { x, y, z } = p;
    if (zone === 'tete') return min(tete(v, x, y, z), v.casque ? casque(v, x, y, z) : v.chev ? cheveux(v, x, y, z) : 1);
    if (zone === 'jambes') return min(bas(v, x, y, z), chaussure(v.botte ? 1 : 0, abs(x), y, z));
    if (zone === 'bras') { v3.set(abs(x), y, z).applyMatrix4(M0I); return min(haut(v, x, y, z), brasNu(v3.x, v3.y, v3.z, 0, .1)); }
    return min(haut(v, x, y, z), bas(v, x, y, z), v.gilet ? gilet(v, x, y, z) : 1);
  }
  function blessure(z, os, zone, point, dir, r) {
    const w = z.mat.userData.u.uPlaies.value[z.nPlaies++ % NP], o = OS[os][0]; m1.copy(z.os[os].matrixWorld).invert(); v1.copy(point).applyMatrix4(m1);
    v1.x += o[0]; v1.y += o[1]; v1.z += o[2];
    if (dir) { /* la capsule n'est pas la peau : on avance dans le champ jusqu'à la vraie surface */
      v2.copy(dir).transformDirection(m1); v1.addScaledVector(v2, -.09); let t = 0, d = 1;
      for (let i = 0; i < 24 && t < .22; i++) { d = surface(z.v, zone, v1); if (d < .002) break; d = max(d * .8, .002); v1.addScaledVector(v2, d); t += d; }
      if (t >= .22) v1.addScaledVector(v2, -t + .09);
    }
    w.set(v1.x, v1.y, v1.z, r);
  }
  function toucher(h, degats, dir) {
    const z = h.z; if (!z || z.mort) return { mort: false };
    const zone = h.zone || 'torse', dg = degats /* déjà pondérés par zone dans Armes */, os = h.os === undefined ? 2 : h.os; z.pv -= dg;
    blessure(z, os, zone, h.point, dir, borne(.024 + degats * .0003, .026, .05));
    const cl = cos(z.lacet), sl = sin(z.lacet), dx = dir ? dir.x : 0, dz = dir ? dir.z : 0, av = -(dx * sl + dz * cl), la = dx * cl - dz * sl; /* av > 0 : poussé vers l'avant */
    const f = borne(dg / 45, .35, 1.6) * (z.type === 'costaud' ? .55 : 1);
    if (zone === 'tete') { z.vtx -= av * 7 * f; z.vchx -= av * 2 * f; z.vchz -= la * 2 * f; }
    else if (zone === 'jambes') { z.flechi = min(1, z.flechi + .5 * f); z.vchx -= 2.2 * f; z.sonne = max(z.sonne, .55 * f); }
    else { z.vchx -= av * 5 * f; z.vchz -= la * 5 * f; z.vtx += av * 3 * f; }
    if (dg > 28 && z.type !== 'costaud' || dg > 80) { z.sonne = max(z.sonne, .35 + .2 * f); if (z.att && !z.att.fait) z.att = null; }
    if (z.pv <= 0) { mourir(z, zone, av, la, f); return { mort: true }; }
    if (random() < .5) son('zombie_grogne', z, 1, 1.1);
    if (joueur) { if (Math.hypot(joueur.pos.x - z.p.x, joueur.pos.z - z.p.z) < 45) alerter(z, joueur.pos.x, joueur.pos.z, random() < .4); else enqueter(z, z.p.x - dx * 25, z.p.z - dz * 25, 5); }
    return { mort: false };
  }
  function mourir(z, zone, av, la, f) {
    actifs.splice(actifs.indexOf(z), 1); corps.push(z);
    const r = random(); let type = av < -.25 ? (r < .68 ? 'arriere' : 'genoux') : av > .25 ? (r < .7 ? 'avant' : 'genoux') : r < .4 ? 'genoux' : r < .7 ? 'avant' : 'arriere'; if (z.vr > 2.5) type = 'avant';
    z.att = null; z.etat = 'mort'; z.mort = { type, t: 0, cote: random() < .5 ? 1 : -1, d0: z.bp.y, x0: z.bp.x, q0: z.bq.clone(), fondu: 0, zone, auSol: false, pose: false, elan: z.vr }; z.age = 0;
    son('zombie_mort', z); Evt.emettre('zombie:mort', { x: z.p.x, z: z.p.z, tete: zone === 'tete' });
  }

  /* ------------------------------------------------------------------ */
  /* Boucle                                                               */
  /* ------------------------------------------------------------------ */
  function detailler(z, d, rang) { const p = d < (z.detail ? 11.5 : 10) && rang < 5; if (p !== z.detail) { z.detail = p; z.pres.visible = p; z.loin.material = p ? matOmbre : z.mat; } }
  const parDist = (a, b) => a.d - b.d;

  function maj(dt, j) {
    if (!geos.length || !j) return; dt = min(dt, .05); joueur = j;
    const nuit = Zombies.nuit || 0, jours = borne(((Zombies.jour || 1) - 1) * 1.2, 0, 5), vises = assaut ? 26 : Math.round(mix(14, 24, nuit) + jours * (1 - nuit));
    tApparition -= dt;
    if (premiere) { premiere = false; for (let i = 0; i < vises * 3 && actifs.length < vises; i++) apparaitre(j); }
    if (tApparition <= 0) { tApparition = assaut ? .45 : 1.6 + random() * 2; if (actifs.length < vises) apparaitre(j); }
    for (const z of actifs) z.d = Math.hypot(z.p.x - j.pos.x, z.p.z - j.pos.z); for (const z of corps) z.d = Math.hypot(z.p.x - j.pos.x, z.p.z - j.pos.z);
    actifs.sort(parDist); let rang = 0; Zombies.proches = 0; for (const z of actifs) if (z.d < 28) Zombies.proches++;
    for (let i = actifs.length - 1; i >= 0; i--) if (actifs[i].d > 135) liberer(actifs[i]);
    for (const z of actifs) {
      z.temps += dt; penser(z, dt, j, z.d); bouger(z, dt);
      /* tressaillements */
      z.tTress -= dt; if (z.tTress < 0) { z.tTress = z.tTress < -.16 ? 1.5 + random() * 8 : z.tTress; z.tressaille = z.tTress < 0 ? 1 : 0; if (z.tTress > 0) z.regard = random() < .5 ? 0 : (random() - .5) * 1.5; }
      z.flechi = max(0, z.flechi - dt * 1.5);
      z.tSon -= dt; if (z.tSon < 0) { z.tSon = z.etat === 'poursuivre' ? 2.5 + random() * 4 : 7 + random() * 14; if (z.d < 45) son('zombie_grogne', z, z.etat === 'poursuivre' ? 1 : .7); }
      z.pas = (z.pas || 0) + dt; detailler(z, z.d, rang++);
      if (z.d > 55 && (z.n + image) % 3) { z.g.position.copy(z.p); continue; } /* au loin : une pose sur trois */
      z.g.position.copy(z.p); z.g.quaternion.setFromAxisAngle(HAUTV, z.lacet); animer(z, z.pas, z.d); z.pas = 0; z.g.updateMatrixWorld(true);
    }
    image++;
    for (let i = corps.length - 1; i >= 0; i--) {
      const z = corps[i]; z.age += dt; detailler(z, z.d, rang++);
      if (!z.mort.pose) { if (z.mort.elan > 0) { const e = z.mort.elan * exp(-z.mort.t * 3.2) * dt; z.p.x -= sin(z.lacet) * e; z.p.z -= cos(z.lacet) * e; if (Monde.deplacer) Monde.deplacer(z.p, .28, 1); z.p.y = sol(z.p.x, z.p.z, z.p.y); } z.g.position.copy(z.p); animerMort(z, dt); z.g.updateMatrixWorld(true); }
      if ((z.age > 60 || corps.length > 10) && z.d > 14) { oeilJ.set(j.pos.x, j.pos.y + 1.6, j.pos.z); oeilZ.set(z.p.x, z.p.y + .4, z.p.z); if (z.d > 70 || image % 20 === 0 && !Monde.vue(oeilJ, oeilZ)) liberer(z); }
      else if (corps.length > 14) liberer(corps[0]);
    }
  }
  let image = 0;

  function reset() { while (actifs.length) liberer(actifs[0]); while (corps.length) liberer(corps[0]); assaut = false; premiere = true; tApparition = 0; }

  return {
    nuit: 0, jour: 1, proches: 0, actifs, corps, variantes: VAR,
    async creer(sc, progres) {
      scene = sc; texBruit = creerBruit(); matOmbre = new THREE.MeshBasicMaterial({ skinning: true, colorWrite: false, depthWrite: false });
      matProf = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, skinning: true, side: THREE.BackSide });
      matProf.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed-=normal*.011;'); };
      await fabriquer(progres);
      for (let i = 0; i < 40; i++) reserve.push(fabriqueIndividu());
      Evt.sur('bruit', bruitEntendu); progres && progres(1, 'Réveil des infectés');
    },
    maj, reset, rayon, toucher,
    horde(a) { assaut = !!a; tApparition = 0; if (!assaut) for (const z of actifs) if (z.etat === 'poursuivre' && !z.voit) z.tPerdu = 4; },
    /* pour les essais */
    _placer(x, z, type, lieu, variante) { const o = placer(reserve.pop(), x, z, type || 'trainard', lieu || 'civil'); if (variante !== undefined) habiller(o, variante); return o; },
    _geos: geos, _mourir: mourir, _pause() { premiere = false; tApparition = 1e9; }
  };
})();
