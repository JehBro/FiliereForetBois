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
  /** D-0401 P1 : volume du lot, pour le plafond en place du parc. Absent : le lot ne compte pas pour la place. */
  volumeM3?: number;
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
  /** D-0401 P1 : place libre du parc de l'acheteur, plafond au dépouillement comme l'argent (D-0207 M5). Absente : pas de plafond en place. */
  placeLibreM3?: number;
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
  /** D-0371 : achat par le dehors (grande ligne extérieure, négociant d'export…) ; il compte dans l'indice comme toute vente du bassin. */
  acheteurDuDehors?: boolean;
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
   * hors ventes aberrantes ; sans transaction, l'indice précédent (au départ, le prix de référence réel).
   * D-0337 P3 : une vente est aberrante si elle s'éloigne de plus de `ecartAberrant` de la médiane des autres ventes
   * du même produit, de la même région, le même mois ; seule ce mois-là, elle est comparée à l'indice précédent.
   * [CONTRAT PROPOSÉ] `ecartAberrant` est un écart relatif (0,5 = 50 % de la valeur comparée).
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
  // D-0288 P4, P5
  /** P4 : part des ventes en séance : A1 et A2 0, A3 et A4 1, forêts publiques 0,46 ; le reste de gré à gré. */
  partVendueEnSeance(vendeur: 'A1' | 'A2' | 'A3' | 'A4' | 'publique'): number;
  /** P4 : un invendu de séance passe de gré à gré. */
  canalDUnInvendu(): 'gre_a_gre';
  /** P5 : séance du mois le premier mardi (date ISO). */
  dateDeLaSeance(annee: number, mois: number): string;
  /** P5 : grandes séances en avril et octobre ; les lots publics n'y passent que là. */
  estUneGrandeSeance(mois: number): boolean;
  lotPublicAdmis(mois: number): boolean;
  /** P5 : catalogue publié 30 jours avant la séance (date ISO). */
  dateDePublicationDuCatalogue(dateDeSeance: string): string;
  /** D-0289 P5 : un lot invendu après `seances_avant_retrait` (3) séances est retiré... sauf le bois menacé, qui revient à chaque séance (D-0337 P2). */
  lotRetire(seancesSansVente: number, boisMenace: boolean): boolean;
  /** ... et représenté `delai_representation_mois` (12) mois plus tard (date ISO du premier jour du mois). */
  moisDeRepresentation(moisDuRetrait: string): string;
  /** D-0293 P3 : variation mensuelle de l'indice des sciages : 5 % pour 10 % d'écart offre-demande, bornée à ± 3 % par mois. Écart positif = la demande dépasse l'offre, l'indice monte (précision de D-0293). */
  variationDeLIndiceDesSciages(ecartOffreDemande: number): number;
  /** D-0293 P3 : famille de sciage d'une vente. [CONTRAT PROPOSÉ pour la forme de l'entrée] */
  familleDeSciage(v: { essence: string; groupe: 'resineux' | 'feuillus' | 'peuplier'; choix: 1 | 2 | 3 | 4; enExterieur: boolean }): 'construction' | 'emballage' | 'menuiserie' | 'exterieur' | 'divers';
  /** D-0293 P4 : prix maximum d'un acheteur d'industrie ou d'énergie = indice courant × 1,1. */
  prixMaxAcheteurIndustrie(indiceCourant: Centimes): Centimes;
  /** D-0293 P7 : sort d'une coupe vendue et non exploitée, selon les mois écoulés depuis la vente : jusqu'à 18 mois inclus dans les délais, prolongation jusqu'à 24 mois inclus (précision de D-0293). */
  sortDUneCoupeNonExploitee(moisDepuisLaVente: number): 'dans_les_delais' | 'prolongee_avec_penalite' | 'rendue_au_proprietaire';
  /** D-0293 P7 : pénalité de prolongation = 10 % du prix de la coupe. */
  penaliteDeProlongation(prixDeLaCoupe: Centimes): Centimes;
  /**
   * D-0295 P1 : la vente d'une coupe se découpe en lots de `volume_max_lot_m3` (1 000 m³) au plus, mis en vente la même année ;
   * chaque lot garde les essences et les qualités de la coupe en proportion ; un lot reste indivisible (D-0142 amendée).
   * Composition : volume par clé « essence/qualité ». Le moins de lots possible, tous du même volume (précision de D-0295).
   */
  lotsDUneCoupe(composition: Record<string, number>, volumeMaxLotM3: number): Record<string, number>[];
  /**
   * D-0307 P2 : une coupe invendue est représentée à un prix demandé plus bas de `baisse_prix_coupe_invendue` (10 %) par séance sans acheteur,
   * jamais sous la limite du vendeur. Baisse composée : 90 %, 81 %, 72,9 %… (précision de D-0307).
   */
  prixDemandeApresInvendus(prixInitial: Centimes, seancesSansAcheteur: number, limiteDuVendeur: Centimes, baisse: number): Centimes;
  /** D-0308 P9 : prix minimum proposé par défaut au joueur = `prix_minimum_defaut` (70 %) de l'estimation. */
  prixMinimumParDefaut(estimation: Centimes, part: number): Centimes;
  /**
   * D-0313 P4 et sa précision : élasticité constante, sans borne.
   * Demande d'une famille de sciages = demande de départ × (prix / prix de départ)^(−`elasticite_demande_sciages`).
   */
  demandeDeSciagesApresPrix(demandeDeDepart: number, prix: number, prixDeDepart: number, elasticite: number): number;
  /** D-0313 P4 : volume mis en vente = volume de départ × (prix sur pied / prix de départ)^(+`elasticite_offre_coupes`). */
  offreDeCoupesApresPrix(volumeDeDepart: number, prix: number, prixDeDepart: number, elasticite: number): number;
  /**
   * D-0317 P2 a [EN ATTENTE Q-0334] : au-delà de prix de départ × `ecart_prix_import` (1,3) pour une famille de sciages, la demande non servie
   * est couverte par des sciages importés. Rend le volume importé.
   */
  sciagesImportes(prixDuMarche: Centimes, prixDeDepart: Centimes, ecartPrixImport: number, demandeNonServieM3: number): number;
  /** D-0317 P2 a [EN ATTENTE Q-0334] : les importations plafonnent le prix à prix de départ × `ecart_prix_import`. */
  prixAvecImportations(prixDuMarche: Centimes, prixDeDepart: Centimes, ecartPrixImport: number): Centimes;
  /**
   * D-0319 P1 : débouché « sur mesure local », réservé aux lignes petite_ruban et moyenne : prix courant × `prime_sur_mesure`
   * (petite_ruban 2,5, moyenne 1,6). null pour une ligne qui n'y a pas accès.
   */
  prixSurMesure(prixCourant: Centimes, ligne: 'grande_canter' | 'moyenne' | 'petite_ruban', primes: { petite_ruban: number; moyenne: number }): Centimes | null;
  /** D-0319 P1 : volume vendu sur mesure, dans la limite du volume restant du bassin (D-0320 P1). */
  volumeSurMesureVendu(volumeProposeM3: number, volumeRestantDuBassinM3: number): number;
  /** D-0320 P1 : volume annuel du sur-mesure du bassin = `part_sur_mesure_production` (0,04) × production réelle de sciages rapportée au bassin. */
  volumeSurMesureDuBassin(productionRapporteeAuBassinM3: number, partSurMesure: number): number;
  /**
   * D-0321 P2, D-0322 P2, D-0339 P5 (précision) : prix du bois rond acheté à l'extérieur, valeur de repli tant que la série
   * du scénario n'est pas branchée = prix de référence sur pied + coût moyen d'abattage et de débardage du bassin + transport extérieur.
   */
  prixDAchatALExterieur(prixExterieur: Centimes, abattageEtDebardageMoyenDuBassin: Centimes, transportExterieur: Centimes): Centimes;
  /** D-0322 P1 [EN ATTENTE Q-0334] : le volume acheté dehors suit le mélange d'essences et de qualités des lots du bassin (parts dont la somme vaut 1). */
  lotsAchetesDehors(volumeM3: number, melangeDuBassin: Record<string, number>): Record<string, number>;
  /** D-0321 P2 [EN ATTENTE Q-0334] : volume encore achetable à l'extérieur dans l'année : `part_max_appro_exterieur` (0,5) de la capacité, moins ce qui est déjà acheté dehors. */
  volumeAchetableALExterieur(capaciteAnnuelleM3: number, dejaAcheteDehorsM3: number, partMax: number): number;
  /** D-0321 P3 [EN ATTENTE Q-0334] : prix des sciages vendus à l'extérieur = prix de départ de la famille × `ecart_prix_export_sciages` (0,9), transport déduit, sans limite de volume. */
  prixDeVenteDesSciagesALExterieur(prixDeDepartDeLaFamille: Centimes, ecartExport: number): Centimes;
  /**
   * D-0321 P4 élargie par D-0360 P2 : la grande ligne bot extérieure rachète, en dernier recours, tous les lots restés sans offre à la fin
   * d'une vente, de toutes essences, feuillus et lots mixtes compris, au prix extérieur moins le transport (D-0322 P3). null pour un lot encore en vente,
   * et pour un lot sans bois d'œuvre (`sciable` faux, D-0363 P3).
   */
  rachatParLaGrandeLigneExterieure(lot: { resineux: boolean; sciable: boolean; invendu: boolean }, prixExterieur: Centimes, transportExterieur: Centimes): Centimes | null;
  /** D-0360 P2 : le propriétaire peut refuser une offre de rachat sous sa limite ; il l'accepte à sa limite ou au-dessus (précision). */
  rachatAccepteParLeProprietaire(offre: Centimes, limiteDuProprietaire: Centimes): boolean;
  /**
   * D-0378 P1 : dans un scénario historique, pour le bois sur pied de l'essence de la série, le dehors offre la valeur de la série,
   * sans retirer le transport (prix payé en forêt). Autrement : prix extérieur moins le transport (D-0360 P2).
   */
  offreDuDehorsSurPied(p: { scenarioHistorique: boolean; essenceDeLaSerie: boolean; valeurDeLaSerie: Centimes; prixExterieur: Centimes; transportExterieur: Centimes }): Centimes;
  /** D-0369 P2 : la grande ligne du dehors fait aussi son offre à chaque séance sur un lot de bois couché proposé de gré à gré. */
  grandeLigneOffreALaSeanceSurUnGreAGre(boisCouche: boolean): boolean;
  /**
   * D-0369 P1 : dans un scénario historique, un coût (sciage, abattage, transport, salaires, prêts, frais) est ramené à l'année du scénario
   * dans le même rapport que les prix : coût d'aujourd'hui × prix de l'année ÷ prix d'aujourd'hui. Les marges d'aujourd'hui sont gardées.
   */
  coutDuScenarioHistorique(coutDAujourdhui: Centimes, prixDeLAnneeDuScenario: Centimes, prixDAujourdhui: Centimes): Centimes;
  /**
   * D-0370 P1, D-0371 : prix du dehors sur pied du pin maritime dans « Après Klaus » (`serie_prix_pin_maritime_sc1`, €/m³) :
   * moyennes annuelles, par paliers : la valeur d'une année tient toute l'année ; une année manquante prend la droite entre les deux
   * années connues qui l'encadrent. Exception : en 2009, la valeur de 2008 tient jusqu'à la tempête, celle de 2009 dès son jour (précision).
   * Dates AAAA-MM-JJ. Rend des centimes.
   */
  prixDuDehorsPinMaritimeSC1(serie: Record<string, number>, jour: string, jourDeLaTempete: string): Centimes;
  /** D-0370 P1 : prix bord de route du dehors = prix sur pied + abattage moyen + débardage moyen. Le volume reste illimité. */
  prixDuDehorsBordDeRoute(prixSurPied: Centimes, abattageMoyen: Centimes, debardageMoyen: Centimes): Centimes;
  /**
   * D-0337 P3 : vente aberrante. `prixDesAutresVentesDuMois` = les autres ventes du même produit, de la même région, le même mois.
   * Vide : comparaison à l'indice précédent. D-0337 (précision) : la vente jugée n'entre pas dans la médiane.
   * D-0374 P3 : la médiane est pondérée par les m³, et non plus par le nombre de ventes.
   * Médiane pondérée (précision) : autres ventes rangées par prix, premier prix où le cumul des m³ atteint la moitié du volume.
   */
  venteAberrante(prix: Centimes, autresVentesDuMois: { prix: Centimes; volumeM3: number }[], indicePrecedent: Centimes, ecartAberrant: number): boolean;
  /** D-0374 P2 : la valeur du bois menacé s'il n'est pas vendu se calcule sur le prix du dehors quand il est plus bas que le prix affiché. */
  prixPourLaValeurDuBoisMenace(prixAffiche: Centimes, prixDuDehors: Centimes): Centimes;
  /**
   * D-0375 P1 : prix du dehors sur pied de l'épicéa dans « Scolytes dans l'Est » (`serie_prix_epicea_sc2`, €/m³), par palier annuel ;
   * la valeur de 2018 vaut dès l'ouverture, le 1er avril 2018. Dates AAAA-MM-JJ. Rend des centimes.
   */
  prixDuDehorsEpiceaSC2(serie: Record<string, number>, jour: string): Centimes;
  /** D-0339 P2 : la livraison d'un contrat d'appro est jugée sur l'année : respecté si le volume livré atteint au moins le volume annuel (précision). */
  contratLivreSurLAnnee(livraisonsDeLAnneeM3: number[], volumeAnnuelDuContratM3: number): boolean;
  /** D-0339 P2 : le bois façonné d'une forêt publique va d'abord à ses contrats ; le reste est mis en vente. */
  boisFaconnePublic(volumeM3: number, resteDuAuxContratsM3: number): { auxContrats: number; misEnVente: number };
  /** D-0339 P3 : durée d'un contrat d'appro admise dans `duree_contrat_appro` (1 à 3 ans, bornes comprises). */
  dureeDeContratAdmise(ans: number, bornes: { min: number; max: number }): boolean;
  /** D-0339 P5 (précision) : avec la série branchée, prix d'achat dehors = prix du scénario, déjà bord de route (S-0404), + transport ; ni abattage ni débardage ajoutés. */
  prixDAchatDehorsAvecLaSerie(prixDuScenarioBordDeRoute: Centimes, transportExterieur: Centimes): Centimes;
  /** D-0348 P2 : part de la demande d'une famille de sciages qui part séchée (`part_demande_sechee`) : 1 sauf l'emballage, 0. */
  partDemandeSechee(famille: string, table: Record<string, number>): number;
  /**
   * D-0362 P3, P5 : voies possibles pour des sciages. Une famille qui ne se vend pas sèche (`part_demande_sechee` = 0, emballage et palette)
   * ne passe jamais au séchoir, ni chez un sécheur du dehors : elle se vend verte ou sèche à l'air dans le stock vert.
   * Une famille qui se vend sèche va au séchoir s'il y a la place ; sinon chez le sécheur du dehors (prix de D-0352 P3),
   * ou à l'air si le joueur le choisit.
   */
  voiesPourDesSciages(famille: string, table: Record<string, number>, placeAuSechoir: boolean): ('sechoir' | 'secheur_du_dehors' | 'air' | 'vert')[];
  /**
   * D-0348 P2 corrigée par D-0352 P2 : le sec et le vert sont deux produits ; au départ, l'indice du sec = prix de référence vert
   * + `cout_energie_sechage_m3` + coût complet du séchoir au m³ (`coutDuSechoirAuM3`).
   */
  indiceDeDepartDuSec(prixDeReferenceVert: Centimes, coutEnergieSechageM3: Centimes, coutDuSechoirAuM3: Centimes): Centimes;
  /** D-0352 P2 : (prix du séchoir ÷ durée d'amortissement + entretien annuel) ÷ volume séché par cellule et par an. */
  coutDuSechoirAuM3(prixSechoir: Centimes, dureeAmortissementAns: number, tauxEntretienAnnuel: number, volumeSecheParCelluleParAnM3: number): Centimes;
  /** D-0352 P3 : un sciage vert d'une famille qui ne se vend que sèche part au dehors, au prix du sec moins le coût complet du séchage (énergie + séchoir). */
  prixDuVertVenduAuSecheur(prixDuSec: Centimes, coutEnergieSechageM3: Centimes, coutDuSechoirAuM3: Centimes): Centimes;
  /** D-0352 P2 (précision) : volume séché par cellule et par an = `capacite_sechoir_m3` × 365 ÷ `duree_cycle_sechage_j` (le séchoir tourne jour et nuit). */
  volumeSecheParCelluleParAn(capaciteSechoirM3: number, dureeCycleJours: number): number;
  /** D-0352 P1 : cellules de séchoir au premier jour : volume séché de l'année ÷ volume d'une cellule par an, arrondi au-dessus (précision) ; aucune pour une ligne d'emballage. */
  cellulesDeSechoirAuDepart(volumeSecheParAnM3: number, volumeSecheParCelluleParAnM3: number): number;
  /**
   * D-0403 P4 (corrige D-0362 P5) : le séchage à l'air dure duree_sechage_air_semaines (S-0187) selon le groupe et la saison ;
   * il n'attend ni les cellules du séchoir ni la chaudière.
   */
  dureeDuSechageALAir(
    groupe: 'resineux' | 'feuillus',
    saison: 'ete' | 'hiver',
    table: Record<string, number>,
    etatDuSechoir: { cellulesLibres: number; chaudiereEnMarche: boolean },
  ): number;
  /**
   * D-0404 P1 : un vendeur ne baisse pas son prix (D-0307 P2) après une offre suffisante tombée faute de place ou d'argent :
   * la séance ne compte comme « sans acheteur » que si aucune offre n'atteignait le prix. D-0407 P1 : une telle séance ne compte
   * ni pour la baisse du prix, ni pour le retrait du lot. [CONTRAT PROPOSÉ] pour la forme.
   */
  seanceSansAcheteur(offres: { atteintLePrix: boolean; tombeeFauteDePlaceOuDArgent: boolean }[]): boolean;
  /** D-0405 P1 : saison du séchage à l'air selon le mois de mise à l'air (1 à 12) : été d'avril à septembre, hiver d'octobre à mars. */
  saisonDuSechageALAir(moisDeMiseALAir: number): 'ete' | 'hiver';
  /** D-0405 P1 : la consigne de séchage à l'air est désactivée au départ. */
  sechageALAirActifAuDepart(): boolean;
  /**
   * D-0405 P1 : où va un sciage à sécher. Séchoir s'il a la place ; sinon, consigne active et stock de sciages non plein : à l'air
   * (sans énergie, vendu au prix du sec) ; sinon chez un sécheur du dehors, vert. [CONTRAT PROPOSÉ] pour la forme.
   */
  destinationDUnSciageASecher(p: { sechoirPlein: boolean; consigneAirActive: boolean; stockDeSciagesPlein: boolean }): 'sechoir' | 'air' | 'secheur_du_dehors';
  /** D-0407 P2 : un lot de bois d'industrie ne passe plus en séance ; il se vend de gré à gré, à l'industrie ou à un exploitant. */
  voieDeVenteDUnLot(lotDeBoisDIndustrie: boolean): 'seance' | 'gre_a_gre';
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

