'use strict';
/* Survie : corps du joueur, objets, butin, inventaire et leur affichage. */

const Survie = (() => {

/* ------------------------------------------------------------------ *
 *  1. Objets
 *  t : taille en cases [l, h] ; p : poids d'une unité (kg) ; pv : poids à vide
 *  pile : empilable jusqu'à ; dose : portions dans un seul objet
 *  f, s : faim et soif rendues par portion ; q : quantité trouvée [min, max]
 * ------------------------------------------------------------------ */
const JOUR = 1440;                       /* secondes réelles pour 24 h de jeu */
const ETATS = ['Neuf', 'Usé', 'Abîmé'];
const LARGEUR = 6;                       /* colonnes de toutes les grilles */

const DEF = {
  bouteille: { nom: "Bouteille d'eau", le: 'la ', cat: 'boisson', t: [1, 2], pv: .04, p: .3, dose: 4, s: 20, q: [1, 4], desc: 'Se remplit à une pompe ou au lac.' },
  gourde: { nom: 'Gourde', le: 'la ', cat: 'boisson', t: [1, 2], pv: .2, p: .3, dose: 6, s: 20, q: [0, 4], desc: 'Contient plus d’eau qu’une bouteille.' },
  soda: { nom: 'Citronnade', le: 'la ', cat: 'boisson', t: [1, 1], p: .35, s: 24, f: 5, desc: 'Tiède, sans bulles, mais sucrée.' },

  cassoulet: { nom: 'Cassoulet', le: 'le ', cat: 'nourriture', conserve: true, t: [1, 1], p: .45, f: 42, s: 4, desc: 'Une boîte entière, froide.' },
  raviolis: { nom: 'Raviolis', le: 'les ', cat: 'nourriture', conserve: true, t: [1, 1], p: .42, f: 36, s: 6, desc: 'À la tomate.' },
  sardines: { nom: 'Sardines', le: 'les ', cat: 'nourriture', conserve: true, t: [1, 1], p: .15, f: 24, s: -5, desc: 'À l’huile. Ça donne un peu soif.' },
  peches: { nom: 'Pêches au sirop', le: 'les ', cat: 'nourriture', conserve: true, t: [1, 1], p: .5, f: 20, s: 20, desc: 'Le sirop désaltère aussi.' },
  pain: { nom: 'Pain rassis', le: 'le ', cat: 'nourriture', t: [2, 1], p: .3, f: 22, s: -5, perissable: true, desc: 'Dur comme du bois.' },
  pomme: { nom: 'Pomme', le: 'la ', cat: 'nourriture', t: [1, 1], p: .15, pile: 4, f: 9, s: 6, q: [1, 3], perissable: true, desc: 'Un peu fripée.' },
  barre: { nom: 'Barre de céréales', le: 'la ', cat: 'nourriture', t: [1, 1], p: .05, pile: 4, f: 14, q: [1, 2], desc: 'Légère, facile à garder sur soi.' },
  riz: { nom: 'Riz cru', le: 'le ', cat: 'nourriture', t: [1, 2], pv: .02, p: .24, dose: 2, f: 20, s: -8, q: [1, 2], desc: 'Nourrit, mais assèche la bouche.' },
  saucisson: { nom: 'Saucisson', le: 'le ', cat: 'nourriture', t: [2, 1], pv: .01, p: .09, dose: 3, f: 15, s: -5, q: [1, 3], perissable: true, desc: 'Se garde longtemps. Salé.' },

  ouvre_boite: { nom: 'Ouvre-boîte', le: "l'", cat: 'outil', t: [1, 1], p: .12, desc: 'Ouvre les conserves sans rien perdre.' },
  couteau: { nom: 'Couteau', le: 'le ', cat: 'outil', t: [2, 1], p: .18, desc: 'Ouvre les conserves sans rien perdre.' },
  couverture: { nom: 'Couverture de survie', le: 'la ', cat: 'soin', t: [1, 1], p: .06, desc: 'Réchauffe tout de suite. Ne sert qu’une fois.' },

  pastilles: { nom: 'Pastilles de purification', le: 'les ', cat: 'soin', t: [1, 1], p: .005, pile: 10, q: [2, 5], desc: 'Une pastille rend potable une bouteille ou une gourde.' },
  bandage: { nom: 'Bandage', le: 'le ', cat: 'soin', t: [1, 1], p: .03, pile: 4, q: [1, 2], desc: 'Arrête le saignement d’une plaie.' },
  chiffon: { nom: 'Chiffon', le: 'le ', cat: 'soin', t: [1, 1], p: .04, pile: 6, q: [1, 3], desc: 'Bandage de fortune. La plaie peut s’infecter.' },
  trousse: { nom: 'Trousse de soins', le: 'la ', cat: 'soin', t: [2, 2], p: .7, desc: 'Ferme toutes les plaies et rend des forces.' },
  antidouleurs: { nom: 'Antidouleurs', le: 'les ', cat: 'soin', t: [1, 1], p: .01, pile: 6, q: [1, 3], desc: 'On marche normalement malgré les blessures, pendant quatre minutes.' },
  antibiotiques: { nom: 'Antibiotiques', le: 'les ', cat: 'soin', t: [1, 1], p: .01, pile: 6, q: [1, 2], desc: 'Soignent la maladie.' },

  '9mm': { nom: 'Munitions 9 mm', le: 'les ', cat: 'munition', t: [1, 1], p: .012, pile: 40, q: [3, 8], desc: 'Pour le pistolet.' },
  cal12: { nom: 'Cartouches calibre 12', le: 'les ', cat: 'munition', t: [1, 1], p: .045, pile: 16, q: [2, 4], desc: 'Pour le fusil à pompe.' },
  762: { nom: 'Munitions 7,62', le: 'les ', cat: 'munition', t: [1, 1], p: .017, pile: 40, q: [4, 10], desc: 'Pour le fusil d’assaut.' },

  hache: { nom: 'Hache', le: 'la ', cat: 'arme', t: [3, 1], p: 1.5, desc: 'Silencieuse. Ne tombe jamais à court.' },
  pistolet: { nom: 'Pistolet', le: 'le ', cat: 'arme', t: [2, 1], p: .9, cal: '9mm', mag: 15, desc: 'Calibre 9 mm.' },
  pompe: { nom: 'Fusil à pompe', le: 'le ', cat: 'arme', grande: true, t: [5, 1], p: 3.3, cal: 'cal12', mag: 6, desc: 'Calibre 12. Dévastateur de près.' },
  fusil: { nom: "Fusil d'assaut", le: 'le ', cat: 'arme', grande: true, t: [5, 2], p: 4, cal: '762', mag: 30, desc: 'Calibre 7,62. S’entend de très loin.' },

  casquette: { nom: 'Casquette', le: 'la ', cat: 'vetement', slot: 'tete', t: [1, 1], p: .1, chaud: .03, tissu: 1, desc: 'Ne tient pas chaud.' },
  bonnet: { nom: 'Bonnet de laine', le: 'le ', cat: 'vetement', slot: 'tete', t: [1, 1], p: .1, chaud: .16, tissu: 1, desc: 'Tient chaud la nuit.' },
  casque: { nom: 'Casque militaire', le: 'le ', cat: 'vetement', slot: 'tete', t: [2, 2], p: 1.3, chaud: .05, armure: .16, desc: 'Amortit les coups.' },
  blouson: { nom: 'Blouson de toile', le: 'le ', cat: 'vetement', slot: 'veste', t: [3, 2], p: .8, chaud: .25, grille: 2, tissu: 3, desc: 'Mince, mais il a des poches.' },
  veste_chasse: { nom: 'Veste de chasse', le: 'la ', cat: 'vetement', slot: 'veste', t: [3, 2], p: 1.4, chaud: .46, armure: .06, grille: 3, tissu: 3, desc: 'Épaisse, avec de grandes poches.' },
  parka: { nom: 'Parka', le: 'la ', cat: 'vetement', slot: 'veste', t: [3, 2], p: 1.6, chaud: .62, armure: .04, grille: 3, tissu: 3, desc: 'Le vêtement le plus chaud.' },
  veste_mil: { nom: 'Veste militaire', le: 'la ', cat: 'vetement', slot: 'veste', t: [3, 2], p: 1.9, chaud: .4, armure: .14, grille: 4, tissu: 3, desc: 'Renforcée, beaucoup de poches.' },

  musette: { nom: 'Musette', le: 'la ', cat: 'sac', slot: 'sac', t: [2, 2], p: .5, grille: 2, desc: 'Petite sacoche en toile.' },
  sac_ecole: { nom: "Sac d'école", le: 'le ', cat: 'sac', slot: 'sac', t: [3, 3], p: .7, grille: 3, desc: 'Il reste des miettes au fond.' },
  sac_mil: { nom: 'Sac militaire', le: 'le ', cat: 'sac', slot: 'sac', t: [3, 3], p: 1.6, grille: 5, desc: 'Solide et profond.' },
  sac_rando: { nom: 'Sac de randonnée', le: 'le ', cat: 'sac', slot: 'sac', t: [3, 3], p: 1.7, grille: 6, desc: 'Le plus grand des sacs.' },

  radio_batterie: { nom: 'Batterie', le: 'la ', cat: 'radio', t: [2, 2], p: 3.2, desc: 'Pièce de la radio.' },
  radio_antenne: { nom: 'Antenne', le: "l'", cat: 'radio', t: [3, 1], p: .9, desc: 'Pièce de la radio.' },
  radio_emetteur: { nom: 'Émetteur', le: "l'", cat: 'radio', t: [2, 2], p: 2.4, desc: 'Pièce de la radio.' },
  radio_quartz: { nom: 'Quartz', le: 'le ', cat: 'radio', t: [1, 1], p: .05, desc: 'Pièce de la radio. Fixe la fréquence.' }
};
const PIECES = ['radio_batterie', 'radio_antenne', 'radio_emetteur', 'radio_quartz'];  /* même ordre que Monde.points.pieces */

/* Tables de butin : [chance de ne rien trouver, {objet: poids}] */
const TABLES = {
  cuisine: [.2, { bouteille: 12, soda: 8, cassoulet: 8, raviolis: 8, sardines: 7, peches: 6, pain: 9, pomme: 8, riz: 6, barre: 5, saucisson: 4, ouvre_boite: 6, couteau: 4, pastilles: 2 }],
  maison: [.32, { bouteille: 8, soda: 5, barre: 6, cassoulet: 4, pomme: 3, chiffon: 8, bandage: 5, antidouleurs: 5, antibiotiques: 1, pastilles: 3, bonnet: 6, casquette: 5, blouson: 3, parka: 2.5, sac_ecole: 6, musette: 5, couteau: 3, couverture: 2, gourde: 2, '9mm': 4, pistolet: .4 }],
  atelier: [.32, { hache: 7, couteau: 7, ouvre_boite: 3, chiffon: 10, bandage: 4, bouteille: 8, soda: 6, barre: 6, gourde: 4, cal12: 4, veste_chasse: 3, musette: 3, sac_rando: 1.5 }],
  medical: [.15, { bandage: 22, trousse: 6, antidouleurs: 12, antibiotiques: 12, pastilles: 10, chiffon: 5, bouteille: 9, couverture: 6, barre: 4 }],
  police: [.22, { '9mm': 24, pistolet: 5, pompe: 4, cal12: 9, bandage: 10, casque: 3, veste_mil: 2, bouteille: 7, barre: 6, musette: 4, couverture: 3 }],
  militaire: [.2, { 762: 18, fusil: 3.5, '9mm': 8, pistolet: 2, cal12: 2, casque: 6, veste_mil: 6, sac_mil: 5, gourde: 8, trousse: 5, barre: 8, cassoulet: 8, pastilles: 6, bandage: 9, couverture: 4, antibiotiques: 3 }],
  ferme: [.3, { pomme: 15, saucisson: 8, peches: 8, pain: 6, riz: 5, bouteille: 9, gourde: 4, cal12: 9, pompe: 2.5, hache: 6, couteau: 4, veste_chasse: 6, bonnet: 4, sac_rando: 3.5, chiffon: 6 }]
};
/* Présence minimale au premier jour, pour qu'aucune partie ne soit bloquée ; et plafond d'armes à feu. */
const GARANTIES = [['ouvre_boite', 2, 'cuisine'], ['sac_ecole', 1, 'maison'], ['bonnet', 1, 'maison'], ['pastilles', 2, 'medical', 'maison'], ['antibiotiques', 1, 'medical'], ['bandage', 3, 'medical', 'maison'], ['pompe', 1, 'police', 'ferme'], ['fusil', 1, 'militaire']];
const PLAFONDS = { pistolet: 2, pompe: 2, fusil: 2 };
const RETOUR = .2;                       /* part des endroits vides regarnis chaque jour */

/* ------------------------------------------------------------------ *
 *  2. État
 * ------------------------------------------------------------------ */
const etat = { vie: 100, soif: 100, faim: 100, souffle: 100, chaleur: 100, saigne: 0, malade: 0 };
let interne, equip, poches, raccourcis, graine = 1, temps = 0, jour = 0;
let butins = [], sol = [], proches = [], compteur = 0;
let enCours = null, fini = false, cree = false, scene = null, camera = null;
const J = { x: 0, y: 0, z: 0, allure: 0, dansEau: false, interieur: false, nuit: 0, vivant: true };
const points = [];
const SLOTS = { tete: 'Tête', veste: 'Veste', sac: 'Sac', mains: 'Mains', epaule: 'Épaule' };

/* tirage reproductible : même graine, mêmes objets */
const des = (i, k, s = 0) => alea2(i * 997 + k, 31 + s * 13, graine);
const dire = texte => { if (ouvert) noter(texte); Evt.emettre('message', { texte }); };
const son = (nom, o) => { if (typeof Sons !== 'undefined' && Sons.jouer) Sons.jouer(nom, o || {}); };
const min1 = s => s.charAt(0).toLowerCase() + s.slice(1);
const estEau = o => o.id === 'bouteille' || o.id === 'gourde';
const nomDe = o => o.id === 'hache' && o.etat === 2 ? 'Hache de fortune' : o.id === 'bouteille' && !o.n ? 'Bouteille vide' : DEF[o.id].nom;
const avecArticle = o => DEF[o.id].le + min1(nomDe(o));
const virgule = (v, n = 1) => v.toFixed(n).replace('.', ',');

function nouveau(id, plus) {
  const d = DEF[id], o = { uid: ++compteur, id, n: d.dose || 1, etat: 0 };
  if (d.grille) o.contenu = [];
  if (d.cal) o.charge = 0;
  return Object.assign(o, plus);
}
function poids(o) {
  const d = DEF[o.id]; let p = d.dose ? d.pv + d.p * o.n : d.p * o.n;
  if (o.contenu) for (const c of o.contenu) p += poids(c);
  return p;
}
function poidsTotal() {
  let p = 0;
  for (const c of poches.contenu) p += poids(c);
  for (const s in equip) if (equip[s]) p += poids(equip[s]);
  return p;
}
const isolation = () => {
  let v = 0; for (const s of ['tete', 'veste']) { const o = equip[s]; if (o) v += (DEF[o.id].chaud || 0) * [1, .88, .65][o.etat]; }
  return Math.min(v, .88);
};
const armure = () => { let v = 0; for (const s of ['tete', 'veste']) { const o = equip[s]; if (o) v += (DEF[o.id].armure || 0) * [1, .8, .5][o.etat]; } return v; };

/* ------------------------------------------------------------------ *
 *  3. Rangement
 * ------------------------------------------------------------------ */
const conteneur = cle => cle === 'poches' ? poches : equip[cle];
const lignes = cle => cle === 'poches' ? 2 : DEF[equip[cle].id].grille;
const cles = () => ['poches', 'veste', 'sac'].filter(c => conteneur(c) && conteneur(c).contenu);
const lx = (o, r) => DEF[o.id].t[r ? 1 : 0], ly = (o, r) => DEF[o.id].t[r ? 0 : 1];

function libre(cle, o, x, y, r) {
  const l = lx(o, r), h = ly(o, r);
  if (x < 0 || y < 0 || x + l > LARGEUR || y + h > lignes(cle)) return false;
  for (const c of conteneur(cle).contenu) if (c !== o && x < c.x + lx(c, c.r) && c.x < x + l && y < c.y + ly(c, c.r) && c.y < y + h) return false;
  return true;
}
function trouverPlace(o, prefere) {
  const l = cles(); if (prefere && l.includes(prefere)) { l.splice(l.indexOf(prefere), 1); l.unshift(prefere); }
  for (const r of DEF[o.id].t[0] === DEF[o.id].t[1] ? [0] : [0, 1]) for (const cle of l) {
    if (conteneur(cle) === o) continue;
    for (let y = 0; y < lignes(cle); y++) for (let x = 0; x < LARGEUR; x++) if (libre(cle, o, x, y, r)) return { cle, x, y, r };
  }
  return null;
}
function* portes() {
  for (const c of cles()) yield* conteneur(c).contenu;
  for (const s in equip) if (equip[s]) yield equip[s];
}
function lieu(o) {
  for (const s in equip) if (equip[s] === o) return { slot: s };
  for (const cle of cles()) if (conteneur(cle).contenu.includes(o)) return { cle, x: o.x, y: o.y, r: o.r };
  const s = sol.find(s => s.o === o); return s ? { sol: s } : null;
}
/* charge de l'arme : celle en main vit dans Armes.charge, les autres dans l'objet */
const armesOk = () => typeof Armes !== 'undefined' && Armes.charge;
function lireCharge(o) { if (o && o === equip.mains && DEF[o.id].cal && armesOk() && Armes.charge[o.id] != null) o.charge = Armes.charge[o.id]; return o ? o.charge || 0 : 0; }
function mettreEnMain(o) {
  lireCharge(equip.mains);
  equip.mains = o || null;
  if (o && DEF[o.id].cal && armesOk()) Armes.charge[o.id] = o.charge || 0;
  Evt.emettre('equiper', { id: o ? o.id : null });
}
function detacher(o) {
  const l = lieu(o); if (!l) return null;
  if (l.slot === 'mains') mettreEnMain(null); else if (l.slot) equip[l.slot] = null;
  else if (l.cle) { const c = conteneur(l.cle).contenu; c.splice(c.indexOf(o), 1); }
  else oterSol(l.sol);
  return l;
}
function rangerEn(o, p) { o.x = p.x; o.y = p.y; o.r = p.r ? 1 : 0; conteneur(p.cle).contenu.push(o); }

/* verse o dans les piles existantes ; renvoie ce qui reste */
function empiler(o) {
  const d = DEF[o.id]; if (!d.pile) return o.n;
  for (const c of portes()) if (c !== o && c.id === o.id && c.n < d.pile) {
    const k = Math.min(d.pile - c.n, o.n); c.n += k; o.n -= k; c.etat = Math.max(c.etat, o.etat); if (!o.n) break;
  }
  return o.n;
}
/* range un objet détaché : vrai si tout est rangé */
function ranger(o, prefere) {
  if (!empiler(o)) return true;
  if (o.contenu && o.contenu.length) return false;
  if (DEF[o.id].grande && !equip.epaule) { equip.epaule = o; return true; }
  const p = trouverPlace(o, prefere); if (!p) return false;
  rangerEn(o, p); return true;
}
function rendre(o, l) {                  /* remet o là d'où il vient */
  if (l.slot === 'mains') mettreEnMain(o); else if (l.slot) equip[l.slot] = o;
  else if (l.cle && libre(l.cle, o, l.x, l.y, l.r)) rangerEn(o, l);
  else if (l.sol) { sol.push(l.sol); marquer(l.sol, false); solSale = true; } else if (!ranger(o)) poserSol(o);
}
function ramasser(o) {
  const l = lieu(o), d = DEF[o.id]; if (!l || !l.sol || fini) return false;
  if (d.slot && !equip[d.slot]) { detacher(o); equip[d.slot] = o; }
  else if (d.cat === 'arme' && !equip.mains) { detacher(o); mettreEnMain(o); }
  else {
    const n = o.n;
    if (!ranger(o)) {
      if (o.n !== n) { aPart(l.sol); son('ramasser', { vol: .7 }); }
      dire(o.contenu && o.contenu.length ? 'Il est plein. Je dois le vider ou l’enfiler à la place du mien.' : 'Je n’ai plus de place.'); change(); return false;
    }
    oterSol(l.sol);
  }
  const k = raccourcis.indexOf(null);
  if (k >= 0 && lieu(o) && (d.cat === 'arme' || o.id === 'bouteille' || o.id === 'bandage') && !raccourcis.some(r => r && r.id === o.id)) raccourcis[k] = { uid: o.uid, id: o.id };
  son('ramasser', { vol: .7 }); change(); return true;
}
/* prend l'arme en main ; l'ancienne va à l'épaule, à la place de la nouvelle, ou ailleurs dans le sac */
function degainer(o) {
  const v = equip.mains;
  if (v === o) {
    mettreEnMain(null);
    if (!ranger(o)) { mettreEnMain(o); dire('Je n’ai pas la place de ranger mon arme.'); return false; }
    change(); return true;
  }
  const l = detacher(o); if (!l) return false;
  mettreEnMain(o);
  if (v) {
    if (DEF[v.id].grande && !equip.epaule) equip.epaule = v;
    else if (l.cle && libre(l.cle, v, l.x, l.y, l.r)) rangerEn(v, l);
    else if (!ranger(v)) {
      if (l.sol) poserSol(v); else { mettreEnMain(v); rendre(o, l); dire('Je n’ai pas la place de changer d’arme.'); change(); return false; }
    }
  }
  change(); return true;
}
/* enfile un vêtement ou un sac ; le contenu de l'ancien passe dans le nouveau */
function enfiler(o) {
  const s = DEF[o.id].slot, v = s && equip[s]; if (!s || v === o) return false;
  const l = detacher(o); if (!l) return false;
  if (l.sol) son('ramasser', { vol: .7 });
  equip[s] = o;
  if (v) {
    if (v.contenu) for (const c of v.contenu.splice(0)) { const p = trouverPlace(c, s); p ? rangerEn(c, p) : poserSol(c); }
    if (l.cle && conteneur(l.cle) && libre(l.cle, v, l.x, l.y, l.r)) rangerEn(v, l); else poserSol(v);
  }
  change(); return true;
}
function retirer(o) {
  const l = lieu(o); if (!l || !l.slot) return false;
  if (o.contenu && o.contenu.length) { dire('Il faut d’abord vider ' + avecArticle(o) + '.'); return false; }
  equip[l.slot] = null;
  if (!ranger(o)) { equip[l.slot] = o; dire('Je n’ai pas la place de ranger ' + avecArticle(o) + '.'); return false; }
  change(); return true;
}
function jeter(o) { const l = lieu(o); if (!l || l.sol) return; detacher(o); poserSol(o); son('ramasser', { vol: .5, ton: .8 }); change(); }
function consommer(o, n = 1) {
  const l = lieu(o); if (!l) return;
  o.n = Math.max(0, o.n - n);
  if (!o.n && !estEau(o)) detacher(o); else if (l.sol) aPart(l.sol);
  change();
}
function compte(id) {
  id = String(id); if (!DEF[id]) return 0;
  let n = 0; for (const o of portes()) if (o.id === id) n += DEF[id].dose ? 1 : o.n; return n;
}
function prendre(id, n) {
  id = String(id); let r = 0; if (!DEF[id]) return 0;
  for (const o of [...portes()].filter(o => o.id === id).sort((p, q) => p.n - q.n)) {
    if (r >= n) break; const k = DEF[id].dose ? 1 : Math.min(o.n, n - r); r += k;
    if (DEF[id].dose || k >= o.n) detacher(o); else o.n -= k;
  }
  if (r) change(); return r;
}

/* ------------------------------------------------------------------ *
 *  4. Objets au sol et butin
 * ------------------------------------------------------------------ */
let solSale = true;
const hSol = (x, z, y) => typeof Monde !== 'undefined' && Monde.sol ? Monde.sol(x, z, y) : 0;

/* le butin d'origine est repéré par son endroit (b) et son rang (k) */
function marquer(s, pris) { if (s.b >= 0) { const b = butins[s.b]; b.pris = pris ? b.pris | 1 << s.k : b.pris & ~(1 << s.k); } }
function oterSol(s) { const i = sol.indexOf(s); if (i >= 0) sol.splice(i, 1); marquer(s, true); solSale = true; }
/* un butin entamé devient un objet posé, enregistré tel quel */
function aPart(s) { if (s.b >= 0) { marquer(s, true); s.b = -1; } }
function poserSol(o) {
  delete o.x; delete o.y; delete o.r;
  let dx = 0, dz = -1;
  if (camera) { camera.getWorldDirection(V1); const l = Math.hypot(V1.x, V1.z) || 1; dx = V1.x / l; dz = V1.z / l; }
  const e = (des(o.uid, 1) - .5) * .9, d = .55 + des(o.uid, 2) * .45;
  let x = J.x + dx * d - dz * e, z = J.z + dz * d + dx * e;
  if (!accessible(x, J.y + .3, z)) { x = J.x; z = J.z; }
  sol.push({ o, x, y: hSol(x, z, J.y), z, a: des(o.uid, 3) * 6.283, b: -1, k: 0 }); solSale = true;
}
function tirer(i, gen) {
  const t = TABLES[Monde.butins[i].type] || TABLES.maison, l = [], k0 = gen * 40;
  if (des(i, k0 + 1, 1) < t[0]) return l;
  const nb = des(i, k0 + 2, 1) < .2 ? 2 : 1, w = id => t[1][id] * (gen && DEF[id].cat === 'arme' ? .4 : 1);
  let total = 0; for (const id in t[1]) total += w(id);
  for (let k = 0; k < nb; k++) {
    let r = des(i, k0 + 10 + k, 2) * total, id;
    for (id in t[1]) if ((r -= w(id)) < 0) break;
    l.push(proto(id, i, k0 + k));
  }
  return l;
}
function proto(id, i, k) {
  const d = DEF[id], e = des(i, k + 20, 3), p = { id, etat: e < .35 ? 0 : e < .78 ? 1 : 2, n: d.dose || 1 };
  if (d.q) p.n = d.q[0] + Math.floor(des(i, k + 30, 4) * (d.q[1] - d.q[0] + 1));
  if (d.cal) p.charge = Math.floor(des(i, k + 35, 5) * d.mag * .45);
  return p;
}
function premierTirage() {
  const T = Monde.butins.map((b, i) => tirer(i, 0)), nb = {};
  for (const l of T) for (const p of l) {
    nb[p.id] = (nb[p.id] || 0) + 1;
    if (nb[p.id] > PLAFONDS[p.id]) { p.id = DEF[p.id].cal; p.n = DEF[p.id].q[0] + 1; delete p.charge; }
  }
  GARANTIES.forEach(([id, n, ...types], g) => {
    for (const type of types) {
      const l = []; Monde.butins.forEach((b, i) => { if (b.type === type && !(T[i][0] && T[i][0].garanti)) l.push(i); });
      for (let c = 0; (nb[id] || 0) < n && l.length; c++) {
        const i = l.splice(Math.floor(des(g * 9 + c, 5, 9) * l.length), 1)[0];
        if (T[i].some(p => p.id === id)) continue;
        T[i] = [Object.assign(proto(id, i, 7), { garanti: 1 })]; nb[id] = (nb[id] || 0) + 1;
      }
    }
  });
  return T;
}
function garnir(i, l) {
  const b = Monde.butins[i]; butins[i].nb = l.length;
  l.forEach((p, k) => {
    if (butins[i].pris >> k & 1) return;
    const o = nouveau(p.id, { n: p.n, etat: p.etat }); if (p.charge != null) o.charge = p.charge;
    let x = b.x, z = b.z; const y = b.y;
    if (k) { const an = des(i, 50, 6) * 6.283, x2 = x + Math.cos(an) * .22, z2 = z + Math.sin(an) * .22; if (Math.abs(hSol(x2, z2, y + .02) - y) < .06) { x = x2; z = z2; } else x += .1; }
    sol.push({ o, x, y, z, a: des(i, 60 + k, 7) * 6.283, b: i, k });
  });
  solSale = true;
}
function semer(sauve) {
  sol = []; butins = [];
  if (typeof Monde === 'undefined' || !Monde.butins) return;
  const T = premierTirage();
  Monde.butins.forEach((b, i) => { butins[i] = { gen: 0, pris: 0, nb: 0 }; });
  if (sauve) for (const [i, gen, pris] of sauve) if (butins[i]) { butins[i].gen = gen; butins[i].pris = pris; }
  butins.forEach((b, i) => garnir(i, b.gen ? tirer(i, b.gen) : T[i]));
}
/* les pièces de radio ne disparaissent jamais : toute pièce introuvable revient à son endroit d'origine */
function poserPieces() {
  if (typeof Monde === 'undefined' || !Monde.points || !Monde.points.pieces) return;
  const vus = new Set(), voir = o => { vus.add(o.id); if (o.contenu) o.contenu.forEach(voir); };
  for (const o of portes()) voir(o); for (const s of sol) voir(s.o);
  Monde.points.pieces.slice(0, 4).forEach((p, i) => { if (!vus.has(PIECES[i])) sol.push({ o: nouveau(PIECES[i]), x: p.x, y: p.y, z: p.z, a: i, b: -1, k: 0 }); });
  solSale = true;
}
function regarnir() {
  butins.forEach((b, i) => {
    if (b.pris !== (1 << b.nb) - 1 || des(i, 70 + jour, 8) >= RETOUR) return;
    const m = Monde.butins[i]; if (Math.hypot(m.x - J.x, m.z - J.z) < 45) return;
    b.gen++; b.pris = 0; garnir(i, tirer(i, b.gen));
  });
}

/* ------------------------------------------------------------------ *
 *  5. Actions
 * ------------------------------------------------------------------ */
function lancer(texte, duree, bruitage, fin) {
  if (enCours || fini) return false;
  enCours = { texte, duree, t: 0, fin }; if (bruitage) son(bruitage, { vol: .8 });
  fermerMenu(); return true;
}
function annuler() { if (enCours) { enCours = null; dire('J’ai été interrompu.'); } }
function tomberMalade(s) { if (etat.malade <= 0) interne.alerteMal = 25; etat.malade = Math.max(etat.malade, s); }
function avaler(f, s) { interne.aFaim += f; if (s > 0) interne.aSoif += s; else etat.soif = Math.max(0, etat.soif + s); }
const encore = o => !!lieu(o);

function source() {                      /* eau à portée des mains */
  if (typeof Monde === 'undefined') return null;
  if (Monde.points && Monde.points.puits) for (const p of Monde.points.puits) if (Math.hypot(p.x - J.x, p.z - J.z) < 2.5 && Math.abs(p.y - J.y) < 2) return 'puits';
  if (Monde.eau) for (let i = 0; i < 9; i++) { const d = i ? 1.3 : 0, an = i * .785; if (Monde.eau(J.x + Math.cos(an) * d, J.z + Math.sin(an) * d) > .02) return 'lac'; }
  return null;
}
function risqueEau() { if (Math.random() < .25) tomberMalade(300); }
function boireSource(s) {
  return lancer(s === 'puits' ? 'Je bois à la pompe' : 'Je bois l’eau du lac', 2, s === 'puits' ? 'pompe_eau' : 'boire', () => {
    avaler(0, 25); if (s === 'puits') son('boire', { vol: .8 }); else risqueEau();
  });
}
function remplir(o, s) {
  return lancer('Je remplis ' + avecArticle(o), 3, s === 'puits' ? 'pompe_eau' : 'boire', () => {
    const l = lieu(o); if (!l) return;
    if (s === 'lac') o.eau = 1; else if (!o.n) delete o.eau;
    o.n = DEF[o.id].dose; if (l.sol) aPart(l.sol); change();
  });
}
const aRemplir = () => { let m = null; for (const o of portes()) if (estEau(o) && o.n < DEF[o.id].dose && (!m || o.n < m.n)) m = o; return m; };

function boire(o) {
  const d = DEF[o.id];
  if (!o.n) { dire('Elle est vide.'); return false; }
  return lancer('Je bois', 2, 'boire', () => { if (!encore(o)) return; avaler(d.f || 0, d.s); if (o.eau) risqueEau(); if (o.n <= 1) delete o.eau; consommer(o); });
}
const aOutil = () => compte('ouvre_boite') || compte('couteau');
function manger(o) {
  const d = DEF[o.id], outil = !d.conserve || aOutil();
  return lancer(outil ? 'Je mange' : 'J’éventre la boîte', outil ? 3 : 5, outil ? 'manger' : 'hache_dur', () => {
    if (!encore(o)) return;
    const k = (outil ? 1 : .5) * (o.etat === 2 ? .8 : 1);
    if (!outil) { son('manger', { vol: .8 }); Evt.emettre('bruit', { x: J.x, z: J.z, portee: 14 }); dire('La moitié est perdue. Il me faut un ouvre-boîte ou un couteau.'); }
    avaler(d.f * k, d.s > 0 ? d.s * k : d.s || 0);
    if (d.perissable && o.etat === 2 && Math.random() < .12) tomberMalade(180);
    consommer(o);
  });
}
function soigner(o) {
  const id = o.id, comprime = f => lancer('J’avale un comprimé', 1.5, 'manger', () => { if (encore(o)) { f(); consommer(o); } });
  if (id === 'bandage' || id === 'chiffon') {
    if (!etat.saigne) { dire('Je ne saigne pas.'); return false; }
    return lancer('Je bande la plaie', id === 'bandage' ? 3.5 : 5, 'soin', () => {
      if (!encore(o)) return; etat.saigne = Math.max(0, etat.saigne - 1); if (id === 'chiffon' && Math.random() < .15) tomberMalade(180);
      consommer(o); dire(etat.saigne ? 'Je saigne encore.' : 'Le saignement s’est arrêté.');
    });
  }
  if (id === 'trousse') {
    if (!etat.saigne && etat.vie >= 95) { dire('Je n’en ai pas besoin.'); return false; }
    return lancer('Je me soigne', 6, 'soin', () => { if (!encore(o)) return; etat.saigne = 0; interne.aVie += 45; consommer(o); });
  }
  if (id === 'antidouleurs') return comprime(() => { interne.calme = 240; dire('La douleur s’éloigne.'); });
  if (id === 'antibiotiques') {
    if (etat.malade <= 0) { dire('Je ne suis pas malade.'); return false; }
    return comprime(() => { etat.malade = Math.min(etat.malade, 20); dire('Ça devrait passer.'); });
  }
  if (id === 'couverture') return lancer('Je m’enveloppe dans la couverture', 3, 'soin', () => { if (!encore(o)) return; etat.chaleur = Math.min(100, etat.chaleur + 45); interne.mouille *= .3; interne.abri = 180; consommer(o); });
  if (id === 'pastilles') { for (const b of portes()) if (b.eau && b.n) return purifier(b); dire('Je n’ai pas d’eau à purifier.'); }
  return false;
}
function purifier(b) {
  return lancer('Je purifie l’eau', 2, 'clic', () => { if (!encore(b) || !prendre('pastilles', 1)) return; delete b.eau; change(); dire('L’eau est potable.'); });
}
function decouper(o) {
  return lancer('Je découpe le tissu', 4, 'sac_ouvre', () => {
    if (!encore(o)) return; detacher(o); const c = nouveau('chiffon', { n: DEF[o.id].tissu }); if (!ranger(c)) poserSol(c); change();
  });
}
function decharger(o) {
  const n = lireCharge(o); if (!n) return false;
  o.charge = 0; if (o === equip.mains && armesOk()) Armes.charge[o.id] = 0;
  const c = nouveau(DEF[o.id].cal, { n }); if (!ranger(c)) poserSol(c); son('charg_sort', { vol: .7 }); change(); return true;
}
function diviser(o) {
  const c = nouveau(o.id, { n: Math.floor(o.n / 2), etat: o.etat }), p = trouverPlace(c); if (!p) { dire('Je n’ai plus de place.'); return false; }
  o.n -= c.n; rangerEn(c, p); change(); return true;
}
/* liste des actions possibles ; la première est l'action principale (secondaire : jamais au double-clic) */
function actions(o) {
  const d = DEF[o.id], l = [], ici = lieu(o), add = (texte, f, secondaire) => l.push({ texte, f, secondaire }); if (!ici) return l;
  const auSol = !!ici.sol;
  if (auSol) add(d.slot && !equip[d.slot] ? 'Enfiler' : 'Prendre', () => ramasser(o));
  if (d.cat === 'boisson') {
    if (o.n) add('Boire', () => boire(o));
    if (d.dose) {
      const s = source(); if (s && o.n < d.dose) add(s === 'puits' ? 'Remplir à la pompe' : 'Remplir au lac', () => remplir(o, s));
      if (o.eau && o.n && compte('pastilles')) add('Purifier', () => purifier(o));
      if (o.n && !auSol) add('Vider', () => { o.n = 0; delete o.eau; change(); }, true);
    }
  } else if (d.cat === 'nourriture') add(d.conserve && !aOutil() ? 'Éventrer et manger (moitié perdue)' : 'Manger', () => manger(o));
  else if (d.cat === 'soin') add(o.id === 'bandage' || o.id === 'chiffon' ? 'Bander une plaie' : o.id === 'pastilles' ? 'Purifier de l’eau' : 'Utiliser', () => soigner(o));
  else if (d.cat === 'arme' && !auSol) { add(o === equip.mains ? 'Ranger' : 'Prendre en main', () => degainer(o)); if (d.cal && lireCharge(o)) add('Décharger', () => decharger(o)); }
  if (d.slot) {
    if (equip[d.slot] === o) add('Retirer', () => retirer(o)); else if (!auSol || equip[d.slot]) add(equip[d.slot] ? 'Enfiler à la place' : 'Enfiler', () => enfiler(o));
    if (d.tissu && !auSol && !(o.contenu && o.contenu.length)) add('Découper en chiffons', () => decouper(o), true);
  }
  if (!auSol && d.pile && o.n > 1) add('Diviser', () => diviser(o), true);
  if (!auSol) add('Jeter', () => jeter(o), true);
  return l;
}
function principale(o) { const p = actions(o)[0]; if (!p || p.secondaire) return false; p.f(); return true; }

function resoudre(i) {
  const r = raccourcis[i]; if (!r) return null; let m = null;
  for (const o of portes()) if (o.id === r.id && (!m || (!m.n && o.n) || (o.uid === r.uid && (o.n || !m.n)))) m = o;
  return m;
}
function raccourci(n) {
  if (fini || !cree) return false;
  const o = resoudre(n - 1); if (!o) return false;
  if (DEF[o.id].cat === 'arme') return degainer(o);
  if (principale(o)) return true;
  if (estEau(o) && !o.n) dire('Elle est vide.'); return false;
}
function affecter(o, i) {
  const l = lieu(o); if (!l || l.sol) { dire('Je dois d’abord le ramasser.'); return; }
  for (let k = 0; k < 6; k++) if (raccourcis[k] && raccourcis[k].id === o.id) raccourcis[k] = null;
  raccourcis[i] = { uid: o.uid, id: o.id }; son('clic', { vol: .4 }); change();
}

/* ------------------------------------------------------------------ *
 *  6. Corps : évolution dans le temps
 * ------------------------------------------------------------------ */
const taux = { vie: 0, soif: 0, faim: 0, chaleur: 0 }, avant = { vie: 100, soif: 100, faim: 100, chaleur: 100 };
let tRegle = 0, tMsg = 0, poidsMemo = 0, reserveMemo = 0;

function maj(dt, j) {
  if (!cree || !interne) return;
  if (j) {
    J.x = j.pos.x; J.y = j.pos.y; J.z = j.pos.z; J.allure = j.allure || 0; J.dansEau = !!j.dansEau; J.interieur = !!j.interieur;
    J.nuit = +j.nuit || 0; J.vivant = j.vivant !== false;
  }
  if (J.vivant && !fini) {
    vivre(dt);
    temps += dt; const n = Math.floor(temps / JOUR); if (n > jour) { jour = n; regarnir(); }
    if (enCours && (enCours.t += dt) >= enCours.duree) { const e = enCours; enCours = null; e.fin(); change(); }
  }
  if ((tRegle -= dt) <= 0) { tRegle = .35; majSol(); if (ouvert) majProximite(); }
  afficher();
}
function vivre(dt) {
  const e = etat, n = interne, sprint = J.allure > 1.4, arret = J.allure < .1, mal = e.malade > 0, froid = e.chaleur < 35, iso = isolation();
  e.soif = borne(e.soif - dt * 100 / 540 * (sprint ? 1.8 : arret ? .85 : 1) * (mal ? 1.7 : 1), 0, 100);
  e.faim = borne(e.faim - dt * 100 / 840 * (sprint ? 1.7 : arret ? .85 : 1) * (froid ? 1.3 : 1), 0, 100);
  /* ce qu'on avale profite peu à peu */
  let k = Math.min(n.aSoif, dt * 9); n.aSoif -= k; e.soif = Math.min(100, e.soif + k);
  k = Math.min(n.aFaim, dt * 9); n.aFaim -= k; e.faim = Math.min(100, e.faim + k);
  k = Math.min(n.aVie, dt * 2.5); n.aVie -= k; e.vie = Math.min(100, e.vie + k);
  /* souffle */
  const charge = borne((poidsMemo - 10) / 25);
  e.souffle = borne(e.souffle + dt * (sprint ? -7 * (1 + charge * .7) : (arret ? 13 : 8) * (1 - charge * .3) * (mal || e.soif < 1 || e.faim < 1 ? .6 : 1)), 0, 100);
  /* chaleur */
  if (J.dansEau) n.mouille = Math.min(1, n.mouille + dt * .5); else n.mouille = Math.max(0, n.mouille - dt / (J.interieur ? 110 : 200));
  if (n.abri > 0) n.abri -= dt;
  const but = borne(100 - 95 * J.nuit * (1 - iso) * (J.interieur ? .35 : 1) * (n.abri > 0 ? .5 : 1) - 48 * n.mouille * (1 - iso * .4) * (.7 + .5 * J.nuit) + (sprint ? 15 : 0), 0, 100);
  e.chaleur = but < e.chaleur ? Math.max(but, e.chaleur - dt * (.22 + .35 * n.mouille)) : Math.min(but, e.chaleur + dt * .7);
  if (n.calme > 0) n.calme -= dt;
  if (mal) { e.malade = Math.max(0, e.malade - dt); if (!e.malade) dire('Je me sens mieux.'); }
  if (n.alerteMal > 0) n.alerteMal -= dt;
  /* vie */
  let perte = 0, pire = 0, cause = ''; const p = (v, c) => { if (v > pire) { pire = v; cause = c; } perte += v; };
  if (e.saigne) p(.3 * e.saigne, 'saignement');
  if (e.soif <= 0) p(.32, 'soif');
  if (e.faim <= 0) p(.2, 'faim');
  if (e.chaleur < 20) p(.3 * (1 - e.chaleur / 20), 'froid');
  if (mal && e.vie > 15) p(.09, 'maladie');
  if (perte) e.vie -= perte * dt;
  else if (!mal && e.soif > 40 && e.faim > 40) e.vie = Math.min(100, e.vie + dt * mix(.07, .2, (Math.min(e.soif, e.faim) - 40) / 60));
  if (e.vie <= 0) mourir(cause);
  for (const c in taux) { const v = (e[c] - avant[c]) / Math.max(dt, 1e-4); avant[c] = e[c]; taux[c] += (v - taux[c]) * Math.min(1, dt * 1.6); }
  if ((tMsg -= dt) <= 0) { tMsg = .5; ressentir(); }
}
function mourir(cause) {
  if (fini) return; fini = true; etat.vie = 0; enCours = null; ouvrir(false); afficher();
  Evt.emettre('mort', { cause });
}
function blesser(degats, saigne) {
  if (fini || !interne) return;
  annuler();
  etat.vie = Math.max(0, etat.vie - degats * (1 - armure()));
  if (saigne) { if (etat.saigne < 4) etat.saigne++; const v = equip.veste; if (v && v.etat < 2 && Math.random() < .12) { v.etat++; change(); } }
  if (etat.vie <= 0) mourir('blessures');
}
function vitesse() {
  let v = 1 - borne((poidsMemo - 11) / 22) * .32;
  if (interne && interne.calme <= 0) { if (etat.vie < 25) v *= .8; else if (etat.vie < 45) v *= .92; }
  if (etat.malade > 0) v *= .93;
  if (etat.chaleur < 25) v *= .9;
  return borne(v, .5, 1);
}
/* niveaux de gêne : une phrase quand on franchit un palier, rappel espacé ensuite */
const PHRASES = {
  sang: ['Je saigne.'], soif: ['J’ai soif.', 'J’ai la gorge en feu. Il faut que je boive.', 'Je meurs de soif.'],
  faim: ['J’ai faim.', 'Mon ventre se tord. Il faut que je mange.', 'Je meurs de faim.'],
  froid: ['J’ai froid.', 'Je n’arrête plus de trembler.'],
  mal: ['J’ai la nausée.'], vie: ['Je tiens à peine debout.'], eau: ['Je suis trempé.'], charge: ['Je suis trop chargé.']
};
function niveaux() {
  const e = etat, n = interne, palier = v => v <= 0 ? 3 : v < 20 ? 2 : v < 45 ? 1 : 0;
  return { sang: e.saigne ? 1 : 0, soif: palier(e.soif), faim: palier(e.faim), froid: e.chaleur < 22 ? 2 : e.chaleur < 48 ? 1 : 0, mal: e.malade > 0 && n.alerteMal <= 0 ? 1 : 0, vie: e.vie < 25 ? 1 : 0, eau: n.mouille > .6 ? 1 : 0, charge: poidsMemo > 20 ? 1 : 0 };
}
function ressentir() {
  const l = niveaux(), m = interne.dit;
  for (const c in l) {
    const v = l[c], d = m[c] || (m[c] = { v: 0, t: 0 });
    if (v > d.v || (v && (v > 1 || c === 'sang') && temps - d.t > 60)) { dire(PHRASES[c][v - 1]); d.t = temps; }
    d.v = v;
  }
}

/* ------------------------------------------------------------------ *
 *  7. Viser un objet, un puits, le lac
 * ------------------------------------------------------------------ */
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), V4 = new THREE.Vector3(), V5 = new THREE.Vector3();
const PORTEE = 2.3, visee = { texte: '', action: null }; let viseO = null, viseN = 0;

/* rien de solide entre les yeux et le point (marge pour le meuble qui porte l'objet) */
function accessible(x, y, z) {
  if (typeof Monde === 'undefined' || !Monde.rayon) return true;
  if (camera && Math.hypot(camera.position.x - J.x, camera.position.z - J.z) < 1) V5.copy(camera.position); else V5.set(J.x, J.y + 1.6, J.z);
  V4.set(x, y + .06, z).sub(V5); const d = V4.length(); if (d < .4) return true;
  V4.multiplyScalar(1 / d); const r = Monde.rayon(V5, V4, d); return !r || r.t > d - .35;
}
/* écart angulaire à l'axe du regard, moins la taille apparente ; négatif = visé */
function ecart(x, y, z, r, portee) {
  V2.set(x, y, z).sub(V3); const d = V2.length(); if (d > portee) return 9;
  return Math.acos(borne(V2.dot(V1) / (d || 1), -1, 1)) - Math.atan2(r, d) - .09;
}
function cible(cam) {
  if (!cree || fini || ouvert) return null;
  cam = cam || camera; cam.getWorldDirection(V1); V3.setFromMatrixPosition(cam.matrixWorld);
  let m = 0, quoi = null, genre = 0;
  for (const s of proches) { const e = ecart(s.x, s.y + .06, s.z, DEF[s.o.id].grande || s.o.contenu ? .3 : .13, PORTEE); if (e < m && accessible(s.x, s.y, s.z)) { m = e; quoi = s; genre = 1; } }
  for (const p of points) { const e = ecart(p.x, p.y, p.z, .55, Math.max(PORTEE, p.r || 0)); if (e < m) { m = e; quoi = p; genre = 2; } }
  if (typeof Monde !== 'undefined' && Monde.points && Monde.points.puits) for (const p of Monde.points.puits) { const e = ecart(p.x, p.y + .8, p.z, .55, PORTEE + .4); if (e < m) { m = e; quoi = p; genre = 3; } }
  if (genre === 1) {
    const o = quoi.o;
    if (viseO !== o || viseN !== o.n) { viseO = o; viseN = o.n; visee.texte = 'Prendre ' + avecArticle(o) + (DEF[o.id].pile && o.n > 1 ? ' (' + o.n + ')' : ''); visee.action = () => ramasser(o); }
    return visee;
  }
  viseO = null;
  if (genre === 2) return quoi;          /* rendu tel quel : son texte peut être un accesseur */
  if (genre === 3) return viserEau('puits');
  if (typeof Monde !== 'undefined' && Monde.eau && V1.y < -.15) for (let t = .6; t <= 2.5; t += .3) {
    const x = V3.x + V1.x * t, z = V3.z + V1.z * t, h = Monde.eau(x, z);
    if (h > .02 && V3.y + V1.y * t < Monde.hauteur(x, z) + h + .15) return viserEau('lac');
  }
  return null;
}
function viserEau(s) {
  const o = aRemplir();
  if (o && etat.soif > 72) { visee.texte = 'Remplir ' + avecArticle(o); visee.action = () => remplir(o, s); }
  else { visee.texte = s === 'puits' ? 'Boire à la pompe' : 'Boire l’eau du lac'; visee.action = () => boireSource(s); }
  return visee;
}
function point(p) { points.push(p); return () => { const i = points.indexOf(p); if (i >= 0) points.splice(i, 1); }; }

/* ------------------------------------------------------------------ *
 *  8. Modèles 3D : une seule texture pour tous, tout le sol dessiné en deux appels
 * ------------------------------------------------------------------ */
const AT = 2048, ZONES = {               /* x, y, l, h, rugosité, métal */
  tissu: [0, 0, 512, 512, .95, 0], plastique: [512, 0, 128, 128, .38, 0], metal: [640, 0, 128, 128, .36, .85], mat: [768, 0, 128, 128, .85, 0],
  bois: [896, 0, 128, 256, .7, 0], croute: [512, 256, 256, 256, .9, 0], peint: [768, 256, 128, 128, .5, .25]
};
['eau', 'soda', 'cassoulet', 'raviolis', 'sardines', 'peches', 'barre', 'riz', 'pastilles', 'antidouleurs', 'antibiotiques', 'trousse', 'bandage', '9mm', 'cal12', '762', 'batterie', 'emetteur', 'quartz']
  .forEach((e, i) => { ZONES['e_' + e] = [(i % 4) * 512, 512 + (i >> 2) * 256, 512, 256, i > 0 && i < 6 ? .42 : .75, 0]; ZONES['f_' + e] = [(i % 4) * 512, 512 + (i >> 2) * 256, 256, 256]; }); /* e_ : étiquette enroulée, f_ : une seule face */
let matOp, matTr; const modeles = {};

function peindreAtlas() {
  const c = document.createElement('canvas'), o = document.createElement('canvas'); c.width = c.height = AT; o.width = o.height = AT / 4;
  const x = c.getContext('2d'), y = o.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, AT, AT);
  for (const k in ZONES) { const z = ZONES[k]; if (z.length < 6) continue; y.fillStyle = `rgb(255,${z[4] * 255 | 0},${z[5] * 255 | 0})`; y.fillRect(z[0] / 4, z[1] / 4, z[2] / 4, z[3] / 4); }
  const grain = (k, f) => { const [zx, zy, w, h] = ZONES[k], im = x.createImageData(w, h); for (let j = 0, i = 0; j < h; j++) for (let u = 0; u < w; u++, i += 4) { im.data[i] = im.data[i + 1] = im.data[i + 2] = f(u, j) * 255; im.data[i + 3] = 255; } x.putImageData(im, zx, zy); };
  grain('tissu', (u, v) => .72 + .2 * fbm(u / 60, v / 60, 4, 0, 5) + ((u + v & 3) < 2 ? .1 : 0) * alea2(u, v, 3));
  grain('bois', (u, v) => .6 + .4 * fbm(u / 9, v / 90, 4, 0, 6));
  grain('croute', (u, v) => .45 + .75 * fbm(u / 24, v / 24, 5, 0, 7));
  grain('metal', (u, v) => .82 + .18 * bruit(u / 2, v / 40, 0, 8));
  grain('peint', (u, v) => fbm(u / 20, v / 20, 4, 0, 9) > .68 ? .45 : .95);

  /* chaque étiquette a deux faces identiques, pour que le nom se lise de tous les côtés */
  const etiq = (k, fond, f) => {
    const [zx, zy, w, h] = ZONES['e_' + k]; x.save(); x.translate(zx, zy); x.beginPath(); x.rect(0, 0, w, h); x.clip(); x.fillStyle = fond; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2; i++) { x.save(); x.translate(i * 256, 0); f(); x.restore(); }
    x.globalAlpha = .1; for (let i = 0; i < 70; i++) { x.fillStyle = i & 1 ? '#fff' : '#201508'; x.beginPath(); x.arc(alea2(i, 1, zx) * w, alea2(i, 2, zy) * h, 2 + alea2(i, 3, 4) * 16, 0, 7); x.fill(); } x.restore();
  };
  const txt = (t, px, py, taille, coul, g = 800, l = 236) => { x.fillStyle = coul; x.font = `${g} ${taille}px Overpass,"Segoe UI",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, px, py, l); };
  const croix = (cx, cy, r, coul) => { x.fillStyle = coul; x.fillRect(cx - r / 3, cy - r, r / 1.5, r * 2); x.fillRect(cx - r, cy - r / 3, r * 2, r / 1.5); };
  const bande = (coul, py, h) => { x.fillStyle = coul; x.fillRect(0, py, 256, h); };
  etiq('eau', '#e9f3f7', () => { bande('#2f7fae', 0, 60); x.beginPath(); x.moveTo(10, 200); x.lineTo(80, 110); x.lineTo(125, 160); x.lineTo(175, 95); x.lineTo(248, 200); x.fill(); txt('Eau de source', 128, 32, 30, '#fff'); txt('50 cl', 128, 228, 26, '#1d4e6b'); });
  etiq('soda', '#e9c62e', () => { bande('#2f7d3a', 170, 86); x.fillStyle = '#f7ec9a'; x.beginPath(); x.arc(128, 78, 52, 0, 7); x.fill(); x.strokeStyle = '#e2b400'; x.lineWidth = 6; for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(128, 78); x.lineTo(128 + Math.cos(i * .785) * 46, 78 + Math.sin(i * .785) * 46); x.stroke(); } txt('Citronnade', 128, 214, 40, '#fff'); });
  etiq('cassoulet', '#7d2417', () => { x.fillStyle = '#efe2c2'; x.fillRect(14, 34, 228, 72); txt('Cassoulet', 128, 72, 42, '#5a160d'); x.fillStyle = '#c07a3c'; x.beginPath(); x.ellipse(128, 182, 86, 44, 0, 0, 7); x.fill(); x.fillStyle = '#ecd3a0'; for (let i = 0; i < 15; i++) { x.beginPath(); x.ellipse(72 + (i % 5) * 28, 162 + (i / 5 | 0) * 19, 12, 7, i, 0, 7); x.fill(); } });
  etiq('raviolis', '#f0e7cf', () => { bande('#b8321f', 0, 100); txt('Raviolis', 128, 54, 48, '#fff'); for (let i = 0; i < 6; i++) { const px = 40 + (i % 3) * 62, py = 122 + (i / 3 | 0) * 60; x.fillStyle = '#d8923a'; x.fillRect(px, py, 50, 46); x.fillStyle = '#f0c878'; x.fillRect(px + 8, py + 8, 34, 30); } });
  etiq('sardines', '#1f4f77', () => { txt('Sardines', 128, 62, 48, '#f3e2a4'); txt('à l’huile', 128, 108, 28, '#f3e2a4', 600); x.fillStyle = '#c9d6dc'; for (let i = 0; i < 2; i++) { x.beginPath(); x.ellipse(118, 158 + i * 44, 80, 16, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(190, 158 + i * 44); x.lineTo(226, 142 + i * 44); x.lineTo(226, 174 + i * 44); x.fill(); } });
  etiq('peches', '#f2efe2', () => { bande('#4d8a4a', 0, 74); txt('Pêches', 128, 40, 46, '#fff'); for (let i = 0; i < 3; i++) { x.fillStyle = '#eb9a3a'; x.beginPath(); x.arc(66 + i * 62, 150, 40, 0, 7); x.fill(); x.fillStyle = '#d06a2c'; x.beginPath(); x.arc(66 + i * 62, 150, 14, 0, 7); x.fill(); } txt('au sirop', 128, 226, 28, '#7a4414', 600); });
  etiq('barre', '#2f6f58', () => { bande('#e7b04a', 168, 60); txt('Céréales', 128, 92, 54, '#fff'); txt('miel et noisette', 128, 200, 27, '#3b2a0c'); });
  etiq('riz', '#dfe6ea', () => { bande('#23567a', 26, 96); txt('Riz', 128, 78, 80, '#fff'); txt('long grain, 500 g', 128, 164, 27, '#23414f', 600); });
  etiq('pastilles', '#f4f7f7', () => { bande('#1f8fa8', 0, 24); bande('#1f8fa8', 232, 24); txt('Purifiant', 128, 82, 46, '#146478'); txt('1 pastille pour 1 litre', 128, 140, 22, '#304a50', 600); });
  etiq('antidouleurs', '#f6f6f3', () => { bande('#2f9a56', 186, 70); txt('Antidouleur', 128, 92, 40, '#23422f'); txt('comprimés 500 mg', 128, 222, 26, '#fff', 600); croix(34, 36, 20, '#2f9a56'); });
  etiq('antibiotiques', '#f6f6f3', () => { bande('#5a4ba0', 0, 60); txt('Antibiotique', 128, 112, 38, '#352b66'); txt('sur ordonnance', 128, 172, 26, '#444', 600); croix(34, 222, 18, '#2f9a56'); });
  etiq('trousse', '#e8ece6', () => { croix(128, 112, 74, '#1f9a55'); txt('Premiers secours', 128, 222, 27, '#1d4a30'); });
  etiq('bandage', '#ecebe4', () => { croix(48, 70, 24, '#2f9a56'); txt('Bande', 162, 72, 38, '#33413a'); txt('stérile', 162, 118, 26, '#33413a', 600); });
  etiq('9mm', '#a98d5e', () => { bande('#25231f', 60, 130); txt('9 mm', 128, 116, 66, '#f1e6cc'); txt('50 cartouches', 128, 170, 24, '#f1e6cc', 600); });
  etiq('cal12', '#a82a20', () => { txt('Calibre 12', 128, 96, 46, '#fff'); txt('chevrotine', 128, 156, 32, '#ffe2b8', 600); });
  etiq('762', '#5d6340', () => { txt('7,62', 128, 104, 76, '#efe9c8'); txt('20 cartouches', 128, 172, 26, '#efe9c8', 600); });
  etiq('batterie', '#20252b', () => { x.fillStyle = '#d9b021'; x.fillRect(16, 40, 224, 130); txt('12 V', 128, 108, 82, '#20252b'); });
  etiq('emetteur', '#59614f', () => { x.fillStyle = '#e9dfb0'; x.fillRect(22, 26, 212, 66); x.strokeStyle = '#222'; x.lineWidth = 3; for (let i = 0; i < 17; i++) { x.beginPath(); x.moveTo(34 + i * 11.7, 84); x.lineTo(34 + i * 11.7, i % 4 ? 70 : 54); x.stroke(); } x.fillStyle = '#c3202b'; x.fillRect(150, 30, 4, 58); x.fillStyle = '#23271e'; for (let i = 0; i < 7; i++) x.fillRect(120, 118 + i * 17, 114, 8); });
  etiq('quartz', '#c9ccce', () => { txt('8,867', 128, 104, 64, '#3a3d40'); txt('MHz', 128, 172, 40, '#3a3d40', 600); });

  const tc = new THREE.CanvasTexture(c), to = new THREE.CanvasTexture(o); tc.encoding = THREE.sRGBEncoding; tc.anisotropy = 4;
  matOp = new THREE.MeshStandardMaterial({ map: tc, roughnessMap: to, metalnessMap: to, roughness: 1, metalness: 1, vertexColors: true }); matOp.name = 'objets';
  matTr = new THREE.MeshStandardMaterial({ roughness: .08, metalness: 0, vertexColors: true, transparent: true, opacity: .5, depthWrite: false }); matTr.name = 'transparents';
}

/* assemble des morceaux de géométrie en un seul jeu de tableaux */
function assembleur() {
  const P = [], N = [], U = [], K = [], I = [], v = new THREE.Vector3(), n3 = new THREE.Matrix3();
  return {
    ajoute(g, coul, zone = 'mat', m = null) {
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, z = ZONES[zone], b = P.length / 3; let bb;
      if (!u) { g.computeBoundingBox(); bb = g.boundingBox; }
      const f = typeof coul === 'function', c = f ? null : C(coul); if (m) n3.getNormalMatrix(m);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i); const q = f ? coul(v.x, v.y, v.z) : c; K.push(q.r, q.g, q.b);
        const s = u ? u.getX(i) : (v.x - bb.min.x) / (bb.max.x - bb.min.x), t = u ? u.getY(i) : (v.z - bb.min.z) / (bb.max.z - bb.min.z);
        U.push((z[0] + 2 + borne(s) * (z[2] - 4)) / AT, 1 - (z[1] + 2 + (1 - borne(t)) * (z[3] - 4)) / AT);
        if (m) v.applyMatrix4(m); P.push(v.x, v.y, v.z);
        v.fromBufferAttribute(n, i); if (m) v.applyMatrix3(n3).normalize(); N.push(v.x, v.y, v.z);
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) I.push(b + g.index.getX(i)); else for (let i = 0; i < p.count; i++) I.push(b + i);
      g.dispose();
    },
    fin: () => P.length ? { P: new Float32Array(P), N: new Float32Array(N), U: new Float32Array(U), K: new Float32Array(K), I: new Uint32Array(I) } : null
  };
}
const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const cyl = (r, h, s = 20, r2 = r, creux = false) => new THREE.CylinderGeometry(r2, r, h, s, 1, creux);
const tour = (pts, s = 22) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), s);
const tube = (pts, r, s = 24, c = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2]))), s, r, c);
/* boîte aux arêtes arrondies */
function boite(w, h, d, r = .004) {
  const g = new THREE.BoxGeometry(2, 2, 2, 4, 4, 4), p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, H = [w / 2, h / 2, d / 2], v = [0, 0, 0], q = [0, 0, 0];
  const caler = (u, k) => u === .25 ? r / H[k] / 2 : u === .75 ? 1 - r / H[k] / 2 : u;   /* sinon l'étiquette s'étire sur les bords */
  for (let i = 0; i < p.count; i++) {
    const s = [p.getX(i), p.getY(i), p.getZ(i)]; let l = 0;
    for (let k = 0; k < 3; k++) { const e = Math.abs(s[k]); v[k] = Math.sign(s[k]) * (e > .75 ? H[k] : e > .25 ? H[k] - r : 0); q[k] = borne(v[k], r - H[k], H[k] - r); l += (v[k] - q[k]) ** 2; }
    l = Math.sqrt(l) || 1; const nx = (v[0] - q[0]) / l, ny = (v[1] - q[1]) / l, nz = (v[2] - q[2]) / l;
    p.setXYZ(i, q[0] + nx * r, q[1] + ny * r, q[2] + nz * r); n.setXYZ(i, nx, ny, nz);
    const f = i / 50 | 0; t.setXY(i, caler(t.getX(i), f ? 0 : 2), caler(t.getY(i), f === 1 ? 2 : 1));
  }
  return g;
}
function conserve(A, r, h, e) {
  A.ajoute(tour([[0, .002], [r * .92, .002], [r * .92, .002], [r, 0], [r, .006], [r * .97, .008]]), '#c9cbcc', 'metal');
  A.ajoute(cyl(r * .975, h - .014, 24, r * .975, true), '#ffffff', 'e_' + e, M(0, h / 2, 0));
  A.ajoute(tour([[r * .97, h - .008], [r, h - .006], [r, h], [r * .93, h], [r * .93, h - .004], [r * .6, h - .004], [r * .58, h - .002], [0, h - .002]]), '#d5d7d8', 'metal');
}
/* vêtement posé à plat, col vers -z */
function veste(A, coul, doublure, o = {}) {
  const c1 = C(coul), c2 = C(doublure), c3 = c1.clone().multiplyScalar(.55), c4 = C(o.poche || coul).multiplyScalar(.85), ep = o.ep || 1, poches_ = o.poches || [.14];
  const f = (x, y, z) => {
    const X = Math.abs(x), pli = .004 * Math.sin(x * 31 + z * 17) + .004 * Math.sin(z * 43 - x * 12), Y = y - .034 * ep;
    let d = SDF.boite(X, Y, z, 0, 0, .02, .2 - .02 * lisse(-.1, .1, z), .032 * ep, .27, .03);
    d = SDF.union(d, SDF.capsule(X, Y * 1.5, z, .18, 0, -.2, .335, 0, .2, .06 * ep, .046 * ep) / 1.25, .035);
    d = SDF.creuse(d, SDF.ellipsoide(X, Y - .03, z, 0, 0, -.265, .075, .05, .06), .02);
    d = SDF.union(d, Math.abs(SDF.ellipsoide(X, Y - .012, z, 0, 0, -.25, o.capuche ? .125 : .095, .05, o.capuche ? .1 : .06)) - .011, .012);
    for (const zp of poches_) d = SDF.union(d, SDF.boite(X, Y, z, .1, .03 * ep, zp, .056, .01, .05, .008), .004);
    return d + pli;
  };
  const poche = (X, z) => { for (const zp of poches_) if (Math.abs(X - .1) < .058 && Math.abs(z - zp) < .052) return Math.abs(z - zp + .022) < .006 ? 2 : 1; return 0; };
  A.ajoute(mailler({ min: [-.42, -.01, -.37], max: [.42, .12 * ep, .31], pas: .0135, f }), (x, y, z) => {
    const X = Math.abs(x); if (X < .009 && z > -.2) return c3; if (z < -.2 && X < .075 && y < .075 * ep) return c2;
    const p = poche(X, z); if (p) return p === 2 ? c3 : c4;
    if (o.camo) { const k = fbm(x * 14 + 9, z * 14 + 9, 3, 0, 3); return k > .56 ? c3 : k < .42 ? c4 : c1; }
    return z > .27 || (X > .3 && z > .19) ? c3 : c1;
  }, 'tissu');
}
function sacADos(A, coul, poche, o = {}) {
  const k = o.k || 1, c1 = C(coul), c2 = C(poche), c3 = C('#1d1d1c'), H = .2 * k, L = .145 * (o.l || 1);
  const f = (x, y, z) => {
    const X = Math.abs(x); let d = SDF.boite(x, y, z, 0, .1, 0, L, .095, H, .06);
    d = SDF.union(d, SDF.boite(x, y, z, 0, .19, .065 * k, L * .74, .045, H * .5, .035), .008);
    d = SDF.union(d, SDF.boite(x, y, z, 0, .13, -H + .035, L * .96, .085, .055, .045), .006);
    if (o.cotes) d = SDF.union(d, SDF.boite(X, y, z, L + .012, .09, .06, .035, .06, .09, .03), .008);
    return d + .003 * Math.sin(x * 40 + z * 23);
  };
  A.ajoute(mailler({ min: [-L - .07, -.01, -H - .05], max: [L + .07, .26, H + .03], pas: .017, f }), (x, y, z) =>
    Math.abs(Math.abs(x) - L * .5) < .011 && y > .1 ? c3 : y > .19 && z > -.03 || z < -H + .08 || Math.abs(x) > L + .004 ? c2 : c1, 'tissu');
  for (const s of [-1, 1]) A.ajoute(tube([[s * .07, .02, -H * .8], [s * (L + .05), .015, -H * .5], [s * (L + .06), .015, H * .4], [s * L * .8, .02, H * .9]], .011), '#262624', 'tissu');
  A.ajoute(tube([[-.04, .13, -H - .01], [-.02, .15, -H - .045], [.02, .15, -H - .045], [.04, .13, -H - .01]], .007, 12), '#262624', 'tissu');
  if (o.tapis) { A.ajoute(cyl(.052, L * 2.2, 18), '#39597a', 'mat', M(0, .15, -H - .055, 0, 0, Math.PI / 2)); for (const s of [-1, 1]) A.ajoute(cyl(.055, .016, 18), '#222222', 'mat', M(s * L * .6, .15, -H - .055, 0, 0, Math.PI / 2)); }
}
const cartouche = (A, x, z, L, r, balle, douille, ry) => {
  const m = M(x, r, z, 0, ry, Math.PI / 2);
  A.ajoute(tour([[0, -L / 2], [r, -L / 2], [r, -L / 2], [r, L * .12], [r, L * .12]], 10), douille, 'metal', m);
  A.ajoute(tour([[r * .92, L * .12], [r * .85, L * .3], [r * .4, L * .47], [0, L / 2]], 10), balle, 'metal', m);
};
const COUCHE = Math.PI / 2, BLANC = C('#d9cfc0'), ROUX = C('#8a4a3a');
/* aplatit ou déforme une géométrie sommet par sommet */
function tordre(g, f) { const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; }

const FORMES = {
  bouteille(A, T) {
    T.ajoute(tour([[0, .002], [.024, 0], [.033, .006], [.034, .04], [.031, .05], [.034, .06], [.034, .15], [.032, .165], [.016, .2], [.013, .206], [.013, .222]]), '#a9d3e6');
    A.ajoute(cyl(.0345, .062, 24, .0345, true), '#ffffff', 'e_eau', M(0, .108, 0)); A.ajoute(cyl(.0155, .02, 16), '#2f7fae', 'plastique', M(0, .222, 0));
  },
  gourde(A) {
    A.ajoute(tour([[0, .002], [.034, 0], [.043, .01], [.045, .05], [.045, .14], [.038, .17], [.02, .184], [.018, .2]]), '#5a6340', 'peint');
    A.ajoute(tour([[.022, .192], [.022, .192], [.022, .216], [.018, .221], [0, .221]]), '#26282a', 'plastique');
    A.ajoute(tube([[.02, .2, 0], [.052, .18, .01], [.053, .1, .015], [.047, .03, .008]], .005), '#3a3428', 'tissu'); A.ajoute(cyl(.0462, .022, 22, .0462, true), '#3a3428', 'tissu', M(0, .12, 0));
  },
  soda(A) {
    A.ajoute(tour([[0, .004], [.02, .004], [.024, 0], [.033, .014]]), '#cfd1d2', 'metal'); A.ajoute(cyl(.033, .086, 24, .033, true), '#ffffff', 'e_soda', M(0, .057, 0));
    A.ajoute(tour([[.033, .1], [.027, .113], [.027, .116], [.025, .116], [.024, .112], [0, .112]]), '#d8dadb', 'metal'); A.ajoute(boite(.012, .002, .02, .001), '#b9bcbe', 'metal', M(0, .114, .004));
  },
  cassoulet(A) { conserve(A, .043, .112, 'cassoulet'); },
  raviolis(A) { conserve(A, .043, .112, 'raviolis'); },
  peches(A) { conserve(A, .05, .108, 'peches'); },
  sardines(A) { A.ajoute(boite(.108, .026, .072, .012), '#c4c7c9', 'metal', M(0, .013, 0)); A.ajoute(new THREE.PlaneGeometry(.096, .05), '#ffffff', 'f_sardines', M(0, .0266, 0, -COUCHE)); A.ajoute(new THREE.TorusGeometry(.009, .0015, 6, 14), '#d5d7d8', 'metal', M(.034, .029, -.014, COUCHE)); },
  pain(A) {
    const c1 = C('#c98a45'), c2 = C('#ecc98f'), en = (x, z) => Math.abs(((x + z * .9) / .062 + 40) % 1 - .5), f = (x, y, z) => SDF.ellipsoide(x, y, z, 0, .034, 0, .165, .042, .052) + (y > .03 ? .006 * lisse(.35, 0, en(x, z)) : 0);
    A.ajoute(mailler({ min: [-.18, -.012, -.065], max: [.18, .085, .065], pas: .0095, f }), (x, y, z) => y > .045 && en(x, z) < .17 ? c2 : c1, 'croute');
  },
  pomme(A) { const c1 = C('#a8261f'), c2 = C('#c9a83a'); A.ajoute(tour([[0, .01], [.012, .003], [.026, .006], [.036, .024], [.038, .042], [.031, .06], [.017, .067], [.006, .06], [0, .058]], 24), (x, y, z) => fbm(Math.atan2(z, x) * 3 + 9, y * 40, 3, 0, 4) > .56 ? c2 : c1, 'plastique'); A.ajoute(cyl(.0014, .02, 6), '#4a3320', 'mat', M(.002, .068, 0, .2, 0, -.25)); },
  barre(A) { A.ajoute(boite(.12, .018, .036, .008), '#ffffff', 'f_barre', M(0, .009, 0)); for (const s of [-1, 1]) A.ajoute(boite(.012, .003, .04, .0012), '#d8b45c', 'plastique', M(s * .064, .009, 0)); },
  riz(A) { A.ajoute(boite(.11, .17, .055, .02), '#ffffff', 'f_riz', M(0, .085, 0)); A.ajoute(boite(.1, .02, .008, .003), '#c5ced3', 'plastique', M(0, .175, 0)); },
  saucisson(A) {
    A.ajoute(tour([[0, -.115], [.012, -.112], [.024, -.09], [.027, -.04], [.026, .03], [.027, .08], [.018, .108], [0, .115]], 16), (x, y) => fbm(x * 90 + 9, y * 60 + 9, 3, 0, 5) > .52 ? BLANC : ROUX, 'mat', M(0, .026, 0, 0, 0, COUCHE));
    for (let i = -2; i < 3; i++) A.ajoute(new THREE.TorusGeometry(.0275, .0014, 5, 18), '#e9e0cb', 'mat', M(i * .036, .026, 0, 0, COUCHE)); A.ajoute(tube([[.112, .026, 0], [.135, .03, .008], [.145, .012, .02], [.13, .004, .03]], .0014, 12, 5), '#e9e0cb');
  },
  ouvre_boite(A) {
    for (const s of [-1, 1]) A.ajoute(tube([[-.075, .008, s * .024], [-.03, .008, s * .02], [.02, .008, s * .007], [.05, .008, s * .004]], .0062, 20, 8), '#b3282d', 'plastique');
    A.ajoute(boite(.055, .006, .026, .002), '#c7cacc', 'metal', M(.058, .01, 0)); A.ajoute(cyl(.014, .006, 18), '#d6d8da', 'metal', M(.07, .016, 0)); A.ajoute(boite(.05, .008, .012, .003), '#c7cacc', 'metal', M(.05, .026, .004, 0, .7));
  },
  couteau(A) {
    A.ajoute(tordre(boite(.15, .0035, .026, .0012), v => { if (v.x > .05) v.z = v.z * .15 - .008; }), '#cfd3d6', 'metal', M(.075, .009, 0));
    A.ajoute(boite(.006, .013, .036, .002), '#8b8f92', 'metal', M(0, .009, 0)); A.ajoute(boite(.105, .017, .026, .007), '#6b4527', 'bois', M(-.055, .009, 0)); for (const x of [-.03, -.08]) A.ajoute(cyl(.003, .0182, 8), '#c9b26a', 'metal', M(x, .009, 0));
  },
  couverture(A) { A.ajoute(boite(.115, .03, .08, .008), '#e0b440', 'metal', M(0, .015, 0)); for (let i = 0; i < 3; i++) A.ajoute(boite(.117, .004, .082, .002), i & 1 ? '#c9cdd0' : '#f0c95a', 'metal', M(0, .006 + i * .01, .001 * i)); A.ajoute(boite(.016, .032, .083, .002), '#c3202b', 'plastique', M(.02, .015, 0)); },
  pastilles(A) { A.ajoute(cyl(.017, .064, 20, .017, true), '#ffffff', 'e_pastilles', M(0, .032, 0)); A.ajoute(cyl(.0185, .014, 20), '#1f8fa8', 'plastique', M(0, .069, 0)); },
  bandage(A) { const m = M(0, .03, 0, 0, 0, COUCHE); A.ajoute(cyl(.03, .058, 24), '#efede4', 'tissu', m); A.ajoute(cyl(.0306, .034, 24, .0306, true), '#ffffff', 'e_bandage', m); A.ajoute(cyl(.01, .0595, 12), '#a9a69a', 'mat', m); A.ajoute(boite(.057, .002, .06, .0008), '#efede4', 'tissu', M(0, .0015, .03)); },
  chiffon(A) {
    const plat = () => tordre(new THREE.PlaneGeometry(.17, .15, 14, 12).rotateX(-COUCHE), v => { v.y = .004 + .07 * Math.abs(fbm(v.x * 26 + 9, v.z * 26 + 9, 2, 0, 8) - .5) + .018 * lisse(.1, .02, Math.hypot(v.x, v.z)); v.x *= .8 + .25 * bruit(v.z * 40 + 9, 3, 0, 2); v.z *= .8 + .25 * bruit(v.x * 40 + 9, 7, 0, 4); });
    A.ajoute(plat(), '#a39a84', 'tissu'); const h = plat(), I = h.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } h.computeVertexNormals(); A.ajoute(h, '#8b836f', 'tissu', M(0, -.001, 0));
  },
  trousse(A) { A.ajoute(boite(.25, .085, .17, .02), '#dfe5dd', 'plastique', M(0, .043, 0)); A.ajoute(boite(.252, .006, .172, .003), '#1f9a55', 'plastique', M(0, .05, 0)); A.ajoute(new THREE.PlaneGeometry(.13, .13), '#ffffff', 'f_trousse', M(0, .0858, 0, -COUCHE)); A.ajoute(tube([[-.045, .045, .083], [-.04, .045, .115], [.04, .045, .115], [.045, .045, .083]], .007, 20, 8), '#1f9a55', 'plastique'); },
  antidouleurs(A) { A.ajoute(boite(.09, .05, .024, .0015), '#ffffff', 'f_antidouleurs', M(0, .025, 0)); A.ajoute(boite(.074, .004, .032, .002), '#c9ced1', 'metal', M(.012, .002, .036, 0, .3)); for (let i = 0; i < 6; i++) A.ajoute(new THREE.SphereGeometry(.0055, 8, 6), '#f4f2ec', 'plastique', M(-.01 + (i % 3) * .021 + (i > 2 ? .004 : 0), .004, .029 + (i > 2 ? .014 : 0), 0, .3, 0, 1, .7, 1)); },
  antibiotiques(A) { A.ajoute(cyl(.021, .034, 22, .021, true), '#ffffff', 'e_antibiotiques', M(0, .028, 0)); A.ajoute(tour([[0, .001], [.02, .001], [.0205, .004], [.0205, .056], [.017, .06]]), '#b8641c', 'plastique'); A.ajoute(cyl(.0215, .017, 22), '#f2f1ec', 'plastique', M(0, .067, 0)); },
  '9mm'(A) { A.ajoute(boite(.085, .036, .056, .0015), '#ffffff', 'f_9mm', M(0, .018, 0)); cartouche(A, .062, .02, .029, .0048, '#b06a3c', '#c9a14a', .5); cartouche(A, .066, -.004, .029, .0048, '#b06a3c', '#c9a14a', 1.3); cartouche(A, .03, .044, .029, .0048, '#b06a3c', '#c9a14a', 2.7); },
  cal12(A) {
    A.ajoute(boite(.095, .062, .062, .0015), '#ffffff', 'f_cal12', M(0, .031, 0));
    for (const [x, z, r] of [[.07, .02, .4], [.066, -.022, 1.2], [.02, .052, 2.9]]) { const m = M(x, .0102, z, 0, r, COUCHE); A.ajoute(tour([[0, -.035], [.0112, -.035], [.0112, -.032], [.0102, -.032], [.0102, -.016], [.0102, -.016]], 12), '#c9a14a', 'metal', m); A.ajoute(tour([[.0099, -.016], [.0099, .031], [.0075, .034], [0, .032]], 12), '#b3221c', 'plastique', m); }
  },
  762(A) { A.ajoute(boite(.09, .05, .045, .0015), '#ffffff', 'f_762', M(0, .025, 0)); cartouche(A, .02, .038, .056, .0056, '#a8623a', '#9a8a4c', .15); cartouche(A, .01, .054, .056, .0056, '#a8623a', '#9a8a4c', -.2); cartouche(A, .072, .004, .056, .0056, '#a8623a', '#9a8a4c', 1.2); },
  casquette(A) { A.ajoute(tour([[.098, 0], [.099, .02], [.092, .06], [.07, .09], [.035, .106], [0, .11]], 24), '#37506b', 'tissu'); A.ajoute(tordre(new THREE.CylinderGeometry(.1, .1, .006, 20, 1, false, -1.05, 2.1), v => { v.y += .012 - v.x * v.x * 1.6; v.z = v.z * .85 + .085; }), '#2a3d53', 'tissu'); A.ajoute(new THREE.SphereGeometry(.008, 8, 6), '#2a3d53', 'tissu', M(0, .11, 0)); },
  bonnet(A) {
    const c1 = C('#8d3a33'), c2 = C('#5f2622');
    A.ajoute(mailler({ min: [-.13, -.01, -.13], max: [.13, .23, .13], pas: .0092, f: (x, y, z) => { let d = SDF.creuse(SDF.ellipsoide(x, y, z, 0, .05, 0, .1, .12, .1), y - .012, .01); d = SDF.union(d, SDF.boite(Math.hypot(x, z), y, 0, .098, .035, 0, .012, .032, 1, .012), .004); d = SDF.union(d, SDF.sphere(x, y, z, 0, .188, 0, .027) + .003 * Math.sin(x * 400) * Math.sin(z * 400), .006); return d + .0022 * Math.sin(Math.atan2(z, x) * 30); } }), (x, y) => y < .068 || y > .166 ? c2 : c1, 'tissu');
  },
  casque(A) {
    const c1 = C('#4e5538'), c2 = C('#3a4029');
    A.ajoute(mailler({ min: [-.16, -.03, -.18], max: [.16, .18, .19], pas: .0115, f: (x, y, z) => { let d = SDF.ellipsoide(x, y, z, 0, .02, 0, .13, .145, .15); d = SDF.creuse(d, SDF.ellipsoide(x, y, z, 0, .005, 0, .114, .128, .134), .004); d = SDF.creuse(d, y - (z > .06 ? .03 : .002), .012); return SDF.union(d, SDF.boite(x, y, z, 0, .04, .148, .07, .008, .02, .006), .012); } }), (x, y, z) => fbm(x * 18 + 9, z * 18 + y * 18 + 9, 3, 0, 6) > .55 ? c2 : c1, 'mat');
  },
  blouson(A) { veste(A, '#6f6a5c', '#3a3832'); },
  veste_chasse(A) { veste(A, '#4d5a35', '#8a5a2a', { poches: [.13, -.03], poche: '#5d4a2c', ep: 1.15 }); },
  parka(A) { veste(A, '#2d4357', '#c9bda4', { capuche: true, poches: [.13], ep: 1.45 }); },
  veste_mil(A) { veste(A, '#5c6344', '#30331f', { camo: true, poches: [.14, 0, -.1], poche: '#7a7a55', ep: 1.2 }); },
  musette(A) {
    const c1 = C('#8a7a55'), c2 = C('#6d5f40'), c3 = C('#3b2a1a');
    A.ajoute(mailler({ min: [-.18, -.01, -.15], max: [.18, .12, .15], pas: .0135, f: (x, y, z) => SDF.union(SDF.boite(x, y, z, 0, .045, 0, .15, .042, .12, .035), SDF.boite(x, y, z, 0, .085, -.04, .148, .012, .085, .01), .005) + .002 * Math.sin(x * 37 + z * 29) }), (x, y, z) => Math.abs(Math.abs(x) - .075) < .011 && y > .05 ? c3 : y > .083 && z < .047 ? c2 : c1, 'tissu');
    A.ajoute(tube([[-.14, .05, -.12], [-.17, .03, -.19], [0, .012, -.215], [.17, .03, -.19], [.14, .05, -.12]], .01, 30), '#5a4d33', 'tissu');
  },
  sac_ecole(A) { sacADos(A, '#8c2f33', '#2d3a55', { k: .92 }); },
  sac_mil(A) { sacADos(A, '#565d3d', '#474d31', { k: 1.12, l: 1.1, cotes: true }); },
  sac_rando(A) { sacADos(A, '#2f6472', '#c07a2c', { k: 1.25, l: 1.08, cotes: true, tapis: true }); },
  radio_batterie(A) {
    A.ajoute(boite(.2, .14, .135, .008), '#ffffff', 'f_batterie', M(0, .07, 0)); A.ajoute(boite(.206, .03, .141, .006), '#1b1d20', 'plastique', M(0, .145, 0));
    for (const s of [-1, 1]) { A.ajoute(cyl(.011, .024, 14, .0095), '#a9acae', 'metal', M(s * .07, .17, .035)); A.ajoute(cyl(.016, .006, 14), s > 0 ? '#c3202b' : '#24489a', 'plastique', M(s * .07, .163, .035)); }
    A.ajoute(tube([[-.09, .15, -.03], [-.07, .185, -.03], [.07, .185, -.03], [.09, .15, -.03]], .006, 20, 6), '#2b2d30', 'plastique');
  },
  radio_antenne(A) {
    for (let i = 0; i < 4; i++) A.ajoute(cyl(.011 - i * .0018, .17, 12), i & 1 ? '#b9bcbe' : '#d5d7d9', 'metal', M(-.19 + i * .15, .02, 0, 0, 0, COUCHE)); A.ajoute(new THREE.SphereGeometry(.01, 10, 8), '#c3202b', 'plastique', M(.35, .02, 0)); A.ajoute(cyl(.026, .07, 20), '#2a2d30', 'plastique', M(-.31, .026, 0, 0, 0, COUCHE));
    const l = []; for (let i = 0; i <= 60; i++) l.push([-.27 + i * .0012, .02 + Math.cos(i * .8) * .016, Math.sin(i * .8) * .016]); A.ajoute(tube(l, .002, 120, 5), '#b87333', 'metal'); A.ajoute(tube([[-.34, .02, 0], [-.38, .008, .03], [-.3, .006, .07], [-.2, .006, .06]], .005, 24), '#1d1d1d', 'plastique');
  },
  radio_emetteur(A) {
    A.ajoute(boite(.26, .13, .17, .008), '#59614f', 'peint', M(0, .068, 0)); A.ajoute(new THREE.PlaneGeometry(.24, .112), '#ffffff', 'f_emetteur', M(0, .068, .0858));
    for (const [x, y, r] of [[-.075, .034, .013], [-.035, .034, .01], [.068, .03, .008]]) A.ajoute(cyl(r, .018, 16), '#1f2123', 'plastique', M(x, y, .094, COUCHE)); A.ajoute(tube([[-.08, .13, 0], [-.07, .16, 0], [.07, .16, 0], [.08, .13, 0]], .006, 20, 6), '#2b2d30', 'plastique'); for (const s of [-1, 1]) A.ajoute(boite(.012, .14, .012, .003), '#8d9092', 'metal', M(s * .132, .07, .086));
  },
  radio_quartz(A) { A.ajoute(boite(.06, .004, .046, .0012), '#1f5a35', 'plastique', M(0, .008, 0)); A.ajoute(boite(.036, .024, .014, .0065), '#c9ccce', 'metal', M(0, .023, 0)); A.ajoute(new THREE.PlaneGeometry(.028, .016), '#ffffff', 'f_quartz', M(0, .024, .0072)); for (const s of [-1, 1]) { A.ajoute(cyl(.0012, .01, 6), '#d0b060', 'metal', M(s * .012, .004, 0)); A.ajoute(boite(.01, .005, .006, .001), '#c9a14a', 'metal', M(s * .022, .012, .016)); } },
  /* armes : utilisées seulement si Armes.modele n'est pas disponible */
  hache(A) { A.ajoute(boite(.5, .024, .034, .009), '#8a6338', 'bois', M(-.03, .02, 0)); A.ajoute(tordre(boite(.09, .022, .15, .004), v => { if (v.z > .05) { v.y *= .15; v.x *= 1.35; } }), '#8d9296', 'metal', M(.2, .02, .04)); },
  pistolet(A) { A.ajoute(boite(.19, .026, .034, .004), '#2b2d30', 'metal', M(.02, .014, -.03)); A.ajoute(boite(.14, .024, .022, .003), '#222325', 'plastique', M(.01, .014, -.004)); A.ajoute(boite(.045, .026, .11, .007), '#1c1d1f', 'plastique', M(-.052, .014, .05, 0, .22)); A.ajoute(new THREE.TorusGeometry(.018, .003, 6, 16), '#222325', 'plastique', M(.002, .014, .022, COUCHE)); },
  pompe(A) { A.ajoute(cyl(.011, .52, 14), '#33363a', 'metal', M(.22, .022, -.016, 0, 0, COUCHE)); A.ajoute(cyl(.012, .42, 14), '#2b2d30', 'metal', M(.17, .022, .012, 0, 0, COUCHE)); A.ajoute(cyl(.02, .15, 14), '#6b4322', 'bois', M(.17, .022, .012, 0, 0, COUCHE)); A.ajoute(boite(.21, .036, .062, .008), '#2b2d30', 'metal', M(-.13, .02, 0)); A.ajoute(boite(.31, .034, .07, .014), '#6b4322', 'bois', M(-.37, .02, .035, 0, .16)); },
  fusil(A) { A.ajoute(cyl(.009, .3, 12), '#2b2d30', 'metal', M(.36, .024, -.012, 0, 0, COUCHE)); A.ajoute(boite(.2, .04, .05, .01), '#6b4322', 'bois', M(.15, .024, -.004)); A.ajoute(boite(.26, .036, .065, .006), '#2b2d30', 'metal', M(-.07, .024, 0)); A.ajoute(boite(.27, .034, .08, .012), '#6b4322', 'bois', M(-.32, .024, .03, 0, .12)); A.ajoute(boite(.05, .026, .17, .006), '#303236', 'metal', M(.02, .022, .105, 0, -.25)); A.ajoute(boite(.036, .028, .1, .008), '#4a2f1a', 'bois', M(-.13, .022, .07, 0, .3)); }
};

function modele(id) {
  if (modeles[id]) return modeles[id];
  const A = assembleur(), T = assembleur(); FORMES[id](A, T); return modeles[id] = { op: A.fin(), tr: T.fin() };
}
function geometrie(d) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(d.U, 2)); g.setAttribute('color', new THREE.BufferAttribute(d.K, 3)); g.setIndex(new THREE.BufferAttribute(d.I, 1)); return g;
}
/* tampon réutilisé où l'on recopie tous les objets proches */
class Lot {
  constructor(mat, nv, ni) {
    this.nv = nv; this.ni = ni; this.v = this.i = 0;
    const g = this.g = geometrie({ P: new Float32Array(nv * 3), N: new Float32Array(nv * 3), U: new Float32Array(nv * 2), K: new Float32Array(nv * 3), I: new Uint32Array(ni) });
    for (const k in g.attributes) g.attributes[k].setUsage(THREE.DynamicDrawUsage); g.index.setUsage(THREE.DynamicDrawUsage); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.name = 'survie_' + mat.name; this.mesh.visible = false;
  }
  ajoute(d, x, y, z, an) {
    const n = d.P.length / 3; if (this.v + n > this.nv || this.i + d.I.length > this.ni) return false;
    const p = this.g.attributes.position.array, q = this.g.attributes.normal.array, c = Math.cos(an), s = Math.sin(an);
    for (let i = 0, o = this.v * 3; i < d.P.length; i += 3, o += 3) {
      const X = d.P[i], Z = d.P[i + 2]; p[o] = X * c + Z * s + x; p[o + 1] = d.P[i + 1] + y; p[o + 2] = Z * c - X * s + z;
      const A = d.N[i], B = d.N[i + 2]; q[o] = A * c + B * s; q[o + 1] = d.N[i + 1]; q[o + 2] = B * c - A * s;
    }
    this.g.attributes.uv.array.set(d.U, this.v * 2); this.g.attributes.color.array.set(d.K, this.v * 3);
    const I = this.g.index.array; for (let i = 0; i < d.I.length; i++) I[this.i + i] = d.I[i] + this.v;
    this.v += n; this.i += d.I.length; return true;
  }
  fin() {
    for (const k in this.g.attributes) { const t = this.g.attributes[k]; t.updateRange.count = this.v * t.itemSize; t.needsUpdate = true; }
    this.g.index.updateRange.count = this.i; this.g.index.needsUpdate = true; this.g.setDrawRange(0, this.i); this.mesh.visible = this.i > 0; this.v = this.i = 0;
  }
}
let lotOp, lotTr, signature = -1; const groupes = new Map();

function modeleArme(id) {
  if (typeof Armes === 'undefined' || !Armes.modele) return null;
  try { const g = Armes.modele(id); return g && g.isObject3D ? g : null; } catch (e) { return null; }
}
/* choisit les objets à moins de 45 m ; ne recopie que si la sélection a changé */
function majSol() {
  if (!lotOp) return;
  let sig = 0; proches.length = 0;
  for (const s of sol) if (Math.hypot(s.x - J.x, s.z - J.z) < 45) { proches.push(s); sig = (sig * 31 + s.o.uid) | 0; }
  if (!solSale && sig === signature) return;
  signature = sig; solSale = false;
  for (const g of groupes.values()) g.visible = false;
  for (const s of proches) {
    if (DEF[s.o.id].cat === 'arme') {
      let g = groupes.get(s.o.uid); if (!g && (g = poserArme(s))) groupes.set(s.o.uid, g);
      if (g) { g.position.set(s.x, s.y, s.z); g.rotation.y = s.a; g.visible = true; continue; }
    }
    const m = modele(s.o.id); lotOp.ajoute(m.op, s.x, s.y, s.z, s.a); if (m.tr) lotTr.ajoute(m.tr, s.x, s.y, s.z, s.a);
  }
  lotOp.fin(); lotTr.fin();
  for (const [u, g] of groupes) if (!g.visible) { scene.remove(g); groupes.delete(u); }
}
function poserArme(s) {
  const g = modeleArme(s.o.id); if (!g) return null;
  const pivot = new THREE.Group(), b = new THREE.Box3().setFromObject(g), t = b.getSize(new THREE.Vector3());
  if (t.x < t.y * .7) g.rotation.z += Math.PI / 2;           /* modèle debout : on le couche sur le flanc */
  g.updateMatrixWorld(true); b.setFromObject(g); const c = b.getCenter(new THREE.Vector3());
  g.position.x -= c.x; g.position.z -= c.z; g.position.y -= b.min.y; pivot.add(g); scene.add(pivot); return pivot;
}

/* ------------------------------------------------------------------ *
 *  9. Icônes : les modèles 3D photographiés une fois pour toutes
 * ------------------------------------------------------------------ */
const icones = {}, PXC = 88;
const VUE_HAUT = ['couteau', 'ouvre_boite', 'radio_antenne', 'chiffon', 'saucisson', 'barre', 'sardines', 'couverture', 'pain', 'trousse'], VUE_FACE = ['bouteille', 'gourde', 'soda', 'cassoulet', 'raviolis', 'peches', 'riz', 'pastilles', 'antibiotiques', 'pomme'];
function faireIcones(ids) {
  ids = ids.filter(id => !icones[id]); if (!ids.length) return;
  let r; try { r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); } catch (e) { return; }
  r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.setPixelRatio(1); r.setClearColor(0, 0);
  const sc = new THREE.Scene(), ciel = new THREE.Scene(), pm = new THREE.PMREMGenerator(r);
  const pan = (c, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c, c, c), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); ciel.add(m); };
  ciel.add(new THREE.Mesh(new THREE.SphereGeometry(20, 16, 12), new THREE.MeshBasicMaterial({ color: 0x4a4d50, side: THREE.BackSide }))); pan(7, -5, 7, 4, 7, 5); pan(4, 8, 3, 3, 3, 8); pan(3, 0, 4, -9, 12, 3);
  const env = pm.fromScene(ciel, .03); sc.environment = env.texture;
  const so = new THREE.DirectionalLight(0xffffff, 1.7); so.position.set(-2, 4, 3); sc.add(so, new THREE.HemisphereLight(0xffffff, 0x555044, .35));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 20), v = new THREE.Vector3(), dir = new THREE.Vector3();
  for (const id of ids) {
    const d = DEF[id], [l, h] = d.t; let g = d.cat === 'arme' ? modeleArme(id) : null; const pro = !!g; cam.up.set(0, 1, 0); r.toneMappingExposure = pro ? 2.1 : .8;
    if (pro) {
      g.updateMatrixWorld(true); const t = new THREE.Box3().setFromObject(g).getSize(v);
      if (t.y < t.x && t.y < t.z) { dir.set(0, 1, 0); t.x > t.z ? cam.up.set(0, 0, -1) : cam.up.set(-1, 0, 0); } else if (t.x < t.z) dir.set(1, .12, 0); else dir.set(0, .12, 1);
    } else {
      const m = modele(id); g = new THREE.Group(); g.add(new THREE.Mesh(geometrie(m.op), matOp)); if (m.tr) g.add(new THREE.Mesh(geometrie(m.tr), matTr));
      if (d.slot === 'veste' || d.cat === 'sac') dir.set(0, 1, .3); else if (d.cat === 'arme' || VUE_HAUT.includes(id)) dir.set(0, 1, .55); else if (VUE_FACE.includes(id)) dir.set(0, .28, 1); else if (d.cat === 'munition') dir.set(.3, .75, 1); else dir.set(.45, .55, 1);
      if (VUE_FACE.includes(id) && id !== 'riz' && id !== 'gourde') g.rotation.y = -Math.PI / 2;
    }
    sc.add(g); g.updateMatrixWorld(true);
    cam.position.copy(dir).normalize().multiplyScalar(6); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
    const inv = cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    g.traverse(o => { if (!o.isMesh || !o.geometry.attributes.position) return; const p = o.geometry.attributes.position, pas = Math.max(1, p.count / 3000 | 0); for (let i = 0; i < p.count; i += pas) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } });
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, e = Math.max((x1 - x0) / l, (y1 - y0) / h) * .57;
    cam.left = cx - e * l; cam.right = cx + e * l; cam.top = cy + e * h; cam.bottom = cy - e * h; cam.updateProjectionMatrix();
    r.setSize(l * PXC, h * PXC, false); r.render(sc, cam); icones[id] = r.domElement.toDataURL('image/png'); sc.remove(g);
    if (!pro) for (const m of g.children) m.geometry.dispose();
  }
  env.dispose(); pm.dispose(); r.dispose(); r.forceContextLoss();
}

/* ------------------------------------------------------------------ *
 *  10. Affichage en jeu
 * ------------------------------------------------------------------ */
const el = (tag, cls, texte) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texte != null) e.textContent = texte; return e; };
const SVG = {
  vie: 'M12 21C5 15.600 2.400 12.200 2.400 8.400A5 5 0 0 1 12 6.200a5 5 0 0 1 9.600 2.200C21.600 12.200 19 15.600 12 21z',
  soif: 'M9.300 1.800h5.400v3.400c0 1.300 2.700 2 2.700 4.900v10a2 2 0 0 1-2 2H8.600a2 2 0 0 1-2-2v-10c0-2.900 2.700-3.600 2.700-4.900z',
  faim: 'M12 7.400c-1.600-1.300-7.600-1.600-7.600 5 0 5 3 9.400 5.500 9.400 1 0 1.400-.5 2.100-.5s1.100.5 2.100.5c2.500 0 5.500-4.400 5.500-9.400 0-6.600-6-6.300-7.600-5zM12 6.300c-.1-2.300 1.200-4 3.500-4.400 0 2.300-1.200 4.100-3.500 4.400z',
  chaleur: 'M12 1.800a3.100 3.100 0 0 1 3.100 3.100v8.300a5.200 5.200 0 1 1-6.200 0V4.900A3.100 3.100 0 0 1 12 1.800z',
  sang: 'M12 2c4 5.700 6.600 9 6.600 12.600a6.600 6.600 0 0 1-13.200 0C5.400 11 8 7.700 12 2z',
  mal: 'M10.700 1.500h2.600v3.100a7.400 7.400 0 0 1 3 1.200l2.200-2.200 1.900 1.900-2.200 2.200a7.400 7.400 0 0 1 1.200 3h3.100v2.600h-3.100a7.400 7.400 0 0 1-1.200 3l2.200 2.200-1.900 1.900-2.200-2.200a7.400 7.400 0 0 1-3 1.200v3.100h-2.600v-3.100a7.400 7.400 0 0 1-3-1.200l-2.200 2.200-1.900-1.900 2.200-2.200a7.400 7.400 0 0 1-1.200-3H1.500v-2.600h3.100a7.400 7.400 0 0 1 1.200-3L3.600 5.500l1.900-1.900 2.200 2.200a7.400 7.400 0 0 1 3-1.200z'
};
let racine, inv, zEtat, zBarre, zMun, zAct, zNote, tNote = 0, vu = {}; const jauges = {};

function creerInterface() {
  racine = document.getElementById('survie');
  if (!racine) { racine = el('div'); racine.id = 'survie'; const h = document.getElementById('hud'); h ? h.after(racine) : document.body.appendChild(racine); }
  racine.textContent = '';
  zMun = el('div'); zMun.id = 'munitions'; zMun.append(el('b'), el('span'), el('p'));
  zEtat = el('div'); zEtat.id = 'etat';
  const noms = { sang: 'Plaie qui saigne', mal: 'Malade', chaleur: 'Chaleur', faim: 'Faim', soif: 'Soif', vie: 'Santé' };
  for (const c in noms) {
    const j = el('div', 'sv-jauge sv-' + c); j.setAttribute('role', 'img'); j.setAttribute('aria-label', noms[c]); j.title = noms[c];
    j.innerHTML = `<svg class="sv-fl" viewBox="0 0 12 14"><path class="sv-h1" d="M2 6l4-4 4 4"/><path class="sv-h2" d="M2 11l4-4 4 4"/></svg><svg class="sv-ic" viewBox="0 0 24 24"><path class="sv-fond" d="${SVG[c]}"/><path class="sv-plein" d="${SVG[c]}"/></svg><em></em>`;
    zEtat.append(j); jauges[c] = { e: j, plein: j.querySelector('.sv-ic'), n: j.querySelector('em') };
  }
  const s = el('div', 'sv-souffle'); s.append(el('b')); zEtat.append(s); jauges.souffle = { e: s, plein: s.firstChild };
  zBarre = el('div'); zBarre.id = 'sac';
  for (let i = 0; i < 6; i++) { const c = el('div', 'sv-rac'); c.dataset.rac = i; c.append(el('kbd', '', i + 1), el('span', 'sv-img'), el('small')); zBarre.append(c); }
  zAct = el('div', 'sv-action'); zAct.append(el('p'), el('div')); zAct.lastChild.append(el('b')); zAct.hidden = true;
  zNote = el('p', 'sv-note'); zNote.hidden = true; zNote.setAttribute('role', 'status');
  inv = creerInventaire(); racine.append(inv, zMun, zEtat, zBarre, zAct, fantome, bulle, menu);
}
const pose = (cle, v, f) => { if (vu[cle] !== v) { vu[cle] = v; f(v); } };
const couleur = v => v > 50 ? '#f3f1ea' : v > 30 ? '#f0cf5e' : v > 12 ? '#ee8d3c' : '#f0565a';
function afficher() {
  if (!racine) return;
  for (const c of ['vie', 'soif', 'faim', 'chaleur']) {
    const j = jauges[c], v = Math.ceil(etat[c]);
    pose(c, v, () => { j.plein.style.setProperty('--vide', (100 - v) * .88 + 6 + '%'); j.e.style.color = couleur(v); j.e.classList.toggle('sv-bas', v <= 12); j.e.setAttribute('aria-label', j.e.title + ' ' + v + ' %'); });
    const seuil = c === 'vie' ? .04 : c === 'chaleur' ? .08 : .24, t = taux[c], n = Math.abs(t) < seuil || (v >= 100 && t >= 0) || v <= 0 ? 0 : (Math.abs(t) > seuil * 4 ? 2 : 1) * Math.sign(t);
    pose('t' + c, n, () => { j.e.dataset.sens = n; });
  }
  pose('sang', etat.saigne, v => { jauges.sang.e.hidden = !v; jauges.sang.n.textContent = v > 1 ? v : ''; });
  pose('mal', etat.malade > 0 && interne.alerteMal <= 0, v => { jauges.mal.e.hidden = !v; });
  pose('souffle', Math.round(etat.souffle), v => { jauges.souffle.plein.style.width = v + '%'; jauges.souffle.e.style.opacity = v > 98 ? 0 : 1; jauges.souffle.e.classList.toggle('sv-bas', v < 20); });
  const m = equip.mains;
  pose('arme', m ? m.id : '', id => { zMun.hidden = !id; zMun.children[2].textContent = m ? nomDe(m) : ''; zMun.classList.toggle('sv-froide', !!id && !DEF[id].cal); });
  if (m && DEF[m.id].cal) { pose('chargeur', lireCharge(m), v => { zMun.children[0].textContent = v; zMun.classList.toggle('sv-vide', !v); }); pose('reserve', reserveMemo, v => { zMun.children[1].textContent = '/ ' + v; }); }
  pose('act', enCours ? enCours.texte : '', t => { zAct.hidden = !t; racine.classList.toggle('sv-agit', !!t); zAct.firstChild.textContent = t; });
  if (enCours) zAct.lastChild.firstChild.style.width = Math.min(100, enCours.t / enCours.duree * 100) + '%';
}
/* l'inventaire couvre les messages du jeu : on les répète en bas de l'écran */
function noter(t) { zNote.textContent = t; zNote.hidden = false; clearTimeout(tNote); tNote = setTimeout(() => { zNote.hidden = true; }, 4000); }
/* à appeler après toute modification de l'inventaire */
function change() {
  poidsMemo = poidsTotal(); const m = equip.mains; reserveMemo = m && DEF[m.id].cal ? compte(DEF[m.id].cal) : 0;
  if (!racine) return;
  vu.arme = null; majBarre(); if (solSale) majSol(); if (ouvert) dessiner();
}
function quantite(o) { const d = DEF[o.id]; return d.pile ? String(o.n) : d.cal ? String(lireCharge(o)) : ''; }
function majBarre() {
  for (let i = 0; i < 6; i++) {
    const c = zBarre.children[i], r = raccourcis[i], o = resoudre(i), id = r ? r.id : '';
    c.classList.toggle('sv-main', !!o && o === equip.mains); c.classList.toggle('sv-absent', !!r && !o); c.dataset.uid = o ? o.uid : '';
    c.children[1].style.backgroundImage = id && icones[id] ? `url(${icones[id]})` : '';
    c.children[2].textContent = o ? (DEF[o.id].dose ? o.n : DEF[o.id].pile ? compte(o.id) : '') : '';
  }
}

/* ------------------------------------------------------------------ *
 *  11. Écran d'inventaire
 * ------------------------------------------------------------------ */
let ouvert = false, fantome, bulle, menu, colSol, colCorps, colContenu, saisie = null, survol = null, clicUid = 0, clicT = 0, sigSol = '';
const SILHOUETTE = '<svg class="sv-corps" viewBox="0 0 160 330" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="25" d="M48 86 34 142 28 190M112 86l14 56 6 48"/><path stroke-width="33" d="M63 178 60 246 58 304M97 178l3 68 2 58"/><path stroke-width="17" d="M55 314H46M105 314h9"/></g><path fill="currentColor" d="M80 6c14 0 21 10 20 24-1 13-8 23-12 26l1 11 25 7c8 3 10 9 9 18l-9 40 1 54H45l1-54-9-40c-1-9 1-15 9-18l25-7 1-11c-4-3-11-13-12-26C59 16 66 6 80 6z"/><g class="sv-plaies" fill="#c3202b"><path d="M66 108l7-4 8 8-4 9-9-3z"/><path d="M36 132l8 2-1 11-8-2z"/><path d="M96 216l8 3-2 12-9-4z"/><path d="M92 146l9 1 2 8-10 3z"/></g></svg>';

function creerInventaire() {
  const i = el('div', 'sv-inv'); i.hidden = true; i.setAttribute('role', 'dialog'); i.setAttribute('aria-label', 'Inventaire');
  colSol = el('section', 'sv-col sv-sol'); colCorps = el('section', 'sv-col sv-perso'); colContenu = el('section', 'sv-col sv-contenu');
  const f = el('button', 'sv-fermer', 'Fermer'); f.type = 'button'; f.addEventListener('click', () => ouvrir(false));
  i.append(colSol, colCorps, colContenu, f, zNote);
  fantome = el('div', 'sv-fantome'); bulle = el('div', 'sv-bulle'); menu = el('div', 'sv-menu'); fantome.hidden = bulle.hidden = menu.hidden = true;
  return i;
}
function ouvrir(v) {
  v = !!v; if (v === ouvert || (v && (fini || !cree || !interne))) return;
  ouvert = v; inv.hidden = !v; racine.classList.toggle('sv-ouvert', v); lacher(); fermerMenu(); survol = null; bulle.hidden = zNote.hidden = true;
  if (v) { son('sac_ouvre', { vol: .6 }); dessiner(); }
  Evt.emettre('inventaire', { ouvert: v });
}
const autour = () => sol.filter(s => Math.hypot(s.x - J.x, s.z - J.z) < 2.5 && Math.abs(s.y - J.y) < 2.3 && accessible(s.x, s.y, s.z)).sort((p, q) => p.o.uid - q.o.uid);
const signer = (l, src) => l.map(s => s.o.uid).join() + (src || '');
function majProximite() { if (signer(autour(), source()) !== sigSol && !(saisie && saisie.actif)) dessiner(); else majCorps(); }

function image(o) { const s = el('span', 'sv-img'); if (icones[o.id]) s.style.backgroundImage = `url(${icones[o.id]})`; return s; }
function vignette(o, r) {
  const e = el('div', 'sv-obj sv-e' + o.etat), im = image(o); e.dataset.uid = o.uid;
  im.style.width = `calc(var(--c)*${DEF[o.id].t[0]})`; im.style.height = `calc(var(--c)*${DEF[o.id].t[1]})`; if (r) im.style.transform = 'translate(-50%,-50%) rotate(90deg)';
  e.append(im); const q = quantite(o); if (q) e.append(el('small', 'sv-q', q));
  if (DEF[o.id].dose) { const n = el('i', 'sv-niv' + (o.eau ? ' sv-brute' : DEF[o.id].cat === 'boisson' ? ' sv-eau' : '')); n.append(el('b')); n.firstChild.style.width = o.n / DEF[o.id].dose * 100 + '%'; e.append(n); }
  const k = raccourcis.findIndex((x, i) => x && resoudre(i) === o); if (k >= 0) e.append(el('kbd', '', k + 1));
  return e;
}
const ecritPoids = o => { const p = poids(o); return p < 1 ? Math.max(1, Math.round(p * 1000)) + ' g' : virgule(p) + ' kg'; };
function dessiner() {
  if (saisie && !lieu(saisie.o)) lacher();
  /* à proximité */
  const l = autour(), src = source(), y0 = colSol.lastChild ? colSol.lastChild.scrollTop : 0; sigSol = signer(l, src);
  const li = el('div', 'sv-liste');
  if (src) {
    const b = el('div', 'sv-source'), bt = (t, f) => { const x = el('button', '', t); x.type = 'button'; x.addEventListener('click', f); b.append(x); };
    b.append(el('p', '', src === 'puits' ? 'Pompe à main, eau potable' : 'Eau du lac, à purifier')); bt('Boire', () => boireSource(src)); if (aRemplir()) bt('Remplir', () => { const p = aRemplir(); if (p) remplir(p, src); }); li.append(b);
  }
  for (const s of l) {
    const r = el('div', 'sv-ligne sv-obj'), t = el('div'); r.dataset.uid = s.o.uid;
    t.append(el('b', '', nomDe(s.o) + (DEF[s.o.id].pile && s.o.n > 1 ? ' (' + s.o.n + ')' : '')), el('span', 'sv-e' + s.o.etat, ETATS[s.o.etat] + ', ' + ecritPoids(s.o))); r.append(image(s.o), t); li.append(r);
  }
  if (!l.length && !src) li.append(el('p', 'sv-rien', 'Rien à ramasser ici. Glisse un objet dans cette colonne pour le poser au sol.'));
  colSol.textContent = ''; colSol.append(el('h2', '', 'À proximité'), li); li.scrollTop = y0;
  /* corps */
  const co = el('div', 'sv-poste'); co.innerHTML = SILHOUETTE;
  for (const s in SLOTS) {
    const c = el('div', 'sv-slot sv-s-' + s), o = equip[s]; c.dataset.slot = s; c.append(el('span', 'sv-nom', SLOTS[s]));
    if (o) { const v = vignette(o); v.firstChild.style.width = v.firstChild.style.height = ''; c.append(v); } co.append(c);
  }
  colCorps.textContent = ''; colCorps.append(co, el('div', 'sv-bilan')); vu.corps = null; majCorps();
  /* contenu */
  const y1 = colContenu.scrollTop; colContenu.textContent = '';
  for (const cle of cles()) {
    const o = conteneur(cle), n = lignes(cle), t = el('h2', '', cle === 'poches' ? 'Poches du pantalon' : DEF[o.id].nom), g = el('div', 'sv-grille'); let pris = 0;
    g.dataset.cle = cle; g.style.height = `calc(var(--c)*${n})`;
    for (const c of o.contenu) { pris += DEF[c.id].t[0] * DEF[c.id].t[1]; const v = vignette(c, c.r); v.style.cssText = `left:calc(var(--c)*${c.x});top:calc(var(--c)*${c.y});width:calc(var(--c)*${lx(c, c.r)});height:calc(var(--c)*${ly(c, c.r)})`; g.append(v); }
    t.append(el('span', '', pris + ' / ' + n * LARGEUR)); colContenu.append(t, g);
  }
  colContenu.scrollTop = y1;
  if (survol && !lieu(survol)) { survol = null; bulle.hidden = true; }
}
function majCorps() {
  const n = niveaux(), l = []; for (const c in n) if (n[c]) l.push(PHRASES[c][n[c] - 1]); if (!l.length) l.push('Je vais bien.');
  const cle = l.join() + Math.round(poidsMemo * 10) + etat.saigne; if (vu.corps === cle) return; vu.corps = cle;
  const b = colCorps.lastChild, v = vitesse(); b.textContent = ''; for (const t of l.slice(0, 4)) b.append(el('p', '', t));
  b.append(el('p', 'sv-poids', 'Je porte ' + virgule(poidsMemo) + ' kg' + (v < .97 ? ', j’avance à ' + Math.round(v * 100) + '\u00a0%' : '')));
  colCorps.querySelectorAll('.sv-plaies path').forEach((p, i) => { p.style.display = i < etat.saigne ? '' : 'none'; });
}

/* ---- souris ---- */
const parUid = u => { for (const o of portes()) if (o.uid === u) return o; const s = sol.find(s => s.o.uid === u); return s ? s.o : null; };
const objetSous = e => { const n = e.target.closest && e.target.closest('[data-uid]'); return n && n.dataset.uid ? parUid(+n.dataset.uid) : null; };
const tailleCase = () => { const g = colContenu.querySelector('.sv-grille'); return g ? g.clientWidth / LARGEUR : 44; };
const effacer = () => { racine.querySelectorAll('.sv-oui,.sv-non').forEach(e => e.classList.remove('sv-oui', 'sv-non')); const m = racine.querySelector('.sv-marque'); if (m) m.remove(); };

function lacher() { saisie = null; if (!racine) return; fantome.hidden = true; racine.classList.remove('sv-glisse'); effacer(); racine.querySelectorAll('.sv-pris').forEach(e => e.classList.remove('sv-pris')); }
function saisir(e) {
  const o = objetSous(e); if (!menu.contains(e.target)) fermerMenu(); if (!o || e.button !== 0) return;
  e.preventDefault(); const l = lieu(o), n = e.target.closest('[data-uid]').getBoundingClientRect(), c = tailleCase(), dans = l.cle && e.target.closest('.sv-grille'), r = dans ? o.r : 0;
  saisie = { o, x0: e.clientX, y0: e.clientY, r, actif: false, dx: dans ? e.clientX - n.left : lx(o, r) * c / 2, dy: dans ? e.clientY - n.top : ly(o, r) * c / 2, maj: e.shiftKey };
}
function dessinerFantome() { const { o, r } = saisie, v = vignette(o, r); v.style.width = `calc(var(--c)*${lx(o, r)})`; v.style.height = `calc(var(--c)*${ly(o, r)})`; fantome.textContent = ''; fantome.append(v); }
function bouger(e) {
  if (!saisie) { if (menu.hidden) surveiller(e); return; }
  saisie.x = e.clientX; saisie.y = e.clientY;
  if (!saisie.actif) {
    if (Math.hypot(e.clientX - saisie.x0, e.clientY - saisie.y0) < 5) return;
    saisie.actif = true; bulle.hidden = true; racine.classList.add('sv-glisse'); racine.querySelectorAll(`[data-uid="${saisie.o.uid}"]`).forEach(n => n.classList.add('sv-pris')); dessinerFantome(); fantome.hidden = false;
  }
  suivre();
}
function suivre() { fantome.style.transform = `translate(${saisie.x - saisie.dx}px,${saisie.y - saisie.dy}px)`; marquerDepot(destination()); }
/* où tomberait l'objet : { genre, ok, … } ou null */
function destination() {
  const { o, r, x, y, dx, dy } = saisie, n = document.elementFromPoint(x, y), d = DEF[o.id]; if (!n || !n.closest) return null;
  const rac = n.closest('.sv-rac'); if (rac) { const l = lieu(o); return { genre: 'rac', e: rac, i: +rac.dataset.rac, ok: !!l && !l.sol }; }
  const slot = n.closest('.sv-slot'); if (slot) { const s = slot.dataset.slot; return { genre: 'slot', e: slot, s, ok: s === 'mains' ? d.cat === 'arme' : s === 'epaule' ? !!d.grande : d.slot === s }; }
  const gr = n.closest('.sv-grille');
  if (gr) {
    const b = gr.getBoundingClientRect(), c = b.width / LARGEUR, cle = gr.dataset.cle, u = n.closest('[data-uid]'), sous = u ? parUid(+u.dataset.uid) : null;
    if (sous && sous !== o && sous.id === o.id && d.pile && sous.n < d.pile) return { genre: 'pile', e: u, sous, ok: true };
    const l = lx(o, r), h = ly(o, r), cx = borne(Math.round((x - dx - b.left) / c), 0, Math.max(0, LARGEUR - l)), cy = borne(Math.round((y - dy - b.top) / c), 0, Math.max(0, lignes(cle) - h));
    return { genre: 'grille', e: gr, cle, x: cx, y: cy, r, l, h, ok: conteneur(cle) !== o && !(o.contenu && o.contenu.length) && libre(cle, o, cx, cy, r) };
  }
  const s = n.closest('.sv-sol'); return s ? { genre: 'sol', e: s, ok: true } : null;
}
function marquerDepot(d) {
  effacer(); if (!d) return; if (d.genre !== 'grille') { d.e.classList.add(d.ok ? 'sv-oui' : 'sv-non'); return; }
  const m = el('div', 'sv-marque ' + (d.ok ? 'sv-oui' : 'sv-non')); m.style.cssText = `left:calc(var(--c)*${d.x});top:calc(var(--c)*${d.y});width:calc(var(--c)*${d.l});height:calc(var(--c)*${d.h})`; d.e.append(m);
}
function relacher(e) {
  if (!saisie || e.button !== 0) return; const s = saisie, o = s.o;
  if (s.actif) {
    s.x = e.clientX; s.y = e.clientY; const d = destination(); lacher(); survol = null;
    if (d && d.ok) deposer(o, d); else if (d && d.genre === 'grille' && o.contenu && o.contenu.length) dire('Il faut d’abord vider ' + avecArticle(o) + '.');
    dessiner(); return;
  }
  lacher(); if (!lieu(o)) return;
  if (s.maj) { lieu(o).sol ? ramasser(o) : jeter(o); return; }
  const t = performance.now(); if (clicUid === o.uid && t - clicT < 380) { clicUid = 0; fermerMenu(); principale(o); } else { clicUid = o.uid; clicT = t; ouvrirMenu(o, e.clientX, e.clientY); }
}
function deposer(o, d) {
  const l = lieu(o); if (!l) return;
  if (d.genre === 'rac') return affecter(o, d.i);
  if (d.genre === 'sol') return jeter(o);
  if (d.genre === 'pile') { const k = Math.min(DEF[o.id].pile - d.sous.n, o.n); d.sous.n += k; d.sous.etat = Math.max(d.sous.etat, o.etat); o.n -= k; if (!o.n) detacher(o); else if (l.sol) aPart(l.sol); }
  else if (d.genre === 'slot') {
    if (l.slot === d.s) return;
    if (d.s === 'mains') return degainer(o);
    if (d.s !== 'epaule') return enfiler(o);
    detacher(o); const v = equip.epaule; equip.epaule = o;
    if (v) { if (l.slot === 'mains') mettreEnMain(v); else { const p = trouverPlace(v); p ? rangerEn(v, p) : poserSol(v); } }
  } else { detacher(o); if (conteneur(d.cle) && libre(d.cle, o, d.x, d.y, d.r)) rangerEn(o, d); else rendre(o, l); }
  son('ramasser', { vol: .5 }); change();
}
function clicDroit(e) {
  if (!ouvert) return; e.preventDefault(); if (saisie) return;
  const c = e.target.closest('.sv-rac'); if (c) { raccourcis[+c.dataset.rac] = null; change(); return; }
  const o = objetSous(e); if (!o) return; fermerMenu(); bulle.hidden = true; if (!principale(o)) ouvrirMenu(o, e.clientX, e.clientY);
}

function placer(e, x, y) { e.hidden = false; const l = e.offsetWidth, h = e.offsetHeight; e.style.left = Math.max(8, x + l + 18 > innerWidth ? x - l - 14 : x + 14) + 'px'; e.style.top = Math.max(8, Math.min(y + 12, innerHeight - h - 8)) + 'px'; }
function surveiller(e) {
  const o = inv.contains(e.target) || zBarre.contains(e.target) ? objetSous(e) : null;
  if (o !== survol) { survol = o; if (o) remplirBulle(o); } if (o) placer(bulle, e.clientX, e.clientY); else bulle.hidden = true;
}
function remplirBulle(o) {
  const d = DEF[o.id], ligne = (t, v, c) => { const p = el('p', 'sv-duo'); p.append(el('span', '', t), el('b', c || '', v)); bulle.append(p); };
  bulle.textContent = ''; bulle.append(el('h3', '', nomDe(o)), el('p', '', d.desc));
  ligne('État', ETATS[o.etat], 'sv-e' + o.etat); ligne('Poids', ecritPoids(o));
  if (d.pile) ligne('Quantité', String(o.n));
  if (d.dose) ligne(d.cat === 'boisson' ? 'Gorgées' : 'Portions', o.n + ' sur ' + d.dose); if (o.n && estEau(o)) ligne('Eau', o.eau ? 'Non purifiée' : 'Potable', o.eau ? 'sv-e2' : '');
  if (d.cal) ligne('Chargeur', lireCharge(o) + ' sur ' + ((typeof Armes !== 'undefined' && Armes.def && Armes.def[o.id] && Armes.def[o.id].chargeur) || d.mag));
  if (d.chaud) ligne('Chaleur', d.chaud > .5 ? 'Très chaud' : d.chaud > .3 ? 'Chaud' : d.chaud > .1 ? 'Un peu chaud' : 'Froid');
  if (d.grille) ligne('Cases', String(d.grille * LARGEUR));
  const l = lieu(o); if (l && !l.sol && d.cat !== 'radio' && !d.slot) bulle.append(el('p', 'sv-aide', 'Touches 1 à 6 : mettre en raccourci'));
}
function ouvrirMenu(o, x, y) {
  const bt = (p, t, f) => { const b = el('button', '', t); b.type = 'button'; b.addEventListener('click', () => { fermerMenu(); f(); }); p.append(b); };
  bulle.hidden = true; menu.textContent = ''; menu.append(el('h3', '', nomDe(o)));
  for (const a of actions(o)) bt(menu, a.texte, a.f);
  const l = lieu(o); if (l && !l.sol && DEF[o.id].cat !== 'radio' && !DEF[o.id].slot) { const r = el('div', 'sv-touches'); r.append(el('span', '', 'Raccourci')); for (let i = 0; i < 6; i++) bt(r, i + 1, () => affecter(o, i)); menu.append(r); }
  placer(menu, x, y);
}
function fermerMenu() { if (menu) menu.hidden = true; }
function touche(e) {
  if (!ouvert) return;
  if (e.code === 'Escape' && (!menu.hidden || saisie)) { fermerMenu(); lacher(); e.stopImmediatePropagation(); e.preventDefault(); return; }
  if (e.code === 'KeyR' && saisie && saisie.actif) { const c = tailleCase(); saisie.r = saisie.r ? 0 : 1; saisie.dx = lx(saisie.o, saisie.r) * c / 2; saisie.dy = ly(saisie.o, saisie.r) * c / 2; dessinerFantome(); suivre(); return; }
  const m = /^(?:Digit|Numpad)([1-6])$/.exec(e.code); if (!m) return;
  e.preventDefault(); if (survol && !e.repeat) affecter(survol, m[1] - 1);
}

/* ------------------------------------------------------------------ *
 *  12. Partie : début, sauvegarde
 * ------------------------------------------------------------------ */
function creer(sc, cam) {
  scene = sc; camera = cam; if (cree) return;
  peindreAtlas(); lotOp = new Lot(matOp, 130000, 520000); lotTr = new Lot(matTr, 12000, 60000);
  lotOp.mesh.castShadow = lotOp.mesh.receiveShadow = true; lotTr.mesh.renderOrder = 2; scene.add(lotOp.mesh, lotTr.mesh);
  creerInterface(); cree = true;
  racine.addEventListener('pointerdown', e => { if (ouvert) saisir(e); }); racine.addEventListener('contextmenu', clicDroit);
  addEventListener('pointermove', e => { if (ouvert) bouger(e); }); addEventListener('pointerup', e => { if (ouvert) relacher(e); }); addEventListener('pointercancel', lacher); addEventListener('blur', lacher);
  addEventListener('keydown', touche, true);
  reset();
}
function remettre() {
  if (ouvert) ouvrir(false);
  Object.assign(etat, { vie: 100, soif: 82, faim: 85, souffle: 100, chaleur: 100, saigne: 0, malade: 0 });
  interne = { mouille: 0, calme: 0, abri: 0, alerteMal: 0, aFaim: 0, aSoif: 0, aVie: 0, dit: {} };
  temps = 0; jour = 0; fini = false; enCours = null; vu = {}; tMsg = tRegle = 0;
  equip = { tete: null, veste: null, sac: null, mains: null, epaule: null }; poches = { contenu: [] }; raccourcis = [null, null, null, null, null, null];
}
function apres() { for (const c in avant) { avant[c] = etat[c]; taux[c] = 0; } faireIcones(Object.keys(DEF)); solSale = true; signature = -1; change(); afficher(); }
function reset() {
  remettre(); compteur = 0; graine = 1 + Math.floor(Math.random() * 2147483000);
  if (typeof Monde !== 'undefined' && Monde.points && Monde.points.depart) { const d = Monde.points.depart; J.x = d.x; J.z = d.z; J.y = Monde.hauteur ? Monde.hauteur(d.x, d.z) : 0; }
  if (armesOk()) for (const id in DEF) if (DEF[id].cal) Armes.charge[id] = 0;
  const mag = typeof Armes !== 'undefined' && Armes.def && Armes.def.pistolet && Armes.def.pistolet.chargeur || DEF.pistolet.mag;
  const p = nouveau('pistolet', { charge: mag, etat: 1 }), h = nouveau('hache', { etat: 2 }), b = nouveau('bandage'), e = nouveau('bouteille', { n: 2, etat: 1 });
  equip.veste = nouveau('blouson', { etat: 1 }); for (const o of [h, e, b]) rangerEn(o, trouverPlace(o)); mettreEnMain(p);
  [p, h, e, b].forEach((o, i) => { raccourcis[i] = { uid: o.uid, id: o.id }; });
  semer(null); poserPieces(); apres();
}
const copie = o => { if (!o) return null; lireCharge(o); const c = {}; for (const k of ['uid', 'id', 'n', 'etat', 'eau', 'x', 'y', 'r', 'charge']) if (o[k] != null) c[k] = o[k]; if (o.contenu) c.contenu = o.contenu.map(copie); return c; };
function exporter() {
  const e = {}; for (const s in equip) e[s] = copie(equip[s]);
  return JSON.parse(JSON.stringify({ v: 1, graine, temps, etat, interne, equip: e, poches: poches.contenu.map(copie), raccourcis, nb: butins.length, butins: butins.map((b, i) => [i, b.gen, b.pris]).filter(b => b[1] || b[2]), poses: sol.filter(s => s.b < 0).map(s => ({ o: copie(s.o), x: s.x, y: s.y, z: s.z, a: s.a })) }));
}
function importer(d) {
  if (!d || d.v !== 1 || !d.equip || !d.etat) return false;
  d = JSON.parse(JSON.stringify(d)); remettre(); compteur = 0;
  const lire = o => { if (!o || !DEF[o.id]) return null; compteur = Math.max(compteur, o.uid); if (DEF[o.id].grille) o.contenu = (o.contenu || []).map(lire).filter(Boolean); return o; };
  Object.assign(etat, d.etat); Object.assign(interne, d.interne); graine = d.graine; temps = d.temps; jour = Math.floor(temps / JOUR);
  for (const s in equip) if (s !== 'mains') equip[s] = lire(d.equip[s]); const m = lire(d.equip.mains);
  poches.contenu = (d.poches || []).map(lire).filter(Boolean); raccourcis = (d.raccourcis || []).concat([null, null, null, null, null, null]).slice(0, 6);
  const poses = (d.poses || []).map(p => ({ o: lire(p.o), x: p.x, y: p.y, z: p.z, a: p.a, b: -1, k: 0 })).filter(p => p.o);
  /* carte modifiée par une mise à jour du jeu : on resème, mais le joueur garde tout ce qu'il porte */
  semer(typeof Monde !== 'undefined' && Monde.butins && d.nb === Monde.butins.length ? d.butins : null); sol.push(...poses);
  mettreEnMain(m); poserPieces(); apres(); return true;
}

return {
  creer, etat, maj, vitesse, blesser, cible, point, prendre, compte, ouvrir, raccourci, reset, exporter, importer, annuler, DEF,
  get ouvert() { return ouvert; }, get occupe() { return !!enCours; }, get poids() { return poidsMemo; },
  /* réservé à test/survie.html */
  _t: { get sol() { return sol; }, get equip() { return equip; }, get poches() { return poches; }, get proches() { return proches; }, get lots() { return [lotOp, lotTr]; }, get interne() { return interne; }, get enCours() { return enCours; }, get icones() { return icones; }, get butins() { return butins; }, get raccourcis() { return raccourcis; }, nouveau, ranger, ramasser, jeter, degainer, enfiler, principale, actions, portes, change, modele, trouverPlace, TABLES }
};
})();
