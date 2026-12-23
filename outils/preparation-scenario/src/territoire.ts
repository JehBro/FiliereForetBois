// Relief et occupation du sol (D-0190, D-0197 C1, C2, C4, C7).
//
// Le relief est un bruit à graine lissé sur plusieurs échelles. Les classes de relief
// et les occupations sont posées par rang, pour tomber exactement sur les parts
// demandées (à une cellule près) : le banc B5 ne rejette alors un bassin que pour ce
// qui dépend vraiment du tirage.

import { cellulesPourHa, composantes, ordreDecroissant, voisines, type Grille, type Occupation, type Relief } from './grille';
import type { ParametresDuGenerateur } from './parametres';
import type { Tireur } from './tirage';

const PASSES_MAX = 10; // technique : quelques passes suffisent à ne plus laisser de bosquet
// Chaque échelle du bruit a une maille deux fois plus fine que la précédente. Le relief
// s'arrête à trois ; la forêt descend jusqu'à la cellule, pour faire aussi les petits bois.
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
const RELIEFS_DU_BAS_VERS_LE_HAUT: Relief[] = ['plaine', 'colline', 'montagne'];

// Bruit de valeur : une valeur tirée à chaque nœud d'une maille, interpolée entre nœuds.
// `adoucir` courbe l'interpolation : le relief n'a alors ni pli ni facette.
function bruit(largeur: number, hauteur: number, maille: number, adoucir: (t: number) => number, tireur: Tireur): number[] {
  const nx = Math.ceil(largeur / maille) + 1;
  const ny = Math.ceil(hauteur / maille) + 1;
  const noeuds: number[] = [];
  for (let k = 0; k < nx * ny; k++) noeuds.push(tireur.uniforme());
  const valeurs: number[] = [];
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      const gx = Math.floor(x / maille);
      const gy = Math.floor(y / maille);
      const fx = adoucir((x % maille) / maille);
      const fy = adoucir((y % maille) / maille);
      const n = (i: number, j: number) => noeuds[(gy + j) * nx + gx + i];
      const haut = n(0, 0) * (1 - fx) + n(1, 0) * fx;
      const bas = n(0, 1) * (1 - fx) + n(1, 1) * fx;
      valeurs.push(haut * (1 - fy) + bas * fy);
    }
  }
  return valeurs;
}

function bruitMultiEchelle(largeur: number, hauteur: number, mailleMax: number, nombreDEchelles: number, persistance: number, adoucir: (t: number) => number, tireur: Tireur): number[] {
  const total = new Array<number>(largeur * hauteur).fill(0);
  let poids = 1;
  for (let echelle = 0; echelle < nombreDEchelles; echelle++) {
    const maille = Math.max(1, Math.round(mailleMax / 2 ** echelle));
    const b = bruit(largeur, hauteur, maille, adoucir, tireur);
    for (let i = 0; i < total.length; i++) total[i] += poids * b[i];
    poids *= persistance;
  }
  return total;
}

