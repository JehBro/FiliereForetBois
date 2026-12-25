// Un exploitant sans scierie vend son bois abattu au bord de la route, de gré à gré au prix du
// jour (D-0326 P4).

export interface LotAuBordDeLaRoute {
  essence: string;
  qualite: string;
  volumeM3: number;
}

export type AcheteurAuBordDeLaRoute = 'scieries_bots' | 'acheteurs_industrie';

// Un lot par essence et qualité (D-0289).
export function lotsBordDeRouteDeLExploitant(billons: LotAuBordDeLaRoute[]): { lots: LotAuBordDeLaRoute[]; acheteurs: AcheteurAuBordDeLaRoute[] } {
  const lots = new Map<string, LotAuBordDeLaRoute>();
  for (const billon of billons) {
    const cle = `${billon.essence}:${billon.qualite}`;
    const lot = lots.get(cle);
    lots.set(cle, { ...billon, volumeM3: billon.volumeM3 + (lot?.volumeM3 ?? 0) });
  }
  return { lots: [...lots.values()], acheteurs: ['scieries_bots', 'acheteurs_industrie'] };
}
