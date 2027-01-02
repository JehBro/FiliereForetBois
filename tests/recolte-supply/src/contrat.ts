/**
 * Contrat attendu de la récolte et de la supply (couche C2) — ce que les tests appellent.
 *
 * STATUT : PROPOSITION du fil de tests. Les COMPORTEMENTS viennent des décisions
 * citées dans chaque test ; les NOMS et la FORME ci-dessous peuvent changer, à
 * condition de mettre à jour ce fichier et `branchement.ts`.
 *
 * Unités :
 * - les volumes passent par `Grandeurs` (entiers à précision fixe, D-0136) ;
 * - l'argent est en centimes entiers (D-0136) ;
 * - les diamètres sont en cm, les longueurs en m, les distances de route en km ;
 * - les dates sont des jours de jeu depuis l'origine de la partie (année de 365 jours, D-0183) ;
 * - les taux sont des nombres entre 0 et 1 ; la construction peut les stocker en millièmes.
 */

/** Volume absolu (jamais par hectare), dans l'unité interne du noyau. */
export type Volume = number;
export type Centimes = number;
export type Jour = number;

export interface ModuleGrandeurs {
  depuisM3(m3: number): Volume;
  versM3(volume: Volume): number;
}

export type ClasseQualite = 'Q1' | 'Q2' | 'Q3' | 'rebut'; // D-0071, D-0081
export const ORDRE_DES_QUALITES: ClasseQualite[] = ['Q1', 'Q2', 'Q3', 'rebut'];
/** Cinq groupes d'essences pour la dégradation des bois stockés (D-0206 J4, remplace les trois classes de D-0104). */
export type GroupeDEssences = 'pins' | 'epicea_sapin' | 'douglas_meleze' | 'chene_chataignier' | 'hetre_peuplier';
/** Deux sortes de dégâts (D-0206 J1 à J3). */
export type SorteDeDegat = 'coloration' | 'pourriture';

// ---------------------------------------------------------------- conversions (R04-15)

/** Coefficients d'une essence (PARAMÈTRES, S-0163). */
export interface CoefficientsDeConversion {
  /** Part du volume sur écorce occupée par l'écorce (épicéa-sapin 0,12 ; chêne 0,19…). */
  tauxEcorce: number;
  /** m³ apparents (ex-stères) pour 1 m³ de bois sur écorce. */
  m3ApparentParM3: number;
  /** Masse volumique du bois vert sur écorce, en kg/m³. */
  masseVolumiqueKgParM3: number;
}

export type UniteDeBois = 'm3_sur_ecorce' | 'm3_sous_ecorce' | 'm3_apparent' | 'tonne';

/** D-0373 P1 : classes QUALITE de l'IGN (campagnes 2014 à 2019, S-0425). */
export type QualiteIGN = 'S+' | 'S1' | 'S2' | 'BI';

export interface ModuleQualiteIGN {
  /** D-0373 P1 : S+ → Q1, S1 → Q2, S2 → Q3 ; BI va au bois d'industrie et ne se vend plus comme bois d'œuvre. */
  classeDuJeu(qualite: QualiteIGN): 'Q1' | 'Q2' | 'Q3' | 'bois_industrie';
  /** D-0373 P3 : QUALITE ne juge que les arbres de 0,705 m de tour et plus. */
  qualiteJugee(circonferenceM: number): boolean;
  /** D-0377 : une essence qui a moins de 40 placettes jugées dans une région prend la répartition de la France entière. */
  repartitionRetenue<R>(placettesDansLaRegion: number, repartitionRegion: R, repartitionFrance: R, seuilPlacettes: number): R;
}

export interface ModuleConversions {
  /** Convertit une quantité (dans son unité naturelle) d'une unité à l'autre, pour une essence. */
  convertir(quantite: number, de: UniteDeBois, vers: UniteDeBois, coefficients: CoefficientsDeConversion): number;
}

// ---------------------------------------------------------------- billonnage (D-0008, D-0009)

export interface ProfilDeTige {
  decroissanceCmParM: number; // `decroissance_cm_par_m`(essence)
  ecorceCm: number; // `ecorce`(essence), épaisseur d'un côté
}

export interface BillonDecoupe {
  longueurM: number;
  /** Distance entre 1,30 m et le fin bout du billon. */
  distanceFinBoutDepuis130M: number;
  diametreFinBoutSousEcorceCm: number;
}

export interface ModuleBillonnage {
  diametreFinBoutSousEcorce(diametre130Cm: number, distanceDepuis130M: number, profil: ProfilDeTige): number;
  /**
   * Découpe une tige en billons, dans l'ordre des longueurs demandées, à partir de la
   * hauteur de coupe (souche). La hauteur de souche est un argument : sa valeur n'est pas décidée.
   */
  decouper(diametre130Cm: number, longueursM: number[], hauteurSoucheM: number, profil: ProfilDeTige): BillonDecoupe[];
}

// ---------------------------------------------------------------- réception à la scierie (D-0005, D-0006, D-0013, D-0068, D-0093)

export interface BillonLivre {
  essence: string;
  volume: Volume;
  diametreFinBoutSousEcorceCm: number;
  /** Indice de la classe de diamètre, donc du box qu'il alimente (D-0013). */
  classe: number;
}

export interface LotLivre {
  id: number;
  /** Essence du lot : un lot par essence (D-0032). */
  essence: string;
  billons: BillonLivre[];
}

export interface TypeDeLigne {
  nom: string;
  /** Seuil de diamètre fin bout sous écorce, propre au type de ligne (D-0068). */
  seuilDiametreCm: number;
}

/** Ce que devient le volume d'une autre essence, selon les équipements (D-0093). */
export type TraitementAutreEssence = 'non_paye' | 'paye_en_Q3' | 'matiere_a_granuler';

export interface Box {
  classe: number;
  capacite: Volume;
  occupe: Volume;
}

export interface EtatParc {
  stockEntree: { capacite: Volume; occupe: Volume };
  boxes: Box[];
}

