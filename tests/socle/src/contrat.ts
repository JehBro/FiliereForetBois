/**
 * Contrat attendu du socle (couche C0) — ce que les tests appellent.
 *
 * STATUT : PROPOSITION du fil de tests, non décidée. Les COMPORTEMENTS testés
 * viennent de décisions du fondateur (D-xxxx, citées dans chaque test). Les NOMS
 * et la FORME des fonctions ci-dessous sont une proposition : la construction
 * peut les changer, à condition de garder les comportements et de mettre à jour
 * ce seul fichier (et `branchement.ts`).
 *
 * Noms métier en français (D-0054).
 */

// ---------------------------------------------------------------------------
// Argent : centimes entiers (D-0136)
// ---------------------------------------------------------------------------

/** Un montant en centimes d'euro. Toujours un entier. */
export type Centimes = number;

export interface ModuleArgent {
  /** Construit un montant ; refuse tout nombre qui n'est pas un entier sûr. */
  centimes(valeur: number): Centimes;
  additionner(a: Centimes, b: Centimes): Centimes;
  soustraire(a: Centimes, b: Centimes): Centimes;
  /**
   * Applique un taux à un montant, arrondi au centime le plus proche, la moitié vers le haut (D-0204).
   * [CONTRAT PROPOSÉ] Le taux est en dix-millièmes (0,33 % = 33), pour calculer en entiers (D-0136).
   */
  appliquerTaux(montant: Centimes, tauxEnDixMilliemes: number): Centimes;
}

// ---------------------------------------------------------------------------
// Hasard : seule source d'aléa du noyau, à graine (D-0136, A-0002 §4)
// ---------------------------------------------------------------------------

/** État du générateur : données simples, sérialisables en JSON (photos, D-0138). */
export type EtatHasard = unknown;

export interface ModuleHasard {
  creerHasard(graine: number): EtatHasard;
  /** Tire un entier entre min et max inclus ; rend la valeur et le nouvel état. */
  tirerEntier(
    etat: EtatHasard,
    min: number,
    max: number,
  ): { valeur: number; etat: EtatHasard };
  /**
   * Graine propre à un objet et à une date (flou d'une prévision, erreur d'une
   * estimation) : ne dépend pas de l'ordre des lectures (ARCHITECTURE §3, règle 3).
   */
  deriverGraine(grainePartie: number, identiteObjet: string, jourDeJeu: number): number;
}

// ---------------------------------------------------------------------------
// Temps : calendrier de jeu (D-0038, D-0112, D-0125, D-0131)
// ---------------------------------------------------------------------------

/** Une date de jeu : nombre entier de jours depuis le 1er janvier de l'année 1 de la partie. */
export type JourDeJeu = number;

export interface PositionCalendrier {
  /** 1 à 12 */
  mois: number;
  /** 1 à 31 */
  jourDuMois: number;
}

export interface ModuleTemps {
  joursParAnnee(): number;
  /** Mois et jour du mois d'une date de jeu (sans l'année). */
  positionDansLAnnee(jour: JourDeJeu): PositionCalendrier;
  /** Numéro d'année de la partie (1 pour la première). */
  anneeDe(jour: JourDeJeu): number;
  estPremierJourDuMois(jour: JourDeJeu): boolean;
  estPremierJourDeLAnnee(jour: JourDeJeu): boolean;
  /** Nombre de jours du mois qui contient cette date (28 à 31, D-0183). */
  joursDuMois(jour: JourDeJeu): number;
  /** 0 = lundi … 6 = dimanche ; (jour + jour_semaine_depart) modulo 7 (D-0183). */
  jourDeLaSemaine(jour: JourDeJeu, parametres: Parametres): number;
  /** Année montrée au joueur : annee_affichee_depart + année de la partie - 1 (D-0183). */
  anneeAffichee(jour: JourDeJeu, parametres: Parametres): number;
  /**
   * Calendrier commun calé sur Paris, à la vitesse par défaut (D-0125, D-0131) :
   * position dans l'année de jeu à un instant réel donné (millisecondes UTC).
   */
  positionCommuneParis(instantUtcMs: number, parametres: Parametres): PositionCalendrier;
}

// ---------------------------------------------------------------------------
// Horloge réelle (bord, côté serveur) : vitesses, pause, absence (D-0147 à D-0150)
// ---------------------------------------------------------------------------

/** Vitesse en années de jeu par jour réel (`annees_de_jeu_par_jour_reel`). */
export type Vitesse = number;

