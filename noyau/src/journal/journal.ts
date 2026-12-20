// Journal des événements (U-0055) : lecture par type et par période.
// Le contenu du résumé d'absence n'est pas décidé ; on fournit seulement la
// sélection des événements d'une période, sur laquelle il s'appuiera.

// Ce qu'un module émet ; l'ordonnanceur y ajoute la date du pas.
export interface EvenementSansDate {
  type: string;
  [champ: string]: unknown;
}

export interface Evenement extends EvenementSansDate {
  jourDeJeu: number;
}

export function filtrerParType(evenements: Evenement[], type: string): Evenement[] {
  return evenements.filter((evenement) => evenement.type === type);
}

// Événements de la période [debut, fin], bornes comprises.
export function periode(evenements: Evenement[], debut: number, fin: number): Evenement[] {
  return evenements.filter((evenement) => evenement.jourDeJeu >= debut && evenement.jourDeJeu <= fin);
}
