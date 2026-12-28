// Les étapes et les choix d'un achat (D-0312), communs à l'écran et aux statistiques.

export const ETAPES_D_ACHAT = ['boutique', 'formule', 'recapitulatif', 'moyen_de_paiement', 'remerciement'] as const;
export const FORMULES_D_ACHAT = ['ponctuel', 'mensuel', 'annuel'] as const;
export const MOYENS_DE_PAIEMENT = ['carte', 'paypal'] as const;

export type Etape = (typeof ETAPES_D_ACHAT)[number];
export type Formule = (typeof FORMULES_D_ACHAT)[number];
export type Moyen = (typeof MOYENS_DE_PAIEMENT)[number];

// Une étape atteinte, sans dire par qui (D-0120).
export interface Passage {
  etape: Etape;
  formule?: Formule;
  moyen?: Moyen;
}

export function lirePassage(recu: unknown): Passage | null {
  const { etape, formule, moyen } = (recu ?? {}) as Record<string, unknown>;
  const absentOuDans = (valeur: unknown, liste: readonly string[]) => valeur === undefined || liste.includes(valeur as string);
  if (!ETAPES_D_ACHAT.includes(etape as Etape) || !absentOuDans(formule, FORMULES_D_ACHAT) || !absentOuDans(moyen, MOYENS_DE_PAIEMENT)) return null;
  return { etape: etape as Etape, ...(formule === undefined ? {} : { formule: formule as Formule }), ...(moyen === undefined ? {} : { moyen: moyen as Moyen }) };
}
