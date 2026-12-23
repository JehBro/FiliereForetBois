// Relief et occupation du sol (D-0190, D-0197 C1, C2, C4, C7).
//
// Le relief est un bruit à graine lissé sur plusieurs échelles. Les classes de relief
// et les occupations sont posées par rang, pour tomber exactement sur les parts
// demandées (à une cellule près) : le banc B5 ne rejette alors un bassin que pour ce
// qui dépend vraiment du tirage.

import { champDeBruit, enCourbe, enLigneDroite } from './bruit';
import { formeDuBassin, MULTIPLE_DE_LA_FENETRE } from './forme';
import { cellulesPourHa, composantes, ordreDecroissant, voisines, type Grille, type Occupation, type Relief } from './grille';
import type { ParametresDuGenerateur } from './parametres';
import type { Tireur } from './tirage';

const PASSES_MAX = 10; // technique : quelques passes suffisent à ne plus laisser de bosquet
// Le relief s'arrête à trois échelles ; la forêt descend jusqu'à la cellule, pour faire aussi les petits bois.
const ECHELLES_DU_RELIEF = 3;
const PERSISTANCE_DU_RELIEF = 0.5;
// Pente médiane voulue dans chaque classe de relief : le milieu des classes de D-0281
// (moins de 15 %, 15 à 30 %, puis la première classe de l'IGN au-delà). Affichage
// seulement : les règles lisent la classe de relief, jamais l'altitude.
const PENTE_VOULUE_PCT: Record<Relief, number> = { plaine: 7.5, colline: 22.5, montagne: 37.5 };
// Forme des villes, sans effet sur leur surface.
const DETOUR_PAR_LE_RELIEF = 3;
const DETOUR_MIN = 0.4;
// Une clairière plus petite n'est pas une occupation du sol à part : elle reste en forêt.
const CLAIRIERE_MIN_HA = 2;
// Alentours du bassin, dessinés mais hors du jeu : une cellule sur quatre, et de chaque côté
// de quoi remplir l'écran quand on voit tout le bassin.
const PAS_DU_DECOR_CELLULES = 4;
const MARGE_DU_DECOR = 0.3;
const RELIEFS_DU_BAS_VERS_LE_HAUT: Relief[] = ['plaine', 'colline', 'montagne'];

// Les n premières cellules d'un ordre reçoivent une étiquette, les suivantes la suivante.
function poserParRang<T>(ordre: number[], parts: [T, number][], cible: T[]): void {
  let debut = 0;
  let cumul = 0;
  parts.forEach(([etiquette, part], k) => {
    cumul += part;
    const fin = k === parts.length - 1 ? ordre.length : Math.round(cumul * ordre.length);
    for (let r = debut; r < fin; r++) cible[ordre[r]] = etiquette;
    debut = fin;
  });
}

