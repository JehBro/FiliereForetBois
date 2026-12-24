/**
 * Contrat attendu du serveur de partie, des comptes et du mode test (couche C5) — ce que les tests appellent.
 *
 * STATUT : PROPOSITION du fil de tests. Les COMPORTEMENTS viennent des décisions et des stories
 * validées citées dans chaque test (D-0051, D-0058, D-0062, D-0074, D-0119, D-0134, D-0138, D-0139,
 * D-0147 à D-0150, D-0170 avec les stories U-0002 à U-0017) ; les NOMS et la FORME ci-dessous
 * peuvent changer, à condition de mettre à jour ce fichier et `branchement.ts`.
 *
 * Tout est écrit en fonctions qui reçoivent l'état et l'heure, et rendent le nouvel état : le
 * Worker et le Durable Object de Cloudflare (D-0057) ne font que les appeler. Les tests tournent
 * donc sans Cloudflare, sans service d'envoi d'e-mails et sans horloge réelle.
 *
 * Unités : instants réels en millisecondes ; dates de jeu en jours (D-0183) ; vitesses en jours de
 * jeu par jour réel (365 = une année de jeu en 24 h, la vitesse par défaut de D-0147).
 */

export type InstantReel = number; // millisecondes
export type IdCompte = string;
export type Jeton = string;

// ---------------------------------------------------------------- comptes (D-0058, D-0062, D-0074, D-0170)

export type Role = 'joueur' | 'administrateur';

export interface ParametresComptes {
  dureeValiditeLienMs: number; // `duree_validite_lien`
  dureeSessionMs: number; // `duree_session`
  limiteLiensParHeure: number; // `limite_liens_par_heure`, par adresse
  delaiEffacementMs: number; // `delai_effacement`
  versionConditions: string; // version en vigueur des conditions d'utilisation
}

/** Un e-mail que le serveur demande au service d'envoi de partir. */
export interface Envoi {
  a: string;
  jeton: Jeton;
  motif: 'activation' | 'connexion' | 'confirmation_adresse' | 'avis_changement_adresse';
}

/** État opaque des comptes : les tests ne lisent que ce que les fonctions rendent. */
export interface EtatComptes {
  [cle: string]: unknown;
}

export interface Resultat {
  etat: EtatComptes;
  /** Ce que l'écran affiche au demandeur. */
  reponse: string;
  /** E-mails à envoyer (aucun quand rien ne doit partir). */
  envois: Envoi[];
}

export interface Ouverture {
  etat: EtatComptes;
  session: Jeton;
  compte: IdCompte;
}

/** Ce que l'administrateur voit d'un compte (U-0016). */
export interface FicheAdministrateur {
  compte: IdCompte;
  pseudonyme: string;
  suspendu: boolean;
  [cle: string]: unknown;
}

export interface EntreeJournalAdmin {
  auteur: IdCompte;
  action: string;
  compte: IdCompte;
  instant: InstantReel;
}

export interface Export {
  email: string;
  pseudonyme: string;
  partie: unknown;
  journal: unknown[];
}

