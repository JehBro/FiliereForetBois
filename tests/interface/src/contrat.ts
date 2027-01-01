/**
 * Forme attendue de la couche de vue de l'interface (C6, module `interface_iso`).
 *
 * Ces tests sont INDICATIFS (D-0185) : ils ne sont pas une condition de fin.
 * Ils ne testent pas le dessin (scène 3D, D-0126) mais ce que l'écran doit montrer :
 * fonctions pures qui, à partir de l'état du jeu, donnent le contenu d'une vue.
 *
 * [CONTRAT PROPOSÉ] toute la forme de ce fichier (noms, découpage en fonctions) :
 * les décisions fixent ce qui est montré, pas la forme du code.
 */

export type NiveauDeZoom = 'bassin' | 'massif' | 'unite_de_gestion';

/** `seuils_zoom` (PARAMÈTRE, D-0195) : distances de caméra où l'on change de niveau. */
export interface SeuilsZoom {
  /** Au-dessus de cette distance, on voit le bassin. */
  bassinAuDelaDe: number;
  /** Au-dessus de cette distance (et sous la précédente), on voit le massif ; en dessous, l'unité de gestion. */
  massifAuDelaDe: number;
}

/** Calques de la carte (D-0195, U-0096). */
export type Calque =
  // de loin, le bassin
  | 'massifs' | 'grandes_routes' | 'villes' | 'zones_activite' | 'usines' | 'depots' | 'flux_de_bois'
  // au milieu, le massif
  | 'proprietes' | 'unites_de_gestion' | 'series' | 'routes_forestieres' | 'pistes' | 'places_de_depot' | 'zonage'
  // Copie adaptée (lot indicatif) : routes de campagne, chemins et cours d'eau dessinés en plus.
  | 'routes_de_campagne' | 'rivieres' | 'ruisseaux'
  // de près, l'unité de gestion
  | 'chemins' | 'arbres' | 'chantiers' | 'ornieres'
  // jamais (D-0036)
  | 'camions_animes';

export type ObjetCliquable = 'parcelle' | 'serie' | 'scierie' | 'depot';
export type Panneau = 'panneau_parcelle_ou_serie' | 'panneau_scierie' | 'panneau_depot';

export interface ParcelleVue {
  id: string;
  // forestier
  type: string;
  essences: Record<string, number>; // essence -> volume m³
  volumeM3: number;
  volumesParClasseDeDiametre: Record<string, number>; // classe -> m³
  qualite: string;
  ageOuCapital: number;
  station: string;
  // foncier
  surfaceHa: number;
  sectionCadastrale: string;
  proprietaire: string;
  fonds: string;
  desserte: string;
  servitudesEtProtections: string[];
  documentDeGestion: string;
  // compléments N1
  certification: string;
  assurance: string;
  obligations: string[];
  activitePrincipale: string;
  valeurCentimes: number;
  horsMarche?: boolean;
}

/** État d'une parcelle tel que le jeu le connaît (D-0302). [CONTRAT PROPOSÉ] */
export interface EtatConnuDeLaParcelle {
  surfaceHa: number;
  type: string;
  essencePrincipale: string;
  classeDAgeOuDeCapital: string;
  classeDExploitabilite: string;
  volumeM3: number;
  volumesParClasseDeDiametre: Record<string, number>;
}

export interface FicheSuccincte {
  surfaceHa: number;
  type: string;
  essencePrincipale: string;
  classeDAgeOuDeCapital: string;
  classeDExploitabilite: string;
}

export interface PanneauParcelle {
  forestier: { type: string; essences: string[]; volumeM3: number; diametres: Record<string, number>; qualite: string; ageOuCapital: number; station: string };
  foncier: { surfaceHa: number; sectionCadastrale: string; proprietaire: string; fonds: string; desserte: string; servitudesEtProtections: string[]; documentDeGestion: string };
  certification: string;
  assurance: string;
  obligations: string[];
  activitePrincipale: string;
  horsMarche: boolean;
}

export interface Agregat {
  nombre: number;
  surfaceHa: number;
  volumeM3: number;
  valeurCentimes: number;
  /** Part du volume par essence, somme 1. */
  partsParEssence: Record<string, number>;
  volumesParClasseDeDiametre: Record<string, number>;
  /** Obligations de toutes les parcelles, sans doublon. */
  obligations: string[];
}

export type MotifDAvertissement = 'reglementation' | 'certification';

export interface ActionContestee {
  motif: MotifDAvertissement;
  regle: string;
  sanction: string;
  fiche: string;
}

export interface FenetreDAvertissement {
  motif: string;
  sanction: string;
  fiche: string;
  choix: ('confirmer' | 'renoncer' | 'refuser')[];
}

