/**
 * Contrat attendu de la forêt (couche C1) — ce que les tests appellent.
 *
 * STATUT : PROPOSITION du fil de tests. Les COMPORTEMENTS viennent des décisions
 * citées dans chaque test ; les NOMS et la FORME ci-dessous peuvent changer, à
 * condition de mettre à jour ce fichier et `branchement.ts`.
 *
 * Grandeurs : le noyau compte en entiers à précision fixe (D-0136), dans une
 * unité choisie par la construction. Les tests ne la connaissent pas : ils
 * passent par `Grandeurs` pour écrire et lire des m³/ha.
 */

/** Volume à l'hectare, dans l'unité interne du noyau. */
export type VolumeParHa = number;

export interface ModuleGrandeurs {
  depuisM3ParHa(m3: number): VolumeParHa;
  versM3ParHa(volume: VolumeParHa): number;
}

/** Les 7 classes de diamètre de 10 cm, nommées par leur centre : 10 (5 à 15 cm), 20, 30, 40, 50, 60, 70+ (dès 65 cm, compte pour 75) (D-0180, E113, D-0292 P8). */
export const NOMBRE_DE_CLASSES = 7;

/** Courbe `A × (1 − exp(−k × t))^c`, t = âge total en années (R03-05, D-0109). */
export interface CourbeParAge {
  A: number;
  k: number;
  c: number;
}

/** Répartition de la croissance entre les classes, pour une tranche (D-0180, I-0060 D3). */
export interface TrancheDeRepartition {
  /** Âge de référence de la tranche (années) en régulier, ou capital (m³/ha) en irrégulier. */
  reference: number;
  /** Part de la croissance qui va dans chaque classe ; somme = 1. */
  parts: number[];
}

/** Lois d'un type de peuplement : toutes leurs valeurs sont des PARAMÈTRES. */
export interface LoisDuType {
  courbeSurPied: CourbeParAge; // V(t)
  courbeProductionTotale: CourbeParAge; // P(t)
  facteurDensiteMax: number; // D-0124
  seuilSousDensite: number; // D-0121
  densiteOptimale: number; // D-0152 C2
  gainDensiteOptimale: number; // D-0152 C2
  repartitionCroissance: TrancheDeRepartition[];
}

export interface EtatParcelleReguliere {
  traitement: 'regulier' | 'taillis';
  ageJours: number;
  /** Production totale P depuis la dernière coupe rase. */
  productionTotale: VolumeParHa;
  /** Volume sur pied par classe de diamètre. */
  volumeParClasse: VolumeParHa[];
  /** Multiplicateur de fertilité, 1 pour la fertilité médiane du type (D-0176). */
  fertilite: number;
}

export interface EtatParcelleIrreguliere {
  traitement: 'irregulier';
  groupe: 'feuillus' | 'resineux';
  volumeParClasse: VolumeParHa[];
  fertilite: number;
}

/** Taux d'accroissement annuel par classe de capital (D-0189 T2). */
export interface TauxParCapital {
  /** Borne basse de la classe de capital, en m³/ha (0, 50, 100, …). */
  capitalMin: number;
  taux: number;
}

export interface ResultatDePas<E> {
  etat: E;
  /** Volume mort pendant le pas (auto-éclaircie), qui va au bois mort (D-0152). */
  mortalite: VolumeParHa;
}

/** Quatre types d'éclaircie (D-0202 E1) ; par le bas est le type par défaut (E7). */
export type ModeEclaircie = 'systematique' | 'par_le_bas' | 'par_le_haut' | 'mixte';

export interface OptionsEclaircie {
  /** `rapport_ve_v_cible`[type] (PARAMÈTRE, D-0203 F2). */
  rapportCible: number;
  /** Volume moyen d'un arbre de chaque classe, en m³ (I-0060 D1) : sert à compter les tiges. */
  volumeMoyenArbreM3: number[];
}

