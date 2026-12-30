'use strict';
/* Effets : particules, impacts, sang, flaques, douilles, lumière de tir.
   Tout vit dans des réserves de taille fixe : aucune allocation pendant le jeu. */

const Effets = (() => {
  const N = 900, NB_TROUS = 72, NB_SANG = 96, NB_DOUILLES = 22;
  const FUMEE = 0, GOUTTE = 1, ETINCELLE = 2, ECLAT = 3;
  const ATTR = ['position', 'aCoul', 'aForme'];
  let scene = null, points = null, lampe = null, lampeT = 0, trous = null, sang = null, douilles = null, vivantes = 0;
  const alea = hasard(90210), pm = a => (alea() * 2 - 1) * a;

  /* particules : tableaux parallèles, les vivantes sont toujours en tête */
  const P = new Float32Array(N * 3), V = new Float32Array(N * 3), K = new Float32Array(N * 4), S = new Float32Array(N * 3);
  const T0 = new Float32Array(N), T1 = new Float32Array(N), AGE = new Float32Array(N), VIE = new Float32Array(N), GR = new Float32Array(N), FR = new Float32Array(N), OP = new Float32Array(N), ROT = new Float32Array(N), SOL = new Float32Array(N);
  const TACHE = new Uint8Array(N), GENRE = new Uint8Array(N);

  const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
  const lum = new THREE.Color(1, 1, 1);
  const monde = f => typeof Monde !== 'undefined' && typeof Monde[f] === 'function';
  const solEn = (x, z, y) => monde('sol') ? Monde.sol(x, z, y) : monde('hauteur') ? Monde.hauteur(x, z) : 0;

  function particule(genre, x, y, z, vx, vy, vz, r, g, b, op, t0, t1, vie, gr, fr, sol, tache) {
    let i = vivantes;
    if (i >= N) i = Math.floor(alea() * N); else vivantes++;
    const a = i * 3, k = i * 4;
    P[a] = x; P[a + 1] = y; P[a + 2] = z; V[a] = vx; V[a + 1] = vy; V[a + 2] = vz;
    K[k] = r; K[k + 1] = g; K[k + 2] = b; K[k + 3] = op;
    OP[i] = op; T0[i] = t0; T1[i] = t1; AGE[i] = 0; VIE[i] = vie; GR[i] = gr; FR[i] = fr; SOL[i] = sol; TACHE[i] = tache ? 1 : 0; GENRE[i] = genre; ROT[i] = alea() * 6.28;
  }
  function copier(d, s) {
    for (let j = 0; j < 3; j++) { P[d * 3 + j] = P[s * 3 + j]; V[d * 3 + j] = V[s * 3 + j]; }
    for (let j = 0; j < 4; j++) K[d * 4 + j] = K[s * 4 + j];
    T0[d] = T0[s]; T1[d] = T1[s]; AGE[d] = AGE[s]; VIE[d] = VIE[s]; GR[d] = GR[s]; FR[d] = FR[s]; OP[d] = OP[s]; ROT[d] = ROT[s]; SOL[d] = SOL[s]; TACHE[d] = TACHE[s]; GENRE[d] = GENRE[s];
  }

  /* ---------- textures ---------- */
  function toile(l, h) { const c = document.createElement('canvas'); c.width = l; c.height = h; return c; }
  /* remplit une case d'atlas pixel par pixel ; f(x,y in -1..1, o=[r,g,b,a]) */
  function caseAtlas(ctx, cx, cy, n, f) {
    const im = ctx.createImageData(n, n), o = [0, 0, 0, 0];
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) {
      o[3] = 0; f((x + .5) / n * 2 - 1, (y + .5) / n * 2 - 1, o);
      im.data[i] = borne(o[0]) * 255; im.data[i + 1] = borne(o[1]) * 255; im.data[i + 2] = borne(o[2]) * 255; im.data[i + 3] = borne(o[3]) * 255;
    }
    ctx.putImageData(im, cx * n, cy * n);
  }
  function texture(c, srgb) { const t = new THREE.CanvasTexture(c); if (srgb) t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; }

  function atlasParticules() {
    const n = 128, c = toile(n * 2, n * 2), x = c.getContext('2d');
    caseAtlas(x, 0, 0, n, (u, v, o) => { const r = Math.hypot(u, v), b = fbm(u * 2.5 + 9, v * 2.5 + 9, 5, 0, 301); o[0] = o[1] = o[2] = .72 + b * .5; o[3] = lisse(1, .1, r + (b - .5) * .9) * lisse(1, .8, r); });
    caseAtlas(x, 1, 0, n, (u, v, o) => { const r = Math.hypot(u * 1.25, v) + (bruit(u * 3 + 5, v * 3 + 5, 0, 302) - .5) * .35; o[0] = o[1] = o[2] = .7 + lisse(.5, 0, Math.hypot(u + .25, v + .25)) * .6; o[3] = lisse(.75, .5, r); });
    caseAtlas(x, 0, 1, n, (u, v, o) => { const r = Math.hypot(u, v); o[0] = o[1] = o[2] = 1; o[3] = Math.pow(borne(1 - r), 2.2); });
    caseAtlas(x, 1, 1, n, (u, v, o) => { const d = Math.max(Math.abs(u * .9 + v * .25) - .75, Math.abs(v - u * .2) - .28 - .15 * bruit(u * 4 + 7, 3, 0, 303)); o[0] = o[1] = o[2] = .75 + v * .8; o[3] = lisse(.06, 0, d); });
    return texture(c, false);
  }
  function atlasTrous() {
    const n = 128, c = toile(n * 4, n * 2), x = c.getContext('2d');
    /* un trou sombre, une lèvre, des éclats autour */
    const trou = (R, bord, tr, tv, tb, cr, cg, cb, etoile, graine) => (u, v, o) => {
      const a = Math.atan2(v, u), r = Math.hypot(u, v), irr = bruit(Math.cos(a) * 2.2 + 9, Math.sin(a) * 2.2 + 9, 0, graine), fin = bruit(u * 18 + 40, v * 18 + 40, 0, graine + 1);
      const e = r / (R * (.8 + irr * .5)), g = r / (bord * (.45 + irr * 1.1 + etoile * Math.pow(Math.abs(Math.sin(a * 2.5 + irr * 4)), 6)));
      const noir = lisse(1.1, .75, e), k = .65 + fin * .6;
      o[0] = mix(cr * k, tr, noir); o[1] = mix(cg * k, tv, noir); o[2] = mix(cb * k, tb, noir);
      o[3] = Math.max(noir, lisse(1, .55, g + fin * .25) * .92);
    };
    caseAtlas(x, 0, 0, n, trou(.2, .75, .05, .035, .025, .2, .15, .1, .3, 310));
    caseAtlas(x, 1, 0, n, (u, v, o) => { trou(.2, .42, .035, .022, .015, .6, .43, .26, .2, 320)(u, v, o); const f = lisse(.5, .1, Math.abs(v) * 7 + (bruit(u * 5 + 3, v * 40 + 60, 0, 322) - .3)) * lisse(.95, .3, Math.abs(u)); if (f > o[3]) { o[0] = .5; o[1] = .35; o[2] = .21; o[3] = f * .9; } });
    caseAtlas(x, 2, 0, n, (u, v, o) => { const r = Math.hypot(u, v); trou(.24, .4, .02, .02, .02, .62, .61, .58, .05, 330)(u, v, o); const h = lisse(.75, .35, r) * .5; if (o[3] < h) { o[0] = o[1] = o[2] = .16; o[3] = h; } });
    caseAtlas(x, 3, 0, n, trou(.17, .78, .12, .11, .1, .66, .62, .55, .35, 340));
    caseAtlas(x, 0, 1, n, (u, v, o) => { const a = Math.atan2(v, u), r = Math.hypot(u, v); let f = 0; for (let i = 0; i < 11; i++) { const b = i * .571 + alea2(i, 1, 350) * .4, d = Math.abs(Math.sin((a - b) / 2)) * r * 2 + bruit(r * 9 + i * 7, i, 0, 351) * .02; if (Math.cos(a - b) > 0) f = Math.max(f, lisse(.022, .004, d) * lisse(.55 + alea2(i, 2, 350) * .45, .2, r)); } const an = lisse(.03, .008, Math.abs(r - .32 - bruit(a * 2 + 9, 1, 0, 352) * .08)) * .6; const t = lisse(.12, .08, r); f = Math.max(f, an); o[0] = o[1] = o[2] = t > .5 ? .03 : .85; o[3] = Math.max(f * .85, t); });
    return texture(c, true);
  }
  function atlasSang() {
    const n = 256, c = toile(n * 2, n * 2), x = c.getContext('2d');
    const rouge = (o, e, k) => { o[0] = mix(.2, .33, e) * k; o[1] = mix(.012, .03, e) * k; o[2] = mix(.012, .025, e) * k; };
    /* flaque */
    caseAtlas(x, 0, 0, n, (u, v, o) => { const r = Math.hypot(u, v) + (fbm(u * 2 + 20, v * 2 + 20, 4, 0, 360) - .5) * .75, b = lisse(.6, .74, r); rouge(o, b * .4, .85 + bruit(u * 6 + 9, v * 6 + 9, 0, 361) * .25); o[3] = lisse(.78, .74, r) * .97; });
    /* éclaboussures : tache centrale et gouttes projetées */
    const gouttes = (graine, nb, centre) => { const g = []; const h = hasard(graine); for (let i = 0; i < nb; i++) { const a = h() * 6.283, d = .15 + Math.pow(h(), .7) * .75; g.push([Math.cos(a) * d, Math.sin(a) * d, (.012 + Math.pow(h(), 3) * .075) * (1.15 - d * .6), a + (h() - .5) * 1.3, 1 + h() * 1.7]); }
      return (u, v, o) => { let d = Math.hypot(u, v) - centre * (.55 + bruit(Math.atan2(v, u) * 2.4 + 20, graine, 0, 362) * .9); for (const q of g) { const dx = u - q[0], dy = v - q[1], ca = Math.cos(q[3]), sa = Math.sin(q[3]), l = (dx * ca + dy * sa) / q[4], t = -dx * sa + dy * ca; d = Math.min(d, Math.hypot(l, t) - q[2]); } rouge(o, lisse(-.03, 0, d), .8 + bruit(u * 9 + 30, v * 9 + 30, 0, 363) * .35); o[3] = lisse(.006, -.006, d) * .95; }; };
    caseAtlas(x, 1, 0, n, gouttes(71, 80, .26)); caseAtlas(x, 0, 1, n, gouttes(172, 110, .14)); caseAtlas(x, 1, 1, n, gouttes(33, 14, .3));
    return texture(c, true);
  }

  /* ---------- décalcomanies instanciées ---------- */
  function Decal(tex, nb, cols, ligs, rug, env) {
    const g = new THREE.PlaneBufferGeometry(1, 1), info = new THREE.InstancedBufferAttribute(new Float32Array(nb * 3), 3);
    info.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aInfo', info);
    const mt = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, roughness: rug, metalness: 0, envMapIntensity: env });
    const kx = (1 / cols).toFixed(4), ky = (1 / ligs).toFixed(4);
    mt.onBeforeCompile = s => {
      s.vertexShader = 'attribute vec3 aInfo;\nvarying float vOpa;\n' + s.vertexShader.replace('#include <uv_vertex>', `vUv = uv * vec2(${kx}, ${ky}) + aInfo.xy; vOpa = aInfo.z;`);
      s.fragmentShader = 'varying float vOpa;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vOpa;');
    };
    mt.customProgramCacheKey = () => 'effets_decal_' + kx + ky;
    const im = new THREE.InstancedMesh(g, mt, nb); im.frustumCulled = false; im.receiveShadow = true; im.count = 0; im.renderOrder = 2;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return { im, info, nb, cols, ligs, suiv: 0 };
  }
  /* pose une décalcomanie à plat sur la normale ; renvoie son indice */
  function coller(d, pt, n, taille, etire, cas, opa, ecart = .004) {
    const i = d.suiv; d.suiv = (i + 1) % d.nb; d.im.count = Math.max(d.im.count, i + 1);
    _q.setFromUnitVectors(_z, n); _q2.setFromAxisAngle(_z, alea() * 6.283); _q.multiply(_q2);
    _v.copy(pt).addScaledVector(n, ecart); _e.set(taille * etire, taille, 1);
    d.im.setMatrixAt(i, _m.compose(_v, _q, _e)); d.im.instanceMatrix.needsUpdate = true;
    d.info.setXYZ(i, (cas % d.cols) / d.cols, 1 - (Math.floor(cas / d.cols) + 1) / d.ligs, opa); d.info.needsUpdate = true;
    return i;
  }
  function pente(x, z, y, s) {
    const e = .25; s.set(solEn(x - e, z, y) - solEn(x + e, z, y), 2 * e, solEn(x, z - e, y) - solEn(x, z + e, y));
    if (Math.abs(s.x) > .5 || Math.abs(s.z) > .5) s.set(0, 1, 0); /* bord de meuble ou de marche */
    return s.normalize();
  }

  /* ---------- douilles ---------- */
  function Douilles(profil, mat, teinte) {
    const g = new THREE.LatheBufferGeometry(profil.map(p => new THREE.Vector2(p[0], p[1])), 12);
    const c = new Float32Array(g.attributes.position.count * 3), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { const t = teinte(pos.getY(i)); c[i * 3] = t[0]; c[i * 3 + 1] = t[1]; c[i * 3 + 2] = t[2]; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const im = new THREE.InstancedMesh(g, mat, NB_DOUILLES); im.count = 0; im.frustumCulled = false; im.castShadow = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const e = []; for (let i = 0; i < NB_DOUILLES; i++) e.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), axe: new THREE.Vector3(1, 0, 0), w: 0, actif: false, rebonds: 0 });
    scene.add(im); return { im, e, suiv: 0, r: profil[1][0] };
  }

  /* ---------- flaques ---------- */
  const flaques = []; for (let i = 0; i < 12; i++) flaques.push({ i: -1, t: 0, d: 1, r: 0, p: new THREE.Vector3(), q: new THREE.Quaternion() });
  let flaqueSuiv = 0;

  const E = {
    pret: false,
    creer(sc) {
      scene = sc;
      const g = new THREE.BufferGeometry();
      const at = (nom, tab, n) => { const a = new THREE.BufferAttribute(tab, n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(nom, a); };
      at('position', P, 3); at('aCoul', K, 4); at('aForme', S, 3); g.setDrawRange(0, 0);
      const mt = new THREE.ShaderMaterial({
        uniforms: { uTex: { value: atlasParticules() }, uEch: { value: 800 }, uLum: { value: lum }, uBrume: { value: new THREE.Color(.5, .5, .5) }, uDens: { value: 0 } },
        vertexShader: `attribute vec4 aCoul; attribute vec3 aForme; uniform float uEch; uniform float uDens;
varying vec4 vC; varying vec3 vF; varying float vB;
void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; float d = max(-m.z, .05);
gl_PointSize = min(aForme.x * uEch / d, 900.); vC = aCoul; vC.a *= smoothstep(.12, .55, d); vF = aForme; vB = 1. - exp(-uDens * uDens * d * d); }`,
        fragmentShader: `uniform sampler2D uTex; uniform vec3 uLum; uniform vec3 uBrume; varying vec4 vC; varying vec3 vF; varying float vB;
void main(){ vec2 p = gl_PointCoord - .5; float s = sin(vF.z), c = cos(vF.z); p = mat2(c, s, -s, c) * p; if (max(abs(p.x), abs(p.y)) > .49) discard;
vec2 cas = vec2(mod(vF.y, 2.), 1. - floor(vF.y / 2.)); vec4 t = texture2D(uTex, (p + .5 + cas) * .5);
float feu = step(1.5, vF.y) * step(vF.y, 2.5); float a = t.a * vC.a; if (a < .004) discard;
vec3 k = vC.rgb * t.rgb * mix(uLum, vec3(1.), feu); k = mix(k, uBrume * (1. - feu), vB); gl_FragColor = vec4(k, a);
#include <tonemapping_fragment>
#include <encodings_fragment>
gl_FragColor.rgb *= a; gl_FragColor.a = a * (1. - feu); }`,
        transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation
      });
      points = new THREE.Points(g, mt); points.frustumCulled = false; points.renderOrder = 5;
      const td = new THREE.Vector2();
      points.onBeforeRender = (r, s, cam) => {
        const rt = r.getRenderTarget(); if (rt) td.set(rt.width, rt.height); else r.getDrawingBufferSize(td);
        mt.uniforms.uEch.value = cam.projectionMatrix.elements[5] * td.y * .5;
        if (s.fog) { mt.uniforms.uBrume.value.copy(s.fog.color); mt.uniforms.uDens.value = s.fog.density || 0; }
      };
      scene.add(points);

      trous = Decal(atlasTrous(), NB_TROUS, 4, 2, .95, .4); scene.add(trous.im);
      sang = Decal(atlasSang(), NB_SANG, 2, 2, .3, .35); scene.add(sang.im);

      const lait = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .9, roughness: .34 }), plast = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .15, roughness: .45 });
      const or = C(0xd9ab55), roux = C(0x9a2018), co = [or.r, or.g, or.b], cr = [roux.r, roux.g, roux.b];
      douilles = {
        '9mm': Douilles([[0, -.0095], [.0049, -.0095], [.0049, -.0083], [.0042, -.0078], [.0049, -.007], [.0048, .0095], [.0042, .0095], [.0042, -.004], [0, -.004]], lait, () => co),
        '762': Douilles([[0, -.0193], [.0057, -.0193], [.0057, -.018], [.0048, -.0174], [.0057, -.0165], [.0051, .009], [.0043, .0125], [.0043, .0193], [.0038, .0193], [.0038, -.004], [0, -.004]], lait, () => co),
        'cal12': Douilles([[0, -.033], [.0112, -.033], [.0112, -.0315], [.0102, -.031], [.0102, -.018], [.01, -.0179], [.01, .033], [.0092, .033], [.0092, -.01], [0, -.01]], plast, y => y < -.0175 ? co : cr)
      };
      lampe = new THREE.PointLight(C(0xffb469), 0, 16, 2); lampe.position.set(0, -50, 0); scene.add(lampe);
      E.pret = true;
    },

    maj(dt) {
      if (!E.pret) return;
      dt = Math.min(dt, .05);
      /* éclairement moyen de la scène pour teinter les particules */
      if (typeof Monde !== 'undefined' && Monde.ciel && Monde.ciel.color) {
        lum.copy(Monde.ciel.color).multiplyScalar(Monde.ciel.intensity * .85 + .02);
        if (Monde.soleil) { const i = Monde.soleil.intensity * .32, c = Monde.soleil.color; lum.r += c.r * i; lum.g += c.g * i; lum.b += c.b * i; }
      }
      if (lampeT > 0) { lampeT -= dt; lampe.intensity = lampeT > 0 ? 7 * Math.pow(lampeT / .07, 1.5) : 0; }
      lum.r += lampe.intensity * .1; lum.g += lampe.intensity * .06; lum.b += lampe.intensity * .03;
      if (typeof Monde === 'undefined' || !Monde.ciel) lum.setRGB(.9, .9, .9);

      for (let i = 0; i < vivantes; i++) {
        AGE[i] += dt;
        if (AGE[i] >= VIE[i]) { vivantes--; if (i < vivantes) copier(i, vivantes); i--; continue; }
        const a = i * 3, f = Math.exp(-FR[i] * dt), t = AGE[i] / VIE[i], g = GENRE[i];
        V[a] *= f; V[a + 1] = V[a + 1] * f - GR[i] * dt; V[a + 2] *= f;
        P[a] += V[a] * dt; P[a + 1] += V[a + 1] * dt; P[a + 2] += V[a + 2] * dt;
        if (GR[i] > 0 && P[a + 1] < SOL[i]) {
          if (TACHE[i]) { _w.set(P[a], SOL[i], P[a + 2]); coller(sang, _w, pente(P[a], P[a + 2], SOL[i], _n), .1 + alea() * .16, 1, 3, .9); }
          if (g === GOUTTE) { AGE[i] = VIE[i]; continue; }
          P[a + 1] = SOL[i] + .004; V[a + 1] *= -.25; V[a] *= .4; V[a + 2] *= .4;
        }
        S[a] = mix(T0[i], T1[i], g === FUMEE ? 1 - (1 - t) * (1 - t) : t); S[a + 1] = g; S[a + 2] = ROT[i] += (g === ECLAT ? 9 : g === FUMEE ? .35 : 0) * dt * (i & 1 ? 1 : -1);
        K[i * 4 + 3] = OP[i] * (g === FUMEE ? lisse(0, .08, t) * (1 - t) * (1 - t) : lisse(1, .7, t));
      }
      const ga = points.geometry; ga.setDrawRange(0, vivantes); points.visible = vivantes > 0;
      if (vivantes) for (const n of ATTR) { const at = ga.attributes[n]; at.updateRange.offset = 0; at.updateRange.count = vivantes * at.itemSize; at.needsUpdate = true; }

      for (const f of flaques) if (f.i >= 0 && f.t < f.d) {
        f.t += dt; const k = 1 - Math.pow(1 - borne(f.t / f.d), 3), s = f.r * 2 * (.16 + .84 * k);
        _e.set(s, s * .9, 1); sang.im.setMatrixAt(f.i, _m.compose(f.p, f.q, _e)); sang.im.instanceMatrix.needsUpdate = true;
      }
      for (const c in douilles) {
        const d = douilles[c]; let change = false;
        for (let i = 0; i < NB_DOUILLES; i++) {
          const e = d.e[i]; if (!e.actif) continue; change = true;
          e.v.y -= 9.81 * dt; e.p.addScaledVector(e.v, dt); _q.setFromAxisAngle(e.axe, e.w * dt); e.q.premultiply(_q);
          const y = solEn(e.p.x, e.p.z, e.p.y) + d.r;
          if (e.p.y < y && e.v.y < 0) {
            e.p.y = y; const choc = -e.v.y; e.v.y = choc * .34; e.v.x *= .55; e.v.z *= .55; e.w *= .5; e.rebonds++;
            if (e.rebonds === 1 && typeof Sons !== 'undefined') Sons.jouer('douille', { x: e.p.x, y: e.p.y, z: e.p.z, vol: .5, ton: .9 + alea() * .25 });
            if (e.rebonds > 1 || choc < .5) { /* se couche sur le flanc */
              _w.set(0, 1, 0).applyQuaternion(e.q); _w.y = 0; if (_w.lengthSq() < 1e-4) _w.set(1, 0, 0); _w.normalize(); _q.setFromUnitVectors(_v.set(0, 1, 0), _w); e.q.slerp(_q, .75);
            }
            if (choc < .45 || e.rebonds > 5) { e.actif = false; e.q.copy(_q); }
          }
          d.im.setMatrixAt(i, _m.compose(e.p, e.q, _e.set(1, 1, 1)));
        }
        if (change) d.im.instanceMatrix.needsUpdate = true;
      }
    },

    /* impact de balle ou de lame sur le décor */
    impact(point, normale, mat, force = 1) {
      if (!E.pret) return;
      const n = _n.copy(normale), x = point.x + n.x * .02, y = point.y + n.y * .02, z = point.z + n.z * .02, sol = solEn(point.x, point.z, point.y) + .005;
      const cas = { terre: 0, bois: 1, metal: 2, pierre: 3, verre: 4 }[mat]; const k = cas === undefined ? 3 : cas;
      coller(trous, point, n, [.13, .085, .055, .11, .2][k] * (.85 + alea() * .35) * Math.min(1.4, force), 1, k, 1);
      const gerbe = (genre, nb, v, ouv, r, g, b, op, t0, t1, vie, gr, fr) => {
        for (let i = 0; i < nb; i++) { const s = v * (.35 + alea() * .9), c = .7 + alea() * .5; particule(genre, x, y, z, (n.x + pm(ouv)) * s, (n.y + pm(ouv)) * s, (n.z + pm(ouv)) * s, r * c, g * c, b * c, op, t0 * (.6 + alea() * .8), t1 * (.7 + alea() * .6), vie * (.6 + alea() * .7), gr, fr, sol); }
      };
      if (k === 0) { gerbe(FUMEE, 7, 1.5, .5, .23, .17, .11, .55, .08, .6, .9, .6, 3); gerbe(ECLAT, 12, 3, .55, .1, .07, .045, 1, .022, .018, .8, 9.8, .4); }
      else if (k === 1) { gerbe(FUMEE, 4, .9, .5, .42, .31, .2, .4, .05, .32, .7, .1, 3); gerbe(ECLAT, 13, 3, .7, .42, .27, .14, 1, .03, .026, .9, 9.8, .7); }
      else if (k === 2) { gerbe(ETINCELLE, 15, 6, .8, 6, 3.2, 1.1, 1, .022, .006, .32, 9.8, 1.2); gerbe(FUMEE, 3, .7, .5, .3, .3, .3, .3, .03, .22, .5, 0, 3); }
      else if (k === 3) { gerbe(FUMEE, 7, 1.5, .5, .45, .42, .37, .55, .06, .5, .95, .2, 3); gerbe(ECLAT, 9, 3.2, .7, .4, .37, .32, 1, .018, .015, .8, 9.8, .3); if (alea() < .5) gerbe(ETINCELLE, 3, 4, .8, 4, 2.4, 1, 1, .014, .005, .18, 9.8, 1); }
      else gerbe(ECLAT, 16, 2.6, .9, .75, .85, .85, .8, .016, .014, .8, 9.8, .2);
    },

    /* gerbe de sang dans le sens du coup, tache sur le décor derrière et gouttes au sol */
    sang(point, dir, force = 1) {
      if (!E.pret) return;
      const sol = solEn(point.x, point.z, point.y) + .005, x = point.x, y = point.y, z = point.z, nb = Math.round(9 + 13 * force);
      for (let i = 0; i < 4; i++) { const s = .6 + alea() * 1.6; particule(FUMEE, x, y, z, dir.x * s + pm(.5), dir.y * s + pm(.5), dir.z * s + pm(.5), .16, .008, .008, .5, .05, .26 + .2 * force, .3 + alea() * .25, .8, 4, sol); }
      for (let i = 0; i < nb; i++) {
        const av = alea() < .75 ? 1 : -.45, s = (1 + alea() * 3.4) * av * (.7 + force * .3);
        particule(GOUTTE, x, y, z, dir.x * s + pm(.9), dir.y * s + pm(.8) + .7, dir.z * s + pm(.9), .16, .006, .006, 1, .012 + alea() * .022, .008, 1.6, 9.8, .35, sol, i < 3);
      }
      if (monde('rayon')) {
        _w.set(dir.x + pm(.18), dir.y + pm(.12) - .06, dir.z + pm(.18)).normalize(); _v.copy(point);
        const r = Monde.rayon(_v, _w, 3.2);
        if (r) { _w.copy(r.point); _n.copy(r.normale); coller(sang, _w, _n, (.3 + alea() * .35) * (.6 + force * .45) * (1.1 - r.t * .15), 1, alea() < .5 ? 1 : 2, .92); }
      }
    },

    /* flaque qui s'étend lentement sous un corps */
    flaque(x, y, z, rayon) {
      if (!E.pret) return;
      const f = flaques[flaqueSuiv]; flaqueSuiv = (flaqueSuiv + 1) % flaques.length;
      _w.set(x, y, z); pente(x, z, y, _n); f.r = rayon || .42 + alea() * .22; f.t = 0; f.d = 14 + alea() * 6;
      f.i = coller(sang, _w, _n, .1, 1, 0, .96, .008); _m.decompose(f.p, f.q, _e);
      for (const g of flaques) if (g !== f && g.i === f.i) g.i = -1;
    },

    /* éclair de bouche : lumière brève dans le monde */
    eclair(point, dir, force = 1) {
      if (!E.pret) return;
      lampe.position.copy(point).addScaledVector(dir, .35); lampe.position.y += .05; lampeT = .07; lampe.intensity = 7 * force;
    },
    /* fumée de canon */
    fumee(point, dir, force = 1) {
      if (!E.pret) return;
      const nb = Math.round(3 + force * 3);
      for (let i = 0; i < nb; i++) { const s = (.4 + alea() * 2.4) * (.6 + force * .5); particule(FUMEE, point.x, point.y, point.z, dir.x * s + pm(.14), dir.y * s + pm(.12) + .12, dir.z * s + pm(.14), .5, .5, .5, .17 + .07 * force, .03, .28 + .22 * force, .8 + alea() * .9, -.12, 3.2, -1e3); }
    },
    /* éjecte un étui ; vit = vitesse monde */
    douille(point, vit, calibre) {
      if (!E.pret || !douilles[calibre]) return;
      const d = douilles[calibre], e = d.e[d.suiv]; d.im.count = Math.max(d.im.count, d.suiv + 1); d.suiv = (d.suiv + 1) % NB_DOUILLES;
      e.p.copy(point); e.v.copy(vit); e.axe.set(pm(1), pm(1), pm(1)).normalize(); e.w = 14 + alea() * 16; e.q.setFromAxisAngle(e.axe, alea() * 6); e.actif = true; e.rebonds = 0;
    },
    /* efface tout (nouvelle partie) */
    reset() {
      vivantes = 0; if (!E.pret) return;
      trous.im.count = sang.im.count = trous.suiv = sang.suiv = 0; for (const f of flaques) f.i = -1;
      for (const c in douilles) { douilles[c].im.count = douilles[c].suiv = 0; for (const e of douilles[c].e) e.actif = false; }
    }
  };
  return E;
})();
