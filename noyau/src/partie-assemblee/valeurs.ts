// Valeurs que seule la partie complète lit.
//
// Celles de `ValeursAttendues` sont demandées par la remontée R-21 : le registre ne les
// donne pas encore. Elles sont lues par leur nom ; tant qu'elles manquent au fichier de
// paramètres, une partie complète refuse de démarrer. Aucune n'a de valeur par défaut.

import { depuisEuros, type Centimes } from '../argent/argent';
import { lireNombre, lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';
import type { ClasseQualite, GroupeDEssences } from '../supply/stocks';

export type TailleDeLigne = 'grande_canter' | 'moyenne' | 'petite_ruban';
export type Archetype = 'A1' | 'A2' | 'A3' | 'A4' | 'publique';
export type QualiteSciable = Exclude<ClasseQualite, 'rebut'>;

// À quoi sert une essence de l'inventaire (R-21, point 6).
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

export interface CalendrierDesSeances {
  mois_des_grandes: number[];
  // 0 = lundi ; la séance du mois tombe le premier de ces jours.
  jour_de_la_semaine: number;
  // D-0144 : le catalogue paraît avant la séance.
  publication_jours: number;
}

export interface ValeursAttendues {
  coutTransformationM3: Record<TailleDeLigne, Centimes>;
  correspondance: Record<string, CorrespondanceDEssence>;
  diametreExploitabiliteCm: Record<string, number>;
  ageCoupeTaillisAnnees: number;
  // A3, A4 et forêts publiques : part des unités coupées en 5 ans.
  rythmeCoupeUnites: Record<string, number>;
  // Part des lots mis en séance, par archétype.
  partEnSeance: Record<string, number>;
  seances: CalendrierDesSeances;
  diametreMinSciageCm: Record<'feuillus' | 'resineux', number>;
  prixBoisIndustrieT: Centimes;
  margeEquipes: number;
  penteCablePct: number;
}

export function lireValeursAttendues(p: Parametres): ValeursAttendues {
  const couts = lireTable(p, 'cout_transformation_m3');
  const cout = (ligne: TailleDeLigne) => depuisEuros(valeurDeLaTable(couts, ligne, 'cout_transformation_m3'));
  return {
    coutTransformationM3: { grande_canter: cout('grande_canter'), moyenne: cout('moyenne'), petite_ruban: cout('petite_ruban') },
    correspondance: lireValeur(p, 'correspondance_essences') as Record<string, CorrespondanceDEssence>,
    diametreExploitabiliteCm: lireTable(p, 'diametre_exploitabilite_cm'),
    ageCoupeTaillisAnnees: lireNombre(p, 'age_coupe_taillis_ans'),
    rythmeCoupeUnites: lireTable(p, 'rythme_coupe_unites_5_ans'),
    partEnSeance: lireTable(p, 'part_vente_en_seance'),
    seances: lireValeur(p, 'calendrier_seances') as CalendrierDesSeances,
    diametreMinSciageCm: lireValeur(p, 'diametre_min_sciage_cm') as ValeursAttendues['diametreMinSciageCm'],
    prixBoisIndustrieT: depuisEuros(lireNombre(p, 'prix_bois_industrie_t')),
    margeEquipes: lireNombre(p, 'marge_equipes_etf'),
    penteCablePct: lireNombre(p, 'pente_cable_pct'),
  };
}