export function genererTerritoire(p: ParametresDuGenerateur, tireur: Tireur): Grille {
  const { largeur, hauteur, dedans } = formeDuBassin(p.largeurCellules * p.hauteurCellules, tireur);
  const g = { largeur, hauteur, pasM: p.pasM };
  const cellules: number[] = [];
  dedans.forEach((d, i) => d === 1 && cellules.push(i));
  const n = cellules.length;
  const marge = Math.ceil((largeur * MARGE_DU_DECOR) / MULTIPLE_DE_LA_FENETRE) * MULTIPLE_DE_LA_FENETRE;
  const partout = (champ: (x: number, y: number) => number) => Float64Array.from({ length: largeur * hauteur }, (_, i) => champ(i % largeur, Math.floor(i / largeur)));

  const etendue = { largeur, hauteur, marge };
  const hauteurEn = champDeBruit(etendue, { mailleMax: p.mailleReliefM / p.pasM, echelles: ECHELLES_DU_RELIEF, persistance: PERSISTANCE_DU_RELIEF, adoucir: enCourbe, mailleMinAutour: 1 }, tireur);
  const hauteurRelative = partout(hauteurEn);
  const plusBasses = ordreDecroissant(cellules.map((i) => -hauteurRelative[i])).map((rang) => cellules[rang]);

  const relief = new Array<Relief>(largeur * hauteur).fill('plaine');
  poserParRang(plusBasses, RELIEFS_DU_BAS_VERS_LE_HAUT.map((r) => [r, p.partsDuRelief[r]]), relief);

  // La forêt prend les cellules au meilleur attrait : relief marqué, plus un bruit qui
  // la regroupe en massifs. Les autres occupations se partagent le reste.
  const mailleDeForet = p.bruitDeForet.mailleM / p.pasM;
  const echellesDeForet = Math.max(1, Math.floor(Math.log2(mailleDeForet)) + 1);
  const attraitEn = champDeBruit(etendue, { mailleMax: mailleDeForet, echelles: echellesDeForet, persistance: p.bruitDeForet.persistance, adoucir: enLigneDroite, mailleMinAutour: PAS_DU_DECOR_CELLULES }, tireur);
  const attrait = partout(attraitEn).map((b, i) => b + p.attraitDeLaForetSelonLeRelief[relief[i]]);
  const occupation = Array.from(dedans, (d): Grille['occupation'][number] => (d === 1 ? 'agricole' : 'hors_bassin'));
  const ordreForet = ordreDecroissant(cellules.map((i) => attrait[i])).map((rang) => cellules[rang]);
  const nForet = Math.round(p.partsDesOccupations.foret * n);
  for (let r = 0; r < nForet; r++) occupation[ordreForet[r]] = 'foret';
  nettoyerLesLisieres(p, g, occupation, ordreForet, nForet);

  // Hors forêt : l'eau au plus bas, puis villes et zones d'activité en plaine, landes
  // au plus haut, l'agricole entre les deux. Parts rapportées au reste.
  const reste = plusBasses.filter((i) => occupation[i] !== 'foret');
  const nombre = (o: Occupation) => Math.round(p.partsDesOccupations[o] * n);
  const nEau = nombre('eau');
  const nUrbain = nombre('urbain');
  const nActivite = nombre('activite');
  const nLande = nombre('lande');
  reste.slice(0, nEau).forEach((i) => (occupation[i] = 'eau'));
  const plaines = reste.slice(nEau, reste.length - nLande);
  // Villes et zones d'activité : en paquets autour de centres tirés en plaine, qui
  // s'étalent dans les fonds et contournent les hauteurs.
  const centres = Array.from({ length: Math.max(1, p.nombreDeVilles) }, () => tireur.choisir(plaines.slice(0, Math.max(1, Math.floor(plaines.length / 2)))));
  const distances = new Float64Array(largeur * hauteur);
  for (const i of plaines) {
    let plusProche = Infinity;
    for (const c of centres) {
      const aVolDOiseau = Math.hypot((c % largeur) - (i % largeur), Math.floor(c / largeur) - Math.floor(i / largeur));
      const d = aVolDOiseau * Math.max(DETOUR_MIN, 1 + DETOUR_PAR_LE_RELIEF * (hauteurRelative[i] - hauteurRelative[c]));
      if (d < plusProche) plusProche = d;
    }
    distances[i] = plusProche;
  }
  const parProximite = [...plaines].sort((a, b) => distances[a] - distances[b] || a - b);
  parProximite.slice(0, nUrbain).forEach((i) => (occupation[i] = 'urbain'));
  parProximite.slice(nUrbain, nUrbain + nActivite).forEach((i) => (occupation[i] = 'activite'));
  const landes = reste.slice(reste.length - nLande);
  landes.forEach((i) => (occupation[i] = 'lande'));

  // Une étendue d'eau est plate : l'altitude zéro est celle de sa surface.
  const hauteurDeLEau = nEau === 0 ? -Infinity : hauteurRelative[reste[nEau - 1]];
  const altitudeDe = altitudeSelonLaHauteur(p, g, hauteurRelative, relief, plusBasses);
  const niveauDeLEau = nEau === 0 ? 0 : altitudeDe(hauteurDeLEau);
  const altitudeEn = (h: number) => Math.max(0, Math.round(altitudeDe(h) - niveauDeLEau));

  // Les alentours suivent les mêmes seuils que le bassin : le paysage continue sans couture.
  const seuilDeForet = nForet === 0 ? Infinity : attrait[ordreForet[nForet - 1]];
  const seuilDeLande = nLande === 0 ? Infinity : hauteurRelative[landes[0]];
  const occupationAutour = (x: number, y: number): Occupation => {
    if (attraitEn(x, y) >= seuilDeForet) return 'foret';
    const h = hauteurEn(x, y);
    if (h <= hauteurDeLEau) return 'eau';
    return h >= seuilDeLande ? 'lande' : 'agricole';
  };
  return {
    ...g,
    altitudesM: Array.from(hauteurRelative, altitudeEn),
    relief,
    occupation,
    alentours: { margeCellules: marge, pasCellules: PAS_DU_DECOR_CELLULES, occupationEn: occupationAutour, altitudeEn: (x, y) => altitudeEn(hauteurEn(x, y)) },
  };
}

