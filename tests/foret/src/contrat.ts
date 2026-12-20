/**
 * Contrat attendu de la forêt (couche C1) — ce que les tests appellent.
 *
 * STATUT : PROPOSITION du fil de tests. Les COMPORTEMENTS viennent des décisions
 * citées dans chaque test ; les NOMS et la FORME ci-dessous peuvent changer, à
 * condition de mettre à jour ce fichier et `branchement.ts`.
 *
 * Grandeurs : le noyau compte en entiers à précision fixe (D-0136), dans une
 * unité choisie par la construction. Les tests ne la connaissent pas : ils
 * passent par `Grandeurs` pour écrire et lire des m³/ha.
 */

/** Volume à l'hectare, dans l'unité interne du noyau. */
export type VolumeParHa = number;

export interface ModuleGrandeurs {
  depuisM3ParHa(m3: number): VolumeParHa;
  versM3ParHa(volume: VolumeParHa): number;
}

/** Les 7 classes de diamètre de 10 cm : 10, 20, 30, 40, 50, 60, 70+ (D-0180, E113). */
export const NOMBRE_DE_CLASSES = 7;

/** Courbe `A × (1 − exp(−k × t))^c`, t = âge total en années (R03-05, D-0109). */
export interface CourbeParAge {
  A: number;
  k: number;
  c: number;
}

/** Répartition de la croissance entre les classes, pour une tranche (D-0180, I-0060 D3). */
export interface TrancheDeRepartition {
  /** Âge de référence de la tranche (années) en régulier, ou capital (m³/ha) en irrégulier. */
  reference: number;
  /** Part de la croissance qui va dans chaque classe ; somme = 1. */
  parts: number[];
}

/** Lois d'un type de peuplement : toutes leurs valeurs sont des PARAMÈTRES. */
export interface LoisDuType {
  courbeSurPied: CourbeParAge; // V(t)
  courbeProductionTotale: CourbeParAge; // P(t)
  facteurDensiteMax: number; // D-0124
  seuilSousDensite: number; // D-0121
  densiteOptimale: number; // D-0152 C2
  gainDensiteOptimale: number; // D-0152 C2
  repartitionCroissance: TrancheDeRepartition[];
}

export interface EtatParcelleReguliere {
  traitement: 'regulier' | 'taillis';
  ageJours: number;
  /** Production totale P depuis la dernière coupe rase. */
  productionTotale: VolumeParHa;
  /** Volume sur pied par classe de diamètre. */
  volumeParClasse: VolumeParHa[];
  /** Multiplicateur de fertilité, 1 pour la fertilité médiane du type (D-0176). */
  fertilite: number;
}

export interface EtatParcelleIrreguliere {
  traitement: 'irregulier';
  groupe: 'feuillus' | 'resineux';
  volumeParClasse: VolumeParHa[];
  fertilite: number;
}

/** Taux d'accroissement annuel par classe de capital (D-0189 T2). */
export interface TauxParCapital {
  /** Borne basse de la classe de capital, en m³/ha (0, 50, 100, …). */
  capitalMin: number;
  taux: number;
}

export interface ResultatDePas<E> {
  etat: E;
  /** Volume mort pendant le pas (auto-éclaircie), qui va au bois mort (D-0152). */
  mortalite: VolumeParHa;
}

/** Quatre types d'éclaircie (D-0202 E1) ; par le bas est le type par défaut (E7). */
export type ModeEclaircie = 'systematique' | 'par_le_bas' | 'par_le_haut' | 'mixte';

export interface ModuleCroissance {
  volumeCourbe(courbe: CourbeParAge, ageAnnees: number): VolumeParHa;
  volumeSurPied(etat: { volumeParClasse: VolumeParHa[] }): VolumeParHa;
  /** Facteur appliqué à l'accroissement de P selon la densité relative (sur-pied / plafond), D-0152 C2. */
  facteurDensite(densiteRelative: number, lois: LoisDuType): number;
  /** Part de croissance par classe à un âge donné, interpolée entre les tranches (I-0060 D3). */
  repartitionA(reference: number, tranches: TrancheDeRepartition[]): number[];
  /** Un pas mensuel en futaie régulière ou en taillis (R03-06, D-0183). */
  pasMensuelRegulier(
    etat: EtatParcelleReguliere,
    lois: LoisDuType,
    mois: { joursDuMois: number; effetAnnee: number },
  ): ResultatDePas<EtatParcelleReguliere>;
  /** Un pas mensuel en futaie irrégulière (R03-09, D-0189). */
  pasMensuelIrregulier(
    etat: EtatParcelleIrreguliere,
    taux: TauxParCapital[],
    tranches: TrancheDeRepartition[],
    mois: { joursDuMois: number; effetAnnee: number },
  ): ResultatDePas<EtatParcelleIrreguliere>;
  /**
   * Indice de la classe qui contient le diamètre moyen du peuplement. Les classes
   * au-dessus représentent l'étage dominant, celles en dessous l'étage dominé
   * (D-0202). Le mode de calcul du diamètre moyen n'est pas fixé par les tests.
   */
  classeDuDiametreMoyen(etat: { volumeParClasse: VolumeParHa[] }): number;
  /**
   * Éclaircie d'un volume donné : P ne change pas (D-0121), le type choisit les
   * classes (D-0202). `partHautMixte` = PARAMÈTRE `part_haut_mixte`, utile en mixte.
   * Un avertissement est rendu quand le volume demandé n'est pas disponible
   * pour ce type (D-0202 E3).
   */
  eclaircir<E extends EtatParcelleReguliere | EtatParcelleIrreguliere>(
    etat: E,
    volume: VolumeParHa,
    mode: ModeEclaircie,
    options?: { partHautMixte: number },
  ): { etat: E; preleveParClasse: VolumeParHa[]; avertissement?: string };
  /** Mortalité de fond de l'année, au taux déjà tiré pour cette parcelle (R03-15). */
  mortaliteDeFond<E extends EtatParcelleReguliere | EtatParcelleIrreguliere>(etat: E, tauxTire: number): ResultatDePas<E>;
  /** Coupe rase d'un taillis : l'âge repart de zéro, sans plantation (U-0061). */
  couperTaillisARas(etat: EtatParcelleReguliere): { etat: EtatParcelleReguliere; recolte: VolumeParHa };
  /** Passage du régulier à l'irrégulier : le capital vaut le sur-pied (D-0131, C-0003 point 17). */
  passerEnIrregulier(etat: EtatParcelleReguliere, groupe: 'feuillus' | 'resineux'): EtatParcelleIrreguliere;
  /** Tiges par hectare, déduites du volume moyen d'un arbre de chaque classe (I-0060 D1). */
  tigesParHa(etat: { volumeParClasse: VolumeParHa[] }, volumeMoyenArbreM3: number[]): number;
}

export interface ModuleClimat {
  /** Effet année d'une région : multiplicateur tiré autour de 1 avec la graine de la partie (D-0152 C1). */
  effetAnnee(grainePartie: number, region: string, annee: number, ecartEffetAnnee: number): number;
}