export interface ModuleComptes {
  etatVide(): EtatComptes;
  /** U-0002, U-0004 : e-mail, pseudonyme, acceptation des conditions ; un lien d'activation part. */
  inscrire(etat: EtatComptes, email: string, pseudonyme: string, conditionsAcceptees: boolean, maintenant: InstantReel, p: ParametresComptes): Resultat;
  /** U-0006 : demande d'un lien de connexion ; même réponse affichée que l'adresse existe ou non. */
  demanderLien(etat: EtatComptes, email: string, maintenant: InstantReel, p: ParametresComptes): Resultat;
  /** Lien à usage unique et à durée limitée ; le premier lien confirme l'adresse (U-0003 fusionnée). */
  utiliserLien(etat: EtatComptes, jeton: Jeton, maintenant: InstantReel, p: ParametresComptes): Ouverture;
  /** Compte de la session, ou null si elle n'est plus valable. */
  compteDeLaSession(etat: EtatComptes, session: Jeton, maintenant: InstantReel, p: ParametresComptes): IdCompte | null;
  /** U-0008 : invalide la session de cet appareil. */
  deconnecter(etat: EtatComptes, session: Jeton): EtatComptes;
  /** U-0004 : une nouvelle version des conditions demande une nouvelle acceptation. */
  doitAccepterLesConditions(etat: EtatComptes, compte: IdCompte, versionEnVigueur: string): boolean;
  accepterLesConditions(etat: EtatComptes, compte: IdCompte, version: string, maintenant: InstantReel): EtatComptes;
  /** Version acceptée et date, conservées (U-0004). */
  acceptation(etat: EtatComptes, compte: IdCompte): { version: string; instant: InstantReel };
  /** U-0011 / M5 : la nouvelle adresse est confirmée par lien, l'ancienne est prévenue. */
  changerDAdresse(etat: EtatComptes, compte: IdCompte, nouvelEmail: string, maintenant: InstantReel, p: ParametresComptes): Resultat;
  emailDuCompte(etat: EtatComptes, compte: IdCompte): string | null;
  /** U-0013 : e-mail, pseudonyme, partie et journal, dans un format lisible. */
  exporter(etat: EtatComptes, compte: IdCompte, partie: unknown, journal: unknown[]): Export;
  /** U-0014 : suppression demandée (après confirmation, côté écran). */
  supprimer(etat: EtatComptes, compte: IdCompte, maintenant: InstantReel): EtatComptes;
  /** Efface ce qui doit l'être une fois les délais passés. */
  purger(etat: EtatComptes, maintenant: InstantReel, p: ParametresComptes): EtatComptes;
  /** Nom affiché dans l'historique partagé : le pseudonyme, ou « ancien joueur » après suppression. */
  nomAffiche(etat: EtatComptes, compte: IdCompte): string;
  /** U-0015 : deux rôles seulement. */
  role(etat: EtatComptes, compte: IdCompte): Role;
  nommerAdministrateur(etat: EtatComptes, compte: IdCompte): EtatComptes;
  /** U-0016 : réservé aux administrateurs, journalisé avec l'auteur et la date. */
  suspendre(etat: EtatComptes, auteur: IdCompte, compte: IdCompte, maintenant: InstantReel): EtatComptes;
  reactiver(etat: EtatComptes, auteur: IdCompte, compte: IdCompte, maintenant: InstantReel): EtatComptes;
  ficheAdministrateur(etat: EtatComptes, auteur: IdCompte, compte: IdCompte): FicheAdministrateur;
  journalAdministrateur(etat: EtatComptes): EntreeJournalAdmin[];
}

// ---------------------------------------------------------------- horloge de la partie (§5.1 de l'architecture, D-0147 à D-0150)

export interface Ancrage {
  /** Date de jeu au dernier changement de vitesse, en jours (fractionnaires). */
  dateJeu: number;
  /** Instant réel de ce changement. */
  instantReel: InstantReel;
  /** Jours de jeu par jour réel ; 0 = pause (D-0149). */
  vitesse: number;
}

export interface BornesDeVitesse {
  vitesseMinAbsence: number; // 0 : la pause est permise (D-0149)
  vitesseMax: number;
}

export interface ModuleHorloge {
  /** date de jeu au dernier changement + temps réel écoulé × vitesse. */
  dateDeJeu(ancrage: Ancrage, maintenant: InstantReel): number;
  /** Nouvel ancrage à la date de jeu du moment : aucun saut de date (D-0150) ; refusé hors des bornes (D-0148). */
  changerDeVitesse(ancrage: Ancrage, nouvelleVitesse: number, maintenant: InstantReel, bornes: BornesDeVitesse): Ancrage;
}

// ---------------------------------------------------------------- serveur de partie (D-0051, D-0119, D-0134, D-0138)

/**
 * Le noyau tel que le serveur le voit. Les tests en fournissent un faux, minuscule : ils vérifient
 * le serveur, pas les règles du jeu.
 */
export interface Noyau<Etat, Vue> {
  avancerUnJour(etat: Etat, jour: number, commandesDuJour: Commande[]): Etat;
  vue(acteur: string, etat: Etat): Vue;
  empreinte(etat: Etat): string;
}

export interface Commande {
  id: number;
  acteur: string;
  /** Jour de jeu auquel elle s'applique. */
  jour: number;
  contenu: unknown;
}

export interface Photo<Etat> {
  jour: number;
  etat: Etat;
}

export interface Partie<Etat> {
  etat: Etat;
  /** Dernier jour de jeu calculé. */
  jourCalcule: number;
  /** Journal de toutes les commandes datées (D-0138). */
  journal: Commande[];
  photos: Photo<Etat>[];
  /** Monde d'essai (D-0139) ou monde public. */
  essai: boolean;
}

export interface ModulePartie {
  /** Avance jour par jour vers `jourCible`, au plus `budgetJours` jours par appel (D-0119). Prend une photo tous les `intervallePhoto` jours (D-0138). */
  rattraper<E, V>(partie: Partie<E>, jourCible: number, budgetJours: number, noyau: Noyau<E, V>, intervallePhoto: number): Partie<E>;
  /** Inscrit une commande au journal ; elle s'appliquera le jour qu'elle porte. */
  recevoirCommande<E>(partie: Partie<E>, commande: Commande): Partie<E>;
  /** Recharge depuis la dernière photo et rejoue le journal jusqu'au jour calculé (D-0138). */
  recharger<E, V>(partie: Partie<E>, noyau: Noyau<E, V>): Partie<E>;
  /** Ce que le serveur envoie au navigateur : la vue de l'acteur, jamais l'état brut (D-0134 R1). */
  reponseAuNavigateur<E, V>(partie: Partie<E>, acteur: string, noyau: Noyau<E, V>): { jour: number; vue: V };
}

