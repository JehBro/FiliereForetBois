// Vente de gré à gré en échanges bornés (D-0142, D-0144, I-0043 P3).
//
// Le vendeur propose un prix ; chaque partie à son tour accepte, refuse ou
// contre-propose, dans la limite de tours_negociation contre-propositions.

export type EtatNegociation = 'ouverte' | 'conclue' | 'rompue';

export interface Negociation {
  lot: number;
  vendeur: number;
  acheteur: number;
  prixProposeCentimes: number;
  doitRepondre: 'acheteur' | 'vendeur';
  contrePropositions: number;
  etat: EtatNegociation;
}

export type Reponse =
  | { type: 'accepter' }
  | { type: 'refuser' }
  | { type: 'contre_proposer'; prixCentimes: number };

export function ouvrirGreAGre(lot: number, vendeur: number, acheteur: number, prixCentimes: number): Negociation {
  verifierPrix(prixCentimes);
  return { lot, vendeur, acheteur, prixProposeCentimes: prixCentimes, doitRepondre: 'acheteur', contrePropositions: 0, etat: 'ouverte' };
}

export function repondre(negociation: Negociation, reponse: Reponse, contrePropositionsMax: number): Negociation {
  if (negociation.etat !== 'ouverte') throw new Error(`négociation du lot ${negociation.lot} déjà ${negociation.etat}`);
  switch (reponse.type) {
    case 'accepter':
      return { ...negociation, etat: 'conclue' };
    case 'refuser':
      return { ...negociation, etat: 'rompue' };
    case 'contre_proposer':
      verifierPrix(reponse.prixCentimes);
      // [CONTRAT PROPOSÉ] La contre-proposition de trop rompt la négociation.
      if (negociation.contrePropositions >= contrePropositionsMax) return { ...negociation, etat: 'rompue' };
      return {
        ...negociation,
        prixProposeCentimes: reponse.prixCentimes,
        doitRepondre: negociation.doitRepondre === 'acheteur' ? 'vendeur' : 'acheteur',
        contrePropositions: negociation.contrePropositions + 1,
      };
  }
}

function verifierPrix(prixCentimes: number): void {
  if (!Number.isSafeInteger(prixCentimes) || prixCentimes <= 0) throw new RangeError(`prix refusé : ${prixCentimes}`);
}
