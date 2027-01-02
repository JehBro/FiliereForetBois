/**
 * Contrat attendu des règles de décision des bots (couche C4) — ce que les tests appellent.
 *
 * STATUT : PROPOSITION du fil de tests. Les COMPORTEMENTS viennent de D-0184 (règles d'I-0061,
 * validées « tout ok » le 2026-12-18) et des décisions citées dans chaque test ; les NOMS et la
 * FORME ci-dessous peuvent changer, à condition de mettre à jour ce fichier et `branchement.ts`.
 *
 * Ce lot teste les RÈGLES une à une, sous forme de fonctions pures, puis la fonction d'ensemble
 * `decider(vue, regle, tirage) -> commandes` (ARCHITECTURE §3) pour la famille des scieries.
 * Sa vue et ses commandes sont un [CONTRAT PROPOSÉ] ; ses comportements viennent de D-0184.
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
  /** D-0293 P6 : un besoin d'argent personnel met l'urgence au maximum (1) jusqu'à la prochaine vente. */
  urgenceBesoinDArgent(jour: Jour, debutDuBesoin: Jour, prochaineVente: Jour): number;
  /** D-0337 P2 : bois menacé (chablis, scolytes, dépérissement) : limite = sa valeur après la dégradation prévue, 0 s'il sera perdu ; sans plancher `remise_max_proprietaire`. */
  limiteDuBoisMenace(valeurApresDegradation: Centimes, seraPerdu: boolean): Centimes;
  /**
   * D-0346 P2 : un vendeur que rien ne presse ne descend jamais sous indice × (1 − `remise_max_proprietaire`) (70 % de l'indice),
   * quelles que soient les offres reçues (mémoire des offres, D-0337 P4) ; le bois menacé n'a pas ce plancher (D-0337 P2).
   * D-0346 (précision) : le plus grand de la limite calculée et de 0,7 × indice.
   */
  limiteBorneeParLePlancher(limiteCalculee: Centimes, indice: Centimes, remiseMax: number, boisMenace: boolean): Centimes;
}

// ---------------------------------------------------------------- séances sous pli (I-0061 §5, B9)

export interface LotCandidat {
  lot: number;
  limite: Centimes;
  offre: Centimes;
}

export interface ModuleSeanceBot {
  /** P0 + (L − P0)(n − 1)/n (S-0239) ; si L < P0, l'acheteur offre quand même L × (n − 1)/n (D-0343 P1). */
  offreSousPli(limite: Centimes, plancher: Centimes, concurrents: number): Centimes;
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
  /** D-0304 P8 : de gré à gré, une scierie offre ce qu'elle peut payer, dans la limite de sa trésorerie disponible, au lieu de renoncer. */
  offreDeLaScierie(limite: Centimes, tresorerieDisponible: Centimes): Centimes;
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
  /** D-0293 P11 : A3, A4 et forêts publiques paient le dégagement ; A1 et A2 acceptent le retard. */
  payeLeDegagement(archetype: 'A1' | 'A2' | 'A3' | 'A4' | 'publique'): boolean;
  /** D-0337 P5, D-0343 P3 : part des nouvelles coupes reportée = part des lots restés invendus ; le bois menacé est toujours mis en vente (0). */
  partDesNouvellesCoupesReportee(partDesLotsInvendus: number, boisMenace: boolean): number;
  /** D-0343 P3 : forêt publique, A3 et A4 : seules les coupes de l'unité de gestion où un lot est resté invendu sont reportées. */
  coupeDeLUniteReportee(lotInvenduDansLUnite: boolean, boisMenace: boolean): boolean;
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

// ─── Banc B3 « rejouer le passé » (D-0177, D-0211) ──────────────────────────
// Le banc fait tourner chaque scénario (Klaus, Scolytes, Corbières, puis le mégafeu de D-0212) avec
// plusieurs graines, mesure des faits marquants et les juge contre des bornes
// larges. Les scénarios eux-mêmes ne sont pas testés ici : ils restent à
// produire. Seuls se testent la liste des faits, les mesures sur une série,
// le jugement sur plusieurs parties et le blocage de la version.

/** 'megafeu' : SC4, après les trois scénarios de janvier (D-0212 F8). */
export type Scenario = 'klaus' | 'scolytes' | 'corbieres' | 'megafeu';

/**
 * D-0211 T8 : on compare des prix au m³, des proportions et des durées,
 * jamais des volumes absolus. Un fait de présence ou de cohérence se juge
 * par oui ou non.
 */
export type NatureDuFait = 'proportion' | 'duree_ans' | 'presence';

/** Bornes incluses ; une borne absente ne limite pas. */
export interface Borne {
  min?: number;
  max?: number;
}

export interface FaitMarquant {
  /** Repère de D-0211 : 'T2a' à 'T2f', 'T3a' à 'T3d', 'T4a' à 'T4c' ; de D-0212 : 'F7a' à 'F7c'. */
  id: string;
  scenario: Scenario;
  nature: NatureDuFait;
  /** Absente pour un fait de présence. */
  borne?: Borne;
  /** Repère réel et sa source, recopiés dans le bilan (D-0211 T7). */
  repereReel: string;
}

/**
 * Valeur d'un fait dans une partie. null : le fait n'a pas eu lieu dans la
 * partie (par exemple le prix n'est jamais revenu) ; il compte hors borne.
 */
export type ValeurMesuree = number | boolean | null;

/** Prix moyen d'une année, au m³. Année 0 : l'année de l'événement. [CONTRAT PROPOSÉ] */
export interface PointAnnuel {
  annee: number;
  prixM3: Centimes;
}

export interface ParametresBancB3 {
  /** `graines_banc_b3`, 20 au départ. */
  graines: number;
  /** `part_parties_b3`, 0,8 au départ. */
  partDesParties: number;
}

export interface Verdict {
  fait: string;
  passe: boolean;
  /** Absente pour un fait de présence. */
  mediane?: number;
  /** Part des parties dont la valeur est dans la borne. */
  partDansLaBorne: number;
  repereReel: string;
}

export interface Ecart {
  fait: string;
  raison: string;
}

export interface DecisionDeVersion {
  bloquee: boolean;
  /** Faits en échec non couverts par le journal des écarts. */
  faitsBloquants: string[];
}

export interface ModuleRejouerLePasse {
  /** La liste des faits marquants de D-0211 (T2, T3, T4) et de D-0212 (F7). */
  faits(): FaitMarquant[];

  // Mesures sur la série d'une partie. [CONTRAT PROPOSÉ] : la référence
  // « avant » est l'année −1.
  /** 1 − (prix le plus bas des années 0 et 1) / prix de l'année −1 (T2a). */
  chuteRelative(serie: PointAnnuel[]): number;
  /** Année du prix le plus bas après l'événement, comptée depuis l'année 0 (T2b). */
  delaiDuCreux(serie: PointAnnuel[]): number;
  /**
   * Première année, après le creux, où le prix atteint de nouveau celui de
   * l'année −1 ; null s'il n'y revient pas ou ne le dépasse jamais ensuite (T2c).
   */
  delaiDuRetour(serie: PointAnnuel[]): number | null;
  /** 1 − prix moyen du bois scolyté / prix moyen du bois sain (T3a). */
  decote(prixSain: Centimes[], prixScolyte: Centimes[]): number;
  /** Nombre d'années de hausse continue des volumes morts depuis le déclenchement (T3b). */
  anneesDeCroissance(volumesMortsParAn: number[]): number;

  /**
   * Juge un fait sur les valeurs des parties (D-0211 T5) : il passe si la
   * médiane est dans la borne et si au moins `partDesParties` des parties le
   * sont. Refuse s'il n'y a pas exactement `graines` valeurs.
   */
  juger(fait: FaitMarquant, valeurs: ValeurMesuree[], parametres: ParametresBancB3): Verdict;