// ---------------------------------------------------------------- paramètres et mode test (D-0139)

export interface EntreeParametre {
  nom: string;
  valeur: number;
  unite: string;
  source: string;
  version: string;
}

export interface Surcharge {
  nom: string;
  valeur: number;
  auteur: IdCompte;
}

export interface MondeDeJeu {
  essai: boolean;
  surcharges: Surcharge[];
}

export interface ModuleModeTest {
  /** Valeur effective d'un paramètre : le fichier, sauf dans un monde d'essai où une surcharge prime. */
  valeur(fichier: EntreeParametre[], monde: MondeDeJeu, nom: string): number;
  /** Ajoute une surcharge : réservé aux administrateurs, refusé sur un monde public. */
  surcharger(monde: MondeDeJeu, nom: string, valeur: number, auteur: IdCompte, role: Role): MondeDeJeu;
  /** Crée un monde d'essai : réservé aux administrateurs. */
  creerMondeDEssai(role: Role): MondeDeJeu;
}

// ---------------------------------------------------------------- feedback localisé (D-0209, D-0210, I-0071)

export type CategorieRetour = 'bug' | 'incomprehension' | 'realisme_metier' | 'idee';

/** Où se trouvait le joueur, enregistré automatiquement (D-0209 R1). */
export interface Localisation {
  vue: string;
  objetSelectionne: string | null;
  dateDeJeu: number;
  versionRegles: string;
  zoom: number;
  positionCarte: { x: number; y: number };
}

/** Profondeur complète, par référence : de quoi recalculer l'état à l'identique (D-0210 S1). */
export interface ReferenceEtat {
  jourCalcule: number;
  jourPhoto: number;
  /** Nombre de commandes du journal prises en compte à cet instant. */
  positionJournal: number;
}

/** Instantané : la référence plus un extrait lisible, limité à ce que le joueur voit (D-0210 S2). */
export interface Instantane<V> {
  reference: ReferenceEtat;
  extrait: V;
}

export interface Image {
  source: 'capture_fenetre' | 'televersement';
  octets: number;
  donnees: string;
}

export interface Depot {
  compte: IdCompte;
  pseudonyme: string;
  groupes: string[];
  localisation: Localisation;
  categorie: CategorieRetour;
  texte: string;
  image: Image | null;
  instantane: Instantane<unknown>;
}

export interface ParametresRetours {
  tailleMaxCaptureOctets: number; // `taille_max_capture`, 300 Ko (D-0209 R2)
  retoursMaxParJour: number; // `retours_max_par_jour`, par compte
  dureeConservationRetoursMs: number; // `duree_conservation_retours`, 12 mois (R9)
}

/** Qui peut faire un feedback, et dans quelles vues (D-0209 R5 remplacée). */
export type Cible = { compte: IdCompte } | { groupe: string };

export interface RetourExporte {
  id: string;
  pseudonyme: string;
  categorie: CategorieRetour;
  texte: string;
  localisation: Localisation;
  extrait: unknown;
  avecImage: boolean;
}

export interface EtatRetours {
  [cle: string]: unknown;
}

export interface ModuleRetours {
  etatVide(): EtatRetours;
  /** Réservé aux administrateurs : ouvre le bouton à un joueur ou à un groupe, pour les vues listées. */
  autoriser(etat: EtatRetours, role: Role, cible: Cible, vues: string[]): EtatRetours;
  /** Par défaut, personne n'y a accès. */
  peutFaireUnFeedback(etat: EtatRetours, compte: IdCompte, groupes: string[], vue: string): boolean;
  /** Refusé hors accès, image trop lourde ou plafond du jour atteint. */
  deposer(etat: EtatRetours, depot: Depot, maintenant: InstantReel, p: ParametresRetours): { etat: EtatRetours; id: string };
  /** Réservé aux administrateurs : le fichier à déposer dans le projet de spécification (D-0209 R3, D-0210 S3). */
  exporter(etat: EtatRetours, role: Role): RetourExporte[];
  marquerTraite(etat: EtatRetours, id: string, maintenant: InstantReel): EtatRetours;
  /** Efface les feedbacks traités depuis plus de `duree_conservation_retours` (R9). */
  purger(etat: EtatRetours, maintenant: InstantReel, p: ParametresRetours): EtatRetours;
  /** La suppression du compte supprime ses feedbacks et leurs images (R8). */
  supprimerCeuxDuCompte(etat: EtatRetours, compte: IdCompte): EtatRetours;
  /** Références des feedbacks non traités : leurs photos et journal ne se purgent pas (S1). */
  referencesNonTraitees(etat: EtatRetours): ReferenceEtat[];
}

