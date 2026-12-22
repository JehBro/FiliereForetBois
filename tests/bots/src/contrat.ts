/**
 * Contrat attendu des règles de décision des bots (couche C4) — ce que les tests appellent.
 *
 * STATUT : PROPOSITION du fil de tests. Les COMPORTEMENTS viennent de D-0184 (règles d'I-0061,
 * validées « tout ok » le 2026-12-18) et des décisions citées dans chaque test ; les NOMS et la
 * FORME ci-dessous peuvent changer, à condition de mettre à jour ce fichier et `branchement.ts`.
 *
 * Ce lot teste les RÈGLES une à une, sous forme de fonctions pures. La fonction d'ensemble
 * `decider(vue, regle, parametres, tirage) -> commandes` (ARCHITECTURE §3) les assemble ; sa
 * forme de vue et de commandes n'est pas encore figée, elle n'est donc pas testée ici.
 *
 * Unités : argent en centimes entiers (D-0136), arrondi au centime le plus proche, moitié vers
 * le haut (D-0204) ; dates en jours de jeu (D-0183) ; volumes en m³ ; urgence, taux et parts entre 0 et 1.
 * Aucun PARAMÈTRE n'est figé ici : chaque fonction reçoit ses valeurs (tableau §16 d'I-0061).
 */

export type Centimes = number;
export type Jour = number;
export type IdActeur = number;

/** Source de hasard fournie par le socle (D-0136) : un réel uniforme dans [0, 1). */
export interface Tirage {
  uniforme(): number;
}

// ---------------------------------------------------------------- le moule commun (I-0061 §2, B0)

export type Cote = 'vendeur' | 'acheteur';

/** Ce qu'un bot sait de lui-même pour une chose à acheter ou à vendre. */
export interface Position {
  /** Le meilleur prix qu'il pense obtenir. */
  espoir: Centimes;
  /** Le pire prix qu'il accepte. */
  limite: Centimes;
  /** Combien il est pressé, entre 0 et 1. */
  urgence: number;
  /** Tiré une fois à la création : 0,5 « dur », 2 « conciliant » (S-0237). */
  caractere: number;
}

export type Reponse =
  | { action: 'refuse' }
  | { action: 'accepte' }
  | { action: 'contre_propose'; prix: Centimes };

export interface ModuleMoule {
  /** vendeur : E − (E − L) × u^(1/caractère) ; acheteur : E + (L − E) × u^(1/caractère). */
  prixDuMoment(cote: Cote, position: Position): Centimes;
  /** Hors limite : refus ; au moins aussi bon que le prix du moment : accord ; sinon contre-proposition au prix du moment (S-0238). */
  repondre(cote: Cote, position: Position, offre: Centimes): Reponse;
  /** indice × (1 ± ecartEspoir), au-dessus pour le vendeur, en dessous pour l'acheteur ; sans indice, depuis le prix de départ réel. */
  espoir(cote: Cote, indice: Centimes | null, prixDeDepart: Centimes, ecartEspoir: number): Centimes;
  /** Caractère tiré à la création dans la plage du type, uniformément sur le logarithme (D-0208 N3). */
  caractereALaCreation(caractereMin: number, caractereMax: number, tirage: Tirage): number;
  /** On retient la plus forte des urgences, ramenée entre 0 et 1. */
  urgenceRetenue(urgences: number[]): number;
}

// ---------------------------------------------------------------- limites et urgences par type (I-0061 §3, §11)

/** Ce qui fait la valeur d'usage d'1 m³ de grumes pour une scierie (B2), en centimes par m³. */
export interface ComptesDeSciage {
  rendementSciage: number;
  prixSciagesM3: Centimes;
  valeurConnexesM3: Centimes;
  coutSciageM3: Centimes;
  transportM3: Centimes;
  exploitationM3: Centimes;
  /** L'exploitation n'est comptée que pour un lot sur pied. */
  surPied: boolean;
}

export interface Couverture {
  stockM3: number;
  achetesNonLivresM3: number;
  contratsAttendusM3: number;
  consommationJourM3: number;
}

