/**
 * Contrat attendu du marché, de l'argent et des règles publiques (couche C3) — ce que les tests appellent.
 *
 * STATUT : PROPOSITION du fil de tests. Les COMPORTEMENTS viennent des décisions
 * citées dans chaque test ; les NOMS et la FORME ci-dessous peuvent changer, à
 * condition de mettre à jour ce fichier et `branchement.ts`.
 *
 * Unités : argent en centimes entiers (D-0136) ; dates en jours de jeu (année de 365 jours, D-0183) ;
 * volumes en m³ (la conversion vers l'unité interne n'intervient pas ici) ; taux entre 0 et 1.
 */

export type Centimes = number;
export type Jour = number;
export type IdActeur = number;

/** Source de hasard fournie par le socle (D-0136) : un réel uniforme dans [0, 1). */
export interface Tirage {
  uniforme(): number;
}

// ---------------------------------------------------------------- séances de soumission (D-0142, D-0143, D-0144)

export interface LotEnSeance {
  id: number;
  vendeur: IdActeur;
  /** Prix de retrait, caché aux acheteurs (I-0043 P7) ; une offre doit le dépasser strictement (D-0207 M6). */
  prixRetraitCentimes: Centimes;
}

/** Offre sous pli : un montant pour le lot entier (lot indivisible). */
export interface OffreSousPli {
  acheteur: IdActeur;
  lot: number;
  montantCentimes: Centimes;
}

/** Plafond de dépense d'un acheteur sur toute la séance (I-0043, S-0169). */
export interface PlafondDeDepense {
  acheteur: IdActeur;
  montantCentimes: Centimes;
}

export interface Attribution {
  lot: number;
  acheteur: IdActeur;
  /** Prix payé : l'offre gagnante (soumission au premier prix, I-0043). */
  prixCentimes: Centimes;
  /** Nombre d'offres reçues pour ce lot, publié avec le résultat (I-0043 P9). */
  nombreOffres: number;
}

export interface ResultatDeSeance {
  attributions: Attribution[];
  /** Lots sans offre au-dessus du prix de retrait : ils restent au vendeur (I-0043 P2). */
  invendus: number[];
}

// ---------------------------------------------------------------- gré à gré (I-0043 P3)

export type EtatNegociation = 'ouverte' | 'conclue' | 'rompue';

export interface Negociation {
  lot: number;
  vendeur: IdActeur;
  acheteur: IdActeur;
  /** Dernier prix proposé, par l'un ou l'autre. */
  prixProposeCentimes: Centimes;
  /** Qui doit répondre à la dernière proposition. */
  doitRepondre: 'acheteur' | 'vendeur';
  /** Nombre de contre-propositions déjà faites. */
  contrePropositions: number;
  etat: EtatNegociation;
}

export type Reponse =
  | { type: 'accepter' }
  | { type: 'refuser' }
  | { type: 'contre_proposer'; prixCentimes: Centimes };

// ---------------------------------------------------------------- indice et contrats (D-0142, D-0182, I-0043 P4)

export interface Transaction {
  id: number;
  produit: string;
  region: string;
  jour: Jour;
  prixUnitaireCentimes: Centimes;
  volumeM3: number;
  vendeur: IdActeur;
  acheteur: IdActeur;
  /** Canal de la vente ; le gré à gré compte dans l'indice comme les séances (D-0207 M3). */
  canal?: 'seance' | 'gre_a_gre' | 'contrat';
}

export interface ContratAppro {
  signeLe: Jour;
  periodeRevisionJours: number;
  /** Prix par qualité, révisé sur l'indice. */
  prixParQualite: Record<string, Centimes>;
}

/** L'indice d'un jour, par qualité : ce que lit le contrat à chaque révision. */
export type IndiceParQualiteAuJour = (jour: Jour) => Record<string, Centimes>;

// ---------------------------------------------------------------- réservation [PROPOSITION ARCHITECTURE §6]

export interface PropositionDAchat {
  id: number;
  montantCentimes: Centimes;
}