export interface ModuleCroissance {
  /**
   * D-0284 P1 : plafond du sur-pied propre à l'unité = courbe × `facteur_densite_max` × multiplicateur de fertilité,
   * jamais inférieur au volume de départ de l'unité (m³/ha). [CONTRAT PROPOSÉ] forme.
   */
  plafondDeLUnite(volumeCourbeM3Ha: number, facteurDensiteMax: number, multiplicateurFertilite: number, volumeDeDepartM3Ha: number): number;
  /** D-0284 P2 : multiplicateur de croissance = indice de fertilité ^ `exposant_fertilite` du type. */
  multiplicateurDeCroissance(indiceDeFertilite: number, exposantDuType: number): number;
  volumeCourbe(courbe: CourbeParAge, ageAnnees: number): VolumeParHa;
  volumeSurPied(etat: { volumeParClasse: VolumeParHa[] }): VolumeParHa;
  /** Facteur appliqué à l'accroissement de P selon la densité relative (sur-pied / plafond), D-0152 C2. */
  facteurDensite(densiteRelative: number, lois: LoisDuType): number;
  /** Part de croissance par classe à un âge donné, interpolée entre les tranches (I-0060 D3). */
  repartitionA(reference: number, tranches: TrancheDeRepartition[]): number[];
  /** Un pas mensuel en futaie régulière ou en taillis (R03-06, D-0183). */
  pasMensuelRegulier(
    etat: EtatParcelleReguliere,
    lois: LoisDuType,
    mois: { joursDuMois: number; effetAnnee: number },
  ): ResultatDePas<EtatParcelleReguliere>;
  /** Un pas mensuel en futaie irrégulière (R03-09, D-0189). */
  pasMensuelIrregulier(
    etat: EtatParcelleIrreguliere,
    taux: TauxParCapital[],
    tranches: TrancheDeRepartition[],
    mois: { joursDuMois: number; effetAnnee: number },
  ): ResultatDePas<EtatParcelleIrreguliere>;
  /**
   * Éclaircie d'un volume donné (D-0203) : P ne change pas (D-0121) ; le
   * prélèvement porte sur toutes les classes, avec une pondération monotone en
   * diamètre réglée pour atteindre le rapport Ve/V cible. Ve/V = volume moyen
   * d'une tige enlevée / volume moyen d'une tige avant l'éclaircie. Le rapport
   * obtenu est rendu pour être affiché (F5) ; un avertissement est rendu si la
   * cible est inaccessible (F4).
   */
  eclaircir<E extends EtatParcelleReguliere | EtatParcelleIrreguliere>(
    etat: E,
    volume: VolumeParHa,
    mode: ModeEclaircie,
    options: OptionsEclaircie,
  ): { etat: E; preleveParClasse: VolumeParHa[]; rapportObtenu: number; avertissement?: string };
  /** Mortalité de fond de l'année, au taux déjà tiré pour cette parcelle (R03-15). */
  mortaliteDeFond<E extends EtatParcelleReguliere | EtatParcelleIrreguliere>(etat: E, tauxTire: number): ResultatDePas<E>;
  /** Coupe rase d'un taillis : l'âge repart de zéro, sans plantation (U-0061). */
  couperTaillisARas(etat: EtatParcelleReguliere): { etat: EtatParcelleReguliere; recolte: VolumeParHa };
  /**
   * Passage du régulier à l'irrégulier : le capital vaut le sur-pied (D-0131, C-0003 point 17) ; la répartition
   * par diamètre reste celle du régulier (D-0233 X1).
   */
  passerEnIrregulier(etat: EtatParcelleReguliere, groupe: 'feuillus' | 'resineux'): EtatParcelleIrreguliere;
  /**
   * D-0233 X1 : « en conversion » tant que la répartition s'écarte de la cible de plus de
   * `tolerance_structure_irreguliere`. Écart = ½ Σ |part de la classe − part cible| [CONTRAT PROPOSÉ].
   */
  enConversion(etat: { volumeParClasse: VolumeParHa[] }, cibleParClasse: VolumeParHa[], tolerance: number): boolean;
  /**
   * D-0233 X2 : de l'irrégulier au régulier. Le régime régulier ne commence qu'à une coupe de renouvellement
   * (coupe rase, ou dernière coupe d'une régénération progressive) : âge 0. Toute autre coupe laisse la parcelle irrégulière.
   */
  apresUneCoupeVersLeRegulier(
    etat: EtatParcelleIrreguliere,
    coupe: 'rase' | 'derniere_coupe_progressive' | 'jardinage' | 'eclaircie',
  ): EtatParcelleReguliere | EtatParcelleIrreguliere;
  /** Tiges par hectare, déduites du volume moyen d'un arbre de chaque classe (I-0060 D1). */
  tigesParHa(etat: { volumeParClasse: VolumeParHa[] }, volumeMoyenArbreM3: number[]): number;
  /**
   * Coupe jardinée (D-0227 F3) : prélève l'excédent des classes au-dessus de la cible, gros bois d'abord ou petits
   * d'abord, sans dépasser `prelevement_max_jardinage` du volume sur pied.
   */
  couperEnJardinant(
    etat: EtatParcelleIrreguliere,
    cibleParClasse: VolumeParHa[],
    options: { ordre: 'gros_d_abord' | 'petits_d_abord'; prelevementMax: number },
  ): { etat: EtatParcelleIrreguliere; preleveParClasse: VolumeParHa[] };
  /** La coupe jardinée repasse tous les `rotation_jardinage` ans (D-0227 F3). */
  estAnneeDeJardinage(anneeDuDernierPassage: number, annee: number, rotationJardinage: number): boolean;
  /**
   * Taux de mortalité de fond de l'année (D-0227 F4, amendée par D-0287 P2) :
   * taux_type × (1 + cv_mortalite × z_parcelle) × facteur sécheresse, jamais négatif ;
   * facteur sécheresse = (1 + sensib_mortalite_secheresse × max(0, −z_région)) / 1,20, de moyenne 1.
   */
  tauxDeMortaliteDeLAnnee(tauxDuType: number, zParcelle: number, zRegion: number, p: { cvMortalite: number; sensibMortaliteSecheresse: number }): number;
  /** D-0287 P1 : dans une année, la parcelle perd la plus forte des deux mortalités (de fond, au plafond), pas leur somme. [CONTRAT PROPOSÉ] forme. */
  mortaliteRetenueDeLAnnee(mortaliteDeFondM3Ha: number, mortaliteAuPlafondM3Ha: number): number;
  // D-0288 P2, P3
  /**
   * Diamètre moyen pondéré par le volume : Σ(diamètre de la classe × volume) / Σ volume.
   * Classes nommées par leur centre (D-0292 P8, comme l'IGN) ; la classe ouverte « 70 et plus » compte pour `diametre_classe_ouverte_cm` (75). [CONTRAT PROPOSÉ]
   */
  diametreMoyenPondere(volumesParClasse: { classeCm: number; classeOuverte?: boolean; volumeM3: number }[]): number;
  /** P2 : une unité régulière est exploitable quand ce diamètre atteint `diametre_exploitabilite_cm` de son essence ; le propriétaire décide ensuite. */
  exploitable(diametreMoyenCm: number, diametreDExploitabiliteCm: number): boolean;
  /** P2 : un taillis se coupe à `age_coupe_taillis_ans` (30). */
  taillisACouper(ageAnnees: number, ageDeCoupe: number): boolean;
  /** P3 : coût de plantation après coupe finale (€/ha) : pin maritime 2 200, autres résineux 5 000, peuplier 5 200, feuillus 0 (régénération naturelle). */
  coutDePlantationHa(groupe: 'pin_maritime' | 'autres_resineux' | 'peuplier' | 'feuillus'): number;
}

