/**
 * Contrat attendu de la partie assemblée (lot T9) : tous les modules du noyau branchés
 * ensemble dans l'ordonnanceur, et ce qu'on lit d'une partie pour la vérifier.
 *
 * STATUT : [CONTRAT PROPOSÉ] du fil de tests. Les COMPORTEMENTS viennent des décisions
 * citées dans chaque test (D-0136 déterminisme et centimes, D-0119 rattrapage en tranches,
 * D-0182 aucun prix fixé, D-0215 ordre de la journée, ARCHITECTURE §3 règle 6 grandeurs
 * entières, §5.2 et §5.3) ; les NOMS et la FORME peuvent changer.
 *
 * Les types de l'ordonnanceur reprennent ceux du socle (tests/socle/src/contrat.ts).
 */

export type Centimes = number;
export type JourDeJeu = number;

export interface Parametres {
  version: string;
  valeurs: Record<string, unknown>;
}

export type Rythme = 'annee' | 'mois' | 'semaine' | 'alea' | 'jour';

export type EtapeDuJour =
  | 'bots'
  | 'reglementation'
  | 'marche'
  | 'contrats'
  | 'exploitation'
  | 'transport_et_stocks'
  | 'scierie'
  | 'economie'
  | 'journal';

export interface Evenement {
  jourDeJeu: JourDeJeu;
  type: string;
  [champ: string]: unknown;
}

export interface CommandeDatee {
  id: number;
  jourDeJeu: JourDeJeu;
  type: string;
  [champ: string]: unknown;
}

export interface EtatPartie {
  jourCourant: JourDeJeu;
  modules: Record<string, unknown>;
  [champ: string]: unknown;
}

export interface ModuleDuNoyau {
  nom: string;
  rythme: Rythme;
  etape?: EtapeDuJour;
  [champ: string]: unknown;
}

export interface ModuleOrdonnanceur {
  avancer(
    modules: ModuleDuNoyau[],
    etat: EtatPartie,
    commandes: CommandeDatee[],
    dateCible: JourDeJeu,
    parametres: Parametres,
  ): { etat: EtatPartie; evenements: Evenement[] };
  avancerUneTranche(
    modules: ModuleDuNoyau[],
    etat: EtatPartie,
    commandes: CommandeDatee[],
    dateCible: JourDeJeu,
    parametres: Parametres,
    budgetEnJours: number,
  ): { etat: EtatPartie; evenements: Evenement[]; termine: boolean };
  empreinte(etat: EtatPartie): string;
}

/**
 * Bilan matière d'une partie depuis son début, en unité entière de volume du noyau
 * (ARCHITECTURE §3 règle 6) : les égalités sont exactes.
 */
export interface BilanMatiere {
  /** Bois rond en stock au départ (D-0042 : les stocks partent du réel). */
  stockInitial: number;
  /** Abattu en forêt (coupes, chablis récoltés). */
  abattu: number;
  /** Entré dans le bassin (importations). */
  entre: number;
  /** En stock à la date de la partie, partout (bord de route, dépôts, parcs). */
  enStock: number;
  /** Consommé par les usines (scieries, papeteries, énergie). */
  consomme: number;
  /** Sorti du bassin (exportations, négociants). */
  sorti: number;
  /** Perdu : rebut après dégradation, bois laissé sur place. */
  perdu: number;
}

export interface BilanArgent {
  /** Trésorerie de chaque acteur, joueur compris, au départ. */
  tresoreriesInitiales: Record<string, Centimes>;
  tresoreries: Record<string, Centimes>;
  /** Somme des flux avec l'extérieur du bassin (État, import, export, marché abstrait), entrées moins sorties. */
  fluxExterieurs: Centimes;
}

export interface Transaction {
  jourDeJeu: JourDeJeu;
  vendeur: string;
  acheteur: string;
  prixCentimes: Centimes;
}

export interface ModulePartieAssemblee {
  /** Tous les modules réels du noyau, avec leur rythme et leur étape (ARCHITECTURE §5.2, §5.3). */
  modules(): ModuleDuNoyau[];
  /** Paramètres de la version courante (fichier sourcé, D-0139). */
  parametres(): Parametres;
  /** Partie neuve sur le bassin commun (D-0137), au jour 0. */
  nouvellePartie(graine: number): EtatPartie;
  bilanMatiere(etat: EtatPartie): BilanMatiere;
  bilanArgent(etat: EtatPartie): BilanArgent;
  transactions(etat: EtatPartie): Transaction[];
}
