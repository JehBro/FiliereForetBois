// La taille du texte, rangée dans ce navigateur : elle dépend de l'écran, pas du compte.

import { tailleRangee } from '../vues/compte';

const CLE = 'taille_du_texte';

export function tailleDuTexte(): number {
  try {
    return tailleRangee(localStorage.getItem(CLE));
  } catch {
    return 1; // rangement refusé par le navigateur
  }
}

// Toutes les tailles de la feuille de style sont en rem : elles suivent celle de la page.
export function appliquerLaTailleDuTexte(taille = tailleDuTexte()): void {
  document.documentElement.style.fontSize = `${taille * 100}%`;
}

export function choisirLaTailleDuTexte(taille: number): void {
  appliquerLaTailleDuTexte(taille);
  try {
    localStorage.setItem(CLE, String(taille));
  } catch {
    // le choix vaut alors jusqu'au rechargement de la page
  }
}
