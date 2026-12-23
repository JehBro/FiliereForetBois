// Entrées par rôle et objectifs de départ (V16, V17) : D-0252, D-0260, D-0261.
//
// Un objectif atteint ne rapporte pas d'argent : une marque de progression, puis le suivant.

export type RoleDEntree = 'proprietaire' | 'scieur' | 'negociant' | 'exploitant' | 'transporteur';

export interface Objectif {
  id: string;
  texte: string;
  recompenseCentimes: 0;
}

const OBJECTIFS: Record<RoleDEntree, [id: string, texte: string][]> = {
  proprietaire: [
    ['acheter_foret', 'Acheter une première forêt'],
    ['vendre_premiere_coupe', 'Faire marteler et vendre une première coupe'],
    ['reboiser_parcelle', 'Reboiser une parcelle coupée avec l’aide au renouvellement'],
    ['obtenir_pefc', 'Obtenir la certification PEFC'],
  ],
  scieur: [
    ['acheter_petite_scierie', 'Acheter une petite scierie à ruban avec un emprunt'],
    ['acheter_lot_de_grumes', 'Acheter un premier lot de grumes'],
    ['livrer_commande', 'Livrer une première commande du carnet'],
    ['vendre_connexes', 'Vendre ses connexes'],
  ],
  negociant: [
    ['acheter_lot_bord_de_route', 'Acheter un lot bord de route'],
    ['regler_consigne_de_transport', 'Régler une consigne de transport'],
    ['revendre_avec_marge', 'Revendre avec une marge, à une scierie ou par conteneur'],
    ['ecouler_stock', 'Écouler un stock avant qu’il se dégrade'],
  ],
  exploitant: [
    ['acheter_coupe_sur_pied', 'Acheter une coupe sur pied'],
    ['faire_exploiter', 'La faire exploiter par une entreprise de travaux forestiers'],
    ['vendre_par_qualite', 'Vendre les lots par qualité'],
    ['monter_son_equipe', 'Monter sa propre équipe'],
  ],
  transporteur: [
    ['acheter_camion', 'Acheter un camion grumier'],
    ['vendre_premier_voyage', 'Vendre un premier voyage'],
    ['remplir_une_semaine', 'Remplir une semaine complète de voyages'],
    ['acheter_deuxieme_camion', 'Acheter un deuxième camion'],
  ],
};

export function rolesDEntree(): RoleDEntree[] {
  return Object.keys(OBJECTIFS) as RoleDEntree[];
}

export function objectifsDuRole(role: RoleDEntree): Objectif[] {
  return OBJECTIFS[role].map(([id, texte]) => ({ id, texte, recompenseCentimes: 0 }));
}