// Altitude selon la hauteur du bruit. Dans chaque classe de relief, la hauteur est étirée
// pour que la pente médiane soit celle de la classe : une région de plaine a donc un relief
// doux. Au-delà des hauteurs du bassin, l'étirement des extrêmes continue.
function altitudeSelonLaHauteur(p: ParametresDuGenerateur, g: { largeur: number; pasM: number }, hauteurRelative: Float64Array, relief: Relief[], plusBasses: number[]): (h: number) => number {
  const pentes: Record<Relief, number[]> = { plaine: [], colline: [], montagne: [] };
  for (const i of plusBasses) {
    const versLEst = hauteurRelative[i + 1] - hauteurRelative[i];
    const versLeSud = hauteurRelative[i + g.largeur] - hauteurRelative[i];
    pentes[relief[i]].push(Math.hypot(versLEst, versLeSud) / g.pasM);
  }
  const metresParUnite = Object.fromEntries(
    RELIEFS_DU_BAS_VERS_LE_HAUT.map((r) => {
      const triees = pentes[r].sort((a, b) => a - b);
      const mediane = triees[Math.floor(triees.length / 2)] ?? 0;
      return [r, mediane === 0 ? 0 : PENTE_VOULUE_PCT[r] / 100 / mediane];
    }),
  ) as Record<Relief, number>;

  const etirement = etirementParRang(p, metresParUnite, plusBasses.length);
  const hauteurs = Float64Array.from(plusBasses, (i) => hauteurRelative[i]);
  const altitudes = new Float64Array(hauteurs.length);
  for (let rang = 1; rang < hauteurs.length; rang++) altitudes[rang] = altitudes[rang - 1] + (hauteurs[rang] - hauteurs[rang - 1]) * etirement(rang);
  const dernier = hauteurs.length - 1;
  return (h) => {
    if (h <= hauteurs[0]) return (h - hauteurs[0]) * etirement(0);
    if (h >= hauteurs[dernier]) return altitudes[dernier] + (h - hauteurs[dernier]) * etirement(dernier);
    let [bas, haut] = [0, dernier];
    while (haut - bas > 1) {
      const milieu = (bas + haut) >> 1;
      if (hauteurs[milieu] <= h) bas = milieu;
      else haut = milieu;
    }
    const pas = hauteurs[haut] - hauteurs[bas];
    return pas === 0 ? altitudes[bas] : altitudes[bas] + ((h - hauteurs[bas]) / pas) * (altitudes[haut] - altitudes[bas]);
  };
}

// L'étirement passe peu à peu d'une classe à la suivante : pas de cassure au pied des pentes.
function etirementParRang(p: ParametresDuGenerateur, metresParUnite: Record<Relief, number>, n: number): (rang: number) => number {
  const milieux: { rang: number; valeur: number }[] = [];
  let debut = 0;
  for (const r of RELIEFS_DU_BAS_VERS_LE_HAUT) {
    const nombre = p.partsDuRelief[r] * n;
    if (nombre > 0) milieux.push({ rang: debut + nombre / 2, valeur: metresParUnite[r] });
    debut += nombre;
  }
  return (rang) => {
    const apres = milieux.findIndex((m) => m.rang >= rang);
    if (apres === -1) return milieux[milieux.length - 1].valeur;
    if (apres === 0) return milieux[0].valeur;
    const [a, b] = [milieux[apres - 1], milieux[apres]];
    return a.valeur + ((rang - a.rang) / (b.rang - a.rang)) * (b.valeur - a.valeur);
  };
}

// Un bosquet plus petit qu'une unité de gestion minimale ne pourrait être géré par
// personne : il retourne à l'agricole. Une clairière minuscule retourne à la forêt. La
// surface boisée reste la même : les massifs avancent ou reculent d'autant sur leurs
// lisières, dans l'ordre d'attrait.
function nettoyerLesLisieres(p: ParametresDuGenerateur, g: { largeur: number; hauteur: number; pasM: number }, occupation: Grille['occupation'], ordreForet: number[], nForet: number): void {
  const exclues = new Set<number>(); // bosquets retirés : la forêt n'y revient pas
  const comblees = new Set<number>(); // clairières comblées : la forêt n'en repart pas
  const changerLesPetites = (o: Occupation, tailleMin: number, devient: Occupation, changees: Set<number>): number => {
    const { numero, tailles } = composantes(g, (i) => occupation[i] === o);
    let nombre = 0;
    numero.forEach((m, i) => {
      if (m === -1 || tailles[m] >= tailleMin) return;
      occupation[i] = devient;
      changees.add(i);
      nombre++;
    });
    return nombre;
  };
  const enLisiere = (i: number, autre: Occupation) => voisines(g, i).some((v) => occupation[v] === autre);

  for (let passe = 0; passe < PASSES_MAX; passe++) {
    const retirees = changerLesPetites('foret', cellulesPourHa(g, p.surfaceUniteHa.min), 'agricole', exclues);
    const ajoutees = changerLesPetites('agricole', cellulesPourHa(g, CLAIRIERE_MIN_HA), 'foret', comblees);
    if (retirees + ajoutees === 0) return;
    let manque = retirees - ajoutees;
    for (let r = nForet; r < ordreForet.length && manque > 0; r++) {
      const i = ordreForet[r];
      if (occupation[i] === 'foret' || exclues.has(i) || !enLisiere(i, 'foret')) continue;
      occupation[i] = 'foret';
      manque--;
    }
    for (let r = nForet - 1; r >= 0 && manque < 0; r--) {
      const i = ordreForet[r];
      if (occupation[i] !== 'foret' || comblees.has(i) || !enLisiere(i, 'agricole')) continue;
      occupation[i] = 'agricole';
      manque++;
    }
  }
}
