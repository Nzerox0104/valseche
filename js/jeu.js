'use strict';
/* Assemblage : joueur, caméra, boucle, menus, boussole, carte, sauvegarde, évacuation. */

const Jeu = (() => {
  const $ = id => document.getElementById(id);
  const VERSION = '0.1.0', CLE = 'valseche.partie', CLE_REGL = 'valseche.reglages';
  const MIN_PAR_JOUR = 24;              /* minutes réelles pour 24 h de jeu */
  const DELAI_HELICO = 180;             /* secondes à tenir après l'appel radio */
  const V3 = THREE.Vector3;

  const J = {
    version: VERSION, mode: 'charge', heure: 8, jour: 1, temps: 0, tues: 0, radio: 0, appel: -1,
    pos: new V3(), vel: new V3(), vy: 0, lacet: 0, tangage: 0, yeux: 1.68, accroupi: false, auSol: true, lampe: false, allure: 0,
    avancer, demarrer, sauver
  };
  let rendu, scene, cam, lampe, helico, rotor, rotor2, qualite = 'haut', sens = 1, son = .7;
  let ratio = 1, moyenne = 16, prec = 0, verrou = false, libre = false, dejaVerrou = false, ombre = 1, ombreVoulue = 1, tOmbre = 0, tChemin = 0;
  let mvx = 0, mvy = 0, phase = 0, distPas = 0, secousse = 0, roulis = 0, tSauve = 0, tCarte = 0, tCible = 0, cible = null, rougeur = 0, chute = 0, planCarte = null, avantPause = null;
  const touches = {}, souris = { g: false, d: false };
  const v1 = new V3(), v2 = new V3(), eulr = new THREE.Euler(0, 0, 0, 'YXZ');
  const infoZ = { pos: J.pos, accroupi: false, allure: 0, vivant: true, lampe: false };
  const infoS = { pos: J.pos, allure: 0, dansEau: false, interieur: false, nuit: 0, vivant: true };
  const infoSon = { nuit: 0, interieur: false, vie: 100, zombiesProches: 0 };
  const infoA = {};

  /* ---------- réglages et sauvegarde ---------- */
  const lire = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const ecrire = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } };

  function sauver() {
    if (!Survie.etat || Survie.etat.vie <= 0 || J.mode === 'fin' || J.mode === 'menu' || J.mode === 'charge') return;
    ecrire(CLE, { v: 1, p: [J.pos.x, J.pos.y, J.pos.z, J.lacet, J.tangage], heure: J.heure, jour: J.jour, tues: J.tues, temps: J.temps, radio: J.radio, charge: Object.assign({}, Armes.charge), survie: Survie.exporter() });
  }

  function reglages() {
    const r = lire(CLE_REGL) || {};
    sens = r.sens || 1; son = r.son === undefined ? .7 : r.son; qualite = r.qualite || 'haut';
    $('r-sens').value = sens; $('r-son').value = son;
    const garde = () => ecrire(CLE_REGL, { sens, son, qualite });
    $('r-sens').oninput = e => { sens = +e.target.value; garde(); };
    $('r-son').oninput = e => { son = +e.target.value; Sons.volume(son); garde(); };
    const q = v => { qualite = v; $('r-bas').setAttribute('aria-pressed', v === 'bas'); $('r-haut').setAttribute('aria-pressed', v === 'haut'); garde(); appliquerQualite(); };
    $('r-bas').onclick = () => q('bas'); $('r-haut').onclick = () => q('haut');
    q(qualite);
  }
  function appliquerQualite() {
    if (!rendu) return;
    ratio = qualite === 'haut' ? Math.min(devicePixelRatio || 1, 1.5) : Math.min(devicePixelRatio || 1, 1) * .8;
    if (J.mode !== 'charge') Monde.qualite(qualite);
    taille();
  }
  function taille() {
    const l = innerWidth || 1280, h = innerHeight || 720;
    rendu.setPixelRatio(ratio); rendu.setSize(l, h, false);
    cam.aspect = l / h; cam.updateProjectionMatrix();
    if (Armes.camera) { Armes.camera.aspect = l / h; Armes.camera.updateProjectionMatrix(); }
  }

  /* ---------- chargement ---------- */
  const pause = () => new Promise(r => setTimeout(r));
  function progres(p, t) { $('charge').querySelector('b').style.width = Math.round(p * 100) + '%'; if (t) $('charge').querySelector('p').textContent = t; }

  async function charger() {
    if (!window.THREE) throw new Error('Le moteur 3D n\'a pas pu être téléchargé. Vérifie ta connexion internet.');
    rendu = new THREE.WebGLRenderer({ canvas: $('vue'), antialias: true, powerPreference: 'high-performance' });
    rendu.outputEncoding = THREE.sRGBEncoding; rendu.toneMapping = THREE.ACESFilmicToneMapping; rendu.toneMappingExposure = 1;
    rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFSoftShadowMap; rendu.autoClear = false;
    ANISO = Math.min(8, rendu.capabilities.getMaxAnisotropy());
    scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(72, 1, .08, 900); cam.rotation.order = 'YXZ'; scene.add(cam);
    lampe = new THREE.SpotLight(C(0xfff0d2), 0, 60, .5, .6, 1.25); lampe.position.set(.16, -.12, 0); lampe.target.position.set(0, -.04, -6);
    cam.add(lampe, lampe.target);
    reglages();
    for (let i = 0; i < RECETTES.length; i++) { progres(.02 + .2 * i / RECETTES.length, 'Matières du décor'); await pause(); matiere(...RECETTES[i]); }
    await Monde.creer(scene, rendu, (p, t) => progres(.22 + p * .4, t || 'Construction de Valsèche'));
    progres(.62, 'Préparation des armes'); await pause();
    Effets.creer(scene); Armes.creer(rendu);
    Armes.prendre = (c, n) => Survie.prendre(c, n);
    await Zombies.creer(scene, (p, t) => progres(.7 + p * .24, t || 'Réveil des infectés'));
    progres(.95, 'Répartition du butin'); await pause();
    Survie.creer(scene, cam); fabriquerHelico(); brancher();
    Survie.point({ x: Monde.points.radio.x, y: Monde.points.radio.y, z: Monde.points.radio.z, r: 2.6, get texte() { return texteRadio(); }, action: utiliserRadio });
    J.mode = 'menu'; appliquerQualite(); Monde.ambiance(8.4, v1.set(Monde.points.depart.x, 0, Monde.points.depart.z));
    rendu.compile(scene, cam); if (Armes.scene) rendu.compile(Armes.scene, Armes.camera);
    $('charge').hidden = true; $('b-accueil').hidden = false;
    $('b-reprendre').hidden = !lire(CLE);
    requestAnimationFrame(image);
  }

  /* ---------- partie ---------- */
  function demarrer(suite) {
    const s = suite && lire(CLE), d = Monde.points.depart;
    Sons.demarrer(); Sons.volume(son);
    Survie.reset(); Zombies.reset(); Zombies.horde(false); Sons.boucle && Sons.boucle('helico', false);
    J.pos.set(d.x, Monde.hauteur(d.x, d.z), d.z); J.vel.set(0, 0, 0); J.vy = 0; J.lacet = d.lacet; J.tangage = 0;
    J.heure = 8; J.jour = 1; J.tues = 0; J.temps = 0; J.radio = 0; J.appel = -1; J.accroupi = false; J.lampe = false; chute = 0; rougeur = 0; helico.visible = false;
    if (s) {
      J.pos.set(s.p[0], s.p[1], s.p[2]); J.lacet = s.p[3]; J.tangage = s.p[4];
      J.heure = s.heure; J.jour = s.jour; J.tues = s.tues; J.temps = s.temps; J.radio = s.radio;
      Object.assign(Armes.charge, s.charge); Survie.importer(s.survie);
    }
    $('noir').style.opacity = 0; $('m-accueil').hidden = $('m-fin').hidden = $('m-pause').hidden = true; $('hud').hidden = false; $('survie').hidden = false;
    J.mode = 'jeu'; capturer();
    if (!s) { info('Je dois trouver de l\'eau. Le village est juste devant, vers l\'ouest.'); }
  }
  function mourir(cause) {
    if (J.mode !== 'jeu') return;
    J.mode = 'mort'; chute = 0; ecrire(CLE, null); Survie.ouvrir(false); Armes.equiper(null);
    setTimeout(() => { $('noir').style.opacity = 1; }, 1700);
    setTimeout(() => fin('Tu n\'as pas survécu', cause ? 'Cause : ' + cause + '.' : 'Valsèche garde un habitant de plus.', true), 3600);
  }
  function gagner() {
    J.mode = 'gagne'; ecrire(CLE, null); Survie.ouvrir(false); $('noir').style.opacity = 1;
    setTimeout(() => { Sons.boucle && Sons.boucle('helico', false); fin('Évacuation réussie', 'L\'hélicoptère quitte Valsèche avec toi à bord.', false); }, 2600);
  }
  function fin(titre, texte, raye) {
    J.mode = 'fin'; liberer(); Zombies.horde(false);
    $('f-titre').textContent = titre; $('f-titre').className = 'panneau' + (raye ? ' raye' : ''); $('f-texte').textContent = texte;
    const min = Math.floor(J.temps / 60);
    $('f-bilan').innerHTML = [[J.jour, J.jour > 1 ? 'jours' : 'jour'], [min, min > 1 ? 'min jouées' : 'min jouée'], [J.tues, J.tues > 1 ? 'infectés abattus' : 'infecté abattu']].map(b => `<div><b>${b[0]}</b>${b[1]}</div>`).join('');
    $('hud').hidden = true; $('survie').hidden = true; $('carte').hidden = true; $('noir').style.opacity = 0; $('m-fin').hidden = false;
  }
  function info(t) {
    const p = document.createElement('p'); p.textContent = t; $('infos').append(p); setTimeout(() => p.remove(), 4500);
    while ($('infos').children.length > 3) $('infos').firstChild.remove();
  }

  /* ---------- radio et hélicoptère ---------- */
  const PIECES = ['radio_batterie', 'radio_antenne', 'radio_emetteur', 'radio_quartz'];
  const nbPieces = () => PIECES.reduce((n, id) => n + (Survie.compte(id) > 0 ? 1 : 0), 0);
  function texteRadio() {
    if (J.appel >= 0) return 'Appel envoyé, l\'hélicoptère arrive';
    return nbPieces() >= 4 ? 'Réparer la radio et appeler l\'hélicoptère' : `Radio en panne (${nbPieces()} pièces sur 4)`;
  }
  function utiliserRadio() {
    if (J.appel >= 0) return;
    if (nbPieces() < 4) { info(`Il me manque ${4 - nbPieces()} pièce${nbPieces() < 3 ? 's' : ''} pour la réparer.`); Sons.jouer('radio', { vol: .4 }); return; }
    J.appel = DELAI_HELICO; Zombies.horde(true); Sons.jouer('radio', { vol: 1 }); Sons.jouer('alerte', { vol: .8 });
    info('« Bien reçu, on décolle. Tenez trois minutes. »'); Evt.emettre('bruit', { x: J.pos.x, z: J.pos.z, portee: 160 });
  }
  function fabriquerHelico() {
    const S = SDF, f = (x, y, z) => {
      let d = S.ellipsoide(x, y, z, 0, 1.5, 0, 1.05, 1.15, 2.4);
      d = S.union(d, S.capsule(x, y, z, 0, 1.95, 1.4, 0, 2.25, 6.6, .55, .16), .6);
      d = S.union(d, S.boite(x, y, z, 0, 2.6, .2, .45, .3, 1.1, .2), .3);
      return Math.min(d, S.boite(x, y, z, 0, 2.9, 6.6, .06, .8, .35, .05));
    };
    const g = mailler({ min: [-1.3, .2, -2.7], max: [1.3, 4, 7.3], pas: .09, f });
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const vitre = p.getZ(i) < -.75 && p.getY(i) > 1.25; const a = vitre ? [.01, .014, .018] : [.07, .085, .055]; c.set(a, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    helico = new THREE.Group();
    helico.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .38, metalness: .25 })));
    const noir = new THREE.MeshStandardMaterial({ color: C(0x1a1b1c), roughness: .6 });
    const piece = (geo, x, y, z) => { const m = new THREE.Mesh(geo, noir); m.position.set(x, y, z); helico.add(m); return m; };
    for (const s of [-1, 1]) { piece(new THREE.CylinderGeometry(.05, .05, 3.4, 8).rotateX(Math.PI / 2), s * 1.05, 0, -.1); for (const z of [-.9, .8]) piece(new THREE.CylinderGeometry(.04, .04, .9, 6).rotateZ(s * .5), s * .85, .4, z); }
    piece(new THREE.CylinderGeometry(.09, .09, .5, 8), 0, 3.1, .2);
    rotor = piece(new THREE.BoxGeometry(.26, .04, 10.5), 0, 3.36, .2); rotor.add(new THREE.Mesh(new THREE.BoxGeometry(10.5, .04, .26), noir));
    rotor2 = piece(new THREE.BoxGeometry(.04, 1.7, .13), .16, 2.9, 6.6);
    helico.traverse(o => { o.castShadow = true; }); helico.visible = false; scene.add(helico);
  }
  function majHelico(dt) {
    if (J.appel < 0) return;
    J.appel = Math.max(0, J.appel - dt);
    const r = Monde.points.radio, loin = J.appel;
    if (loin < 40) {
      const sol = Monde.hauteur(r.x, r.z + 16), t = lisse(0, 1, 1 - loin / 38);
      helico.visible = true;
      helico.position.set(r.x + mix(140, 0, t), sol + mix(75, .55, Math.pow(t, 1.6)), r.z + 16 + mix(-260, 0, t));
      helico.rotation.set(mix(-.16, 0, t), mix(-2.6, -1.6, t), Math.sin(J.temps * 1.7) * .02);
      rotor.rotation.y += dt * 26; rotor2.rotation.x += dt * 34;
      const d = helico.position.distanceTo(J.pos);
      Sons.boucle && Sons.boucle('helico', true, { vol: borne(1.3 - d / 260, .05, 1) });
      if (loin === 0 && d < 7) gagner();
      else if (loin === 0 && !J.pose) { J.pose = true; info('L\'hélicoptère est posé. Cours !'); }
    } else J.pose = false;
  }

  /* ---------- entrées ---------- */
  function capturer() {
    libre = false; const c = $('vue');
    try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(refus); } catch (e) { refus(); }
  }
  function refus() { if (dejaVerrou) { if (J.mode === 'jeu' && !Survie.ouvert) mettrePause(); } else libre = true; }
  function liberer() { if (document.pointerLockElement) document.exitPointerLock(); relacher(); }
  function relacher() { for (const k in touches) touches[k] = false; souris.g = souris.d = false; }
  function mettrePause() {
    if (J.mode !== 'jeu') return;
    J.mode = 'pause'; sauver(); liberer(); if (Survie.ouvert) Survie.ouvrir(false); $('carte').hidden = true;
    $('p-regl').append($('reglages')); $('p-obj').textContent = objectif(); $('m-pause').hidden = false;
  }
  function finPause() { $('m-pause').hidden = true; $('m-accueil').firstElementChild.append($('reglages')); J.mode = 'jeu'; capturer(); }
  function basculerSac() { Survie.ouvrir(!Survie.ouvert); }

  function brancher() {
    addEventListener('resize', taille);
    document.addEventListener('pointerlockchange', () => {
      verrou = document.pointerLockElement === $('vue');
      if (verrou) dejaVerrou = true; else if (J.mode === 'jeu' && !Survie.ouvert) mettrePause();
    });
    document.addEventListener('pointerlockerror', refus);
    document.addEventListener('mousemove', e => {
      if (J.mode !== 'jeu' || Survie.ouvert || !(verrou || libre)) return;
      const k = .0021 * sens * (cam.fov / 72), dx = borne(e.movementX, -250, 250), dy = borne(e.movementY, -250, 250);
      J.lacet -= dx * k; J.tangage = borne(J.tangage - dy * k, -1.5, 1.5); mvx += dx; mvy += dy;
    });
    $('vue').addEventListener('mousedown', e => {
      if (J.mode !== 'jeu' || Survie.ouvert) return;
      if (!verrou && !libre) { capturer(); return; }
      if (e.button === 0) souris.g = true; if (e.button === 2) souris.d = true;
    });
    addEventListener('mouseup', e => { if (e.button === 0) souris.g = false; if (e.button === 2) souris.d = false; });
    addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('blur', () => { relacher(); if (J.mode === 'jeu' && libre) mettrePause(); });
    addEventListener('keyup', e => { touches[e.code] = false; });
    addEventListener('keydown', e => {
      const jeu = J.mode === 'jeu';
      if (jeu && (e.code === 'Tab' || e.code === 'Space' || e.ctrlKey)) e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Escape') { if (jeu && Survie.ouvert) Survie.ouvrir(false); else if (jeu) mettrePause(); return; }
      if (!jeu) return;
      const k = e.key.toLowerCase();
      if (e.code === 'Tab' || k === 'i') { basculerSac(); return; }
      if (Survie.ouvert) return;
      touches[e.code] = true;
      if (k === 'm') { $('carte').hidden = !$('carte').hidden; return; }
      if (k === 'r' && !Survie.occupe) Armes.recharger();
      if (k === 'c') { J.accroupi = !J.accroupi; }
      if (k === 'f') { J.lampe = !J.lampe; Sons.jouer('lampe', { vol: .5 }); }
      if (k === 'e' && cible && !Armes.occupe) { cible.action(); tCible = 0; }
      const n = /^Digit([1-6])$/.exec(e.code); if (n) Survie.raccourci(+n[1]);
      if (e.code === 'Space' && J.auSol && J.mode === 'jeu' && Survie.etat.souffle > 12) {
        if (J.accroupi) J.accroupi = false; else { J.vy = 4.7; J.auSol = false; Survie.etat.souffle -= 8; Sons.jouer('saut', { vol: .4 }); }
      }
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { sauver(); if (J.mode === 'jeu') mettrePause(); } });
    addEventListener('pagehide', sauver);

    $('b-jouer').onclick = $('b-rejouer').onclick = () => demarrer(false);
    $('b-reprendre').onclick = () => demarrer(true);
    $('b-suite').onclick = finPause;
    $('b-quitter').onclick = () => { $('m-pause').hidden = true; $('m-accueil').firstElementChild.append($('reglages')); $('hud').hidden = $('survie').hidden = true; J.mode = 'menu'; $('b-reprendre').hidden = !lire(CLE); $('m-accueil').hidden = false; };

    Evt.sur('joueur:blesse', d => {
      if (J.mode !== 'jeu') return;
      Survie.blesser(d.degats, d.saigne); rougeur = Math.min(1, rougeur + .35 + d.degats / 40); secousse = Math.min(1, secousse + .6);
      const a = Math.atan2(d.x - J.pos.x, d.z - J.pos.z) - J.lacet; roulis += Math.sin(a) * .09; J.tangage = borne(J.tangage + .03, -1.5, 1.5);
    });
    Evt.sur('zombie:mort', () => { J.tues++; });
    Evt.sur('equiper', d => Armes.equiper(d.id));
    Evt.sur('message', d => info(d.texte));
    Evt.sur('mort', d => mourir(d && d.cause));
    Evt.sur('inventaire', d => { $('hud').style.visibility = d.ouvert ? 'hidden' : ''; if (J.mode !== 'jeu') return; relacher(); if (d.ouvert) { $('carte').hidden = true; if (document.pointerLockElement) document.exitPointerLock(); } else if (!libre) capturer(); });
  }

  /* ---------- simulation ---------- */
  const objectif = () => J.appel > 0 ? `Tenir à la station radio : ${Math.ceil(J.appel)} s` : J.appel === 0 ? 'Monter dans l\'hélicoptère' :
    nbPieces() >= 4 ? 'Porter les pièces à la station radio, au nord' : `Pièces de radio trouvées : ${nbPieces()} sur 4`;

  function joueur(dt) {
    const e = Survie.etat, actif = !Survie.ouvert;
    let ax = 0, az = 0;
    if (actif) {
      if (touches.KeyW || touches.ArrowUp) az -= 1; if (touches.KeyS || touches.ArrowDown) az += 1;
      if (touches.KeyA || touches.ArrowLeft) ax -= 1; if (touches.KeyD || touches.ArrowRight) ax += 1;
    }
    const bouge = ax || az, viser = actif && souris.d, l = Math.hypot(ax, az) || 1; ax /= l; az /= l;
    const eau = Monde.eau(J.pos.x, J.pos.z);
    const sprint = !!(bouge && az < 0 && (touches.ShiftLeft || touches.ShiftRight) && !viser && e.souffle > 1 && !J.essouffle && eau < .5);
    if (e.souffle < 2) J.essouffle = true; else if (e.souffle > 22) J.essouffle = false;
    if (sprint) J.accroupi = false;
    let v = (sprint ? 5.7 : J.accroupi ? 1.5 : viser ? 1.7 : 2.9) * Survie.vitesse(); if (az > 0) v *= .75; v *= 1 - borne(eau / 2) * .6;
    J.allure = !bouge ? 0 : sprint ? 2 : J.accroupi ? .45 : 1;
    const s = Math.sin(J.lacet), c = Math.cos(J.lacet), k = 1 - Math.exp(-dt * (J.auSol ? 10 : 1.5));
    J.vel.x += ((ax * c + az * s) * v - J.vel.x) * k; J.vel.z += ((az * c - ax * s) * v - J.vel.z) * k;

    const haut = J.accroupi ? 1.15 : 1.78; v1.copy(J.pos);
    J.pos.x += J.vel.x * dt; J.pos.z += J.vel.z * dt;
    Monde.deplacer(J.pos, .3, haut);
    if (Monde.eau(J.pos.x, J.pos.z) > 1.35) { J.pos.x = v1.x; J.pos.z = v1.z; J.vel.set(0, 0, 0); }
    const sol = Monde.sol(J.pos.x, J.pos.z, J.pos.y);
    J.vy -= 13 * dt; J.pos.y += J.vy * dt;
    if (J.vy > 0) { const p = Monde.plafond(J.pos.x, J.pos.z, J.pos.y + .9); if (J.pos.y + haut > p) { J.pos.y = p - haut; J.vy = 0; } }
    if (J.pos.y <= sol || (J.auSol && J.vy <= 0 && J.pos.y - sol < .42)) {
      if (!J.auSol) { Sons.jouer('chute', { vol: borne(-J.vy / 12, .15, 1) }); secousse += borne(-J.vy / 40, 0, .5); if (J.vy < -8.5) Survie.blesser((-J.vy - 8.5) * 11, J.vy < -12); }
      J.pos.y = J.pos.y < sol ? Math.min(sol, J.pos.y + Math.max(sol - J.pos.y, 0) * Math.min(1, dt * 18) + .001) : mix(J.pos.y, sol, Math.min(1, dt * 18));
      if (sol - J.pos.y > .5) J.pos.y = sol;
      J.vy = 0; J.auSol = true;
    } else J.auSol = false;

    const vit = Math.hypot(J.pos.x - v1.x, J.pos.z - v1.z) / (dt || 1), dedans = Monde.interieur(J.pos.x, J.pos.z);
    if (J.auSol) { distPas += vit * dt; phase += vit * dt * (sprint ? 2.35 : 2.9); }
    if (distPas > (sprint ? 1.55 : J.accroupi ? .75 : 1.05)) {
      distPas = 0; const route = Math.abs(J.pos.x) < 3.6 || Math.abs(J.pos.z) < 3.6;
      Sons.jouer(eau > .05 ? 'pas_eau' : dedans ? 'pas_bois' : route ? 'pas_dur' : 'pas_herbe', { vol: sprint ? .55 : J.accroupi ? .1 : .28 });
    }
    J.yeux += ((J.accroupi ? 1.02 : 1.68) - J.yeux) * Math.min(1, dt * 9);

    /* cible d'interaction */
    if ((tCible -= dt) <= 0) {
      tCible = .08; cible = actif ? Survie.cible(cam) : null; const i = $('invite');
      i.hidden = !cible; if (cible) { const t = cible.texte; if (i.dataset.t !== t) { i.dataset.t = t; i.innerHTML = '<kbd>E</kbd>'; i.append(t); } }
    }
    infoS.allure = J.allure; infoS.dansEau = eau > .3; infoS.interieur = dedans; infoS.nuit = Monde.nuit; infoS.vivant = true;
    Survie.maj(dt, infoS);

    if ((tOmbre -= dt) <= 0) {
      tOmbre = .2; v1.subVectors(Monde.soleil.position, Monde.soleil.target.position).normalize().multiplyScalar(70).add(cam.position);
      ombreVoulue = dedans || !Monde.vue(cam.position, v1) ? .12 : 1;
    }
    ombre += (ombreVoulue - ombre) * Math.min(1, dt * 7);
    const A = infoA;
    A.cam = cam; A.sensX = mvx; A.sensY = mvy; A.vitesse = vit; A.sprint = sprint && vit > 3; A.auSol = J.auSol; A.accroupi = J.accroupi;
    A.viser = viser; A.tir = actif && souris.g && !Survie.occupe; A.bloque = !actif || !!Survie.occupe; A.ombre = ombre; A.soleil = Monde.soleil; A.ciel = Monde.ciel; A.env = Monde.envMap; A.lampe = J.lampe ? 1 : 0;
    Armes.maj(dt, A); mvx = mvy = 0;
    camera(dt, vit, sprint);
  }

  function camera(dt, vit, sprint) {
    secousse *= Math.exp(-dt * 4.5); roulis *= Math.exp(-dt * 5); rougeur *= Math.exp(-dt * 1.3);
    const visee = Armes.visee || 0, amp = borne(vit / 5) * (sprint ? .05 : .032) * (1 - visee * .8), r = Armes.recul || { x: 0, y: 0 };
    cam.position.set(J.pos.x + Math.cos(J.lacet) * Math.sin(phase) * amp * .6, J.pos.y + J.yeux - Math.abs(Math.cos(phase)) * amp, J.pos.z - Math.sin(J.lacet) * Math.sin(phase) * amp * .6);
    const t = J.temps * 31;
    eulr.set(borne(J.tangage + r.y + Math.sin(t) * secousse * .02, -1.55, 1.55), J.lacet + r.x + Math.sin(t * 1.3) * secousse * .02, roulis + Math.sin(phase) * amp * .12);
    cam.quaternion.setFromEuler(eulr);
    const f = (Armes.fov || 72) + (sprint ? 4 : 0);
    if (Math.abs(cam.fov - f) > .05) { cam.fov += (f - cam.fov) * Math.min(1, dt * 12); cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    $('viseur').style.opacity = Armes.active ? borne(1 - visee * 2.5) * .8 : 1;
  }

  function simuler(dt) {
    J.temps += dt; J.heure += dt * 24 / (MIN_PAR_JOUR * 60);
    if (J.heure >= 24) { J.heure -= 24; J.jour++; info('Jour ' + J.jour); }
    if (J.mode === 'jeu') joueur(dt);
    else {
      chute = Math.min(1, chute + dt * 1.1); const t = chute * chute;
      cam.position.set(J.pos.x, J.pos.y + mix(J.yeux, .22, t), J.pos.z); eulr.set(J.tangage * (1 - t), J.lacet, t * 1.25); cam.quaternion.setFromEuler(eulr); cam.updateMatrixWorld();
    }
    if ((tChemin -= dt) <= 0) { tChemin = .4; Monde.chemin.maj(J.pos.x, J.pos.z); }
    infoZ.accroupi = J.accroupi; infoZ.allure = J.allure; infoZ.vivant = J.mode === 'jeu'; infoZ.lampe = J.lampe;
    Zombies.nuit = Monde.nuit; Zombies.jour = J.jour; Zombies.maj(dt, infoZ);
    if (J.mode === 'jeu') majHelico(dt);
    lampe.intensity = J.lampe ? 7 : 0;
    /* l'œil s'habitue à la pénombre des maisons */
    const expo = infoS.interieur ? mix(2.1, 1.5, Monde.nuit) : mix(1, 1.35, Monde.nuit); rendu.toneMappingExposure += (expo - rendu.toneMappingExposure) * Math.min(1, dt * 1.6);
    infoSon.nuit = Monde.nuit; infoSon.interieur = infoS.interieur; infoSon.vie = Survie.etat.vie; infoSon.zombiesProches = Zombies.proches || 0;
    if ((tSauve += dt) > 10) { tSauve = 0; sauver(); }
    hud();
  }

  /* ---------- affichage ---------- */
  const DIR = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };
  let minuteAff = -1, objAff = '';
  function hud() {
    $('sang').style.opacity = borne(rougeur + (Survie.etat.vie < 35 ? (35 - Survie.etat.vie) / 70 * (.8 + .2 * Math.sin(J.temps * 5)) : 0));
    const m = Math.floor(J.heure * 60 / 5) * 5;
    if (m !== minuteAff) { minuteAff = m; $('h-txt').textContent = `Jour ${J.jour}, ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; }
    const o = objectif(); if (o !== objAff) $('objectif').textContent = objAff = o;
    const c = $('boussole'), x = c.getContext('2d'), cap = ((-J.lacet * 180 / Math.PI) % 360 + 360) % 360;
    x.clearRect(0, 0, 1040, 88); x.textAlign = 'center'; x.fillStyle = '#f3f1ea'; x.shadowColor = '#000'; x.shadowBlur = 6;
    for (let a = 0; a < 360; a += 15) {
      let d = ((a - cap + 540) % 360) - 180; if (Math.abs(d) > 70) continue;
      const px = 520 + d * 7.2; x.globalAlpha = 1 - Math.pow(Math.abs(d) / 70, 2);
      if (DIR[a]) { x.font = `${a % 90 ? 600 : 800} ${a % 90 ? 25 : 34}px Overpass, sans-serif`; x.fillText(DIR[a], px, 48); } else x.fillRect(px - 1.5, 26, 3, 16);
    }
    x.globalAlpha = 1; x.beginPath(); x.moveTo(520, 60); x.lineTo(511, 74); x.lineTo(529, 74); x.fill();
    if (!$('carte').hidden && (tCarte -= 1) <= 0) { tCarte = 6; carte(); }
  }
  function carte() {
    const c = $('carte').firstElementChild, x = c.getContext('2d'), n = c.width;
    if (!planCarte) { planCarte = document.createElement('canvas'); planCarte.width = planCarte.height = n; Monde.dessinerCarte(planCarte.getContext('2d'), n); }
    x.drawImage(planCarte, 0, 0);
    x.save(); x.translate((J.pos.x + 200) / 400 * n, (J.pos.z + 200) / 400 * n); x.rotate(-J.lacet);
    x.fillStyle = '#c3202b'; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -17); x.lineTo(11, 12); x.lineTo(0, 6); x.lineTo(-11, 12); x.closePath(); x.stroke(); x.fill(); x.restore();
  }

  /* une image : dt en secondes. Utilisable à la main pour les tests. */
  function avancer(dt, dessiner = true) {
    const vif = J.mode === 'jeu' || J.mode === 'mort';
    if (vif) simuler(dt);
    else if (J.mode === 'menu') {
      const d = Monde.points.depart, t = performance.now() / 1000; J.pos.set(d.x, Monde.hauteur(d.x, d.z), d.z);
      cam.position.set(d.x + Math.sin(t * .06) * 1.5, J.pos.y + 1.7, d.z + Math.cos(t * .05) * .6); eulr.set(.02, d.lacet - .22 + Math.sin(t * .04) * .05, 0); cam.quaternion.setFromEuler(eulr); cam.updateMatrixWorld();
    }
    if (vif || J.mode === 'menu') { Monde.ambiance(J.mode === 'menu' ? 8.4 : J.heure, J.pos); Monde.maj(dt, cam.position, performance.now() / 1000); Effets.maj(dt); Sons.ecoute(cam); Sons.maj(dt, infoSon); }
    if (!dessiner) return;
    rendu.clear(); rendu.render(scene, cam);
    if (J.mode === 'jeu' && Armes.scene) { rendu.clearDepth(); rendu.render(Armes.scene, Armes.camera); }
  }
  function image(t) {
    requestAnimationFrame(image);
    const ms = prec ? t - prec : 16; prec = t;
    if (J.mode === 'pause' || J.mode === 'fin') return;
    /* résolution adaptative */
    if (ms < 200) moyenne += (ms - moyenne) * .02;
    if (moyenne > 25 && ratio > .62) { ratio = Math.max(.6, ratio * .88); moyenne = 18; taille(); }
    avancer(Math.min(ms / 1000, .05));
  }

  /* ---------- lancement ---------- */
  $('touches').innerHTML = [['ZQSD', 'se déplacer'], ['Maj', 'courir'], ['C', 's\'accroupir'], ['Espace', 'sauter'], ['Clic', 'tirer ou frapper'], ['Clic droit', 'viser'], ['R', 'recharger'], ['E', 'ramasser, utiliser'],
    ['Tab', 'inventaire'], ['1 à 6', 'accès rapide'], ['F', 'lampe'], ['M', 'carte']].map(a => `<span><kbd>${a[0]}</kbd>${a[1]}</span>`).join('');
  J.interne = () => ({ rendu, scene, cam, touches, souris, helico });
  setTimeout(() => charger().catch(e => { console.error(e); $('charge').querySelector('p').textContent = 'Le jeu n\'a pas pu démarrer. ' + e.message; }), 30);
  return J;
})();
