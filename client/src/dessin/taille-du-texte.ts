// La taille du texte, rangée dans ce navigateur : elle dépend de l'écran, pas du compte.

import { tailleRangee } from '../vues/compte';
import { lireLeRangement, ranger } from './rangement';

const CLE = 'taille_du_texte';

export const tailleDuTexte = (): number => tailleRangee(lireLeRangement(CLE));

// Toutes les tailles de la feuille de style sont en rem : elles suivent celle de la page.
export function appliquerLaTailleDuTexte(taille = tailleDuTexte()): void {
  document.documentElement.style.fontSize = `${taille * 100}%`;
}

export function choisirLaTailleDuTexte(taille: number): void {
  appliquerLaTailleDuTexte(taille);
  ranger(CLE, String(taille));
}