export interface Scierie {
  /** Nom du type de ligne, lu dans le catalogue : pas de seuil réglable sur la scierie (D-0068). */
  typeDeLigne: string;
  traitementAutreEssence: TraitementAutreEssence;
  parc: EtatParc;
}

export interface ResultatDeReception {
  /** false : le camion ne peut pas décharger (D-0013). */
  decharge: boolean;
  raison?: 'box_plein' | 'stock_entree_plein';
  /** Volume payé au vendeur au prix du lot. */
  volumePayeAuPrixDuLot: Volume;
  /** Volume au-delà du seuil : gardé par la scierie, non payé, mis en revente (D-0006). */
  volumeHorsSeuilGardeNonPaye: Volume;
  /** Volume d'une autre essence que celle du lot, et son traitement (D-0093). */
  volumeAutreEssence: Volume;
  traitementAutreEssence: TraitementAutreEssence;
  parc: EtatParc;
}

export interface ModuleScierie {
  receptionner(lot: LotLivre, scierie: Scierie, catalogue: TypeDeLigne[]): ResultatDeReception;
}

// ---------------------------------------------------------------- coût d'exploitation (D-0189 L9)

export type NomDeChaine = 'manuelle' | 'mecanisee' | 'cable' | 'cheval'; // D-0154

export interface PosteDeChaine {
  nom: string; // bûcheronnage, abatteuse, porteur, débusqueur, câble…
  coutCentimesParM3: Centimes;
}

export interface ChaineExploitation {
  nom: NomDeChaine;
  postes: PosteDeChaine[];
  rendementM3ParJour: number;
}

export interface ParametresCoutExploitation {
  /** Structure et marge, de 0,10 à 0,15 (S-0163). */
  tauxStructureEtMarge: number;
  /** Organisation de l'exploitation, 4 €/m³ (S-0157). */
  organisationCentimesParM3: Centimes;
}

export interface ModuleOperations {
  coutDuChantier(chaine: ChaineExploitation, volume: Volume, parametres: ParametresCoutExploitation): Centimes;
}

// ---------------------------------------------------------------- chantiers et file des ETF (D-0154, D-0012)

export interface Equipe {
  id: number;
  chaine: NomDeChaine;
  region: string;
}

export interface Chantier {
  id: number;
  chaine: NomDeChaine;
  region: string;
  /** Jour où la coupe convenue est entrée dans la file des ETF. */
  entreEnFile: Jour;
  volumeRestant: Volume;
  /** Équipe au travail ; absente tant que le chantier attend dans la file. */
  equipe?: number;
}

export interface EtatExploitation {
  equipes: Equipe[];
  chantiers: Chantier[];
}

export interface SortieDuJour {
  chantier: number;
  volume: Volume;
}

export interface ModuleExploitation {
  /**
   * Un jour de chantiers : les équipes libres prennent les chantiers de leur chaîne et de leur
   * région, puis chaque chantier en cours sort au plus rendement × facteurCapacite.
   * `facteurCapacite` vaut 1 hors ralentissement d'hiver (voir ModuleHiver).
   */
  avancerUnJour(
    etat: EtatExploitation,
    jour: Jour,
    chaines: ChaineExploitation[],
    facteurCapacite: number,
  ): { etat: EtatExploitation; sorties: SortieDuJour[] };
  /**
   * D-0332 P3, P4 : les chantiers d'exploitation s'arrêtent dans toutes les parcelles pendant la période humide,
   * et les jours de danger de feu extrême.
   */
  chantiersPossibles(enPeriodeHumide: boolean, dangerDeFeuExtreme: boolean): boolean;
}

/** Ralentissement d'hiver à durée variable (D-0012, R04-10). */
export interface ParametresHiver {
  /** Jour de l'année (0 à 364) où commence le ralentissement. `mois_ralentissement`. */
  premierJourDansLAnnee: number;
  /** Bornes de la loi de durée, en jours : loi uniforme en jours entiers (D-0205 G1). */
  dureeMinJours: number;
  dureeMaxJours: number;
}

export interface PeriodeDeRalentissement {
  premierJour: Jour;
  dernierJour: Jour;
}

/** Source de hasard fournie par le socle (D-0136) : un réel uniforme dans [0, 1). */
export interface Tirage {
  uniforme(): number;
}

export interface ModuleHiver {
  periodeDeRalentissement(annee: number, parametres: ParametresHiver, tirage: Tirage): PeriodeDeRalentissement;
  /** D-0334 P3 (`taux_reduction_hiver` retiré) : 0 pendant la période humide, où les chantiers s'arrêtent (D-0332) ; 1 sinon. */
  facteurCapacite(jour: Jour, periode: PeriodeDeRalentissement, parametres: ParametresHiver): number;
}

/** Estimation d'un lot sur pied (R04-14, D-0176). */
export interface ModuleEstimation {
  /** Volume annoncé = vrai × (1 + e) ; e = écart-type × (somme de 12 tirages − 6), borné à 6 écarts-types (D-0205 G2). */
  volumeAnnonce(volumeVrai: Volume, ecartType: number, tirage: Tirage): Volume;
  /**
   * D-0302 : écart-type d'estimation d'un bot acheteur : celui de D-0205 avec expertise ; plus large sans expertise
   * (offre sur le niveau succinct) : × `facteur_erreur_sans_expertise` (1,5, D-0304 P4).
   */
  ecartTypeDEstimation(ecartTypeDeBase: number, avecExpertise: boolean): number;
  /** D-0304 P4 : `facteur_erreur_sans_expertise` = 1,5. */
  facteurErreurSansExpertise(): number;
}

// ---------------------------------------------------------------- stocks (D-0015, D-0206 ; D-0103 à D-0105 amendées)

export type Emplacement =
  | { type: 'bord_de_route'; parcelle: number }
  | { type: 'depot'; depot: number }
  | { type: 'camion'; camion: number }
  | { type: 'stock_entree'; scierie: number }
  | { type: 'box'; scierie: number; classe: number };

