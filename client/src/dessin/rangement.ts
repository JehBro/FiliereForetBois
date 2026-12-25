// Ce que ce navigateur retient entre deux visites : des choix d'affichage, jamais la partie. S'il
// refuse de ranger, le choix vaut jusqu'au rechargement de la page.

export function lireLeRangement(cle: string): string | null {
  try {
    return localStorage.getItem(cle);
  } catch {
    return null;
  }
}

export function ranger(cle: string, valeur: string): void {
  try {
    localStorage.setItem(cle, valeur);
  } catch {
    // rien à faire : voir plus haut
  }
}
