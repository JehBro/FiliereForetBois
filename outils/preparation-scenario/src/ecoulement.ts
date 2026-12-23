// L'eau d'abord, le relief ensuite (D-0301 point 1).
//
// 1. Des rivières sortent du paysage par plusieurs points de ses bords. Depuis ces sorties,
//    le réseau remonte vers l'amont, de nœud en nœud, jusqu'à couvrir tout le terrain : chaque
//    nœud a son aval, et les réseaux se partagent le terrain le long des lignes de crête.
// 2. Le relief se construit autour : on monte d'un nœud à son amont, avec une pente d'autant
//    plus douce que le cours d'eau reçoit d'eau. Les versants sont donc raides, les fonds de
//    vallée plats, et deux versants voisins se rejoignent à la même hauteur sur la crête.
//
// Le réseau et son relief se resserrent l'un sur l'autre en quelques passes : l'eau suit la
// plus forte pente, ce qui creuse les vallées où elle se rassemble.

import { champDeBruit, enCourbe, type Etendue } from './bruit';
import { Tas } from './tas';
import type { Tireur } from './tirage';

// Dessin seulement : aucune règle du jeu ne lit ces valeurs.
const MAILLE_CELLULES = 4; // un nœud pour 4 cellules, soit 144 m
const BORDURE = 3; // nœuds de plus autour du paysage : le lissage lit toujours ses voisins
const PASSES = 5;
const CREUSEMENT = 0.45; // la pente d'un cours d'eau baisse avec son bassin versant à cette puissance (loi de Flint)
const IRREGULARITE = 0.9; // sans elle, les vallées seraient des lignes droites
const KM_DE_BORD_PAR_RIVIERE = 30;
const RIVIERES_MIN = 3;
// Les nœuds sont sur une grille : une déformation douce fait oublier ses lignes.
const DEFORMATION = { maille: 10, ampleur: 1.6 }; // en nœuds
const DIAGONALE = Math.SQRT2;

export interface Ecoulement {
  largeur: number; // en nœuds
  hauteur: number;
  aval: Int32Array; // nœud suivant vers l'aval, -1 à une sortie
  versant: Float64Array; // nœuds dont l'eau passe par ici, lui compris
  ordre: Int32Array; // de l'aval vers l'amont
  hauteurEn(x: number, y: number): number; // en mètres au-dessus du point le plus bas ; x, y en cellules
  place(noeud: number): [number, number]; // en cellules
  noeudEn(x: number, y: number): number;
}

// `penteEn` : pente voulue sur les versants, en m par m, selon l'endroit ; `corriger` la revoit
// à chaque passe d'après le relief obtenu.
export function tracerLEcoulement(
  etendue: Etendue,
  pasM: number,
  penteEn: (x: number, y: number) => number,
  corriger: (hauteurEn: Ecoulement['hauteurEn'], penteEn: (x: number, y: number) => number) => (x: number, y: number) => number,
  tireur: Tireur,
): Ecoulement {
  const debut = -etendue.marge - BORDURE * MAILLE_CELLULES;
  const largeur = Math.ceil((etendue.largeur + 2 * etendue.marge) / MAILLE_CELLULES) + 2 * BORDURE + 1;
  const hauteur = Math.ceil((etendue.hauteur + 2 * etendue.marge) / MAILLE_CELLULES) + 2 * BORDURE + 1;
  const n = largeur * hauteur;
  const bruit = () => {
    const champ = champDeBruit({ ...etendue, marge: etendue.marge + BORDURE * MAILLE_CELLULES }, { mailleMax: DEFORMATION.maille * MAILLE_CELLULES, echelles: 1, persistance: 1, adoucir: enCourbe, mailleMinAutour: 1 }, tireur);
    return (x: number, y: number) => DEFORMATION.ampleur * (2 * champ(x, y) - 1);
  };
  const [versLEst, versLeSud] = [bruit(), bruit()];
  const enNoeuds = (x: number, y: number): [number, number] => [(x - debut) / MAILLE_CELLULES + versLEst(x, y), (y - debut) / MAILLE_CELLULES + versLeSud(x, y)];
  const placer = (noeud: number): [number, number] => {
    const [cx, cy] = [(noeud % largeur) * MAILLE_CELLULES + debut, Math.floor(noeud / largeur) * MAILLE_CELLULES + debut];
    let [x, y] = [cx, cy];
    for (let k = 0; k < 6; k++) [x, y] = [cx - versLEst(x, y) * MAILLE_CELLULES, cy - versLeSud(x, y) * MAILLE_CELLULES];
    return [x, y];
  };

  const places = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) places.set(placer(i), 2 * i);
  const sorties = sortiesDesRivieres(largeur, hauteur, (MAILLE_CELLULES * pasM) / 1000, tireur);
  const irregularite = Float64Array.from({ length: n }, () => 1 + IRREGULARITE * (2 * tireur.uniforme() - 1));
  const aval = new Int32Array(n);
  const ordre = new Int32Array(n);
  const versant = new Float64Array(n).fill(1);
  let altitude: Float64Array = new Float64Array(n);
  let pente = penteEn;
  const hauteurEn = (x: number, y: number) => lissee(altitude, largeur, hauteur, ...enNoeuds(x, y));

  for (let passe = 0; passe < PASSES; passe++) {
    const montee = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const [x, y] = [places[2 * i], places[2 * i + 1]];
      montee[i] = (pente(x, y) * irregularite[i] * MAILLE_CELLULES * pasM) / versant[i] ** CREUSEMENT;
    }
    altitude = remonter(largeur, hauteur, sorties, montee, aval, ordre);
    versant.fill(1);
    for (let r = n - 1; r >= 0; r--) if (aval[ordre[r]] >= 0) versant[aval[ordre[r]]] += versant[ordre[r]];
    if (passe < PASSES - 1) pente = corriger(hauteurEn, pente);
  }

  const place = (noeud: number): [number, number] => [places[2 * noeud], places[2 * noeud + 1]];
  const noeudEn = (x: number, y: number) => {
    const [u, v] = enNoeuds(x, y);
    return Math.min(hauteur - 1, Math.max(0, Math.round(v))) * largeur + Math.min(largeur - 1, Math.max(0, Math.round(u)));
  };
  return { largeur, hauteur, aval, versant, ordre, hauteurEn, place, noeudEn };
}

