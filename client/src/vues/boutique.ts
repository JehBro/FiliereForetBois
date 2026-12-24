// La boutique (D-0312) : tout le parcours d'un achat, sauf le paiement. Le jeu est gratuit ; on
// ne demande jamais une donnée de paiement.

import type { OffreBoutique } from '../../../noyau/src/economie/parts-du-score';

export const etapesDuParcoursDAchat = (): string[] => ['boutique', 'formule', 'recapitulatif', 'moyen_de_paiement', 'remerciement'];
export const formulesDAchat = (): string[] => ['ponctuel', 'mensuel', 'annuel'];
export const moyensDePaiement = (): string[] => ['carte', 'paypal'];

// Ce que le joueur choisit à chaque étape : rien ne se saisit au clavier.
const CHAMPS: Record<string, string[]> = { boutique: ['offre'], formule: ['formule'], moyen_de_paiement: ['moyen'] };
export const champsDemandes = (etape: string): string[] => CHAMPS[etape] ?? [];

export const offreBoutiqueParDefaut = (): OffreBoutique => 'sans_avantage';

export const fenetreDeRemerciement = (lienSoutien: string): { texte: string; lien: string } => ({
  texte: 'Merci d’être allé jusqu’ici : pour l’instant le jeu est 100 % gratuit. Mais si vous voulez nous aider, rendez-vous sur',
  lien: lienSoutien,
});