/** Bois mort d'une parcelle, en deux stocks (R03-12, D-0227 F2). */
export interface BoisMort {
  surPied: VolumeParHa;
  auSol: VolumeParHa;
}

export interface ModuleBoisMort {
  /**
   * Une année : la mortalité entre sur pied ; les chablis non exploités et les rémanents entrent au sol ;
   * le bois sur pied tombe au sol au rythme `taux_chute_bois_mort` ; les deux stocks se décomposent
   * en exponentielle négative au taux k de l'essence.
   */
  uneAnnee(
    stock: BoisMort,
    apports: { mortalite: VolumeParHa; chablisNonExploites: VolumeParHa; remanents: VolumeParHa },
    p: { tauxChute: number; k: number },
  ): BoisMort;
}

export interface ModuleClimat {
  /** Effet année d'une région : multiplicateur tiré autour de 1 avec la graine de la partie (D-0152 C1). */
  effetAnnee(grainePartie: number, region: string, annee: number, ecartEffetAnnee: number): number;
  /** Effet année d'une essence : 1 + z × ecart_effet_annee[région] × sensibilite_climat[essence] / 0,08, même z pour la région et l'année (D-0227 F1). */
  effetAnneeDeLEssence(grainePartie: number, region: string, annee: number, ecartEffetAnnee: number, sensibiliteClimat: number): number;
}

