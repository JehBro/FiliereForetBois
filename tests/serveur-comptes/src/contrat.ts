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