/** État d'un dégât sur un lot (D-0206 L1 à L3). */
export interface Degat {
  installe: boolean;
  /** Intensité en % : de la section pour la coloration, de perte de masse pour la pourriture. */
  intensite: number;
  /** Vitesse propre au lot, tirée à l'apparition (L2) ; 0 tant que le dégât n'est pas installé. */
  vitesse: number;
}

export interface LotEnStock {
  id: number;
  essence: string;
  volume: Volume;
  /** Qualité à l'abattage ; les seuils de dégât la font descendre (L4). */
  qualiteALAbattage: ClasseQualite;
  qualite: ClasseQualite;
  jourAbattage: Jour;
  emplacement: Emplacement;
  degats: Record<SorteDeDegat, Degat>;
  /** Attaque d'insectes en cours (scolytes, piqûres noires), posée par les aléas (J5). */
  attaque: boolean;
  /** [CONTRAT PROPOSÉ] Bois sec (après `jours_sechage` en stock sec, écorcé ou débité) : la coloration s'arrête (L3). */
  sec: boolean;
}

export interface Depot {
  id: number;
}

/** Arrosage installé sur un stock en amont du parc à grumes (D-0206 L6, amende D-0105). */
export interface Arrosage {
  emplacement: Emplacement;
  depuis: Jour;
}

export interface EtatStocks {
  lots: LotEnStock[];
  depots: Depot[];
  arrosages: Arrosage[];
}

export interface LoiDeDegat {
  chanceApparition: number; // `chance_apparition`[groupe][sorte], par jour
  vitesse: number; // `vitesse`[groupe][sorte], en % par jour à chaleur 1
  acceleration: number; // `acceleration`[groupe][sorte]
}

export interface ParametresDegradation {
  groupeDeLEssence: Record<string, GroupeDEssences>;
  lois: Record<GroupeDEssences, Record<SorteDeDegat, LoiDeDegat>>;
  /** `facteur_chaleur`[mois], indice 0 = janvier ; nul quand il fait froid. */
  facteurChaleur: number[];
  effetAttaque: number;
  /** `ecart_vitesse_degradation` : écart-type du facteur en cloche de la vitesse propre au lot (D-0208 N1). */
  ecartVitesse: number;
  seuilsColoration: number[]; // 5, 20, 50 % de la section
  seuilsPourriture: number[]; // 2, 5, 10 % de perte de masse
  dureeSuspensionArroseJours: number; // environ 4 ans
  /**
   * D-0242 P4 : facteur de chaleur propre à un groupe et à une sorte, qui remplace `facteurChaleur` pour eux
   * (chêne et châtaignier : coloration de juin à septembre seulement). Indice 0 = janvier.
   */
  facteurChaleurDuGroupe?: Partial<Record<GroupeDEssences, Partial<Record<SorteDeDegat, number[]>>>>;
}

export interface ModuleStocks {
  /** Déplace un lot entier ; refuse un lot inconnu. */
  deplacer(etat: EtatStocks, lot: number, vers: Emplacement): EtatStocks;
  /** Dégradation d'un jour pour tous les lots ; `mois` = mois du calendrier (0 = janvier). */
  degraderUnJour(etat: EtatStocks, jour: Jour, mois: number, parametres: ParametresDegradation, tirage: Tirage): EtatStocks;
  /** Facteur de chaleur appliqué à un groupe et à une sorte ce mois-ci (0 = janvier) : celui du groupe s'il existe (D-0242 P4). */
  facteurChaleurDuMois(groupe: GroupeDEssences, sorte: SorteDeDegat, mois: number, parametres: ParametresDegradation): number;
  /** Installe un arrosage ; refusé sur le parc à grumes (stock d'entrée, box) et en camion. */
  installerArrosage(etat: EtatStocks, emplacement: Emplacement, jour: Jour): EtatStocks;
  /** Arrête un arrosage : les lots repartent comme des bois abattus ce jour-là. */
  arreterArrosage(etat: EtatStocks, emplacement: Emplacement, jour: Jour): EtatStocks;
  /**
   * Étape « transport et stocks » d'une journée (D-0215 J2) : d'abord les arrivées du jour,
   * puis la dégradation. Un lot arrivé ce jour se dégrade dès ce jour.
   */
  journeeDesStocks(
    etat: EtatStocks,
    arrivees: LotEnStock[],
    jour: Jour,
    mois: number,
    parametres: ParametresDegradation,
    tirage: Tirage,
  ): EtatStocks;
  /** D-0330 P4 : manutention au dépôt : `cout_manutention_depot` (2 €/m³) à chaque entrée et à chaque sortie. Rend le coût d'un mouvement, en euros. */
  coutDeManutentionAuDepot(volumeM3: number, coutParM3: number): number;
  /** D-0330 P2 : au-delà de `seuil_autorisation_depot_m3` (1 000 m³), un dépôt attend `delai_autorisation_depot` (9 mois) ; sinon aucun délai. Rend des mois. */
  delaiDAutorisationDuDepot(capaciteM3: number, seuilM3: number, delaiMois: number): number;
  /** D-0330 P3 : le bois sort du dépôt vers une scierie du joueur (priorités de C4) ou par la vente au prix du jour en lots (D-0326 P4). */
  sortiesDuDepot(): ('scierie_du_joueur' | 'vente_en_lots')[];
}

// ---------------------------------------------------------------- transport (D-0014, D-0102, D-0155, D-0192)

export interface ParametresCamion {
  ptraKg: number; // 48 t sur 5 essieux, 57 t sur 6 (D-0155, U-0027)
  masseTracteurKg: number;
  masseRemorqueKg: number;
}

export interface ParametresCoutVoyage {
  partFixeCentimes: Centimes; // chargement et déchargement
  partParKmCentimes: Centimes;
  /** D-0242 P2 bis : au-delà de `palierKm` (150 km), le km coûte `partParKmAuDelaCentimes` (la moitié). Sans palier, un seul tarif. */
  palierKm?: number;
  partParKmAuDelaCentimes?: Centimes;
}

export interface ParametresFlotte {
  camionsParJour: number;
  /** Coefficient de chaque jour de la semaine, indice = jour de semaine du socle (0 à 6). */
  profilHebdomadaire: number[];
}