/** Une commande de changement de vitesse, à inscrire au journal (D-0138, U-0125). */
export interface CommandeDeVitesse {
  type: 'changement_de_vitesse';
  instantReelMs: number;
  jourDeJeu: JourDeJeu;
  ancienneVitesse: Vitesse;
  nouvelleVitesse: Vitesse;
  motif: 'joueur' | 'absence' | 'retour';
}

/**
 * État de l'horloge d'une partie. La création et chaque réglage de vitesse
 * comptent comme une requête du joueur (point de départ de `delai_absence`).
 */
export type Horloge = unknown;

export interface ModuleHorloge {
  /**
   * Horloge d'une partie qui démarre à l'instant donné. À la vitesse par défaut,
   * sa position dans l'année suit le calendrier commun de Paris (D-0125).
   */
  creerHorloge(instantCreationMs: number, parametres: Parametres): Horloge;
  /** Date de jeu atteinte à l'instant donné (jours entiers écoulés). */
  dateCible(horloge: Horloge, maintenantServeurMs: number): JourDeJeu;
  /**
   * Vitesses réglées par le joueur (D-0148) : vitesse connectée dans [0, vitesse_max]
   * (pause permise, D-0149), vitesse d'absence dans [vitesse_min_absence, vitesse_max].
   */
  reglerVitesses(
    horloge: Horloge,
    maintenantServeurMs: number,
    reglage: { vitesseConnecte: Vitesse; vitesseAbsence: Vitesse },
    parametres: Parametres,
  ): { horloge: Horloge; commandes: CommandeDeVitesse[] };
  /**
   * À chaque requête du joueur : si la précédente date de plus de `delai_absence`,
   * le passage à la vitesse d'absence est daté a posteriori (U-0125).
   */
  noterRequete(
    horloge: Horloge,
    maintenantServeurMs: number,
    parametres: Parametres,
  ): { horloge: Horloge; commandes: CommandeDeVitesse[] };
}

// ---------------------------------------------------------------------------
// Paramètres (bord) : fichier sourcé, versionné, surcharges en monde d'essai (D-0139)
// ---------------------------------------------------------------------------

export interface EntreeParametre {
  nom: string;
  valeur: unknown;
  unite: string;
  /** « S-xxxx », « à dire d'expert », « provisoire » ou « sans source » ; jamais vide (M00-1). */
  source: string;
  version: string;
  decision?: string;
  statut?: 'provisoire' | 'calé';
  /** global | scenario | partie (ARCHITECTURE §8.4). Seuls les paramètres « scenario » se règlent par scénario. */
  portee?: 'global' | 'scenario' | 'partie';
}

export interface FichierParametres {
  version: string;
  entrees: EntreeParametre[];
}

/** Paramètres prêts à l'emploi pour le noyau : nom → valeur, plus la version. */
export interface Parametres {
  version: string;
  valeurs: Record<string, unknown>;
}

export interface Surcharge {
  nom: string;
  valeur: unknown;
}

export interface ModuleParametres {
  /** Rend la liste des erreurs ; vide si le fichier est valide. */
  validerFichier(fichier: FichierParametres): string[];
  /**
   * Paramètres effectifs d'une partie : une partie publique ne lit jamais une
   * surcharge ; une partie d'essai les applique (D-0139). Un scénario peut fixer
   * ses propres valeurs, seulement pour les paramètres de portée « scenario »
   * (D-0183 : jour_semaine_depart, annee_affichee_depart).
   */
  parametresEffectifs(
    fichier: FichierParametres,
    mode: 'publique' | 'essai',
    surcharges: Surcharge[],
    valeursDuScenario?: Surcharge[],
  ): Parametres;
}

// ---------------------------------------------------------------------------
// Ordonnanceur et noyau : avancer jour par jour, rattrapage en tranches (D-0038, D-0119)
// ---------------------------------------------------------------------------

/**
 * Rythmes d'un module (ARCHITECTURE §5.2, §5.3, D-0215 J1). Ordre d'une journée :
 * 1. pas annuel, mensuel, puis hebdomadaire ; 2. aléas ; 3. commandes du joueur ;
 * 4 à 12. modules journaliers, dans l'ordre de leur étape.
 * [CONTRAT PROPOSÉ] Le pas hebdomadaire n'est pas global : il tombe le jour
 * `jour_plan_hebdo` de chaque acteur (D-0215 J3). Un module 'semaine' est donc appelé
 * chaque jour à l'étape 1, et n'agit que pour les acteurs dont c'est le jour.
 */
