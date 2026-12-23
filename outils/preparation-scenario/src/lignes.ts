// Lignes entre les îlots : le graphe sur lequel se tracent routes, pistes et chemins. Un
// nœud est un coin où trois îlots se touchent, une ligne va d'un nœud au suivant.

import type { Ilots } from './ilots';
import type { Rives } from './cours-d-eau';
import { AUCUN, type Grille, type Relief } from './grille';

// Sur moins de trois cellules le long de l'eau, c'est un pont en biais, pas une rive.
const PONT_MAX_CELLULES = 3;
const ECART_A_LA_RIVE_M = 25;
const ECART_DU_TRACE_CELLULES = 0.8; // un tracé peut s'écarter d'autant des coins de cellules

export interface Ligne {
  de: number; // rang du nœud
  a: number;
  points: [number, number][]; // tracé en mètres entiers, nœuds compris
  longueurM: number;
  denivelesM: number; // montées et descentes ajoutées
  anciennete: number;
  partEnForet: number;
  bordeLEau: boolean;
  coursDEau: boolean; // un cours d'eau y passe : une route y longe la rive
  relief: Relief;
}

export interface GrapheDesLignes {
  noeuds: { x: number; y: number }[]; // en mètres entiers
  lignes: Ligne[];
  lignesDuNoeud: number[][];
}

export function graphe(g: Grille, ilots: Ilots, rives: Rives): GrapheDesLignes {
  const { largeur, hauteur, pasM } = g;
  const { ilot } = ilots;
  const cote = largeur + 1;
  const cellule = (x: number, y: number) => (x < 0 || y < 0 || x >= largeur || y >= hauteur ? AUCUN : y * largeur + x);
  // Les deux cellules de part et d'autre du côté qui part d'un coin : 0 est, 1 sud, 2 ouest, 3 nord.
  const autour = (coin: number, direction: number): [number, number] => {
    const [x, y] = [coin % cote, Math.floor(coin / cote)];
    if (direction === 0) return [cellule(x, y - 1), cellule(x, y)];
    if (direction === 1) return [cellule(x - 1, y), cellule(x, y)];
    if (direction === 2) return [cellule(x - 1, y - 1), cellule(x - 1, y)];
    return [cellule(x - 1, y - 1), cellule(x, y - 1)];
  };
  const PAS = [1, cote, -1, -cote];
  const estUneLimite = (coin: number, direction: number) => {
    const [c1, c2] = autour(coin, direction);
    return c1 !== AUCUN && c2 !== AUCUN && ilot[c1] !== AUCUN && ilot[c2] !== AUCUN && ilot[c1] !== ilot[c2];
  };
  const sorties = (coin: number) => [0, 1, 2, 3].filter((d) => estUneLimite(coin, d));

  const rangDuCoin = new Map<number, number>();
  const noeuds: { x: number; y: number }[] = [];
  for (let coin = 0; coin < cote * (hauteur + 1); coin++) {
    const nombre = sorties(coin).length;
    if (nombre === 0 || nombre === 2) continue;
    rangDuCoin.set(coin, noeuds.length);
    noeuds.push({ x: (coin % cote) * pasM, y: Math.floor(coin / cote) * pasM });
  }

  const lignes: Ligne[] = [];
  const lignesDuNoeud: number[][] = noeuds.map(() => []);
  for (const [depart, de] of rangDuCoin) {
    for (const premiere of sorties(depart)) {
      const coins = [depart];
      const bordees: number[] = [];
      let [coin, direction] = [depart, premiere];
      do {
        bordees.push(...autour(coin, direction));
        coin += PAS[direction];
        coins.push(coin);
        if (rangDuCoin.has(coin)) break;
        const retour = (direction + 2) % 4;
        direction = sorties(coin).find((d) => d !== retour)!;
      } while (true);
      const a = rangDuCoin.get(coin)!;
      // Chaque ligne se parcourt dans les deux sens : on n'en garde qu'un.
      if (a < de || (a === de && coins[1] > coins[coins.length - 2]) || (a === de && coins.length <= 5)) continue;
      const auBordDuneRive = coins.length - 1 > PONT_MAX_CELLULES && coins.slice(1).some((_, k) => rives.separent(bordees[2 * k], bordees[2 * k + 1]));
      const axe = tracer(coins.map((c) => [c % cote, Math.floor(c / cote)])).map(([x, y]): [number, number] => [x * pasM, y * pasM]);
      const points = (auBordDuneRive ? surLaRive(axe) : axe).map(([x, y]): [number, number] => [Math.round(x), Math.round(y)]);
      const enForet = bordees.filter((i) => g.occupation[i] === 'foret');
      lignesDuNoeud[de].push(lignes.length);
      if (a !== de) lignesDuNoeud[a].push(lignes.length);
      lignes.push({
        de,
        a,
        points,
        longueurM: Math.max(1, Math.round(points.slice(1).reduce((s, [x, y], k) => s + Math.hypot(x - points[k][0], y - points[k][1]), 0))),
        denivelesM: deniveles(g, bordees),
        anciennete: ilots.anciennete(ilot[bordees[0]], ilot[bordees[1]]),
        partEnForet: enForet.length / bordees.length,
        bordeLEau: bordees.some((i) => g.occupation[i] === 'eau'),
        coursDEau: auBordDuneRive,
        relief: reliefCourant(g, enForet.length > 0 ? enForet : bordees),
      });
    }
  }
  return { noeuds, lignes, lignesDuNoeud };
}