/** D-0311 : fiche d'un prêteur, lue dans `catalogue_preteurs`. En janvier, une seule fiche : « banque ». */
export interface FicheDePreteur {
  public: string;
  objets: string;
  ecart_taux: number;
  plafond_part_actifs: number;
  duree_ans: [number, number];
  differe_mois: number;
  garantie: string;
  adossement: string | null;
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
  /**
   * D-0256 : emprunt pour acheter un actif, gagé sur lui : le plafond compte l'actif acheté.
   * Dette après emprunt ≤ `plafond_emprunt` × (actifs déjà détenus + prix de l'actif acheté). Refuse au-delà.
   * [CONTRAT PROPOSÉ] pour la forme.
   */
  emprunterPourAcheter(detteCentimes: Centimes, montantCentimes: Centimes, valeurActifsCentimes: Centimes, prixDeLActifCentimes: Centimes, plafondEmprunt: number): Centimes;
  /** Saisit, dans l'ordre donné, jusqu'à couvrir l'impayé. */
  saisir(
    actifs: ActifSaisissable[],
    impayeCentimes: Centimes,
    decoteSaisie: number,
    ordre: number[],
  ): { saisis: number[]; produitCentimes: Centimes };
  relancePossible(situation: SituationPourRelance, parametres: ParametresRelance): boolean;
  /** D-0246 P8 : seuil de relance = 10 % du crédit initial ; montant de la relance = la moitié du crédit initial ; 3 relances au plus. */
  parametresDeRelance(creditInitialCentimes: Centimes): ParametresRelance & { montantCentimes: Centimes };
  /** D-0246 P8, D-0326 P5 : ordre de saisie par catégorie (`ordre_saisie`) : stocks, camions, machines, dépôts (D-0333), lignes de scierie, forêts. Rend les ids dans cet ordre. */
  ordreDeSaisie(actifs: { id: number; categorie: 'stock' | 'camion' | 'machines' | 'depot' | 'ligne_scierie' | 'foret' }[]): number[];
  /** D-0246 P8 : taux de l'année suivante : marche de ±0,25 point (tirage < 0,5 : baisse), bornée entre 1 et 8 %. */
  tauxDeLAnneeSuivante(taux: number, tirage: number): number;