export type Rythme = 'annee' | 'mois' | 'semaine' | 'alea' | 'jour';

/** Étapes 4 à 12 d'une journée (D-0215 J1). */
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

export const ORDRE_DES_ETAPES: EtapeDuJour[] = [
  'bots',
  'reglementation',
  'marche',
  'contrats',
  'exploitation',
  'transport_et_stocks',
  'scierie',
  'economie',
  'journal',
];

export interface Evenement {
  jourDeJeu: JourDeJeu;
  type: string;
  [champ: string]: unknown;
}

export interface CommandeDatee {
  /** Identifiant croissant attribué à l'enregistrement de la commande. */
  id: number;
  jourDeJeu: JourDeJeu;
  type: string;
  [champ: string]: unknown;
}

/** L'état complet d'une partie : données simples, sérialisables en JSON. */
export interface EtatPartie {
  jourCourant: JourDeJeu;
  hasard: EtatHasard;
  modules: Record<string, unknown>;
  [champ: string]: unknown;
}

/** Ce qu'un module reçoit pour agir pendant un pas. */
export interface ContexteDePas {
  jourDeJeu: JourDeJeu;
  parametres: Parametres;
  /** Tirage dans le flux séquentiel de la partie (ordre fixe de l'ordonnanceur). */
  tirerEntier(min: number, max: number): number;
  /**
   * Tirage lié à un objet et à la date du pas (estimation, flou d'une prévision) :
   * graine dérivée par `deriverGraine`, indépendante du flux séquentiel et de
   * l'ordre des lectures (ARCHITECTURE §3 règle 3, §7).
   */
  tirerEntierPourObjet(identiteObjet: string, min: number, max: number): number;
  emettre(evenement: Omit<Evenement, 'jourDeJeu'>): void;
}

/**
 * Un module du noyau tel que l'ordonnanceur le voit. Les tests y branchent des
 * « modules témoins » ; le jeu y branchera croissance, marché, transport, etc.
 */
export interface ModuleDuNoyau {
  nom: string;
  rythme: Rythme;
  /** Pour un module journalier : son étape dans la journée (D-0215 J1). */
  etape?: EtapeDuJour;
  agir(etatDuModule: unknown, contexte: ContexteDePas): unknown;
  /** Applique une commande du joueur qui concerne ce module (facultatif). */
  appliquerCommande?(etatDuModule: unknown, commande: CommandeDatee, contexte: ContexteDePas): unknown;
  etatInitial(): unknown;
}

export interface ResultatAvancer {
  etat: EtatPartie;
  evenements: Evenement[];
}

export interface ResultatTranche extends ResultatAvancer {
  termine: boolean;
}

export interface ModuleOrdonnanceur {
  etatInitial(modules: ModuleDuNoyau[], graine: number, jourDeDepart: JourDeJeu): EtatPartie;
  /** avancer(etat, commandes, date_cible, parametres) -> (nouvel_etat, evenements) (ARCHITECTURE §3). */
  avancer(
    modules: ModuleDuNoyau[],
    etat: EtatPartie,
    commandes: CommandeDatee[],
    dateCible: JourDeJeu,
    parametres: Parametres,
  ): ResultatAvancer;
  /** Avance d'au plus `budgetEnJours` jours puis s'arrête entre deux jours (D-0119). */
  avancerUneTranche(
    modules: ModuleDuNoyau[],
    etat: EtatPartie,
    commandes: CommandeDatee[],
    dateCible: JourDeJeu,
    parametres: Parametres,
    budgetEnJours: number,
  ): ResultatTranche;
  /** Empreinte stable de l'état (identique pour deux états égaux, quel que soit l'ordre des clés). */
  empreinte(etat: EtatPartie): string;
}

// ---------------------------------------------------------------------------
// Partie (bord) : photos + journal des commandes, versions (D-0138, D-0140)
// ---------------------------------------------------------------------------

export interface Photo {
  jourDeJeu: JourDeJeu;
  etat: EtatPartie;
  empreinte: string;
  versionParametres: string;
  /** Version des règles (du noyau) : D-0140 rejoue le passé avec l'ancienne version. */
  versionRegles: string;
}

