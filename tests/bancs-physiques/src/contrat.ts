/**
 * Contrat attendu du banc B2 « bancs physiques » (lot T10).
 *
 * Le banc fait tourner la forêt, les chantiers, le transport et la scierie sans joueur,
 * sur une parcelle ou sur le bassin, et compare ses mesures aux repères du CADRAGE §7.1 :
 * M03-x, M04-1 à M04-4, M05-1 à M05-6, M06-1 à M06-6, plus le repère de bois brûlé
 * (D-0218 B4). Il mesure aussi le budget de calcul par jour de jeu (ARCHITECTURE §10, O4).
 *
 * STATUT : les REPÈRES et leurs bornes viennent du CADRAGE (chapitre 5), de D-0240
 * (repères « environ » à ±25 %, graines, échec) et des décisions citées. La FORME (noms, façon de calculer chaque mesure) est un [CONTRAT PROPOSÉ].
 */

export type Volume = number;

/** Où tourne la mesure (CADRAGE §5, colonne « méthode »). */
export type SorteDeBanc = 'parcelle' | 'bassin' | 'chantiers' | 'saisonnier' | 'transport' | 'supply' | 'stocks' | 'scierie' | 'marche' | 'unitaire';

export interface Borne {
  min?: number;
  max?: number;
}

/**
 * Un repère du banc. `borne` absente : le repère est mesuré et affiché, mais pas jugé,
 * parce que sa valeur reste « à sourcer » (M06-4 à M06-6).
 */
export interface RepereB2 {
  /** Identifiant unique, par exemple 'M05-3 <50 km' ; préfixé par la métrique. */
  id: string;
  metrique: string;
  banc: SorteDeBanc;
  /** Ce qu'on compare à la borne. */
  nature: 'ecart_relatif' | 'valeur' | 'derive' | 'presence' | 'ordre';
  borne?: Borne;
  /** Valeur réelle de référence, quand il y en a une. */
  reference?: number;
  unite?: string;
}

export interface SemaineDeLivraison {
  planM3: Volume;
  livreM3: Volume;
  /** Volumes par sorte (essence, longueur, âge de coupe), plan puis livré. */
  planParSorte: Record<string, Volume>;
  livreParSorte: Record<string, Volume>;
}

export interface Voyage {
  distanceKm: number;
  coutCentimes: number;
  volumeM3: Volume;
}

export interface ArriveesDUneHeure {
  /** 1 = lundi … 7 = dimanche (une semaine de jeu commence le lundi, D-0215 J3). */
  jourSemaine: number;
  heure: number;
  camions: number;
}

export type ValeurMesuree = number | boolean | null;

/** D-0240 B6 : `graines_banc_b2` = 20, `part_parties_b2` = 0,8. */
export interface ParametresBancB2 {
  graines: number;
  partDesParties: number;
}

export interface VerdictB2 {
  repere: string;
  /** Médiane des parties (nombre), ou part des parties à vrai (présence, ordre). */
  mediane: number | null;
  /** Part des parties dont la valeur est dans la borne. */
  partDansLaBorne: number | null;
  /** null : repère sans borne, affiché mais non jugé. */
  passe: boolean | null;
}

/** Inscription au journal des écarts (D-0177) : un repère en échec, avec sa raison. */
export interface EcartInscrit {
  repere: string;
  raison: string;
}

export interface ResultatDuBanc {
  /** Une valeur par identifiant de repère. */
  mesures: Record<string, number | boolean | null>;
  /** Évaluations de propositions par jour de jeu, mesurées (budget estimé à 3 000, ARCHITECTURE §5.4, O4). */
  evaluationsParJour: number;
}

export interface ModuleBancB2 {
  reperes(): RepereB2[];

  /** |simulé − référence| / référence. */
  ecartRelatif(simule: number, reference: number): number;
  /** Plus grand écart relatif au capital de départ, sur toutes les rotations (M03-7). */
  derive(capitalParRotation: number[]): number;
  /**
   * Écart plan / livré sur des semaines (M05-1) :
   * volume = Σ |livré − plan| / Σ plan ;
   * composition = moyenne des semaines de ½ Σ |part livrée − part prévue| par sorte.
   */
  ecartPlanLivre(semaines: SemaineDeLivraison[]): { volume: number; composition: number };
  /** Coût moyen en euros par m³ (Σ coût / Σ volume), par tranche de distance (M05-3). */
  coutAuM3ParTranche(voyages: Voyage[]): { sous50: number | null; de50a100: number | null; auDela: number | null };
  /** Le lundi matin et le vendredi après-midi ont moins d'arrivées par heure que la moyenne des heures ouvrées (M05-2). */
  creuxDuProfil(arrivees: ArriveesDUneHeure[]): { lundiMatin: boolean; vendrediApresMidi: boolean };
  /** Jours avant déclassement par classe de sensibilité : vrai si rapide < moyenne < lente (M05-6). */
  ordreDeDegradation(joursAvantDeclassement: { rapide: number; moyenne: number; lente: number }): boolean;

  /**
   * D-0240 B6 : un repère passe si la médiane des parties est dans la borne et si au moins
   * `partDesParties` des parties le sont. Une valeur absente est hors de la borne.
   */
  juger(repere: RepereB2, valeurs: ValeurMesuree[], parametres: ParametresBancB2): VerdictB2;
  /** D-0240 B5 : un repère en échec bloque la version, sauf s'il est inscrit au journal des écarts. */
  decisionDeVersion(verdicts: VerdictB2[], journal: EcartInscrit[]): { bloquee: boolean; enEchec: string[]; inscrits: string[] };

  /** Lance le banc complet, sans joueur, avec les paramètres de la version courante. */
  lancer(graine: number): ResultatDuBanc;
  /**
   * Banc à deux clients d'un même transporteur (M05-7) : capacité réservée chaque semaine,
   * et annulations retenues par la mémoire du transporteur pour le client qui annule.
   */
  deuxClients(semaines: number, annulationsParSemaineDeLAnnuleur: number): { fidele: number[]; annuleur: number[]; annulationsRetenues: number[] };
}