const enLigneDroite = (t: number) => t;
const enCourbe = (t: number) => t * t * (3 - 2 * t);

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
  const { largeurCellules: largeur, hauteurCellules: hauteur } = p;
  const n = largeur * hauteur;
  const hauteurRelative = bruitMultiEchelle(largeur, hauteur, p.mailleReliefM / p.pasM, ECHELLES_DU_RELIEF, PERSISTANCE_DU_RELIEF, enCourbe, tireur);
  const plusBasses = ordreDecroissant(hauteurRelative.map((h) => -h));

  const relief = new Array<Relief>(n).fill('plaine');
  poserParRang(plusBasses, RELIEFS_DU_BAS_VERS_LE_HAUT.map((r) => [r, p.partsDuRelief[r]]), relief);

  // La forêt prend les cellules au meilleur attrait : relief marqué, plus un bruit qui
  // la regroupe en massifs. Les autres occupations se partagent le reste.
  const mailleDeForet = p.bruitDeForet.mailleM / p.pasM;
  const echellesDeForet = Math.max(1, Math.floor(Math.log2(mailleDeForet)) + 1);
  const bruitDeForet = bruitMultiEchelle(largeur, hauteur, mailleDeForet, echellesDeForet, p.bruitDeForet.persistance, enLigneDroite, tireur);
  const attrait = bruitDeForet.map((b, i) => b + p.attraitDeLaForetSelonLeRelief[relief[i]]);
  const occupation = new Array<Occupation>(n).fill('agricole');
  const ordreForet = ordreDecroissant(attrait);
  const nForet = Math.round(p.partsDesOccupations.foret * n);
  for (let r = 0; r < nForet; r++) occupation[ordreForet[r]] = 'foret';
  nettoyerLesLisieres(p, occupation, ordreForet, nForet);

  // Hors forêt : l'eau au plus bas, puis villes et zones d'activité en plaine, landes
  // au plus haut, l'agricole entre les deux. Parts rapportées au reste.
  const reste = plusBasses.filter((i) => occupation[i] !== 'foret');
  const nombre = (o: Occupation) => Math.round(p.partsDesOccupations[o] * n);
  const nEau = nombre('eau');
  const nUrbain = nombre('urbain');
  const nActivite = nombre('activite');
  const nLande = nombre('lande');
  reste.slice(0, nEau).forEach((i) => (occupation[i] = 'eau'));
  // Une étendue d'eau est plate : l'altitude zéro est celle de sa surface.
  const altitudesBrutes = altitudes(p, hauteurRelative, relief, plusBasses);
  const niveauDeLEau = nEau === 0 ? 0 : altitudesBrutes[reste[nEau - 1]];
  const altitudesM = altitudesBrutes.map((a) => Math.max(0, a - niveauDeLEau));
  const plaines = reste.slice(nEau, reste.length - nLande);
  // Villes et zones d'activité : en paquets autour de centres tirés en plaine, qui
  // s'étalent dans les fonds et contournent les hauteurs.
  const centres = Array.from({ length: Math.max(1, p.nombreDeVilles) }, () => tireur.choisir(plaines.slice(0, Math.max(1, Math.floor(plaines.length / 2)))));
  const distances = new Float64Array(n);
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
  reste.slice(reste.length - nLande).forEach((i) => (occupation[i] = 'lande'));

  return { largeur, hauteur, pasM: p.pasM, altitudesM, relief, occupation };
}

// Altitude de chaque cellule, à partir de zéro au plus bas. Dans chaque classe, la hauteur du
// bruit est étirée pour que la pente médiane soit celle de la classe : une région de plaine
// a donc un relief doux.
function altitudes(p: ParametresDuGenerateur, hauteurRelative: number[], relief: Relief[], plusBasses: number[]): number[] {
  const { largeurCellules: largeur, hauteurCellules: hauteur } = p;
  const pentes: Record<Relief, number[]> = { plaine: [], colline: [], montagne: [] };
  for (let y = 0; y + 1 < hauteur; y++) {
    for (let x = 0; x + 1 < largeur; x++) {
      const i = y * largeur + x;
      const versLEst = hauteurRelative[i + 1] - hauteurRelative[i];
      const versLeSud = hauteurRelative[i + largeur] - hauteurRelative[i];
      pentes[relief[i]].push(Math.hypot(versLEst, versLeSud) / p.pasM);
    }
  }
  const metresParUnite = Object.fromEntries(
    RELIEFS_DU_BAS_VERS_LE_HAUT.map((r) => {
      const triees = pentes[r].sort((a, b) => a - b);
      const mediane = triees[Math.floor(triees.length / 2)] ?? 0;
      return [r, mediane === 0 ? 0 : PENTE_VOULUE_PCT[r] / 100 / mediane];
    }),
  ) as Record<Relief, number>;

  const altitudesM = new Array<number>(hauteurRelative.length).fill(0);
  let altitude = 0;
  const etirement = etirementParRang(p, metresParUnite, plusBasses.length);
  plusBasses.forEach((i, rang) => {
    if (rang > 0) altitude += (hauteurRelative[i] - hauteurRelative[plusBasses[rang - 1]]) * etirement(rang);
    altitudesM[i] = Math.round(altitude);
  });
  return altitudesM;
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
function nettoyerLesLisieres(p: ParametresDuGenerateur, occupation: Occupation[], ordreForet: number[], nForet: number): void {
  const g = { largeur: p.largeurCellules, hauteur: p.hauteurCellules, pasM: p.pasM };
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
