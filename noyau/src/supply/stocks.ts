// Stocks amont : chaque lot est toujours en un seul emplacement (A-0003 Lot, Emplacement).
//
// La dégradation des bois stockés (D-0103 à D-0105) attend la remontée R-8.

import type { Volume } from '../foret/grandeurs';

export type ClasseQualite = 'Q1' | 'Q2' | 'Q3' | 'rebut';

export type Emplacement =
  | { type: 'bord_de_route'; parcelle: number }
  | { type: 'depot'; depot: number }
  | { type: 'camion'; camion: number }
  | { type: 'stock_entree'; scierie: number }
  | { type: 'box'; scierie: number; classe: number };

export interface LotEnStock {
  id: number;
  essence: string;
  volume: Volume;
  qualite: ClasseQualite;
  jourAbattage: number;
  emplacement: Emplacement;
}

export interface Depot {
  id: number;
  type: 'sec' | 'arrose';
}

export interface EtatStocks {
  lots: LotEnStock[];
  depots: Depot[];
}

// Un lot se déplace entier : il quitte son emplacement et pose au nouveau.
export function deplacer(etat: EtatStocks, lot: number, vers: Emplacement): EtatStocks {
  if (!etat.lots.some((l) => l.id === lot)) throw new RangeError(`lot inconnu : ${lot}`);
  return {
    ...etat,
    lots: etat.lots.map((l) => (l.id === lot ? { ...l, emplacement: { ...vers } } : l)),
  };
}