export interface ModuleInstantane {
  /** Instantané pris par le serveur au moment du feedback. */
  prendre<E, V>(partie: Partie<E>, acteur: string, noyau: Noyau<E, V>): Instantane<V>;
  /** Outil administrateur : recalcule l'état complet de ce moment à partir de la référence (S3). */
  recalculer<E, V>(partie: Partie<E>, reference: ReferenceEtat, noyau: Noyau<E, V>): E;
  /** Purge les photos anciennes en gardant les `garder` dernières et toutes celles qu'une référence protège. */
  purgerPhotos<E>(partie: Partie<E>, garder: number, protegees: ReferenceEtat[]): Partie<E>;
}

// ---------------------------------------------------------------- journal des échecs et difficultés (D-0209 R6, R7)

export type SorteDEchec = 'erreur' | 'commande_refusee' | 'calcul_trop_long' | 'deconnexion';

export interface EntreeTechnique {
  sorte: SorteDEchec;
  /** Rattachée à la partie, jamais à l'adresse e-mail. */
  partie: string;
  instant: InstantReel;
  /** Obligatoire pour une commande refusée. */
  motif?: string;
  detail?: string;
}

export type SorteDeDifficulte = 'ecran_abandonne' | 'action_annulee' | 'aide_ouverte' | 'refus_repete';

export interface ModuleJournalTechnique {
  consigner(journal: EntreeTechnique[], entree: EntreeTechnique): EntreeTechnique[];
  entreesDeLaPartie(journal: EntreeTechnique[], partie: string): EntreeTechnique[];
  /** Garde `duree_conservation_journal` (6 mois, S-0273). */
  purger(journal: EntreeTechnique[], maintenant: InstantReel, dureeConservationMs: number): EntreeTechnique[];
  /** Mesure anonyme : un compteur par vue et par sorte, sans aucun identifiant (D-0170 M11). */
  compterDifficulte(compteurs: Record<string, number>, sorte: SorteDeDifficulte, vue: string): Record<string, number>;
}

// ---------------------------------------------------------------- télémétrie agrégée (D-0118, D-0120, D-0170 M11)

/**
 * D-0118 : métriques de décision (retours, décisions après un retour, consignes laissées
 * avant départ) et métriques usuelles (sessions). La rétention à J1 et J7 demande de relier
 * les sessions d'un même joueur : sa forme anonyme n'est pas décidée, elle n'est pas testée.
 */
export type SorteDeMesure = 'retour_du_joueur' | 'decision_apres_retour' | 'consignes_avant_depart' | 'session';

/** Une mesure ne porte aucun identifiant : ni compte, ni e-mail, ni pseudonyme (D-0120, M11). */
export interface Mesure {
  sorte: SorteDeMesure;
  instant: InstantReel;
  /** Une durée en millisecondes ou un nombre, selon la sorte ; absente pour un simple compte. */
  valeur?: number;
}

export interface StatistiqueDeMesure {
  nombre: number;
  /** Moyenne des valeurs présentes ; absente s'il n'y en a aucune. */
  moyenne?: number;
}

export interface ModuleTelemetrie {
  mesurer(mesures: Mesure[], sorte: SorteDeMesure, instant: InstantReel, valeur?: number): Mesure[];
  /** Statistiques agrégées, réservées à l'éditeur, c'est-à-dire aux administrateurs (D-0120, M9). */
  statistiques(mesures: Mesure[], role: Role): Partial<Record<SorteDeMesure, StatistiqueDeMesure>>;
  /**
   * Efface ce qui a plus de `dureeConservationMois` mois ; refuse une durée de plus de
   * 25 mois (D-0170 M11). [CONTRAT PROPOSÉ] mois calendaires, en temps universel.
   */
  purger(mesures: Mesure[], maintenant: InstantReel, dureeConservationMois: number): Mesure[];
  /**
   * D-0312 : télémétrie agrégée du parcours d'achat : nombre de joueurs à chaque étape, offre et moyen de paiement choisis.
   * Sans identifiant de joueur dans le résultat. [CONTRAT PROPOSÉ] forme des passages.
   */
  parcoursDAchat(passages: { joueur: string; etape: string; formule?: string; moyen?: string }[]): {
    joueursParEtape: Record<string, number>;
    formules: Record<string, number>;
    moyens: Record<string, number>;
  };
}
