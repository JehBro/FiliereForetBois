// D-0356 P2, D-0398 P2 : pourquoi un lot reste invendu en séance. Le calcul, sans la partie.

export const CAUSES = ['rien_a_scier', 'ne_le_scie_pas', 'pas_certifie', 'limite_nulle', 'trop_loin', 'sans_argent', 'stock_plein', 'budget_trop_petit'] as const;
// De la plus lointaine d'une offre à la plus proche :
// - rien_a_scier : le lot n'a que du bois d'industrie ;
// - ne_le_scie_pas : aucune des essences à scier du lot ;
// - pas_certifie : elle n'achète que du bois certifié ;
// - limite_nulle : scié, il ne lui rapporterait rien, même sans transport ;
// - trop_loin : c'est le transport qui annule sa limite ;
// - sans_argent : sous son plancher de trésorerie, elle n'achète rien ;
// - stock_plein : le lot seul dépasse ce qu'elle peut encore acheter ce mois-ci ;
// - budget_trop_petit : son offre pour ce seul lot dépasse son budget.
export type Cause = (typeof CAUSES)[number];
// `pleine` : elle n'achète rien tant que du bois l'attend au bord des routes ; `trop_cher_a_sortir` : l'exploitation coûte plus que son prix.
export type RefusDeLIndustrie = 'pleine' | 'trop_cher_a_sortir';

export interface LotReleve {
  essence: string;
  volumeM3: number;
  premiereFois: boolean;
  vendu: boolean;
  offres: number;
  // La meilleure offre sur la limite du vendeur ; null sans offre.
  partDeLaLimite: number | null;
  // Sans aucune offre : combien de scieries pour chaque cause.
  causes: Partial<Record<Cause, number>> | null;
  // Sans aucune offre et sans bois à scier : pourquoi l'industrie n'en veut pas non plus.
  industrie: RefusDeLIndustrie | null;
}

// Ce qu'une scierie a demandé à une séance, et ce qu'elle en a gagné.
export interface ScierieRelevee {
  offres: number;
  gagnees: number;
  demandeM3: number;
  gagneM3: number;
}

export interface SeanceRelevee {
  jour: number;
  lots: LotReleve[];
  scieries: ScierieRelevee[];
}

export interface SeancesResumees {
  lots: number;
  vendus: number;
  // Toutes sous la limite du vendeur.
  invendusOffresTropBasses: number;
  // Une offre suffisait, mais son acheteur n'avait plus d'argent ou de place (D-0401 P1).
  invendusAcheteurPlein: number;
  invendusSansOffre: number;
  // Sur les lots qui en reçoivent.
  offresParLot: number;
  partDesOffresGagnees: number;
  partDuVolumeDemandeGagnee: number;
  // Parmi les lots sans offre, la scierie la plus proche d'offrir : quelle cause l'arrête.
  derniereCause: Record<Cause, number>;
  // Parmi les lots sans offre qui n'ont rien à scier.
  refusDeLIndustrie: Record<RefusDeLIndustrie, number>;
  // Parmi les refus de toutes les scieries sur ces lots.
  refus: Record<Cause, number>;
  parEssence: Record<string, { lots: number; vendus: number; sansOffre: number; ecartMedian: number | null }>;
}

const mediane = (valeurs: number[]): number | null => (valeurs.length === 0 ? null : [...valeurs].sort((a, b) => a - b)[Math.floor(valeurs.length / 2)]);

const somme = (valeurs: number[]): number => valeurs.reduce((s, v) => s + v, 0);

export function resumerLesSeances(seances: SeanceRelevee[]): SeancesResumees {
  const lots = seances.flatMap((s) => s.lots);
  const scieries = seances.flatMap((s) => s.scieries);
  const avecOffre = lots.filter((l) => l.offres > 0);
  const invendus = lots.filter((l) => !l.vendu);
  const suffisante = (l: LotReleve) => l.partDeLaLimite !== null && l.partDeLaLimite > 1;
  const sansOffre = invendus.filter((l) => l.offres === 0);
  const compter = (combien: (cause: Cause) => number) => Object.fromEntries(CAUSES.map((c) => [c, combien(c)])) as Record<Cause, number>;
  const derniere = (l: LotReleve) => [...CAUSES].reverse().find((c) => (l.causes?.[c] ?? 0) > 0);
  const essences = [...new Set(lots.map((l) => l.essence))].sort();
  return {
    lots: lots.length,
    vendus: lots.length - invendus.length,
    invendusOffresTropBasses: invendus.filter((l) => l.offres > 0 && !suffisante(l)).length,
    invendusAcheteurPlein: invendus.filter(suffisante).length,
    invendusSansOffre: sansOffre.length,
    offresParLot: somme(avecOffre.map((l) => l.offres)) / avecOffre.length,
    partDesOffresGagnees: somme(scieries.map((s) => s.gagnees)) / somme(scieries.map((s) => s.offres)),
    partDuVolumeDemandeGagnee: somme(scieries.map((s) => s.gagneM3)) / somme(scieries.map((s) => s.demandeM3)),
    derniereCause: compter((c) => sansOffre.filter((l) => derniere(l) === c).length),
    refusDeLIndustrie: { pleine: sansOffre.filter((l) => l.industrie === 'pleine').length, trop_cher_a_sortir: sansOffre.filter((l) => l.industrie === 'trop_cher_a_sortir').length },
    refus: compter((c) => somme(sansOffre.map((l) => l.causes?.[c] ?? 0))),
    parEssence: Object.fromEntries(essences.map((e) => {
      const siens = lots.filter((l) => l.essence === e);
      return [e, { lots: siens.length, vendus: siens.filter((l) => l.vendu).length, sansOffre: siens.filter((l) => !l.vendu && l.offres === 0).length, ecartMedian: mediane(siens.flatMap((l) => (l.vendu || l.partDeLaLimite === null || suffisante(l) ? [] : [1 - l.partDeLaLimite]))) }];
    })),
  };
}
