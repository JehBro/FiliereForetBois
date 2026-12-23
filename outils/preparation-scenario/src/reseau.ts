// Réseau du bassin (D-0190, D-0197 C5, C8 ; ARCHITECTURE §8.8, §8.9).
//
// - Routes publiques : un arbre couvrant de longueur minimale entre les pôles (villes et
//   usines), chaque liaison suivant la grille (longueur de Manhattan).
// - Places de dépôt : une pour `haDeForetParPlaceDeDepot` hectares de chaque massif,
//   réparties dans le massif ; chacune rejoint le pôle le plus proche par une route
//   forestière.
// - Routes forestières et pistes : la densité de D-0197 C5 se règle par relief ; ce que
//   les liaisons n'atteignent pas est complété par des antennes en cul-de-sac depuis
//   les places de dépôt, comme les dessertes réelles.
// Toutes les longueurs sont des mètres entiers.

import { coordonnees, M2_PAR_HA, surfaceCelluleM2, type Grille, type Relief } from './grille';
import type { Foncier } from './foncier';
import type { ParametresDuGenerateur } from './parametres';
import type { Tireur } from './tirage';

const RELIEFS: Relief[] = ['plaine', 'colline', 'montagne'];

export type SorteDeTroncon = 'route_publique' | 'route_forestiere' | 'piste';

export interface Noeud {
  id: string;
  cellule: number;
  x: number;
  y: number;
}

export interface TronconGenere {
  id: string;
  de: string;
  a: string;
  sorte: SorteDeTroncon;
  relief: Relief;
  longueurM: number;
}

export interface Reseau {
  noeuds: Noeud[];
  troncons: TronconGenere[];
  placesDeDepot: string[];
  usines: string[];
  villes: string[];
}

function distanceM(g: Grille, a: number, b: number): number {
  const pa = coordonnees(g, a);
  const pb = coordonnees(g, b);
  return (Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y)) * g.pasM;
}

// Centre de chaque paquet de cellules d'une occupation donnée : la cellule du paquet la
// plus proche de son barycentre.
function centresDesPaquets(g: Grille, occupation: 'urbain' | 'activite'): number[] {
  const vues = new Set<number>();
  const centres: number[] = [];
  for (let depart = 0; depart < g.occupation.length; depart++) {
    if (g.occupation[depart] !== occupation || vues.has(depart)) continue;
    const paquet: number[] = [];
    const file = [depart];
    vues.add(depart);
    for (let t = 0; t < file.length; t++) {
      const i = file[t];
      paquet.push(i);
      const { x, y } = coordonnees(g, i);
      for (const [vx, vy] of [[x, y - 1], [x - 1, y], [x + 1, y], [x, y + 1]]) {
        if (vx < 0 || vy < 0 || vx >= g.largeur || vy >= g.hauteur) continue;
        const v = vy * g.largeur + vx;
        if (g.occupation[v] === occupation && !vues.has(v)) {
          vues.add(v);
          file.push(v);
        }
      }
    }
    const mx = paquet.reduce((s, i) => s + coordonnees(g, i).x, 0) / paquet.length;
    const my = paquet.reduce((s, i) => s + coordonnees(g, i).y, 0) / paquet.length;
    const centre = paquet.reduce((m, i) => {
      const d = (c: number) => Math.abs(coordonnees(g, c).x - mx) + Math.abs(coordonnees(g, c).y - my);
      return d(i) < d(m) ? i : m;
    });
    centres.push(centre);
  }
  return centres;
}

// Arbre couvrant de longueur minimale (Prim), départage par indice : même arbre partout.
function arbreCouvrant(g: Grille, cellules: number[]): [number, number][] {
  const aretes: [number, number][] = [];
  const dansLArbre = cellules.map(() => false);
  const distance = cellules.map(() => Infinity);
  const voisin = cellules.map(() => 0);
  let dernier = 0;
  dansLArbre[0] = true;
  for (let pose = 1; pose < cellules.length; pose++) {
    let suivant = -1;
    for (let b = 0; b < cellules.length; b++) {
      if (dansLArbre[b]) continue;
      const d = distanceM(g, cellules[dernier], cellules[b]);
      if (d < distance[b]) {
        distance[b] = d;
        voisin[b] = dernier;
      }
      if (suivant === -1 || distance[b] < distance[suivant]) suivant = b;
    }
    dansLArbre[suivant] = true;
    aretes.push([voisin[suivant], suivant]);
    dernier = suivant;
  }
  return aretes;
}

// Range les cellules d'un massif par carreaux d'environ une place de dépôt, en serpentin :
// des pas réguliers dans cet ordre répartissent les places sur tout le massif.
function parCarreaux(g: Grille, cellules: number[], cote: number): number[] {
  const rang = (i: number) => {
    const { x, y } = coordonnees(g, i);
    const cy = Math.floor(y / cote);
    const cx = Math.floor(x / cote);
    const colonnes = Math.ceil(g.largeur / cote);
    return cy * colonnes + (cy % 2 === 0 ? cx : colonnes - 1 - cx);
  };
  const rangs = new Map(cellules.map((i) => [i, rang(i)]));
  return [...cellules].sort((a, b) => rangs.get(a)! - rangs.get(b)! || a - b);
}

