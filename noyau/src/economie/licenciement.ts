// Ce que coûte un licenciement (D-0326 P5).

import type { Centimes } from '../argent/argent';

export interface BaremeDeLicenciement {
  mois_par_annee_jusqu_a_10_ans: number;
  mois_par_annee_au_dela: number;
  anciennete_min_mois: number;
}

const MOIS_PAR_AN = 12; // constante : calendrier
const ANNEES_AU_PREMIER_TAUX = 10; // constante : nommé dans indemnite_licenciement (jusqu_a_10_ans)

// Une année incomplète compte pour ses mois entiers.
export function indemniteDeLicenciement(salaireMensuel: Centimes, ancienneteMois: number, bareme: BaremeDeLicenciement): Centimes {
  if (ancienneteMois < bareme.anciennete_min_mois) return 0;
  const annees = ancienneteMois / MOIS_PAR_AN;
  const auPremierTaux = Math.min(annees, ANNEES_AU_PREMIER_TAUX);
  return Math.round(salaireMensuel * (auPremierTaux * bareme.mois_par_annee_jusqu_a_10_ans + (annees - auPremierTaux) * bareme.mois_par_annee_au_dela));
}

export const coutDUnLicenciement = (salaireMensuel: Centimes, indemnite: Centimes, preavisMois: number): Centimes => indemnite + Math.round(salaireMensuel * preavisMois);