export interface ModuleMarche {
  /** Dépouille les lots dans l'ordre du catalogue, c'est-à-dire l'ordre du tableau `lots` (D-0207 M5). */
  depouiller(lots: LotEnSeance[], offres: OffreSousPli[], plafonds: PlafondDeDepense[], tirage: Tirage): ResultatDeSeance;

  ouvrirGreAGre(lot: number, vendeur: IdActeur, acheteur: IdActeur, prixCentimes: Centimes): Negociation;
  /** Répond à la dernière proposition ; refuse une réponse à une négociation close. */
  repondre(negociation: Negociation, reponse: Reponse, contrePropositionsMax: number): Negociation;

  /**
   * Indice d'un produit fin dans une région (D-0207 M1 à M4) : moyenne pondérée par le volume des
   * transactions de la fenêtre [jour − fenetreJours, jour], bords compris, hors ventes à soi-même et
   * hors transactions à plus de `ecartAberrant` de l'indice précédent ; sans transaction, l'indice
   * précédent (au départ, le prix de référence réel).
   * [CONTRAT PROPOSÉ] `ecartAberrant` est un écart relatif (0,5 = 50 % de l'indice précédent).
   */
  indice(
    transactions: Transaction[],
    produit: string,
    region: string,
    jour: Jour,
    fenetreJours: number,
    indicePrecedent: Centimes,
    ecartAberrant: number,
  ): Centimes;

  signerContrat(jour: Jour, indice: IndiceParQualiteAuJour, periodeRevisionJours: number): ContratAppro;
  prixDuContrat(contrat: ContratAppro, jour: Jour, indice: IndiceParQualiteAuJour): Record<string, Centimes>;

  /** Dépôt des propositions d'achat d'un tour : chacune réserve sa trésorerie. */
  deposerPropositions(tresorerieDisponible: Centimes, propositions: PropositionDAchat[]): { retenues: number[]; reserve: Centimes };
}

// ---------------------------------------------------------------- économie (D-0026, D-0063, D-0064, D-0091)

export interface TransactionDActif {
  categorie: string;
  jour: Jour;
  prixCentimes: Centimes;
  vendeur: IdActeur;
  acheteur: IdActeur;
}

export interface Actif {
  id: number;
  categorie: string;
}

export interface ActifSaisissable {
  id: number;
  valeurCentimes: Centimes;
}

export interface SituationPourRelance {
  tresorerieCentimes: Centimes;
  detteCentimes: Centimes;
  actifsVendables: number;
  relancesDejaRecues: number;
}

export interface ParametresRelance {
  seuilRelanceCentimes: Centimes;
  nbRelancesMax: number;
}

export interface ModuleEconomie {
  /** Valeur d'un actif : moyenne des transactions de sa catégorie dans la fenêtre, hors auto-transactions. */
  valeurDUnActif(
    actif: Actif,
    transactions: TransactionDActif[],
    jour: Jour,
    dureeMoyenneJours: number,
    valeurDeReference: Record<string, Centimes>,
  ): Centimes;
  valeurNette(
    tresorerieCentimes: Centimes,
    actifs: Actif[],
    transactions: TransactionDActif[],
    jour: Jour,
    dureeMoyenneJours: number,
    valeurDeReference: Record<string, Centimes>,
  ): Centimes;

  /** Nouvelle dette ; refuse un emprunt qui porterait la dette au-delà du plafond. */
  emprunter(detteCentimes: Centimes, montantCentimes: Centimes, valeurActifsCentimes: Centimes, plafondEmprunt: number): Centimes;
  /** Saisit, dans l'ordre donné, jusqu'à couvrir l'impayé. */
  saisir(
    actifs: ActifSaisissable[],
    impayeCentimes: Centimes,
    decoteSaisie: number,
    ordre: number[],
  ): { saisis: number[]; produitCentimes: Centimes };
  relancePossible(situation: SituationPourRelance, parametres: ParametresRelance): boolean;

  /** Jour où l'argent d'une vente arrive (D-0091). */
  jourDePaiement(jourDeVente: Jour, typeDeVente: string, delaisJours: Record<string, number>): Jour;
}