export interface ModuleLimites {
  /** B1 : estimation × (1 − remiseMax × u). */
  limiteProprietaire(estimation: Centimes, remiseMax: number, urgence: number): Centimes;
  /** B1 : la plus forte de besoin d'argent, bois menacé (alors 1), bois bord de route qui se dégrade. */
  urgenceProprietaire(u: { besoinArgent: number; boisMenace: boolean; degradation: number }): number;
  /** B2 : rendement × sciages + (1 − rendement) × connexes − sciage − transport − exploitation si sur pied. */
  valeurDUsage(comptes: ComptesDeSciage): Centimes;
  /** B2 : V − marge × (1 − u) + coutArretEvite × u. */
  limiteScierie(valeurDUsage: Centimes, margeCible: Centimes, coutArretEvite: Centimes, urgence: number): Centimes;
  /** B2 : frais fixes par jour / consommation par jour, en centimes par m³. */
  coutArretEvite(fraisFixesJour: Centimes, consommationJourM3: number): Centimes;
  /** B2 : (jours cible − jours couverts) / jours cible, entre 0 et 1. */
  urgenceStock(joursStockCible: number, couverture: Couverture): number;
  /** B3 : coût de revient × (1 − remiseMax × u). */
  limiteVenteDuStock(coutDeRevient: Centimes, remiseMax: number, urgence: number): Centimes;
  /** B4 : (prix extérieur − transport − frais) − marge × (1 − u). */
  limiteNegociant(prixExterieur: Centimes, transport: Centimes, frais: Centimes, margeCible: Centimes, urgence: number): Centimes;
  /** B6 : (coût fixe + coût au km × distance) × (1 + marge minimale). */
  limiteTransporteur(coutFixeVoyage: Centimes, coutKm: Centimes, distanceKm: number, margeMin: number): Centimes;
  /** B7 : 1 − file d'attente / file cible, entre 0 et 1. */
  urgenceETF(fileDAttente: number, fileCible: number): number;
  /** B15 : (seuil d'alerte − trésorerie) / seuil d'alerte, entre 0 et 1. */
  urgenceTresorerie(tresorerie: Centimes, seuilAlerte: Centimes): number;
}

// ---------------------------------------------------------------- séances sous pli (I-0061 §5, B9)

export interface LotCandidat {
  lot: number;
  limite: Centimes;
  offre: Centimes;
}

export interface ModuleSeanceBot {
  /** P0 + (L − P0)(n − 1)/n ; rien (null) si L < P0 (S-0239). */
  offreSousPli(limite: Centimes, plancher: Centimes, concurrents: number): Centimes | null;
  /** Lots choisis par marge espérée (L − offre) décroissante, sans dépasser le disponible. */
  choisirLots(candidats: LotCandidat[], disponible: Centimes): number[];
  /** Le vendeur fixe son prix de retrait caché égal à sa limite. */
  prixDeRetrait(limiteDuVendeur: Centimes): Centimes;
}

// ---------------------------------------------------------------- choisir ses clients (I-0061 §4, B8, D-0181)

export interface Demande {
  acheteur: IdActeur;
  volumeM3: number;
  prixUnitaire: Centimes;
  coutDuDelaiDePaiement: Centimes;
  risqueAcheteur: Centimes;
  bonusRelation: Centimes;
  sousContrat: boolean;
  /** Ancienneté de la relation, en jours : départage les égalités parfaites. */
  ancienneteRelationJours: number;
}

export interface Service {
  /** Demandes servies en entier. */
  servies: { acheteur: IdActeur; volumeM3: number }[];
  /** Demande qui ne pouvait être servie qu'en partie : contre-proposition sur le volume restant. */
  contrePropositions: { acheteur: IdActeur; volumeM3: number }[];
  nonServies: IdActeur[];
}

export interface OffreRecue {
  vendeur: IdActeur;
  prixUnitaire: Centimes;
  transportM3: Centimes;
  risque: Centimes;
  bonusRelation: Centimes;
}

export interface ModuleClients {
  /** prix − coût du délai de paiement − risque de l'acheteur + bonus de relation. */
  interet(demande: Demande): Centimes;
  /** Contrats d'abord, puis par intérêt décroissant tant qu'il y a du stock ; jamais de partage. */
  servir(stockM3: number, demandes: Demande[], tirage: Tirage): Service;
  /** L'acheteur classe les offres par coût rendu croissant : prix + transport + risque − relation. */
  classerOffres(offres: OffreRecue[]): IdActeur[];
}

// ---------------------------------------------------------------- gré à gré et contrats (I-0061 §6, §7)