// Décale le tracé à côté de l'eau, sauf ses deux bouts.
function surLaRive(axe: [number, number][]): [number, number][] {
  return axe.map(([x, y], k): [number, number] => {
    if (k === 0 || k === axe.length - 1) return [x, y];
    const [dx, dy] = [axe[k + 1][0] - axe[k - 1][0], axe[k + 1][1] - axe[k - 1][1]];
    const longueur = Math.hypot(dx, dy) || 1;
    return [x - (dy / longueur) * ECART_A_LA_RIVE_M, y + (dx / longueur) * ECART_A_LA_RIVE_M];
  });
}

function deniveles(g: Grille, bordees: number[]): number {
  let total = 0;
  for (let k = 2; k < bordees.length; k += 2) total += Math.abs(g.altitudesM[bordees[k]] - g.altitudesM[bordees[k - 2]]);
  return total;
}

function reliefCourant(g: Grille, cellules: number[]): Relief {
  const compte: Record<Relief, number> = { plaine: 0, colline: 0, montagne: 0 };
  for (const i of cellules) compte[g.relief[i]]++;
  return (['colline', 'montagne'] as Relief[]).reduce((m, r) => (compte[r] > compte[m] ? r : m), 'plaine' as Relief);
}

// Du bord en escalier des cellules au tracé : milieux des côtés, puis on retire les points
// qui s'écartent peu de la ligne droite. Les deux bouts ne bougent pas.
function tracer(coins: number[][]): number[][] {
  const milieux = coins.slice(1).map(([x, y], k) => [(x + coins[k][0]) / 2, (y + coins[k][1]) / 2]);
  return redressee([coins[0], ...milieux.slice(1, -1), coins[coins.length - 1]]);
}

function redressee(points: number[][]): number[][] {
  if (points.length <= 2) return points;
  const [[x1, y1], [x2, y2]] = [points[0], points[points.length - 1]];
  const longueur = Math.hypot(x2 - x1, y2 - y1);
  let [pire, rang] = [0, 0];
  for (let k = 1; k < points.length - 1; k++) {
    const [x, y] = points[k];
    const ecart = longueur === 0 ? Math.hypot(x - x1, y - y1) : Math.abs((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)) / longueur;
    if (ecart > pire) [pire, rang] = [ecart, k];
  }
  if (pire <= ECART_DU_TRACE_CELLULES) return [points[0], points[points.length - 1]];
  return [...redressee(points.slice(0, rang + 1)).slice(0, -1), ...redressee(points.slice(rang))];
}