export interface DecisionProposee { nom: string; coutCentimes?: number; effetAttendu?: string }
export interface DecisionAffichee { nom: string; coutCentimes: number; effetAttendu: string }

/** Copie adaptée : négociant ajouté par D-0267. */
export type Role = 'scieur' | 'transporteur' | 'exploitant' | 'forestier' | 'negociant';
export interface ParametreReglable { nom: string; valeur: number | string; valeurParDefaut: number | string }

export type ModeDePartie = 'solo' | 'scenario' | 'multijoueur';

export interface IndicationVisuelle { couleur: string; libelle: string; icone?: string }

export interface EvenementJournal { date: string; type: string; texte: string }

export type EcranDeRetour =
  | { ecran: 'rattrapage'; joursFaits: number; joursTotal: number }
  | { ecran: 'resume_de_l_absence'; evenements: EvenementJournal[] };

export interface ModuleInterface {
  // D-0195 zoom continu
  niveauDeZoom(distanceCamera: number, seuils: SeuilsZoom): NiveauDeZoom;
  calquesVisibles(niveau: NiveauDeZoom, options?: { fluxDeBois?: boolean }): Calque[];

  // D-0123 carte + panneaux
  panneauOuvertPar(objet: ObjetCliquable): Panneau;

  // D-0169 N1, U-0097
  /** Panneau d'une parcelle expertisée : l'état forestier est celui de la dernière expertise, figé à sa date (D-0302). */
  panneauParcelle(parcelle: ParcelleVue): PanneauParcelle;
  /**
   * D-0302 : sans expertise, même pour ses propres parcelles, la fiche ne montre que surface, type, essence principale,
   * classe d'âge ou de capital et classe d'exploitabilité ; ni volume ni diamètres.
   */
  ficheSansExpertise(etat: EtatConnuDeLaParcelle): FicheSuccincte;
  /** D-0302 : âge affiché d'une expertise, en jours. */
  ageDeLExpertise(jourDeLExpertise: number, aujourdhui: number): number;
  agregerParcelles(parcelles: ParcelleVue[]): Agregat;
  /** U-0097 : chaque décision affiche son coût et son effet attendu avant validation ; sinon elle n'est pas proposée. */
  decisionsAffichables(decisions: DecisionProposee[]): DecisionAffichee[];

  // D-0161, D-0169 N2
  fenetreDAvertissement(action: ActionContestee): FenetreDAvertissement;

  // D-0169 N5
  ongletsDuPilotage(): Role[];
  parametresDuPilotage(role: Role, reglages: Record<string, number | string>): ParametreReglable[];

  // N6 vitesse et pause (D-0148, D-0149)
  controleDuTempsVisible(mode: ModeDePartie): boolean;

  // N7 accessibilité
  indicationDeClasseDeQualite(classe: string): IndicationVisuelle;
  indicationDAlerte(niveau: string): IndicationVisuelle;
  taillesDeTexte(): number[];

  // V9 journal, V10 retour
  filtrerJournal(evenements: EvenementJournal[], filtre: { types?: string[]; depuis?: string }): EvenementJournal[];
  // D-0253 cadre permanent
  elementsDuBandeau(): ('date_et_saison' | 'tresorerie' | 'valeur_nette' | 'alertes')[];
  ecransDeLaBarre(): string[];
  /** P3 : où s'affiche une alerte selon son niveau. */
  affichageDUneAlerte(niveau: 'urgent' | 'a_surveiller' | 'information'): ('bandeau' | 'pastille' | 'journal')[];
  /** P4 : résumé de l'absence, 5 lignes au plus. */
  resumeDeLAbsence(journalDeLAbsence: EvenementJournal[]): string[];
  /** P4, P5 : ordre des écrans à l'arrivée. */
  ordreALArrivee(): ('retour' | 'resume' | 'gain_de_carte' | 'carte')[];

  // D-0254 visite type
  /** P3 : liste « À décider », triée par date limite. */
  listeADecider(choix: { objet: string; dateLimite: string }[]): { objet: string; dateLimite: string }[];
  /** P3 bis : repère qui pulse ; au plus 3 pulsations par seconde, fixe si l'animation est coupée. */
  pulsationsParSecondeDuRepere(animationCoupeeDansLeCompte: boolean): number;
  /** P6 : seuls e-mails envoyés en janvier. */
  emailsEnvoyes(): string[];

  // D-0260 à D-0262
  rolesDEntree(): ('proprietaire' | 'scieur' | 'negociant' | 'exploitant' | 'transporteur')[];
  objectifsDuRole(role: 'proprietaire' | 'scieur' | 'negociant' | 'exploitant' | 'transporteur'): { id: string; recompenseCentimes: number }[];
  ecrans(): string[];
  /** D-0286 : étapes de V16 selon l'entrée choisie ; la région vient après le métier ; le tutoriel a une région imposée. */
  etapesDuPremierLancement(entree: 'role' | 'tutoriel' | 'bac_a_sable'): string[];