export interface ModuleGreAGreBot {
  /** Prend l'initiative si l'urgence dépasse le seuil ; un propriétaire A1 jamais, sauf pour son bois de chauffage. */
  prendLInitiative(urgence: number, seuilInitiative: number, qui: { archetype: string; boisDeChauffage: boolean }): boolean;
  /** Les `max` partenaires les mieux classés. */
  destinataires(partenairesClasses: IdActeur[], propositionsMaxParTour: number): IdActeur[];
  /** Une proposition émise au tour t reste ouverte pendant `validite` tours, t compris. */
  propositionOuverte(tourDEmission: number, tourActuel: number, validiteTours: number): boolean;
  /** Pas de relance du même partenaire avant le délai. */
  peutRelancer(jourDeLEchec: Jour, jour: Jour, delaiRelanceJours: number): boolean;
  /** Une scierie propose un contrat si sa couverture contractuelle est sous la part visée. */
  doitProposerUnContrat(volumeSousContratM3: number, besoinAnnuelM3: number, partContratCible: number): boolean;
  /** Limite d'un vendeur pour un contrat : L × (1 − prime de sécurité). */
  limiteContrat(limite: Centimes, primeSecurite: number): Centimes;
  /** Rompt si ce qu'il gagne ailleurs dépasse la pénalité. */
  rompreLeContrat(gainAilleurs: Centimes, penalite: Centimes): boolean;
}

// ---------------------------------------------------------------- coupes, production, importation (I-0061 §8, §9)

export interface ModuleCoupes {
  /** 1 − (1 − taux sur 5 ans)^(1/60). */
  probabiliteMensuelleDeBase(tauxCinqAns: number): number;
  /** (indice / moyenne longue)^sensibilité. */
  facteurPrix(indice: Centimes, moyenneLongue: Centimes, sensibilite: number): number;
  /** Probabilité de base multipliée par les facteurs (mûr, prix, besoin, document de gestion, traits). */
  probabiliteDuMois(base: number, facteurs: number[]): number;
  /** A3, A4, forêt publique : report d'un an si l'indice est sous la moyenne de plus de la tolérance, avance d'un an au-dessus ; jamais au-delà du décalage maximal. Rend le nouveau décalage, en années (+ = report). */
  decalageDuPlan(decalageActuel: number, indice: Centimes, moyenneLongue: Centimes, tolerance: number, decalageMaxAns: number): number;
  /** A1 ne vend à un professionnel que si l'offre dépasse estimation × (1 + prime de sollicitation). */
  a1AccepteLaSollicitation(offre: Centimes, estimation: Centimes, primeSollicitation: number): boolean;
}

export interface ModuleProduction {
  /** Un poste de moins quand la marge est négative depuis `semainesSeuil` semaines ; un de plus quand elle redevient positive, sans dépasser le maximum. */
  postesDeLaSemaine(postes: number, postesMax: number, semainesDeMargeNegative: number, margeActuelle: Centimes, semainesSeuil: number): number;
  /** Importe quand le meilleur prix rendu du bassin dépasse le prix extérieur plus le transport. */
  importer(meilleurPrixRenduBassin: Centimes, prixExterieur: Centimes, transport: Centimes): boolean;
}

// ---------------------------------------------------------------- trésorerie, réputation, joueur absent (I-0061 §11, §12, §15)

export interface Revente {
  jourAchat: Jour;
  jourRevente: Jour;
  prixAchat: Centimes;
  prixRevente: Centimes;
  transforme: boolean;
}

export interface ReglagesJoueurAbsent {
  /** « Accepter si au moins X % de l'indice ». */
  limiteEnPartDeLIndice: number;
  espoirEnPartDeLIndice: number;
  caractere: 'dur' | 'moyen' | 'conciliant';
}

export interface ModuleComptesDuBot {
  /** trésorerie − plancher − engagements réservés, jamais négatif. */
  disponible(tresorerie: Centimes, plancher: Centimes, engagementsReserves: Centimes): Centimes;
  /** Sous le plancher, le bot n'achète plus que ce qui évite l'arrêt (urgence de stock à 1). */
  peutAcheter(tresorerie: Centimes, plancher: Centimes, urgenceStock: number): boolean;
  /** Revente rapide à forte marge sans transformation. */
  reventeSuspecte(revente: Revente, delaiReventeSuspect: number, margeReventeSuspecte: number): boolean;
  /** Sous le seuil, le bot refuse de traiter. */
  refuseDeTraiter(note: number, seuilRefus: number): boolean;
  /** Le joueur absent passe par le même moule, avec ses réglages à la place des paramètres de bot. */
  positionDuJoueurAbsent(
    reglages: ReglagesJoueurAbsent,
    indice: Centimes,
    urgence: number,
    caracteres: Record<ReglagesJoueurAbsent['caractere'], number>,
  ): Position;
}