// ---------------------------------------------------------------- aléas et gibier (D-0230, D-0231, D-0232, D-0239)

export type Pression = 'faible' | 'moyenne' | 'forte';

export interface ParametresAleas {
  probabiliteTempeteMajeure: number;
  sensibiliteVent: Record<string, number>;
  tauxAbroutissement: Record<Pression, number>;
  appetence: Record<string, number>;
  facteurRegenerationNaturelle: number;
  partEpiceaTueeParAnnee: number[];
  facteurEteChaud: number;
  partSortiePourProteger: number;
  amendeDebroussaillementParM2Centimes: number;
}

export type CauseDeDepart = 'travaux' | 'infrastructures' | 'interface_habitat_foret' | 'malveillance' | 'foudre';

export interface ModuleAleas {
  /** Valeurs de départ du fichier de paramètres pour ces règles. */
  parametres(): ParametresAleas;

  // Tempête (D-0230)
  /** T1 : une tempête majeure frappe la région cet hiver si le tirage est sous la probabilité. */
  tempeteCetHiver(tirage: number, probabilite: number): boolean;
  /** T1 : mois de la tempête, tiré dans l'hiver (octobre à mars). */
  moisDeLaTempete(tirage: number): number;
  /** T2 : direction du couloir, en degrés ; 0 = d'ouest en est, 45 = du sud-ouest au nord-est. */
  directionDuCouloir(tirage: number): number;
  /** T2 : dégâts selon la distance à l'axe, rapportée à la demi-largeur du couloir : cœur = 40 % de la zone. */
  degatsDansLeCouloir(distanceRelativeALAxe: number): 'lourds' | 'legers' | 'aucun';
  /** T3 : facteur de sol, d'après les relevés IGN hérités par l'unité. */
  facteurSol(sol: { superficiel: boolean; engorgeEnHiver: boolean }): number;
  /**
   * D-0248 P3 : part abattue selon la hauteur dominante : 0,05 sous le seuil (15 m en résineux, 20 m en feuillus),
   * 0,3 jusqu'à 25 m, 0,6 au-delà.
   */
  /** D-0291 : facteur d'exposition : 1,3 si l'exposition va de 225 à 315° (ouest) ; 1 sinon ; une unité de plaine sans pente (null) n'a pas d'exposition. */
  facteurExposition(expositionDegres: number | null): number;
  partSelonLaHauteur(hauteurDominanteM: number, groupe: 'resineux' | 'feuillus'): number;
  /** T3 : part abattue = part_abattue[hauteur] × sensibilite_vent[essence] × facteur_sol, au plus 1. */
  partAbattue(partSelonHauteur: number, sensibiliteVent: number, facteurSol: number): number;
  /** D-0331 P4 (complète D-0230 T2) : sur les bords du couloir, part abattue = `part_abattue_bords` (0,3) × celle du cœur. */
  partAbattueSurLesBords(partAbattueAuCoeur: number, partBords: number): number;