  /** Jour où l'argent d'une vente arrive (D-0091). */
  jourDePaiement(jourDeVente: Jour, typeDeVente: string, delaisJours: Record<string, number>): Jour;
  /** D-0293 P1 : une scierie ne réserve que les échéances dues dans les `horizonMois` prochains mois (3). */
  echeancesReservees(echeances: { dueDansMois: number; montant: Centimes }[], horizonMois: number): Centimes;
  /** D-0293 P1 : trésorerie disponible = trésorerie + sciages déjà facturés − échéances réservées. [CONTRAT PROPOSÉ] */
  tresorerieDisponible(tresorerie: Centimes, sciagesFactures: Centimes, echeancesReservees: Centimes): Centimes;
  /** D-0308 P7 : sans vente comparable sur sept ans, une forêt compte dans la valeur nette pour sa propre estimation. */
  valeurDUneForet(moyenneDesVentesComparables: Centimes | null, estimation: Centimes): Centimes;
  /** D-0309 P12 : une vente signée et pas encore payée compte comme une créance dès la signature. */
  creancesDeVentes(ventes: { montant: Centimes; signee: boolean; payee: boolean }[]): Centimes;
  /** D-0309 P10 (amendée par D-0316 P2) : produit de la vente d'une forêt saisie : le reste de la dette est toujours dû ; un surplus revient au joueur. */
  venteDeLaForetSaisie(prixDeVente: Centimes, dette: Centimes): { resteDu: Centimes; surplusAuJoueur: Centimes };
  /** D-0309 P11 : score S1 carbone en forêt = volume sur pied × `co2_par_m3_sur_pied` (1 t par m³). */
  scoreCarboneS1(volumeSurPiedM3: number, co2ParM3: number): number;
  /** D-0311 : fiche du prêteur choisi dans le catalogue (`catalogue_preteurs`). */
  ficheDuPreteur(catalogue: Record<string, FicheDePreteur>, preteur: string): FicheDePreteur;
  /** D-0311 : prêtés au joueur pour acheter un actif, avec les conditions de la fiche du prêteur et non des constantes (plafond D-0256). */
  emprunterAupres(fiche: FicheDePreteur, detteCentimes: Centimes, montantCentimes: Centimes, valeurActifsCentimes: Centimes, prixDeLActifCentimes: Centimes): Centimes;
  /** D-0311 : une durée de prêt est acceptée si elle tient dans la fourchette `duree_ans` de la fiche. */
  dureeAcceptee(fiche: FicheDePreteur, dureeAns: number): boolean;
  /**
   * D-0312 : parts de ce que le joueur a reçu, affichées au score : les trois de D-0115 (marché, primes, filet),
   * plus une 4e part « achetee » seulement avec l'offre « avec_credits ».
   */
  partsDuScore(offre: 'sans_avantage' | 'avec_credits'): string[];
  /** D-0312 : les crédits achetés sont exclus de tout classement : le montant classé ignore la part « achetee ». */
  montantPourLeClassement(parts: Record<string, Centimes>): Centimes;
  /** D-0314 : crédit de trésorerie de tout acheteur de scierie = `credit_tresorerie_scierie_mois` (2) mois d'achats de bois, sur `duree_credit_tresorerie_mois` (12). */
  creditDeTresorerieScierie(achatsDeBoisMensuels: Centimes, mois: number): Centimes;
  /**
   * D-0315 : enchères d'une scierie saisie, sans mise à prix : la meilleure offre gagne ; sans offre, l'acheteur d'occasion
   * la prend à valeur comptable × (1 − `decote_occasion`). Le produit va à la banque ; le reste de la dette reste dû ;
   * le surplus au-delà de la dette revient au propriétaire saisi (D-0315 précision, comme D-0309 P10).
   */
  encheresDUneScierieSaisie(
    offres: { acheteur: string; montant: Centimes }[],
    valeurComptable: Centimes,
    decoteOccasion: number,
    dette: Centimes,
  ): { acheteur: string; prix: Centimes; resteDu: Centimes; surplusAuProprietaire: Centimes };
  /**
   * D-0316 P2 : enchères d'une forêt saisie, même déroulé que les scieries : sans mise à prix, la meilleure offre gagne ;
   * surplus au propriétaire saisi, reste de la dette dû. Sans offre, la forêt passe au marché des forêts (D-0309).
   */
  encheresDUneForetSaisie(
    offres: { acheteur: string; montant: Centimes }[],
    dette: Centimes,
  ):
    | { issue: 'vendue'; acheteur: string; prix: Centimes; resteDu: Centimes; surplusAuProprietaire: Centimes }
    | { issue: 'marche_des_forets' };
  /** D-0317 P6 : pour janvier, seul le joueur enchérit sur une scierie (le réinvestissement des bots n'est pas construit). */
  peutEnchererSurUneScierie(qui: 'joueur' | 'bot'): boolean;
  /** D-0321 P5 : le joueur peut installer une grande ligne dans le bassin s'il n'y en a pas déjà une, hors de la limite de capacité de D-0318. */
  joueurPeutInstallerUneGrandeLigne(grandeLigneDejaDansLeBassin: boolean): boolean;
  /** D-0322 P7 a : terrain de zone d'activité pour une grande ligne du joueur = part « terrain » (0,1) du prix neuf (D-0317). */
  prixDuTerrainDUneGrandeLigne(prixNeuf: Centimes, partTerrain: number): Centimes;
  /**
   * D-0322 P7 b : paiements des travaux d'une grande ligne : `echeancier_travaux_grande_ligne` (0,3 ; 0,4 ; 0,3) à la commande,
   * à mi-parcours et à la mise en service, sur `duree_travaux_grande_ligne_mois` (18). Mois comptés depuis la commande.
   */
  paiementsDesTravauxDUneGrandeLigne(prix: Centimes, echeancier: [number, number, number], dureeMois: number): { mois: number; montant: Centimes }[];
  /** D-0322 P7 c : le joueur peut posséder plusieurs scieries (D-0314 P6 levé). */
  joueurPeutAcheterUneAutreScierie(scieriesDejaPossedees: number): boolean;
  /** D-0326 P5 : pas d'achat d'occasion par le joueur en janvier. */
  joueurPeutAcheterDOccasion(): boolean;
  /**
   * D-0326 P5 : indemnité de licenciement (`indemnite_licenciement`) : 1/4 de mois de salaire par année d'ancienneté jusqu'à 10 ans,
   * puis 1/3 (0,333) par année au-delà ; rien sous 8 mois d'ancienneté. Les années comptent au prorata des mois entiers (D-0326 précision).
   */
  indemniteDeLicenciement(
    salaireMensuel: Centimes,
    ancienneteMois: number,
    bareme: { mois_par_annee_jusqu_a_10_ans: number; mois_par_annee_au_dela: number; anciennete_min_mois: number },
  ): Centimes;
  /** D-0326 P5 : coût d'un licenciement = indemnité + `preavis_licenciement_mois` (1) de salaire, payé. */
  coutDUnLicenciement(salaireMensuel: Centimes, indemnite: Centimes, preavisMois: number): Centimes;
  /**
   * D-0331 P8 et précision : un camion gagé peut être revendu ; le produit de la vente rembourse d'abord le prêt, le reste va au vendeur.
   * Vendu moins cher que le prêt, le reste du prêt reste dû, comme pour une saisie.
   */
  reventeDUnCamionGage(prixDeVente: Centimes, resteDuPret: Centimes): { remboursementDuPret: Centimes; auVendeur: Centimes; pretEncoreDu: Centimes };
  /** D-0337 P6 : un bois coupé et invendu compte dans la valeur nette comme un stock, au plus bas entre son coût et ce qu'il peut rapporter ; jamais comme de l'argent. */
  valeurDuBoisCoupeInvendu(coutCentimes: Centimes, valeurDeVenteCentimes: Centimes): Centimes;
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
  /** D-0293 P9 : bénéfice imposable = recettes − dépenses − amortissements + variation des stocks (négative si le stock baisse). */
  beneficeImposable(c: { recettes: Centimes; depenses: Centimes; amortissements: Centimes; variationDesStocks: Centimes }): Centimes;
  /**
   * D-0331 P6 : report des déficits (`report_deficits`), en avant seulement, sans limite de durée : la déduction de l'année est au plus
   * le bénéfice jusqu'à 1 M€, plus 50 % du bénéfice au-delà. Rend la déduction et le déficit qui reste à reporter.
   */
  deductionDesDeficits(
    beneficeAvantReport: Centimes,
    deficitsReportes: Centimes,
    p: { plafond_annuel_euros: number; part_du_benefice_au_dela: number },
  ): { deduction: Centimes; resteAReporter: Centimes };
  /** D-0331 P6 : une entreprise de travaux ou un transporteur amortit son matériel sur valeur neuve ÷ durée d'amortissement (D-0258), quel que soit son âge. */
  amortissementDuMaterielDUnPrestataire(valeurNeuve: Centimes, dureeAnnees: number, ageAnnees: number): Centimes;
  /**
   * D-0403 P3 : impôt forfaitaire annuel d'une propriété = impot_forfaitaire_ha × surface. La taxe foncière en est la part
   * part_taxe_fonciere_impot_forfaitaire (0,5) ; l'exonération après plantation (taxeFonciereDue) ne porte que sur cette part.
   */
  impotForfaitaireDu(
    jour: Jour,
    plantation: { jour: Jour; groupe: GroupePlante } | null,
    exonerationAnnees: Record<GroupePlante, number>,
    p: { impotForfaitaireHaCentimes: Centimes; surfaceHa: number; partTaxeFonciere: number },
  ): Centimes;
  /**
   * D-0405 P2, P3 : part de la taxe foncière exonérée. L'exonération suit l'âge du peuplement, planté ou régénéré, pour tout
   * propriétaire, essence par essence dans une forêt mélangée (part de surface de chaque essence dont l'âge est sous la durée de
   * son groupe). Taillis : 0. Futaie irrégulière : exoneration_futaie_irreguliere.part, par périodes de duree_ans qui se
   * renouvellent d'elles-mêmes tant que la forêt reste en irrégulier (précision de D-0406).
   */
  partExonereeDeLaTaxeFonciere(
    peuplement:
      | { traitement: 'futaie_reguliere'; essences: { groupe: GroupePlante; partSurface: number; ageAns: number }[] }
      | { traitement: 'taillis' }
      | { traitement: 'futaie_irreguliere'; anneesEnIrregulier: number },
    exonerationAnnees: Record<GroupePlante, number>,
    irreguliere: { part: number; duree_ans: number },
  ): number;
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
  /** D-0388 P1 : bois menacé (chablis, scolytés, dépérissants) : il se vend sans autorisation, quelle que soit la surface, avec ou sans plan. */
  boisMenace?: boolean;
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
  /**
   * D-0387 P4 (D-0246 précisée) et précision : surface coupée d'un seul tenant chez un même propriétaire, jugée contre `seuil_coupe_forte_ha`.
   * On part de la coupe envisagée et on additionne de proche en proche les coupes du même propriétaire, dans la même forêt ou une forêt voisine
   * d'une forêt déjà coupée, quel que soit leur dessin, faites dans les `fenetre_seul_tenant_mois` (12) mois du calendrier réel (D-0183) :
   * une coupe du 15 mars compte avec celles faites jusqu'au 14 mars de l'année suivante, ce jour compris. Dates AAAA-MM-JJ ; voisinage par paires.
   * D-0389 : seules les coupes finales s'additionnent, y compris celles en vente ou en attente d'autorisation (date = date de mise en vente
   * ou de demande d'autorisation ; pour une coupe faite, la date où elle a été coupée, précision) ; une forêt revendue ne compte plus ; une route ne sépare pas deux forêts (le voisinage donné l'inclut).
   */
  surfaceDUnSeulTenant(
    coupe: { foret: number; surfaceHa: number; date: string },
    coupesPrecedentesDuProprietaire: { foret: number; surfaceHa: number; date: string; finale: boolean; foretRevendue?: boolean }[],
    forestsVoisines: [number, number][],
    fenetreMois: number,
  ): number;
  obligeDeReconstituer(coupe: CoupeRase, seuils: SeuilsDuScenario): boolean;
  controlerReconstitution(
    obligation: ObligationDeReconstituer,
    jour: Jour,
    parametres: ParametresReconstitution,
    tirage: Tirage,
  ): { amendeCentimes: Centimes; obligationDemeure: boolean };
  /** D-0304 P5 : sous 4 ha, le titulaire qui prend la vente est tiré au sort à parts égales entre voisin, commune et État ; `tirage` dans [0, 1[. */
  titulaireTireAuSort(tirage: number): TitulaireDePriorite;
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
  /**
   * Prix de référence d'une forêt (D-0303, retour à D-0224 V1 ; D-0290 P3 annulée) :
   * `plancher_sol_nu_ha` × surface + peuplement, le peuplement valant le plus grand de sa valeur de consommation et de sa valeur d'avenir.
   * Les deux valeurs sont des montants totaux pour la forêt, pas à l'hectare (précision de D-0304).
   */
  prixDeReference(solNuHa: Centimes, surfaceHa: number, valeurDeConsommation: Centimes, valeurDAvenir: Centimes): Centimes;
  /**
   * D-0303 P2 : valeur de consommation : prix du sciage pour les bois sciables (diamètre d'exploitabilité et qualité requise atteints),
   * prix du bois d'industrie ou d'énergie pour le reste.
   */
  valeurDeConsommation(lots: { volumeM3: number; sciable: boolean; prixSciageM3: Centimes; prixIndustrieOuEnergieM3: Centimes }[]): Centimes;
  /** D-0304 P7 : une annonce sans acheteur est retirée après `delai_retrait_annonce_foret_mois` (12) mois : retirée à 12 mois et plus (précision de D-0304). */
  annonceRetiree(moisSansAcheteur: number, delaiMois: number): boolean;
  /** Prix payé : prix de référence majoré de `frais_acquisition_foret` (D-0163 J1). */
  prixDAchat(prixDeReference: Centimes, fraisAcquisition: number): Centimes;
  /** Droits de priorité sur une forêt de moins de 4 ha, l'État d'abord, lui seulement si le bien jouxte une forêt domaniale (D-0163 J1, S-0205). */
  droitsDePriorite(surfaceHa: number, jouxteUneForetDomaniale: boolean): DroitDePriorite[];
  /** Qui emporte la forêt : le premier titulaire qui exerce son droit, sinon l'acheteur. */
  emporteLaVente(droits: DroitDePriorite[], exercent: TitulaireDePriorite[], acheteur: IdActeur): IdActeur | TitulaireDePriorite;
  /** Revente d'une forêt : mêmes règles qu'à l'achat, SANS décote (D-0353 P1, qui remplace D-0163 J5) ; les frais de vente se paient à part (D-0224). */
  valeurDeRevente(prixDeReference: Centimes): Centimes;
  /**
   * D-0308 P6 : pour la valeur d'une forêt, un bois est sciable s'il entre dans la fourchette [min, max] d'au moins une ligne du bassin
   * et atteint la qualité requise ; au-dessus de toutes les fourchettes, gros bois décoté ; en dessous, industrie ou énergie.
   * D-0310 : `diametreCm` est le diamètre SOUS ÉCORCE AU FIN BOUT de la bille, obtenu depuis le diamètre IGN à 1,30 m
   * par la décroissance et l'écorce de D-0008 (Conversions.diametreFinBoutSousEcorce), jamais la classe de diamètre brute.
   * Pas de ligne bois rond avant février (`diametres_bois_rond_cm` 15 à 25 cm, billons bien droits) : ces bois vont en industrie s'ils ne sont pas sciables.
   */
  /**
   * D-0310 et sa précision : diamètre minimal de sciage, sous écorce au fin bout (`diametre_min_sciage_par_ligne_cm`) :
   * grande canter : douglas 17, autres résineux 20, feuillus 30 ;
   * toute ligne qui produit la famille emballage (D-0293) : pins (pin_maritime, pin_sylvestre, pin_laricio, autres_pins) 15,
   * clé « famille_emballage » qui prime sur celle de la ligne pour les pins ;
   * ailleurs `diametre_min_sciage_cm` (résineux 20, feuillus 30).
   */
  diametreMinDeSciage(ligne: string, produitDeLEmballage: boolean, essence: string): number;
  usageDuBoisPourLaValeur(diametreCm: number, qualiteAtteinte: boolean, lignes: { minCm: number; maxCm: number }[]): 'sciage' | 'gros_bois_decote' | 'industrie_ou_energie';
  /**
   * D-0313 P1 : valeur de consommation nette = recettes − coût de la reconstitution obligatoire
   * (`cout_plantation_ha` × surface × (1 − aide de 40 %)) − frais de vente.
   * Frais de vente = `frais_vente_pct` × recettes brutes (précision de D-0313).
   */
  valeurDeConsommationNette(recettes: Centimes, surfaceHa: number, coutPlantationHa: Centimes, partAide: number, fraisVentePct: number): Centimes;
  /**
   * D-0353 P4 amendée par D-0361 P1 : volume permis par un contrat de gestion = pousse de la forêt sur toute la durée du contrat
   * (`duree_contrat_gestion_ans`, 5), à couper quand on veut pendant le contrat.
   */
  volumeMaxDuContratDeGestion(accroissementAnnuelM3: number, dureeContratAns: number): number;
  /**
   * D-0353 P4, D-0361 P1 : un A1 ou un A2 qui ne gère pas lui-même publie une offre de gestion si tirage < `proba_offre_gestion` (0,05 par an),
   * et seulement si une coupe est possible dans le volume du contrat.
   */
  publieUneOffreDeGestion(archetype: 'A1' | 'A2' | 'A3' | 'A4', gereLuiMeme: boolean, tirage: number, probaOffreGestion: number, coupePossibleDansLeVolume: boolean): boolean;
  /** D-0361 P4 : le gestionnaire bot de la forêt du joueur coupe comme un propriétaire bot de même taille, dans la limite du volume fixé par le joueur. */
  volumeCoupeParLeGestionnaireBot(volumeDUnProprietaireBotDeMemeTailleM3: number, limiteDuJoueurM3: number): number;
  /** D-0361 P4 : il accepte toute offre de gestion payée au moins `taux_remuneration_gestion` (8 %) des ventes. */
  gestionnaireBotAccepte(partDesVentesOfferte: number, tauxRemunerationGestion: number): boolean;
  /**
   * D-0361 P5 et sa précision : au redécoupage, les volumes s'additionnent (bilan matière) : volume à l'hectare = moyenne pondérée par la surface ;
   * parts d'essences pondérées par le volume. Le prorata de la surface seule ne sert que pour l'âge.
   */
  reunirEssencesEtVolumes(
    a: { surfaceHa: number; volumeM3Ha: number; essences: Record<string, number> },
    b: { surfaceHa: number; volumeM3Ha: number; essences: Record<string, number> },
  ): { volumeM3Ha: number; essences: Record<string, number> };
  /** D-0366 P1 : volume cumulé d'un contrat de gestion : la pousse de 5 ans, puis, à chaque renouvellement d'un an, un cinquième de plus. */
  volumeCumuleDuContratDeGestion(accroissementAnnuelM3: number, dureeContratAns: number, anneesEcoulees: number): number;
  /** D-0366 P1 (précision) : volume encore permis = volume cumulé − volume déjà coupé depuis le début du contrat. */
  volumeEncorePermis(volumeCumuleM3: number, dejaCoupeM3: number): number;
  /** D-0366 P1 : le contrat couvre toutes les forêts du joueur, y compris celles achetées ensuite. */
  foretCouverteParLeContrat(acheteeApresLaSignature: boolean): boolean;
  /** D-0366 P1 : le gestionnaire vend une coupe entière ou rien. */
  venteAdmiseParLeGestionnaire(partDeLaCoupeVendue: number): boolean;
  /** D-0366 P1 : une coupe en vente au moment où le joueur reprend sa gestion ne rapporte plus rien au gestionnaire. */
  partDuGestionnaire(recette: Centimes, tauxRemunerationGestion: number, venteMiseAvantLaReprise: boolean, repriseAvantLaVente: boolean): Centimes;
  /** D-0366 P1 : le propriétaire bot de même taille est le propriétaire privé dont la surface est la plus proche ; rend son indice. */
  proprietaireBotDeMemeTaille(surfaceDuJoueurHa: number, proprietairesPrives: { surfaceHa: number }[]): number;
  /** D-0366 P2 : mandat exclusif : pendant le contrat, le joueur ne vend pas lui-même une coupe d'une forêt confiée. */
  joueurPeutVendreLuiMeme(foretConfiee: boolean): boolean;
  /** D-0368 P6 : le mandat exclusif interdit aussi la livraison à sa propre scierie, et il tient pendant le préavis. */
  joueurPeutLivrerSaScierie(foretConfiee: boolean, enPreavis: boolean): boolean;
  /**
   * D-0366 P3, P4 : livraison d'une coupe à sa propre scierie : seulement avec autorisation, et si la scierie sait scier
   * toutes les essences du bois d'œuvre de la coupe. Une seule scierie par coupe.
   */
  livraisonASaScierieAdmise(essencesDuBoisDOeuvre: string[], essencesSciees: string[], autorisation: boolean): boolean;
  /** D-0366 P4 : le bois d'industrie et d'énergie de la coupe livrée se vend à part, au bord de la route. */
  partageDeLaCoupeLivree(coupe: { boisDOeuvreM3: number; industrieEtEnergieM3: number }): { versLaScierieM3: number; auBordDeLaRouteM3: number };
  /** D-0384 P2 : une série donne un même ordre (coupe, assurance ou débroussaillement) à toutes ses forêts d'un coup. */
  ordreALaSerie(forets: number[], ordre: 'coupe' | 'assurance' | 'debroussaillement'): { foret: number; ordre: 'coupe' | 'assurance' | 'debroussaillement' }[];
  /** D-0386 (lecture 3d) : une forêt n'est que dans une série. */
  peutEntrerDansLaSerie(dejaDansUneAutreSerie: boolean): boolean;
  /** D-0386 (lecture 3e) : une coupe de série se vend forêt par forêt, chacune au prix de son expertise. */
  lotsDUneCoupeDeSerie(forets: { foret: number; prixDExpertise: Centimes }[]): { foret: number; prixDemande: Centimes }[];
  /** D-0386 (lecture 3f) : un ordre de série se paie en une fois ; s'il manque de l'argent, rien n'est fait. */
  executerLOrdreDeSerie(coutsParForet: Centimes[], tresorerie: Centimes): { fait: boolean; paye: Centimes };
  /** D-0353 P5, D-0384 P1 : réunir deux peuplements : même type seulement (refus sinon), quel que soit l'âge ; âge = moyenne pondérée par la surface. */
  reunirDeuxPeuplements(a: { type: string; ageAns: number; surfaceHa: number }, b: { type: string; ageAns: number; surfaceHa: number }): { type: string; ageAns: number; surfaceHa: number };
  /**
   * D-0397 P1 (calendrier de coupes, niveau « à la main ») : une seule coupe programmée à la fois par forêt, dans l'un des
   * onze mois qui suivent. [CONTRAT PROPOSÉ] moisDAvance = 1 pour le mois suivant.
   */
  peutProgrammerUneCoupe(coupesDejaProgrammeesDansLaForet: number, moisDAvance: number): boolean;
  /** D-0397 P1 (niveau assisté) : le mois proposé est celui où le bassin vend le moins. Rend l'indice du mois dans la liste. */
  moisProposePourLaCoupe(ventesDuBassinParMoisM3: number[]): number;
  /** D-0397 P1 : une forêt rattachée à une scierie du joueur passe en livraison ; les autres en séance. Vaut aussi pour les forêts gérées pour d'autres. */
  voieDeLaCoupeProgrammee(foret: { rattacheeAUneScierieDuJoueur: boolean; gereePourUnAutre: boolean }): 'livraison' | 'seance';
  /** D-0397 P2, P3 : le niveau automatique des coupes est désactivé au départ. */
  automatiqueDesCoupesAuDepart(): boolean;
  /**
   * D-0397 P2 : activé par le joueur, l'automatique met en vente, l'année prévue, les seules coupes du plan de gestion agréé.
   * Rend les identifiants des coupes mises en vente cette année. [CONTRAT PROPOSÉ] pour la forme.
   */
  coupesMisesEnVenteParLAutomatique(
    actif: boolean,
    coupes: { id: string; anneePrevue: number; duPlanAgree: boolean }[],
    annee: number,
  ): string[];
  /**
   * D-0401 P3 : ce que l'automatique des coupes inscrit. Il lit le plan à l'activation puis le premier de chaque mois,
   * et seulement ces jours-là ; il n'inscrit que les coupes du plan agréé de l'année prévue (pas de rattrapage) ; une coupe
   * retirée par le joueur n'est pas réinscrite ; une forêt sans expertise attend que le joueur fixe son prix ; rien pour
   * une forêt confiée à un gestionnaire. [CONTRAT PROPOSÉ] pour la forme.
   */
  coupesInscritesParLAutomatique(p: {
    actif: boolean;
    jour: 'activation' | 'premier_du_mois' | 'autre';
    annee: number;
    coupes: {
      id: string;
      anneePrevue: number;
      duPlanAgree: boolean;
      retireeParLeJoueur: boolean;
      foretAvecExpertise: boolean;
      foretConfieeAUnGestionnaire: boolean;
    }[];
  }): { inscrites: string[]; enAttenteDUnPrix: string[] };
  /** D-0403 P1 : les trois intensités d'éclaircie, en part du volume : 10, 15 et 20 %. */
  intensitesDEclaircie(): number[];
  /** D-0403 P2 : au calendrier de coupes, on choisit aussi le type (D-0202) et l'intensité de l'éclaircie. */
  eclaircieProgrammable(type: 'systematique' | 'par_le_bas' | 'par_le_haut' | 'mixte', intensite: number): boolean;
  /** D-0403 P2 : les séries et le gestionnaire éclaircissent par le bas, à 15 %. */
  eclaircieDesSeriesEtDuGestionnaire(): { type: 'par_le_bas'; intensite: number };
  /** D-0403 P1, D-0249 : part du volume restant qui gagne une classe après l'éclaircie, lue dans effet_qualite_eclaircie selon le type. */
  partQuiGagneUneClasse(type: 'systematique' | 'par_le_bas' | 'par_le_haut' | 'mixte', table: Record<string, number>): number;
  /** D-0405 P1 : une éclaircie prévue quitte le calendrier si la forêt est mûre entre-temps. */
  eclairciePrevueMaintenue(foretMure: boolean): boolean;
  /**
   * D-0406 P1, P2 : années écoulées pour la rotation (éclaircie en régulier, coupe d'entretien en irrégulier) : depuis la dernière
   * intervention, ou depuis le premier jour de la partie s'il n'y en a pas eu. Jours comptés en jours de jeu.
   */
  anneesDepuisLaDerniereIntervention(jour: Jour, derniereIntervention: Jour | null, premierJour: Jour, joursParAn: number): number;
  /** D-0406 P1 : réglage par défaut de la futaie irrégulière : rotation 10 ans, part enlevée 25 %. */
  reglageIrregulierParDefaut(): { rotationAns: number; partEnlevee: number };
  /** D-0406 P1 : réglage admis : rotation de 8 à 15 ans, part enlevée de 1 à 25 %. */
  reglageIrregulierAdmis(rotationAns: number, partEnlevee: number): boolean;
  /** D-0406 P1 (D-0131 P1) : la rotation est un repère, pas une interdiction : la coupe reste permise avant son terme. */
  coupeIrregulierePermise(anneesDepuisLaDerniere: number, rotationAns: number): boolean;
}

