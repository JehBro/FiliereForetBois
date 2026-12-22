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
}
