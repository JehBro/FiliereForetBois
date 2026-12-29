// Valeurs que seule la partie complète lit.
//
// Décidées par D-0288 et lues par leur nom dans le fichier de paramètres. Aucune n'a de
// valeur par défaut : s'il en manque une, la partie refuse de démarrer.

import { depuisEuros, type Centimes } from '../argent/argent';
import { lireNombre, lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';
import type { ClasseQualite, GroupeDEssences } from '../supply/stocks';

export const TAILLES_DE_LIGNE = ['petite_ruban', 'moyenne', 'grande_canter'] as const;
export type TailleDeLigne = (typeof TAILLES_DE_LIGNE)[number];
export type Archetype = 'A1' | 'A2' | 'A3' | 'A4' | 'publique';
export type QualiteSciable = Exclude<ClasseQualite, 'rebut'>;

// À quoi sert une essence de l'inventaire (D-0288 P6).
export interface CorrespondanceDEssence {
  // Clé de prix_reference_sur_pied ; null : pas de cote, le bois part en industrie.
  prix_sur_pied: string | null;
  // Clé de prix_reference_sciages pour chaque qualité ; null : essence non sciée.
  sciages: Record<QualiteSciable, string> | null;
  // Clé de rendement_sciage.
  rendement: string | null;
  degradation: GroupeDEssences;
  // Clé de densite_verte.
  densite_verte: string;
}

export interface ValeursDeLaPartie {
  coutTransformationM3: Record<TailleDeLigne, Centimes>;
  correspondance: Record<string, CorrespondanceDEssence>;
  diametreExploitabiliteCm: Record<string, number>;
  ageCoupeTaillisAnnees: number;
  // A3, A4 et forêts publiques : part des unités coupées en 5 ans.
  rythmeCoupeUnites: Record<string, number>;
  margeEquipes: number;
  coutDeDegagementHa: Centimes;
}

export function lireValeursDeLaPartie(p: Parametres): ValeursDeLaPartie {
  const couts = lireTable(p, 'cout_transformation_m3');
  const cout = (ligne: TailleDeLigne) => depuisEuros(valeurDeLaTable(couts, ligne, 'cout_transformation_m3'));
  return {
    coutTransformationM3: { grande_canter: cout('grande_canter'), moyenne: cout('moyenne'), petite_ruban: cout('petite_ruban') },
    correspondance: lireValeur(p, 'correspondance_essences') as Record<string, CorrespondanceDEssence>,
    diametreExploitabiliteCm: lireTable(p, 'diametre_exploitabilite_cm'),
    ageCoupeTaillisAnnees: lireNombre(p, 'age_coupe_taillis_ans'),
    rythmeCoupeUnites: lireTable(p, 'rythme_coupe_unites_5_ans'),
    margeEquipes: lireNombre(p, 'marge_equipes_etf'),
    coutDeDegagementHa: depuisEuros(lireNombre(p, 'cout_degagement_ha')),
  };
}
