// Propriétés fictives et unités de gestion sur le vrai cadastre d'un territoire (U-0165,
// D-0229 C1) : une propriété est un ensemble de parcelles entières et voisines, selon les
// parts et les surfaces de D-0188 et D-0197. Aucun propriétaire réel n'est connu.

import { tirerSurfaceDePropriete } from '../../../noyau/src/preparation/calage';
import { classerParSurface, formerLesUnites, morceauxDe, reliefMajoritaire, type Foncier, type Parcelle, type Propriete, type Unite } from './foncier';
import { AUCUN, cellulesPourHa, composantes, M2_PAR_HA, surfaceCelluleM2, type Grille } from './grille';
import type { Archetype, ParametresDuGenerateur, StatutForet } from './parametres';
import type { Tireur } from './tirage';

// Une vraie parcelle ne se coupe pas : posées en dernier, les petites propriétés ne trouveraient
// plus que des parcelles plus grandes qu'elles.
const DES_PLUS_PETITES_PROPRIETES_AUX_PLUS_GRANDES: Archetype[] = ['A1', 'A2', 'A3', 'A4'];
// Technique : essais pour trouver une première parcelle qui tienne dans la surface tirée.
const ESSAIS_DE_DEPART = 20;

// `numeros` : parcelle de chaque cellule du cadastre, 0 hors forêt.
export function foncierDuCadastre(g: Grille, numeros: Int32Array, p: ParametresDuGenerateur, tireur: Tireur): Foncier {
  const finesse = g.pasM / p.pasCadastreM;
  const gc = { largeur: g.largeur * finesse, hauteur: g.hauteur * finesse, pasM: p.pasCadastreM };
  const { cellules, voisines } = lireLeCadastre(gc, numeros);
  const surface = (parcelles: number[]) => parcelles.reduce((s, pa) => s + cellules[pa].length, 0);
  const proprieteDe = new Int32Array(cellules.length).fill(AUCUN);
  const proprietes: Propriete[] = [];
  const reserve = cellules.map((_, pa) => pa);

  // Une parcelle libre tirée au hasard, qui tient dans la surface demandée si possible.
  function tirerUneParcelleLibre(taille: number): number | null {
    let plusPetite: number | null = null;
    for (let essai = 0; essai < ESSAIS_DE_DEPART && reserve.length > 0; ) {
      const k = tireur.entier(0, reserve.length - 1);
      const pa = reserve[k];
      if (proprieteDe[pa] !== AUCUN) {
        reserve[k] = reserve[reserve.length - 1];
        reserve.pop();
        continue;
      }
      if (cellules[pa].length <= taille) return pa;
      if (plusPetite === null || cellules[pa].length < cellules[plusPetite].length) plusPetite = pa;
      essai++;
    }
    return plusPetite;
  }

  // Un morceau : la parcelle de départ, puis ses voisines libres tant qu'elles tiennent.
  function poserUnMorceau(pr: Propriete, taille: number): number {
    const depart = tirerUneParcelleLibre(taille);
    if (depart === null) return 0;
    let pose = 0;
    const file = [depart];
    const vues = new Set(file);
    for (const pa of file) {
      if (proprieteDe[pa] !== AUCUN || (pose > 0 && pose + cellules[pa].length > taille)) continue;
      proprieteDe[pa] = pr.id;
      pose += cellules[pa].length;
      for (const v of voisines[pa]) {
        if (vues.has(v)) continue;
        vues.add(v);
        file.push(v);
      }
    }
    return pose;
  }

  function poserUnePropriete(statut: StatutForet, archetype: Archetype | null, morceaux: number[]): number {
    const pr: Propriete = { id: proprietes.length, statut, archetype, cellules: [] };
    const voulue = morceaux.reduce((s, taille) => s + taille, 0);
    let pose = 0;
    for (const taille of morceaux) if (pose < voulue) pose += poserUnMorceau(pr, Math.min(taille, voulue - pose));
    // D-0371 P5 : une forêt publique arrêtée au bord de son massif se complète dans un autre, tant
    // qu'il y manque de quoi faire une unité.
    while (archetype === null && voulue - pose > cellulesPourHa(gc, p.surfaceUniteHa.min)) {
      const dePlus = poserUnMorceau(pr, voulue - pose);
      if (dePlus === 0) break;
      pose += dePlus;
    }
    if (pose > 0) proprietes.push(pr);
    return pose;
  }

  // Forêt publique : la domaniale en grands blocs, une forêt communale par ville.
  const total = numeros.reduce((n, numero) => n + (numero > 0 ? 1 : 0), 0);
  for (const [statut, nombreDeForets] of [['domaniale', 1], ['communale', Math.max(1, p.nombreDeVilles)]] as ['domaniale' | 'communale', number][]) {
    const taille = (p.partsPubliques[statut] * total) / nombreDeForets;
    for (let k = 0; k < nombreDeForets; k++) poserUnePropriete(statut, null, [taille]);
  }
  // Forêt privée : chaque archétype reçoit sa part de la surface, le dernier tout ce qui reste.
  const privee = surface([...proprieteDe.keys()].filter((pa) => proprieteDe[pa] === AUCUN));
  DES_PLUS_PETITES_PROPRIETES_AUX_PLUS_GRANDES.forEach((archetype, rang) => {
    const dernier = rang === DES_PLUS_PETITES_PROPRIETES_AUX_PLUS_GRANDES.length - 1;
    let manque = dernier ? Infinity : p.partsDesArchetypes[archetype] * privee;
    while (manque > 0) {
      const { min, max } = p.surfaceDesProprietesHa[archetype];
      const surfaceHa = tirerSurfaceDePropriete(min, max, tireur.uniforme());
      const taille = Math.min(manque, cellulesPourHa(gc, surfaceHa));
      const pose = poserUnePropriete('privee_sans_psg', archetype, morceauxDe(archetype, surfaceHa, tireur).map((part) => part * taille));
      if (pose === 0) break;
      manque -= pose;
    }
  });
  fondreLesMiettes(cellules, voisines, proprieteDe, cellulesPourHa(gc, p.surfaceUniteHa.min));

  const parcellesDe: number[][] = proprietes.map(() => []);
  proprieteDe.forEach((pr, pa) => parcellesDe[pr].push(pa));
  const gardees = proprietes.filter((pr) => parcellesDe[pr.id].length > 0);
  classerParSurface(p, gardees, (pr) => (surface(parcellesDe[pr.id]) * surfaceCelluleM2(gc)) / M2_PAR_HA);

  const parcelles: Parcelle[] = [];
  const unites: Unite[] = [];
  gardees.forEach((pr, id) => {
    const siennes = parcellesDe[pr.id];
    pr.id = id;
    const rang = new Map(siennes.map((pa, k) => [pa, k]));
    const cadastre = { cellules: siennes.map((pa) => cellules[pa]), voisines: siennes.map((pa) => voisines[pa].flatMap((v) => rang.get(v) ?? [])) };
    formerLesUnites(gc, p, pr, cadastre, () => 0, tireur, parcelles, unites);
  });
  for (const u of unites) {
    u.relief = reliefMajoritaire(g, finesse, u.parcelles.map((pa) => parcelles[pa]));
    u.type = tireur.selonLesPoids(Object.entries(p.partsDesTypesSelonLeRelief[u.relief]));
  }

  // Sur la grille du territoire, une cellule va à la propriété qui en tient le milieu.
  const proprieteDeLaCellule = new Array<number>(g.largeur * g.hauteur).fill(AUCUN);
  const milieu = Math.floor(finesse / 2);
  for (const pa of parcelles) {
    for (const fine of pa.cellules) {
      const [x, y] = [fine % gc.largeur, Math.floor(fine / gc.largeur)];
      if (x % finesse !== milieu || y % finesse !== milieu) continue;
      const cellule = Math.floor(y / finesse) * g.largeur + Math.floor(x / finesse);
      proprieteDeLaCellule[cellule] = pa.propriete;
      gardees[pa.propriete].cellules.push(cellule);
    }
  }
  return { massif: composantes(g, (i) => g.occupation[i] === 'foret').numero, proprietes: gardees, parcelles, unites, proprieteDeLaCellule, grilleDuCadastre: gc };
}