  // D-0275 charte : contraste WCAG 2.2 AA
  rapportDeContraste(couleurTexte: string, couleurFond: string): number;
  contrasteSuffisant(couleurTexte: string, couleurFond: string, grandTexteOuComposant: boolean): boolean;

  // D-0269 journal du joueur : détail sur `duree_detail_journal_joueur_annees`, puis un bilan par an
  journalConserve(evenements: EvenementJournal[], anneeCourante: number, dureeDetailAnnees: number): { details: EvenementJournal[]; bilansParAnnee: number[] };

  // D-0276 états visuels
  stadesVisibles(): string[];
  arbresAffiches(tiges: number, tigesParArbreAffiche: number, plafondParParcelle: number): number;

  ecranDeRetour(rattrapage: { joursFaits: number; joursTotal: number }, journalDeLAbsence: EvenementJournal[]): EcranDeRetour;
  /** D-0298 : pas d'objectifs communs en janvier. */
  objectifsCommuns(): { id: string }[];
  /** D-0298 : une fois les quatre objectifs d'un rôle atteints, le panneau propose un autre métier. */
  proposeUnAutreMetier(objectifsAtteints: number): boolean;
  /** D-0298 : « semaine complète de voyages » : chaque camion a au moins un voyage vendu chaque jour du lundi au vendredi d'une même semaine. Une ligne par camion, cinq nombres (lundi à vendredi). */
  semaineCompleteDeVoyages(voyagesVendusParCamion: number[][]): boolean;
  /** D-0298 : « écouler un stock avant qu'il se dégrade » : tout le lot vendu avant la perte d'une classe de qualité. */
  stockEcouleAvantDegradation(lot: { partVendue: number; classePerdueAvantLaFinDeLaVente: boolean }): boolean;
  /** D-0312 : parcours d'achat sans paiement : boutique, formule, récapitulatif avec le prix, moyen de paiement, remerciement. */
  etapesDuParcoursDAchat(): string[];
  formulesDAchat(): string[];
  moyensDePaiement(): string[];
  /** D-0312 : champs saisis à chaque étape ; aucune donnée de paiement n'est jamais demandée. */
  champsDemandes(etape: string): string[];
  /** D-0312 : à la place du paiement, une fenêtre de remerciement qui contient `lien_soutien`. */
  fenetreDeRemerciement(lienSoutien: string): { texte: string; lien: string };
  /** D-0312 : réglage `offre_boutique`, « sans_avantage » par défaut. */
  offreBoutiqueParDefaut(): 'sans_avantage' | 'avec_credits';
  /** D-0342 P1 : offres de la boutique ; les crédits de jeu n'apparaissent qu'avec `offre_boutique` = « avec_credits ». */
  offresDeLaBoutique(offre: 'sans_avantage' | 'avec_credits'): string[];
  /** D-0342 P1 : une région de lancement est gratuite ; une région ajoutée après le lancement s'achète. */
  regionPayante(region: string, regionsDeLancement: string[]): boolean;
  /** D-0342 P2 : prix affiché d'une offre, en € TTC, lu dans `prix_boutique`. */
  prixAffiche(offre: string, prixBoutique: Record<string, number>): number;
  /** D-0329 P4 : réglages de V20 : « animations » se construit (D-0276) ; pas de son en janvier. */
  reglagesDeV20(): string[];
  /**
   * D-0329 P5 : avec plusieurs scieries, le joueur choisit la scierie à l'achat d'une coupe ou d'un lot.
   * D-0329 (précision) : avec une seule scierie, elle est prise sans question ; sans scierie, aucune.
   */
  scierieALAchat(scieriesDuJoueur: string[]): { aChoisir: string[] } | { scierie: string } | null;
  /** D-0391 P2 (vue « Chaîne ») : jours de sciage couverts = stock de grumes ÷ consommation d'un jour à la cadence normale de la ligne. */
  joursDeSciageCouverts(stockGrumesM3: number, consommationJourCadenceNormaleM3: number): number;
  /**
   * D-0391 P2 : rupture prévue sur 13 semaines avec le seul bois déjà acquis : rend la première semaine (1 à 13) où le stock ne couvre plus
   * la consommation prévue, ou null s'il n'y en a pas dans l'horizon. [CONTRAT PROPOSÉ] consommation par semaine donnée.
   */
  semaineDeRupture(boisAcquisM3: number, consommationParSemaineM3: number[], horizonSemaines: number): number | null;
  /** D-0391 P2 : un parc est saturé quand du bois attend dehors sans qu'aucun lot puisse entrer. */
  parcSature(boisQuiAttendDehorsM3: number, unLotPeutEntrer: boolean): boolean;
}