// ---------------------------------------------------------------- taxes (D-0162)

export type StadeDeVente = 'sur_pied' | 'bord_de_route' | 'rendu_usine' | 'energie';

export interface ParametresImpotSocietes {
  tauxReduit: number; // 0,15
  plafondTauxReduitCentimes: Centimes; // 42 500 €
  tauxNormal: number; // 0,25
}

export type GroupePlante = 'peuplier' | 'resineux' | 'feuillus';

export interface ModuleTaxes {
  cvoProprietaire(montantVenteCentimes: Centimes, stade: StadeDeVente, taux: Record<StadeDeVente, number>): Centimes;
  impotSocietes(beneficeAnnuelCentimes: Centimes, pme: boolean, parametres: ParametresImpotSocietes): Centimes;
  taxeFonciereDue(
    jour: Jour,
    plantation: { jour: Jour; groupe: GroupePlante } | null,
    exonerationAnnees: Record<GroupePlante, number>,
    montantAnnuelCentimes: Centimes,
  ): Centimes;
}

// ---------------------------------------------------------------- règles publiques (D-0161, D-0169, D-0066, D-0189 N3)

/** Jamais de refus : une action illégale est « avec risque », précédée d'un avertissement. */
export type Verdict =
  | { statut: 'permise' }
  | { statut: 'avec_risque'; regle: string; amendeEncourueCentimes: Centimes };

export interface CoupeEnvisagee {
  surfaceForetHa: number;
  surfaceCoupeHa: number;
  coupeRase: boolean;
  aUnPSG: boolean;
  prevueAuPSG: boolean;
  autorisee: boolean;
  /** Plafond de coupe rase du référentiel, si la forêt est certifiée (2, 5 ou 10 ha, R07-15). */
  plafondCoupeRaseCertificationHa?: number;
}

export interface SeuilsDuScenario {
  seuilPsgHa: number; // 20 par défaut (Loire, D-0198)
  seuilCoupeForteHa: number; // 2
  seuilCoupeRaseReconstitutionHa: number; // 1 (D-0189 N3)
  surfaceMassifMinReconstitutionHa: number; // 4 (R09-01)
}

export interface CoupeRase {
  surfaceHa: number;
  surfaceMassifHa: number;
  regenerationNaturelleSatisfaisante: boolean;
}

export interface ObligationDeReconstituer {
  surfaceHa: number;
  jourCoupe: Jour;
  reconstituee: boolean;
}

export interface ParametresReconstitution {
  delaiJours: number; // 5 ans de jeu
  penaliteParHaCentimes: Centimes; // 1 200 €/ha (L163-2)
  probabiliteControle: number;
}

export interface ModuleReglementation {
  verifierCoupe(coupe: CoupeEnvisagee, seuils: SeuilsDuScenario): Verdict;
  obligeDeReconstituer(coupe: CoupeRase, seuils: SeuilsDuScenario): boolean;
  controlerReconstitution(
    obligation: ObligationDeReconstituer,
    jour: Jour,
    parametres: ParametresReconstitution,
    tirage: Tirage,
  ): { amendeCentimes: Centimes; obligationDemeure: boolean };
}

// ---------------------------------------------------------------- forêts, assurance, gestion, garderie (D-0061, D-0065, D-0101, D-0163)

export type TitulaireDePriorite = 'etat' | 'commune' | 'voisins';

export interface DroitDePriorite {
  titulaire: TitulaireDePriorite;
  delaiMois: number;
}

export type FormuleAssurance = 'incendie' | 'incendie_tempete_neige';
export type NatureDeSinistre = 'incendie' | 'tempete' | 'neige' | 'scolytes' | 'secheresse';

export interface ParametresGarderie {
  taux: number; // 12 % (S-0116)
  tauxMontagne: number; // 10 % (S-0116)
  parHaCentimes: Centimes; // 2 € par ha (S-0116)
}

