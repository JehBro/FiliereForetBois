// Journal des échecs et mesure des difficultés (D-0209 R6, R7).
//
// R6 : erreurs, commandes refusées avec leur motif, calculs trop longs, déconnexions ;
// rattachés à la partie, jamais à l'e-mail ; conservés duree_conservation_journal (S-0273).
// R7 : les difficultés se comptent sans aucun identifiant (télémétrie exemptée, D-0170 M11).

export type SorteDEchec = 'erreur' | 'commande_refusee' | 'calcul_trop_long' | 'deconnexion';
export type SorteDeDifficulte = 'ecran_abandonne' | 'action_annulee' | 'aide_ouverte' | 'refus_repete';

export interface EntreeTechnique {
  sorte: SorteDEchec;
  partie: string;
  instant: number;
  motif?: string;
  detail?: string;
}

export function consigner(journal: EntreeTechnique[], entree: EntreeTechnique): EntreeTechnique[] {
  if (entree.sorte === 'commande_refusee' && (entree.motif === undefined || entree.motif.trim() === '')) {
    throw new Error('une commande refusée s\'enregistre avec son motif (D-0209 R6)');
  }
  return [...journal, entree];
}

export function entreesDeLaPartie(journal: EntreeTechnique[], partie: string): EntreeTechnique[] {
  return journal.filter((e) => e.partie === partie);
}

export function purger(journal: EntreeTechnique[], maintenant: number, dureeConservationMs: number): EntreeTechnique[] {
  return journal.filter((e) => maintenant - e.instant <= dureeConservationMs);
}

export function compterDifficulte(compteurs: Record<string, number>, sorte: SorteDeDifficulte, vue: string): Record<string, number> {
  const cle = `${vue}:${sorte}`;
  return { ...compteurs, [cle]: (compteurs[cle] ?? 0) + 1 };
}