export interface ModuleAssurance {
  /**
   * Indemnité, si la formule couvre le sinistre (D-0163 J2) : le plus petit du capital par hectare × surface sinistrée
   * et de la valeur du peuplement détruit au jour du sinistre (D-0303), principe indemnitaire (D-0347 P1).
   */
  /** D-0354 P6 : valeur du peuplement détruit = (valeur de la forêt − sol nu, D-0303) × part du bois tombé. */
  valeurDuPeuplementDetruit(valeurDeLaForet: Centimes, valeurDuSolNu: Centimes, partDuBoisTombe: number): Centimes;
  indemnite(formule: FormuleAssurance, capitalParHaCentimes: Centimes, nature: NatureDeSinistre, surfaceSinistreeHa: number, valeurDuPeuplementDetruit: Centimes): Centimes;
  /**
   * D-0246 P4 : prime annuelle par hectare selon la formule et le capital garanti (grille S-0206, capital de 1 000, 2 000 ou 5 000 €/ha) :
   * incendie 2,75 / 4,06 / 7,98 €/ha ; incendie, tempête et neige 4,79 / 8,13 / 18,17 €/ha.
   */
  primeParHa(formule: FormuleAssurance, capitalParHaCentimes: Centimes): Centimes;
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
  /** D-0302 : coût d'une expertise = `cout_expertise_fixe` (400 €) + `cout_expertise_ha` (40 €) × surface. */
  coutDExpertise(surfaceHa: number): Centimes;
  /** D-0302 : mise à jour d'une expertise = `cout_expertise_fixe` (400 €) + `cout_mise_a_jour_expertise_ha` (15 €) × surface. */
  coutDeMiseAJourDExpertise(surfaceHa: number): Centimes;
  /** D-0302 : l'expertise est rendue `delai_expertise_jours` (15) jours après la commande. */
  jourDeRemiseDeLExpertise(jourDeCommande: Jour): Jour;
  /** D-0302 : horizons de la projection sans intervention, en années (`horizons_projection_expertise_ans`). */
  horizonsDeProjection(): number[];
  /** D-0331 P7 : à la plantation, on demande au joueur s'il fait le dégagement ; s'il refuse, la régénération prend `retard_sans_degagement_ans` (5) de retard. */
  retardDeRegeneration(degagementAccepte: boolean, retardSansDegagementAns: number): number;
  /**
   * D-0407 P1 : retard de régénération. Régénération naturelle : 3 ans, à proportion de la part de feuillus dans une forêt mélangée
   * (un pin ressemé après un feu le prend aussi, un taillis non), qui s'ajoutent aux 5 ans sans dégagement ; dégager ne rattrape
   * que ces 5 ans, qui comptent en entier même dans une forêt mélangée (précision de D-0407). [CONTRAT PROPOSÉ] pour la forme.
   */
  retardDeRegenerationNaturelle(p: {
    peuplement: 'feuillus' | 'melange' | 'pin_ressemé_apres_feu' | 'taillis';
    partFeuillus: number;
    degagementFait: boolean;
    retardNaturelAns: number;
    retardSansDegagementAns: number;
  }): number;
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
  /** Réussite de la régénération = 1 − part abroutie ; 1 pour un plant protégé (R09-11, D-0239, D-0241 R6). */
  reussiteDeLaRegeneration(partAbroutie: number, protegee: boolean): number;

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
  /** V1 (après janvier, D-0331 P3) : volume retiré par une coupe illégale : 1 à 3 camions d'environ 30 m³, pris dans les gros diamètres. */
  volumeDUnVolSurPied(tirage: number, chargeCamionM3: number): number;
  /**
   * V1, D-0241 R8 : chance annuelle qu'une parcelle soit visée = 0,5 % × facteur route (1 jusqu'à 200 m,
   * puis linéaire jusqu'à 0 à 1 km) × 2 si le propriétaire n'est pas venu depuis 12 mois.
   */
  chanceAnnuelleDeVolSurPied(parcelle: { distanceRouteM: number; moisDepuisLaDerniereVisite: number }): number;
  /** V2 (après janvier, D-0331 P3) : coupe au-delà du lot vendu par un acheteur malhonnête : au plus `depassement_contrat_max` (10 %). */
  depassementDeContrat(tirage: number, volumeDuLot: number, depassementMax: number): number;
  /** V2 : le dépassement n'est vu que si le lot a été martelé ou vérifié à la réception. */
  depassementVu(lotMartele: boolean, verifieALaReception: boolean): boolean;
  /** V3, D-0241 R8 : chance par semaine de stockage = 0,1 % × 2 au-delà de 500 m du bâti × 0,3 sous surveillance. */
  chanceDeVolParSemaineEnBordDeRoute(distanceAuBatiM: number, surveillance: boolean): number;
  /** V4 : aucune assurance ne couvre un vol. */
  volAssurable(): boolean;