export interface ModuleForets {
  /** Prix de référence d'une forêt : valeur du fonds + valeur du peuplement (D-0061). */
  prixDeReference(valeurDuFonds: Centimes, valeurDuPeuplement: Centimes): Centimes;
  /** Prix payé : prix de référence majoré de `frais_acquisition_foret` (D-0163 J1). */
  prixDAchat(prixDeReference: Centimes, fraisAcquisition: number): Centimes;
  /** Droits de priorité sur une forêt de moins de 4 ha, l'État d'abord, lui seulement si le bien jouxte une forêt domaniale (D-0163 J1, S-0205). */
  droitsDePriorite(surfaceHa: number, jouxteUneForetDomaniale: boolean): DroitDePriorite[];
  /** Qui emporte la forêt : le premier titulaire qui exerce son droit, sinon l'acheteur. */
  emporteLaVente(droits: DroitDePriorite[], exercent: TitulaireDePriorite[], acheteur: IdActeur): IdActeur | TitulaireDePriorite;
  /** Revente : mêmes règles qu'à l'achat, plus une décote (D-0163 J5). */
  valeurDeRevente(prixDeReference: Centimes, decote: number): Centimes;
}

export interface ModuleAssurance {
  /** Indemnité = capital par hectare × surface sinistrée, si la formule couvre le sinistre (D-0163 J2). */
  indemnite(formule: FormuleAssurance, capitalParHaCentimes: Centimes, nature: NatureDeSinistre, surfaceSinistreeHa: number): Centimes;
}

export interface ModuleGestion {
  /** Rémunération du gestionnaire : `taux_remuneration_gestion` × ventes de bois de la forêt gérée (D-0065). */
  remunerationDuGestionnaire(ventesDeBoisCentimes: Centimes, taux: number): Centimes;
  /** Frais de garderie d'une forêt communale : un taux sur les ventes, plus un montant par hectare (D-0101). */
  fraisDeGarderie(ventesCentimes: Centimes, surfaceHa: number, montagne: boolean, p: ParametresGarderie): Centimes;
  /**
   * Une coupe du gestionnaire respecte les objectifs du propriétaire (D-0065) : même traitement sylvicole,
   * et volume coupé sur la période au plus le volume maximal. La longueur de la période n'est pas décidée :
   * le volume déjà coupé sur la période est une entrée.
   */
  respecteLesObjectifs(
    objectifs: { traitement: string; volumeMaxParPeriodeM3: number },
    coupe: { traitement: string; volumeM3: number },
    dejaCoupeSurLaPeriodeM3: number,
  ): boolean;
  /**
   * Rémunération à l'encaissement (D-0226 G2, G4) : `taux_remuneration_gestion` × les ventes encaissées au plus tard
   * ce jour et signées avant la fin du contrat, même si l'encaissement vient après la fin.
   */
  remunerationEncaissee(ventes: VenteGeree[], jour: number, finDuContrat: number | null, taux: number): Centimes;
  /** Volume qu'un gestionnaire bot coupe : jamais au-delà du volume maximal de l'année, sans report d'une année sur l'autre (D-0226 G3). */
  volumeAutoriseAuBot(volumeMaxAnnuelM3: number, dejaCoupeCetteAnneeM3: number, souhaiteM3: number): number;
  /** Ce qu'entraîne la coupe d'un joueur gestionnaire au-delà du volume maximal ; null s'il reste dessous (D-0226 G3). */
  depassementDuJoueur(volumeMaxAnnuelM3: number, dejaCoupeCetteAnneeM3: number, volumeM3: number): ConsequencesDuDepassement | null;
  /** À la fin du contrat, les lots invendus et les obligations restent au propriétaire (D-0226 G4). */
  reprisALaFin(proprietaire: number, gestionnaire: number): { lotsInvendus: number; obligations: number };
}

export interface VenteGeree {
  montant: Centimes;
  signeeLe: number;
  encaisseeLe: number | null;
}

export interface ConsequencesDuDepassement {
  avertissementAvant: true;
  resiliationSansPreavisPossible: true;
  ruptureDeContratPourLaReputation: true;
}

// ---------------------------------------------------------------- revue de couverture du 2026-12-22 : règles décidées encore sans test

