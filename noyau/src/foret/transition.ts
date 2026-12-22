// Transition entre futaie régulière et futaie irrégulière (D-0233, remplace D-0031).
//
// Il n'y a plus d'état mixte : la parcelle garde son volume par classe de
// diamètre et la transition naît des coupes.

import { volumeSurPied, type EtatParcelleIrreguliere, type EtatParcelleReguliere } from './croissance';
import type { VolumeParHa } from './grandeurs';

export type CoupeDeTransition = 'rase' | 'derniere_coupe_progressive' | 'jardinage' | 'eclaircie';

function parts(volumeParClasse: VolumeParHa[]): number[] {
  const total = volumeSurPied({ volumeParClasse });
  return volumeParClasse.map((volume) => (total === 0 ? 0 : volume / total));
}

// D-0233 X1 : « en conversion » tant que la répartition s'écarte de la cible de
// plus de tolerance_structure_irreguliere. L'écart compare des parts, pas des
// volumes : ½ Σ |part de la classe − part cible| (forme du contrat des tests).
export function enConversion(
  etat: { volumeParClasse: VolumeParHa[] },
  cibleParClasse: VolumeParHa[],
  tolerance: number,
): boolean {
  if (etat.volumeParClasse.length !== cibleParClasse.length) {
    throw new RangeError('la cible n\'a pas le même nombre de classes que la parcelle');
  }
  const partsDeLaParcelle = parts(etat.volumeParClasse);
  const partsCibles = parts(cibleParClasse);
  const sommeDesEcarts = partsDeLaParcelle.reduce((somme, part, classe) => somme + Math.abs(part - partsCibles[classe]), 0);
  return sommeDesEcarts / 2 > tolerance; // constante : chaque écart est compté deux fois, côté manque et côté excès
}

// D-0233 X2 : le régime régulier ne commence qu'à une coupe de renouvellement
// (coupe rase, ou dernière coupe d'une régénération progressive). Les jeunes
// arbres prennent l'âge 0 ; tout le sur-pied a été coupé. Toute autre coupe
// laisse la parcelle irrégulière.
export function apresUneCoupeVersLeRegulier(
  etat: EtatParcelleIrreguliere,
  coupe: CoupeDeTransition,
): EtatParcelleReguliere | EtatParcelleIrreguliere {
  if (coupe !== 'rase' && coupe !== 'derniere_coupe_progressive') return etat;
  return {
    traitement: 'regulier',
    ageJours: 0,
    productionTotale: 0,
    volumeParClasse: etat.volumeParClasse.map(() => 0),
    fertilite: etat.fertilite,
  };
}