  // D-0248
  /** P1 : amende d'une coupe illicite : 20 000 €/ha pour les 2 premiers hectares, puis 60 000 €/ha. */
  amendeCoupeIllicite(surfaceHa: number): Centimes;
  /** P5 : coût du débroussaillement par m² : 0,65 € la première mise aux normes, la moitié pour l'entretien annuel. */
  coutDebroussaillementM2(premiereMiseAuxNormes: boolean): Centimes;
  /** P6 : coût d'un plan simple de gestion : 500 € plus 20 €/ha ; il vaut 15 ans. */
  coutPSG(surfaceHa: number): Centimes;
  dureePSGAnnees(): number;

  // Sols (D-0246 P9)
  /** Chance d'ornière par chantier : 0,3 sur sol engorgé en saison humide, 0,05 sinon. */
  chanceDOrniere(solEngorge: boolean, saisonHumide: boolean): number;
  /** Facteur de croissance sur la part orniérée : −10 % pendant 10 ans après le chantier, puis 1. */
  facteurTassement(anneesDepuisLeChantier: number): number;
  /**
   * D-0331 P5 : reconstitution obligatoire après une coupe finale, une tempête ou un feu. D-0348 P1 : plus d'aide automatique ;
   * l'aide passe par un dossier, ouvert seulement aux forêts sinistrées par le feu, la tempête ou les scolytes.
   */
  reconstitutionApres(cause: 'coupe_finale' | 'tempete' | 'feu' | 'scolytes'): { obligatoire: boolean; dossierDAideOuvert: boolean };
  /**
   * D-0369 P3 : aide au transport des chablis, en centimes par tonne (`aide_transport_chablis`, montants de 2009 non actualisés) :
   * rien sous 150 km ; 15 × d ÷ 600 €/t de 150 km inclus à 600 km (saut voulu, 3,75 €/t à 150 km, précision) ; 15 €/t à 600 km et plus, ou par voie d'eau.
   */
  aideTransportChablisParTonne(distanceKm: number, parVoieDEau: boolean, p: { distance_min_km: number; distance_plafond_km: number; montant_plafond_eur_t: number }): Centimes;
  /** D-0369 P3 : aide à la rupture de charge (`aide_rupture_charge_chablis`, 5 €/t), une seule fois par volume. */
  aideRuptureDeCharge(tonnes: number, dejaAideePourCeVolume: boolean, montantEurParTonne: number): Centimes;
  /** D-0369 P3 : aide au stockage = `taux_aide_stockage_chablis` (0,5) × coût de l'aire d'aspersion, au plus `plafond_aide_stockage_chablis_t` (12 €/t) × tonnes stockées. */
  aideStockageChablis(coutDeLAire: Centimes, tonnesStockees: number, taux: number, plafondEurParTonne: number): Centimes;
  /**
   * D-0369 P3, D-0370 P4, D-0371 : les aides s'ouvrent au début du 2e mois après la tempête (D-0214 K5 : 1er mars 2009 pour le 24 janvier)
   * et se ferment `duree_aides_chablis_ans` (2) après la tempête, ce dernier jour exclu. Dates AAAA-MM-JJ.
   */
  aidesChablisEnVigueur(jourDeLaTempete: string, jour: string, dureeAns: number): boolean;
  /**
   * D-0370 P2, D-0371 : l'aide au stockage vaut pour tout dépôt arrosé du joueur, sans taille minimale ; les tonnes aidées sont la capacité du dépôt.
   * Elle est versée au paiement de l'aménagement, terrain non compris, et ne compte pas dans la valeur du dépôt.
   */
  aideStockageDUnDepot(depot: { arrose: boolean; capaciteT: number; coutAmenagement: Centimes; coutTerrain: Centimes }, taux: number, plafondEurParTonne: number): Centimes;
  /** D-0371 : valeur du dépôt = coût de l'aménagement + terrain, sans retrancher l'aide reçue. */
  valeurDuDepot(depot: { coutAmenagement: Centimes; coutTerrain: Centimes }, aideRecue: Centimes): Centimes;
  /** D-0369 P3 : les tonnes se convertissent en m³ par la densité verte du jeu (t/m³). */
  tonnesEnM3(tonnes: number, densiteVerteTParM3: number): number;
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
  /**
   * D-0329 P3 : une carte par fiche, une collection par thème. Rareté (à dire d'expert) : très rare si la fiche a un niveau master,
   * sinon rare si elle a un niveau BTS, sinon commune (notion du lexique ou toute autre fiche, D-0329 précision).
   */
  rareteDUneCarte(fiche: { notionDuLexique: boolean; niveaux: ('sensibilisation' | 'college' | 'bts' | 'master')[] }): 'commune' | 'rare' | 'tres_rare';
  /** D-0329 P3 : collection d'une carte = thème de sa fiche. */
  collectionDUneCarte(fiche: { theme: string }): string;
  /**
   * D-0329 P3 et précision : on gagne la carte d'une fiche en la lisant jusqu'au bout ou en faisant l'action dont elle parle,
   * une seule fois au total par fiche : la première des deux donne la carte, l'autre rien.
   * Le gain quotidien (carte au hasard) reste `gainALaConnexion` (D-0117).
   */
  carteGagnee(evenement: 'lecture_jusqu_au_bout' | 'action_de_la_fiche', carteDejaGagneeParCetteFiche: boolean): boolean;
  /** D-0339 P6 : la carte du jour change à minuit, heure de Paris. Rend la date de Paris (AAAA-MM-JJ) d'un instant UTC ISO (précision). */
  jourDeLaCarte(instantUtc: string): string;
}