/** État, réglementation et aléas (SP-09, SP-08 R08-21). */
export interface ModuleEtat {
  /** Aide au renouvellement : `taux_aide_renouvellement` des travaux, plus `bonus_certification` si la forêt est certifiée ; retirée si les travaux ne sont pas finis dans les 3 ans (R08-21). */
  aideAuRenouvellement(
    coutTravaux: Centimes,
    certifiee: boolean,
    anneesPourFinir: number | null,
    p: { tauxAide: number; bonusCertification: number; delaiAnnees: number },
  ): Centimes;
  /** Cotisation DFCI de l'année : par hectare, seulement en zone à risque d'incendie (R09-04, D-0084). */
  cotisationDFCI(surfaceHa: number, enZoneARisque: boolean, cotisationParHa: Centimes): Centimes;
  /** Les forêts de protection et les séries RTM sont hors du marché des forêts (R09-03, D-0083, D-0097). */
  achetable(foret: { protection: boolean }): boolean;
  /** Probabilité de vol de l'année : aucune protection en forêt ; la surveillance payante la réduit sur un dépôt (R09-10, D-0099). */
  probabiliteDeVol(lieu: 'foret' | 'bord_de_route' | 'depot', surveillance: boolean, p: { probabiliteVol: number; reductionSurveillance: number }): number;
  /** Location de chasse touchée par le propriétaire : par hectare (R09-11, D-0090). */
  locationDeChasse(surfaceHa: number, loyerParHa: Centimes): Centimes;
  /** Réussite de la régénération selon la pression de gibier et les protections (R09-11, D-0090). */
  reussiteDeLaRegeneration(pression: 'faible' | 'moyenne' | 'forte', protegee: boolean): number;

  // Débroussaillement (D-0232 I5)
  /** Largeur à débroussailler autour d'une construction : 50 m (100 m si la commune l'a décidé) si elle est à moins de 200 m des bois. */
  largeurADebroussailler(distanceAuBoisM: number, communeA100m: boolean): number;
  /** Largeur à débroussailler le long d'un accès privé : 10 m. */
  largeurLeLongDesAcces(): number;
  /** Travail non fait et contrôlé : amende de 50 €/m² non débroussaillé et exécution d'office au coût du catalogue ; jamais bloqué (D-0161). */
  sanctionDebroussaillement(surfaceNonFaiteM2: number, coutCatalogueParM2: Centimes): { amende: Centimes; executionDOffice: Centimes; bloque: boolean };

  // Forêt de protection gérée en mission (D-0236)
  /** P2 : la coupe respecte-t-elle les règles de sylviculture de protection ? Rend la liste des règles dépassées. */
  reglesDeProtectionDepassees(coupe: {
    partPreleveeDuPassage: number;
    plusGrandeOuvertureAres: number;
    couvertRestant: number;
    zoneDeDepartDeBlocs: boolean;
    tigesRestantesParHa: number;
  }): ('plafond_jardinage' | 'ouverture' | 'couvert' | 'tiges_blocs')[];
  /** P1 : une infraction en mission : avertissement qui cite la règle, contrôle certain à la revue annuelle, amende, fin de mission, perte de réputation ; jamais bloquée. */
  infractionEnMission(regle: string): { bloquee: boolean; avertissementCite: string; controleCertain: boolean; finDeMission: boolean; perteDeReputation: boolean };

  // Vol de bois (D-0238)
  /** V1 : volume retiré par une coupe illégale : 1 à 3 camions d'environ 30 m³, pris dans les gros diamètres. */
  volumeDUnVolSurPied(tirage: number, chargeCamionM3: number): number;
  /** V1 : chance relative d'être visée : plus forte près d'une route, et chez un propriétaire absent. */
  attraitPourUnReseau(parcelle: { distanceRouteM: number; proprietaireAbsent: boolean }): number;
  /** V2 : coupe au-delà du lot vendu par un acheteur malhonnête : au plus `depassement_contrat_max` (10 %). */
  depassementDeContrat(tirage: number, volumeDuLot: number, depassementMax: number): number;
  /** V2 : le dépassement n'est vu que si le lot a été martelé ou vérifié à la réception. */
  depassementVu(lotMartele: boolean, verifieALaReception: boolean): boolean;
  /** V3 : chance de vol en bord de route : croît avec la durée de stockage et l'éloignement des habitations ; la surveillance la réduit. */
  chanceDeVolEnBordDeRoute(joursDeStockage: number, distanceHabitationsM: number, surveillance: boolean): number;
  /** V4 : aucune assurance ne couvre un vol. */
  volAssurable(): boolean;
}