/** Ce que `transport` lit dans `geographie` (D-0192). */
export interface VueGeographie {
  /** Plus court chemin praticable sur le réseau, en km. */
  distanceReseauKm(origine: number, destination: number): number;
  /** Distance à vol d'oiseau, en km : le transport ne doit PAS s'en servir. */
  distanceVolDOiseauKm(origine: number, destination: number): number;
}

export interface PlaceDeDepot {
  id: number;
  /** Longueur de débardage depuis l'unité de gestion, par piste ou cloisonnement, en m. */
  distanceDebardageM: number;
}

/** C4 (D-0037) ; « commandes du carnet » remplace les commandes primées (D-0245). */
export type PrioriteEnlevement = 'plus_anciens' | 'plus_proches' | 'commandes_du_carnet';

export interface LotAEnlever {
  id: number;
  jourAbattage: Jour;
  distanceKm: number;
  /** D-0245 : le lot sert une commande ferme du carnet (R06-18). */
  sertUneCommandeFerme?: boolean;
}

export interface ModuleTransport {
  /** m³ par camion = (PTRA − tracteur − remorque) / masse volumique verte (R05-09). */
  chargeParCamionM3(camion: ParametresCamion, masseVolumiqueVerteKgParM3: number): number;
  coutDuVoyage(origine: number, destination: number, geographie: VueGeographie, parametres: ParametresCoutVoyage): Centimes;
  /**
   * D-0259 : voyage avec le camion du joueur : `part_variable_camion_propre` × le tarif transporteur (D-0242),
   * conducteur compris ; achat, amortissement et entretien du camion comptés à part.
   */
  coutDuVoyageCamionPropre(origine: number, destination: number, geographie: VueGeographie, parametres: ParametresCoutVoyage, partVariable: number): Centimes;
  /** Nombre de camions disponibles ce jour de la semaine. */
  camionsDuJour(jourDeSemaine: number, flotte: ParametresFlotte): number;
  /** Place de dépôt où l'unité de gestion débarde (D-0192). */
  placeDeDebardage(places: PlaceDeDepot[]): number;
  /** Lots enlevés en premier selon la consigne C4, dans la limite de `nombre`. */
  choisirLesEnlevements(lots: LotAEnlever[], priorite: PrioriteEnlevement, nombre: number): number[];
  /**
   * D-0289 P1 : voyages d'un camion par jour = `duree_conduite_jour_h` (9) / (aller-retour à `vitesse_moyenne_camion_kmh` (50)
   * + `duree_chargement_dechargement_h` (1,5)), arrondi à l'entier inférieur, au moins 1.
   */
  voyagesParJour(distanceAllerKm: number): number;
  /** D-0326 P6 : un voyage se réserve au plus `reservation_voyage_max_semaines` (4) semaines à l'avance. */
  peutReserverUnVoyage(joursAvantLeVoyage: number, maxSemaines: number): boolean;
  /**
   * D-0330 P1 : un grumier peut enlever des lots sur une route empierrée toute l'année ; sur une piste ou sans desserte
   * (`desserte_par_exploitabilite`), jamais pendant la période humide (jours du ralentissement d'hiver, D-0293 P8). Le dépôt est toujours accessible.
   */
  enlevementParGrumierPossible(acces: 'route_empierree' | 'piste' | 'aucune' | 'depot', enPeriodeHumide: boolean): boolean;
  /**
   * D-0332 P1 : le bois d'une unité attend sur une place de dépôt au bord d'une route empierrée si une route passe à moins de
   * `distance_debardage_max` (500 m, limite incluse, précision) ; sinon sur une piste.
   */
  lieuDeChargement(distanceALaRouteEmpierreeM: number, distanceDebardageMaxM: number): 'place_route_empierree' | 'piste';
  /**
   * D-0332 P2 : une place au bord de la route a une capacité (`capacite_place_depot_m3`) ; quand les places à portée sont pleines,
   * le lot attend sur une piste (bloqué en période humide, D-0330).
   */
  ouAttendLeLot(volumeDuLotM3: number, placeLibreSurLesPlacesAPorteeM3: number): 'place_route_empierree' | 'piste';
  /**
   * D-0341 P2, D-0346 (précision) : transfert de grumes triées du parc d'une scierie du joueur vers une autre de ses scieries :
   * admis seulement entre deux scieries du même joueur, aucune saisie, et pour du bois déjà présent dans le parc de départ.
   */
  transfertAdmis(
    de: { proprietaire: number; saisie: boolean },
    vers: { proprietaire: number; saisie: boolean },
    joueur: number,
    volumeAuParcDeDepartM3: number,
    volumeDemandeM3: number,
  ): boolean;
  /** D-0346 (précision) : un transfert se paie au prix du transport : le même coût qu'un voyage entre les deux scieries. */
  coutDuTransfert(origine: number, destination: number, geographie: VueGeographie, parametres: ParametresCoutVoyage): Centimes;
  /** D-0346 (précision) : bilan matière : volume arrivé = volume parti − dégradation éventuelle pendant le transfert. */
  volumeArriveDuTransfert(volumePartiM3: number, degradationM3: number): number;
}

// ---------------------------------------------------------------- consignes (D-0037, D-0122)

export type CodeConsigne = 'C1' | 'C2' | 'C3' | 'C4' | 'C5' | 'C6';

export interface Consigne {
  code: CodeConsigne;
  active: boolean;
  parametres: Record<string, unknown>;
}

