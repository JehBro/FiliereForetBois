// Séances sous pli vues du bot (D-0184, I-0061 §5, précise P5 de D-0144).
//
// Au premier prix, un acheteur offre moins que sa valeur, d'autant moins qu'il attend
// peu de concurrents (S-0239) : offre = P0 + (L − P0)(n − 1)/n, jamais au-dessus de sa limite.

import { auCentime } from './moule';

export interface LotCandidat {
  lot: number;
  limite: number;
  offre: number;
  // Sous le prix affiché par le vendeur.
  offreBasse?: boolean;
  // Dans l'unité du volume maximal.
  volumeM3?: number;
}

// P0 : prix gagnant le plus bas observé sur des lots semblables ; n : concurrents attendus.
// D-0343 P1 : une limite sous ce prix ne le fait pas taire. Le vendeur doit entendre les offres basses.
export function offreSousPli(limite: number, plancher: number, concurrents: number): number {
  if (!(concurrents >= 1)) throw new RangeError(`nombre de concurrents refusé : ${concurrents}`);
  const depart = limite < plancher ? 0 : plancher;
  return auCentime(depart + ((limite - depart) * (concurrents - 1)) / concurrents);
}

const estBasse = ({ offreBasse }: LotCandidat): number => (offreBasse ? 1 : 0);

// Par marge espérée décroissante (à égalité, le plus petit lot d'abord) ; un lot que
// le reste du disponible ne couvre pas est sauté (I-0061 §11). D-0349 P2 : les offres basses ne
// prennent que l'argent et le volume laissés par les offres qui atteignent le prix demandé.
export function choisirLots(candidats: LotCandidat[], disponible: number, volumeMaxM3 = Infinity): number[] {
  const tries = [...candidats].sort((a, b) => estBasse(a) - estBasse(b) || b.limite - b.offre - (a.limite - a.offre) || a.lot - b.lot);
  const choisis: number[] = [];
  let engage = 0;
  let volumeM3 = 0;
  for (const candidat of tries) {
    const { offre, volumeM3: duLotM3 = 0 } = candidat;
    if (engage + offre > disponible || volumeM3 + duLotM3 > volumeMaxM3) continue;
    choisis.push(candidat.lot);
    engage += offre;
    volumeM3 += duLotM3;
  }
  return choisis;
}

// Le prix de retrait caché d'un vendeur est sa limite.
export function prixDeRetrait(limiteDuVendeur: number): number {
  return limiteDuVendeur;
}
