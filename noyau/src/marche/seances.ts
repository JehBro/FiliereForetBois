// Séances de vente sous pli du bois rond.
//
// D-0142 : lots indivisibles, avec un prix de retrait caché aux acheteurs.
// D-0143 : offres cachées ; la plus haute au-dessus du prix de retrait l'emporte et paie son offre.
// D-0144 (I-0043 P2, P9) : un lot sans offre suffisante reste invendu ; le résultat publie
// le prix gagnant et le nombre d'offres reçues.
// D-0181 : jamais de prorata, un lot va entier à un seul acheteur.
// R07-02 ter : une égalité se tire au sort, avec le hasard de la partie (D-0136).
//
// Le plafond de dépense par acheteur attend la remontée R-9 : l'ordre dans lequel
// il écarte les lots d'un acheteur n'est pas décidé.

export interface LotEnSeance {
  id: number;
  vendeur: number;
  prixRetraitCentimes: number;
}

export interface OffreSousPli {
  acheteur: number;
  lot: number;
  montantCentimes: number;
}

export interface PlafondDeDepense {
  acheteur: number;
  montantCentimes: number;
}

export interface Attribution {
  lot: number;
  acheteur: number;
  prixCentimes: number;
  nombreOffres: number;
}

export interface ResultatDeSeance {
  attributions: Attribution[];
  invendus: number[];
}

export interface Tirage {
  uniforme(): number;
}

// Les lots se dépouillent dans l'ordre de leur identifiant, et les offres d'un lot
// sont triées : l'ordre de dépôt ne change rien (ARCHITECTURE §6).
export function depouiller(
  lots: LotEnSeance[],
  offres: OffreSousPli[],
  plafonds: PlafondDeDepense[],
  tirage: Tirage,
): ResultatDeSeance {
  if (plafonds.length > 0) {
    throw new Error('plafond de dépense en séance : pas encore construit (remontée R-9)');
  }
  verifierUneOffreParAcheteurEtParLot(offres);
  const attributions: Attribution[] = [];
  const invendus: number[] = [];
  for (const lot of [...lots].sort((a, b) => a.id - b.id)) {
    const offresDuLot = offres.filter((o) => o.lot === lot.id);
    const gagnante = offreGagnante(lot, offresDuLot, tirage);
    if (gagnante === undefined) {
      invendus.push(lot.id);
      continue;
    }
    attributions.push({
      lot: lot.id,
      acheteur: gagnante.acheteur,
      prixCentimes: gagnante.montantCentimes,
      nombreOffres: offresDuLot.length,
    });
  }
  return { attributions, invendus };
}

function offreGagnante(lot: LotEnSeance, offresDuLot: OffreSousPli[], tirage: Tirage): OffreSousPli | undefined {
  if (offresDuLot.some((o) => o.montantCentimes === lot.prixRetraitCentimes)) {
    throw new Error(`offre égale au prix de retrait du lot ${lot.id} : cas limite non tranché (remontée R-9)`);
  }
  const recevables = offresDuLot.filter((o) => o.montantCentimes > lot.prixRetraitCentimes);
  if (recevables.length === 0) return undefined;
  const meilleurMontant = Math.max(...recevables.map((o) => o.montantCentimes));
  const exAequo = recevables.filter((o) => o.montantCentimes === meilleurMontant).sort((a, b) => a.acheteur - b.acheteur);
  if (exAequo.length === 1) return exAequo[0];
  return exAequo[Math.floor(tirage.uniforme() * exAequo.length)];
}

function verifierUneOffreParAcheteurEtParLot(offres: OffreSousPli[]): void {
  const vues = new Set<string>();
  for (const offre of offres) {
    const cle = `${offre.lot}:${offre.acheteur}`;
    if (vues.has(cle)) throw new RangeError(`deux offres du même acheteur sur le lot ${offre.lot}`);
    vues.add(cle);
  }
}
