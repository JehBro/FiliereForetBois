// D-0390 : des prévisions comparées à ce qui s'est passé, la marge à afficher.

export interface PrevisionComparee {
  bassin: string;
  graine: number;
  jour: number;
  quoi: 'ventes' | 'transports';
  prevuM3: number[];
  reelM3: number[];
}

// « Juste à x % près environ » : l'écart que deux prévisions sur trois ne dépassent pas.
const PART_DES_PREVISIONS = 2 / 3;

const somme = (valeurs: number[]) => valeurs.reduce((s, v) => s + v, 0);
const ecart = (prevu: number, reel: number) => Math.abs(reel - prevu) / prevu;

function marge(ecarts: number[]): number {
  const ranges = [...ecarts].sort((a, b) => a - b);
  return ranges[Math.ceil(ranges.length * PART_DES_PREVISIONS) - 1];
}

export function margesMesurees(previsions: PrevisionComparee[]): { mois: number; total: number } {
  return {
    mois: marge(previsions.flatMap(({ prevuM3, reelM3 }) => prevuM3.flatMap((prevu, rang) => (prevu === 0 ? [] : [ecart(prevu, reelM3[rang])])))),
    total: marge(previsions.map(({ prevuM3, reelM3 }) => ecart(somme(prevuM3), somme(reelM3)))),
  };
}