export interface ModuleConsignes {
  /** Consignes d'un acteur qui n'a rien réglé. */
  consignesParDefaut(): Consigne[];
  /** D-0299 : C1 par défaut : délai calculé depuis la dégradation de l'essence à la saison, affiché « automatique » avec les jours. */
  delaiC1ParDefaut(essence: string, saison: 'hiver' | 'printemps' | 'ete' | 'automne'): { automatique: true; jours: number };
  /** D-0329 P5 : chaque scierie a ses propres consignes : régler celles d'une scierie ne change pas celles des autres. */
  reglerUneConsigneDeScierie(
    consignesParScierie: Record<string, Consigne[]>,
    scierie: string,
    consigne: Consigne,
  ): Record<string, Consigne[]>;
  /** D-0330 P3 : la consigne C4 reçoit une destination : scierie ou dépôt. */
  destinationsDeC4(): ('scierie' | 'depot')[];
  /**
   * D-0341 P1 : le bois sans destination va à la plus proche des scieries du joueur dont la ligne peut le scier
   * (essence, diamètre entre le minimum et le maximum de sciage, D-0308 P6) ; si aucune ne le peut, à la plus proche. Rend son id.
   */
  scierieDuBoisSansDestination(
    bois: { essence: string; diametreCm: number },
    scieries: { id: number; distanceKm: number; essences: string[]; diametreMinCm: number; diametreMaxCm: number }[],
  ): number;
}

// ---------------------------------------------------------------- transformation à la scierie (D-0157, lot FOR-13)

/** Répartition d'un m³ de billon scié, par essence (D-0157 P1) ; les trois parts font 1. */
export interface Repartition {
  sciages: number;
  connexes: number;
  pertes: number;
}

export interface Debit {
  sciages: Volume;
  connexes: Volume;
  pertes: Volume;
}

export type Debouche = 'structure' | 'emballage' | 'coffrage' | 'palette';

export interface LotDeSciages {
  id: number;
  volume: Volume;
  etat: 'vert' | 'sec';
  /** Jour où il a été posé au parc pour sécher à l'air libre. */
  depuisJour: Jour;
  /** Durée de séchage à l'air libre propre au lot, en semaines (6 à 32, D-0157 P2). */
  semainesSechageAir: number;
  /** Numéro de référence du lot de grumes d'origine (traçabilité EUDR, D-0157 P5). */
  referenceOrigine: string;
}

export interface Sechoir {
  capaciteParCycle: Volume;
  dureeCycleJours: number;
}