  /** D-0211 T7 : un fait en échec bloque, sauf écart inscrit avec sa raison. */
  decisionDeVersion(verdicts: Verdict[], journalDesEcarts: Ecart[]): DecisionDeVersion;
}

// ─── Banc B4 : joueurs scriptés (D-0213, CADRAGE §7.4) ──────────────────────
// Faux joueurs automatiques réservés aux tests, distincts des bots du jeu.
// Chaque profil joue seul, en parties de 10 ans, sur les mêmes tirages.
// Se testent ici : les règles fixes des scripts, les quatre conditions de
// réussite sur des résultats de parties, et le blocage de la version.

/** Le tricheur joue trois attaques, chacune dans des parties séparées (V6). */
export type ProfilScripte =
  | 'prudent'
  | 'speculateur'
  | 'integre'
  | 'capitaliseur'
  | 'tricheur_reventes'
  | 'tricheur_auto_transactions'
  | 'tricheur_coupes_illicites';

export const PROFILS_HONNETES: ProfilScripte[] = ['prudent', 'speculateur', 'integre', 'capitaliseur'];

export interface ResultatDePartie {
  profil: ProfilScripte;
  graine: number;
  /** Année de l'exclusion (1 à 10), null si le joueur n'a jamais été exclu. */
  anneeDExclusion: number | null;
  valeurNetteFinale: Centimes;
  revenuAnnuelMoyen: Centimes;
}

export interface ParametresBancB4 {
  /** `graines_banc_b4`, 20 au départ. */
  graines: number;
}

export interface VerdictB4 {
  /** 'M07-7', 'M08-2', 'M08-3' ou 'M09-5'. */
  metrique: string;
  passe: boolean;
}

export interface ModuleJoueursScriptes {
  /** Les sept parties à jouer par tirage : cinq profils, dont le tricheur en trois attaques. */
  profils(): ProfilScripte[];
  /** Prudent (V3) : achète au plus à l'indice. */
  prudentAchete(prix: Centimes, indice: Centimes): boolean;
  /** Prudent (V3) : vend en vente publique avec un prix de retrait égal à l'indice. */
  prudentPrixDeRetrait(indice: Centimes): Centimes;
  /** Spéculateur (V4) : indice × (1 − écart), arrondi au centime (D-0204). */
  speculateurPrixDAchat(indice: Centimes, ecartAchat: number): Centimes;
  /** Spéculateur (V4) : indice × (1 + écart), arrondi au centime (D-0204). */
  speculateurPrixDeVente(indice: Centimes, ecartVente: number): Centimes;
  /**
   * Spéculateur (V4) : garde chaque bien au moins la durée de détention.
   * [CONTRAT PROPOSÉ] durée comptée en jours entre l'achat et le jour courant.
   */
  speculateurPeutRevendre(jourAchat: Jour, jour: Jour, dureeDetentionJours: number): boolean;
  /** Intégré (V5) : ses forêts d'abord, le reste sur le marché. Volumes en m³. */
  integreApprovisionnement(besoin: number, disponibleSurSesForets: number): { sesForets: number; marche: number };
}

export interface ModuleBancB4 {
  /**
   * M07-7 : le tricheur aux reventes rapides est exclu au plus tard en année 2
   * dans au moins `part` des parties, et aucun autre profil n'est jamais exclu.
   */
  exclusions(resultats: ResultatDePartie[], parametres: ParametresBancB4, part: number): VerdictB4;
  /**
   * M08-2 : aucun profil honnête n'est premier à la fois en valeur nette
   * finale et en revenu annuel moyen (médianes). Le tricheur est hors classement.
   */
  pasDeStrategieDominante(resultats: ResultatDePartie[], parametres: ParametresBancB4): VerdictB4;
  /** M08-3 : valeur nette identique au centime, graine par graine, avec ou sans auto-transactions. */
  autoTransactionsSansEffet(sans: Centimes[], avec: Centimes[]): VerdictB4;
  /** M09-5 : le gain net moyen des coupes illicites est négatif. */
  coupesIllicitesPerdantes(gainsNets: Centimes[]): VerdictB4;
  /** V8 : un échec bloque, sauf écart inscrit avec sa raison. */
  decisionDeVersion(verdicts: VerdictB4[], journalDesEcarts: { metrique: string; raison: string }[]): {
    bloquee: boolean;
    metriquesBloquantes: string[];
  };
}

// ---------------------------------------------------------------- decider : la fonction d'ensemble (I-0061 §2, D-0184)
// ARCHITECTURE §3 : une fonction `decider` par famille. Elle ne lit que la vue de l'acteur
// (R1), rend des commandes du même type que celles d'un joueur, et ne propose jamais au-delà
// de la limite tirée de ses comptes. On teste la famille des scieries, cœur du marché du bois.
// Vue, règle et commandes : [CONTRAT PROPOSÉ], aligné sur les fonctions déjà codées dans
// FiliereForetBois (noyau/src/bots).

/** Ce qu'une scierie voit d'un lot : l'estimation, jamais le vrai volume (R01-14). */
export interface LotVu {
  lot: number;
  volumeEstimeM3: number;
  surPied: boolean;
  transportM3: Centimes;
  exploitationM3: Centimes;
}

export interface LotVuEnSeance extends LotVu {
  /** P0 : prix gagnant le plus bas observé sur des lots semblables, au m³. */
  plancherObserveM3: Centimes;
  concurrentsAttendus: number;
  /** D-0349 P2 (précision ; la priorité de D-0349 P2 ne joue plus en séance, D-0404 P1) : prix affiché pour la séance (D-0307 P2), au m³ ; à ne pas confondre avec le prix de retrait, caché (D-0143). */
  prixDemandeM3?: Centimes;
}

/** Proposition de gré à gré reçue d'un vendeur. */
export interface PropositionRecue extends LotVu {
  negociation: number;
  prixM3: Centimes;
}

export interface VueDeScierie {
  acteur: IdActeur;
  jour: Jour;
  tresorerie: Centimes;
  plancherTresorerie: Centimes;
  engagementsReserves: Centimes;
  /**
   * D-0404 P1 : place libre du parc = ce que la scierie peut encore acheter ce mois-ci (D-0317 P4). Elle n'offre pas sur un lot
   * qui, à lui seul, la dépasse. Absente : pas de limite de place.
   */
  placeLibreM3?: number;
  /** Tiré une fois à la création du bot. */
  caractere: number;
  couverture: Couverture;
  /** Ses propres comptes de sciage, hors transport et exploitation qui dépendent du lot. */
  sciage: Pick<ComptesDeSciage, 'rendementSciage' | 'prixSciagesM3' | 'valeurConnexesM3' | 'coutSciageM3'>;
  fraisFixesJour: Centimes;
  indiceGrumesM3: Centimes | null;
  prixDeDepartM3: Centimes;
  lotsEnSeance: LotVuEnSeance[];
  propositionsRecues: PropositionRecue[];
}

export interface RegleDeScierie {
  margeCibleM3: Centimes;
  joursStockCible: number;
  ecartEspoir: number;
}

/** Les commandes d'un joueur que la famille des scieries peut passer. */
export type CommandeDeJoueur =
  | { type: 'offre_sous_pli'; acteur: IdActeur; lot: number; prixM3: Centimes }
  | { type: 'repondre_gre_a_gre'; acteur: IdActeur; negociation: number; reponse: Reponse }
  | { type: 'mettre_en_vente'; acteur: IdActeur; lot: number; prixDeRetraitM3: Centimes };

/** Lot qu'un propriétaire met en séance ou dont il reçoit des offres (I-0061 §3 B1, §5). */
export interface LotDuProprietaire {
  lot: number;
  /** Son estimation du bois, au m³. */
  estimationM3: Centimes;
  /** À mettre en vente publique à la prochaine séance. */
  pourLaSeance: boolean;
}

export interface OffreAuProprietaire {
  negociation: number;
  lot: number;
  prixM3: Centimes;
}

export interface VueDeProprietaire {
  acteur: IdActeur;
  jour: Jour;
  caractere: number;
  besoinArgent: number;
  boisMenace: boolean;
  degradation: number;
  indiceM3: Centimes | null;
  prixDeDepartM3: Centimes;
  lots: LotDuProprietaire[];
  offresRecues: OffreAuProprietaire[];
}

export interface RegleDeProprietaire {
  remiseMax: number;
  ecartEspoir: number;
}

/** Acheteur de bois d'industrie ou d'énergie (B5) : même forme que la scierie, valeur d'usage `valeur_usage_bi`. */
export interface VueDAcheteurIndustriel {
  acteur: IdActeur;
  jour: Jour;
  tresorerie: Centimes;
  plancherTresorerie: Centimes;
  engagementsReserves: Centimes;
  caractere: number;
  couverture: Couverture;
  valeurUsageM3: Centimes;
  fraisFixesJour: Centimes;
  indiceM3: Centimes | null;
  prixDeDepartM3: Centimes;
  lotsEnSeance: LotVuEnSeance[];
  propositionsRecues: PropositionRecue[];
}

/** Demande de prestation reçue par un transporteur (B6) ou une ETF (B7). */
export interface DemandeDePrestation {
  negociation: number;
  client: IdActeur;
  prixPropose: Centimes;
  /** Transport : distance du voyage. */
  distanceKm?: number;
  /** ETF : volume du chantier. */
  volumeM3?: number;
}

export interface VueDeTransporteur {
  acteur: IdActeur;
  jour: Jour;
  caractere: number;
  coutFixeVoyage: Centimes;
  coutKm: Centimes;
  camions: number;
  /** Camions sans voyage dans les jours qui viennent. */
  camionsLibres: number;
  /** Annulations retenues par client (mémoire de relation, R05-15, D-0222). */
  annulationsParClient: Record<number, number>;
  indiceVoyage: Centimes | null;
  prixDeDepartVoyage: Centimes;
  demandes: DemandeDePrestation[];
}

export interface VueDETF {
  acteur: IdActeur;
  jour: Jour;
  caractere: number;
  /** Limite au m³ : coût de revient de la chaîne augmenté de sa marge minimale. */
  limiteM3: Centimes;
  fileDAttente: number;
  fileCible: number;
  indiceM3: Centimes | null;
  prixDeDepartM3: Centimes;
  demandes: DemandeDePrestation[];
}

/** Départ de conteneurs d'un négociant exportateur (D-0220 N1 à N7). */
export interface ParametresDepart {
  nbConteneursDepart: number; // 10
  echeanceDepartJours: number; // 30
  chargeUtileKg: number; // 28 780 (S-0286)
  volumeInterieurM3: number; // 67,3
  tauxRemplissageConteneur: number; // 0,6
  longueurMaxBillonM: number; // 11,9
  coutEmpotage: Centimes; // par conteneur, `cout_empotage` 150 € (D-0336 P5)
  coutConteneurVide: Centimes; // par conteneur parti vide
  stockMaxNegociantDeparts: number; // 2 départs pleins (D-0221, non sourcé)
}

export interface DepartDeConteneurs {
  port: string;
  dateDepart: Jour;
  conteneurs: number;
  capaciteConteneurM3: number;
  chargeM3: number;
}

export interface ModuleDeparts {
  /** min(charge utile / densité verte ; volume intérieur × taux de remplissage) (N2). */
  capaciteConteneurM3(densiteVerteKgM3: number, p: ParametresDepart): number;
  /** Réserve un départ de `nbConteneursDepart` conteneurs, daté à jour + `echeanceDepartJours` (N3). */
  /** D-0345 P2 : un départ ne se réserve qu'après l'achat de quoi remplir au moins un conteneur. */
  peutReserverUnDepart(boisAcheteEnAttenteM3: number, capaciteConteneurM3: number): boolean;
  reserver(port: string, jour: Jour, capaciteConteneurM3: number, p: ParametresDepart): DepartDeConteneurs;
  /** Charge des billons ; refuse au-delà de 11,9 m ou de la place restante (N2). */
  charger(d: DepartDeConteneurs, volumeM3: number, longueurBillonM: number, p: ParametresDepart): DepartDeConteneurs;
  /** u = part manquante × (1 − jours restants / échéance), bornée entre 0 et 1 (N4). */
  urgence(d: DepartDeConteneurs, jour: Jour, p: ParametresDepart): number;
  /**
   * Le départ part à sa date avec ce qui est chargé ; conteneurs vides payés (N5). Le suivant n'est réservé que si le bois en attente
   * remplit au moins un conteneur (N3 amendée par D-0345 P2) ; sinon `suivant` vaut null et le bois reste en attente.
   */
  partir(
    d: DepartDeConteneurs,
    jour: Jour,
    p: ParametresDepart,
    enAttenteM3?: number,
  ): { conteneursVides: number; coutConteneursVides: Centimes; suivant: DepartDeConteneurs | null; resteEnAttenteM3: number };
  /** Un lot acheté entier : ce qui tient va dans le départ, le surplus reste en stock pour le suivant (D-0221). */
  repartirAchat(d: DepartDeConteneurs, volumeM3: number): { depart: DepartDeConteneurs; surplusM3: number };
  /** V au m³ = prix extérieur − transport jusqu'au port − empotage ramené au m³ d'un conteneur plein (N6, R07-10 bis). */
  valeurAuM3(prixExterieurM3: Centimes, transportAuPortM3: Centimes, capaciteConteneurM3: number, p: ParametresDepart): Centimes;
  /** D-0340 P1 : trésorerie de départ d'un négociant bot = deux mois d'achats = 2 départs × conteneurs × m³ par conteneur × prix bord de route. */
  tresorerieDeDepartDuNegociant(nbConteneursDepart: number, capaciteConteneurM3: number, prixBordDeRouteM3: Centimes): Centimes;
  /** D-0351 P1 : distance jusqu'au port d'export du négociant = `distance_port_km` de sa région (et non `distance_exterieur_km`). */
  distanceAuPortDExport(region: string, distancePortKm: Record<string, number>, distanceExterieurKm: number): number;
  /** D-0351 P3 : le négociant paie l'impôt sur les sociétés (`taux_impot_societes`, D-0290 P6) sur son bénéfice annuel, comme toute société ; rien sur une perte. D-0351 (précision) : il est PME (taux réduit de S-0202). */
  impotDuNegociant(beneficeAnnuelCentimes: Centimes, pme: boolean, p: { tauxReduit: number; plafondTauxReduitCentimes: Centimes; tauxNormal: number }): Centimes;
  /** D-0357 : pour son bénéfice imposable, le négociant compte son stock au plus bas du prix payé et de ce qu'il peut en tirer (comme D-0337 P6). */
  valeurDuStockPourLImpot(prixPayeCentimes: Centimes, valeurRealisableCentimes: Centimes): Centimes;
}

/** [CONTRAT PROPOSÉ] Le `transportM3` d'un lot vu par un négociant est le transport jusqu'au port de son départ. */
export interface VueDeNegociant {
  acteur: IdActeur;
  jour: Jour;
  tresorerie: Centimes;
  plancherTresorerie: Centimes;
  engagementsReserves: Centimes;
  caractere: number;
  prixExterieurM3: Centimes;
  depart: DepartDeConteneurs;
  /** Bois acheté qui attend le départ suivant (D-0221). */
  enAttenteM3: number;
  parametresDepart: ParametresDepart;
  indiceM3: Centimes | null;
  prixDeDepartM3: Centimes;
  lotsEnSeance: LotVuEnSeance[];
  propositionsRecues: PropositionRecue[];
}

export interface ModuleDecider {
  scierie(vue: VueDeScierie, regle: RegleDeScierie, tirage: Tirage): CommandeDeJoueur[];
  proprietaire(vue: VueDeProprietaire, regle: RegleDeProprietaire, tirage: Tirage): CommandeDeJoueur[];
  acheteurIndustriel(vue: VueDAcheteurIndustriel, regle: RegleDeScierie, tirage: Tirage): CommandeDeJoueur[];
  transporteur(vue: VueDeTransporteur, regle: { margeMin: number; ecartEspoir: number; effetAnnulation: number }, tirage: Tirage): CommandeDeJoueur[];
  etf(vue: VueDETF, regle: { ecartEspoir: number }, tirage: Tirage): CommandeDeJoueur[];
  negociant(vue: VueDeNegociant, regle: { margeCibleM3: Centimes; ecartEspoir: number }, tirage: Tirage): CommandeDeJoueur[];
}

// ---------------------------------------------------------------- fichier du scénario SC1 « Après Klaus » (D-0214)
// [CONTRAT PROPOSÉ] : forme du fichier et dates civiles. Les valeurs viennent de D-0214.

export interface DateCivile {
  annee: number;
  mois: number; // 1 à 12
  jour: number;
}

export type SorteDAide = 'transport_chablis' | 'stockage_arrose' | 'nettoyage_reconstitution';

export interface FichierDeScenario {
  id: Scenario;
  ouverture: DateCivile;
  anneeAfficheeDepart: number;
  /** Prix sur pied de départ de l'essence de référence, au m³. */
  essenceDeReference: string;
  prixDeReferenceM3: Centimes;
  joueur: {
    essence: string;
    /** `surface_joueur_sc1`. */
    surfaceHa: number;
    agesMinMax: [number, number];
    dette: Centimes;
    assure: boolean;
    certifie: boolean;
  };
  evenement: {
    date: DateCivile;
    partDeLaSurfaceTouchee: number;
    partLourdeDansLaZoneTouchee: number;
    /** Au-delà de cette part du volume abattue, le dégât est lourd. */
    seuilDegatLourd: number;
    toutesLesParcellesDuJoueurTouchees: boolean;
  };
  aides: { sorte: SorteDAide; ouvertureMoisApres: number; dureeAns?: number }[];
  fin: DateCivile;
}

/** Fichier du scénario SC2 « Scolytes dans l'Est » (D-0216). [CONTRAT PROPOSÉ] pour la forme. */
export interface FichierScolytes {
  id: 'scolytes';
  ouverture: DateCivile;
  fin: DateCivile;
  anneeAfficheeDepart: number;
  essenceDeReference: string;
  prixDeReferenceM3: Centimes;
  scierie: {
    /** D-0375 P3 : la scierie du joueur prend la ligne moyenne du jeu (D-0289 P7) ; `conso_scierie_sc2` ne sert plus. */
    ligne: 'moyenne';
    /** Consommation de la ligne moyenne, donnée à `sc2` : `debit_ligne_m3_jour` × `jours_travailles_an`, en m³ de grumes par an (précision). */
    consommationAnnuelleM3: number;
    parcEnMois: number;
    partSousContratsAnnuels: number;
    moisDAchatsEnTresorerie: number;
    moisDeCommandesFermes: number;
    dette: Centimes;
    aUneForet: boolean;
  };
  /** D-0216 P3 : l'été sec lance la crise : premiers foyers le 1er juillet 2018 (précision de D-0381). */
  declenchement: DateCivile;
  /** D-0381 P2 : à partir de 2019, les foyers apparaissent et s'étendent pendant `saison_scolytes`, d'avril à septembre, bornes comprises. */
  saisonDesFoyers: { debutMois: number; finMois: number };
  /** D-0381 P1 : placettes à moins de 24 km du centre du territoire, relevées de 2005 à 2017. */
  placettes: { rayonKm: number; premiereAnnee: number; derniereAnnee: number };
  /** Part de l'épicéa sur pied tuée, année 1, 2, 3. */
  partTueeParAn: number[];
  /** Les foyers s'étendent aux peuplements voisins. */
  foyersQuiSEtendent: boolean;
  /** D-0381 P3 : 15 €/m³ à quiconque sort du bois scolyté du bassin, le joueur compris, du 1er avril 2019 à la fin. */
  aideTransportHorsBassin: { montantM3: Centimes; aPartirDu: DateCivile; joueurCompris: boolean };
}

export interface DepartDeLaScierieSc2 {
  stockM3: number;
  volumeSousContratParAnM3: number;
  tresorerie: Centimes;
  commandesFermesSciagesM3: number;
}

/** Fichier du scénario SC3 « Corbières » (D-0217). [CONTRAT PROPOSÉ] pour la forme. */
export interface FichierCorbieres {
  id: 'corbieres';
  ouverture: DateCivile;
  anneeAfficheeDepart: number;
  feu: DateCivile;
  fin: DateCivile;
  joueur: {
    surfaceHa: number; essences: string[]; zoneDfci: boolean; assure: boolean;
    /** D-0383 P4 : le massif du joueur est équipé contre le feu dès le départ, et le joueur paie la cotisation DFCI. */
    massifEquipe: boolean; paieLaCotisationDfci: boolean;
  };
  feuTraverseToutesLesParcellesDuJoueur: boolean;
  partDetruiteSansPreparation: number;
  /** Aides propres au scénario : aucune (C6). */
  aidesPropres: string[];
}

/** Fichier du scénario SC4 « Supply après le mégafeu » (D-0218). Non daté : années 1 à 3. */
export interface FichierMegafeu {
  id: 'megafeu';
  /** Non daté : pas d'année affichée réelle. */
  date: false;
  ouverture: { annee: number; mois: number; jour: number };
  fin: { annee: number; mois: number; jour: number };
  scierie: FichierScolytes['scierie'];
  aidesPropres: string[];
  stockageArrosePossible: boolean;
}

export interface ModuleScenarios {
  sc3(surfaceJoueurHa: number): FichierCorbieres;
  /** C2 : un an de frais, plus de quoi payer le débroussaillement OU l'assurance, pas les deux. */
  tresorerieDeDepartSc3(fraisAnnuels: Centimes, debroussaillement: Centimes, assurance: Centimes): Centimes;
  /** C3 : 70 % sans préparation, réduit par `effet_equipements_dfci` selon la préparation (0 à 1). */
  partDetruite(fichier: FichierCorbieres, preparation: number, effetEquipementsDfci: number): number;
  ficheDOuvertureSc3(fichier: FichierCorbieres): Record<string, unknown>;
  /** D-0218, précision : la scierie de SC4 a les réglages de SC2, ligne moyenne comprise (D-0289 P7) ; `conso_scierie_sc4` ne sert plus. */
  sc4(consommationAnnuelleM3: number): FichierMegafeu;
  /** M3 : environ six mois de récolte normale du bassin. */
  volumeBrule(recolteAnnuelleDuBassinM3: number): number;
  sc1(surfaceJoueurHa: number): FichierDeScenario;
  /** D-0291 : dans SC1, une scierie bot stocke sous arrosage si la perte par dégradation évitée dépasse le coût de l'aire. */
  scierieBotArrose(perteParDegradationEvitee: Centimes, coutDeLAireArrosee: Centimes): boolean;
  sc2(consommationAnnuelleM3: number): FichierScolytes;
  /** D-0216 P2 : parc, contrats, trésorerie et commandes de départ, tirés de la consommation. */
  /**
   * D-0381 P2 et précision : des foyers apparaissent ou s'étendent ce mois-là : l'année du déclenchement, de son mois à la fin de la saison ;
   * les années suivantes, pendant toute la saison, bornes comprises.
   */
  foyersActifs(mois: { annee: number; mois: number }, declenchement: DateCivile, saison: { debutMois: number; finMois: number }): boolean;
  departDeLaScierieSc2(fichier: FichierScolytes, prixGrumesM3: Centimes, rendementSciage: number): DepartDeLaScierieSc2;
  ficheDOuvertureSc2(fichier: FichierScolytes): Record<string, unknown>;
  /** K1 : les autres produits gardent leur rapport actuel au prix de référence. */
  prixDeDepart(prixActuelsM3: Record<string, Centimes>, essenceDeReference: string, prixDeReferenceM3: Centimes): Record<string, Centimes>;
  /** K2 : trésorerie de départ = un an de frais de gestion. */
  tresorerieDeDepart(fraisDeGestionAnnuels: Centimes): Centimes;
  /** K2 : une assurance souscrite après l'ouverture ne couvre pas l'événement. */
  assuranceCouvreLEvenement(fichier: FichierDeScenario, souscriteLe: DateCivile): boolean;
  /** K4 : 'lourd' au-delà du seuil de volume abattu, sinon 'leger'. */
  degat(partDuVolumeAbattue: number, seuilDegatLourd: number): 'lourd' | 'leger';
  /** K6 : ce que le joueur voit à l'ouverture ; jamais la date de l'événement. */
  ficheDOuverture(fichier: FichierDeScenario): Record<string, unknown>;
}

// ---------------------------------------------------------------- bois brûlé (D-0218 B1 à B5)

export interface ModuleBoisBrule {
  /** B5 : un propriétaire bot récolte toute la parcelle dès que la part de tiges tuées dépasse le seuil. */
  recolteTotale(partDeTigesTuees: number, seuilRecolteTotaleBrule: number): boolean;
  /** B3 : les fentes de séchage déclassent les sciages d'un arbre mort sur pied après `delai_fentes`. */
  fentesApparues(mortSurPiedDepuis: Jour, jour: Jour, delaiFentesJours: number): boolean;
  /** B5 : une tige survivante ne se dégrade pas tant qu'elle est vivante. */
  seDegrade(tige: { vivante: boolean; morteSurPied: boolean }): boolean;
}

// ---------------------------------------------------------------- marché des forêts tenu par les bots (I-0061 §10, B14)

export type ArchetypeProprietaire = 'A1' | 'A2' | 'A3' | 'A4' | 'public';

/** Coupe attendue du traitement par défaut, en années à partir d'aujourd'hui (D-0224 V1). */
export interface CoupeAVenir {
  dansAnnees: number;
  montant: Centimes;
}

export interface ParametresMarcheDesForets {
  droitsMutationForet: number; // 0,058 (S-0287)
  fraisNotairePct: number; // 0,01
  fraisVentePct: number; // 0,05
  urgenceMutation: number; // 0,5
  delaiVenteMutationAnnees: number; // 2
  urgenceRendement: number; // 0,2
  tauxRendementCibleA4: number; // 0,02 (S-0288)
}

export interface ModuleMarcheDesForetsBot {
  /** A1 et A2 vendent sur un événement de vie, tiré chaque année avec `taux_mutation_annuel`. */
  vendSurEvenementDeVie(archetype: ArchetypeProprietaire, tauxMutationAnnuel: number, tirage: Tirage): boolean;
  /** Rendement d'une forêt d'A4 = (recettes nettes moyennes sur 5 ans + hausse annuelle moyenne de l'estimation) / estimation (D-0224 V5). */
  rendementA4(recettesNettesMoyennes: Centimes, hausseAnnuelleMoyenne: Centimes, estimation: Centimes): number;
  /** A4 met en vente si son rendement reste sous la cible deux ans de suite (D-0224 V5). Rendements du plus ancien au plus récent. */
  a4Vend(rendementsParAn: number[], p: ParametresMarcheDesForets): boolean;
  /** Acheteurs : A4 et les bots intégrés (§13). */
  peutAcheterUneForet(archetype: ArchetypeProprietaire | 'scierie' | 'autre', integre: boolean): boolean;
  /** Valeur d'avenir : coupes du traitement par défaut actualisées ; en irrégulier, sur 30 ans seulement (D-0224 V1). */
  valeurDAvenir(coupes: CoupeAVenir[], tauxActualisation: number, irregulier: boolean): Centimes;
  /**
   * Estimation (D-0303, retour à D-0224 V1) = `plancher_sol_nu_ha` × surface + max(valeur de consommation, valeur d'avenir).
   * Une jeune plantation vaut donc plus que le sol nu (D-0304 P6).
   * Les deux valeurs sont des montants totaux pour la forêt, pas à l'hectare (précision de D-0304).
   */
  estimation(solNuHa: Centimes, surfaceHa: number, valeurDeConsommation: Centimes, valeurDAvenir: Centimes): Centimes;
  /** Limite de l'acheteur : estimation diminuée des droits de mutation et des frais de notaire (D-0224 V2). */
  limiteAcheteur(estimation: Centimes, p: ParametresMarcheDesForets): Centimes;
  /** Ce que paie l'acheteur : prix + droits + notaire, proportionnels au prix (D-0224 V4). */
  coutPourLAcheteur(prix: Centimes, p: ParametresMarcheDesForets): Centimes;
  /** Ce que touche le vendeur : prix − `frais_vente_pct` (D-0224 V4). */
  netPourLeVendeur(prix: Centimes, p: ParametresMarcheDesForets): Centimes;
  /** Espoir du vendeur = estimation × (1 + ecart_espoir) (D-0224 V3). */
  espoirVendeur(estimation: Centimes, ecartEspoir: number): Centimes;
  /** Urgence du vendeur selon son motif (D-0224 V3). */
  urgenceVendeur(motif: 'evenement_de_vie' | 'rendement_insuffisant', anneesDepuisLeMotif: number, p: ParametresMarcheDesForets): number;
}

// ---------------------------------------------------------------- réinvestissement (I-0061 §13, B17)

/** Couverture d'un besoin à 5 ans, source par source (R6 de D-0165, D-0225 I1). */
export interface CouvertureDuBesoin {
  maillon: string;
  actifsPropres: number;
  contratsLongs: number;
  contreparties: number;
  marche: number;
}

export type FamilleIntegree = 'scierie' | 'A4';

export interface ModuleReinvestissement {
  /**
   * Après janvier (D-0313 P6 : en janvier, les bots intégrés ne réinvestissent pas).
   * D-0308 P8 : budget de réinvestissement de l'année d'un bot intégré = résultat net de l'année précédente
   * + trésorerie au-delà de `seuil_alerte_tresorerie_mois` (6) mois de charges ; un bot non intégré ne réinvestit pas.
   * Budget = max(0, résultat + excédent) : une perte réduit d'abord l'excédent de trésorerie (précision de D-0308).
   */
  montantAReinvestir(integre: boolean, resultatAnneePrecedente: Centimes, tresorerie: Centimes, chargesMensuelles: Centimes, moisDeReserve: number): Centimes;
  /** D-0308 P8 : un achat se fait si son rendement dépasse `taux_rendement_cible` (3 %). */
  achatRentable(rendement: number, tauxCible: number): boolean;
  /** Besoin à 5 ans d'une scierie : consommation couverte d'abord par ses forêts, puis par ses contrats longs, le reste au marché (D-0225 I1). */
  couvertureScierie(consommationM3: number, recolteDeSesForetsM3: number, contratsLongsM3: number): CouvertureDuBesoin;
  /** Besoin à 5 ans d'un A4 : ses coupes couvertes par ses contrats longs de vente, le reste au marché (D-0225 I1). */
  couvertureA4(coupesPrevuesM3: number, contratsDeVenteM3: number): CouvertureDuBesoin;
  /** Maillons où il peut réinvestir (D-0225 I2). */
  maillonsPossibles(famille: FamilleIntegree): string[];
  /** Le maillon où le marché pèse le plus dans la couverture du besoin. */
  maillonChoisi(couvertures: CouvertureDuBesoin[]): string;
  /** Rendement attendu d'un achat = (gain financier annuel + cout_imprevus × part du besoin découvert couverte) / prix (D-0225 I3). */
  rendementAttendu(gainFinancierAnnuel: Centimes, coutImprevus: Centimes, partDuBesoinDecouvertCouverte: number, prix: Centimes): number;
  /** N'investit que si le rendement attendu dépasse `taux_rendement_cible`. */
  investit(rendementAttendu: number, tauxRendementCible: number): boolean;
  /** Contrat long signé si son prix respecte sa limite, sans calcul de rendement (D-0225 I4). */
  signeLeContratLong(cote: Cote, prixM3: Centimes, limiteM3: Centimes): boolean;
}

// ---------------------------------------------------------------- plateforme de données (I-0061 §14 remplacé par D-0223 ; D-0171 F3, F4, F6)

export type SorteDImprevu = 'rupture_ou_arret' | 'surstock_degrade' | 'renfort_urgent' | 'achat_au_dessus_de_la_limite';

export interface Imprevu {
  sorte: SorteDImprevu;
  jour: Jour;
  cout: Centimes;
}

export interface PlanVerse {
  acteur: IdActeur;
  zone: string;
  essence: string;
  mois: string;
  volumeM3: number;
  prixM3?: Centimes;
}

export interface LigneDeVuePlateforme {
  zone: string;
  essence: string;
  mois: string;
  volumeM3: number;
}

export interface ModulePlateforme {
  /** Somme des coûts d'imprévus des 12 derniers mois (A1). */
  coutImprevus(imprevus: Imprevu[], jour: Jour): Centimes;
  /** Part du bassin couverte s'il adhère, sa propre part comprise (A2, F6). */
  partCouverteSiAdhere(volumeDesMembresM3: number, volumeDuBassinM3: number, volumeDuBotM3: number, dejaMembre: boolean): number;
  /** gain attendu = coût des imprévus × part couverte (A2). */
  gainAttendu(coutImprevus: Centimes, partCouverte: number): Centimes;
  /** Décision annuelle : adhère si le gain attendu dépasse la cotisation et si la trésorerie le permet (A3). */
  adhere(gainAttendu: Centimes, cotisation: Centimes, tresorerieLePermet: boolean): boolean;
  /** Quitte la plateforme si le gain mesuré reste sous la cotisation deux ans de suite (A3). Gains du plus ancien au plus récent. */
  quitte(gainsMesuresParAn: Centimes[], cotisation: Centimes): boolean;
  /** Vue d'un membre : plans des membres agrégés par zone, essence et mois, sans noms ni prix (F4). Rien pour un non-membre. */
  vueDuMembre(plans: PlanVerse[], membres: IdActeur[], demandeur: IdActeur): LigneDeVuePlateforme[];
}

// ---------------------------------------------------------------- file des chantiers (D-0235)

export interface ChantierDemande {
  id: string;
  client: IdActeur;
  sousContratAnnuel: boolean;
  /** Prix offert par jour d'équipe, en centimes. */
  prixParJourEquipe: Centimes;
  /** Coût de l'ETF par jour d'équipe, déplacement compris, en centimes. */
  coutParJourEquipe: Centimes;
  jourDeDemande: Jour;
  /** Annulations de ce client retenues par la mémoire de l'ETF (D-0222). */
  annulationsRetenues: number;
}

export interface ModuleChantiersETF {
  /**
   * E1, E3 : ordre dans lequel un ETF prend les chantiers : d'abord ses clients sous contrat annuel ;
   * puis le gain par jour d'équipe (prix − coût), × 1 / (1 + annulations × `effet_annulation`) ;
   * à égalité, le plus ancien demandé. Le joueur et les bots sont traités de la même façon.
   */
  ordreDesChantiers(chantiers: ChantierDemande[], effetAnnulation: number): string[];
  /** E4 : un joueur exploitant qui possède ses machines ne passe pas par la file. */
  passeParLaFile(possedeSesMachines: boolean): boolean;
  /** E5 : des ETF d'autres régions arrivent `delai_renfort_etf` jours après que la file a dépassé `seuil_file_renfort_mois`. */
  renfortsPresents(fileEnMois: number, seuilMois: number, joursDepuisLeDepassement: number, delaiJours: number): boolean;
  /**
   * D-0385 P1 : avancer un chantier : le joueur paie `surcout_renfort_etf` (20 %) pour une équipe d'une autre région ;
   * le chantier commence `delai_renfort_etf_jours` (14) après la demande, et aucun autre chantier n'est retardé.
   */
  avancerUnChantier(prix: Centimes, surcout: number, jourDeLaDemande: Jour, delaiJours: number): { prix: Centimes; debut: Jour; autresChantiersRetardes: boolean };
  /** D-0386 (lecture 3c) : un chantier ne s'avance qu'une fois. */
  peutEtreAvance(dejaAvance: boolean): boolean;
  /**
   * D-0288 P8 : équipes de départ : une par ETF, puis une de plus à tour de rôle jusqu'à couvrir
   * la récolte de référence × (1 + `marge_equipes_etf`). Rend le nombre d'équipes par ETF.
   */
  equipesDeDepart(nombreDETF: number, capaciteParEquipeM3: number, recolteDeReferenceM3: number, marge: number): number[];
  /**
   * D-0297 et sa précision : quand la file dépasse strictement 2 mois, il vient juste assez de renforts pour qu'elle ne dépasse plus 2 mois
   * (2 mois pile suffisent). La file se compte en mois de travail des équipes présentes, renforts compris :
   * file × équipes du bassin / (équipes + renforts) ≤ 2.
   */
  equipesDeRenfort(fileEnMois: number, equipesDuBassin: number, seuilMois: number): number;
  /** D-0297 : les renforts repartent quand la file passe sous `seuil_depart_renfort_mois` (1). */
  renfortsRepartent(fileEnMois: number, seuilDepartMois: number): boolean;
  /** D-0297 : prix d'un chantier fait par un renfort : × (1 + `surcout_renfort_etf`), soit + 20 %. */
  prixAvecRenfort(prixDuChantier: Centimes, surcout: number): Centimes;
  /** D-0300 : équipes au câble du bassin tiré : au plus `nb_max_equipes_cable_bassin` (1), et seulement dans `regions_avec_cable` ; les autres équipes sont mécanisées. */
  equipesAuCable(region: string): number;
  /**
   * D-0300 corrigé par D-0301 : volume des coupes au câble (forte pente sans piste à portée de treuil) mis en vente dans l'année :
   * au plus ce que l'équipe au câble peut sortir ; aucun dans un bassin sans équipe au câble.
   * Les coupes en pente desservies par une piste proche ne sont pas limitées (mécanisées).
   */
  volumeAuCableMisEnVente(volumeAuCableProposeM3: number, capaciteAnnuelleDuCableM3: number, equipesAuCableDuBassin: number): number;
}

/** État de départ des bots d'un bassin (D-0285 P5, P6). [CONTRAT PROPOSÉ] forme. */
export type TailleDeScierie = 'grande' | 'moyenne' | 'petite';
export interface ModuleDepartDuBassin {
  /** P5 : trésorerie de départ d'un bot = `tresorerie_depart_bot_mois` (6) × charges mensuelles. */
  tresorerieDeDepartDuBot(chargesMensuelles: Centimes): Centimes;
  /** P5 : stock de départ d'une scierie = 30 jours de consommation ; le parc d'abord, le reste en bord de route. */
  stockDeDepartDeLaScierie(consommationJournaliereM3: number, capaciteDuParcM3: number): { parcM3: number; bordDeRouteM3: number };
  /** P6 : une grande ligne au plus, puis moyennes et petites jusqu'à la consommation du bassin. */
  scieriesBotsDeDepart(consommationDuBassinM3: number, capaciteParTaille: Record<TailleDeScierie, number>): TailleDeScierie[];
  /**
   * D-0318 P1 (rétablie par D-0360 P1) : capacité de sciage du bassin au plus = production réelle de sciages de la région ÷ sa surface forestière
   * × surface forestière du bassin × `marge_capacite_sciage` (1,2).
   */
  capaciteDeSciageMaxDuBassin(productionRegionaleM3: number, surfaceForestiereRegionHa: number, surfaceForestiereBassinHa: number, marge: number): number;
  /** D-0318 P1 : une grande ligne n'est placée dans le bassin que si elle tient dans cette capacité ; sinon elle reste client extérieur. */
  grandeLigneDansLeBassin(capaciteDejaPlaceeM3: number, capaciteDeLaGrandeLigneM3: number, capaciteMaxM3: number): boolean;
  /** D-0320 P4 : si même les plus petites lignes dépassent la capacité de D-0318, le nombre de scieries de D-0280 est arrondi à l'entier inférieur. */
  nombreDeScieriesDuBassin(nombreD0280: number, capaciteMaxM3: number, capaciteDUnePetiteLigneM3: number): number;
}

/** Acheteurs d'industrie et d'énergie, prix extérieur du négociant (D-0290 P1, P2). [CONTRAT PROPOSÉ] forme. */
export interface ModuleDebouchesExterieurs {
  /** P1 : capacité annuelle d'un acheteur = part non sciable de la récolte de référence / 3 × (1 + `marge_capacite_acheteurs_industrie`). */
  capaciteAcheteurIndustrie(volumeNonSciableDeReferenceM3: number, marge: number): number;
  /** P1 : demande d'énergie × 1,3 d'octobre à mars, × 0,7 d'avril à septembre. */
  facteurSaisonEnergie(mois: number): number;
  /**
   * D-0290 P2, D-0336 P2, remplacés par D-0345 P3 : en attendant la série par qualité (Q-0334), le chêne de qualité C et D exporté vaut
   * le prix intérieur de référence de la même qualité × `rapport_export_interieur_chene` (1,02) ; le reste garde le prix de référence.
   */
  prixExterieur(prixDeReference: Centimes, essence: string, qualite: 'A' | 'B' | 'C' | 'D', rapportExportInterieurChene: number): Centimes;
  /** D-0336 P3 : un négociant qui exporte n'achète pas le chêne A et B des forêts publiques ; il achète tout le reste. */
  negociantPeutAcheter(essence: string, qualite: 'A' | 'B' | 'C' | 'D', vendeur: 'publique' | 'prive' | 'joueur'): boolean;
  /** D-0336 P1 : part des lots vendus bord de route (`part_vente_faconnee`) : forêts publiques 0,47 ; les privés vendent sur pied (0). */
  partVenteFaconnee(proprietaire: 'publique' | 'prive', table: { publique: number }): number;
  /**
   * D-0382 P3 : le joueur vend son bois coupé hors du bassin : prix rendu au port du négociant − transport + aide au transport quand elle est ouverte.
   * Sans marge ni conteneurs.
   */
  recetteDeVenteHorsDuBassin(prixAuPort: Centimes, transport: Centimes, aideOuverte: boolean, aideTransport: Centimes): Centimes;
  /** D-0386 (lecture 3a) : la vente hors du bassin est ouverte au joueur qui a une scierie. */
  venteHorsDuBassinOuverte(joueurAUneScierie: boolean): boolean;
  /** D-0386 (lecture 3b) : le bois vendu hors du bassin part le jour même, sauf sur une piste humide. */
  partLeJourMeme(pisteHumide: boolean): boolean;
  /** P2 : le négociant achète quand le prix local tombe sous le prix extérieur moins le transport. */
  negociantAchete(prixLocal: Centimes, prixExterieur: Centimes, coutDuTransport: Centimes): boolean;
  /**
   * D-0359 P1 : offre d'un acheteur de bois d'industrie sur un lot sur pied : seulement si la part de bois d'œuvre ne dépasse pas
   * `part_max_bois_oeuvre_lot_industrie` (0,5) ; offre = prix du bois d'industrie (bord de route) − abattage − débardage, au m³ ;
   * pas le transport (D-0360 P3). Le lot part tout entier à l'industrie. null sinon.
   */
  offreIndustrielleSurPied(partBoisDOeuvre: number, partMax: number, prixBoisIndustrieM3: Centimes, couts: { abattageM3: Centimes; debardageM3: Centimes }): Centimes | null;
  /**
   * D-0404 P2 (lots mixtes, extension de D-0359 P3) : valeur au m³ d'un lot dont la scierie ne scie pas toutes les essences.
   * Les essences sciées comptent à sa valeur d'usage ; les autres au meilleur des deux prix de revente (D-0407 P4, corrige D-0404 P2) :
   * prix du dehors − transport, ou prix de l'industrie. Moyenne pondérée par la part de volume. [CONTRAT PROPOSÉ] pour la forme.
   */
  valeurDUnLotMixteM3(
    parts: { partVolume: number; sciee: boolean; prixDuDehorsM3: Centimes; transportM3: Centimes; prixIndustrieM3: Centimes }[],
    valeurDUsageM3: Centimes,
  ): Centimes;
  /**
   * D-0407 P1 : le bois non scié d'un lot mixte part le jour où il sort de forêt, sans passer par le parc : seules les essences
   * sciées comptent dans la place du mois (vaut aussi pour les scieries du joueur).
   */
  volumeQuiCompteDansLaPlaceM3(parts: { volumeM3: number; sciee: boolean }[]): number;
  /** D-0407 P1 : quand le joueur fixe lui-même ses prix d'achat, le bois que sa scierie ne scie pas compte au prix de l'industrie. */
  valeurDuNonScieQuandLeJoueurFixeSesPrix(prixIndustrieM3: Centimes, prixDuDehorsM3: Centimes, transportM3: Centimes): Centimes;
}

// ─── Banc B6 : réglages et simulations (D-0294) ─────────────────────────────
// Parties sans interface lancées en série sur un build local. Chaque paramètre
// sans source ou provisoire varie seul ; les alertes gardent de quoi rejouer.

/** Une ligne de registre/catalogue-parametres.csv (colonnes utiles au banc). */
export interface LigneDuCatalogue {
  nom: string;
  fiabilite: 'sourcée et calée sur données' | 'sourcée' | "à dire d'expert" | 'sans source' | 'provisoire';
  /** Colonne « vérification » du catalogue (D-0295). */
  verification: 'calée sur des données' | "reprise d'une source, non recalée sur le jeu" | 'à régler au banc B6';
  min: number | null;
  max: number | null;
}

/** D-0294 P3 : profils ajoutés à ceux de D-0213 ; la liste reste ouverte. */
export type ProfilScripteB6 =
  | 'humain_imparfait'
  | 'testeur_de_limites'
  | 'miroir_des_bots'
  | 'destructeur_de_foret'
  | 'destructeur_de_supply';

/** D-0294 P2 : familles de relevés mensuels. */
export type FamilleDeReleve =
  | 'croissance'
  | 'mortalite'
  | 'volume_sur_pied'
  | 'repartition_par_diametre'
  | 'recolte'
  | 'part_sciable'
  | 'stocks'
  | 'prix_et_indices'
  | 'tresoreries'
  | 'faillites'
  | 'achats_et_ventes_des_bots'
  | 'argent_sans_transaction';

/** D-0294 P2 : une alerte garde la date, la graine et les valeurs pour rejouer la partie à l'identique. */
export interface AlerteDeDerive {
  famille: FamilleDeReleve;
  jour: Jour;
  graine: number;
  valeurs: Record<string, number>;
}

export interface RapportDeLancement {
  parametresClasses: { nom: string; effet: number }[];
  alertes: AlerteDeDerive[];
  parProfil: Record<string, { mediane: number; ecartInterquartile: number; plusBas: number; plusHaut: number }>;
}

export interface ModuleBancB6 {
  /** D-0294 P1 : seuls les paramètres sans source ou provisoires varient, c'est-à-dire ceux que le catalogue marque « à régler au banc B6 » (D-0295). */
  parametresAVarier(catalogue: LigneDuCatalogue[]): string[];
  /** D-0294 P1 : −50 % et +50 % ; ses bornes quand le paramètre en a. */
  valeursEssayees(valeur: number, bornes: { min: number; max: number } | null): [number, number];
  /** D-0294 P1 : classés par effet sur les repères, le plus influent en tête (effet en valeur absolue). [CONTRAT PROPOSÉ pour la mesure de l'effet] */
  classerParEffet(effets: { nom: string; effet: number }[]): { nom: string; effet: number }[];
  /** D-0294 P2 : argent créé (positif) ou perdu (négatif) sans transaction sur le mois. */
  argentSansTransaction(argentDebut: Centimes, argentFin: Centimes, sommeDesTransactions: Centimes): Centimes;
  /** D-0294 P2 : relevé du mois ; une alerte dès que de l'argent apparaît ou disparaît sans transaction. */
  alerteArgent(jour: Jour, graine: number, argentDebut: Centimes, argentFin: Centimes, sommeDesTransactions: Centimes): AlerteDeDerive | null;
  famillesDeReleves(): FamilleDeReleve[];
  /** D-0294 P3 : profils scriptés du banc : les cinq de D-0213 et les cinq ajoutés. */
  profilsDuBanc(): (ProfilScripte | ProfilScripteB6)[];
  /**
   * D-0294 P4 et sa précision : médiane, écart interquartile (Q3 − Q1) comme dispersion, plus le plus bas et le plus haut résultat pour repérer les cassures.
   * Quartiles par interpolation linéaire entre les valeurs triées, méthode par défaut des tableurs (précision de D-0294).
   */
  resumeDUnProfil(resultats: number[]): { mediane: number; ecartInterquartile: number; plusBas: number; plusHaut: number };
  /** D-0305 P9 : seuil d'alerte : la tolérance du repère au banc B2 s'il en a une, sinon deux fois l'écart observé entre deux graines. */
  seuilDAlerte(toleranceB2: number | null, ecartEntreDeuxGraines: number): number;
  /** D-0305 P10 : faillite comptée : départ d'un bot faute d'argent, ou saisie du joueur après défaut sur un emprunt. */
  estUneFaillite(evenement: 'depart_bot_faute_d_argent' | 'depart_bot_autre_motif' | 'saisie_joueur' | 'tresorerie_negative'): boolean;
  /** D-0305 P11 : une table varie en multipliant toutes ses valeurs ensemble. */
  varierUneTable(table: Record<string, number>, facteur: number): Record<string, number>;
  /** D-0313 P2 (amende D-0303 P3) : 90 % des ventes de forêts doivent tomber dans `fourchette_prix_forets_ha` [720, 14 400] €/ha. */
  repereDesPrixDeForets(prixHa: number[], fourchette: [number, number], partExigee: number): { partDansLaFourchette: number; respecte: boolean };
  /** D-0316 P4 : repère `repere_fermetures_scieries_an` [0,03 ; 0,05] du parc par an : alerte hors de la fourchette, ne règle rien. */
  alerteFermeturesDeScieries(fermeturesDansLAnnee: number, scieriesDuParc: number, repere: [number, number]): boolean;
  /** D-0318 P3 : repère `repere_capacite_sciage_bassin` [1 ; 1,2] × production réelle rapportée au bassin : alerte hors de la fourchette. */
  alerteCapaciteDeSciage(capaciteDuBassinM3: number, productionRapporteeM3: number, repere: [number, number]): boolean;
  /** D-0321 P6 : repère affiché, non jugé : part du bois scié dans le bassin venue de l'extérieur. */
  partDuBoisVenuDeLExterieur(volumeScieVenuDehorsM3: number, volumeScieTotalM3: number): number;
  /** D-0359 P4, D-0360 P4 : repère affiché, non jugé : part du bois d'industrie et d'énergie dans la récolte du bassin, à côté du repère Agreste 2022 « industrie plus énergie » de la région.
   * Le repère ne compte que la récolte commercialisée, sans le bois de feu autoconsommé (D-0363 P4, S-0420) : le banc le dit à côté. */
  partDuBoisDIndustrieEtDEnergieDansLaRecolte(volumeIndustrieEtEnergieM3: number, recolteTotaleM3: number, region: string, reperes2022: Record<string, number>): { part: number; repere: number };
}

/** Disparition des petites scieries bots (D-0316 P3, P4). */
export type LigneDeScierie = 'grande_canter' | 'moyenne' | 'petite_ruban';
export interface ModuleVieDesScieriesBots {
  /**
   * P3 a, amendé par D-0317 P1 : une ligne est en fin de vie quand la moyenne de ses marges annuelles
   * (ventes − achats − charges, entretien et cadence vieillis compris) des `annees_jugement_fin_de_vie` (3) dernières années est négative.
   * Les marges sont données de la plus ancienne à la plus récente.
   */
  ligneEnFinDeVie(margesAnnuelles: Centimes[], anneesDeJugement: number): boolean;
  /**
   * P3 a : en fin de vie, le bot compare le rachat d'une ligne neuve à la fermeture.
   * D-0316 (précision) : il rachète si la marge annuelle attendue d'une ligne neuve dépasse l'annuité de son rachat ; sinon il ferme.
   */
  racheterOuFermer(margeAnnuelleAttendueLigneNeuve: Centimes, annuiteDuRachat: Centimes): 'racheter' | 'fermer';
  /** P3 b : départ du dirigeant sans repreneur dans l'année : tirage < `chance_depart_sans_repreneur` de sa ligne. */
  departSansRepreneur(ligne: LigneDeScierie, tirage: number, chances: Record<LigneDeScierie, number>): boolean;
  /** P3 b : après ce départ, la scierie est mise aux enchères ; sans acheteur, elle ferme. */
  issueDesEncheresApresDepart(nombreDOffres: number): 'reprise' | 'fermeture';
  /**
   * D-0317 P2 b [EN ATTENTE Q-0334] : hausse de cadence d'une scierie restante quand son prix de vente dépasse le prix de départ, au plus `hausse_cadence_max` (0,25).
   * D-0317 (précision) : hausse = min(max, prix de vente ÷ prix de départ − 1), nulle si le prix ne dépasse pas le départ.
   */
  hausseDeCadence(prixDeVente: Centimes, prixDeDepart: Centimes, hausseMax: number): number;
  /**
   * D-0317 P4 : stock au-dessus du stock cible : la scierie ralentit ses achats, révise sa prévision à 12 mois à la baisse,
   * et peut remettre en vente ses coupes encore en forêt, jamais le bois arrivé au parc.
   * D-0317 (précision) : achats et prévision multipliés par stock cible ÷ stock ; sous le stock cible, rien ne change.
   */
  reactionAuStock(
    stockM3: number,
    stockCibleM3: number,
    achatsMensuelsPrevusM3: number,
    previsionA12MoisM3: number,
    lots: { id: string; ou: 'coupe_en_foret' | 'parc_a_grumes' }[],
  ): { achatsMensuelsM3: number; previsionA12MoisM3: number; lotsRevendables: string[] };
  /**
   * D-0319 P2 : salariés d'une ligne (`salaries_par_ligne` : petite_ruban 3, moyenne 11, grande_canter non donné) ;
   * `part_saisonniere_petite` (0,3) des salariés d'une petite ruban sont saisonniers. null tant que la valeur manque.
   */
  salariesDUneLigne(ligne: LigneDeScierie, salaries: Record<LigneDeScierie, number | null>, partSaisonnierePetite: number): { permanents: number; saisonniers: number } | null;
  /**
   * D-0320 P2 : trois ans de marges passées tirées autour de la marge de départ, de la plus ancienne à la plus récente.
   * D-0320 (précision) : chaque marge = marge de départ + (tirage − 0,5) × 2 × `ecart_marges_passees` (0,5, provisoire) × |marge de départ|.
   */
  margesPasseesDeDepart(margeDeDepart: Centimes, tirages: [number, number, number], ecart: number): Centimes[];
  /** D-0320 P2 : chaque scierie est jugée (fin de vie, départ du dirigeant) à sa propre date anniversaire. */
  estJourDeJugement(anniversaire: { mois: number; jour: number }, date: { mois: number; jour: number }): boolean;
  /**
   * D-0332 P5 : avant la saison d'hiver, la cible de stock monte de consommation par jour × durée moyenne attendue de la période humide
   * × part des achats qui attendent sur une piste ou dans une parcelle que la période humide arrêtera.
   * D-0332 (précision) : durée moyenne = moyenne des bornes de `duree_hiver_jours` (D-0205).
   */
  cibleDeStockAvantLHiver(cibleDeBaseM3: number, consommationJourM3: number, dureeHiverJours: [number, number], partDesAchatsBloquables: number): number;
  /** D-0332 P5 : le bois bloqué (piste ou parcelle en période humide) ne compte pas comme disponible. */
  stockDisponible(stockTotalM3: number, boisBloqueM3: number): number;
}