// Des sorties au bord du paysage, assez écartées les unes des autres.
function sortiesDesRivieres(largeur: number, hauteur: number, mailleKm: number, tireur: Tireur): number[] {
  const tour = 2 * (largeur + hauteur) - 4;
  const nombre = Math.max(RIVIERES_MIN, Math.round((tour * mailleKm) / KM_DE_BORD_PAR_RIVIERE));
  const depart = tireur.uniforme();
  return Array.from({ length: nombre }, (_, k) => {
    const rang = Math.floor(((depart + (k + 0.6 * tireur.uniforme()) / nombre) % 1) * tour);
    if (rang < largeur) return rang;
    if (rang < largeur + hauteur - 1) return (rang - largeur + 1) * largeur + largeur - 1;
    if (rang < 2 * largeur + hauteur - 2) return (hauteur - 1) * largeur + (rang - largeur - hauteur + 1);
    return (rang - 2 * largeur - hauteur + 3) * largeur;
  });
}

// Remonte depuis les sorties, toujours par le nœud le plus bas : chaque nœud coule vers le
// voisin d'où l'on est arrivé. Remplit `aval` et `ordre`, et rend les altitudes.
function remonter(largeur: number, hauteur: number, sorties: number[], montee: Float64Array, aval: Int32Array, ordre: Int32Array): Float64Array {
  const altitude = new Float64Array(largeur * hauteur).fill(Infinity);
  const fini = new Uint8Array(altitude.length);
  const tas = new Tas();
  for (const s of sorties) {
    altitude[s] = 0;
    aval[s] = -1;
    tas.ajouter(0, s);
  }
  let rang = 0;
  for (let i = tas.retirer(); i !== null; i = tas.retirer()) {
    if (fini[i] === 1) continue;
    fini[i] = 1;
    ordre[rang++] = i;
    const [cx, cy] = [i % largeur, Math.floor(i / largeur)];
    for (let y = Math.max(0, cy - 1); y <= Math.min(hauteur - 1, cy + 1); y++) {
      for (let x = Math.max(0, cx - 1); x <= Math.min(largeur - 1, cx + 1); x++) {
        const v = y * largeur + x;
        if (fini[v] === 1) continue;
        const a = altitude[i] + montee[v] * (x !== cx && y !== cy ? DIAGONALE : 1);
        if (a >= altitude[v]) continue;
        altitude[v] = a;
        aval[v] = i;
        tas.ajouter(a, v);
      }
    }
  }
  return altitude;
}

// Surface lisse qui passe près des altitudes des nœuds (B-spline cubique).
function lissee(altitude: Float64Array, largeur: number, hauteur: number, u: number, v: number): number {
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [pu, pv] = [poids(u - i), poids(v - j)];
  let total = 0;
  for (let b = 0; b < 4; b++) {
    const y = Math.min(hauteur - 1, Math.max(0, j + b - 1)) * largeur;
    for (let a = 0; a < 4; a++) total += pu[a] * pv[b] * altitude[y + Math.min(largeur - 1, Math.max(0, i + a - 1))];
  }
  return total;
}

function poids(t: number): [number, number, number, number] {
  const r = 1 - t;
  return [(r * r * r) / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * r * r * r - 6 * r * r + 4) / 6, (t * t * t) / 6];
}