function lireLeCadastre(gc: { largeur: number; hauteur: number }, numeros: Int32Array): { cellules: number[][]; voisines: number[][] } {
  const cellules: number[][] = [];
  const autour: Set<number>[] = [];
  numeros.forEach((numero, i) => {
    if (numero === 0) return;
    (cellules[numero - 1] ??= []).push(i);
    autour[numero - 1] ??= new Set();
    for (const v of [i % gc.largeur === 0 ? 0 : numeros[i - 1], i < gc.largeur ? 0 : numeros[i - gc.largeur]]) {
      if (v === 0 || v === numero) continue;
      autour[numero - 1].add(v - 1);
      autour[v - 1].add(numero - 1);
    }
  });
  return { cellules, voisines: autour.map((v) => [...v].sort((a, b) => a - b)) };
}

// Un morceau de propriété plus petit qu'une unité ne peut pas être géré seul : il rejoint la
// plus petite parcelle voisine d'une autre propriété. Un bois isolé garde son propriétaire.
function fondreLesMiettes(cellules: number[][], voisines: number[][], proprieteDe: Int32Array, tailleMin: number): void {
  const vues = new Uint8Array(cellules.length);
  for (let depart = 0; depart < cellules.length; depart++) {
    if (vues[depart] === 1) continue;
    const pr = proprieteDe[depart];
    const morceau = [depart];
    const dehors = new Set<number>();
    vues[depart] = 1;
    let taille = 0;
    for (const pa of morceau) {
      taille += cellules[pa].length;
      for (const v of voisines[pa]) {
        if (proprieteDe[v] !== pr) dehors.add(v);
        else if (vues[v] === 0) {
          vues[v] = 1;
          morceau.push(v);
        }
      }
    }
    if (taille >= tailleMin || dehors.size === 0) continue;
    const hote = [...dehors].reduce((petite, v) => (cellules[v].length < cellules[petite].length ? v : petite));
    for (const pa of morceau) proprieteDe[pa] = proprieteDe[hote];
  }
}