/** Une nouvelle version des règles et/ou des paramètres (D-0140). */
export interface NouvelleVersion {
  versionRegles: string;
  parametres: Parametres;
  /** Liste des modules de la nouvelle version (peut différer de l'ancienne). */
  modules: ModuleDuNoyau[];
  /** Conversion de l'état si sa forme change (facultative). */
  migration?: (etat: EtatPartie) => EtatPartie;
}

export interface Sauvegarde {
  photos: Photo[];
  /** Toutes les commandes : joueur et changements de vitesse. */
  journalDesCommandes: CommandeDatee[];
}

export interface ModulePartie {
  /**
   * Fait avancer une partie en prenant une photo tous les `intervalle_photo`
   * jours de jeu (PARAMÈTRE) et en gardant le journal des commandes. Prend aussi
   * une photo à la date atteinte (D-0119 : état sauvegardé à la fin de chaque
   * tranche) ; la date courante d'une sauvegarde est celle de sa dernière photo.
   */
  jouer(
    modules: ModuleDuNoyau[],
    sauvegarde: Sauvegarde,
    nouvellesCommandes: CommandeDatee[],
    dateCible: JourDeJeu,
    parametres: Parametres,
  ): Sauvegarde;
  /**
   * Recharge la dernière photo antérieure ou égale à la date (à date égale, la plus
   * récemment prise, donc celle de la nouvelle version), puis rejoue les commandes.
   */
  restaurer(
    modules: ModuleDuNoyau[],
    sauvegarde: Sauvegarde,
    dateCible: JourDeJeu,
    parametres: Parametres,
  ): EtatPartie;
  /**
   * Nouvelle version des règles ou des paramètres (D-0140) : photo à la date du
   * jour avec l'ancienne version, migration éventuelle, puis nouvelle version.
   */
  changerDeVersion(
    anciensModules: ModuleDuNoyau[],
    sauvegarde: Sauvegarde,
    jourDuChangement: JourDeJeu,
    ancienneVersionParametres: Parametres,
    nouvelleVersion: NouvelleVersion,
  ): Sauvegarde;
  /**
   * Une commande datée d'un jour déjà calculé (avant la date courante de la sauvegarde) est refusée avec son motif ;
   * au rejeu d'un journal (mode test, recalcul d'un feedback), elle est acceptée à sa date d'origine (D-0228 S2).
   */
  recevoir(sauvegarde: Sauvegarde, commande: CommandeDatee, rejeu: boolean): { acceptee: true } | { acceptee: false; motif: string };
}

// ---------------------------------------------------------------------------
// Journal des événements (U-0055)
// ---------------------------------------------------------------------------

export interface ModuleJournal {
  filtrerParType(evenements: Evenement[], type: string): Evenement[];
  /** Événements de la période [debut, fin] : base du résumé d'absence. */
  periode(evenements: Evenement[], debut: JourDeJeu, fin: JourDeJeu): Evenement[];
}

/**
 * [PROPOSITION ARCHITECTURE] (ARCHITECTURE §5.5, PR #32) pour les projections de D-0265 et D-0267 :
 * fonction pure du noyau, qui ne lit que la vue, ne tire aucun aléa (effet année neutre, ni aléa ni bot)
 * et n'écrit rien dans l'état. Elle tourne dans le navigateur.
 */
export interface ModuleProjection {
  projeter(vue: unknown, objet: string, horizonAnnees: number, hypotheses: Record<string, unknown>): number[];
}

/**
 * [PROPOSITION ARCHITECTURE] (ARCHITECTURE, PR #49) et D-0302 : la vue d'une parcelle (connaissance.vue) ne transmet jamais
 * le volume ni les diamètres courants, même au propriétaire ; seulement la dernière expertise, figée et datée,
 * et des classes d'affichage calculées par le serveur. `projeter()` part de cette expertise.
 */
export interface EtatCourantDeParcelle {
  id: string;
  volumeM3: number;
  volumesParClasseDeDiametre: Record<string, number>;
}

export interface ExpertiseFigee {
  jour: number;
  volumeM3: number;
  volumesParClasseDeDiametre: Record<string, number>;
}

export interface VueDeParcelle {
  id: string;
  expertise: ExpertiseFigee | null;
  classesDAffichage: Record<string, string>;
}

export interface ModuleConnaissance {
  vueDeParcelle(etat: EtatCourantDeParcelle, derniereExpertise: ExpertiseFigee | null, demandeurEstProprietaire: boolean): VueDeParcelle;
}
