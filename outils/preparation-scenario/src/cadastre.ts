// Le cadastre d'un bassin, forêt par forêt : ce qu'il faut pour en découper une (U-0167). Trop lourd pour
// la partie, il s'écrit en petits fichiers, lus seulement quand le joueur découpe ou a découpé une forêt.

import { trancheDe, type ParcelleCadastrale, type ParcelleDuCadastre } from '../../../noyau/src/bassin/redessins';
import { unitesParCellule } from './fond-de-carte';
import { centreDe, limitesEntre, voiesParCellule, type BassinGenere } from './generateur';
import { surfaceCelluleM2 } from './grille';

// Couples [première cellule, nombre de cellules qui se suivent].
function enSuites(cellules: number[]): number[] {
  const suites: number[] = [];
  for (const cellule of cellules.sort((a, b) => a - b)) {
    if (suites.length > 0 && suites[suites.length - 2] + suites[suites.length - 1] === cellule) suites[suites.length - 1]++;
    else suites.push(cellule, 1);
  }
  return suites;
}

// Chaque cellule de la carte va à la parcelle de sa forêt qui en couvre le plus. Une parcelle trop petite
// pour en gagner une prend celle où elle est la plus présente : tout se voit et se clique.
function cellulesDesParcelles(b: BassinGenere): number[][] {
  const { grille: g, foncier } = b;
  const { grilleDuCadastre: gc, parcelles, unites } = b.foncier;
  const rapport = g.pasM / gc.pasM;
  const carte = unitesParCellule(b);
  const resultat = foncier.parcelles.map((): number[] => []);
  for (const unite of unites) {
    const gagnantes = new Map<number, { parcelle: number; couverte: number }>();
    const plusPresente = new Map<number, number>();
    for (const parcelle of unite.parcelles) {
      const couvertures = new Map<number, number>();
      for (const c of parcelles[parcelle].cellules) {
        const cellule = Math.floor(Math.floor(c / gc.largeur) / rapport) * g.largeur + Math.floor((c % gc.largeur) / rapport);
        couvertures.set(cellule, (couvertures.get(cellule) ?? 0) + 1);
      }
      const siennes = [...couvertures].filter(([cellule]) => carte[cellule] === unite.id + 1);
      for (const [cellule, couverte] of siennes) if (couverte > (gagnantes.get(cellule)?.couverte ?? 0)) gagnantes.set(cellule, { parcelle, couverte });
      const [cellule] = [...(siennes.length > 0 ? siennes : couvertures)].reduce((a, c) => (c[1] > a[1] ? c : a));
      plusPresente.set(parcelle, cellule);
    }
    for (const [cellule, { parcelle }] of gagnantes) resultat[parcelle].push(cellule);
    for (const [parcelle, cellule] of plusPresente) if (resultat[parcelle].length === 0) resultat[parcelle].push(cellule);
  }
  return resultat;
}

export function cadastreDuBassin(b: BassinGenere): ParcelleDuCadastre[][] {
  const { foncier } = b;
  const { autour, bordeUneRoute } = limitesEntre(b, foncier.parcelles.map((pa) => [pa.id]), voiesParCellule(b));
  const place = new Map<number, ParcelleCadastrale>();
  for (const unite of foncier.unites) unite.parcelles.forEach((pa, rang) => place.set(pa, [unite.id, rang]));
  const cellules = cellulesDesParcelles(b);
  return foncier.unites.map((unite) => unite.parcelles.map((pa) => ({
    surfaceM2: foncier.parcelles[pa].cellules.length * surfaceCelluleM2(foncier.grilleDuCadastre),
    centre: centreDe(foncier, { parcelles: [pa] }),
    bordeUneRoute: bordeUneRoute[pa],
    voisines: [...autour[pa]].sort(([a], [z]) => a - z).flatMap(([autre, limite]) => (place.has(autre) ? [{ parcelle: place.get(autre)!, limite }] : [])),
    cellules: enSuites(cellules[pa]),
  })));
}

// Les fichiers à écrire, dans l'ordre : toutes les forêts d'une tranche ensemble.
export function parTranches(cadastre: ParcelleDuCadastre[][]): ParcelleDuCadastre[][][] {
  const tranches: ParcelleDuCadastre[][][] = [];
  cadastre.forEach((parcelles, foret) => (tranches[trancheDe(foret)] ??= []).push(parcelles));
  return tranches;
}