/** Télédétection publique et payante (R18-07, D-0194). */
export interface ModuleTeledetection {
  /** Un dépérissement apparaît sur la carte publique après `delai_carte_publique_deperissement` jours. */
  visibleSurLaCartePublique(jourDApparition: Jour, jour: Jour, delaiJours: number): boolean;
  /** Le service payant le détecte `avance_detection_jours` plus tôt, sur ses propres unités seulement. */
  detecteParLeService(jourDApparition: Jour, jour: Jour, delaiPublicJours: number, avanceJours: number, uniteAbonnee: boolean): boolean;
  /** Un relevé LiDAR réduit l'erreur d'estimation d'un lot de `reduction_erreur_estimation`. */
  ecartTypeAvecLidar(ecartTypeEstimation: number, reductionErreur: number): number;
}

/** Cartes à collectionner (SP-10). */
export interface ModuleCartes {
  /** Gain quotidien à la connexion : `cartes_par_jour`, une fois par jour réel (R10-05). Rend le nombre de cartes gagnées. */
  gainALaConnexion(dernierJourDeGain: number | null, jourReel: number, cartesParJour: number): number;
  /** D-0237 K2 : `prix_carte` décuple à chaque rareté : commune 100 €, rare 1 000 €, très rare 10 000 €. */
  prixCarte(rarete: 'commune' | 'rare' | 'tres_rare'): Centimes;
  /** D-0237 K3 : crédit d'une collection complète, en euros du jeu : la somme des prix d'achat de ses cartes. */
  creditDeCollection(cartes: ('commune' | 'rare' | 'tres_rare')[]): Centimes;
}

/** Certification et chaîne de contrôle (R07-16). */
export interface ModuleCertification {
  /** La mention « certifié » ne passe à l'acheteur que s'il est certifié en chaîne de contrôle. */
  mentionTransmise(lotCertifie: boolean, acheteurCertifieChaineDeControle: boolean): boolean;
}

/** Joueur et actifs (SP-08). */
export interface ModuleActifs {
  /** Le joueur démarre sans aucun actif, avec `credit_initial` (R08-01). */
  departDuJoueur(creditInitial: Centimes): { tresorerie: Centimes; actifs: unknown[] };
  /** Entretien de la période : la somme des entretiens fixes de ses actifs (R08-04). */
  entretienDeLaPeriode(actifs: { entretienParPeriode: Centimes }[]): Centimes;
  /** D-0234 A1 : durée d'amortissement par catégorie, en années ; null pour ce qui ne s'amortit pas (forêts, foncier). */
  dureeDAmortissement(categorie: 'camion' | 'ligne_scierie' | 'batiment' | 'desserte' | 'foret' | 'foncier'): number | null;
  /** D-0234 A1 : valeur comptable restante, amortissement linéaire. */
  valeurComptable(prixDAchat: Centimes, dureeAnnees: number | null, ageAnnees: number): Centimes;
  /** D-0234 A2 : entretien de l'année ; au-delà de la durée d'amortissement, + `hausse_entretien_vieillesse` par an. */
  entretienAvecLAge(entretienDeBase: Centimes, dureeAnnees: number, ageAnnees: number, hausseParAn: number): Centimes;
  /** D-0234 A3 : prix payé par l'acheteur d'occasion abstrait : valeur comptable × (1 − `decote_occasion`). */
  prixDOccasion(valeurComptable: Centimes, decoteOccasion: number): Centimes;
  /** D-0234 A3 : plus-value (positive) ou moins-value (négative) de la revente, qui entre dans le résultat. */
  plusValue(prixObtenu: Centimes, valeurComptable: Centimes): Centimes;
}
