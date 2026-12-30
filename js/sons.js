'use strict';
/* Sons de Valsèche : tout est synthétisé, aucun fichier audio.
   1. outils de synthèse (tableaux d'échantillons)   2. recettes, une par son
   3. graphe WebAudio (voix, espace, réverbération, limiteur)   4. ambiance continue   5. API publique
   Les tampons sont fabriqués par petites tranches après demarrer(). */

const Sons = (() => {
  const SR = 44100, PI2 = Math.PI * 2;

  /* ───────────── 1. Outils de synthèse ───────────── */
  let graine = 1;
  const semer = s => { let n = 2166136261; for (let i = 0; i < s.length; i++) n = Math.imul(n ^ s.charCodeAt(i), 16777619); graine = n | 1; };
  const u = () => { graine ^= graine << 13; graine ^= graine >>> 17; graine ^= graine << 5; return (graine >>> 0) / 4294967296; };
  const b1 = () => u() * 2 - 1;
  const entre = (a, b) => a + (b - a) * u();
  const vari = (x, p) => x * (1 + b1() * p);
  const exp = Math.exp, sin = Math.sin, tanh = Math.tanh;
  const serre = (x, a, b) => x < a ? a : x > b ? b : x;

  const neuf = d => new Float32Array(Math.ceil(d * SR));
  function blanc(d) { const b = neuf(d); for (let i = 0; i < b.length; i++) b[i] = b1(); return b; }
  function mele(dst, src, gain = 1, t = 0) {
    const o = Math.round(t * SR), n = Math.min(src.length, dst.length - o);
    for (let i = 0; i < n; i++) dst[i + o] += src[i] * gain;
    return dst;
  }
  function env(b, f) { /* f(t) lue tous les 32 échantillons, interpolée */
    let a = f(0);
    for (let i = 0; i < b.length; i += 32) {
      const z = f((i + 32) / SR), p = (z - a) / 32, m = Math.min(32, b.length - i);
      for (let k = 0; k < m; k++) b[i + k] *= a + p * k;
      a = z;
    }
    return b;
  }
  function sature(b, k) { const n = 1 / tanh(k); for (let i = 0; i < b.length; i++) b[i] = tanh(b[i] * k) * n; return b; }
  /* points [t, v, t, v…] reliés en douceur */
  const lig = (...p) => t => {
    if (t <= p[0]) return p[1];
    for (let i = 2; i < p.length; i += 2) if (t < p[i]) {
      let k = (t - p[i - 2]) / (p[i] - p[i - 2]); k = k * k * (3 - 2 * k);
      return p[i - 1] + (p[i + 1] - p[i - 1]) * k;
    }
    return p[p.length - 1];
  };
  /* filtre à variables d'état ; f : fréquence fixe ou fonction du temps */
  function filtre(b, mode, f, q = .707, sr = SR) {
    const dyn = typeof f === 'function', k = 1 / q; let e1 = 0, e2 = 0, a1, a2, a3;
    const regle = fr => { const g = Math.tan(Math.PI * serre(fr, 10, sr * .47) / sr); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; };
    if (!dyn) regle(f);
    const m = mode === 'lp' ? 0 : mode === 'bp' ? 1 : 2;
    for (let i = 0; i < b.length; i++) {
      if (dyn && (i & 31) === 0) regle(f(i / sr));
      const x = b[i] + 1e-18, v3 = x - e2, v1 = a1 * e1 + a2 * v3, v2 = e2 + a2 * e1 + a3 * v3;
      e1 = 2 * v1 - e1; e2 = 2 * v2 - e2;
      b[i] = m === 0 ? v2 : m === 1 ? v1 * k : x - k * v1 - v2;
    }
    return b;
  }
  /* courte bouffée de bruit filtré : la brique des chocs, graviers, feuilles… */
  function salve(b, t, tau, f, q, a, mode = 'bp', att = .0003) {
    const o = Math.round(t * SR), n = Math.min(b.length - o, Math.ceil((att + tau * 7) * SR));
    if (n <= 0 || o < 0) return b;
    const k = 1 / q, g = Math.tan(Math.PI * serre(f, 20, 20000) / SR), a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    const m = mode === 'lp' ? 0 : mode === 'bp' ? 1 : 2, r = exp(-1 / (tau * SR)), na = Math.max(1, att * SR); let e1 = 0, e2 = 0, e = a;
    for (let i = 0; i < n; i++) {
      const x = b1() * (i < na ? a * i / na : (e *= r)) + 1e-18, v3 = x - e2, v1 = a1 * e1 + a2 * v3, v2 = e2 + a2 * e1 + a3 * v3;
      e1 = 2 * v1 - e1; e2 = 2 * v2 - e2;
      b[o + i] += m === 0 ? v2 : m === 1 ? v1 * k : x - k * v1 - v2;
    }
    return b;
  }
  /* sinusoïde amortie dont la hauteur glisse de f0 à f1 */
  function glisse(b, t, f0, f1, tf, tau, a, att = .0008) {
    const o = Math.round(t * SR), n = Math.min(b.length - o, Math.ceil((att + tau * 7) * SR)); let ph = 0, e = a, k = 1;
    const r = exp(-1 / (tau * SR)), rf = exp(-1 / (tf * SR)), na = Math.max(1, att * SR);
    for (let i = 0; i < n; i++) { ph += PI2 * (f1 + (f0 - f1) * k) / SR; k *= rf; b[o + i] += sin(ph) * (i < na ? a * i / na : (e *= r)); }
    return b;
  }
  /* résonances propres d'un objet : liste [fréquence, amortissement, amplitude] */
  function modes(b, t, liste, a = 1) {
    const o = Math.round(t * SR);
    for (const [f, tau, g] of liste) {
      if (f > 20000) continue;
      const n = Math.min(b.length - o, Math.ceil(tau * 7 * SR)), w = PI2 * f / SR, r = exp(-1 / (tau * SR)), c = 2 * r * Math.cos(w), r2 = r * r;
      let y1 = 0, y0 = a * g * sin(w); 
      for (let i = 0; i < n; i++) { b[o + i] += y0; const y = c * y0 - r2 * y1; y1 = y0; y0 = y; }
    }
    return b;
  }
  function metal(b, t, f, a, tau = .03, lourd = .3) { /* clac de pièce d'acier */
    const R = [1, 1.47, 1.83, 2.41, 2.93, 3.67, 4.6];
    modes(b, t, R.map((r, i) => [vari(f * r, .04), tau / Math.sqrt(r) * entre(.7, 1.2), entre(.5, 1) / (1 + i * .35)]), a * .5);
    salve(b, t, .0011, Math.min(f * 1.8, 9000), .6, a * 1.6);
    salve(b, t + .0004, .005, f * .8, .8, a * .5);
    if (lourd) glisse(b, t, 330, 170, .01, .014, a * lourd);
    return b;
  }
  /* frottement continu : bruit filtré au grain irrégulier */
  function frotte(b, t, d, f, q, a, grain = .5, forme = x => Math.sin(Math.PI * x)) {
    const n = Math.ceil(d * SR), s = new Float32Array(n); let g = 1, cible = 1;
    for (let i = 0; i < n; i++) { if ((i % 90) === 0) cible = 1 - grain * u() * 1.6; g += (cible - g) * .03; s[i] = b1() * g * forme(i / n) * a; }
    filtre(s, 'bp', f, q); return mele(b, s, 1, t);
  }
  const bulle = (b, t, f, tau, a) => glisse(b, t, f, f * 1.7, tau * 2.5, tau, a, .002);
  /* suite d'à-coups (collé-glissé) qui excitent des résonances : gonds, tôle, bois */
  function* grince(b, t, d, fFn, liste, a, forme) {
    const n = Math.ceil(d * SR), s = new Float32Array(n); let ph = 1;
    for (let i = 0; i < n; i++) {
      ph += fFn(i / SR) * (1 + b1() * .25) / SR;
      if (ph >= 1) { ph -= 1; const v = (.6 + .4 * u()) * forme(i / n); s[i] += v; if (i + 2 < n) s[i + 2] -= v * .7; }
      s[i] += b1() * .012 * forme(i / n);
    }
    for (const [f, q, g] of liste) { const c = s.slice(); filtre(c, 'bp', f, q); yield; mele(b, c, g * a * Math.sqrt(q) * 2, t); }
    return b;
  }
  /* appareil vocal : souffle d'air haché par une glotte irrégulière, puis formants mobiles */
  function* gorge(b, t0, o) {
    const n = Math.min(b.length - Math.round(t0 * SR), Math.ceil(o.d * SR)), deb = Math.round(t0 * SR), F = o.F, K = F.length;
    const A1 = [], A2 = [], A3 = [], G = [], e1 = new Float64Array(K), e2 = new Float64Array(K), kq = F.map(x => 1 / x[1]);
    let ph = 0, per = 1, force = 1, sous = 0, flot0 = 0, f0 = 80, va = 0, vz = 0, sa = 0, sz = 0, ea = 0, ez = 0, rugph = 0, rug = 0, rugc = 0, bas = 0;
    const jit = o.jit === undefined ? .06 : o.jit, sub = o.sub || 0, casse = o.casse || 0, rg = o.rug || 0, dr = o.drive || 1.5, sec = 64;
    for (let i = 0; i < n; i++) {
      const j = i % sec; if ((i & 8191) === 8191) yield;
      if (j === 0) {
        const t = i / SR, t2 = (i + sec) / SR; f0 = o.f0(t);
        va = o.voix(t); vz = (o.voix(t2) - va) / sec; sa = o.air(t); sz = (o.air(t2) - sa) / sec; ea = o.env(t); ez = (o.env(t2) - ea) / sec;
        for (let m = 0; m < K; m++) {
          const f = typeof F[m][0] === 'function' ? F[m][0](t) : F[m][0], g = Math.tan(Math.PI * serre(f, 40, 12000) / SR);
          A1[m] = 1 / (1 + g * (g + kq[m])); A2[m] = g * A1[m]; A3[m] = g * A2[m]; G[m] = F[m][2] * kq[m] * (m & 1 ? -1 : 1);
        }
      }
      ph += f0 * per / SR;
      if (ph >= 1) { ph -= 1; sous ^= 1; per = 1 + b1() * jit; force = (1 - .35 * u()) * (sous ? 1 - sub : 1); if (casse && u() < casse) { force *= .15; per *= .7; } }
      const flot = ph < .42 ? .5 - .5 * Math.cos(Math.PI * ph / .42) : ph < .58 ? Math.cos(Math.PI * .5 * (ph - .42) / .16) : 0;
      const d = (flot - flot0) * SR / (f0 * 7) * force; flot0 = flot;
      rugph += o.rugf ? o.rugf / SR : 32 / SR; if (rugph >= 1) { rugph -= 1; rugc = u(); } rug += (rugc - rug) * .004;
      const x = (d * (va + vz * j) + b1() * (.25 + .75 * flot) * (sa + sz * j)) * (1 - rg * rug);
      let y = 0;
      for (let m = 0; m < K; m++) {
        const v3 = x - e2[m], v1 = A1[m] * e1[m] + A2[m] * v3, v2 = e2[m] + A2[m] * e1[m] + A3[m] * v3;
        e1[m] = 2 * v1 - e1[m]; e2[m] = 2 * v2 - e2[m]; y += v1 * G[m];
      }
      bas += (x - bas) * .03; y += bas * (o.poitrine || 0);
      b[deb + i] += tanh(y * dr) * (ea + ez * j) * (o.a || 1);
    }
    return b;
  }
  /* finition : ôte le continu, coupe le silence de fin, normalise, adoucit les bords */
  function fini(b, crete = .9) {
    filtre(b, 'hp', 22, .707);
    let m = 0; for (let i = 0; i < b.length; i++) { const a = Math.abs(b[i]); if (a > m) m = a; }
    if (!(m > 0)) return b;
    let fin = b.length; const s = m * .0012; while (fin > 200 && Math.abs(b[fin - 1]) < s) fin--;
    b = b.slice(0, Math.min(b.length, fin + 60)); const g = crete / m, f = Math.min(400, b.length >> 2);
    for (let i = 0; i < b.length; i++) b[i] *= g;
    for (let i = 0; i < 10; i++) b[i] *= i / 10;
    for (let i = 0; i < f; i++) b[b.length - 1 - i] *= i / f;
    return b;
  }
  /* boucle sans couture : la fin se fond dans le début (longueur utile = longueur - x) */
  function boucler(b, x) {
    const X = Math.round(x * SR), L = b.length - X, r = b.slice(0, L);
    for (let i = 0; i < X; i++) { const k = i / X * Math.PI / 2; r[i] = b[i] * sin(k) + b[L + i] * Math.cos(k); }
    return r;
  }
  function replier(b, L) { const n = Math.round(L * SR), r = b.slice(0, n); for (let i = n; i < b.length; i++) r[i % n] += b[i]; return r; }
  function niveler(l, crete) { let m = 1e-9; for (const b of l) for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i])); for (const b of l) for (let i = 0; i < b.length; i++) b[i] *= crete / m; return l; }

  /* ───────────── 2. Recettes ───────────── */
  function tir(p) {
    const b = neuf(p.d), v = x => vari(x, .07);
    const c = blanc(p.d * .8), f1 = v(p.f1), f0 = v(p.f0), tb = v(p.tb);
    filtre(c, 'lp', t => f1 + (f0 - f1) * exp(-t / p.tf), .8);
    env(c, t => p.corps * Math.min(1, t / .0004 + .3) * (exp(-t / tb) + p.reste * exp(-t / (tb * 4))));
    sature(c, 1.8); mele(b, c, .75, .0002);
    const n = Math.round(p.onde * SR); /* onde en N : la détonation elle-même */
    for (let i = 0; i < n; i++) b[i] += p.claq * (1 - 2 * i / n);
    salve(b, 0, v(p.tc), v(p.fc), .6, p.aigu, 'hp', .00005);
    glisse(b, .0003, v(p.g0), v(p.g1), p.tg, v(p.tgr), p.grave, .0012);
    const sol = b.slice(0, Math.round(.09 * SR)); filtre(sol, 'lp', 3200, .7); mele(b, sol, .38, entre(.0052, .0068)); /* rebond au sol */
    sature(b, p.sat);
    if (p.meca) for (const [t, f, a] of p.meca) metal(b, v(t), v(f), a, .022, .4);
    return b;
  }
  const pas = {
    talon(b, t, f, a, tau = .02) { glisse(b, t, f * 1.6, f, .012, tau, a, .002); salve(b, t, tau * .7, f * 3.5, .6, a * .55, 'lp', .001); },
    grains(b, t, d, n, f0, f1, a, tau = .003) { for (let i = 0; i < n; i++) { const x = u(), e = sin(Math.PI * Math.pow(x, .6)); salve(b, t + x * d, tau * entre(.4, 1.8), entre(f0, f1), entre(.8, 2.5), a * e * Math.pow(u(), 2) * 1.6); } }
  };
  const plaque = (f, n, tau, chute) => Array.from({ length: n }, (_, i) => { const r = 1 + i * .62 + u() * .4; return [f * r, tau / (1 + i * chute), entre(.4, 1) / (1 + i * .2)]; });
  const bois = (f, tau) => [[f, tau, 1], [vari(f * 1.72, .05), tau * .75, .8], [vari(f * 2.76, .05), tau * .5, .6], [vari(f * 4.3, .06), tau * .3, .4], [vari(f * 6.1, .06), tau * .2, .25]];
  /* formants d'une grande gorge abîmée */
  const gueule = (f1, f2, a = 1) => [[f1, 5, 1], [f2, 7, .8 * a], [vari(2300, .06), 8, .38 * a], [vari(3250, .06), 9, .2 * a], [vari(4400, .05), 6, .09 * a]];

  /* niv : niveau ; prio : 0..9 ; ref : distance (m) où le son garde son niveau ; rev : envoi de réverbération ; dt : variation de hauteur */
  const R = {
    tir_pistolet: { n: 3, niv: 1.9, prio: 9, ref: 14, rev: .55, dt: .02, f: () => tir({ d: .55, corps: 1.7, f0: 9000, f1: 1500, tf: .02, tb: .026, reste: .07, onde: .00042, claq: 1.2, fc: 2100, tc: .0045, aigu: 1.5, g0: 330, g1: 120, tg: .02, tgr: .028, grave: .5, sat: 1.7, meca: [[.041, 3100, .1], [.078, 2500, .13]] }) },
    tir_pompe: { n: 3, niv: 1.9, prio: 9, ref: 18, rev: .85, dt: .02, f: () => tir({ d: 1.1, corps: 2.4, f0: 5200, f1: 480, tf: .04, tb: .07, reste: .12, onde: .0009, claq: 1.7, fc: 1300, tc: .006, aigu: .8, g0: 170, g1: 52, tg: .035, tgr: .095, grave: .85, sat: 2 }) },
    tir_fusil: { n: 4, niv: 1.8, prio: 9, ref: 20, rev: .75, dt: .018, f: () => tir({ d: .85, corps: 2.1, f0: 12000, f1: 950, tf: .028, tb: .042, reste: .1, onde: .00026, claq: 1.7, fc: 3000, tc: .007, aigu: 2.1, g0: 240, g1: 78, tg: .026, tgr: .055, grave: .65, sat: 2, meca: [[.05, 2300, .11], [.094, 1900, .15]] }) },
    vide: { n: 3, niv: .4, prio: 6, ref: 2, rev: .1, f() { const b = neuf(.16); metal(b, .001, vari(3300, .06), .5, .012, .5); metal(b, .012, vari(4100, .06), .25, .01, 0); return b; } },
    charg_sort: { n: 3, niv: .42, prio: 6, ref: 2, rev: .12, f() {
      const b = neuf(.45); metal(b, .002, vari(3600, .05), .5, .012, .3); frotte(b, .03, vari(.13, .15), 2700, .9, .55, .8, x => x * (1.6 - x) * 1.5);
      metal(b, .165, vari(1700, .06), .45, .03, .7); return b; } },
    charg_entre: { n: 3, niv: .5, prio: 6, ref: 2, rev: .12, f() {
      const b = neuf(.5); metal(b, .002, vari(2300, .05), .25, .014, .3); frotte(b, .012, .1, 2300, .9, .5, .8, x => x);
      const t = vari(.125, .06); metal(b, t, vari(1450, .05), .85, .032, 1); salve(b, t, .009, 420, .8, .9, 'lp'); metal(b, t + .024, vari(3900, .05), .4, .014, 0); return b; } },
    culasse: { n: 3, niv: .55, prio: 6, ref: 2, rev: .16, f() {
      const b = neuf(.65); metal(b, .002, 2800, .35, .016, .3); frotte(b, .01, .1, 3100, 1.1, .6, .7, x => 1 - x * .5); metal(b, .115, vari(1900, .05), .6, .03, .6);
      const t = vari(.255, .05); frotte(b, t - .05, .05, 3600, 1, .6, .6, x => x); metal(b, t, vari(1350, .05), 1, .045, 1.1); metal(b, t + .009, vari(3400, .05), .4, .03, 0); salve(b, t, .007, 600, .7, .7, 'lp'); return b; } },
    pompe_action: { n: 3, niv: .65, prio: 6, ref: 2.5, rev: .18, f() {
      const b = neuf(.75), t = vari(.27, .04); frotte(b, 0, .1, 1700, .8, .8, .8, x => .3 + x); metal(b, .1, vari(1150, .05), .85, .03, 1.1); salve(b, .1, .012, 700, .7, .8, 'lp');
      frotte(b, t - .085, .09, 2100, .8, .8, .8, x => .3 + x); metal(b, t, vari(1400, .05), 1, .035, 1.2); salve(b, t, .01, 520, .7, 1, 'lp'); metal(b, t + .016, 3200, .3, .018, 0); return b; } },
    cartouche: { n: 4, niv: .36, prio: 5, ref: 2, rev: .1, f() {
      const b = neuf(.32); salve(b, .002, .006, 900, 1, .5); frotte(b, .01, .09, 1500, 1, .5, .7, x => x); const t = vari(.105, .08); metal(b, t, vari(2500, .06), .5, .014, .7); salve(b, t, .008, 650, 1, .6); return b; } },
    hache_vent: { n: 3, niv: .4, prio: 5, ref: 2.5, rev: .05, dt: .06, f() {
      const d = vari(.36, .08), pic = d * .52, b = blanc(d), g = t => exp(-Math.pow((t - pic) / (d * .17), 2)), c = b.slice();
      filtre(b, 'lp', 2600, .7); env(filtre(b, 'bp', t => 280 + 950 * g(t), 1.6), t => g(t)); env(filtre(c, 'hp', 2600, .7), t => .035 * Math.pow(g(t), 2)); return mele(b, c); } },
    hache_chair: { n: 4, niv: .85, prio: 6, ref: 4, rev: .15, f() {
      const b = neuf(.42); glisse(b, .001, 210, 78, .015, .028, .6, .001); salve(b, .001, .012, 1400, .7, 1.9); salve(b, .003, .026, 700, .8, 1.1, 'lp');
      for (let i = 0; i < 4; i++) salve(b, .006 + i * entre(.004, .009), .002, entre(1600, 3200), 2, .5); /* os */
      frotte(b, .03, vari(.17, .2), 1100, 1.2, .55, 1, x => (1 - x) * (1 - x)); for (let i = 0; i < 6; i++) bulle(b, entre(.04, .2), entre(300, 800), .01, .13); return b; } },
    hache_dur: { n: 3, niv: .75, prio: 5, ref: 5, rev: .3, f() {
      const b = neuf(.8); salve(b, .0005, .0015, 5200, .6, 1.6, 'hp', .0001); modes(b, .0005, plaque(vari(980, .1), 8, vari(.15, .2), .35), .55); glisse(b, .0005, 260, 120, .01, .025, .8); pas.grains(b, .01, .12, 14, 2500, 7000, .3, .002); return b; } },
    impact_terre: { n: 4, niv: .6, prio: 3, ref: 5, rev: .15, f() {
      const b = neuf(.5); glisse(b, .0005, 190, 70, .012, .028, 1); salve(b, .0005, .016, 750, .6, 1.3, 'lp'); salve(b, .001, .035, 1500, .6, .35); pas.grains(b, .03, .32, 34, 1200, 4800, .32, .003); return b; } },
    impact_bois: { n: 4, niv: .65, prio: 3, ref: 6, rev: .25, f() {
      const b = neuf(.45); salve(b, .0003, .0018, 3200, .6, 1.5, 'bp', .0001); modes(b, .0005, bois(vari(290, .18), .03), .8); salve(b, .001, .012, 1100, .8, .8); for (let i = 0; i < 9; i++) salve(b, entre(.008, .11), .0018, entre(1800, 5000), 2, .5 * u()); return b; } },
    impact_metal: { n: 4, niv: .6, prio: 3, ref: 8, rev: .35, f() {
      const b = neuf(1.1); salve(b, .0002, .0012, 6000, .6, 1.7, 'hp', .0001); modes(b, .0004, plaque(vari(760, .25), 10, vari(.2, .3), .3), .5); salve(b, .0005, .006, 2300, .7, .9); glisse(b, .0004, 300, 160, .01, .02, .5); return b; } },
    impact_pierre: { n: 4, niv: .6, prio: 3, ref: 7, rev: .3, f(v) {
      const b = neuf(.75); salve(b, .0002, .0016, 4200, .5, 2, 'hp', .0001); salve(b, .0006, .009, 2100, .7, 1); glisse(b, .0004, 340, 170, .008, .012, .5); pas.grains(b, .02, .3, 24, 2200, 7500, .4, .0022);
      if (v % 2) { const f = entre(2300, 3400), s = neuf(.55); let p = 0; for (let i = 0; i < s.length; i++) { const t = i / SR; p += PI2 * f * (1 - .45 * t / .55) * (1 + .012 * sin(t * 240)) / SR; s[i] = (sin(p) + .3 * b1()) * exp(-t / .11) * Math.min(1, t / .012); } mele(b, filtre(s, 'bp', 2600, .8), .28, .008); } /* ricochet */
      return b; } },
    impact_verre: { n: 3, niv: .6, prio: 3, ref: 8, rev: .3, f() {
      const b = neuf(1); salve(b, .0002, .003, 5200, .5, 1.5, 'hp', .0001); for (let i = 0; i < 22; i++) { const x = Math.pow(u(), 1.7); modes(b, .001 + x * .55, [[entre(2400, 5200), entre(.012, .05), 1], [entre(5200, 9500), entre(.008, .03), .7]], .45 * (1 - x * .8)); } return b; } },
    impact_chair: { n: 4, niv: .65, prio: 5, ref: 5, rev: .1, f() {
      const b = neuf(.3); glisse(b, .0005, 180, 85, .012, .02, .5); salve(b, .0005, .009, 1150, .7, 2.1); salve(b, .003, .026, 720, .8, .9, 'lp'); frotte(b, .012, .11, 1500, 1.1, .5, 1, x => (1 - x) * (1 - x)); return b; } },
    douille: { n: 4, niv: .2, prio: 1, ref: 1.6, rev: .15, dt: .07, f() {
      const b = neuf(1.1), f = vari(4300, .12); let t = .001, dt = vari(.15, .2), a = 1;
      for (let i = 0; i < 6; i++) { modes(b, t, [[vari(f, .02), .05, 1], [vari(f * 1.58, .02), .034, .7], [vari(f * 2.31, .02), .02, .45], [vari(f * .52, .02), .02, .25]], a); salve(b, t, .0008, 7000, .7, a * .7); t += dt; dt *= entre(.5, .68); a *= entre(.45, .65); } return b; } },
    pas_herbe: { n: 6, niv: .52, prio: 3, ref: 2, rev: .03, dt: .07, f() {
      const b = neuf(.42), t2 = vari(.1, .2); pas.talon(b, .002, 72, .5, .026); pas.grains(b, 0, .15, 42, 1100, 5200, .75, .0045); pas.talon(b, t2, 88, .22, .02); pas.grains(b, t2, .19, 38, 1500, 6500, .5, .0035); frotte(b, .01, .28, 2400, .6, .16, .9); return b; } },
    pas_dur: { n: 6, niv: .55, prio: 3, ref: 2.2, rev: .14, dt: .06, f() {
      const b = neuf(.34), t2 = vari(.085, .15); pas.talon(b, .001, 125, .8, .016); salve(b, .001, .0035, 1900, .6, .8); pas.grains(b, .004, .07, 9, 2200, 6000, .38, .002); pas.talon(b, t2, 160, .3, .012); salve(b, t2, .006, 1400, .6, .35); frotte(b, t2, .1, 3400, .7, .2, 1, x => 1 - x); return b; } },
    pas_bois: { n: 6, niv: .5, prio: 3, ref: 2.4, rev: .22, dt: .06, *f(v) {
      const b = neuf(.55), t2 = vari(.095, .15); modes(b, .001, bois(vari(118, .12), .05), 1); salve(b, .001, .008, 800, .6, .8); modes(b, t2, bois(vari(150, .12), .035), .45); salve(b, t2, .006, 1300, .7, .3);
      if (v % 3 === 1) yield* grince(b, .07, .28, t => 55 + 90 * t, [[520, 9, 1], [890, 11, .7], [1450, 10, .4]], .22, x => sin(Math.PI * x)); return b; } },
    pas_eau: { n: 5, niv: .55, prio: 3, ref: 3, rev: .08, dt: .07, f() {
      const b = blanc(.55); filtre(b, 'bp', t => 700 + 1900 * exp(-t / .07), .7); env(b, t => Math.min(1, t / .008) * exp(-t / .085)); glisse(b, .002, 130, 70, .02, .035, .5, .003);
      for (let i = 0; i < 16; i++) { const x = u(); bulle(b, .03 + x * .38, entre(450, 1900), entre(.006, .018), .32 * (1 - x * .7)); } pas.grains(b, .08, .34, 18, 2500, 6500, .22, .003); return b; } },
    saut: { n: 3, niv: .6, prio: 4, ref: 2, rev: .05, *f() {
      const b = neuf(.42); frotte(b, 0, .2, 1700, .6, .5, .8); pas.talon(b, .015, 90, .5, .025); pas.grains(b, .01, .1, 14, 1500, 5000, .4, .004);
      return yield* gorge(b, .03, { d: .24, f0: () => 125, voix: () => .15, air: () => .5, env: t => sin(Math.PI * Math.min(1, t / .24)) * .5, F: [[560, 4, 1], [1250, 5, .7], [2500, 6, .4]] }); } },
    chute: { n: 3, niv: .95, prio: 5, ref: 3, rev: .12, f() {
      const b = neuf(.6); glisse(b, .001, 135, 48, .02, .055, 1.2, .002); salve(b, .001, .022, 650, .6, 1.2, 'lp'); pas.grains(b, .002, .2, 30, 1300, 5000, .4, .004); glisse(b, .07, 120, 60, .02, .04, .5, .002); frotte(b, .04, .26, 1500, .6, .4, .9); metal(b, vari(.085, .1), 2900, .09, .02, 0); metal(b, vari(.13, .1), 3700, .06, .02, 0); return b; } },

    zombie_grogne: { n: 6, niv: .5, prio: 5, ref: 3.5, rev: .18, dt: .07, *f(v) {
      const d = entre(1.3, 2.3), b = neuf(d + .3), h = entre(56, 82), x = entre(.35, .6), m = entre(330, 430);
      yield* gorge(b, .01, { d, a: .9, jit: .11, sub: .45, casse: .1, rug: .75, rugf: entre(17, 27), drive: 1.9, poitrine: .18,
        f0: lig(0, h * .82, d * x, h * 1.25, d, h * .68), voix: lig(0, .25, d * .2, 1, d * .75, .85, d, .1), air: lig(0, .5, d * .3, .28, d * .7, .4, d, .75),
        env: lig(0, 0, .14, .6, d * x, 1, d * .8, .5, d, 0), F: gueule(lig(0, m, d * x, m * 1.55, d, m * .85), lig(0, 860, d * x, 1180, d, 780)) });
      for (let i = 0; i < 9; i++) bulle(b, entre(.15, d * .9), entre(180, 520), entre(.008, .02), .11 * u()); /* glaires */
      if (v % 2) yield* gorge(b, d - .1, { d: .35, a: .3, f0: () => 60, voix: () => 0, air: () => 1, env: t => sin(Math.PI * t / .35), F: gueule(620, 1500) });
      return b; } },
    zombie_alerte: { n: 4, niv: .7, prio: 7, ref: 6, rev: .4, dt: .05, *f() {
      const d = entre(1.05, 1.4), b = neuf(d + .15), h = entre(118, 150);
      yield* gorge(b, .005, { d, jit: .09, sub: .38, casse: .05, rug: .6, rugf: 38, drive: 2.8, poitrine: .3,
        f0: lig(0, h * .7, d * .28, h * 1.75, d * .6, h * 1.5, d, h * .65), voix: lig(0, .5, .1, 1, d, .5), air: lig(0, .9, .15, .5, d * .7, .7, d, 1.2),
        env: lig(0, 0, .06, .75, d * .3, 1, d * .7, .8, d, 0), F: gueule(lig(0, 420, d * .3, 880, d * .7, 800, d, 480), lig(0, 950, d * .3, 1420, d, 1050), 1.25) });
      return b; } },
    zombie_attaque: { n: 5, niv: .7, prio: 8, ref: 5, rev: .25, dt: .06, *f() {
      const d = entre(.5, .75), b = neuf(d + .15), h = entre(165, 215);
      yield* gorge(b, .002, { d, jit: .16, sub: .5, casse: .08, rug: .7, rugf: 62, drive: 4, poitrine: .4,
        f0: lig(0, h * .8, d * .22, h * 1.6, d * .55, h * 1.25, d, h * .55), voix: () => 1, air: lig(0, 1.4, d * .4, .8, d, 1.6),
        env: lig(0, 0, .022, .95, d * .4, 1, d * .7, .6, d, 0), F: gueule(lig(0, 520, d * .25, 980, d, 560), lig(0, 1150, d * .25, 1650, d, 1200), 1.5) });
      salve(b, d * .85, .004, 2200, 1.2, .5); salve(b, d * .85 + .004, .008, 900, 1.2, .4); /* mâchoire */
      return b; } },
    zombie_mort: { n: 3, niv: .6, prio: 6, ref: 4, rev: .25, dt: .05, *f() {
      const d = entre(1.5, 1.9), b = neuf(d + .5), h = entre(135, 165);
      yield* gorge(b, .003, { d, jit: .13, sub: .5, casse: .16, rug: .8, rugf: 21, drive: 2.2, poitrine: .35,
        f0: lig(0, h * 1.2, d * .2, h, d * .6, h * .5, d, h * .27), voix: lig(0, 1, d * .4, .8, d * .8, .3, d, 0), air: lig(0, .7, d * .5, .6, d, 1.1),
        env: lig(0, 0, .03, 1, d * .3, .75, d * .7, .4, d, 0), F: gueule(lig(0, 820, d * .5, 520, d, 380), lig(0, 1400, d * .5, 1000, d, 820)) });
      for (let i = 0; i < 20; i++) { const x = u(); bulle(b, d * (.35 + x * .7), entre(200, 700), entre(.008, .02), .2 * (1 - x * .6)); }
      return b; } },

    degat: { n: 4, niv: .7, prio: 9, corps: 1, ref: 3, rev: .04, *f() {
      const b = neuf(.55), d = entre(.26, .36), h = entre(125, 150); glisse(b, .001, 180, 65, .015, .035, .9); salve(b, .001, .014, 700, .7, .8);
      return yield* gorge(b, .025, { d, jit: .05, sub: .15, rug: .3, rugf: 45, drive: 2.4, poitrine: .4, f0: lig(0, h * 1.25, d * .3, h * 1.15, d, h * .75), voix: () => 1, air: lig(0, .3, d, .8), env: lig(0, 0, .02, 1, d * .5, .7, d, 0), F: [[lig(0, 600, d, 420), 6, 1], [lig(0, 1250, d, 1050), 8, .7], [2550, 9, .35], [3500, 9, .15]] }); } },
    boire: { n: 3, niv: .5, prio: 5, corps: 1, ref: 2, rev: .04, f() {
      const b = neuf(2), n = 3; for (let k = 0; k < n; k++) { const t = .06 + k * vari(.55, .05);
        frotte(b, t, .2, 1500, .8, .1, .9); for (let i = 0; i < 7; i++) bulle(b, t + entre(0, .2), entre(380, 1100), entre(.006, .014), .22);
        const g = t + .25; glisse(b, g, 230, 430, .03, .028, .9, .006); glisse(b, g + .075, 330, 190, .03, .022, .6, .004); salve(b, g + .07, .003, 1300, 1.5, .4); } return b; } },
    manger: { n: 3, niv: .48, prio: 5, corps: 1, ref: 2, rev: .03, f() {
      const b = neuf(1.9); for (let k = 0; k < 4; k++) { const t = .03 + k * vari(.41, .07), a = 1 - k * .16; pas.grains(b, t, .1, 26 - k * 4, 900, 3600, .9 * a, .004); glisse(b, t, 150, 95, .02, .025, .35 * a, .004); frotte(b, t + .13, .14, 900, 1.2, .3, 1); for (let i = 0; i < 4; i++) bulle(b, t + entre(.14, .3), entre(350, 900), .008, .12); } return b; } },
    soin: { n: 3, niv: .45, prio: 5, corps: 1, ref: 2, rev: .04, f() {
      const b = neuf(2); let t = .04; while (t < .4) { salve(b, t, .0025, entre(2600, 4600), .8, .5 + t); t += entre(.004, .0085); } /* gaze déchirée */
      for (let k = 0; k < 3; k++) frotte(b, .55 + k * .4 + entre(-.03, .03), .33, 1900 + k * 180, .6, .75, .9); salve(b, 1.72, .006, 1500, 1, .4); return filtre(b, 'lp', 4800, .6); } },
    ramasser: { n: 4, niv: .45, prio: 5, corps: 1, ref: 2, rev: .05, f() { const b = neuf(.42); frotte(b, 0, .13, 2300, .7, .6, .9, x => x); glisse(b, .1, 190, 110, .015, .02, .6, .002); salve(b, .1, .009, 1000, .7, .7); frotte(b, .12, .2, 1700, .6, .45, .9, x => 1 - x); return b; } },
    sac_ouvre: { n: 3, niv: .42, prio: 5, corps: 1, ref: 2, rev: .03, f() {
      const b = neuf(.85); let t = .02; const d = .34; while (t < d) { const k = t / d; salve(b, t, .0016, 2600 + 2400 * k, 1.6, .55 + .4 * k); t += .0092 - .0045 * sin(Math.PI * k * .8) + b1() * .0006; } /* fermeture éclair */
      frotte(b, .02, d, 4200, .9, .16, .6); frotte(b, .36, .36, 1500, .6, .7, .9, x => sin(Math.PI * Math.pow(x, .6))); return b; } },
    pompe_eau: { n: 3, niv: .7, prio: 6, ref: 4, rev: .15, *f() {
      const b = neuf(2.7), L = [[760, 16, 1], [1240, 20, .8], [1870, 18, .5], [2700, 16, .3]];
      for (let k = 0; k < 2; k++) { const t = .02 + k * 1.05; yield* grince(b, t, .36, x => 210 + 340 * x, L, .5, x => sin(Math.PI * x)); metal(b, t + .4, vari(620, .05), .4, .06, 1.2); yield* grince(b, t + .5, .3, x => 330 - 300 * x, L, .3, x => sin(Math.PI * x)); metal(b, t + .84, vari(540, .05), .3, .05, 1); yield; }
      const e = blanc(2.7); filtre(e, 'bp', t => 850 + 300 * sin(t * 7) + 150 * sin(t * 23), .6); env(e, lig(.35, 0, .6, .45, .95, .2, 1.4, .1, 1.65, .5, 2, .25, 2.65, 0)); mele(b, e, .8); yield;
      for (let i = 0; i < 90; i++) { const x = u(); bulle(b, .5 + x * 2, entre(380, 1700), entre(.006, .018), .16 * (1 - x * .5)); } return b; } },
    essoufle: { n: 4, niv: .42, prio: 5, corps: 1, ref: 2, rev: .02, *f() {
      const b = neuf(1.35), i = entre(.38, .46), e = entre(.5, .62), z = () => 0, un = () => 1;
      yield* gorge(b, .01, { d: i, f0: () => 100, voix: z, air: un, a: .6, env: lig(0, 0, i * .6, 1, i, 0), F: [[850, 2.5, .6], [1900, 3.5, 1], [3300, 4, .6], [5200, 3, .3]] });
      return yield* gorge(b, i + .09, { d: e, f0: () => 100, voix: () => .05, air: un, env: lig(0, 0, e * .16, 1, e * .5, .5, e, 0), F: [[620, 2.5, 1], [1350, 3.5, .9], [2600, 4, .45], [4200, 3, .15]] }); } },
    coeur: { n: 3, niv: .55, prio: 8, corps: 1, ref: 2, rev: 0, dt: .015, f() {
      const b = neuf(.55); const bat = (t, f, a) => { glisse(b, t, f * 1.7, f, .025, .045, a, .008); glisse(b, t, f * 3.2, f * 2, .02, .025, a * .3, .005); salve(b, t, .016, 150, .7, a * .5, 'lp', .005); };
      bat(.005, vari(50, .03), 1); bat(vari(.27, .03), vari(62, .03), .65); return b; } },
    radio: { n: 3, niv: .5, prio: 6, ref: 3, rev: .06, *f() {
      const d = 2.6, b = neuf(d), s = blanc(d); let g = .6, c = .6; for (let i = 0; i < s.length; i++) { if (i % 1600 === 0) c = u() < .16 ? .12 : entre(.35, 1); g += (c - g) * .006; s[i] *= g * .5; } mele(b, s); yield;
      const T = [0]; while (T[T.length - 1] < 1.5) T.push(T[T.length - 1] + entre(.09, .2)); const syl = (a, z) => lig(...T.flatMap(t => [t, entre(a, z)]));
      yield* gorge(b, .55, { d: 1.45, a: .55, f0: syl(95, 135), voix: syl(0, 1.2), air: () => .1, env: lig(0, 0, .05, 1, 1.4, 1, 1.45, 0), F: [[syl(320, 750), 7, 1], [syl(850, 2100), 9, 1], [2600, 9, .6]] }); yield; /* voix brouillée */
      const a = entre(700, 1000), z = entre(1500, 2300); let p = 0; for (let i = 0; i < b.length; i++) { if ((i & 32767) === 32767) yield; const t = i / SR; p += PI2 * (a + (z - a) * (.5 + .5 * sin(t * 2.1 + a))) / SR; b[i] += sin(p) * .1 * (.5 + .5 * sin(t * 5.3)); }
      for (let i = 0; i < 26; i++) salve(b, entre(0, d - .02), entre(.0006, .003), entre(900, 3000), 1, entre(.4, 1.6)); yield;
      filtre(b, 'hp', 420, .9); filtre(b, 'lp', 2900, 1.1); sature(b, 2.4); filtre(b, 'lp', 3600, .8); env(b, lig(0, 0, .02, 1, d - .07, 1, d - .03, 0)); return b; } },
    helico: { n: 1, niv: .42, prio: 8, ref: 45, rev: .12, dt: 0, duree: 6, *f() {
      const L = 2, B = 26, b = neuf(L + .4); for (let k = 0; k < B; k++) { const t = k * L / B, a = (k & 1 ? .86 : 1) * vari(1, .05); glisse(b, t, 118, 58, .016, .03, a, .004); salve(b, t + .002, .017, 420, .7, .9 * a, 'bp', .002); salve(b, t + .004, .007, 1500, .7, .38 * a, 'bp', .001); }
      const r = replier(b, L); yield;
      const s = boucler(filtre(blanc(L + .3), 'bp', 900, .4), .3), n = r.length; yield; for (let i = 0; i < n; i++) { if ((i & 16383) === 16383) yield; const t = i / SR, m = (t * B / L) % 1; r[i] += s[i] * .3 * (.45 + .55 * exp(-m * 3)) + .022 * sin(PI2 * 1480 * t) + .014 * sin(PI2 * 2215 * t) + .01 * sin(PI2 * 2962 * t); }
      return { boucle: niveler([r], .9) }; } },
    alerte: { n: 1, niv: .15, prio: 7, ref: 60, rev: .35, dt: .01, *f() { /* sirène municipale, au loin */
      const d = 6.4, b = neuf(d), f = lig(0, 130, 2.3, 415, 3.6, 425, 6.4, 170); let p = 0;
      for (let i = 0; i < b.length; i++) { const t = i / SR; if (i % 16000 === 15999) yield; p += f(t) * (1 + .002 * sin(t * 31)) / SR; if (p >= 1) p -= 1; const q = PI2 * p; b[i] = (sin(q) + .5 * sin(2 * q + .4) + .38 * sin(3 * q) + .2 * sin(4 * q + 1) + .14 * sin(5 * q)) * (.9 + .1 * sin(t * 13)); }
      yield; mele(b, filtre(blanc(d), 'bp', 700, .8), .1); filtre(b, 'lp', 1500, .6); return env(b, lig(0, 0, 1.2, .7, 2.4, 1, 3.8, .95, 6.3, 0)); } },
    clic: { n: 3, niv: .25, prio: 6, corps: 1, ref: 2, rev: 0, dt: .02, f() { const b = neuf(.07); salve(b, .0005, .0014, 2400, .9, 1); modes(b, .0005, [[1750, .006, .5], [2900, .004, .3]], .6); return b; } },
    lampe: { n: 3, niv: .5, prio: 6, corps: 1, ref: 2, rev: .03, dt: .03, f() { const b = neuf(.14); salve(b, .0005, .0012, 3000, .9, .5); modes(b, .0005, [[2100, .005, .4]], .5); const t = vari(.028, .1); salve(b, t, .0016, 3600, .8, 1); modes(b, t, [[2650, .009, .6], [4300, .006, .4], [900, .008, .5]], .8); return b; } },

    /* sons de décor, déclenchés par l'ambiance */
    _corbeau: { n: 4, niv: .25, prio: 1, ref: 22, rev: .7, dt: .05, *f() {
      const n = 2 + (u() * 3 | 0), b = neuf(n * .62 + .1), h = entre(400, 480); let t = .01;
      for (let k = 0; k < n; k++) { const d = entre(.26, .36); yield* gorge(b, t, { d, jit: .08, sub: .4, rug: .45, rugf: 75, drive: 2, f0: lig(0, h * .85, d * .3, h * 1.12, d, h * .8), voix: () => 1, air: () => .7, env: lig(0, 0, .03, 1, d * .6, .85, d, 0), F: [[lig(0, 950, d * .4, 1350, d, 1000), 6, 1], [1900, 7, .8], [3100, 7, .5], [4700, 6, .2]] }); t += d + entre(.16, .26); } return b; } },
    _chouette: { n: 3, niv: .14, prio: 1, ref: 26, rev: .9, dt: .04, *f() { /* hulotte */
      const b = neuf(5), h = entre(700, 800); const hou = function* (t0, d, tr) { let p = 0; const s = neuf(d), n = s.length;
        for (let i = 0; i < n; i++) { if ((i & 8191) === 8191) yield; const t = i / SR; p += PI2 * h * (1 + .05 * sin(Math.PI * t / d) - .04 * t / d) * (1 + (tr ? .012 * sin(t * 88) : 0)) / SR; s[i] = (sin(p) + .07 * sin(2 * p) + .03 * sin(3 * p) + .03 * b1()) * (tr ? .62 + .38 * sin(t * 88) : 1); } mele(b, env(s, lig(0, 0, d * .25, .8, d * .55, 1, d, 0)), 1, t0); };
      yield* hou(.02, .8); yield* hou(2.45, .16); yield* hou(2.85, 1.55, 1); return filtre(b, 'lp', 2600); } },
    _tole: { n: 3, niv: .4, prio: 1, ref: 18, rev: .9, dt: .08, *f() {
      const d = entre(1.1, 1.9), b = neuf(d + .5), f = entre(38, 75), x = entre(.3, .6); yield* grince(b, .02, d, lig(0, f, d * x, f * entre(1.6, 2.4), d, f * .8), [[vari(430, .1), 22, 1], [vari(790, .1), 28, .8], [vari(1260, .1), 26, .5], [vari(1980, .1), 20, .25]], .6, t => Math.pow(sin(Math.PI * t), .7)); if (u() < .6) modes(b, d, plaque(vari(240, .1), 6, .12, .4), .12); return b; } },
    _branche: { n: 3, niv: .4, prio: 1, ref: 12, rev: .6, dt: .08, f() { const b = neuf(.6); let t = .002; for (let i = 0; i < 5; i++) { const a = i === 1 ? 1 : entre(.15, .5); salve(b, t, .002, entre(1500, 3000), .8, 1.6 * a); modes(b, t, bois(entre(380, 620), .014), .6 * a); t += entre(.015, .11); } return b; } }
  };

  /* boucles stéréo du décor */
  const D = {
    *vent() {
      const l = []; for (let c = 0; c < 2; c++) {
        const b = neuf(9.5); let p0 = 0, p1 = 0, p2 = 0; for (let i = 0; i < b.length; i++) { const w = b1(); p0 = .99765 * p0 + w * .099; p1 = .963 * p1 + w * .2965; p2 = .57 * p2 + w * 1.0527; b[i] = p0 + p1 + p2 + w * .1848; if (i % 100000 === 99999) yield; }
        filtre(b, 'hp', 55, .6); yield; l.push(boucler(b, 1.5)); yield; }
      return niveler(l, .8); },
    *feuilles() {
      const l = []; for (let c = 0; c < 2; c++) {
        const b = blanc(8.2); let g = .5, z = .5; for (let i = 0; i < b.length; i++) { if (i % 3000 === 0) z = Math.pow(u(), 1.5) + .1; g += (z - g) * .0007; b[i] *= g; } yield;
        filtre(b, 'bp', 3600, .5); yield; for (let k = 0; k < 8; k++) { for (let i = 0; i < 40; i++) salve(b, entre(0, 8.1), entre(.001, .005), entre(2500, 7500), 1.4, .9 * Math.pow(u(), 3)); yield; }
        l.push(boucler(b, 1.2)); yield; }
      return niveler(l, .8); },
    *grillons() {
      const L = 6, l = [neuf(L + .3), neuf(L + .3)]; for (const [f, pan, a, per] of [[4180, .25, 1, .75], [4520, .8, .55, .6], [3890, .55, .3, 1]]) {
        for (let t = u() * .3; t < L - .2; t += per) { if (u() < .12) continue; const g = a * entre(.7, 1); for (let k = 0; k < 4; k++) { const o = Math.round((t + k * .034 + b1() * .001) * SR), n = .022 * SR | 0, w = PI2 * f / SR; for (let i = 0; i < n; i++) { const s = sin(w * i) * sin(Math.PI * i / n) * g; l[0][o + i] += s * (1 - pan); l[1][o + i] += s * pan; } } } yield; }
      return niveler(l.map(b => replier(b, L)), .8); },
    *tension() { /* grondement presque inaudible, sans mélodie */
      const l = []; for (let c = 0; c < 2; c++) { const b = blanc(9.5); filtre(b, 'bp', 74, 5); yield; const s = blanc(9.5); filtre(s, 'bp', 233, 14); env(s, t => .5 + .5 * sin(t * 1.3 + c)); mele(b, s, .5); yield; l.push(boucler(b, 1.5)); yield; }
      return niveler(l, .8); }
  };

  /* réponses impulsionnelles : vallée ouverte avec échos des façades et des coteaux / pièce nue */
  function* espace(type, sr) {
    const dehors = type === 'dehors', d = dehors ? 3.8 : .6, n = Math.ceil(d * sr), l = [];
    semer('espace' + type);
    const taps = [[.031, .5, .004, 5200], [.067, .42, .006, 4200], [.118, .4, .009, 3300], [.186, .34, .012, 2600], [.31, .3, .02, 1900], [.47, .26, .03, 1400], [.72, .19, .045, 1000], [1.08, .12, .07, 750]];
    for (let c = 0; c < 2; c++) {
      const b = new Float32Array(n); let e = 0, e2 = 0, m = 1, mz = 1;
      for (let i = 0; i < n; i++) {
        const t = i / sr; if (i % 60000 === 59999) yield;
        if (i % 2400 === 0) mz = dehors ? entre(.45, 1.35) : 1; m += (mz - m) * .0006;
        const a = dehors ? Math.min(1, t / .11) * (exp(-t / .3) * .8 + exp(-t / .7) * .3) * .16 * m : Math.min(1, t / .0015) * exp(-t / .075);
        const k = dehors ? .05 + .5 * exp(-t / .3) : .3 + .5 * exp(-t / .06);
        e += (b1() * a - e) * k; e2 += (e - e2) * Math.min(1, k * 1.6); b[i] = e2;
      }
      yield;
      if (dehors) for (const [t, a, w, f] of taps) { const p = new Float32Array(Math.ceil(w * 7 * sr)); for (let i = 0; i < p.length; i++) p[i] = b1() * a * exp(-i / (w * sr)) * Math.min(1, i / (w * .15 * sr)); filtre(p, 'lp', f, .7, sr); const o = Math.round((t * (1 + (c ? .06 : -.02)) + u() * .004) * sr); for (let i = 0; i < p.length && o + i < n; i++) b[o + i] += p[i]; }
      else for (let i = 0; i < 9; i++) b[Math.round(entre(.002, .035) * sr)] += entre(.4, .9) * (u() < .5 ? -1 : 1);
      filtre(b, 'hp', dehors ? 60 : 90, .7, sr); for (let i = 0; i < n * .1; i++) b[n - 1 - i] *= i / (n * .1);
      let s = 0; for (let i = 0; i < n; i++) s += b[i] * b[i]; s = 1 / Math.sqrt(s); for (let i = 0; i < n; i++) b[i] *= s; /* énergie unité */
      l.push(b); yield;
    }
    return l;
  }

  /* ───────────── Fabrication progressive ───────────── */
  const banque = {}, decor = {}, IR = {};   /* nom → [Float32Array…] ; nom → [g, d] ; 'type@sr' → [g, d] */
  let file = [], stat = { ms: 0, max: 0, pire: '', lents: [], etapes: 0, debut: 0, fin: 0 };
  const attente = {};
  function* fabriquer(nom, v) {
    semer(nom + '#' + v); /* la graine suit la recette : résultats identiques partout */
    let r = R[nom].f(v);
    if (r && r.next) { let k; for (;;) { k = r.next(); if (k.done) break; const g = graine; yield; graine = g; } r = k.value; }
    (banque[nom] = banque[nom] || [])[v] = r.boucle ? r.boucle[0] : fini(r);
  }
  function* fabriquerDecor(nom) { semer(nom); const r = D[nom](); let k; for (;;) { k = r.next(); if (k.done) break; const g = graine; yield; graine = g; } decor[nom] = k.value; }
  function* fabriquerIR(type, sr) { const c = type + '@' + sr; if (IR[c]) return; const r = espace(type, sr); let k; for (;;) { k = r.next(); if (k.done) break; const g = graine; yield; graine = g; } IR[c] = k.value; }

  const ORDRE = ['clic', 'pas_herbe', 'pas_dur', 'pas_bois', 'hache_vent', 'tir_pistolet', '@dedans', '@dehors', '+vent', '+feuilles', 'zombie_grogne', 'zombie_alerte', 'zombie_attaque', 'tir_fusil', 'tir_pompe', 'degat', 'ramasser', 'sac_ouvre', 'saut', 'chute', 'hache_chair', 'hache_dur', 'lampe', 'vide'];
  function preparerFile(sr) {
    const noms = ORDRE.concat(Object.keys(R).filter(n => !ORDRE.includes(n)), ['+grillons', '+tension']); file = [];
    for (const n of noms) {
      if (n[0] === '@') file.push({ nom: n, g: fabriquerIR(n.slice(1), sr), fin: () => { if (G) poserIR(G); } });
      else if (n[0] === '+') file.push({ nom: n, g: fabriquerDecor(n.slice(1)) });
      else for (let v = 0; v < R[n].n; v++) file.push({ nom: n, g: fabriquer(n, v) });
    }
  }
  function tranche(budget) { /* avance la file pendant `budget` ms ; faux quand tout est prêt */
    const t0 = performance.now();
    while (file.length) {
      const e = file[0], a = performance.now(), k = e.g.next(), z = performance.now();
      stat.etapes++; if (z - a > 15) stat.lents.push(e.nom + ' ' + Math.round(z - a)); stat.ms += z - a; if (z - a > stat.max) { stat.max = z - a; stat.pire = e.nom; }
      if (k.done) { file.shift(); if (e.fin) e.fin(); }
      if (z - t0 > budget) break;
    }
    if (!file.length && !stat.fin) stat.fin = performance.now();
    return file.length > 0;
  }
  let canal = null;
  function planifier() {
    if (document.hidden) { if (!canal) { canal = new MessageChannel(); canal.port1.onmessage = tourner; } canal.port2.postMessage(0); } /* les minuteries sont bridées en arrière-plan */
    else setTimeout(tourner, 4);
  }
  function tourner() { if (tranche(7)) planifier(); }
  function urgence(nom) { /* demandé avant d'être prêt : passe devant */
    if (attente[nom] || !file.length) return; attente[nom] = 1;
    const tete = file.slice(0, 1), reste = file.slice(1); file = tete.concat(reste.filter(e => e.nom === nom), reste.filter(e => e.nom !== nom));
  }

  /* ───────────── 3. Graphe ───────────── */
  const MAX_VOIX = 32;
  let G = null, ctx = null, vol = 1;
  function param(p, v, tau, t) { p.setTargetAtTime(v, t, tau); }
  function construire(c, avecClip = true) {
    const g = { c, voix: [], x: 0, y: 0, z: 0, tampons: {}, boucles: {}, dedans: 0, hrtf: 0, recents: {}, dernier: {}, decor: null };
    const gain = v => { const n = c.createGain(); n.gain.value = v; return n; };
    const biq = (type, f, q = .5) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
    g.gain = gain; g.biq = biq;
    g.sortie = gain(vol * vol);
    /* limiteur : compression rapide puis écrêtage doux, dont la sortie ne peut pas dépasser 0,97 */
    g.comp = c.createDynamicsCompressor(); const k = g.comp; k.threshold.value = -10; k.knee.value = 8; k.ratio.value = 9; k.attack.value = .0015; k.release.value = .16;
    const post = gain(.85), clip = c.createWaveShaper(), N = 2049, courbe = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = (i / (N - 1) * 2 - 1), a = Math.abs(x); courbe[i] = Math.sign(x) * (a < .6 ? a : .6 + .37 * tanh((a - .6) / .37)); }
    clip.curve = courbe; k.connect(post); if (avecClip) { post.connect(clip); clip.connect(g.sortie); } else post.connect(g.sortie);
    g.sortie.connect(c.destination);
    g.etouffe = biq('lowpass', 20000); g.etouffe.connect(k);
    g.monde = gain(1); g.monde.connect(g.etouffe);
    g.corps = gain(1); g.corps.connect(k);
    g.ambiF = biq('lowpass', 18000); g.ambi = gain(1); g.ambi.connect(g.ambiF); g.murs = gain(1); g.ambiF.connect(g.murs); g.murs.connect(g.etouffe);
    /* réverbérations : un seul départ, réparti entre dehors et dedans */
    g.envoi = gain(1); g.envoi.channelCount = 1; g.envoi.channelCountMode = 'explicit';
    g.vDehors = gain(1); g.vDedans = gain(0); g.revDehors = c.createConvolver(); g.revDedans = c.createConvolver();
    g.revDehors.normalize = g.revDedans.normalize = false;
    g.envoi.connect(g.vDehors); g.envoi.connect(g.vDedans); g.vDehors.connect(g.revDehors); g.vDedans.connect(g.revDedans); g.revDehors.connect(g.etouffe); g.revDedans.connect(g.etouffe);
    poserIR(g); return g;
  }
  function versAudio(c, l, sr) { const a = c.createBuffer(l.length, l[0].length, sr); l.forEach((b, i) => a.getChannelData(i).set(b)); return a; }
  function poserIR(g) {
    const sr = g.c.sampleRate; for (const [t, n] of [['dehors', g.revDehors], ['dedans', g.revDedans]]) { const l = IR[t + '@' + sr]; if (l && !n.buffer) n.buffer = versAudio(g.c, l, sr); }
  }
  function tampon(g, nom, v) { const c = nom + v; return g.tampons[c] || (g.tampons[c] = versAudio(g.c, [banque[nom][v]], SR)); }

  function arreter(g, v, tau = .012) {
    const i = g.voix.indexOf(v); if (i >= 0) g.voix.splice(i, 1);
    const t = g.c.currentTime; v.gain.gain.cancelScheduledValues(t); v.gain.gain.setTargetAtTime(0, t, tau); try { v.src.stop(t + tau * 6); } catch (e) { /* déjà finie */ }
  }
  const nombre = (x, d) => typeof x === 'number' && isFinite(x) ? x : d;

  function lancer(g, nom, o, enBoucle) {
    const r = R[nom], c = g.c, t = c.currentTime, l = banque[nom]; if (!r) return null;
    if (!l || !l[0]) { urgence(nom); return null; }
    let niv = r.niv * Math.max(0, nombre(o.vol, 1)), d = 0;
    const espace3d = typeof o.x === 'number' && isFinite(o.x) && isFinite(nombre(o.z, 0)), px = o.x, py = nombre(o.y, g.y), pz = nombre(o.z, 0);
    if (espace3d) d = Math.hypot(px - g.x, py - g.y, pz - g.z);
    const place = espace3d && (d > .7 || enBoucle), att = place ? r.ref / Math.max(r.ref, d) : 1, audible = niv * att;
    if (audible < .003 && !enBoucle) return null;
    /* rafale du même son dans la même image (plombs) : au-delà de quatre, inutile */
    const rec = g.recents[nom] || (g.recents[nom] = { t: -1, n: 0 }); if (t - rec.t > .03) { rec.t = t; rec.n = 0; }
    if (!enBoucle) { if (++rec.n > 4) return null; niv /= Math.sqrt(rec.n); }
    const score = r.prio + Math.min(1, audible) * 3;
    if (g.voix.length >= MAX_VOIX) { let m = null; for (const v of g.voix) if (!v.boucle && (!m || v.score < m.score || (v.score === m.score && v.t < m.t))) m = v; if (!m || m.score > score) return null; arreter(g, m); }
    let pret = 0; for (let i = 0; i < l.length; i++) if (l[i]) pret = i + 1; else break;
    let v = Math.random() * pret | 0; if (pret > 1 && v === g.dernier[nom]) v = (v + 1) % pret; g.dernier[nom] = v;
    const src = c.createBufferSource(), gain = g.gain(niv), noeuds = [src, gain], dt = r.dt === undefined ? .04 : r.dt, voix = { nom, src, gain, score, t, boucle: !!enBoucle, noeuds, r };
    src.buffer = tampon(g, nom, v); const ton = nombre(o.ton, 1); src.playbackRate.value = serre((ton > 0 ? ton : 1) * (1 + (Math.random() * 2 - 1) * dt), .25, 4);
    src.connect(gain); let bout = gain;
    if (place) {
      const f = voix.air = g.biq('lowpass', serre(20000 / (1 + d / 22), 500, 20000)), p = voix.pan = c.createPanner(); g.hrtf = 0; for (const w of g.voix) if (w.pan && w.pan.panningModel === 'HRTF') g.hrtf++;
      p.panningModel = d < 18 && g.hrtf < 10 && !enBoucle ? 'HRTF' : 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = r.ref; p.rolloffFactor = 1; p.maxDistance = 10000;
      situer(p, px, py, pz); gain.connect(f); f.connect(p); p.connect(g.monde); noeuds.push(f, p); bout = f;
    } else gain.connect(r.corps ? g.corps : g.monde);
    if (r.rev > 0) { const e = voix.rev = g.gain(r.rev * Math.pow(att, .72)); bout.connect(e); e.connect(g.envoi); noeuds.push(e); } /* la réverbération porte plus loin que le son direct */
    const quand = place && d > 15 && !enBoucle ? t + d / 340 : t;
    if (enBoucle) { src.loop = true; gain.gain.value = 0; param(gain.gain, niv, .25, t); src.start(t, Math.random() * src.buffer.duration); }
    else if (r.duree) { src.loop = true; gain.gain.setValueAtTime(0, quand); gain.gain.linearRampToValueAtTime(niv, quand + 1); gain.gain.setValueAtTime(niv, quand + r.duree - 2); gain.gain.linearRampToValueAtTime(0, quand + r.duree); src.start(quand); src.stop(quand + r.duree); }
    else src.start(quand);
    src.onended = () => { for (const n of noeuds) n.disconnect(); src.onended = null; const i = g.voix.indexOf(voix); if (i >= 0) g.voix.splice(i, 1); };
    g.voix.push(voix);
    if (r.prio === 9 && !r.corps && audible > .4 && g.decor) { const a = g.ambi.gain; a.cancelScheduledValues(t); a.setTargetAtTime(.3, t, .01); a.setTargetAtTime(1, t + .25, .9); } /* l'oreille se ferme un instant */
    return voix;
  }
  function situer(p, x, y, z) { if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); }

  /* ───────────── 4. Ambiance continue ───────────── */
  const A = { t: 0, prochain: 0, cri: 14, bruitage: 22, coeur: 0, tens: 0 };
  function poserDecor(g) {
    const c = g.c, src = (nom, sorties) => { const s = c.createBufferSource(); s.buffer = versAudio(c, decor[nom], SR); s.loop = true; for (const n of sorties) s.connect(n); s.start(0, Math.random() * 5); return s; };
    const d = g.decor = { grave: g.biq('lowpass', 320, .4), siffle: g.biq('bandpass', 560, 2.2), gGrave: g.gain(0), gSiffle: g.gain(0), gFeuilles: g.gain(0), gGrillons: g.gain(0), gTension: g.gain(0) };
    d.grave.connect(d.gGrave); d.siffle.connect(d.gSiffle); for (const n of [d.gGrave, d.gSiffle, d.gFeuilles, d.gGrillons]) n.connect(g.ambi); d.gTension.connect(g.etouffe);
    d.sources = [src('vent', [d.grave, d.siffle]), src('feuilles', [d.gFeuilles]), src('grillons', [d.gGrillons]), src('tension', [d.gTension])];
  }
  function rafale(t) { const r = .5 + .27 * sin(t * .19 + 1.8 * sin(t * .071)) + .16 * sin(t * .53 + 1.3) + .09 * sin(t * 1.37); return Math.pow(serre(r, 0, 1), 1.7); }
  function reglerDecor(g, e, immediat) {
    const t = g.c.currentTime, d = g.decor, r = rafale(A.t), re = rafale(A.t - .7), ta = immediat ? .001 : .35, n = e.nuit, i = e.dedans;
    if (d) {
      param(d.gGrave.gain, (.048 + .15 * r) * (1 - .25 * n), ta, t); param(d.grave.frequency, 230 + 620 * r, ta, t);
      param(d.gSiffle.gain, .1 * r * r, ta, t); param(d.siffle.frequency, 470 + 430 * r, ta, t);
      param(d.gFeuilles.gain, (.011 + .08 * re) * (1 - .3 * n), ta, t);
      param(d.gGrillons.gain, .035 * Math.pow(n, 1.5) * (1 - .6 * r), ta, t);
      param(d.gTension.gain, .032 * A.tens, immediat ? .001 : 1.8, t);
    }
    param(g.ambiF.frequency, i ? 420 : 18000, immediat ? .001 : .25, t);
    param(g.murs.gain, i ? .4 : 1, immediat ? .001 : .25, t);
    param(g.vDehors.gain, i ? .012 : 1, immediat ? .001 : .15, t); param(g.vDedans.gain, i ? 1.8 : 0, immediat ? .001 : .15, t);
    const k = serre((30 - e.vie) / 30, 0, 1); param(g.etouffe.frequency, 20000 * Math.pow(.04, Math.pow(k, .7)), immediat ? .001 : .4, t);
  }

  /* ───────────── 5. API ───────────── */
  const etat = { nuit: 0, dedans: false, vie: 100, proches: 0 }, voulues = {};
  const actif = () => ctx && ctx.state === 'running';
  function autour(nom, dmin, dmax, h, v) { const a = Math.random() * PI2, d = dmin + Math.random() * (dmax - dmin); lancer(G, nom, { x: G.x + Math.cos(a) * d, y: G.y + h, z: G.z + sin(a) * d, vol: v }); }

  return {
    demarrer() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try { ctx = new AC({ latencyHint: 'interactive' }); G = construire(ctx); } catch (e) { ctx = null; G = null; return; }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      stat.debut = performance.now(); preparerFile(ctx.sampleRate); planifier();
    },
    volume(v) { vol = serre(nombre(v, 1), 0, 1); if (G) param(G.sortie.gain, vol * vol, .03, ctx.currentTime); }, /* courbe perceptive */
    ecoute(cam) {
      if (!G || !cam || !cam.matrixWorld) return;
      const m = cam.matrixWorld.elements, l = ctx.listener; if (!isFinite(m[12] + m[13] + m[14] + m[8] + m[4])) return;
      G.x = m[12]; G.y = m[13]; G.z = m[14];
      if (l.positionX) { l.positionX.value = m[12]; l.positionY.value = m[13]; l.positionZ.value = m[14]; l.forwardX.value = -m[8]; l.forwardY.value = -m[9]; l.forwardZ.value = -m[10]; l.upX.value = m[4]; l.upY.value = m[5]; l.upZ.value = m[6]; }
      else { l.setPosition(m[12], m[13], m[14]); l.setOrientation(-m[8], -m[9], -m[10], m[4], m[5], m[6]); }
    },
    jouer(nom, o) { if (actif() && typeof nom === 'string' && Object.prototype.hasOwnProperty.call(R, nom)) lancer(G, nom, o || {}, false); },
    /* boucle continue ; peut être rappelée à chaque image pour changer vol, x, y, z */
    boucle(nom, marche, o) {
      if (typeof nom !== 'string' || !Object.prototype.hasOwnProperty.call(R, nom)) return;
      if (!marche) { delete voulues[nom]; const v = G && G.boucles[nom]; if (v) { delete G.boucles[nom]; arreter(G, v, .2); } return; }
      o = o || {}; voulues[nom] = o; if (!actif()) return;
      let v = G.boucles[nom];
      if (!v) { v = lancer(G, nom, o, true); if (v) { G.boucles[nom] = v; v.dvol = nombre(o.vol, 1); } return; }
      const t = ctx.currentTime, n = Math.max(0, nombre(o.vol, 1)); if (t - (v.maj || 0) < .06) return; v.maj = t; /* au plus 16 réglages par seconde */
      if (Math.abs(n - v.dvol) > .002) { v.dvol = n; param(v.gain.gain, v.r.niv * n, .08, t); }
      if (v.pan && nombre(o.x, null) !== null) { const y = nombre(o.y, G.y), z = nombre(o.z, 0), d = Math.hypot(o.x - G.x, y - G.y, z - G.z); situer(v.pan, o.x, y, z); param(v.air.frequency, serre(20000 / (1 + d / 22), 500, 20000), .1, t); if (v.rev) param(v.rev.gain, v.r.rev * Math.pow(v.r.ref / Math.max(v.r.ref, d), .72), .1, t); }
    },
    maj(dt, e) {
      if (!actif()) return; e = e || {}; dt = serre(nombre(dt, 0), 0, .25);
      etat.nuit = serre(nombre(e.nuit, 0), 0, 1); etat.dedans = !!e.interieur; etat.vie = nombre(e.vie, 100); etat.proches = Math.max(0, nombre(+e.zombiesProches, 0));
      A.t += dt; A.tens += (Math.min(1, etat.proches / 6 + (etat.proches > 0 ? .25 : 0)) - A.tens) * Math.min(1, dt * .5);
      if (!G.decor && decor.vent && decor.feuilles && decor.grillons && decor.tension) { poserDecor(G); }
      if ((A.prochain -= dt) <= 0) { A.prochain = .1; reglerDecor(G, etat, false); for (const n in voulues) if (!G.boucles[n]) this.boucle(n, true, voulues[n]); }
      const f = etat.dedans ? .4 : 1;
      if ((A.cri -= dt) <= 0) { if (etat.nuit > .6) { autour('_chouette', 45, 110, 9, f); A.cri = 28 + Math.random() * 60; } else if (etat.nuit < .35) { autour('_corbeau', 35, 120, 16, f); A.cri = 22 + Math.random() * 50; } else A.cri = 8; }
      if ((A.bruitage -= dt) <= 0) { autour(Math.random() < .6 ? '_tole' : '_branche', 30, 75, 2, f * (.6 + .6 * rafale(A.t))); A.bruitage = 26 + Math.random() * 55; }
      if (etat.vie < 30 && etat.vie > 0) { if ((A.coeur -= dt) <= 0) { const k = (30 - etat.vie) / 30; lancer(G, 'coeur', { vol: .35 + .65 * k }, false); A.coeur = 60 / (72 + 56 * k); } } else A.coeur = 0;
    },

    /* pour test/sons.html uniquement */
    _test: { SR, R, D, banque, decor, IR, stat, construire, lancer, poserDecor, reglerDecor, A, rafale, fabriquerIR, reste: () => file.length, etat: () => ({ ctx: ctx && ctx.state, sr: ctx && ctx.sampleRate, voix: G ? G.voix.length : 0, boucles: G ? Object.keys(G.boucles) : [], decor: !!(G && G.decor), t: ctx && ctx.currentTime }) }
  };
})();
