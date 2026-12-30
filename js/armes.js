'use strict';
/* Armes en vue première personne.
   Repère d'une arme : origine à la détente, canon vers -z, haut +y, droite +x.
   Les profils sont écrits en [a, y] où a = distance vers l'avant (a = -z).
   1. atelier de géométrie  2. modèles  3. mains  4. animations  5. balistique */

const Armes = (() => {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const DEG = Math.PI / 180;

  /* ================= 1. ATELIER ================= */

  /* profil fermé ; un 3e nombre arrondit le coin */
  function profil(pts, Classe = THREE.Shape) {
    const s = new Classe(), n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      if (!p[2]) { i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]); continue; }
      const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), r = Math.min(p[2], la * .49, lb * .49);
      const x0 = p[0] + (a[0] - p[0]) / la * r, y0 = p[1] + (a[1] - p[1]) / la * r, x1 = p[0] + (b[0] - p[0]) / lb * r, y1 = p[1] + (b[1] - p[1]) / lb * r;
      i ? s.lineTo(x0, y0) : s.moveTo(x0, y0); s.quadraticCurveTo(p[0], p[1], x1, y1);
    }
    s.closePath(); return s;
  }
  /* bande d'épaisseur e le long d'une ligne brisée (pontet, détente) */
  function ruban(pts, e) {
    const c = new THREE.SplineCurve(pts.map(p => new THREE.Vector2(p[0], p[1]))), n = pts.length * 5, g = [], d = [];
    for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPoint(t), q = c.getTangent(t), k = e / 2; g.push([p.x - q.y * k, p.y + q.x * k]); d.push([p.x + q.y * k, p.y - q.x * k]); }
    return g.concat(d.reverse());
  }
  function extruder(pts, ep, { bis = .0012, seg = 2, trous = [], courbe = 5 } = {}) {
    const s = Array.isArray(pts) ? profil(pts) : pts;
    for (const t of trous) s.holes.push(profil(t, THREE.Path));
    bis = Math.min(bis, ep * .49);
    const g = new THREE.ExtrudeBufferGeometry(s, { depth: ep - 2 * bis, bevelEnabled: bis > 0, bevelThickness: bis, bevelSize: bis, bevelOffset: -bis, bevelSegments: seg, curveSegments: courbe });
    g.translate(0, 0, -(ep / 2 - bis));
    const n = g.attributes.normal, us = new Float32Array(n.count);
    for (let i = 0; i < n.count; i++) { const z = Math.abs(n.getZ(i)); us[i] = z > .06 && z < .97 ? 1 : 0; }
    g.setAttribute('us', new THREE.BufferAttribute(us, 1)); return g;
  }
  const COTE = new THREE.Matrix4().makeBasis(V3(0, 0, -1), V3(0, 1, 0), V3(1, 0, 0));
  /* profil vu de côté, épaisseur ep en x */
  const extr = (pts, ep, o = {}) => extruder(pts, ep, o).applyMatrix4(COTE).translate(o.x || 0, 0, 0);
  /* section (x, y) tirée le long du canon de a0 à a1 */
  const section = (pts, a0, a1, o = {}) => extruder(pts, a1 - a0, o).translate(0, 0, -(a0 + a1) / 2);
  /* pavé biseauté */
  const pave = (a0, a1, y0, y1, ep, o = {}) => extr([[a0, y0], [a1, y0], [a1, y1], [a0, y1]], ep, o);
  /* pièce tournée autour d'un axe parallèle au canon : points [a, r, usure?], a croissant */
  function tour(pts, y = 0, x = 0, n = 28) {
    const g = new THREE.LatheBufferGeometry(pts.map(p => new THREE.Vector2(p[1], p[0])), n), us = new Float32Array(g.attributes.position.count), m = pts.length;
    for (let i = 0; i < us.length; i++) us[i] = pts[i % m][2] || 0;
    g.setAttribute('us', new THREE.BufferAttribute(us, 1));
    return g.rotateX(-Math.PI / 2).translate(x, y, 0);
  }
  /* cylindre à arêtes cassées, creux si ri */
  function tube(r, a0, a1, y = 0, x = 0, { ri = 0, ch = .0007, n = 28 } = {}) {
    const p = [[a0, 0], [a0, r - ch, .5], [a0 + ch, r, .5], [a0 + ch * 2, r], [a1 - ch * 2, r], [a1 - ch, r, .6], [a1, r - ch, .6]];
    if (ri) p.push([a1, ri, .4], [a1 - .03, ri], [a1 - .03, 0]); else p.push([a1, 0]);
    return tour(p, y, x, n);
  }
  const travers = (r, a, y, x0, x1, o) => tube(r, x0, x1, 0, 0, Object.assign({ n: 16 }, o)).rotateY(-Math.PI / 2).translate(0, y, -a);
  const montant = (r, a, y0, y1, x = 0, o) => tube(r, y0, y1, 0, 0, Object.assign({ n: 14 }, o)).rotateX(Math.PI / 2).translate(x, 0, -a);
  function deforme(g, f) { const p = g.attributes.position, v = V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); } return g; }

  /* normales lissées sous un angle de pli, pondérées par l'aire : les biseaux accrochent la lumière */
  function lisserNormales(pos, angle) {
    const nt = pos.length / 9, F = new Float32Array(nt * 3), cle = new Map(), N = new Float32Array(pos.length), c = Math.cos(angle * DEG), k = i => `${Math.round(pos[i] * 2e4)},${Math.round(pos[i + 1] * 2e4)},${Math.round(pos[i + 2] * 2e4)}`;
    for (let t = 0; t < nt; t++) {
      const o = t * 9, ax = pos[o + 3] - pos[o], ay = pos[o + 4] - pos[o + 1], az = pos[o + 5] - pos[o + 2], bx = pos[o + 6] - pos[o], by = pos[o + 7] - pos[o + 1], bz = pos[o + 8] - pos[o + 2];
      F[t * 3] = ay * bz - az * by; F[t * 3 + 1] = az * bx - ax * bz; F[t * 3 + 2] = ax * by - ay * bx;
      for (let s = 0; s < 3; s++) { const q = k(o + s * 3); let l = cle.get(q); if (!l) cle.set(q, l = []); l.push(t); }
    }
    for (let t = 0; t < nt; t++) {
      const fx = F[t * 3], fy = F[t * 3 + 1], fz = F[t * 3 + 2], fl = Math.hypot(fx, fy, fz) || 1e-20;
      for (let s = 0; s < 3; s++) {
        let x = 0, y = 0, z = 0;
        for (const u of cle.get(k(t * 9 + s * 3))) { const gx = F[u * 3], gy = F[u * 3 + 1], gz = F[u * 3 + 2], gl = Math.hypot(gx, gy, gz) || 1e-20; if ((fx * gx + fy * gy + fz * gz) / (fl * gl) > c) { x += gx; y += gy; z += gz; } }
        const l = Math.hypot(x, y, z) || 1; N[t * 9 + s * 3] = x / l; N[t * 9 + s * 3 + 1] = y / l; N[t * 9 + s * 3 + 2] = z / l;
      }
    }
    return N;
  }

  const MA = {}; /* matériaux de la vue première personne */
  let MS = null; /* copies pour les objets posés au sol (autre éclairage, autre scène) */

  /* rassemble des pièces en un maillage par matériau */
  class Lot {
    constructor() { this.m = {}; }
    /* c : teinte linéaire (nombre ou [r,g,b]) ; us : usure des arêtes 0..1 ; ombre(v) facultatif */
    met(mat, g, { c = 1, us = .6, pli = 38, ombre, fil } = {}) {
      if (g.index) g = g.toNonIndexed();
      const p = g.attributes.position.array, n = lisserNormales(p, pli), u = g.attributes.us ? g.attributes.us.array : null, nb = p.length / 3;
      const l = this.m[mat] = this.m[mat] || { p: [], n: [], c: [], t: [] }, ech = (MA[mat] && MA[mat].userData.ech) || .1, t3 = typeof c === 'number' ? [c, c, c] : c, v = V3();
      for (let i = 0; i < nb; i += 3) {
        const o = i * 3, ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2], bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2];
        const nx = Math.abs(ay * bz - az * by), ny = Math.abs(az * bx - ax * bz), nz = Math.abs(ax * by - ay * bx);
        for (let s = 0; s < 3; s++) {
          const q = o + s * 3, x = p[q], y = p[q + 1], z = p[q + 2], k = ombre ? ombre(v.set(x, y, z)) : 1;
          l.p.push(x, y, z); l.n.push(n[q], n[q + 1], n[q + 2]);
          if (fil) l.t.push(y / ech, (nx >= nz ? z : x) / ech); else if (nx >= ny && nx >= nz) l.t.push(z / ech, y / ech); else if (ny >= nz) l.t.push(z / ech, x / ech); else l.t.push(x / ech, y / ech);
          const w = u && MA[mat] && MA[mat].userData.usure ? u[i + s] * us : 0; l.c.push(Math.min(t3[0] * k, 1) + w, Math.min(t3[1] * k, 1), Math.min(t3[2] * k, 1));
        }
      }
      return this;
    }
    fin(nom) {
      const g = new THREE.Group(); g.name = nom || '';
      for (const k in this.m) {
        const l = this.m[k], b = new THREE.BufferGeometry();
        b.setAttribute('position', new THREE.Float32BufferAttribute(l.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(l.n, 3));
        b.setAttribute('color', new THREE.Float32BufferAttribute(l.c, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(l.t, 2));
        const m = new THREE.Mesh(b, MA[k]); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = k; g.add(m);
      }
      return g;
    }
  }

  /* l'usure est codée par un rouge de sommet > 1 : on la ronge avec le grain de la texture */
  function usable(m, hexUsure, rugUsure, metalUsure) {
    const c = C(hexUsure), t = `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;
    m.onBeforeCompile = s => {
      s.fragmentShader = s.fragmentShader
        .replace('#include <color_fragment>', `float usA = clamp(max(vColor.r, max(vColor.g, vColor.b)) - 1., 0., 1.);
${m.map ? 'float usG = texture2D(map, vUv * 2.7 + .31).g * 1.3 + texture2D(map, vUv * .83).g * 1.3;' : 'float usG = .6;'}
float usM = .8 * smoothstep(.62, 1.02, usA + (usG - .62) * 1.5) * step(.001, usA);
diffuseColor.rgb *= min(vColor, vec3(1.)); diffuseColor.rgb = mix(diffuseColor.rgb, ${t}, usM);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, ${rugUsure.toFixed(3)}, usM);`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, ${metalUsure.toFixed(3)}, usM);`);
    };
    const cle = 'armes_us_' + t + rugUsure + metalUsure + !!m.map; m.customProgramCacheKey = () => cle; m.userData.usure = [hexUsure, rugUsure, metalUsure]; return m;
  }

  function creerMateriaux() {
    for (const [n, o] of RECETTES) if (['acier', 'polymere', 'noyer'].includes(n) && !MAT[n]) matiere(n, o);
    const fait = (n, o) => MAT[n] || matiere(n, o);
    /* acier bronzé : presque noir, tacheté, fines rayures */
    fait('armes_bronze', { n: 512, ech: .16, bosse: .05, metal: .9, f(u, v, o) {
      const t = fbm(u * 9, v * 9, 5, 9, 401), g = bruit(u * 256, v * 256, 256, 402), r = Math.pow(bruit(u * 7 + v * 3, v * 120 + u * 9, 0, 403), 9), ro = lisse(.68, .84, fbm(u * 13, v * 13, 4, 13, 404));
      const s = .215 + t * .1 + g * .03 + r * .2; o[0] = mix(s, .27, ro * .5); o[1] = mix(s * 1.01, .205, ro * .5); o[2] = mix(s * 1.05, .165, ro * .5); o[3] = g * .5 + t * .5 - r * .3; o[4] = .34 + t * .22 + g * .06 + ro * .3 - r * .12; } });
    /* acier poli usé : culasse, tranchant */
    fait('armes_poli', { n: 256, ech: .12, bosse: .08, metal: .95, f(u, v, o) {
      const g = fbm(u * 4, v * 110, 3, 0, 411), t = fbm(u * 6, v * 6, 4, 6, 412), s = .6 + g * .16 - lisse(.55, .8, t) * .22; o[0] = s; o[1] = s * .99; o[2] = s * .965; o[3] = g; o[4] = .27 + g * .16 + t * .14; } });
    /* cuir de travail, grain fin et plis */
    fait('armes_cuir', { n: 512, ech: .055, bosse: .3, env: .5, f(u, v, o) {
      const c = cellules(u * 46, v * 46, 46, 421), gr = lisse(0, .35, c[0]), t = fbm(u * 5, v * 5, 5, 5, 422), pl = 1 - Math.abs(fbm(u * 11, v * 11, 4, 11, 423) - .5) * 2, sale = lisse(.5, .75, fbm(u * 3 + .4, v * 3, 4, 3, 424));
      const s = (.62 + t * .42 + gr * .1 - lisse(.9, 1, pl) * .16) * (1 - sale * .3); o[0] = .40 * s; o[1] = .315 * s; o[2] = .235 * s; o[3] = gr * .42 + t * .5 - lisse(.88, 1, pl) * .55; o[4] = .62 + (1 - gr) * .15 + sale * .15; } });
    /* toile de manche : armure visible, délavée */
    fait('armes_manche', { n: 512, ech: .10, bosse: .42, env: .45, f(u, v, o) {
      const x = u * 72, y = v * 72, a = Math.abs(Math.sin(x * Math.PI)), b = Math.abs(Math.sin(y * Math.PI)), dessus = (Math.floor(x) + Math.floor(y)) & 1, fil = dessus ? a : b, r = alea2(Math.floor(x), Math.floor(y), 431);
      const t = fbm(u * 4, v * 4, 5, 4, 432), sale = lisse(.5, .72, fbm(u * 3, v * 3 + .3, 4, 3, 433)), s = (.52 + fil * .3 + r * .1) * (.72 + t * .5) * (1 - sale * .28);
      o[0] = .42 * s; o[1] = .41 * s; o[2] = .29 * s; o[3] = fil * .8 + t * .6; o[4] = .94; } });
    /* frêne du manche de hache */
    fait('armes_frene', { n: 512, ech: .2, bosse: .16, f(u, v, o) {
      const w = fbm(u * 3, v * 5, 3, 0, 441), g = fbm(u * 5, v * 90 + w * 6, 3, 0, 442), an = Math.pow(Math.sin((v * 9 + w * 1.6) * 6.283) * .5 + .5, 3), sale = lisse(.42, .75, fbm(u * 4, v * 4, 5, 4, 443));
      const s = (.68 + g * .42 - an * .2) * (1 - sale * .42); o[0] = .74 * s; o[1] = .54 * s; o[2] = .33 * s; o[3] = g; o[4] = .5 + g * .2 + sale * .15; } });
    /* peinture rouge écaillée */
    fait('armes_rouge', { n: 512, ech: .16, bosse: .22, metal: .35, f(u, v, o) {
      const a = fbm(u * 8, v * 8, 5, 8, 451), e = lisse(.6, .625, a), g = bruit(u * 200, v * 200, 200, 452), d = fbm(u * 4, v * 4, 4, 4, 453), s = .68 + d * .4;
      o[0] = mix(.52 * s, .3 + g * .1, e); o[1] = mix(.065 * s, .25 + g * .08, e); o[2] = mix(.05 * s, .22 + g * .08, e); o[3] = (1 - e) * .5 + g * .1; o[4] = mix(.36 + d * .25, .6, e); } });

    const clone = (nom, src, plus, u) => { const m = src.clone(); m.userData = { ech: src.userData.ech }; m.name = nom; Object.assign(m, plus); if (u) usable(m, ...u); MA[nom] = m; };
    clone('acier', MAT.armes_bronze, { envMapIntensity: 1.25 }, [0x74726c, .36, .95]);
    clone('gris', MAT.acier, { envMapIntensity: 1.3, normalScale: new THREE.Vector2(.4, .4) }, [0x7c7a74, .35, .95]);
    clone('poli', MAT.armes_poli, { envMapIntensity: 1.1 });
    clone('poly', MAT.polymere, { envMapIntensity: .9, normalScale: new THREE.Vector2(.22, .22) }, [0x4a4a4a, .5, 0]);
    clone('noyer', MAT.noyer, { envMapIntensity: .8, roughness: .8, color: new THREE.Color(.36, .58, .82), normalScale: new THREE.Vector2(.45, .45) }, [0xa87b50, .7, 0]);
    clone('frene', MAT.armes_frene, { envMapIntensity: .7, color: new THREE.Color(.62, .58, .52) }, [0xc29a68, .7, 0]);
    clone('rouge', MAT.armes_rouge, { envMapIntensity: 1 }, [0x8d8a86, .4, .9]);
    clone('cuir', MAT.armes_cuir, { skinning: true, normalScale: new THREE.Vector2(.5, .5), envMapIntensity: .5 });
    clone('manche', MAT.armes_manche, { envMapIntensity: .4 });
    const nu = (nom, o) => { MA[nom] = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true }, o)); MA[nom].name = nom; MA[nom].userData = { ech: .1 }; };
    nu('uni', { roughness: .62, metalness: 0 }); nu('laiton', { roughness: .32, metalness: .92, envMapIntensity: 1.1 });
  }

  const LAITON = (() => { let c; return () => c || (c = C(0xd8aa58).toArray()); })(), CUIVRE = () => C(0xb8704a).toArray(), ROUGE = () => C(0x8f1c14).toArray(), BLANC = () => [.75, .75, .7], NOIR = .02;

  /* ================= 2. MODÈLES ================= */

  /* renvoie {fixe:Group, mobiles:{nom:Group}} ; les mobiles sont dans le même repère */
  const MODELES = {
    pistolet() {
      const f = new Lot(), cu = new Lot(), ch = new Lot(), de = new Lot(), ma = new Lot();
      /* glissière : section à pans coupés, fenêtre d'éjection ouverte en haut à droite */
      const plein = [[-.0128, .030], [.0128, .030], [.0128, .0525, .002], [.0085, .0598, .002], [-.0085, .0598, .002], [-.0128, .0525, .002]];
      cu.met('acier', section(plein, -.071, .006, { bis: .0011 }), { us: .85 });
      cu.met('acier', section(plein, .047, .1125, { bis: .0014 }), { us: .85 });
      cu.met('acier', section([[-.0128, .030], [.0128, .030], [.0128, .0425], [-.0045, .0425], [-.0045, .0598], [-.0085, .0598, .002], [-.0128, .0525, .002]], .0055, .0475, { bis: .0004 }), { us: .4 });
      for (let i = 0; i < 8; i++) for (const s of [-1, 1]) cu.met('acier', extr([[-.0655 + i * .0045, .0325], [-.0635 + i * .0045, .0325], [-.0615 + i * .0045, .0515], [-.0635 + i * .0045, .0515]], .0012, { x: s * .0129, bis: .0005, seg: 1 }), { us: .9 });
      cu.met('acier', pave(.012, .038, .0465, .0495, .0012, { x: .0131, bis: .0004 }), { us: .7 }); /* extracteur */
      /* hausse et guidon : ligne de mire y = .0662 */
      cu.met('acier', section([[-.0098, .0592], [.0098, .0592], [.0086, .0664], [.0019, .0664], [.0019, .0628], [-.0019, .0628], [-.0019, .0664], [-.0086, .0664]], -.0655, -.058, { bis: .0004, seg: 1 }), { us: .5 });
      cu.met('acier', extr([[.0985, .059], [.1075, .059], [.1055, .0664], [.0988, .0664]], .0032, { bis: .0004, seg: 1 }), { us: .4 });
      for (const [x, y, a] of [[-.0048, .0636, -.0657], [.0048, .0636, -.0657], [0, .0646, .0983]]) cu.met('uni', tour([[a - .0002, 0], [a - .0002, .00085], [a + .001, .00085]], y, x, 12), { c: BLANC() });
      /* canon et bloc de chambre, visibles par la fenêtre */
      f.met('poli', pave(.0085, .0455, .038, .0582, .0148, { x: .0036, bis: .0016 }), { c: .8 });
      f.met('poli', tube(.0068, .04, .1145, .0465, 0, { ri: .0045 }), { c: .7 });
      f.met('uni', tour([[.1146, .0045], [.1147, 0]], .0465, 0, 16), { c: NOIR });
      f.met('acier', tube(.0042, .05, .108, .0345), { c: .7 });
      /* carcasse polymère */
      f.met('poly', extr([[-.066, .0302], [.1045, .0302], [.1055, .018, .004], [.052, .0165], [.046, .0115, .004], [-.008, .0115], [-.02, .004], [-.062, .008], [-.079, .021, .004], [-.079, .0262, .003]], .0246, { bis: .0022, seg: 3 }), { us: .35 });
      for (let i = 0; i < 4; i++) f.met('poly', pave(.06 + i * .0105, .0665 + i * .0105, .0145, .019, .0225, { bis: .0007 }), { us: .3 });
      const crosse = [[-.0125, .016, .004], [-.0185, -.012, .012], [-.044, -.0885, .006], [-.0945, -.0885, .006], [-.0905, -.06, .02], [-.0735, .001, .012], [-.0745, .02]];
      f.met('poly', extr(crosse, .0292, { bis: .0075, seg: 5, courbe: 8 }), { us: .15 });
      /* plaquettes quadrillées */
      for (const s of [-1, 1]) for (let i = 0; i < 11; i++) { const y = -.012 - i * .0062, d = -.3 * (y + .012); f.met('poly', extr([[-.030 - d, y], [-.030 - d, y - .0036], [-.0675 - d, y - .0036], [-.0675 - d, y]], .0014, { x: s * .0146, bis: .0006, seg: 1 }), { us: .25, c: .9 }); }
      f.met('poly', extr(ruban([[.0475, .0145], [.0485, -.006], [.0435, -.0195], [.028, -.0232], [.008, -.0222], [-.0085, -.0185], [-.0185, -.0135]], .0036), .0112, { bis: .0011 }), { us: .3 });
      /* commandes */
      f.met('acier', extr([[-.03, .0225], [.012, .0225], [.0165, .0265], [.0125, .0292], [-.026, .0292]], .0018, { x: -.0129, bis: .0005 }), { us: .8 });
      f.met('acier', extr([[-.058, .0222], [-.037, .0222], [-.036, .0275], [-.046, .0305], [-.058, .0272]], .0022, { x: -.0131, bis: .0006 }), { us: .8 });
      f.met('acier', travers(.0021, -.004, .0172, -.0131, .0131), { us: .5 }); f.met('acier', travers(.0034, -.0215, -.004, -.0162, -.013), { us: .6 });
      de.met('acier', extr(ruban([[.004, .014], [.0068, .004], [.0062, -.005], [.0082, -.0135]], .0036), .0072, { bis: .0011 }), { us: .5 });
      ma.met('acier', extr([[-.0705, .034], [-.066, .034], [-.0665, .046], [-.072, .0535], [-.0785, .0505], [-.0765, .046]], .0062, { bis: .0009 }), { us: .8 });
      /* chargeur dans l'axe de la poignée */
      const d = (t, k) => [-.026 - t * .03 + k, .012 - t * .0985];
      ch.met('acier', extr([d(0, .0055), d(1, .0055), d(1, -.0355), d(0, -.0355)], .0215, { bis: .003, seg: 2 }), { us: .5 });
      ch.met('poly', extr([[-.0445, -.0875], [-.0965, -.0875], [-.098, -.0955, .002], [-.0435, -.0955, .003]], .0275, { bis: .0016 }), { us: .3 });
      ch.met('laiton', tube(.0049, -.0545, -.036, .0165), { c: LAITON() }); ch.met('laiton', tour([[-.036, .0047], [-.031, .0042], [-.027, .0025], [-.0258, 0]], .0165, 0, 16), { c: CUIVRE() });
      return { fixe: f, culasse: cu, charg: ch, detente: de, chien: ma };
    },

    fusil() {
      const f = new Lot(), cu = new Lot(), ch = new Lot(), de = new Lot();
      /* boîtier embouti */
      f.met('acier', extr([[-.088, .0105, .003], [-.004, .0105], [.198, .0105], [.198, .0445], [-.088, .0445]], .0316, { bis: .0013 }), { us: .75 });
      f.met('acier', pave(.040, .118, .0135, .0305, .0332, { bis: .0011 }), { us: .5, c: .9 });
      f.met('acier', pave(-.086, -.055, .013, .042, .0336, { bis: .0011 }), { us: .7 }); f.met('acier', pave(.156, .197, .013, .043, .0338, { bis: .0011 }), { us: .7 });
      for (const [a, y] of [[-.078, .036], [-.064, .018], [.163, .035], [.176, .02], [.19, .035], [.022, .0165], [-.02, .0165]]) for (const s of [-1, 1]) f.met('acier', travers(.0027, a, y, s > 0 ? .0155 : -.0182, s > 0 ? .0182 : -.0155), { us: .9 });
      f.met('acier', extr([[-.05, .0285], [-.044, .0235], [.03, .031], [.069, .033, .003], [.069, .0405, .002], [-.04, .0385]], .0022, { x: .0171, bis: .0007 }), { us: 1 }); /* sélecteur */
      f.met('acier', travers(.0062, -.044, .0312, .0155, .0194), { us: .9 });
      /* couvre-culasse nervuré, entaille à droite pour le levier */
      const arc = (r0, y0, a0, a1, r1 = r0, n = 14) => { const p = []; for (let i = 0; i <= n; i++) { const t = (a0 + (a1 - a0) * i / n) * DEG; p.push([Math.cos(t) * r0, y0 + Math.sin(t) * r1]); } return p; };
      const dome = [[-.0156, .0435], [.0156, .0435]].concat(arc(.0156, .052, 0, 180, .0175)), entaille = [[-.0156, .0435], [-.0095, .0435], [-.0095, .0565], [.0125, .0565]].concat(arc(.0156, .052, 28, 180, .0175));
      f.met('acier', section(dome, -.0865, .014, { bis: .001 }), { us: .5 }); f.met('acier', section(entaille, .0135, .19, { bis: .0004, seg: 1 }), { us: .5 });
      const nerv = arc(.0166, .052, 8, 172, .0185).concat([[-.0125, .052], [.0125, .052]]);
      for (const a of [-.066, -.05, -.034, -.018]) f.met('acier', section(nerv, a, a + .0055, { bis: .0014 }), { us: .8 });
      f.met('uni', pave(.012, .188, .0405, .0555, .0205, { x: -.002, bis: .0005 }), { c: NOIR });
      /* transporteur et levier d'armement (rendus dans le mobile) */
      cu.met('poli', tube(.0098, .008, .152, .0502, .0026), { c: .75 }); cu.met('poli', pave(.03, .128, .0425, .0475, .0125, { x: .0078, bis: .0008 }), { c: .7 });
      cu.met('poli', extr([[.112, .0445], [.13, .0445], [.128, .0535], [.114, .0535]], .012, { x: .0178, bis: .0016 }), { c: .8 });
      cu.met('poli', tour([[-.0045, 0], [-.0045, .0048], [.004, .0056], [.013, .0062], [.0165, .0048], [.0175, 0]], 0, 0, 18).rotateY(-Math.PI / 2 + .12).translate(.0245, .0495, -.1215), { c: .85 });
      /* bloc de hausse et feuille ; ligne de mire y = .0905 */
      f.met('acier', extr([[.186, .0435], [.252, .0435], [.252, .069, .004], [.238, .0755, .003], [.196, .0765, .002], [.186, .069]], .0272, { bis: .0018 }), { us: .8 });
      f.met('acier', extr([[.189, .0775], [.191, .0855], [.245, .0785], [.245, .0755]], .0135, { bis: .0007 }), { us: .7 });
      f.met('acier', section([[-.0092, .078], [.0092, .078], [.0092, .0908], [.0024, .0908], [.0014, .0878], [-.0014, .0878], [-.0024, .0908], [-.0092, .0908]], .1875, .1905, { bis: .0004, seg: 1 }), { us: .35 });
      f.met('acier', pave(.212, .219, .079, .0855, .0205, { bis: .0009 }), { us: .9 });
      /* canon, tube des gaz, bague, guidon, cache-flamme */
      f.met('acier', tour([[.19, 0], [.19, .0098], [.24, .0098], [.246, .0082, .3], [.5, .0078], [.606, .0076]], .0365), {});
      f.met('acier', tube(.0088, .245, .452, .0655), { us: .6 });
      f.met('acier', extr([[.446, .0275, .003], [.482, .0275, .003], [.478, .0455], [.4795, .072, .002], [.45, .0765, .002], [.446, .0745]], .0205, { bis: .0024 }), { us: .85 });
      f.met('acier', extr([[.532, .0265, .003], [.572, .0265, .003], [.566, .049], [.5615, .073], [.5415, .073], [.5375, .049]], .0185, { bis: .0024 }), { us: .85 });
      for (const s of [-1, 1]) f.met('acier', extr([[.5405, .0705], [.5625, .0705], [.5625, .087, .004], [.5575, .0965, .003], [.5455, .0965, .003], [.5405, .087, .004]], .0024, { x: s * .0088, bis: .0007 }), { us: .9 });
      f.met('acier', pave(.541, .562, .0695, .0735, .0195, { bis: .0008 }), { us: .6 });
      f.met('acier', montant(.0021, .5515, .072, .081), {}); f.met('acier', montant(.00105, .5515, .078, .0905, 0, { ch: .0002 }), { c: .6 });
      f.met('acier', tour([[.592, .0076], [.592, .0104, .6], [.594, .0112, .6], [.63, .0112], [.632, .0106, .7], [.632, .0058, .5], [.6, .0052], [.6, 0]], .0365), {});
      f.met('uni', tour([[.6300, .0056], [.6301, 0]], .0365, 0, 14), { c: NOIR });
      f.met('acier', tube(.0026, .43, .584, .0205), { us: .8 }); /* baguette */
      /* garde-main en deux parties, prises de doigts creusées */
      const bas = [[-.0125, .0105, .008], [.0125, .0105, .008], [.0222, .0225, .006], [.0196, .0325, .003], [.0222, .042, .004], [.0205, .0515, .003], [-.0205, .0515, .003], [-.0222, .042, .004], [-.0196, .0325, .003], [-.0222, .0225, .006]];
      const galbe = v => { const a = -v.z, k = 1 + .07 * Math.exp(-Math.pow((a - .3) / .045, 2)) - .05 * lisse(.37, .42, a); v.x *= k; v.y = .036 + (v.y - .036) * k; };
      for (const g of [section(bas, .2525, .4175, { bis: .0024, seg: 3, courbe: 6 })]) f.met('noyer', deforme(raffine(g, .03), galbe), { us: .5, pli: 45 });

      f.met('noyer', section(arc(.0178, .0565, 4, 176, .0228, 18).concat([[-.0175, .0545], [.0175, .0545]]), .2555, .4165, { bis: .002, seg: 3 }), { us: .5 });
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) f.met('uni', extr([[.285 + i * .036, .0685, .002], [.309 + i * .036, .0685, .002], [.309 + i * .036, .0725, .002], [.285 + i * .036, .0725, .002]], .0012, { x: s * .0139, bis: .0004 }), { c: NOIR });
      f.met('acier', section([[-.0135, .0095, .008], [.0135, .0095, .008], [.0232, .0225, .006], [.0225, .05, .004], [.0165, .074, .012], [-.0165, .074, .012], [-.0225, .05, .004], [-.0232, .0225, .006]], .4165, .429, { bis: .0022 }), { us: .85 });
      f.met('acier', section([[-.0135, .0095, .008], [.0135, .0095, .008], [.0232, .0225, .006], [.0215, .053, .004], [-.0215, .053, .004], [-.0232, .0225, .006]], .2465, .2535, { bis: .0014 }), { us: .85 });
      /* crosse en noyer, amincie vers le poignet */
      f.met('noyer', deforme(raffine(extr([[-.084, .0125], [-.084, .0425], [-.115, .0415, .02], [-.318, .0225, .003], [-.322, -.0905, .004], [-.3, -.093, .01], [-.135, .0035, .05]], .0385, { bis: .0125, seg: 5, courbe: 8 }), .04), v => { v.x *= mix(.86, 1, lisse(.09, .2, v.z)); }), { us: .35, pli: 50 });
      f.met('acier', extr([[-.3175, .0225], [-.3215, .0225], [-.3262, -.0905], [-.3215, -.0915]], .035, { bis: .0014 }), { us: .9 });
      f.met('acier', extr([[-.082, .0405], [-.128, .0398], [-.128, .0425], [-.082, .0445]], .016, { bis: .0008 }), { us: .8 });
      f.met('acier', tour([[-.0012, .0085], [-.0012, .0105], [.0012, .0105], [.0012, .0085], [-.0012, .0085]], 0, 0, 20).rotateY(Math.PI / 2).translate(-.0195, -.028, .262), { us: .4 });
      /* poignée pistolet */
      f.met('noyer', extr([[-.0275, .0125, .003], [-.034, -.012, .02], [-.0585, -.0845, .008], [-.0985, -.0785, .01], [-.0835, -.035, .02], [-.071, -.003, .015], [-.0725, .0125]], .0312, { bis: .0105, seg: 6, courbe: 8 }), { us: .2, pli: 50, c: .8 });
      f.met('acier', extr(ruban([[.0345, .0125], [.0345, -.006], [.0315, -.0205], [.0185, -.0268], [-.004, -.0268], [-.0195, -.0225], [-.0265, -.008], [-.0295, .0115]], .0026), .0142, { bis: .0008 }), { us: .8 });
      f.met('acier', extr(ruban([[.0375, .012], [.039, -.004], [.0355, -.0165]], .0034), .0118, { bis: .0009 }), { us: .8 });
      de.met('acier', extr(ruban([[.001, .014], [.0068, .004], [.0068, -.0065], [.0125, -.0175]], .0036), .0068, { bis: .0011 }), { us: .5 });
      /* chargeur courbe : la ligne moyenne tourne vers l'avant */
      const ligne = t => { const x0 = .0775, y0 = .026; let a = x0, y = y0; for (let i = 0; i < 24; i++) { const u = t * (i + .5) / 24, w = .1 + u * .62; a += Math.sin(w) * .205 * t / 24; y -= Math.cos(w) * .205 * t / 24; } const w = .1 + t * .62; return [a, y, Math.cos(w), Math.sin(w)]; };
      const banane = (t0, t1, k0, k1, n = 16) => { const g = [], d = []; for (let i = 0; i <= n; i++) { const p = ligne(t0 + (t1 - t0) * i / n); g.push([p[0] + p[2] * k1, p[1] + p[3] * k1]); d.push([p[0] + p[2] * k0, p[1] + p[3] * k0]); } return g.concat(d.reverse()); };
      ch.met('gris', extr(banane(0, .97, -.0305, .0305), .0238, { bis: .0024 }), { us: .85, c: .75 });
      for (const [a, b] of [[-.0215, -.0155], [-.0045, .0015], [.0125, .0185]]) ch.met('gris', extr(banane(.16, .93, a, b), .0262, { bis: .0012 }), { us: .9, c: .8 });
      ch.met('gris', extr(banane(.955, 1, -.0325, .0325, 3), .0272, { bis: .0015 }), { us: .9, c: .7 });
      ch.met('laiton', tube(.0056, .052, .086, .0285), { c: LAITON() }); ch.met('laiton', tour([[.086, .0056], [.0885, .0042], [.095, .0039], [.104, .0022], [.108, 0]], .0285, 0, 14), { c: CUIVRE() });
      return { fixe: f, culasse: cu, charg: ch, detente: de };
    },

    pompe() {
      const f = new Lot(), cu = new Lot(), ga = new Lot(), de = new Lot(), ct = new Lot();
      const YC = .0445, YT = .0165;
      /* boîte de culasse avec fenêtre à droite */
      const fen = [[.046, .0315], [.117, .0315], [.117, .0555], [.046, .0555]].reverse();
      f.met('acier', extr([[-.036, .0065, .004], [-.02, -.0015, .004], [.166, -.0015, .002], [.166, .0615, .004], [.0, .0615, .02], [-.036, .0475, .008]], .0352, { bis: .0036, seg: 4, courbe: 7, trous: [fen] }), { us: .8 });
      f.met('acier', pave(.044, .119, .03, .057, .002, { x: -.0163, bis: .0004 }), { us: 0 }); f.met('uni', pave(.044, .119, .0305, .0565, .0022, { x: -.0142, bis: 0 }), { c: NOIR });
      cu.met('poli', tube(.0098, .044, .119, YC, .0045), { c: .85 }); cu.met('acier', pave(.048, .1165, .0322, .0415, .0225, { x: .003, bis: .0012 }), { us: .6 }); cu.met('acier', pave(.09, .117, .046, .0495, .0022, { x: .0143, bis: .0006 }), { us: .8 });
      f.met('poly', pave(.012, .105, -.0025, .002, .0215, { bis: .0008 }), { c: .6 }); f.met('gris', pave(.02, .1, -.0031, .001, .0145, { bis: .0008 }), { us: .5 }); /* élévateur */
      for (const [a, y] of [[-.006, .0085], [.0365, .0075]]) f.met('gris', travers(.0026, a, y, -.0181, .0181), { us: .6 });
      /* canon et magasin tubulaire */
      f.met('acier', tour([[.16, 0], [.16, .0148, .5], [.19, .0148], [.2, .0122], [.664, .0109], [.666, .0104, .7], [.666, .0094, .6], [.63, .0092], [.63, 0]], YC), { us: .8 });
      f.met('uni', tour([[.6600, .0094], [.6601, 0]], YC, 0, 18), { c: NOIR });
      f.met('acier', tour([[.16, 0], [.16, .0122], [.548, .0122], [.548, .0142, .6], [.551, .0142], [.553, .0132], [.556, .0142], [.573, .0142], [.578, .012, .7], [.58, 0]], YT), { us: .7 });
      f.met('acier', extr([[.536, .012], [.548, .012], [.551, .047], [.533, .047]], .0245, { bis: .003 }), { us: .8 });
      /* hausse à cran et guidon : ligne de mire y = .0735 */
      f.met('acier', extr([[.108, .0605], [.162, .0605], [.152, .0655], [.116, .0655]], .0145, { bis: .0011 }), { us: .7 });
      f.met('acier', section([[-.0085, .0635], [.0085, .0635], [.0078, .0738], [.0024, .0738], [.0014, .0706], [-.0014, .0706], [-.0024, .0738], [-.0078, .0738]], .119, .1225, { bis: .0004, seg: 1 }), { us: .4 });
      f.met('acier', extr([[.622, .0545], [.66, .0545], [.655, .0635], [.65, .0712], [.6445, .0712]], .0062, { bis: .0008 }), { us: .7 });
      f.met('laiton', tour([[.644, 0], [.644, .0012], [.6445, .0014], [.653, .0014], [.6535, 0]], .0721, 0, 16), { c: LAITON() });
      /* pompe en noyer rainurée, liée à deux tringles */
      const pr = k => [[-.0118, -.0088 - k, .009], [.0118, -.0088 - k, .009], [.0205 + k, .004, .009], [.0205 + k, .0245, .005], [.0165 + k, .0335, .004], [-.0165 - k, .0335, .004], [-.0205 - k, .0245, .005], [-.0205 - k, .004, .009]];
      ga.met('noyer', section(pr(-.0018), .258, .4, { bis: .0012, courbe: 6 }), { us: .2, c: .72 });
      ga.met('noyer', section(pr(.0008), .238, .264, { bis: .0045, seg: 3, courbe: 6 }), { us: .5 }); ga.met('noyer', section(pr(.0008), .39, .412, { bis: .0045, seg: 3, courbe: 6 }), { us: .5 });
      for (let i = 0; i < 12; i++) ga.met('noyer', section(pr(0), .2665 + i * .0103, .2735 + i * .0103, { bis: .0018, seg: 2, courbe: 6 }), { us: .5 });
      for (const s of [-1, 1]) ga.met('acier', pave(.14, .245, .0135, .021, .0022, { x: s * .0152, bis: .0005 }), { us: .6 });
      ga.met('acier', tube(.0138, .232, .24, YT), { us: .8 });
      /* crosse */
      f.met('noyer', deforme(raffine(extr([[-.033, .006], [-.0335, .0475], [-.055, .0445, .02], [-.1, .0215, .05], [-.16, .0235, .03], [-.352, .0145, .003], [-.36, -.1115, .004], [-.335, -.113, .015], [-.185, -.0485, .05], [-.118, -.041, .03], [-.088, -.0185, .03]], .0415, { bis: .0135, seg: 6, courbe: 9 }), .04), v => { v.x *= mix(.82, 1, lisse(.09, .2, v.z)); }), { us: .25, pli: 52 });
      for (let j = 0; j < 7; j++) for (const s of [-1, 1]) f.met('noyer', extr([[-.066 - j * .0075, .0125 - j * .0045], [-.0625 - j * .0075, .0125 - j * .0045], [-.078 - j * .0075, -.0095 - j * .0035], [-.0815 - j * .0075, -.0095 - j * .0035]], .0013, { x: s * .0167, bis: .0005, seg: 1 }), { c: .7, us: 0 });
      f.met('uni', extr([[-.351, .0145], [-.3705, .0135, .004], [-.3785, -.111, .006], [-.359, -.1115]], .0385, { bis: .005, seg: 3 }), { c: .025, us: 0 });
      /* pontet, bouton de sûreté, détente */
      f.met('acier', extr(ruban([[.0415, -.0005], [.0395, -.0155], [.0285, -.0262], [.008, -.0275], [-.0125, -.0245], [-.0235, -.0125], [-.0305, .003]], .003), .0125, { bis: .001 }), { us: .85 });
      f.met('acier', pave(-.03, .048, -.0035, .002, .0165, { bis: .0014 }), { us: .5 }); f.met('gris', travers(.0036, .0335, -.0075, -.0085, .0085), { us: .5 });
      de.met('poli', extr(ruban([[.002, .003], [.0068, -.004], [.0068, -.0125], [.0115, -.021]], .0036), .0068, { bis: .0011 }), { c: .7 });
      /* cartouche tenue par la main gauche, culot vers l'arrière, centrée à l'origine */
      ct.met('uni', tour([[-.014, .0103], [.031, .0103], [.0335, .009], [.0335, 0]], 0, 0, 20), { c: ROUGE() }); ct.met('laiton', tour([[-.0335, 0], [-.0335, .0114], [-.0315, .0114], [-.031, .0104], [-.0135, .0105]], 0, 0, 20), { c: LAITON() });
      return { fixe: f, culasse: cu, garde: ga, detente: de, cartouche: ct };
    },

    /* manche vertical (y), origine à la main gauche, tranchant vers l'avant */
    hache() {
      const f = new Lot();
      const g = [], d = [], n = 30;
      for (let i = 0; i <= n; i++) {
        const t = i / n, y = -.115 + t * .845, c = -.012 * Math.sin(t * Math.PI * 1.05) + .016 * lisse(.22, 0, t) * -1, l = mix(.0158, .0185, lisse(.55, 1, t)) + .0065 * Math.pow(lisse(.13, 0, t), 1.5) + .0012 * Math.sin(t * 9);
        g.push([c + l, y]); d.push([c - l, y]);
      }
      f.met('frene', deforme(extr(g.concat(d.reverse()), .0248, { bis: .0095, seg: 6 }), v => { v.x *= 1 + .12 * lisse(.4, .7, v.y) - .06 * Math.exp(-Math.pow((v.y - .35) / .16, 2)); }), { us: .25, pli: 55, fil: 1, ombre: v => mix(1, .62, lisse(.1, 0, Math.abs(v.y - .02) - .05)) * mix(1, .7, lisse(.54, .64, v.y)) });
      /* fer : œil épais, joue rouge, tranchant poli, pic arrière */
      const Y = .665, mince = v => { const a = -v.z; v.x *= a > .024 ? mix(1, .1, Math.pow(borne((a - .024) / .128), .72)) : a < -.024 ? mix(1, .26, borne((-a - .024) / .13)) : 1; };
      f.met('rouge', deforme(raffine(extr([[-.029, Y - .033, .004], [.03, Y - .033, .006], [.07, Y - .037, .04], [.118, Y - .068, .004], [.128, Y - .03], [.1305, Y + .005], [.126, Y + .04], [.114, Y + .064, .004], [.07, Y + .037, .04], [.03, Y + .033, .006], [-.029, Y + .033, .004]], .0365, { bis: .0042, seg: 3, courbe: 8 }), .012), mince), { us: .75, pli: 35 });
      f.met('rouge', deforme(raffine(extr([[-.026, Y - .027], [-.026, Y + .029], [-.055, Y + .023, .02], [-.128, Y - .008, .002], [-.13, Y - .014, .002], [-.055, Y - .022, .03]], .0335, { bis: .004, seg: 3, courbe: 6 }), .012), mince), { us: .85, pli: 35 });
      f.met('poli', deforme(raffine(extr([[.114, Y - .0665], [.1225, Y - .071, .002], [.139, Y - .034, .02], [.1435, Y + .004, .03], [.138, Y + .038, .02], [.1195, Y + .067, .002], [.111, Y + .0625], [.1235, Y + .034, .02], [.128, Y + .003, .03], [.1255, Y - .03, .02]], .0385, { bis: .001, seg: 1, courbe: 6 }), .009), v => { const a = -v.z; v.x *= mix(.3, .012, Math.pow(borne((a - .108) / .035), .85)); }), { pli: 30 });
      f.met('poli', pave(-.0165, .0165, Y + .031, Y + .0365, .0215, { bis: .001 }), { c: .4 }); /* coin */
      return { fixe: f };
    }
  };

  /* coupe les longues arêtes pour pouvoir déformer une extrusion */
  function raffine(g, max) {
    if (g.index) g = g.toNonIndexed();
    const p = g.attributes.position.array, u = g.attributes.us.array, P = [], U = [];
    const tri = (a, b, c, ua, ub, uc, n) => {
      const l = (s, t) => Math.hypot(s[0] - t[0], s[1] - t[1], s[2] - t[2]), ab = l(a, b), bc = l(b, c), ca = l(c, a), m = Math.max(ab, bc, ca);
      if (m <= max || n > 9) { P.push(...a, ...b, ...c); U.push(ua, ub, uc); return; }
      const mi = (s, t) => [(s[0] + t[0]) / 2, (s[1] + t[1]) / 2, (s[2] + t[2]) / 2];
      if (m === ab) { const d = mi(a, b), v = (ua + ub) / 2; tri(a, d, c, ua, v, uc, n + 1); tri(d, b, c, v, ub, uc, n + 1); }
      else if (m === bc) { const d = mi(b, c), v = (ub + uc) / 2; tri(a, b, d, ua, ub, v, n + 1); tri(a, d, c, ua, v, uc, n + 1); }
      else { const d = mi(c, a), v = (uc + ua) / 2; tri(a, b, d, ua, ub, v, n + 1); tri(d, b, c, v, ub, uc, n + 1); }
    };
    for (let i = 0, k = 0; i < p.length; i += 9, k += 3) tri([p[i], p[i + 1], p[i + 2]], [p[i + 3], p[i + 4], p[i + 5]], [p[i + 6], p[i + 7], p[i + 8]], u[k], u[k + 1], u[k + 2], 0);
    const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); r.setAttribute('us', new THREE.Float32BufferAttribute(U, 1)); return r;
  }

  /* ================= 3. MAINS ================= */

  /* Main droite au repos, paume vers -y, doigts vers -z, pouce vers -x, poignet à l'origine.
     m : articulation, dir : direction, L : phalanges, r : rayons. La gauche est son miroir. */
  const eventail = (ev, bas = 0) => { const l = Math.hypot(1, bas); return [-Math.sin(ev) / l, -bas / l, -Math.cos(ev) / l]; };
  const DOIGTS = [
    { m: [-.0315, .0005, -.0880], ev: .13, L: [.0430, .0265, .0190], r: [.0107, .0099, .0092, .0082] },
    { m: [-.0105, .0025, -.0930], ev: .03, L: [.0470, .0300, .0200], r: [.0109, .0101, .0094, .0084] },
    { m: [.0105, .0010, -.0885], ev: -.07, L: [.0440, .0280, .0200], r: [.0106, .0098, .0091, .0081] },
    { m: [.0300, -.0025, -.0790], ev: -.19, L: [.0340, .0210, .0180], r: [.0097, .0089, .0082, .0074] },
    { m: [-.0190, -.0080, -.0230], pouce: 1, L: [.0410, .0300, .0210], r: [.0155, .0128, .0114, .0096] }
  ];
  const LIM = [[-10, 88], [2, 105], [2, 75]].map(l => l.map(d => d * DEG));

  class Main {
    /* cote : +1 droite, -1 gauche */
    constructor(cote) {
      this.cote = cote; this.groupe = new THREE.Group();
      this.d = DOIGTS.map(o => {
        const dir = o.pouce ? V3(-.62, -.30, -.72).normalize() : V3(...eventail(o.ev)); dir.x *= cote;
        const m = V3(o.m[0] * cote, o.m[1], o.m[2]);
        /* axe de flexion : le doigt se ferme vers la paume (le pouce, en travers) */
        const axe = o.pouce ? V3().crossVectors(dir, V3(.78 * cote, -.62, -.05)).normalize() : V3().crossVectors(dir, V3(0, -1, 0)).normalize();
        return { m, dir, axe, L: o.L, r: o.r, ev: (o.ev || 0) * cote, pouce: !!o.pouce };
      });
      /* tests palmaires pour la pose */
      this.paume = []; for (const x of [-.026, -.012, .004, .02]) for (const z of [-.035, -.055, -.075]) this.paume.push(V3(x * cote, -.0135, z));
    }
    f(x, y, z) {
      const k = this.cote; x *= k; const U = SDF.union, cap = SDF.capsule;
      /* paume : métacarpes fondus, éminences, poignet aplati */
      let p = cap(x, y, z, -.013, 0, -.012, -.0305, .0005, -.086, .0125, .0113);
      p = U(p, cap(x, y, z, -.004, .001, -.012, -.0105, .0025, -.091, .0128, .0117), .014);
      p = U(p, cap(x, y, z, .005, .001, -.012, .0105, .001, -.0865, .0128, .0113), .014);
      p = U(p, cap(x, y, z, .014, -.001, -.012, .0295, -.0025, -.077, .0125, .0105), .014);
      p = U(p, SDF.ellipsoide(x, y, z, .0225, -.0075, -.038, .0125, .0095, .031), .012);
      const poig = Math.hypot(x, y * 1.28, Math.max(-z - .012, 0)) / 1.1 - (.0262 + .002 * lisse(0, .02, z) - .013 * lisse(.016, .036, z)); p = U(p, SDF.creuse(poig, .036 - z, .012), .02);
      /* ourlet et patte de serrage du gant */
      const ann = (z0, l, e) => { const d = Math.abs(z - z0) - l; return Math.max(Math.hypot(x, y * 1.28) / 1.1 - (.0262 + .002 * lisse(0, .02, z) + e), d); };
      p = U(p, ann(.012, .0075, .0016), .0025);

      for (let i = 0; i < 5; i++) {
        const o = DOIGTS[i], [mx, my, mz] = o.m, q = this._dir[i]; let ax = mx, ay = my, az = mz, d = 1e9;
        const dx = x - mx, dy = y - my, dz = z - mz, s = dx * q[0] + dy * q[1] + dz * q[2];
        if (s < -.03 || s > .125) continue;
        for (let j = 0; j < 3; j++) { const bx = ax + q[0] * o.L[j], by = ay + q[1] * o.L[j], bz = az + q[2] * o.L[j]; d = U(d, cap(x, y, z, ax, ay, az, bx, by, bz, o.r[j], o.r[j + 1]), .003); ax = bx; ay = by; az = bz; }
        /* plis aux articulations et bourrelets du gant */
        let rel = 0; const s1 = o.L[0], s2 = o.L[0] + o.L[1];
        for (const c of [s1, s2]) { const e = (s - c) / .0065; if (Math.abs(e) < 2) rel += Math.exp(-e * e) * (Math.sin((s - c) * 2300) * .00045 + .00045); }
        rel += .00025 * Math.sin(s * 900 + i); d -= rel;
        p = U(p, d, i === 4 ? .02 : .0085);
      }
      /* renforts sur les jointures, plis du dos et couture de paume */
      for (let i = 0; i < 4; i++) { const o = DOIGTS[i]; p = U(p, SDF.ellipsoide(x, y, z, o.m[0], o.m[1] + .0085, o.m[2] + .001, .0082, .0048, .0105), .005); }
      const pli = Math.sin((z * .9 + Math.abs(x) * .5) * 620 + Math.sin(x * 210) * 1.2); p -= .0004 * pli * lisse(-.055, -.02, z) * lisse(.03, .0, z);
      const cout = Math.abs(y + .001) ; if (x > .02 && z > -.07 && z < 0) p += .0006 * lisse(.0016, .0004, cout);
      return p;
    }
    /* maillage lié aux os */
    construire(mat, matManche) {
      this._dir = DOIGTS.map((o, i) => { const d = this.d[i].dir; return [d.x * this.cote, d.y, d.z]; });
      const k = this.cote, bx = k > 0 ? [-.098, .062] : [-.062, .098];
      const g0 = mailler({ min: [bx[0], -.052, -.208], max: [bx[1], .03, .062], pas: .0027, f: (x, y, z) => this.f(x, y, z) });
      const P = g0.attributes.position.array, N = g0.attributes.normal.array, I = g0.index.array;
      /* uv en boîte : un sommet dédoublé par axe dominant */
      const map = new Map(), p = [], n = [], t = [], c = [], si = [], sw = [], idx = [], ech = MAT.armes_cuir.userData.ech, v = V3();
      const cap = SDF.capsule;
      const poids = (x, y, z) => {
        let mi = 0, md = 1e9;
        for (let i = 0; i < 5; i++) { const o = this.d[i], L = o.L[0] + o.L[1] + o.L[2]; const d = cap(x, y, z, o.m.x, o.m.y, o.m.z, o.m.x + o.dir.x * L, o.m.y + o.dir.y * L, o.m.z + o.dir.z * L, .010); if (d < md) { md = d; mi = i; } }
        const o = this.d[mi], s = (x - o.m.x) * o.dir.x + (y - o.m.y) * o.dir.y + (z - o.m.z) * o.dir.z, s1 = o.L[0], s2 = s1 + o.L[1];
        let a1 = o.pouce ? lisse(-.012, .03, s) * lisse(.016, .003, md) : lisse(-.013, .011, s); const a2 = lisse(s1 - .0075, s1 + .0075, s), a3 = lisse(s2 - .0065, s2 + .0065, s);
        const b = 1 + mi * 3; si.push(0, b, b + 1, b + 2); sw.push(1 - a1, a1 * (1 - a2), a1 * a2 * (1 - a3), a1 * a2 * a3);
      };
      const som = (i, ax) => {
        const cl = i * 3 + ax; let j = map.get(cl); if (j !== undefined) return j; map.set(cl, j = p.length / 3);
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; p.push(x, y, z); n.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
        if (ax === 0) t.push(z / ech, y / ech + .37); else if (ax === 1) t.push(x / ech, z / ech); else t.push(x / ech + .6, y / ech);
        /* dos plus sombre, paume et bouts des doigts patinés, encrassement irrégulier */
        const ny = N[i * 3 + 1], dos = lisse(-.1, .5, ny), bout = lisse(-.135, -.165, z), sale = fbm(x * 45 + 9, z * 45 + 9, 3, 0, 460), ourlet = lisse(.000, .009, z) * lisse(.030, .020, z);
        let e = mix(.86, .5, dos) * (1 - .22 * bout) * (.72 + sale * .5); e *= mix(1, .5, ourlet); const kn = dos * lisse(.02, .008, Math.abs(z + .087)); e *= mix(1, .7, kn);
        c.push(Math.min(e, 1), Math.min(e * .97, 1), Math.min(e * .93, 1)); poids(x, y, z); return j;
      };
      for (let i = 0; i < I.length; i += 3) {
        const a = I[i], b = I[i + 1], d = I[i + 2]; v.set(0, 0, 0); let nx = 0, ny = 0, nz = 0; for (const q of [a, b, d]) { nx += N[q * 3]; ny += N[q * 3 + 1]; nz += N[q * 3 + 2]; }
        nx = Math.abs(nx); ny = Math.abs(ny) * 1.15; nz = Math.abs(nz) * .3; const ax = ny >= nx && ny >= nz ? 1 : nx >= nz ? 0 : 2; idx.push(som(a, ax), som(b, ax), som(d, ax));
      }

      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx);
      const mesh = new THREE.SkinnedMesh(g, mat), os = [new THREE.Bone()]; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
      for (const o of this.d) {
        const a = new THREE.Bone(), b = new THREE.Bone(), e = new THREE.Bone(); a.position.copy(o.m); b.position.copy(o.dir).multiplyScalar(o.L[0]); e.position.copy(o.dir).multiplyScalar(o.L[1]);
        os[0].add(a); a.add(b); b.add(e); os.push(a, b, e);
      }
      mesh.add(os[0]); this.groupe.add(mesh); this.groupe.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(os)); this.os = os;

      /* manche : fourreau de toile plissé, du poignet au coude, axe +z */
      const seed = k > 0 ? 0 : 17;
      const fm = (x, y, z) => {
        const a = Math.atan2(y, x), r = Math.hypot(x, y * 1.12), R = mix(.0365, .0485, lisse(0, .26, z)) - .0025 * lisse(.036, .03, z) * lisse(.022, .027, z);
        const pl = Math.sin(z * 105 + Math.sin(a * 2 + z * 26 + seed) * 1.7) * .5 + Math.sin(z * 61 - Math.sin(a * 3 + seed) * 1.3 + 2) * .5, no = fbm(Math.cos(a) * 1.7 + 9 + seed, z * 22 + Math.sin(a) * 1.7 + 9, 3, 0, 470) - .5;
        const e = lisse(.026, .05, z); let d = r / 1.05 - (R + (pl * .0026 + no * .013) * e + no * .003);
        d = Math.max(d, .004 - z + .0012 * Math.sin(a * 3 + seed), z - .4); const cr = Math.max(r / 1.05 - .0305, z - .013); return SDF.creuse(d, cr, .004);
      };
      const gm = mailler({ min: [-.074, -.07, -.004], max: [.074, .07, .405], pas: .0054, f: fm }), q = gm.attributes.position, nc = q.count, uv = new Float32Array(nc * 2), co = new Float32Array(nc * 3), em = MAT.armes_manche.userData.ech;
      for (let i = 0; i < nc; i++) {
        const x = q.getX(i), y = q.getY(i), z = q.getZ(i), a = Math.atan2(y, Math.abs(x)); uv[i * 2] = a * .046 / em; uv[i * 2 + 1] = z / em;
        const s = fbm(x * 30 + 9, z * 24 + y * 12 + 9, 4, 0, 471), cv = lisse(.032, .028, z) * lisse(.0225, .026, z), int = lisse(.036, .033, Math.hypot(x, y)) * lisse(.03, .018, z), e = (.62 + s * .7) * (1 - cv * .45) * (1 - int * .8) * mix(.72, 1, lisse(.0, .07, z));
        co[i * 3] = Math.min(e, 1); co[i * 3 + 1] = Math.min(e * .985, 1); co[i * 3 + 2] = Math.min(e * .95, 1);
      }
      gm.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); gm.setAttribute('color', new THREE.BufferAttribute(co, 3));
      this.manche = new THREE.Mesh(gm, matManche); this.manche.frustumCulled = false; this.manche.castShadow = this.manche.receiveShadow = true;
      return this;
    }

    /* --- cinématique directe : renvoie les 4 points du doigt pour [écart, t1, t2, t3, (torsion)] --- */
    _rot(i, a, out) {
      const o = this.d[i];
      if (o.pouce) { out[0].setFromEuler(_eu.set(a[0], a[1], a[2])); out[1].setFromAxisAngle(o.axe, a[3]); out[2].setFromAxisAngle(o.axe, a[4]); }
      else { out[0].setFromAxisAngle(_Y, a[0]).multiply(_qa.setFromAxisAngle(o.axe, a[1])); out[1].setFromAxisAngle(o.axe, a[2]); out[2].setFromAxisAngle(o.axe, a[3]); }
    }
    _points(i, a, pts) {
      const o = this.d[i]; this._rot(i, a, _qs); pts[0].copy(o.m); _qb.copy(_qs[0]);
      pts[1].copy(o.dir).multiplyScalar(o.L[0]).applyQuaternion(_qb).add(pts[0]); _qb.multiply(_qs[1]);
      pts[2].copy(o.dir).multiplyScalar(o.L[1]).applyQuaternion(_qb).add(pts[1]); _qb.multiply(_qs[2]);
      pts[3].copy(o.dir).multiplyScalar(o.L[2]).applyQuaternion(_qb).add(pts[2]);
    }

    /* Calcule une prise.
       o.n : normale de la paume, o.f : direction des doigts, o.c : point visé par le creux de la paume, o.g(x,y,a) : distance à l'objet tenu,
       o.creux : où la paume touche (z local), o.doigts[i] : {cible:[x,y,a]} | {angles:[…]} | {max:°} */
    pose(o) {
      const k = this.cote, n = V3(o.n[0], o.n[1], -o.n[2]).normalize(), f = V3(o.f[0], o.f[1], -o.f[2]); f.addScaledVector(n, -f.dot(n)).normalize();
      const X = V3().crossVectors(n, f), M = new THREE.Matrix4(); /* n × f = +x local pour les deux mains (repère direct) */
      M.makeBasis(X, n.clone().negate(), f.clone().negate());
      const q = new THREE.Quaternion().setFromRotationMatrix(M), pos = V3(), g = p => o.g(p.x, p.y, -p.z), v = V3();
      const creux = V3((o.lat || 0) * k, -.0135, o.creux || -.056), base = V3(o.c[0], o.c[1], -o.c[2]).sub(creux.clone().applyQuaternion(q));
      let e = o.fixe ? 0 : -.09; for (; !o.fixe && e < .06; e += .0005) { pos.copy(base).addScaledVector(n, e); let min = 1; for (const p of this.paume) min = Math.min(min, g(v.copy(p).applyQuaternion(q).add(pos))); if (min < .0006) break; }
      pos.copy(base).addScaledVector(n, e - (o.serre === undefined ? 0 : -o.serre));
      const pts = [V3(), V3(), V3(), V3()], r = { p: pos, q, d: [] }, monde = p => v.copy(p).applyQuaternion(q).add(pos);
      /* pénétration maximale d'une phalange */
      const pen = (i, j) => { const a = pts[j], b = pts[j + 1], R = this.d[i].r; let m = 1; for (let s = 1; s <= 4; s++) { const t = s / 4; _vb.copy(a).lerp(b, t); m = Math.min(m, g(monde(_vb)) - mix(R[j], R[j + 1], t)); } return m; };
      for (let i = 0; i < 5; i++) {
        const D = this.d[i], c = (o.doigts && o.doigts[i]) || {}; let a;
        if (c.angles) a = c.angles.slice();
        else if (c.cible || D.pouce) {
          /* recherche : le bout du doigt sur la cible sans traverser l'objet */
          const T = V3(...(c.cible || [0, 0, 0])); T.z = -T.z; const lib = D.pouce ? 5 : 4;
          const bas = D.pouce ? [-1.0, -1.1, -1.0, -.1, -.1] : [-.35 - D.ev, LIM[0][0], LIM[1][0], LIM[2][0]], haut = D.pouce ? [1.0, 1.1, 1.0, 1.0, 1.1] : [.35 - D.ev, LIM[0][1], LIM[1][1], LIM[2][1]];
          const cout = b => { this._points(i, b, pts); let s = v.copy(pts[3]).applyQuaternion(q).add(pos).distanceTo(T) * 1000; s *= s; for (let j = 0; j < 3; j++) { const h = pen(i, j) * 1000; if (h < -.4) s += (D.pouce && j === 0 ? 1.5 : 9) * h * h; } for (let j = 0; j < lib; j++) s += (D.pouce && j < 3 ? 1.6 : .25) * b[j] * b[j]; return s; };
          let mieux = 1e9;
          for (const dep of D.pouce ? [[0, 0, 0, .2, .2], [.4, .3 * k, 0, .3, .3], [-.4, -.4 * k, 0, .3, .3], [.5, -.5 * k, .4 * k, .5, .5]] : [[-D.ev, .3, .5, .4], [-D.ev, 1, .8, .5], [-D.ev, .1, 1.2, .8]]) {
            const b = dep.slice(); let cb = cout(b);
            for (let pas = .3; pas > .004; pas *= .62) for (let t = 0; t < 5; t++) for (let j = 0; j < lib; j++) for (const s of [-1, 1]) { const w = b[j]; b[j] = borne(w + s * pas, bas[j], haut[j]); const cc = cout(b); if (cc < cb) cb = cc; else b[j] = w; }
            if (cb < mieux) { mieux = cb; a = b; }
          }
        } else {
          /* fermeture phalange par phalange jusqu'au contact */
          a = [-D.ev * .85 + (c.ecart || 0) * k, LIM[0][0], LIM[1][0] + .12, LIM[2][0] + .1]; const mx = (c.max === undefined ? 200 : c.max) * DEG, pas = 1.5 * DEG;
          for (let j = 0; j < 3; j++) { const top = Math.min(LIM[j][1], mx); while (a[j + 1] < top) { a[j + 1] += pas; this._points(i, a, pts); let m = pen(i, j); if (j < 1) m = Math.min(m, 1); if (m < .0011) { a[j + 1] -= pas; break; } } }
        }
        const qs = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()]; this._rot(i, a, qs); r.d.push(...qs); (r.a = r.a || []).push(a); this._points(i, a, pts); r.diag = (r.diag || '') + ['I', 'M', 'A', 'O', 'P'][i] + (c.cible ? (v.copy(pts[3]).applyQuaternion(q).add(pos).distanceTo(_va.set(c.cible[0], c.cible[1], -c.cible[2])) * 1000).toFixed(1) : '-') + '/' + Math.min(pen(i, 0), pen(i, 1), pen(i, 2)).toFixed(4) + ' ';
      }
      return r;
    }
    /* applique le mélange de deux poses (t : 0 = a, 1 = b) */
    appliquer(a, b, t) {
      const g = this.groupe; g.position.copy(a.p).lerp(b.p, t); g.quaternion.copy(a.q).slerp(b.q, t);
      for (let i = 0; i < 15; i++) this.os[i + 1].quaternion.copy(a.d[i]).slerp(b.d[i], t);
    }
  }
  const _Y = V3(0, 1, 0), _eu = new THREE.Euler(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qs = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], _vb = V3(), _va = V3();

  /* boîte arrondie inclinée dans le plan de profil : centre [x,y,a], demi-tailles [x,y,a], angle (° ; + = le bas part vers l'arrière) */
  function bloc(c, h, r, angle = 0) {
    const s = Math.sin(angle * DEG), k = Math.cos(angle * DEG);
    return (x, y, a) => { const dy = y - c[1], da = a - c[2]; return SDF.boite(x - c[0], dy * k + da * s, da * k - dy * s, 0, 0, 0, h[0], h[1], h[2], r); };
  }
  const ens = (...l) => (x, y, a) => { let m = 1e9; for (const f of l) m = Math.min(m, f(x, y, a)); return m; };
  /* repère d'une prise autour d'un axe incliné : phi = rotation de la main autour de la poignée */
  function prise(angle, phi, cote, tangage = 0) {
    const s = Math.sin(angle * DEG), k = Math.cos(angle * DEG), cp = Math.cos(phi * DEG), sp = Math.sin(phi * DEG), av = [0, -s, k], up = [0, k, s], ct = Math.cos(tangage * DEG), st = Math.sin(tangage * DEG);
    const f = [cote * sp, av[1] * cp, av[2] * cp].map((v, i) => v * ct + up[i] * st);
    return { f, n: [-cote * cp, av[1] * sp, av[2] * sp] };
  }

  /* ================= 4. RÉGLAGES ET ANIMATIONS ================= */

  /* dispersions en degrés (demi-angle), distances en m, temps en s.
     hanche / visee / sprint : p = position de la détente devant l'œil, r = angles (rad) */
  const DEF = {
    hache: { nom: 'Hache de pompier', calibre: null, chargeur: 0, degats: 55, portee: 2.05, cadence: .82, bruit: 6, corps: true, coudes: [[.36, -.50, -.12], [-.22, -.62, -.12]], fov: 70, fovArme: 56,
      hanche: { p: [.055, -.405, -.42], r: [-.42, .62, -.20] }, sprint: { p: [.07, -.40, -.44], r: [-.20, .55, -.50] }, poids: 1.15 },
    pistolet: { nom: 'Pistolet 9 mm', calibre: '9mm', chargeur: 15, degats: 34, plombs: 1, cadence: .145, auto: false, bruit: 60, pres: 18, loin: 60, reste: .55, portee: 120,
      dispersion: 1.9, dispVisee: .22, gonfle: .55, fov: 60, fovArme: 44, ligne: .0664, bouche: [.0465, .117], ejection: [.014, .054, .028], etui: 1,
      hanche: { p: [.082, -.142, -.44], r: [.035, .085, .02] }, visee: { p: [0, 0, -.49], r: [0, 0, 0] }, sprint: { p: [.075, -.175, -.41], r: [.42, .42, .12] },
      recul: { z: .9, rx: 4.6, ry: .7, rz: 1.1, cam: [.62, .22], vis: .5 }, eclat: .65, poids: .7, coudes: [[.27, -.46, -.10], [-.27, -.46, -.12]] },
    pompe: { nom: 'Fusil à pompe', calibre: 'cal12', chargeur: 6, degats: 14, plombs: 9, cadence: .86, auto: false, bruit: 80, pres: 7, loin: 32, reste: .25, portee: 60,
      dispersion: 2.4, dispVisee: .35, gerbe: 2.1, gonfle: .8, fov: 57, fovArme: 45, ligne: .0735, bouche: [.0445, .672], ejection: [.02, .045, .08], etui: 1, pompe: true,
      hanche: { p: [.100, -.148, -.355], r: [.02, .045, .02] }, visee: { p: [0, 0, -.285], r: [0, 0, 0] }, sprint: { p: [.095, -.185, -.40], r: [.10, .86, .20] },
      recul: { z: 2.1, rx: 3.6, ry: .7, rz: 1.2, cam: [1.55, .45], vis: .55 }, eclat: 1.35, poids: 1.1, coudes: [[.25, -.46, -.06], [-.20, -.48, -.38]] },
    fusil: { nom: 'Fusil d’assaut 7,62', calibre: '762', chargeur: 30, degats: 46, plombs: 1, cadence: .1, auto: true, bruit: 95, pres: 60, loin: 220, reste: .6, portee: 300,
      dispersion: 2.3, dispVisee: .16, gonfle: .42, fov: 50, fovArme: 40, ligne: .0905, bouche: [.0365, .636], ejection: [.022, .052, .09], etui: 1,
      hanche: { p: [.100, -.158, -.365], r: [.02, .05, .02] }, visee: { p: [0, 0, -.215], r: [0, 0, 0] }, sprint: { p: [.095, -.195, -.41], r: [.10, .84, .20] },
      recul: { z: 1.25, rx: 1.7, ry: .75, rz: 1.1, cam: [.46, .24], vis: .42 }, eclat: 1, poids: 1, coudes: [[.25, -.46, -.06], [-.20, -.48, -.38]] }
  };
  const IDS = Object.keys(DEF);
  for (const k in DEF) if (DEF[k].visee) DEF[k].visee.p[1] = -DEF[k].ligne;

  /* interpolation cubique monotone entre clés [t, v0…v5] : pas de dépassement, pas d'à-coup */
  function piste(K, t, out) {
    const n = K.length; let i = 0; while (i < n - 2 && t > K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1], h = b[0] - a[0] || 1e-6, u = borne((t - a[0]) / h), u2 = u * u, u3 = u2 * u, p = K[i - 1], q = K[i + 2];
    for (let j = 1; j < a.length; j++) {
      const d = (b[j] - a[j]) / h, d0 = p ? (a[j] - p[j]) / (a[0] - p[0]) : 0, d1 = q ? (q[j] - b[j]) / (q[0] - b[0]) : 0;
      const m0 = p && d0 * d > 0 ? 2 * d0 * d / (d0 + d) : 0, m1 = q && d1 * d > 0 ? 2 * d1 * d / (d1 + d) : 0;
      out[j - 1] = (2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * h * m0 + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * h * m1;
    }
    return out;
  }

  const arme = {}, POSES = {}, RECH = {};
  let mainD = null, mainG = null;

  /* pose déplacée : translation [x,y,a] puis rotation rx autour du point pv [y,a] */
  function deriver(P, dx, dy, da, rx = 0, pv = [0, 0], ry = 0, rz = 0) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), c = V3(0, pv[0], -pv[1]);
    return { p: P.p.clone().sub(c).applyQuaternion(q).add(c).add(V3(dx, dy, -da)), q: q.clone().multiply(P.q), d: P.d, a: P.a };
  }
  const matPose = P => new THREE.Matrix4().compose(P.p, P.q, V3(1, 1, 1));

  function calculerPoses() {
    const D = mainD, G = mainG;
    { /* pistolet, prise à deux mains */
      const crosse = bloc([0, -.04, -.057], [.0146, .055, .0262], .009, 17.4), corps = bloc([0, .035, .015], [.0128, .0245, .1], .003), pont = bloc([0, -.005, .0475], [.0056, .02, .002], .001);
      const g = ens(crosse, corps, pont), paq = ens(bloc([.002, -.041, -.040], [.0265, .036, .0375], .017, 17.4), corps);
      const P = POSES.pistolet = {};
      P.poignee = D.pose(Object.assign(prise(17.4, 26, 1), { c: [0, -.0235, -.054], g, doigts: [{ cible: [-.002, -.003, .0175] }, , , , { cible: [-.0225, .0195, .004] }] }));
      P.appui = G.pose(Object.assign(prise(17.4, 14, -1, -8), { c: [0, -.034, -.036], g: paq, doigts: [, , , , { cible: [-.0245, .0205, .034] }] }));
      const cg = bloc([0, -.045, -.0635], [.0115, .062, .0195], .003, 17), fond = ens(cg, bloc([0, -.0915, -.0705], [.0138, .004, .0272], .002));
      const base = { n: [.05, .955, .29], f: [.45, -.25, .84], c: [0, -.0955, -.072], g: fond, creux: -.066 };
      P.charg = G.pose(Object.assign({}, base, { doigts: [{ max: 62 }, { max: 62 }, { max: 62 }, { max: 62 }, { cible: [-.022, -.078, -.075] }] }));
      const plat = G.pose(Object.assign({}, base, { doigts: [{ max: 14 }, { max: 14 }, { max: 16 }, { max: 20 }, { cible: [-.035, -.097, -.05] }] }));
      P.pousse = plat; P.bas = deriver(P.charg, 0, -.125, -.038); P.poche = deriver(P.charg, -.12, -.36, -.12, .5, [-.09, -.07]);
      const gl = ens(bloc([0, .045, .02], [.0132, .0155, .095], .003), bloc([0, .02, .015], [.0125, .012, .09], .002));
      P.culasse = G.pose({ n: [.42, -.9, .05], f: [.86, .38, .22], c: [-.004, .06, -.048], g: gl, creux: -.074, doigts: [, , , , { cible: [-.0215, .043, -.062] }] });
      P.culasseAr = deriver(P.culasse, 0, 0, -.036);
    }
    { /* fusil d'assaut */
      const poig = bloc([0, -.036, -.0635], [.0156, .055, .0212], .0105, 19), boit = bloc([0, .0275, .05], [.0162, .0172, .145], .002);
      const g = ens(poig, boit), P = POSES.fusil = {};
      P.poignee = D.pose(Object.assign(prise(19, 24, 1), { c: [0, -.0305, -.06], g, doigts: [{ cible: [-.002, -.004, .0185] }, , , , { cible: [-.0265, -.009, -.024] }] }));
      const fut = ens(bloc([0, .031, .335], [.0225, .0212, .0825], .008), bloc([0, .062, .335], [.0178, .0165, .0825], .012));
      P.appui = G.pose({ n: [.33, .94, 0], f: [.80, -.26, .54], c: [.001, .0105, .325], g: fut, creux: -.062, doigts: [, , , , { cible: [-.0345, .031, .392] }] });
      const mg = bloc([0, -.078, .1165], [.0133, .1, .0315], .004, -25), P2 = prise(-25, 22, -1, 6);
      P.charg = G.pose(Object.assign(P2, { c: [0, -.088, .112], g: mg, doigts: [, , , , { cible: [-.024, -.05, .094] }] }));
      P.bas = deriver(P.charg, 0, -.035, .012, .55, [.02, .108]); P.sorti = deriver(P.charg, -.02, -.15, .02, .35, [.02, .108]); P.poche = deriver(P.charg, -.16, -.38, -.16, .4, [-.08, .1]);
      const lev = bloc([.034, .0495, .1215], [.009, .0058, .0058], .005);
      P.levier = D.pose({ n: [-.93, -.28, .22], f: [.12, .1, .98], c: [.0635, .038, .066], g: ens(lev, boit), fixe: true, doigts: [{ cible: [.0345, .056, .1365] }, { cible: [.0335, .0365, .135] }, { max: 62 }, { max: 66 }, { cible: [.042, .078, .098] }] });
      P.levierAr = deriver(P.levier, 0, 0, -.082);
    }
    { /* fusil à pompe */
      const col = bloc([0, .0045, -.088], [.0176, .062, .0228], .0135, 60), boit = bloc([0, .03, .065], [.0178, .0318, .101], .004), g = ens(col, boit), P = POSES.pompe = {};
      P.poignee = D.pose(Object.assign(prise(30, 12, 1), { c: [0, -.014, -.078], g, doigts: [{ cible: [-.002, -.0115, .0185] }, , , , { cible: [.0225, .034, -.030] }] }));
      const fut = ens(bloc([0, .0125, .325], [.0212, .0215, .087], .009), bloc([0, .0445, .4], [.012, .012, .26], .0115));
      P.appui = G.pose({ n: [.33, .94, 0], f: [.80, -.26, .54], c: [.001, -.0095, .318], g: fut, creux: -.062, doigts: [, , , , { cible: [-.0335, .014, .386] }] });
      const ct = bloc([0, -.016, .056], [.0106, .0106, .034], .0102);
      P.trappe = G.pose({ n: [.42, .9, .08], f: [.42, -.24, .87], c: [-.008, -.045, .012], g: ct, fixe: true, creux: -.062, doigts: [{ cible: [.0145, -.0285, .07] }, { cible: [.007, -.0355, .062] }, { max: 58 }, { max: 66 }, { cible: [-.021, -.0165, .05] }] });
      P.pousse = deriver(P.trappe, 0, .0125, .035); P.bas = deriver(P.trappe, -.01, -.045, -.04, .25, [-.02, .05]); P.poche = deriver(P.trappe, -.14, -.34, -.16, .5, [-.04, .02]);
    }
    { /* hache : main droite haute, main gauche au talon */
      const m = (x, y, a) => bloc([0, y, -.012 * Math.sin((y + .115) / .845 * Math.PI * 1.05)], [.0126, .2, .0162], .0098)(x, y, a), P = POSES.hache = {};
      P.poignee = D.pose({ n: [-.94, .0, .34], f: [.34, .34, .88], c: [0, .325, -.012], g: m, doigts: [, , , , { cible: [-.0245, .352, .012] }] });
      P.appui = G.pose({ n: [.86, 0, .50], f: [-.50, .34, .80], c: [0, .015, -.004], g: m, doigts: [, , , , { cible: [.0245, .042, .014] }] });
    }
  }

  /* chorégraphies : arme = décalages [t, x, y, z, rx, ry, rz] ; g, d = poses des mains ; tenu = main gauche porte le chargeur ; culasse, garde = courses 0..1 */
  function calculerPistes() {
    const A = POSES.pistolet, F = POSES.fusil, sons = n => () => son(n);
    const pist = vide => ({
      d: vide ? 2.35 : 1.85, tenu: [.36, 1.22],
      arme: [[0, 0, 0, 0, 0, 0, 0], [.24, -.055, .098, -.015, .34, .10, -.30], [.42, -.055, .110, -.02, .42, .12, -.36], [.85, -.05, .096, -.015, .33, .09, -.28], [1.16, -.055, .102, -.015, .37, .10, -.31], [1.24, -.055, .120, -.02, .43, .10, -.31], [1.42, -.05, .085, .01, .28, .08, -.18]].concat(
        vide ? [[1.62, -.05, .055, .06, .10, .16, -.06], [1.76, -.05, .05, .078, .13, .16, -.08], [1.84, -.05, .055, .05, .04, .13, -.04], [2.3, 0, 0, 0, 0, 0, 0]] : [[1.85, 0, 0, 0, 0, 0, 0]]),
      g: [[0, null], [.28, A.charg], [.36, A.charg], [.50, A.bas], [.72, A.poche], [.84, A.poche], [1.06, A.bas], [1.16, A.charg], [1.22, A.pousse], [1.32, A.pousse]].concat(vide ? [[1.58, A.culasse], [1.64, A.culasse], [1.75, A.culasseAr], [1.80, A.culasseAr], [2.2, A.appui]] : [[1.68, A.appui]]),
      d_: [[0, null], [.1, A.poignee]],
      culasse: vide ? [[0, 1], [1.64, 1], [1.75, 1.06], [1.80, 1.06], [1.845, 0]] : null,
      ev: [[.36, sons('charg_sort')], [1.16, sons('charg_entre')], [1.24, inserer]].concat(vide ? [[1.72, sons('culasse')]] : [])
    });
    const fus = vide => ({
      d: vide ? 3.15 : 2.45, tenu: [.42, 1.66],
      arme: [[0, 0, 0, 0, 0, 0, 0], [.32, -.055, .045, .05, .24, .12, -.42], [.52, -.05, .052, .05, .30, .13, -.48], [1.05, -.05, .038, .05, .22, .11, -.40], [1.42, -.052, .042, .05, .25, .12, -.44], [1.62, -.052, .052, .05, .31, .12, -.46], [1.78, -.05, .042, .05, .22, .1, -.36]].concat(
        vide ? [[2.1, -.045, .02, .045, .06, .06, .16], [2.24, -.045, .018, .066, .09, .07, .19], [2.34, -.045, .02, .035, .02, .05, .14], [3.0, 0, 0, 0, 0, 0, 0]] : [[2.4, 0, 0, 0, 0, 0, 0]]),
      g: [[0, null], [.36, F.charg], [.42, F.charg], [.56, F.bas], [.68, F.sorti], [.92, F.poche], [1.04, F.poche], [1.34, F.sorti], [1.50, F.bas], [1.62, F.charg], [1.72, F.charg], [vide ? 2.06 : 2.18, F.appui]],
      d_: vide ? [[0, null], [.1, F.poignee], [1.78, F.poignee], [2.08, F.levier], [2.12, F.levier], [2.26, F.levierAr], [2.30, F.levierAr], [2.68, F.poignee]] : [[0, null], [.1, F.poignee]],
      culasse: vide ? [[0, 0], [2.12, 0], [2.26, 1], [2.30, 1], [2.35, 0]] : null,
      ev: [[.42, sons('charg_sort')], [1.58, sons('charg_entre')], [1.62, inserer]].concat(vide ? [[2.16, sons('culasse')]] : [])
    });
    RECH.pistolet = [pist(false), pist(true)]; RECH.fusil = [fus(false), fus(true)];
    const B = POSES.pompe, incl = [-.06, .062, .06, .27, .14, -.74], c2 = [-.06, .070, .062, .30, .14, -.76];
    RECH.pompe = {
      debut: { d: .4, arme: [[0, 0, 0, 0, 0, 0, 0], [.4, ...incl]], g: [[0, null], [.36, B.poche], [.4, B.poche]], d_: [[0, null], [.1, B.poignee]], ev: [] },
      boucle: { d: .62, arme: [[0, ...incl], [.3, ...incl], [.42, ...c2], [.62, ...incl]], g: [[0, null], [.05, B.poche], [.26, B.bas], [.34, B.trappe], [.44, B.pousse], [.49, B.pousse], [.62, B.poche]], d_: [[0, B.poignee], [.1, B.poignee]], ev: [[.38, sons('cartouche')], [.44, inserer]], cartouche: [.03, .44] },
      fin: { d: .42, arme: [[0, ...incl], [.42, 0, 0, 0, 0, 0, 0]], g: [[0, null], [.4, B.appui], [.42, B.appui]], d_: [[0, B.poignee], [.1, B.poignee]], ev: [] }
    };
    /* coups de hache : diagonale puis revers */
    const H = POSES.hache, mains = { g: [[0, null], [.1, H.appui]], d_: [[0, null], [.1, H.poignee]] };
    RECH.hache = [
      Object.assign({ d: .84, ev: [[.20, sons('hache_vent')], [.31, coupHache]], arme: [[0, 0, 0, 0, 0, 0, 0], [.19, .035, .10, .10, .62, -.25, -.30], [.24, .035, .10, .10, .60, -.24, -.28], [.31, -.03, .11, -.13, -.62, .22, .42], [.40, -.15, -.08, -.10, -1.35, .42, .78], [.52, -.17, -.13, -.05, -1.42, .42, .80], [.84, 0, 0, 0, 0, 0, 0]] }, mains),
      Object.assign({ d: .88, ev: [[.22, sons('hache_vent')], [.33, coupHache]], arme: [[0, 0, 0, 0, 0, 0, 0], [.21, -.06, .13, .10, .72, .1, .34], [.26, -.06, .13, .10, .70, .1, .34], [.33, .0, .12, -.15, -.60, .0, .30], [.42, .01, -.10, -.10, -1.45, -.05, .30], [.55, .01, -.15, -.05, -1.50, -.05, .28], [.88, 0, 0, 0, 0, 0, 0]] }, mains)
    ];
  }

  /* ================= 5. MOTEUR ================= */

  const son = (n, o) => { if (typeof Sons !== 'undefined' && Sons.jouer) Sons.jouer(n, o); };
  const eff = (f, ...a) => { if (typeof Effets !== 'undefined' && Effets[f]) Effets[f](...a); };
  const sceneA = new THREE.Scene(), camA = new THREE.PerspectiveCamera(54, 1.6, .012, 8);
  const porteur = new THREE.Group(), pivot = new THREE.Group();
  let rendu = null, soleil, ciel, feu, eclair, eclairT = 0, compile = false, E = null;
  let courante = null, cible = null, vis = 0, spr = 0, accr = 0, temps = 0, phase = 0, dernierTir = 9, relache = true, chaleur = 0, solAvant = true, videClic = 0, marche = 0;
  let anim = null, animT = 0, animI = 0, animNom = '', stop = false, pompeT = -1, pompeEv = 0, rangT = 0, rang = 1, coupN = 0, rechVide = false;
  const off = [0, 0, 0, 0, 0, 0], but = [0, 0, 0, 0, 0, 0], base = [0, 0, 0, 0, 0, 0], u1 = [0];
  const inertie = { x: 0, y: 0 }, rs = { z: 0, vz: 0, rx: 0, vrx: 0, ry: 0, vry: 0, rz: 0, vrz: 0, y: 0, vy: 0, cx: 0, vcx: 0, cy: 0, vcy: 0 };
  const _o = V3(), _d = V3(), _dir = V3(), _dr = V3(), _ha = V3(), _p = V3(), _n = V3(), _t = V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _z = V3(0, 0, 1);
  const figeG = { p: V3(), q: new THREE.Quaternion(), d: [] }, figeD = { p: V3(), q: new THREE.Quaternion(), d: [] };
  for (let i = 0; i < 15; i++) { figeG.d.push(new THREE.Quaternion()); figeD.d.push(new THREE.Quaternion()); }

  function figer() {
    for (const [f, m] of [[figeG, mainG], [figeD, mainD]]) { f.p.copy(m.groupe.position); f.q.copy(m.groupe.quaternion); for (let i = 0; i < 15; i++) f.d[i].copy(m.os[i + 1].quaternion); }
  }
  function lancer(nom, a) { figer(); anim = a; animNom = nom; animT = 0; animI = 0; }
  function finir() { anim = null; animNom = ''; animT = 0; }

  /* munitions prélevées au moment où elles entrent dans l'arme : un rechargement interrompu ne perd rien */
  function inserer() { const D = DEF[courante]; if (D && D.calibre) A.charge[courante] += pr(D.calibre, courante === 'pompe' ? 1 : D.chargeur - A.charge[courante]); }
  const reste = c => typeof Survie !== 'undefined' && Survie.compte ? Survie.compte(c) : 1;

  /* place la main selon une liste [t, pose] ; null = attitude au lancement */
  function placer(main, l, t, fige) {
    let i = 0; while (i < l.length - 2 && t > l[i + 1][0]) i++;
    const a = l[i], b = l[i + 1]; main.appliquer(a[1] || fige, b[1] || fige, lisse(a[0], b[0], t));
  }

  function texEclair(langue) {
    const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), im = x.createImageData(n, n);
    for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i += 4) {
      const u = k / n * 2 - 1, v = j / n * 2 - 1; let I;
      if (langue) { const s = (u + 1) / 2, l = (.1 + .42 * Math.sin(Math.min(1, s * 1.5 + .12) * Math.PI) * (1 - s * .5)) * (.65 + fbm(s * 5 + 3, v * 2 + 7, 3, 0, 481) * .8), e = Math.abs(v) / l; I = lisse(1, .1, e) * lisse(1, .45, s) * lisse(0, .03, s) * (.55 + .75 * fbm(s * 7 + 1, v * 7 + 9, 3, 0, 482)); }
      else {
        const r = Math.hypot(u, v), a = Math.atan2(v, u), br = Math.pow(Math.abs(Math.cos(a * 2.5 + .4)), 7) * .55 + Math.pow(Math.abs(Math.cos(a * 4.5 + 1)), 16) * .3 + bruit(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9, 0, 483) * .28, R = .22 + br;
        I = Math.pow(borne(1 - r / R), 1.15) * (.65 + .8 * fbm(u * 5 + 9, v * 5 + 9, 4, 0, 484)) + .9 * Math.pow(borne(1 - r * 3), 1.4) + .13 * Math.pow(borne(1 - r), 2.2);
      }
      I = borne(I * lisse(1, .85, Math.max(Math.abs(u), Math.abs(v))), 0, 1.4);
      im.data[i] = borne(I * 1.9) * 255; im.data[i + 1] = borne(Math.pow(I, 1.45) * 1.35) * 255; im.data[i + 2] = borne(Math.pow(I, 2.6) * .95) * 255; im.data[i + 3] = 255;
    }
    x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }

  /* point de la vue arme (repère caméra, champ propre) → monde */
  function versMonde(p, out) {
    const k = Math.tan(E.cam.fov * DEG / 2) / Math.tan(camA.fov * DEG / 2);
    return out.set(p.x * k, p.y * k, p.z).applyMatrix4(E.cam.matrixWorld);
  }
  function pointArme(x, y, a, out) { return out.set(x, y, -a).applyMatrix4(pivot.matrix); }

  const ZONE = { tete: 4, torse: 1, bras: .55, jambes: .6 };
  const _touche = { z: null, t: 0, point: V3(), zone: '' };
  /* rayon commun aux balles et à la hache : renvoie 0 rien, 1 décor, 2 zombie */
  let _murT = 0, _murMat = ''; const _murP = V3(), _murN = V3();
  function lancerRayon(o, d, max) {
    let r = null; _murT = max;
    if (typeof Monde !== 'undefined' && Monde.rayon) { r = Monde.rayon(o, d, max); if (r) { _murT = r.t; _murMat = r.matiere; _murP.copy(r.point); _murN.copy(r.normale); } }
    const mur = !!r;
    if (typeof Zombies !== 'undefined' && Zombies.rayon) { const z = Zombies.rayon(o, d, _murT); if (z && z.t <= _murT) { _touche.z = z.z; _touche.t = z.t; _touche.zone = z.zone; _touche.point.copy(z.point); _touche.brut = z; return 2; } }
    return mur ? 1 : 0;
  }
  function dispersionActuelle(D) {
    if (!D.dispersion) return 0;
    const mv = lisse(.3, 5, E.vitesse || 0); let h = D.dispersion * (1 + mv * .9) * (E.accroupi ? .65 : 1), v = D.dispVisee * (1 + mv * 3.2) * (E.accroupi ? .7 : 1);
    if (E.auSol === false) { h *= 2; v = v * 3 + 1; }
    return (mix(h, v, vis) + chaleur * mix(1, .55, vis)) * DEG;
  }

  function tirer() {
    const D = DEF[courante], cam = E.cam, viseur = vis; A.charge[courante]--; dernierTir = 0; relache = false;
    cam.updateMatrixWorld(); cam.getWorldPosition(_o); cam.getWorldQuaternion(_q); _dir.set(0, 0, -1).applyQuaternion(_q); _dr.set(1, 0, 0).applyQuaternion(_q); _ha.set(0, 1, 0).applyQuaternion(_q);
    const disp = dispersionActuelle(D), a0 = Math.random() * 6.283, r0 = Math.tan(disp) * Math.sqrt(Math.random()), cx = Math.cos(a0) * r0, cy = Math.sin(a0) * r0;
    let nbChair = 0, nbDur = 0, tete = false, mort = false, touche = false;
    for (let i = 0; i < D.plombs; i++) {
      let gx = cx, gy = cy; if (D.gerbe) { const a = (i + Math.random() * .7) / D.plombs * 6.283 * 2.62, r = Math.tan(D.gerbe * DEG) * Math.sqrt((i + .3) / D.plombs); gx += Math.cos(a) * r; gy += Math.sin(a) * r; }
      _d.copy(_dir).addScaledVector(_dr, gx).addScaledVector(_ha, gy).normalize();
      const k = lancerRayon(_o, _d, D.portee);
      if (k === 2) {
        const deg = D.degats * mix(1, D.reste, borne((_touche.t - D.pres) / (D.loin - D.pres))) * (ZONE[_touche.zone] || 1), res = Zombies.toucher(_touche.brut, deg, _d);
        touche = true; if (_touche.zone === 'tete') tete = true; if (res && res.mort) mort = true;
        if (nbChair++ < 4) eff('sang', _touche.point, _d, D.plombs > 1 ? .45 : _touche.zone === 'tete' ? 1.3 : D.degats / 40);
        if (nbChair === 1) son('impact_chair', { x: _touche.point.x, y: _touche.point.y, z: _touche.point.z });
      } else if (k === 1) {
        eff('impact', _murP, _murN, _murMat, D.plombs > 1 ? .7 : 1);
        if (nbDur++ < 2) son('impact_' + (_murMat === 'verre' ? 'pierre' : _murMat), { x: _murP.x, y: _murP.y, z: _murP.z, vol: D.plombs > 1 ? .7 : 1 });
      }
    }
    if (touche) Evt.emettre('touche', { tete, mort });
    Evt.emettre('bruit', { x: _o.x, z: _o.z, portee: D.bruit });
    son('tir_' + courante, { ton: .97 + Math.random() * .06 });

    /* éclair, fumée, lumière */
    pointArme(0, D.bouche[0], D.bouche[1], _t); versMonde(_t, _p); eff('eclair', _p, _dir, D.eclat); eff('fumee', _p, _dir, D.eclat);
    eclair.position.set(0, D.bouche[0], -D.bouche[1]); eclair.rotation.z = Math.random() * 6.283; const s = D.eclat * (.8 + Math.random() * .45); eclair.scale.set(s, s, s * (.8 + Math.random() * .5)); eclairT = .05;
    feu.position.copy(_t).applyQuaternion(porteur.quaternion); feu.position.addScaledVector(_ha, .05).addScaledVector(_dir, -.06);
    if (!D.pompe) ejecter(D); else { pompeT = -.16; pompeEv = 0; }

    /* recul : impulsions sur les ressorts */
    const R = D.recul, k = mix(1, R.vis, viseur) * (E.accroupi ? .82 : 1), al = () => Math.random() * 2 - 1;
    rs.vz += R.z * mix(1, .8, viseur); rs.vrx += R.rx * k * (.9 + Math.random() * .2); rs.vry += R.ry * al() * k; rs.vrz += R.rz * al() * k;
    rs.vcx += R.cam[0] * mix(1.1, .9, viseur) * (E.accroupi ? .8 : 1) * (.88 + Math.random() * .24); rs.vcy += R.cam[1] * al();
    chaleur = Math.min(chaleur + D.gonfle, D.gonfle * 5);
  }
  function ejecter(D) {
    pointArme(D.ejection[0], D.ejection[1], D.ejection[2], _t); versMonde(_t, _p);
    E.cam.getWorldQuaternion(_q); _n.set(1.7 + Math.random() * .9, 1.25 + Math.random() * .7, .25 + Math.random() * .5); if (D.pompe) _n.multiplyScalar(.8); _n.applyQuaternion(_q); eff('douille', _p, _n, D.calibre);
  }

  function coupHache() {
    const D = DEF.hache, cam = E.cam; cam.updateMatrixWorld(); cam.getWorldPosition(_o); cam.getWorldQuaternion(_q); _dir.set(0, 0, -1).applyQuaternion(_q); _dr.set(1, 0, 0).applyQuaternion(_q); _ha.set(0, 1, 0).applyQuaternion(_q);
    let mieux = null, mt = 9; const mp = _p; let brut = null, zone = '';
    for (const [x, y] of BALAYAGE) { _d.copy(_dir).addScaledVector(_dr, x).addScaledVector(_ha, y).normalize(); if (lancerRayon(_o, _d, D.portee) === 2 && _touche.t < mt - .12) { mt = _touche.t; mieux = _touche.z; brut = _touche.brut; zone = _touche.zone; mp.copy(_touche.point); /* l'objet touché est réutilisé : on relance si ce n'est pas le dernier */ _n.copy(_d); } }
    Evt.emettre('bruit', { x: _o.x, z: _o.z, portee: D.bruit });
    if (mieux !== null) {
      if (lancerRayon(_o, _n, D.portee) === 2) brut = _touche.brut;
      _d.copy(_dir).addScaledVector(_dr, coupN % 2 ? .1 : -.55).addScaledVector(_ha, -.35).normalize();
      const res = Zombies.toucher(brut, D.degats * (ZONE[zone] || 1), _d); eff('sang', mp, _d, 1.2); son('hache_chair', { x: mp.x, y: mp.y, z: mp.z });
      Evt.emettre('touche', { tete: zone === 'tete', mort: !!(res && res.mort) }); rs.vz += .5; rs.vcx -= .25; return;
    }
    if (lancerRayon(_o, _dir, D.portee) === 1) { eff('impact', _murP, _murN, _murMat, 1.3); son('hache_dur', { x: _murP.x, y: _murP.y, z: _murP.z }); rs.vz += 1.1; rs.vrx += 2.5; rs.vcx += .35; Evt.emettre('bruit', { x: _o.x, z: _o.z, portee: 14 }); }
  }
  const BALAYAGE = [[0, 0], [-.14, 0], [.14, 0], [0, -.16], [0, .12], [-.3, -.05], [.3, -.05], [-.1, -.35], [.1, -.35]];

  const pr = (c, n) => (A.prendre ? A.prendre(c, n) | 0 : n);

  function changer(id) { /* la manche s'allonge quand le bras se tend */
    mainD.manche.scale.z = mainG.manche.scale.z = id === 'hache' ? 1.7 : 1.15;
    for (const k of IDS) arme[k].groupe.visible = k === id; courante = id; const v = !!id;
    mainD.groupe.visible = mainG.groupe.visible = mainD.manche.visible = mainG.manche.visible = v;
    if (id) { mainD.appliquer(POSES[id].poignee, POSES[id].poignee, 0); mainG.appliquer(POSES[id].appui, POSES[id].appui, 0); pompeT = -1; dernierTir = 9; chaleur = 0; vis = 0; }
  }

  const _amorti = (o, x, v, k, c, dt) => { o[v] += (-k * o[x] - c * o[v]) * dt; o[x] += o[v] * dt; };

  const A = {
    scene: sceneA, camera: camA, def: DEF, charge: { pistolet: 15, pompe: 6, fusil: 30 }, prendre: null,
    active: null, occupe: false, recul: { x: 0, y: 0 }, fov: 72, fovBase: 72, visee: 0, dispersion: 0,

    creer(r) {
      rendu = r || null; creerMateriaux();
      sceneA.add(porteur); porteur.add(pivot);
      for (const id of IDS) {
        const m = MODELES[id](), g = new THREE.Group(), o = arme[id] = { groupe: g };
        for (const k in m) { o[k] = m[k].fin(k); g.add(o[k]); }
        g.visible = false; pivot.add(g);
      }
      mainD = new Main(1).construire(MA.cuir, MA.manche); mainG = new Main(-1).construire(MA.cuir, MA.manche);
      pivot.add(mainD.groupe, mainG.groupe); porteur.add(mainD.manche, mainG.manche);
      calculerPoses(); calculerPistes();
      for (const k of ['pistolet', 'fusil']) arme[k].invCharg = matPose(POSES[k].charg).invert();
      arme.pompe.invCart = matPose(POSES.pompe.trappe).invert().multiply(new THREE.Matrix4().makeTranslation(0, -.016, -.056));
      for (const k of ['pistolet', 'fusil']) arme[k].charg.matrixAutoUpdate = false; arme.pompe.cartouche.matrixAutoUpdate = false; arme.pompe.cartouche.visible = false;

      soleil = new THREE.DirectionalLight(0xffffff, 0); soleil.castShadow = true; soleil.shadow.mapSize.set(1024, 1024); const s = soleil.shadow.camera; s.left = s.bottom = -.62; s.right = s.top = .62; s.near = .5; s.far = 4; soleil.shadow.bias = -.0012; soleil.shadow.normalBias = .0015; soleil.shadow.radius = 2;
      ciel = new THREE.HemisphereLight(0xffffff, 0x555044, .4); feu = new THREE.PointLight(C(0xffb469), 0, 2.2, 2); sceneA.add(soleil, soleil.target, ciel, feu);
      const face = new THREE.MeshBasicMaterial({ map: texEclair(false), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, color: new THREE.Color(2.6, 2.6, 2.6) }), flanc = face.clone(); flanc.map = texEclair(true); flanc.side = THREE.DoubleSide;
      eclair = new THREE.Group(); const p0 = new THREE.Mesh(new THREE.PlaneBufferGeometry(.30, .30), face); p0.position.z = -.015; eclair.add(p0);
      for (let i = 0; i < 2; i++) { const l = new THREE.Mesh(new THREE.PlaneBufferGeometry(.30, .15), flanc); l.rotation.set(0, Math.PI / 2, 0); l.position.z = -.14; const h = new THREE.Group(); h.rotation.z = i * Math.PI / 2; h.add(l); eclair.add(h); }
      eclair.traverse(o => { o.frustumCulled = false; }); eclair.visible = false; pivot.add(eclair);
      changer(null); return A;
    },

    /* copie autonome, couchée sur le flanc, posée sur y = 0 et centrée */
    modele(id) {
      if (!arme[id]) return new THREE.Group();
      if (!MS) { MS = {}; for (const k in MA) { const s = MA[k], m = MS[k] = s.clone(); m.userData = { ech: s.userData.ech }; m.skinning = false; if (s.userData.usure) usable(m, ...s.userData.usure); m.envMapIntensity = s.envMapIntensity * .8; } }
      const g = new THREE.Group(), i = new THREE.Group(), o = arme[id]; g.name = 'arme_' + id; g.add(i);
      if (!o.sol) { /* une seule géométrie par matériau, partagée entre tous les exemplaires */
        const l = {}; for (const k in o) if (o[k] && o[k].isGroup && k !== 'groupe' && k !== 'cartouche') for (const m of o[k].children) (l[m.name] = l[m.name] || []).push(m.geometry);
        o.sol = {}; for (const k in l) { const b = new THREE.BufferGeometry(); for (const [n, t] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]]) { let nb = 0; for (const q of l[k]) nb += q.attributes[n].array.length; const f = new Float32Array(nb); nb = 0; for (const q of l[k]) { f.set(q.attributes[n].array, nb); nb += q.attributes[n].array.length; } b.setAttribute(n, new THREE.BufferAttribute(f, t)); } o.sol[k] = b; }
      }
      for (const k in o.sol) { const m = new THREE.Mesh(o.sol[k], MS[k]); m.castShadow = m.receiveShadow = true; i.add(m); }
      i.rotation.z = Math.PI / 2; if (id === 'hache') i.rotation.set(0, Math.PI / 2, Math.PI / 2, 'YXZ');
      const b = new THREE.Box3().setFromObject(i), c = b.getCenter(V3()); i.position.set(-c.x, -b.min.y, -c.z); return g;
    },

    equiper(id) {
      id = arme[id] ? id : null; if (id === cible) return; cible = id; A.active = id;
      stop = false; finir(); figer(); rangT = 0; if (!courante) { changer(id); rang = 1; } else son('ramasser', { vol: .25 });
    },

    recharger() {
      const id = courante, D = DEF[id]; if (!id || !D.calibre || anim || cible !== id || rang > .2 || pompeT > -1 || A.charge[id] >= D.chargeur) return false;
      if (!reste(D.calibre)) { if (temps - videClic > .5) { son('vide', { vol: .5 }); videClic = temps; } return false; }
      rechVide = A.charge[id] === 0; stop = false;
      if (id === 'pompe') lancer('recharge', RECH.pompe.debut); else lancer('recharge', RECH[id][rechVide ? 1 : 0]);
      return true;
    },

    maj(dt, e) {
      E = e; temps += dt; if (dt <= 0) return; dt = Math.min(dt, .1);
      const cam = e.cam; cam.getWorldQuaternion(_q); porteur.quaternion.copy(_q); camA.quaternion.copy(_q);
      /* ----- lumière ----- */
      const omb = e.ombre === undefined ? 1 : e.ombre;
      if (e.soleil) {
        soleil.color.copy(e.soleil.color); soleil.intensity = e.soleil.intensity * omb; _t.copy(e.soleil.position); if (e.soleil.target) _t.sub(e.soleil.target.position); _t.normalize();
        soleil.target.position.set(0, -.12, -.42).applyQuaternion(_q); soleil.position.copy(soleil.target.position).addScaledVector(_t, 2); soleil.shadow.autoUpdate = soleil.intensity > .01 && !!courante; soleil.target.updateMatrixWorld();
      }
      if (e.ciel) { ciel.color.copy(e.ciel.color); if (e.ciel.groundColor) ciel.groundColor.copy(e.ciel.groundColor); ciel.intensity = e.ciel.intensity * mix(.72, 1, omb) + (e.lampe ? .22 * e.lampe : 0); }
      if (e.env && sceneA.environment !== e.env) sceneA.environment = e.env;
      if (!compile && rendu && e.env) { compile = true; rendu.compile(sceneA, camA); }

      /* ----- rangement / sortie ----- */
      if (cible !== courante) { rang += dt / .24; if (rang >= 1) { rang = 1; changer(cible); } } else if (courante) rang = Math.max(0, rang - dt / (.42 * DEF[courante].poids));
      const id = courante, D = id && DEF[id];
      dernierTir += dt; chaleur *= Math.exp(-dt * 5.5); const pret = id && rang < .06 && cible === id && !e.bloque;

      /* ----- entrées ----- */
      if (!e.tir) relache = true;
      const sprint = !!e.sprint && (e.vitesse || 0) > 1 && !e.viser && !anim;
      if (pret && e.tir) {
        if (id === 'hache') { if (!anim && spr < .5) { lancer('coup', RECH.hache[coupN++ % 2]); } }
        else if (animNom === 'recharge' && id === 'pompe' && A.charge.pompe > 0 && relache) { stop = true; relache = false; }
        else if (!anim && spr < .3 && pompeT <= -1 && dernierTir >= D.cadence && (D.auto || relache)) {
          if (A.charge[id] > 0) tirer(); else if (relache) { relache = false; dernierTir = .0 + D.cadence - .2; son('vide'); videClic = temps; }
        }
      }
      if (pret && e.viser && animNom === 'recharge' && id === 'pompe' && A.charge.pompe > 0) stop = true;

      /* ----- chronologie en cours ----- */
      let tenu = false, cart = false; for (let i = 0; i < 6; i++) but[i] = 0; let cul = 0;
      if (anim && id) {
        animT += dt;
        while (anim && animI < anim.ev.length && animT >= anim.ev[animI][0]) anim.ev[animI++][1]();
        if (animT >= anim.d) {
          const R = RECH.pompe;
          if (animNom === 'recharge' && id === 'pompe' && anim !== R.fin) {
            const encore = !stop && A.charge.pompe < D.chargeur && reste(D.calibre) > 0;
            if (encore) lancer('recharge', R.boucle); else { lancer('recharge', R.fin); if (rechVide && A.charge.pompe > 0) { pompeT = -.30; pompeEv = 1; } }
          } else finir();
        }
      }
      if (anim && id) {
        piste(anim.arme, animT, but); placer(mainG, anim.g, animT, figeG); placer(mainD, anim.d_, animT, figeD);
        if (anim.tenu) tenu = animT > anim.tenu[0] && animT < anim.tenu[1]; if (anim.cartouche) cart = animT > anim.cartouche[0] && animT < anim.cartouche[1];
        if (anim.culasse) cul = piste(anim.culasse, animT, u1)[0];
      } else if (id) { mainG.appliquer(POSES[id].appui, POSES[id].appui, 0); mainD.appliquer(POSES[id].poignee, POSES[id].poignee, 0); }
      const suit = 1 - Math.exp(-dt * (id === 'hache' ? 45 : 26)); for (let i = 0; i < 6; i++) off[i] += (but[i] - off[i]) * suit;

      /* ----- visée, sprint, démarche ----- */
      const veutViser = pret && e.viser && id !== 'hache' && !anim && spr < .6; vis += ((veutViser ? 1 : 0) - vis) * (1 - Math.exp(-dt * (veutViser ? 13 : 15) / (D ? D.poids : 1))); if (veutViser && vis > .998) vis = 1; if (!veutViser && vis < .002) vis = 0;
      spr += ((sprint ? 1 : 0) - spr) * (1 - Math.exp(-dt * 8.5)); accr += ((e.accroupi ? 1 : 0) - accr) * (1 - Math.exp(-dt * 8));
      const v = e.auSol === false ? 0 : e.vitesse || 0; marche += (lisse(.2, 3.4, v) - marche) * (1 - Math.exp(-dt * 7)); phase += dt * (1.2 + v * 2.05) * (v > .2 ? 1 : 0);
      if (e.auSol !== undefined) { if (e.auSol && !solAvant) rs.vy -= .75; if (!e.auSol && solAvant) rs.vy += .28; solAvant = e.auSol; }
      const nx = borne((e.sensX || 0) / dt / 2600, -1, 1), ny = borne((e.sensY || 0) / dt / 2600, -1, 1), li = 1 - Math.exp(-dt * 9); inertie.x += (nx - inertie.x) * li; inertie.y += (ny - inertie.y) * li;

      /* ----- ressorts ----- */
      const np = Math.max(1, Math.ceil(dt / .006)), h = dt / np;
      for (let i = 0; i < np; i++) { _amorti(rs, 'z', 'vz', 330, 27, h); _amorti(rs, 'rx', 'vrx', 230, 21, h); _amorti(rs, 'ry', 'vry', 210, 19, h); _amorti(rs, 'rz', 'vrz', 200, 17, h); _amorti(rs, 'y', 'vy', 170, 17, h); _amorti(rs, 'cx', 'vcx', 68, 14.5, h); _amorti(rs, 'cy', 'vcy', 68, 14.5, h); }
      const souffle = vis * (e.accroupi ? .45 : 1) * (1 + marche * 1.6);
      /* recul.y = tangage (positif : vers le haut), recul.x = lacet ; décalages à ajouter au regard, pas des incréments */
      A.recul.y = rs.cx + souffle * (Math.sin(temps * 1.35) * .0016 + Math.sin(temps * .57 + 1) * .0011); A.recul.x = rs.cy + souffle * (Math.sin(temps * .83 + 2) * .0015 + Math.sin(temps * 1.9) * .0005);

      if (id) {
        /* ----- assemblage de la pose ----- */
        const H = D.hanche, S = D.sprint, T = D.visee || H, vq = vis * vis * (3 - 2 * vis), libre = 1 - vq * .94, sp = lisse(0, 1, spr);
        for (let i = 0; i < 3; i++) { base[i] = mix(mix(H.p[i], T.p[i], vq), S.p[i], sp); base[i + 3] = mix(mix(H.r[i], T.r[i], vq), S.r[i], sp); }
        const am = marche * libre * mix(1, 2.1, sp) * mix(1, .6, accr), sn = Math.sin(phase), cs = Math.cos(phase * 2);
        base[0] += sn * .0085 * am - inertie.x * .016 * libre; base[1] += (cs * .0052 - .003) * am + inertie.y * .012 * libre + rs.y * .1 * libre + Math.sin(temps * 1.35) * .0014 * libre - accr * .008 * libre;
        base[2] += rs.z + accr * .015 * libre; base[3] += Math.sin(phase * 2 + .6) * .010 * am + inertie.y * .055 * libre + Math.sin(temps * 1.35 + .8) * .0026 * libre + rs.y * .35 * libre + rs.rx * mix(1, .8, vq);
        base[4] += sn * .012 * am + inertie.x * .075 * libre + rs.ry; base[5] += sn * .022 * am - inertie.x * .06 * libre + rs.rz;
        /* léger dévers pendant la montée en visée */
        base[5] += Math.sin(vis * Math.PI) * .05; base[1] -= Math.sin(vis * Math.PI) * .006;
        const rg = rang * rang * (3 - 2 * rang); base[1] -= rg * .34; base[2] += rg * .05; base[3] -= rg * (id === 'hache' ? .5 : .75); base[4] += rg * .3; base[5] += rg * .12;
        pivot.position.set(base[0] + off[0], base[1] + off[1], base[2] + off[2]); _e.set(base[3] + off[3], base[4] + off[4], base[5] + off[5]); pivot.quaternion.setFromEuler(_e);

        /* ----- pièces mobiles ----- */
        const o = arme[id];
        if (id === 'pistolet') { const t = dernierTir; let c = t < .022 ? t / .022 : 1 - lisse(.022, .075, t); if (A.charge.pistolet === 0 && !anim) c = t < .022 ? t / .022 : 1; if (anim && anim.culasse) c = cul; else if (anim && rechVide) c = 1; o.culasse.position.z = c * .036; o.chien.rotation.x = 0; o.chien.position.set(0, -.004 * c, .003 * c); }
        else if (id === 'fusil') { const t = dernierTir; const c = anim && anim.culasse ? cul : t < .028 ? t / .028 : 1 - lisse(.028, .075, t); o.culasse.position.z = c * .082; }
        let gz = 0;
        if (id === 'pompe') {
          if (pompeT > -1) { pompeT += dt; if (pompeT > 0 && pompeEv < 2) { if (pompeEv === 0) ejecter(D); pompeEv = 2; son('pompe_action'); }
            const t = pompeT; gz = t <= 0 ? 0 : t < .15 ? lisse(0, .15, t) : t < .2 ? 1 : 1 - lisse(.2, .38, t); if (t > .42) pompeT = -1; }
          else if (dernierTir < .02) gz = 0;
          o.garde.position.z = gz * .078; o.culasse.position.z = gz * .066; mainG.groupe.position.z += gz * .078; const k = Math.sin(borne(pompeT / .4) * Math.PI) * (pompeT > 0 ? 1 : 0); pivot.rotation.x += k * .035; pivot.rotation.z -= k * .05; pivot.position.y -= k * .008;
          o.cartouche.visible = cart; if (cart) { mainG.groupe.updateMatrix(); o.cartouche.matrix.multiplyMatrices(mainG.groupe.matrix, o.invCart); }
        }
        if (o.charg) { if (tenu) { mainG.groupe.updateMatrix(); o.charg.matrix.multiplyMatrices(mainG.groupe.matrix, o.invCharg); } else o.charg.matrix.identity(); }
        const pr0 = id !== 'hache' && !anim ? Math.max(lisse(.13, .03, dernierTir), pret && e.tir && spr < .3 ? 1 : 0) : 0;
        if (o.detente) { o.detente.position.z = pr0 * .0022; _q2.setFromAxisAngle(mainD.d[0].axe, pr0 * .1); mainD.os[2].quaternion.multiply(_q2); }
        if (sp > .01 && o.detente) { _q2.setFromAxisAngle(mainD.d[0].axe, -.12 * sp); mainD.os[2].quaternion.multiply(_q2); }
        pivot.updateMatrix();

        /* ----- manches : du poignet vers le coude ----- */
        for (let i = 0; i < 2; i++) {
          const m = i ? mainG : mainD, g = m.manche, c = D.coudes[i]; m.groupe.updateMatrix(); _m2.multiplyMatrices(pivot.matrix, m.groupe.matrix); g.position.set(0, 0, .008).applyMatrix4(_m2);
          _t.set(c[0], c[1], c[2]).addScaledVector(g.position, .25); _t.sub(g.position).normalize(); _n.set(0, 0, 1).transformDirection(_m2); _t.lerp(_n, .3).normalize();
          /* roulis de la manche accordé à la main */
          _q2.setFromUnitVectors(_n, _t); g.quaternion.setFromRotationMatrix(_m2).premultiply(_q2);
        }
      }
      /* ----- éclair de bouche ----- */
      if (eclairT > 0) { eclairT -= dt; const k = borne(eclairT / .05); feu.intensity = 3.2 * k; eclair.visible = eclairT > .012 && !!id; } else { eclair.visible = false; feu.intensity = 0; }

      /* ----- sorties ----- */
      A.visee = vis; A.occupe = !!anim || rang > .06 || cible !== courante; A.dispersion = id ? dispersionActuelle(D) : 0; A.fov = id ? mix(A.fovBase, Math.min(D.fov, A.fovBase), vis * vis * (3 - 2 * vis)) : A.fovBase;
      const fa = id ? mix(id === 'hache' ? D.fovArme : 54, D.fovArme, vis * vis * (3 - 2 * vis)) : 54; if (Math.abs(camA.fov - fa) > .001 || camA.aspect !== cam.aspect) { camA.fov = fa; camA.aspect = cam.aspect || 1.6; camA.updateProjectionMatrix(); }
    },

    reset() { finir(); cible = null; A.active = null; rang = 1; changer(null); A.charge.pistolet = 15; A.charge.pompe = 6; A.charge.fusil = 30; for (const k in rs) rs[k] = 0; vis = spr = 0; }
  };
  /* accès de mise au point, utilisé par test/armes.html */
  A._ = { POSES, RECH, pivot, porteur, arme, MA, main: () => [mainD, mainG], etat: () => ({ anim: animNom, animT, rang, vis, spr, pompeT }) };
  return A;
})();