/** Certification et chaîne de contrôle (R07-16). */
export interface ModuleCertification {
  /** La mention « certifié » ne passe à l'acheteur que s'il est certifié en chaîne de contrôle. */
  mentionTransmise(lotCertifie: boolean, acheteurCertifieChaineDeControle: boolean): boolean;
  /**
   * D-0365 P1 : cotisation de chaîne de contrôle, en centimes = base + (CA − début de tranche) × part variable par M€,
   * sur le chiffre d'affaires bois de l'année passée, selon `bareme_contribution_chaine_controle`. L'audit est payé à part
   * (`cout_audit_chaine_controle`, 1 500 €, D-0368 P1).
   */
  cotisationChaineDeControle(
    chiffreDAffairesBoisAnneePasseeEuros: number,
    bareme: { ca_min_meur: number; ca_max_meur: number | null; base_eur: number; variable_eur_par_meur: number }[],
  ): Centimes;
  /** D-0365 P2 : une scierie bot qui n'achète que du certifié est certifiée en chaîne de contrôle. */
  scierieBotCertifieeChaineDeControle(nAchetteQueDuCertifie: boolean): boolean;
  /** D-0368 P1 : coût annuel de la chaîne de contrôle = cotisation du barème + audit annuel (`cout_audit_chaine_controle`). */
  coutAnnuelDeLaChaineDeControle(cotisation: Centimes, coutAudit: Centimes): Centimes;
  /** D-0368 P3 : chiffre d'affaires compté = ventes des douze derniers mois, sans les ventes de coupes sur pied. */
  chiffreDAffairesCompte(ventes: { montant: Centimes; coupeSurPied: boolean; ilYAMois: number }[]): Centimes;
  /** D-0368 P3 : le bois acheté hors du bassin ne porte pas la mention. */
  mentionDuBoisAchete(lotCertifie: boolean, achateHorsDuBassin: boolean): boolean;
  /** D-0368 P3 : un sciage certifié peut servir une commande ordinaire ; un sciage ordinaire ne sert pas une commande certifiée. */
  peutServirLaCommande(sciageCertifie: boolean, commandeCertifiee: boolean): boolean;
  /** D-0368 P4 : pour janvier, aucun exploitant ni négociant bot n'est certifié. */
  botCertifie(metier: 'exploitant' | 'negociant'): boolean;
  /** D-0365 P3 : peuvent se certifier en chaîne de contrôle, au même barème : scierie, exploitant, négociant, joueur compris. */
  peutSeCertifierEnChaineDeControle(metier: 'scierie' | 'exploitant' | 'negociant' | 'proprietaire' | 'transporteur'): boolean;
  /** D-0365 P4 : la part certifiée de la demande est servie par toutes les scieries certifiées, celles du joueur comprises. */
  sertLaDemandeCertifiee(scierieCertifiee: boolean, scierieDuJoueur: boolean): boolean;
  /** D-0353 P2 : surface maximale d'une coupe rase en forêt certifiée : 5 ha en général, 2 ha en montagne, 10 ha pour taillis, peupleraies, plantations résineuses. */
  surfaceMaxCoupeRaseCertifiee(cas: 'general' | 'montagne' | 'taillis_peupleraie_plantation_resineuse', table: Record<string, number>): number;
  /** D-0353 P2 : une coupe sanitaire ne compte pas dans la limite de coupe rase. */
  compteDansLaLimiteDeCoupeRase(coupeSanitaire: boolean): boolean;
  /** D-0353 P2 (précision) : pour une forêt qui cumule les cas, le seuil le plus strict l'emporte (plantation résineuse en montagne : 2 ha). */
  surfaceMaxCoupeRasePourUneForet(enMontagne: boolean, taillisPeupleraieOuPlantationResineuse: boolean, table: Record<string, number>): number;
  /** D-0353 P2 : une infraction suspend la certification `duree_suspension_certification_ans` (1) ; pendant la suspension, pas de bonus d'aide. */
  certificationSuspendue(anneesDepuisLInfraction: number, dureeSuspensionAns: number): boolean;
}