export interface ModuleTransformation {
  /** Sciages, connexes et pertes ; le volume scié est conservé. */
  scier(volumeBillons: Volume, essence: string, repartitions: Record<string, Repartition>): Debit;
  /** Sans séchoir : un lot vert devient sec une fois sa durée de séchage à l'air libre écoulée. */
  secherALAir(lots: LotDeSciages[], jour: Jour): LotDeSciages[];
  /** Un cycle de séchoir : sèche au plus sa capacité, en lots entiers, dans l'ordre donné [CONTRAT PROPOSÉ]. */
  cycleDeSechoir(lots: LotDeSciages[], sechoir: Sechoir): LotDeSciages[];
  /** Sans marquage CE, pas de bois de structure (D-0157 P3). */
  debouches(marquageCE: boolean): Debouche[];
  /** Un équipement ajouté (ligne plus puissante, séchoir, atelier) n'est en service qu'après le délai ICPE (D-0157 P4). */
  enService(jourDuDossier: Jour, delaiMiseEnServiceJours: number, jour: Jour): boolean;
  /** D-0243 P7 : régime ICPE selon la puissance cumulée : sous `seuils.declaration` aucun, puis déclaration, puis enregistrement. */
  regimeICPE(puissanceCumuleeKw: number, seuils: { declaration: number; enregistrement: number }): 'aucun' | 'declaration' | 'enregistrement';
  /** D-0243 P7 : délai de mise en service en mois : 0 sans dossier ou en déclaration ; enregistrement 5 mois, ou 7 si le tirage tombe sous `chance_coderst`. */
  delaiICPEMois(regime: 'aucun' | 'declaration' | 'enregistrement', tirage: number, chanceCoderst: number): number;
  /**
   * D-0364 P1, P2 : prix d'un changement de ligne. Même taille : le prix de la ligne, comme pour un bot.
   * Autre taille : la nouvelle ligne plus la différence de prix neuf du bâtiment, du parc et du terrain. L'ancienne ligne ne se revend pas.
   * Vers une ligne plus petite, une différence négative compte pour zéro (précision).
   */
  prixDuChangementDeLigne(prixNouvelleLigne: Centimes, memeTaille: boolean, differencesDePrixNeuf: { batiment: Centimes; parc: Centimes; terrain: Centimes }): Centimes;
  /**
   * D-0364 P1, P3, P4 : état de la scierie pendant un changement de ligne (grande ligne du joueur comprise).
   * Même taille : nouvelle ligne en service le jour même. Autre taille : l'ancienne ligne tourne pendant le délai ICPE,
   * puis arrêt de `duree_arret_changement_ligne_semaines` (6 semaines), puis nouvelle ligne. L'arrêt commence le jour qui suit la fin du délai ICPE ; la nouvelle ligne entre en service au bout des 6 semaines (précision).
   */
  etatPendantLeChangementDeLigne(memeTaille: boolean, jourDuDossier: Jour, delaiICPEJours: number, arretSemaines: number, jour: Jour): 'ancienne_ligne' | 'arret' | 'nouvelle_ligne';
  /** D-0364 P3 : pendant l'arrêt, la scierie ne scie pas, mais paie ses salaires et livre son stock. */
  activitesPendantLArret(): { scie: boolean; paieSesSalaires: boolean; livreSonStock: boolean };
  /** D-0368 P5 : une ligne plus petite, ou pas plus puissante, ne demande pas de dossier ICPE : l'arrêt commence le lendemain. */
  dossierICPEPourLeChangement(puissanceAncienneKw: number, puissanceNouvelleKw: number): boolean;
  /** D-0368 P5 : le dossier porte sur la puissance de la ligne et des séchoirs réunis. */
  puissancePourLeDossier(puissanceLigneKw: number, puissancesSechoirsKw: number[]): number;
  /** D-0368 P2 : la grande ligne du joueur ne scie que des résineux (D-0243 P1). */
  grandeLigneScie(essenceResineuse: boolean): boolean;
  /** D-0364 P3 : les salariés en plus n'arrivent qu'à la mise en service de la nouvelle ligne. */
  salariesPayes(effectifAncien: number, effectifNouveau: number, etat: 'ancienne_ligne' | 'arret' | 'nouvelle_ligne'): number;
  /**
   * D-0243 P5 : connexes d'un sciage, en m³ : l'écorce part en écorces ; le reste non scié (billons − écorce − scié − perte de parc)
   * se partage selon `repartition_connexes` (plaquettes 0,6, sciures 0,4) ; la perte de parc part en plaquettes.
   */
  connexesDuSciage(
    v: { billonsSurEcorce: Volume; ecorce: Volume; scie: Volume; perteDeParc: Volume },
    repartition: { plaquettes: number; sciures: number },
  ): { ecorces: Volume; plaquettes: Volume; sciures: Volume };
  /** D-0243 P4 : prix d'un gros bois hors seuil revendu au marché abstrait : prix du lot × (1 − `taux_decote_gros_bois`). */
  prixDuGrosBois(prixDuLotCentimes: Centimes, tauxDecote: number): Centimes;
  /** D-0243 P4 : délai de revente en jours, tiré uniformément entre 2 et 12 semaines. */
  delaiDeReventeGrosBoisJours(tirage: number, bornesSemaines: [number, number]): number;
  /** D-0243 P8, D-0344 P4 : pénalité d'une commande livrée en retard : `penalite_retard` × valeur MANQUANTE à l'échéance. */
  penaliteDeRetard(valeurManquanteCentimes: Centimes, taux: number): Centimes;
  /** D-0243 P2 : sciages étiquetés d'une année = débit × jours × rendement de parc × rendement de sciage × rendement de tri. */
  sciagesEtiquetesParAn(debitM3Jour: number, jours: number, rendements: { parc: number; sciage: number; tri: number }): Volume;
  /**
   * D-0392 P2 : jours de sciage perdus par an à cause des grosses et très grosses pannes (pannes_ligne_par_an).
   * Les pannes d'une heure n'y sont pas : elles restent dans variabilite_debit_semaine.
   */
  joursPerdusParLesPannes(pannes: { grosse_nombre: number; grosse_duree_jours: number; tres_grosse_nombre: number; tres_grosse_duree_jours: number }): number;
  /**
   * D-0392 P2 : débit des jours sans panne, relevé pour que la moyenne annuelle reste debit_ligne_m3_jour.
   * D-0392 (précision) : la moyenne se compte sur les jours de sciage de l'année, donnés en argument.
   */
  debitDesJoursSansPanne(debitMoyenM3Jour: number, joursDeSciageParAn: number, joursPerdus: number): number;
  /**
   * D-0392 P3 et précision : part du bois en attente qui part d'ordinaire en un mois, calculée à part pour les ventes
   * et pour les transports. Rapport des sommes sur les 6 derniers mois de la partie (les mois disponibles s'il y en a
   * moins) : somme des volumes partis dans le mois ÷ somme des volumes en attente au début de chaque mois.
   * Sans aucun mois passé, rend 1 (tout le bois en attente compte, comme avant). Les mois sont donnés du plus ancien au plus récent.
   */
  partQuiPartEnUnMois(moisPasses: { enAttenteAuDebutM3: number; partiDansLeMoisM3: number }[]): number;
  /**
   * D-0393 P2 (option C) : part des lots présentés qui se vend, appliquée à la prévision des ventes. Rapport des sommes
   * sur les 6 derniers mois de la partie (les mois disponibles s'il y en a moins), comme D-0392 P3 : volume vendu ÷ volume présenté.
   * Mois donnés du plus ancien au plus récent. D-0393 (précision) : sans aucun mois passé, rend 1.
   */
  partDesLotsPresentesQuiSeVend(moisPasses: { presenteM3: number; venduM3: number }[]): number;
  /**
   * D-0398 P1 : part du bois retiré de la vente, qui entre aussi dans la prévision. Même mesure que D-0392 P3 et D-0393 :
   * rapport des sommes sur les 6 derniers mois (les mois disponibles s'il y en a moins), volume retiré ÷ volume présenté.
   * Sans aucun mois passé, rend 1 comme les deux autres parts.
   */
  partDuBoisRetireDeLaVente(moisPasses: { presenteM3: number; retireM3: number }[]): number;
}

// ---------------------------------------------------------------- pilotage de la supply à la semaine (D-0160, I-0048)

export interface Commande {
  client: number;
  volume: Volume;
  ferme: boolean;
}

export interface Etage {
  nom: string;
  volume: Volume;
}

export interface ReservationsDeCamions {
  client: number;
  camions: number;
  annulationsPassees: number;
}