  // Scolytes (D-0231)
  /** S1 : une tige de cette essence peut-elle être attaquée ? */
  peutEtreAttaquee(essence: 'epicea' | 'sapin' | 'pin', situation: { chablis: boolean; epidemie: boolean; anneeSeche: boolean }): boolean;
  /** S2 : bascule en épidémie au deuxième printemps après une tempête si les chablis d'épicéa restés dépassent le seuil, ou après un été sec. */
  basculeEnEpidemie(e: {
    printempsDepuisLaTempete: number | null;
    chablisEpiceaRestesM3Ha: number;
    seuilChablis: number;
    zClimatiqueDeLEte: number;
    seuilSecheresse: number;
  }): boolean;
  /** S3 : part d'épicéa tuée dans l'année d'épidémie n (1, 2, 3…), × facteur un été chaud. */
  partEpiceaTuee(anneeDEpidemie: number, eteChaud: boolean, p: ParametresAleas): number;
  /** S4 : un propriétaire qui sort au moins 80 % des arbres attaqués avant l'envol (fin avril) ne crée pas de foyer autour de lui. */
  creeUnFoyer(partSortie: number, sortieAvantLEnvol: boolean): boolean;
  /** S5 : l'épidémie retombe après deux étés sans sécheresse et sans chablis frais. */
  epidemieRetombe(etesCalmesDeSuite: number): boolean;

  // Incendie (D-0232)
  causesDeDepart(): CauseDeDepart[];
  /** I1 bis : chaque chance de départ est multipliée par le danger du jour. */
  chanceDeDepart(chanceDeBase: number, dangerDuJour: number): number;
  // L'échelle par classe d'inflammabilité (I1 ter, D-0241 R1) est remplacée par celle du type de peuplement (D-0295 P4) : voir `combustibilite`.
  /** I3, D-0241 R2 : route 0,5, piste DFCI 0,6, pare-feu 0,8, autre piste 0,3 ; × 1,5 en massif équipé DFCI, au plus 1. */
  chanceDArret(coupure: 'route' | 'piste_dfci' | 'pare_feu' | 'autre_piste', massifEquipeDFCI: boolean): number;
  /**
   * D-0333 P4 et précision : les secours n'agissent qu'au passage d'une voie carrossable pour leurs engins, route ou piste DFCI (S-0100) :
   * chance = (chance d'arrêt de la coupure + `chance_arret_secours` (0,1)) × `facteur_massif_equipe_dfci` (1,5) en massif équipé, au plus 1.
   * Pare-feu, autre piste ou absence de coupure : aucun effet des secours.
   * D-0334 P1 : sans route ni piste, il reste `chance_arret_sans_coupure` (0,1), sans secours ; × 1,5 en massif équipé (précision).
   */
  chanceDArretAvecSecours(
    coupure: 'route' | 'piste_dfci' | 'pare_feu' | 'autre_piste' | null,
    massifEquipeDFCI: boolean,
    p: { chanceArretSecours: number; facteurMassifEquipe: number; chanceArretSansCoupure: number },
  ): number;
  /** D-0333 P4 : le feu passe à toutes les voisines sous le vent (chaque passage peut être arrêté, D-0232 I2). Rend leurs ids. */
  voisinesAtteintesParLeFeu(voisines: { id: number; sousLeVent: boolean }[]): number[];
  /** I4, D-0241 R3 : part en faible intensité = 1 − 0,7 × (1 − `effet_equipements_dfci` × préparation), préparation de 0 à 1. */
  partFaibleIntensite(preparation: number, effetEquipementsDfci: number): number;