export function genererReseau(g: Grille, foncier: Foncier, p: ParametresDuGenerateur, tireur: Tireur): Reseau {
  const noeuds: Noeud[] = [];
  const troncons: TronconGenere[] = [];
  const ajouterNoeud = (prefixe: string, cellule: number): Noeud => {
    const { x, y } = coordonnees(g, cellule);
    const demiPas = Math.floor(g.pasM / 2);
    const noeud = { id: `${prefixe}-${noeuds.length}`, cellule, x: x * g.pasM + demiPas, y: y * g.pasM + demiPas };
    noeuds.push(noeud);
    return noeud;
  };
  const relier = (a: Noeud, b: Noeud, sorte: SorteDeTroncon, relief: Relief) => {
    troncons.push({ id: `t-${troncons.length}`, de: a.id, a: b.id, sorte, relief, longueurM: Math.max(g.pasM, distanceM(g, a.cellule, b.cellule)) });
  };

  // Pôles : villes, puis usines en zone d'activité (D-0197 C8).
  const villes = centresDesPaquets(g, 'urbain').map((c) => ajouterNoeud('ville', c));
  const sitesDActivite = centresDesPaquets(g, 'activite');
  const usines = Array.from({ length: p.nombreDUsines }, (_, k) => ajouterNoeud('usine', sitesDActivite[k % Math.max(1, sitesDActivite.length)] ?? villes[0].cellule));
  const poles = [...villes, ...usines];
  for (const [a, b] of arbreCouvrant(g, poles.map((n) => n.cellule))) relier(poles[a], poles[b], 'route_publique', g.relief[poles[b].cellule]);

  // Places de dépôt, réparties dans chaque massif par pas réguliers, carreau par carreau.
  // Un massif trop petit pour une place à lui est desservi par la place la
  // plus proche d'un autre massif (le noyau choisit la place de débardage, D-0192).
  // Dans un massif, les places sont reliées entre elles par des routes forestières
  // (arbre couvrant) ; le massif rejoint le réseau public par une route publique, depuis
  // sa place la plus proche du réseau.
  const cellulesParMassif = new Map<number, number[]>();
  foncier.massif.forEach((m, i) => {
    if (m < 0) return;
    const liste = cellulesParMassif.get(m);
    if (liste === undefined) cellulesParMassif.set(m, [i]);
    else liste.push(i);
  });
  const haParCellule = surfaceCelluleM2(g) / M2_PAR_HA;
  const coteDUnCarreau = Math.max(1, Math.round(Math.sqrt(p.haDeForetParPlaceDeDepot / haParCellule)));
  const places: Noeud[] = [];
  const publics: Noeud[] = [...poles];
  for (const [, cellules] of [...cellulesParMassif.entries()].sort((a, b) => a[0] - b[0])) {
    const nombre = Math.round((cellules.length * haParCellule) / p.haDeForetParPlaceDeDepot);
    if (nombre === 0) continue;
    const pas = cellules.length / nombre;
    const rangees = parCarreaux(g, cellules, coteDUnCarreau);
    const placesDuMassif = Array.from({ length: nombre }, (_, k) => ajouterNoeud('depot', rangees[Math.floor((k + 0.5) * pas)]));
    places.push(...placesDuMassif);
    for (const [a, b] of arbreCouvrant(g, placesDuMassif.map((pl) => pl.cellule))) {
      relier(placesDuMassif[a], placesDuMassif[b], 'route_forestiere', g.relief[placesDuMassif[b].cellule]);
    }
    let meilleure: [Noeud, Noeud, number] | null = null;
    for (const pl of placesDuMassif) {
      for (const pu of publics) {
        const d = distanceM(g, pl.cellule, pu.cellule);
        if (meilleure === null || d < meilleure[2]) meilleure = [pl, pu, d];
      }
    }
    relier(meilleure![0], meilleure![1], 'route_publique', g.relief[meilleure![0].cellule]);
    publics.push(meilleure![0]);
  }

  // Compléter chaque relief jusqu'à la densité visée : une antenne part de la place la
  // plus proche d'une cellule de forêt tirée au hasard dans ce relief.
  for (const r of RELIEFS) {
    const placesDuRelief = places.filter((pl) => g.relief[pl.cellule] === r);
    const cellules: number[] = [];
    g.occupation.forEach((o, i) => {
      if (o === 'foret' && g.relief[i] === r) cellules.push(i);
    });
    if (placesDuRelief.length === 0 || cellules.length === 0) continue;
    const placeLaPlusProche = (cellule: number) =>
      placesDuRelief.reduce((m, pl) => (distanceM(g, pl.cellule, cellule) < distanceM(g, m.cellule, cellule) ? pl : m));
    for (const [sorte, densite] of [
      ['route_forestiere', p.routesForestieresMHa[r]],
      ['piste', p.pistesMHa[r]],
    ] as [SorteDeTroncon, number][]) {
      let manque = densite * cellules.length * haParCellule;
      for (const t of troncons) if (t.sorte === sorte && t.relief === r) manque -= t.longueurM;
      while (manque > 0) {
        const bout = ajouterNoeud(sorte === 'piste' ? 'piste' : 'antenne', tireur.choisir(cellules));
        const depart = placeLaPlusProche(bout.cellule);
        // La dernière antenne s'arrête à la longueur qui manque : elle ne va pas jusqu'au bout tiré.
        const longueurM = Math.max(g.pasM, Math.min(Math.round(manque), distanceM(g, depart.cellule, bout.cellule)));
        troncons.push({ id: `t-${troncons.length}`, de: depart.id, a: bout.id, sorte, relief: r, longueurM });
        manque -= longueurM;
      }
    }
  }

  return { noeuds, troncons, placesDeDepot: places.map((pl) => pl.id), usines: usines.map((u) => u.id), villes: villes.map((v) => v.id) };
}