export interface ModulePilotage {
  /** Volume attendu : les fermes, plus les prévisionnelles au `taux_confirmation` (S1). */
  volumeAttendu(carnet: Commande[], tauxConfirmation: number): Volume;
  /** Plan de production de la semaine, borné par la capacité de la ligne (S2). */
  planDeLaSemaine(volumeVoulu: Volume, capaciteSemaine: Volume): Volume;
  /** Chaque étage de la chaîne en jours de sciage couverts, face au plan (S3). */
  joursCouverts(etages: Etage[], planDeLaSemaine: Volume, joursOuvresParSemaine: number): Record<string, number>;
  /** Frais d'annulation d'un camion selon le préavis, lus dans une grille qui baisse avec le préavis (S4). */
  fraisDAnnulation(preavisJours: number, grille: { preavisMinJours: number; fraisCentimes: Centimes }[]): Centimes;
  /** Renforts : au plus la flotte libre du bassin, chacun avec le surcoût d'urgence (S4). */
  renfort(demandes: number, flotteLibre: number, coutCamion: Centimes, surcoutUrgence: number): { camions: number; coutCentimes: Centimes };
  /** S4 bis : les renforts vont d'abord aux clients fidèles, en dernier à ceux qui annulent souvent. */
  ordreDesRenforts(clients: ReservationsDeCamions[]): number[];
  /**
   * D-0215 J3 : le plan s'établit le jour `jour_plan_hebdo` de l'acteur (0 = lundi … 6 = dimanche,
   * mardi = 1 par défaut). Jour de la semaine = (jour + jour_semaine_depart) modulo 7 (D-0183).
   */
  estLeJourDuPlan(jour: Jour, jourSemaineDepart: number, jourPlanHebdo: number): boolean;
  /** D-0215 J3 : le plan porte sur la semaine suivante, du lundi au dimanche. */
  semaineDuPlan(jourDuPlan: Jour, jourSemaineDepart: number): { premierJour: Jour; dernierJour: Jour };
  /** D-0215 J3 : le préavis d'annulation se compte depuis le jour du plan. */
  preavisJours(jourDuPlan: Jour, jourDuCamion: Jour): number;
  /**
   * D-0394 P1 : une semaine se fixe au plus quatre semaines à l'avance (trois pour les camions) ; non fixée, elle se joue en automatique.
   * [CONTRAT PROPOSÉ] semainesDAvance = 1 pour la semaine suivante.
   */
  semainePeutEtreFixee(plan: 'achats' | 'chantiers' | 'camions', semainesDAvance: number): boolean;
  /**
   * D-0394 P2 : volume d'achats voulu pour une semaine. Fixée, elle remplace la consigne C2 ; non fixée (null), C2 s'applique.
   * Les achats non trouvés ne passent pas à la semaine suivante. [CONTRAT PROPOSÉ] pour la forme.
   */
  achatsVoulusDeLaSemaine(semaineFixeeM3: number | null, volumeSelonC2M3: number, nonTrouvesSemainePrecedenteM3: number): number;
  /** D-0394 P1 : cocher un chantier ne le fait pas passer devant les autres dans la file. Rend les identifiants dans l'ordre de la file. */
  ordreDeLaFileDesChantiers(file: { id: string; coche: boolean }[]): string[];
  /** D-0394 P1 : repasser en automatique garde les camions déjà réservés. [CONTRAT PROPOSÉ] pour la forme. */
  camionsApresRetourEnAutomatique(reservations: { semaine: number; voyages: number }[]): { semaine: number; voyages: number }[];
  /**
   * D-0400 P1 : un chantier donné à une équipe l'attend toute la semaine ; s'il n'a pas commencé à la fin de la semaine,
   * il va à la première équipe libre (null si aucune). [CONTRAT PROPOSÉ] pour la forme.
   */
  equipeDuChantier(p: { equipeAffectee: string; semaineTerminee: boolean; equipesLibres: string[] }): string | null;
  /** D-0400 P1 : les machines suivent leur équipe. Rend les machines de l'équipe qui fait le chantier. */
  machinesDuChantier(equipe: string, machinesParEquipe: Record<string, string[]>): string[];
  /** D-0400 P1 : le tableau d'affectation des quatre semaines disparaît pendant un arrêt. */
  tableauDesQuatreSemainesVisible(enArret: boolean): boolean;
}

// ---------------------------------------------------------------- récolte : valeurs et règles de D-0247

export type NiveauDeDesserte = 'sans_desserte' | 'piste' | 'route_empierree';

export interface ModuleRecolte {
  /** P1 : coût d'abattage et de débardage au m³, en euros : tiré uniformément entre 20 et 37 (mécanisable) ou 35 et 60 (câble), plus 4 d'organisation. */
  coutAbattageDebardageM3(terrain: 'mecanisable' | 'cable', tirage: number): number;
  /** P5 : classe de qualité annoncée : fausse d'une classe avec une chance de 0,15, de 0,05 avec un martelage payant. */
  classeAnnoncee(vraie: ClasseQualite, martele: boolean, tirageErreur: number, tirageSens: number): ClasseQualite;
  /**
   * P5 : prix de référence de départ d'une classe, par rapport à Q2.
   * Feuillus : Q1 1,5 ; Q2 1 ; Q3 0,7 ; rebut 0,4. Résineux (D-0289 P2) : Q1 1,1 ; Q2 1 ; Q3 0,85 ; rebut 0,4.
   */
  prixDeReferenceDeLaClasse(prixQ2: number, classe: ClasseQualite, groupe: 'feuillus' | 'resineux'): number;
  /** P5 : part du volume de la bille de pied qui monte d'une classe après un élagage : 0,3, 15 ans plus tard. */
  partMonteeParLElagage(anneesDepuisLElagage: number): number;
  /** P6 : facteur du coût de débardage : sans desserte 1,5 ; piste 1,2 ; route empierrée 1. */
  facteurDebardage(niveau: NiveauDeDesserte): number;
  /** P6, corrigé par D-0332 et D-0334 P2 : aucun chantier en période humide, quelle que soit la desserte. */
  chantierPossible(niveau: NiveauDeDesserte, periodeHumide: boolean): boolean;
  /** P6 : coût de création par mètre linéaire, en euros : piste 15, route empierrée 50. */
  coutDeCreationParM(niveau: 'piste' | 'route_empierree'): number;