/** Joueur et actifs (SP-08). */
export interface ModuleActifs {
  /** Le joueur démarre sans aucun actif, avec `credit_initial` (R08-01). */
  departDuJoueur(creditInitial: Centimes): { tresorerie: Centimes; actifs: unknown[] };
  /** Entretien de la période : la somme des entretiens fixes de ses actifs (R08-04). */
  entretienDeLaPeriode(actifs: { entretienParPeriode: Centimes }[]): Centimes;
  /** D-0246 P7 : entretien annuel en part du prix d'achat : camion 10 %, ligne de scierie 5 %, bâtiment 1 %, desserte 2 %. */
  entretienAnnuel(prixDAchat: Centimes, categorie: CategorieDActif): Centimes;
  /** D-0234 A1 : durée d'amortissement par catégorie, en années ; null pour ce qui ne s'amortit pas (forêts, foncier). */
  dureeDAmortissement(categorie: CategorieDActif | 'cheval' | 'foret' | 'foncier'): number | null;
  /** D-0234 A1 : valeur comptable restante, amortissement linéaire. */
  valeurComptable(prixDAchat: Centimes, dureeAnnees: number | null, ageAnnees: number): Centimes;
  /**
   * D-0234 A2, D-0241 R7 : entretien × (1 + `hausse_entretien_vieillesse` × années au-delà de la durée d'amortissement) ;
   * D-0315 : la hausse est plafonnée à `plafond_hausse_entretien` (1), soit au plus le double de l'entretien normal.
   */
  entretienAvecLAge(entretienDeBase: Centimes, dureeAnnees: number, ageAnnees: number, hausseParAn: number, plafondHausse: number): Centimes;
  /**
   * D-0315 : âge d'une ligne au premier jour, tiré dans `age_lignes_scierie_ans` : liste de [part, âge min, âge max], uniforme dans chaque tranche.
   * D-0315 (précision) : premier tirage pour la tranche (parts cumulées dans l'ordre), second pour l'âge, uniforme, dans la tranche.
   */
  ageDeDepartDUneLigne(tranches: [number, number, number][], tirageTranche: number, tirageAge: number): number;
  /** D-0234 A3 : prix payé par l'acheteur d'occasion abstrait : valeur comptable × (1 − `decote_occasion`). */
  prixDOccasion(valeurComptable: Centimes, decoteOccasion: number): Centimes;
  /** D-0234 A3 : plus-value (positive) ou moins-value (négative) de la revente, qui entre dans le résultat. */
  plusValue(prixObtenu: Centimes, valeurComptable: Centimes): Centimes;

