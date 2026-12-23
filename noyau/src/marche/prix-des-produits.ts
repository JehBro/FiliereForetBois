// Prix des sciages et du bois d'industrie (D-0293 P3 et P4).

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';

export type FamilleDeSciage = 'construction' | 'emballage' | 'menuiserie' | 'exterieur' | 'divers';

export interface VenteDeSciages {
  essence: string;
  groupe: 'resineux' | 'feuillus' | 'peuplier';
  choix: 1 | 2 | 3 | 4; // constante : les quatre choix de sciage
  enExterieur: boolean;
}

const POUR_L_EXTERIEUR = ['douglas', 'meleze', 'chataignier'];
const POUR_LA_MENUISERIE = ['chene', 'hetre', 'frene', 'chataignier'];
const DERNIER_BON_CHOIX = 2; // constante : D-0293 P3, « choix 1 et 2 »

// D-0293 P3. Un feuillu de bon choix hors des quatre essences de menuiserie va en divers.
export function familleDeSciage({ essence, groupe, choix, enExterieur }: VenteDeSciages): FamilleDeSciage {
  if (enExterieur && POUR_L_EXTERIEUR.includes(essence)) return 'exterieur';
  if (groupe === 'peuplier') return 'emballage';
  const bonChoix = choix <= DERNIER_BON_CHOIX;
  if (groupe === 'resineux') return bonChoix ? 'construction' : 'emballage';
  return bonChoix && POUR_LA_MENUISERIE.includes(essence) ? 'menuiserie' : 'divers';
}

export function creerPrixDesProduits(parametres: Parametres) {
  const reaction = lireTable(parametres, 'reaction_prix_sciages');
  const valeur = (cle: string) => valeurDeLaTable(reaction, cle, 'reaction_prix_sciages');
  const sensibilite = valeur('variation_prix') / valeur('pour_ecart');
  const maximum = valeur('max_par_mois');
  const prixMax = tauxEnDixMilliemes(lireNombre(parametres, 'prix_max_acheteurs_industrie'));

  return {
    // Écart positif : la demande dépasse l'offre, le prix monte.
    variationDeLIndiceDesSciages: (ecart: number): number => Math.max(-maximum, Math.min(maximum, ecart * sensibilite)),
    prixMaxAcheteurIndustrie: (indiceCourant: Centimes): Centimes => appliquerTaux(indiceCourant, prixMax),
  };
}
