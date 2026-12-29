// Réseau d'un territoire réel, tiré de la BD TOPO (U-0165, D-0196) : routes revêtues,
// routes empierrées et chemins deviennent routes publiques, routes forestières et pistes.
// Les places de dépôt et les usines sont fictives, posées comme dans un bassin généré.

import type { Ligne } from './lignes';
import type { Grille } from './grille';
import type { ParametresDuGenerateur } from './parametres';
import { assembler, polesDuBassin, Trace, type Reseau, type SorteDeTroncon } from './reseau';

export interface RouteReelle {
  classe: number; // 0 revêtue, 1 empierrée, 2 chemin
  grande: boolean;
  longueurM: number;
  points: [number, number][];
}

const SORTE_DE_LA_CLASSE: SorteDeTroncon[] = ['route_publique', 'route_forestiere', 'piste'];

export function reseauDesRoutes(g: Grille, massif: number[], routes: RouteReelle[], p: ParametresDuGenerateur): Reseau {
  // Une boucle ne mène nulle part : elle ne sert à aucun trajet.
  const utiles = routes.filter(({ points }) => String(points[0]) !== String(points.at(-1)));
  const noeuds: { x: number; y: number }[] = [];
  const rangs = new Map<string, number>();
  const noeud = ([x, y]: [number, number]): number => {
    const cle = `${x},${y}`;
    if (!rangs.has(cle)) rangs.set(cle, noeuds.push({ x, y }) - 1);
    return rangs.get(cle)!;
  };
  const lignes = utiles.map(({ points, longueurM }) => versLaLigne(g, points, longueurM, noeud));
  const lignesDuNoeud: number[][] = noeuds.map(() => []);
  lignes.forEach(({ de, a }, rang) => {
    lignesDuNoeud[de].push(rang);
    lignesDuNoeud[a].push(rang);
  });

  const trace = new Trace({ noeuds, lignes, lignesDuNoeud }, new Set());
  utiles.forEach(({ classe, grande }, rang) => {
    trace.sorte[rang] = SORTE_DE_LA_CLASSE[classe];
    trace.entreVilles[rang] = grande;
  });
  // Une route que rien ne relie aux autres, parce que sa suite est hors du territoire ou qu'on y
  // vient par un chemin, ne sert pas aux camions : elle compte comme une piste.
  const [principal] = trace.groupes(trace.estCamionnable);
  const relies = new Set(principal);
  lignes.forEach(({ de }, rang) => {
    if (trace.estCamionnable(rang) && !relies.has(de)) trace.sorte[rang] = 'piste';
  });
  trace.retirerLesIsoles((ligne) => trace.sorte[ligne] !== null);

  // Une ville ou une usine s'accroche à une route où passent les camions.
  const poles = polesDuBassin(g, p, noeuds, (k) => relies.has(k));
  return { ...assembler(g, massif, p, trace, poles), horsDuBassin: [] };
}

function versLaLigne(g: Grille, points: [number, number][], longueurM: number, noeud: (point: [number, number]) => number): Ligne {
  const cellules = points.map(([x, y]) => Math.min(g.hauteur - 1, Math.max(0, Math.floor(y / g.pasM))) * g.largeur + Math.min(g.largeur - 1, Math.max(0, Math.floor(x / g.pasM))));
  return {
    de: noeud(points[0]),
    a: noeud(points[points.length - 1]),
    points,
    longueurM,
    denivelesM: 0,
    anciennete: 1,
    partEnForet: cellules.filter((i) => g.occupation[i] === 'foret').length / cellules.length,
    bordeLEau: false,
    coursDEau: false,
    relief: g.relief[cellules[Math.floor(cellules.length / 2)]],
  };
}
