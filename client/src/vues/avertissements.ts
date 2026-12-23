// Avertissement avant une action contestée (D-0161, D-0169 N2) : le jeu prévient, il ne
// refuse jamais. Le joueur confirme ou renonce.

export interface ActionContestee {
  motif: 'reglementation' | 'certification';
  regle: string;
  sanction: string;
  fiche: string;
}

export interface FenetreDAvertissement {
  motif: string;
  sanction: string;
  fiche: string;
  choix: ('confirmer' | 'renoncer')[];
}

const LIBELLE_DU_MOTIF: Record<ActionContestee['motif'], string> = {
  reglementation: 'Réglementation',
  certification: 'Certification',
};

export function fenetreDAvertissement(action: ActionContestee): FenetreDAvertissement {
  return {
    motif: `${LIBELLE_DU_MOTIF[action.motif]} : ${action.regle}`,
    sanction: action.sanction,
    fiche: action.fiche,
    choix: ['confirmer', 'renoncer'],
  };
}