  // D-0257, D-0258
  /** Prix neuf du catalogue (`prix_achat_neuf`). */
  prixNeuf(actif: ActifDuCatalogue): Centimes;
  /**
   * D-0333 P1 (remplace `prix_depot_par_m3`) : un dépôt = foncier + équipement. Hors forêt, le terrain s'achète
   * (`prix_foncier_agricole_ha` 6 400 €/ha ou `prix_foncier_zone_activite_m2` 15 €/m²) ; dans une parcelle du joueur, il ne coûte rien de plus.
   * Équipement : `cout_empierrement_m2` (10 €/m²), l'arrosage à part (`cout_arrosage`).
   */
  coutDUnDepot(
    surfaceM2: number,
    terrain: 'parcelle_du_joueur' | 'agricole' | 'zone_activite',
    p: { prixFoncierAgricoleHa: Centimes; prixFoncierZoneActiviteM2: Centimes; coutEmpierrementM2: Centimes },
  ): { foncier: Centimes; equipement: Centimes };
  /** D-0333 P1 : valeur comptable d'un dépôt : le foncier ne s'amortit pas ; l'équipement s'amortit sur `duree_amortissement.desserte` (15 ans). */
  valeurComptableDUnDepot(foncier: Centimes, equipement: Centimes, ageAnnees: number, dureeAmortissementAnnees: number): Centimes;
  /** D-0333 P1 : une place de dépôt dans une parcelle du joueur sort sa surface de la production. Rend la surface productive restante, en ha. */
  surfaceProductiveApresUnePlace(surfaceDeLaParcelleHa: number, surfaceDeLaPlaceM2: number): number;
  /**
   * D-0333 P1, D-0334 P4 : agrandir un dépôt demande une réserve foncière. En janvier : sur sa propre parcelle ou sur la réserve achetée au départ ;
   * sur un terrain voisin en vente, après janvier.
   */
  agrandissementPossible(reserve: 'propre_parcelle' | 'reserve_achetee_au_depart' | 'terrain_voisin_en_vente' | null): boolean;
  /** D-0334 P6 : capacité d'une place de dépôt = surface × `stock_par_m2_place_depot` (2 m³/m²). */
  capaciteDUnePlaceSelonSaSurface(surfaceM2: number, stockParM2: number): number;
  /** D-0333 P2 : capacité d'une place de dépôt selon le relief (`capacite_place_depot_m3` : plaine 1 000, colline 700, montagne 400). */
  capaciteDUnePlaceDeDepot(relief: 'plaine' | 'colline' | 'montagne', table: Record<'plaine' | 'colline' | 'montagne', number>): number;
  /** D-0258 : le cheval a un entretien fixe par an (`entretien_cheval_an`), pas une part de son prix. */
  entretienAnnuelDuCheval(): Centimes;
  /** D-0258 : aide à l'investissement : 20 % du prix, 40 % pour le câble-mât et le cheval. */
  aideALInvestissement(actif: ActifDuCatalogue, prix: Centimes): Centimes;
  /**
   * D-0316 P1 : cadence d'une ligne vieillissante : baisse de `baisse_cadence_vieillesse` (0,01) par an au-delà
   * de la durée d'amortissement, plafonnée à `plafond_baisse_cadence` (0,30). Rend la part de la cadence normale.
   */
  partDeCadenceAvecLAge(dureeAnnees: number, ageAnnees: number, baisseParAn: number, plafondBaisse: number): number;
  /**
   * D-0317 P5 : valeur comptable complète d'une scierie : prix neuf partagé par `part_prix_scierie` en lignes (0,6, amorties sur 10 ans),
   * bâtiments et parc (0,3, amortis sur 30 ans, selon l'âge du site) et terrain (0,1, non amorti).
   */
  valeurComptableDUneScierie(
    prixNeuf: Centimes,
    ageDesLignesAnnees: number,
    ageDuSiteAnnees: number,
    parts: { lignes: number; batiments_parc: number; terrain: number },
  ): Centimes;
  /**
   * D-0317 P5 : prix demandé par un bot vendeur = max(valeur comptable complète, marge moyenne des 3 dernières années × `annees_valeur_rendement` (5)).
   * D-0320 P5, D-0322 P4, amendés par D-0326 P2 : prix = valeur comptable × (1 − p) + valeur de rendement × p,
   * avec p = (années réelles − 3) ÷ `annees_passage_valeur_rendement` (3), borné entre 0 et 1 (marges passées tirées non comprises).
   * Valeur de rendement = moyenne des 3 dernières marges réelles × `annees_valeur_rendement` (5).
   * D-0326 (précision) : jamais sous valeur comptable × (1 − `decote_occasion`), prix de l'acheteur d'occasion.
   */
  prixDemandePourUneScierie(
    valeurComptableComplete: Centimes,
    margesReellesDesDernieresAnnees: Centimes[],
    anneesReelles: number,
    anneesValeurRendement: number,
    anneesPassage: number,
    decoteOccasion: number,
  ): Centimes;
  /** D-0320 P8 : âge du site d'une scierie, tiré dans `age_site_scierie_ans` comme l'âge des lignes, jamais plus jeune que sa ligne. */
  ageDeDepartDuSite(tranches: [number, number, number][], tirageTranche: number, tirageAge: number, ageDeLaLigneAnnees: number): number;
  /**
   * D-0407 P1 : entretien d'une desserte renforcée : 2 % par an de ce que le joueur a payé, un douzième chaque mois.
   * La desserte déjà là au départ (payee = 0) ne coûte rien.
   */
  entretienMensuelDeLaDesserte(payeCentimes: Centimes, tauxAnnuel: number): Centimes;
}

/** D-0246, D-0258 : catégories d'entretien en part du prix. */
export type CategorieDActif = 'camion' | 'ligne_scierie' | 'batiment' | 'desserte' | 'machine_chantier' | 'equipement_bucheron' | 'sechoir' | 'atelier';
export type ActifDuCatalogue =
  | 'camion' | 'grande_canter' | 'moyenne' | 'petite_ruban' | 'sechoir' | 'atelier_granulation' | 'atelier_plaquettes'
  | 'abatteuse' | 'porteur' | 'debusqueur' | 'cable_mat' | 'equipement_bucheron' | 'cheval';
