// Ce que la partie retient des visites du joueur, pour lui raconter son absence (V10, D-0268).
// N'agit que sur l'affichage : le noyau n'en sait rien.

export interface Visite {
  jour: number;
  tresorerieCentimes: number;
  valeurNetteCentimes: number;
}

export interface Visites {
  // Ce que le joueur a vu en dernier.
  derniere: Visite | null;
  // Avant l'absence dont le résumé n'a pas encore été lu ; null s'il n'y a rien à raconter.
  retourDepuis: Visite | null;
  // Départ du filtre « depuis ma dernière visite » du journal.
  absentDepuis: number | null;
}

export const AUCUNE_VISITE: Visites = { derniere: null, retourDepuis: null, absentDepuis: null };

// Une seconde absence avant d'avoir lu le résumé prolonge la première.
export function noterAbsence(visites: Visites): Visites {
  const retourDepuis = visites.retourDepuis ?? visites.derniere;
  return { ...visites, retourDepuis, absentDepuis: retourDepuis?.jour ?? null };
}

export const noterLecture = (visites: Visites, vue: Visite): Visites => ({ ...visites, derniere: vue });

export const noterResumeLu = (visites: Visites): Visites => ({ ...visites, retourDepuis: null });