  // Gibier (D-0239)
  /** G1 : part des plants abroutis dans l'année ; aucune pour un plant protégé. */
  partAbroutie(pression: Pression, essence: string, regenerationNaturelle: boolean, protege: boolean, p: ParametresAleas): number;
  /** G1 : un plant abrouti perd une année de croissance en hauteur. */
  ageDeSortieDAtteinte(ageSansAbroutissement: number, anneesAbrouties: number): number;
  /** G2 : la plantation échoue si la densité de plants vivants et non retardés passe sous le seuil de réussite. */
  plantationEchoue(densiteVivanteNonRetardee: number, seuilDeReussite: number): boolean;
  /** G3 : le cerf écorce seulement en pression forte. */
  ecorcage(pression: Pression): boolean;
  /** G4, D-0241 R4 : coût d'une clôture par hectare, paliers du barème S-0304, en euros : sous 4 ha, de 4 à 10 ha, au-delà. */
  coutClotureParHa(surfaceHa: number): number;
  /** G4, D-0241 R4 : coût des protections individuelles par hectare, mêmes paliers de surface. */
  coutProtectionsIndividuellesParHa(surfaceHa: number): number;
  /** G5, D-0241 R5 : en irrégulier, le recrutement est × (1 − part abroutie) ; l'accroissement du capital ne change pas. */
  effetSurLIrregulier(partAbroutie: number): { facteurRecrutement: number; facteurAccroissement: number };
  /** D-0293 P5 : poids mensuel du feu, mois de 1 (janvier) à 12. */
  poidsMensuelDuFeu(mois: number): number;
  /**
   * D-0293 P5 et D-0295 P4 : une seule échelle de combustibilité, celle du type de peuplement,
   * × 1,5 sous-bois de lande × 0,6 débroussaillé × 0,8 éclairci depuis moins de 5 ans (facteurs de D-0241 R1).
   */
  combustibilite(
    type: 'resineux_plantation' | 'resineux_montagne' | 'chenes' | 'autres_feuillus' | 'taillis' | 'peupleraie',
    etat: { sousBoisDeLande: boolean; debroussaillee: boolean; anneesDepuisEclaircie: number | null },
  ): number;
  /** D-0293 P5 : part de la forêt brûlée par an : 0,1 % en Nouvelle-Aquitaine et Occitanie, 0,02 % ailleurs. */
  partDeForetBruleeParAn(region: string): number;
  /**
   * D-0332 P4 (lecture de l'assistant) : danger de feu extrême = mois de `poids_mensuel_feu` ≥ 1,5 dans une année sèche
   * (effet année sous −1 écart-type, D-0291 P1).
   */
  dangerDeFeuExtreme(poidsDuMois: number, effetAnnee: number, ecartTypeEffetAnnee: number, seuilDanger: number): boolean;
  /** D-0334 P1 : un feu démarre sur `part_parcelle_feu_naissant` de la parcelle de départ. Rend la surface brûlée au départ, en ha. */
  surfaceDuFeuNaissant(surfaceDeLaParcelleHa: number, partFeuNaissant: number): number;
  /**
   * D-0334 P1, D-0335 P2 : une attaque au départ éteint le feu avant les voisines si tirage < `chance_extinction_au_depart` (0,99) ;
   * les jours de danger extrême, `chance_extinction_danger_extreme` (0,89, D-0339) la remplace.
   */
  eteintAuDepart(tirage: number, chanceExtinction: number, chanceExtinctionDangerExtreme: number, dangerExtreme: boolean): boolean;
  /** D-0335 P5 : un feu éteint au départ brûle `part_parcelle_feu_naissant` de la parcelle ; non éteint, il la brûle toute. Rend des ha. */
  surfaceBruleeDansLaParcelleDeDepart(surfaceDeLaParcelleHa: number, partFeuNaissant: number, eteintAuDepart: boolean): number;
  /** D-0334 P5 : à la création du bassin, massif équipé DFCI selon `massifs_equipes_dfci_depart` (pin maritime de Nouvelle-Aquitaine). */
  massifEquipeDFCIAuDepart(region: string, essenceDuMassif: string, table: Record<string, string[]>): boolean;
}
