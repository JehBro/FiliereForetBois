// Les prêteurs du jeu (D-0311) : chacun est une fiche de `catalogue_preteurs`. En janvier, une
// seule, la banque ; en ajouter un, c'est ajouter une fiche, sans toucher aux règles.

import type { Centimes } from '../argent/argent';
import { lireValeur, type Parametres } from '../parametres';
import { emprunterPourAcheter } from './dette';

export interface FicheDePreteur {
  public: string;
  objets: string;
  // S'ajoute au taux du moment.
  ecart_taux: number;
  plafond_part_actifs: number;
  duree_ans: [min: number, max: number];
  differe_mois: number;
  garantie: string;
  adossement: string | null;
}

const PRETEUR_DU_JEU = 'banque';

export function ficheDuPreteur(catalogue: Record<string, FicheDePreteur>, preteur: string): FicheDePreteur {
  const fiche = catalogue[preteur];
  if (fiche === undefined) throw new RangeError(`prêteur absent du catalogue : ${preteur}`);
  return fiche;
}

export const laBanque = (p: Parametres): FicheDePreteur => ficheDuPreteur(lireValeur(p, 'catalogue_preteurs') as Record<string, FicheDePreteur>, PRETEUR_DU_JEU);

// D-0256 : l'actif acheté compte dans le gage.
export const emprunterAupres = (fiche: FicheDePreteur, dette: Centimes, montant: Centimes, valeurDesActifs: Centimes, prixDeLActif: Centimes): Centimes =>
  emprunterPourAcheter(dette, montant, valeurDesActifs, prixDeLActif, fiche.plafond_part_actifs);

export const dureeAcceptee = ({ duree_ans: [min, max] }: FicheDePreteur, annees: number): boolean => annees >= min && annees <= max;

// D-0314 P1 : ce que la banque avance à qui achète une scierie, pour son premier bois.
export const creditDeTresorerieScierie = (achatsDeBoisMensuels: Centimes, mois: number): Centimes => Math.round(achatsDeBoisMensuels * mois);
