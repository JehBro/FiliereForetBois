// Banc B4 : joueurs scriptés (D-0213, CADRAGE §7.4).
//
// Faux joueurs automatiques réservés aux tests, distincts des bots du jeu. Leurs scripts
// sont fixes, sans apprentissage ; leurs paramètres sont nommés (V9) :
// `ecart_achat_speculateur`, `ecart_vente_speculateur`, `duree_detention_speculateur`.

import { appliquerTaux, tauxEnDixMilliemes } from '../argent/argent';

export type ProfilScripte =
  | 'prudent'
  | 'speculateur'
  | 'integre'
  | 'capitaliseur'
  | 'tricheur_reventes'
  | 'tricheur_auto_transactions'
  | 'tricheur_coupes_illicites';

export const PROFILS_HONNETES: ProfilScripte[] = ['prudent', 'speculateur', 'integre', 'capitaliseur'];

// V2 et V6 : cinq profils, le tricheur jouant ses trois attaques dans des parties séparées.
export function profils(): ProfilScripte[] {
  return [...PROFILS_HONNETES, 'tricheur_reventes', 'tricheur_auto_transactions', 'tricheur_coupes_illicites'];
}

// V3 : le prudent achète au plus à l'indice et met un prix de retrait égal à l'indice.
export function prudentAchete(prix: number, indice: number): boolean {
  return prix <= indice;
}

export function prudentPrixDeRetrait(indice: number): number {
  return indice;
}

// V4 : indice × (1 − écart) à l'achat, indice × (1 + écart) à la vente, au centime (D-0204).
export function speculateurPrixDAchat(indice: number, ecartAchat: number): number {
  return appliquerTaux(indice, tauxEnDixMilliemes(1 - ecartAchat));
}

export function speculateurPrixDeVente(indice: number, ecartVente: number): number {
  return appliquerTaux(indice, tauxEnDixMilliemes(1 + ecartVente));
}

export function speculateurPeutRevendre(jourAchat: number, jour: number, dureeDetentionJours: number): boolean {
  return jour - jourAchat >= dureeDetentionJours;
}

// V5 : l'intégré prend d'abord sur ses forêts, le reste sur le marché.
export function integreApprovisionnement(besoin: number, disponibleSurSesForets: number): { sesForets: number; marche: number } {
  const sesForets = Math.min(besoin, Math.max(0, disponibleSurSesForets));
  return { sesForets, marche: besoin - sesForets };
}
