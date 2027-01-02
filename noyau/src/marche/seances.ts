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
// D-0401 P1 : la place au parc est un plafond, comme l'argent. Personne ne réserve rien pour ses offres.
// D-0207 M6 : une offre doit dépasser strictement le prix de retrait.

export interface LotEnSeance {
  id: number;
  vendeur: number;
  prixRetraitCentimes: number;
  // Ce que le lot prendrait au parc ; absent, il ne compte pas pour la place.
  volumeM3?: number;
}

export interface OffreSousPli {
  acheteur: number;
  lot: number;
  montantCentimes: number;
  // Ce que le lot prend sur l'argent de l'acheteur, quand ce n'est pas le montant de l'offre.
  engageCentimes?: number;
  // Ce qu'il prend sur sa place, quand il ne la compte pas en m³.
  place?: number;
  // La scierie à qui va ce bois : un acheteur peut en avoir plusieurs, chacune avec son parc.
  pour?: number;
}

export interface PlafondDeDepense {
  acheteur: number;
  montantCentimes: number;
  pour?: number;
  // Absente : pas de plafond en place.
  placeLibreM3?: number;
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
  const restants = creerRestants(plafonds);
  const attributions: Attribution[] = [];
  const invendus: number[] = [];
  for (const lot of lots) {
    const offresDuLot = offres.filter((o) => o.lot === lot.id);
    const gagnante = offreGagnante(lot, offresDuLot.filter((o) => restants.suffisent(o, lot)), tirage);
    if (gagnante === undefined) {
      invendus.push(lot.id);
      continue;
    }
    restants.prendre(gagnante, lot);
    attributions.push({
      lot: lot.id,
      acheteur: gagnante.acheteur,
      prixCentimes: gagnante.montantCentimes,
      nombreOffres: offresDuLot.length,
    });
  }
  return { attributions, invendus };
}

// Ce qu'il reste à chacun, lot après lot. L'argent est commun à toutes les scieries d'un acheteur, la place non.
function creerRestants(plafonds: PlafondDeDepense[]) {
  const argent = new Map(plafonds.map((p) => [p.acheteur, p.montantCentimes]));
  const parc = ({ acheteur, pour }: Pick<OffreSousPli, 'acheteur' | 'pour'>) => `${acheteur}:${pour ?? ''}`;
  const places = new Map(plafonds.flatMap((p) => (p.placeLibreM3 === undefined ? [] : [[parc(p), p.placeLibreM3] as const])));
  const engage = (o: OffreSousPli) => o.engageCentimes ?? o.montantCentimes;
  const placePrise = (o: OffreSousPli, lot: LotEnSeance) => o.place ?? lot.volumeM3 ?? 0;
  const reste = <C>(restants: Map<C, number>, cle: C) => restants.get(cle) ?? Infinity;
  return {
    suffisent: (o: OffreSousPli, lot: LotEnSeance) => engage(o) <= reste(argent, o.acheteur) && placePrise(o, lot) <= reste(places, parc(o)),
    prendre(o: OffreSousPli, lot: LotEnSeance): void {
      argent.set(o.acheteur, reste(argent, o.acheteur) - engage(o));
      places.set(parc(o), reste(places, parc(o)) - placePrise(o, lot));
    },
  };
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