  // D-0258 : une équipe = machines + salariés ; une équipe incomplète ne travaille pas.
  /** Ce qui manque pour former l'équipe (vide si elle est complète). */
  manquesDeLEquipe(type: TypeDEquipe, disponible: Partial<Record<MembreDEquipe, number>>): Partial<Record<MembreDEquipe, number>>;
  /** Volume abattu par mois : `capacite_chantiers_mois` si l'équipe est complète, 0 sinon. */
  capaciteMensuelle(type: TypeDEquipe, disponible: Partial<Record<MembreDEquipe, number>>): number;
  // D-0288 P7, P9
  /** P7 : bois d'industrie et d'énergie sous 20 cm (résineux) ou 30 cm (feuillus), taillis et essences non sciées ; sinon sciage. */
  destinationDuBois(diametreCm: number, groupe: 'resineux' | 'feuillus', taillis: boolean, essenceSciee: boolean): 'sciage' | 'industrie_energie';
  /** P7 : prix du bois d'industrie bord de route, € par tonne. */
  prixBoisIndustrieParTonne(): number;
  /**
   * P9 corrigé par D-0301 : au-delà de 30 % de pente, exploitation mécanisée depuis une piste ou une route proche ;
   * le câble seulement pour une coupe en forte pente sans piste à portée de treuil.
   */
  cableNecessaire(pentePct: number, pisteAPorteeDeTreuil: boolean): boolean;
  /** P9 : desserte selon l'exploitabilité : route empierrée (facile), piste (moyenne), aucune au-delà. */
  desserteDeDepart(classe: 'facile' | 'moyenne' | 'difficile' | 'tres_difficile'): 'route_empierree' | 'piste' | 'aucune';
  /** D-0293 P2 : gazole, assurance et transferts d'une ETF = 12 % du prix du chantier. */
  chargesAnnexesETF(prixDuChantier: number): number;
  /** D-0293 P8 : la période humide est faite des jours du ralentissement d'hiver. */
  estEnPeriodeHumide(enRalentissementDHiver: boolean): boolean;
  /**
   * D-0326 P4 : un exploitant sans scierie vend son bois abattu au bord de la route, en lots par essence et qualité (D-0289),
   * de gré à gré au prix du jour. Rend les lots (volumes additionnés) et les acheteurs à qui il peut les proposer.
   */
  lotsBordDeRouteDeLExploitant(billons: { essence: string; qualite: string; volumeM3: number }[]): {
    lots: { essence: string; qualite: string; volumeM3: number }[];
    acheteurs: ('scieries_bots' | 'acheteurs_industrie')[];
  };
}

export type TypeDEquipe = 'mecanisee' | 'manuelle' | 'cable' | 'cheval';
export type MembreDEquipe = 'abatteuse' | 'porteur' | 'debusqueur' | 'cable_mat' | 'equipement_bucheron' | 'cheval' | 'salaries';

// ---------------------------------------------------------------- carnet de commandes de la scierie du joueur (D-0338)

export interface ModuleCarnet {
  /** P1 : une commande ne porte que sur une famille et une essence que la scierie scie déjà. */
  commandeProposable(famille: string, essence: string, dejaSciees: { famille: string; essence: string }[]): boolean;
  /** P1, P2 : prix d'une commande = prix du scénario au jour de la commande × (1 + `prime_commande`) (0). */
  prixDUneCommande(prixDuScenarioDuJour: Centimes, primeCommande: number): Centimes;
  /** P2 : échéance = jour de la commande + `delai_commande_semaines` (4) semaines. */
  echeanceDUneCommande(jourDeCommande: number, delaiSemaines: number): number;
  /**
   * P4 : facteur de réputation sur la part proposée : chaque retard des `duree_memoire_retards_mois` (6) derniers mois
   * la réduit de `baisse_commandes_par_retard` (0,1) ; jamais nul. `agesDesRetardsMois` : âge de chaque retard, en mois.
   * D-0338 (précision) : les baisses se multiplient (0,9^n) ; un retard de 6 mois pile compte encore.
   */
  facteurDeReputation(agesDesRetardsMois: number[], baisseParRetard: number, dureeMemoireMois: number): number;
  /** P2, P4 : volume proposé dans la semaine = production de la semaine × `part_production_en_commandes` × facteur de réputation. */
  volumeProposeEnCommandes(productionDeLaSemaine: Volume, partEnCommandes: number, facteurDeReputation: number): Volume;
  /**
   * P2, D-0338 (précision) : facteur de saison sur la demande de sciages du scénario : fort d'avril à octobre inclus, faible le reste ;
   * les deux valeurs de `saisonnalite_demande_sciages` (v2026-12-28.7 : 1,0833 et 0,8833) sont déjà normalisées : moyenne des 12 mois = 1. `mois` de 1 à 12.
   */
  facteurSaisonnierDeLaDemande(mois: number, table: { avril_octobre: number; novembre_mars: number }): number;
  /** P3, D-0338 (précision), D-0354 P1 (« stock de sciages », vert et sec ensemble) : stock de sciages plein : le surplus se vend au comptant, au prix du scénario ; la ligne ne ralentit pas. */
  entreeAuStockDeSciages(stockM3: Volume, productionM3: Volume, capaciteM3: Volume): { stockM3: Volume; surplusVenduAuComptantM3: Volume };
  /** D-0344 P1, D-0354 P1 : capacité du stock de sciages, vert et sec ensemble = `capacite_stock_sciages_semaines` semaines de production de la ligne. */
  capaciteDuStockDeSciages(productionParSemaineM3: Volume, semaines: number): Volume;
  /** D-0344 P2 : vente au comptant = prix du scénario × (1 − `decote_comptant`) (0,05) ; la commande se paie au prix plein. */
  prixAuComptant(prixDuScenario: Centimes, decoteComptant: number): Centimes;
  /**
   * D-0344 P3, D-0354 P3 : consigne « accepter ce que ma scierie peut tenir » : déjà promis + nouvelle commande ≤ sciages tirés du bois
   * déjà sur le parc à grumes + sciages en stock de la sorte demandée (vert ou sec). Le rythme de la semaine passée ne compte plus.
   * D-0354 (précision) : le déjà promis = toutes les commandes acceptées non livrées ; le bois du parc à grumes compte en sciages verts
   * (après rendements) ; pour une commande de sec, il ne compte que si le séchage peut finir avant la livraison.
   */
  accepterCeQueLaScieriePeutTenir(
    dejaPromisM3: Volume,
    nouvelleCommande: { volumeM3: Volume; sorte: 'vert' | 'sec'; sechagePossibleAvantLaLivraison?: boolean },
    sciagesDuParcAGrumesM3: Volume,
    stock: { vertM3: Volume; secM3: Volume },
  ): boolean;
  /** D-0344 P4 : à l'échéance, le client prend et paie ce qui est prêt ; pénalité sur la valeur manquante ; la commande est close. */
  clotureALEcheance(
    volumeCommandeM3: Volume,
    volumePretM3: Volume,
    prixM3: Centimes,
    penaliteRetard: number,
  ): { livreM3: Volume; payeCentimes: Centimes; penaliteCentimes: Centimes; close: true };
}
