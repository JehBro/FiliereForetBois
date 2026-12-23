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
const ALTITUDE_MAX_M = 1500; // affichage seulement : les règles lisent la classe de relief, pas l'altitude
const RELIEFS_DU_BAS_VERS_LE_HAUT: Relief[] = ['plaine', 'colline', 'montagne'];

// Bruit de valeur : une valeur tirée à chaque nœud d'une maille, interpolée entre nœuds.
function bruit(largeur: number, hauteur: number, maille: number, tireur: Tireur): number[] {
  const nx = Math.ceil(largeur / maille) + 1;
  const ny = Math.ceil(hauteur / maille) + 1;
  const noeuds: number[] = [];
  for (let k = 0; k < nx * ny; k++) noeuds.push(tireur.uniforme());
  const valeurs: number[] = [];
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      const gx = Math.floor(x / maille);
      const gy = Math.floor(y / maille);
      const fx = (x % maille) / maille;
      const fy = (y % maille) / maille;
      const n = (i: number, j: number) => noeuds[(gy + j) * nx + gx + i];
      const haut = n(0, 0) * (1 - fx) + n(1, 0) * fx;
      const bas = n(0, 1) * (1 - fx) + n(1, 1) * fx;
      valeurs.push(haut * (1 - fy) + bas * fy);
    }
  }
  return valeurs;
}

function bruitMultiEchelle(largeur: number, hauteur: number, mailleMax: number, nombreDEchelles: number, persistance: number, tireur: Tireur): number[] {
  const total = new Array<number>(largeur * hauteur).fill(0);
  let poids = 1;
  for (let echelle = 0; echelle < nombreDEchelles; echelle++) {
    const maille = Math.max(1, Math.round(mailleMax / 2 ** echelle));
    const b = bruit(largeur, hauteur, maille, tireur);
    for (let i = 0; i < total.length; i++) total[i] += poids * b[i];
    poids *= persistance;
  }
  return total;
}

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
  const hauteurRelative = bruitMultiEchelle(largeur, hauteur, p.mailleReliefM / p.pasM, ECHELLES_DU_RELIEF, PERSISTANCE_DU_RELIEF, tireur);
  const plusBasses = ordreDecroissant(hauteurRelative.map((h) => -h));

  const relief = new Array<Relief>(n).fill('plaine');
  poserParRang(plusBasses, RELIEFS_DU_BAS_VERS_LE_HAUT.map((r) => [r, p.partsDuRelief[r]]), relief);
  const altitudesM = new Array<number>(n).fill(0);
  plusBasses.forEach((i, rang) => (altitudesM[i] = Math.round((rang / n) * ALTITUDE_MAX_M)));

  // La forêt prend les cellules au meilleur attrait : relief marqué, plus un bruit qui
  // la regroupe en massifs. Les autres occupations se partagent le reste.
  const mailleDeForet = p.bruitDeForet.mailleM / p.pasM;
  const echellesDeForet = Math.max(1, Math.floor(Math.log2(mailleDeForet)) + 1);
  const bruitDeForet = bruitMultiEchelle(largeur, hauteur, mailleDeForet, echellesDeForet, p.bruitDeForet.persistance, tireur);
  const attrait = bruitDeForet.map((b, i) => b + p.attraitDeLaForetSelonLeRelief[relief[i]]);
  const occupation = new Array<Occupation>(n).fill('agricole');
  const ordreForet = ordreDecroissant(attrait);
  const nForet = Math.round(p.partsDesOccupations.foret * n);
  for (let r = 0; r < nForet; r++) occupation[ordreForet[r]] = 'foret';
  retirerLesBosquets(p, occupation, ordreForet, nForet);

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
  // Villes et zones d'activité : en paquets autour de centres tirés en plaine.
  const centres = Array.from({ length: Math.max(1, p.nombreDeVilles) }, () => tireur.choisir(plaines.slice(0, Math.max(1, Math.floor(plaines.length / 2)))));
  const distances = new Float64Array(n);
  for (const i of plaines) {
    let plusProche = Infinity;
    for (const c of centres) {
      const d = Math.abs((c % largeur) - (i % largeur)) + Math.abs(Math.floor(c / largeur) - Math.floor(i / largeur));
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


// Un bosquet plus petit qu'une unité de gestion minimale ne pourrait être géré par
// personne : il retourne à l'agricole, et la forêt regagne la même surface en
// prolongeant les massifs existants, dans l'ordre d'attrait.
function retirerLesBosquets(p: ParametresDuGenerateur, occupation: Occupation[], ordreForet: number[], nForet: number): void {
  const g = { largeur: p.largeurCellules, hauteur: p.hauteurCellules, pasM: p.pasM };
  const tailleMin = cellulesPourHa(g, p.surfaceUniteHa.min);
  const exclues = new Set<number>();
  for (let passe = 0; passe < PASSES_MAX; passe++) {
    const { numero, tailles } = composantes(g, (i) => occupation[i] === 'foret');
    let retirees = 0;
    numero.forEach((m, i) => {
      if (m !== -1 && tailles[m] < tailleMin) {
        occupation[i] = 'agricole';
        exclues.add(i);
        retirees++;
      }
    });
    if (retirees === 0) return;
    let aAjouter = retirees;
    for (let r = nForet; r < ordreForet.length && aAjouter > 0; r++) {
      const i = ordreForet[r];
      if (occupation[i] === 'foret' || exclues.has(i)) continue;
      if (!voisines(g, i).some((v) => occupation[v] === 'foret')) continue;
      occupation[i] = 'foret';
      aAjouter--;
    }
  }
}
