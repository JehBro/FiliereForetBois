// Séances de vente sous pli du bois rond.
//
// D-0142 : lots indivisibles, avec un prix de retrait caché aux acheteurs.
// D-0143 : offres cachées ; la plus haute au-dessus du prix de retrait l'emporte et paie son offre.
// D-0144 (I-0043 P2, P9) : un lot sans offre suffisante reste invendu ; le résultat publie
// le prix gagnant et le nombre d'offres reçues.
// D-0181 : jamais de prorata, un lot va entier à un seul acheteur.
// R07-02 ter : une égalité se tire au sort, avec le hasard de la partie (D-0136).
// D-0207 M5 : les lots se dépouillent dans l'ordre du catalogue ; un acheteur perd
// ceux qui lui feraient dépasser son plafond, et ils vont à l'offre suivante (S-0268).
// D-0207 M6 : une offre doit dépasser strictement le prix de retrait.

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

// Les lots se dépouillent dans l'ordre du tableau (le catalogue) ; les offres d'un
// lot sont triées, donc l'ordre de dépôt ne change rien (ARCHITECTURE §6).
export function depouiller(
  lots: LotEnSeance[],
  offres: OffreSousPli[],
  plafonds: PlafondDeDepense[],
  tirage: Tirage,
): ResultatDeSeance {
  verifierUneOffreParAcheteurEtParLot(offres);
  const plafondDe = new Map(plafonds.map((p) => [p.acheteur, p.montantCentimes]));
  const depense = new Map<number, number>();
  const attributions: Attribution[] = [];
  const invendus: number[] = [];
  for (const lot of lots) {
    const offresDuLot = offres.filter((o) => o.lot === lot.id);
    const couvertes = offresDuLot.filter((o) => {
      const plafond = plafondDe.get(o.acheteur);
      return plafond === undefined || (depense.get(o.acheteur) ?? 0) + o.montantCentimes <= plafond;
    });
    const gagnante = offreGagnante(lot, couvertes, tirage);
    if (gagnante === undefined) {
      invendus.push(lot.id);
      continue;
    }
    depense.set(gagnante.acheteur, (depense.get(gagnante.acheteur) ?? 0) + gagnante.montantCentimes);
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
