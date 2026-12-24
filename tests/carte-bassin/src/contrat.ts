/**
 * Contrat attendu de la carte et du bassin (module `geographie`, outils `preparation_scenario` et
 * `extraction_territoire`) — ce que les tests appellent.
 *
 * STATUT : PROPOSITION du fil de tests. Les COMPORTEMENTS viennent des décisions citées dans chaque
 * test (D-0187, D-0188, D-0190 à D-0193, D-0196 à D-0198) ; les NOMS et la FORME ci-dessous peuvent
 * changer, à condition de mettre à jour ce fichier et `branchement.ts`. Le format commun de bassin
 * (point O13 de l'architecture) n'est pas fixé : la forme ci-dessous en est une proposition minimale.
 *
 * Unités : surfaces du cadastre en mètres carrés entiers, surfaces de zones en hectares ; longueurs en kilomètres ; densités de desserte en mètres par hectare
 * de forêt ; parts entre 0 et 1.
 */

export type IdActeur = number;
export type Relief = 'plaine' | 'colline' | 'montagne';

// ---------------------------------------------------------------- cadastre et unités de gestion (D-0191, D-0198)
//
// Forme alignée sur le module `bassin` déjà poussé par le développeur (FiliereForetBois, noyau/src/bassin,
// commit 14b374f) : surfaces en mètres carrés entiers (ARCHITECTURE §3 règle 6), propriété distincte de
// l'acteur, identifiants de nouvelles unités par compteur. Le format est le même pour un bassin généré
// et pour un territoire réel extrait (D-0196).

export type MetresCarres = number;
export const M2_PAR_HA = 10_000;

/** Une propriété : l'ensemble des parcelles cadastrales d'un propriétaire (D-0191). */
export interface Propriete {
  id: number;
  proprietaire: IdActeur;
}

/** Niveau de la propriété : ce qu'on achète et ce qu'on vend (D-0067, D-0191). */
export interface ParcelleCadastrale {
  id: number;
  propriete: number;
  surface: MetresCarres;
}

/** Part d'une parcelle cadastrale couverte par une unité de gestion. */
export interface Couverture {
  parcelle: number;
  surface: MetresCarres;
}

/** Niveau de la gestion : type de peuplement et état à l'hectare (D-0188, D-0191). */
export interface UniteDeGestion<Etat> {
  id: number;
  propriete: number;
  typeDePeuplement: string;
  couvertures: Couverture[];
  etatParHectare: Etat;
}

export interface Bassin<Etat> {
  proprietes: Propriete[];
  parcelles: ParcelleCadastrale[];
  unites: UniteDeGestion<Etat>[];
  prochaineUnite: number;
}

export interface ModuleCadastre {
  surfaceDeLUnite<E>(unite: UniteDeGestion<E>): MetresCarres;
  surfaceDeLaPropriete<E>(bassin: Bassin<E>, propriete: number): MetresCarres;
  /** Vend des parcelles cadastrales entières ; une unité coupée se partage (D-0198 K3). */
  vendreDesParcelles<E>(bassin: Bassin<E>, parcelles: number[], proprieteAcheteuse: number): Bassin<E>;
  /** Écarts au format commun ; liste vide si le bassin est cohérent. */
  ecartsDuBassin<E>(bassin: Bassin<E>): string[];
  /** PSG obligatoire au-dessus de `seuil_psg_ha` (D-0198 K5). */
  doitAvoirUnPsg<E>(bassin: Bassin<E>, propriete: number, seuilPsgHa: number): boolean;
  /**
   * D-0198 K4 : le propriétaire regroupe ses unités. Des unités voisines se fondent en une
   * seule ; des unités non voisines forment une série. Avec un PSG, il faut un avenant
   * (`delai_avenant_psg`). [CONTRAT PROPOSÉ] voisinage donné par paires d'unités.
   * Non testé, faute de décision : le regroupement d'unités voisines de types ou d'états différents.
   */
  regrouper<E>(
    bassin: Bassin<E>,
    unites: number[],
    unitesVoisines: [number, number][],
    aUnPsg: boolean,
  ): { bassin: Bassin<E>; serie?: Serie; avenantPsg: boolean };
  /** D-0198 K4 : détache des couvertures d'une unité en une nouvelle unité de même type et de même état à l'hectare. */
  decouper<E>(
    bassin: Bassin<E>,
    unite: number,
    couverturesDetachees: Couverture[],
    aUnPsg: boolean,
  ): { bassin: Bassin<E>; nouvelleUnite: number; avenantPsg: boolean };
}

/** Unités non voisines d'une même propriété, gérées ensemble (D-0198 K4). */
export interface Serie {
  propriete: number;
  unites: number[];
}

// ---------------------------------------------------------------- réseau et distances (D-0192)

export type SorteDeTroncon = 'route_publique' | 'route_forestiere' | 'piste';

export interface Troncon {
  id: string;
  /** Les tronçons se parcourent dans les deux sens. */
  de: string;
  a: string;
  longueurKm: number;
  sorte: SorteDeTroncon;
  relief: Relief;
  /** Restriction de tonnage, en tonnes (PARAMÈTRE par tronçon). */
  tonnageMaxT?: number;
  /** Fermé pendant les barrières de dégel. */
  fermeEnDegel?: boolean;
}

export interface Circulation {
  /** Poids total du camion, en tonnes. */
  tonnageT: number;
  degel: boolean;
}

/** Plus courts chemins précalculés pour une circulation donnée (D-0192, O15). */
export interface Itineraires {
  [cle: string]: unknown;
}

export interface ModuleReseau {
  /** Prépare les plus courts chemins praticables par un grumier : routes publiques et forestières, jamais les pistes. */
  precalculer(troncons: Troncon[], circulation: Circulation): Itineraires;
  /** Distance du plus court chemin praticable, ou null s'il n'y en a pas. */
  distanceKm(itineraires: Itineraires, de: string, a: string): number | null;
  /** Tronçons du plus court chemin, dans l'ordre. */
  chemin(itineraires: Itineraires, de: string, a: string): string[];
  /** Une desserte créée change le réseau : les itinéraires sont mis à jour. */
  ajouterTroncon(itineraires: Itineraires, troncon: Troncon): Itineraires;
}

// ---------------------------------------------------------------- calage du générateur, banc B5 (D-0197)

export type StatutForet = 'domaniale' | 'communale' | 'privee_psg' | 'privee_sans_psg';
export type SorteDeZone = 'foret' | 'agricole' | 'urbain' | 'activite' | 'protege' | 'eau';

export interface Zone {
  sorte: SorteDeZone;
  surfaceHa: number;
  relief: Relief;
  /** Pour la forêt seulement. */
  statut?: StatutForet;
}

/**
 * Statistiques mesurées sur un bassin, sous des noms stables :
 * `part_foret`, `propriete_<statut>` (part de la surface forestière),
 * `routes_forestieres_m_ha_<relief>` et `pistes_m_ha_<relief>` (par hectare de forêt de ce relief),
 * `ha_de_foret_par_place_de_depot`.
 */
export type Statistiques = Record<string, number>;

export interface Fourchette {
  min: number;
  max: number;
}

export interface Essai<B> {
  bassin: B;
  graine: number;
  graines: number[];
}

/** Repères dont dépendent les fourchettes du banc B5 (D-0197, D-0219). */
export interface ReperesB5 {
  partForet: number;
  proprietes: Record<StatutForet, number>;
  /** Part de chaque type de peuplement dans les placettes retenues. */
  partsDesTypes: Record<string, number>;
}

export type Archetype = 'A1' | 'A2' | 'A3' | 'A4';

/** Les neuf déciles (1er à 9e) des surfaces des parcelles en forêt du cadastre réel des régions du bassin (D-0229 C2, D-0240 B8). */
export interface ReperesDuCadastre {
  decilesHa: number[];
}

/** Surfaces d'un bassin préparé, en hectares (D-0219 G4, G5). */

export interface SurfacesDuBassin {
  parcellesCadastralesHa: number[];
  unitesHa: number[];
  proprietesParArchetype: Record<Archetype, number[]>;
  parcellesAmenagementPubliquesHa: number[];
}

export interface ModuleCalage {
  /**
   * D-0219 G1 à G3 : fourchettes nommées comme les statistiques (`part_foret`, `propriete_<statut>`,
   * `routes_forestieres_m_ha_<relief>`, `ha_de_foret_par_place_de_depot`, `type_<type>`).
   */
  fourchettesB5(reperes: ReperesB5): Record<string, Fourchette>;
  /**
   * D-0219 G4, G5, D-0229 C2, D-0240 B8 : noms des contrôles de surface manqués, parmi
   * `parcelles_cadastrales_deciles`, `unites_bornes`, `unites_mediane_sous_moyenne`, `A1_bornes`,
   * `A2_bornes`, `A3_A4_moyenne`, `amenagement_public_mediane`. Liste vide si tout passe.
   * Chaque décile des parcelles cadastrales générées doit rester à ±`tolerance_deciles_cadastre` (20 %)
   * du décile réel (D-0240 B8) : plus de médiane fixe.
   */
  surfacesHorsTolerance(surfaces: SurfacesDuBassin, cadastreReel: ReperesDuCadastre): string[];
  /** Les neuf déciles d'une liste de surfaces, calculés de la même façon pour le réel et le généré. */
  deciles(surfacesHa: number[]): number[];
  /**
   * D-0279 point 6 : surface d'une propriété tirée dans la fourchette de son archétype selon une loi
   * décroissante (beaucoup de très petites). `tirage` dans [0, 1[. [CONTRAT PROPOSÉ] forme ; loi exacte non fixée.
   */
  tirerSurfaceDePropriete(minHa: number, maxHa: number, tirage: number): number;
  /**
   * D-0280 : scieries bots d'un bassin = entreprises de scierie de la région × surface forestière du bassin
   * / surface forestière de la région, arrondi.
   */
  scieriesBotsDuBassin(entreprisesDeScierieDeLaRegion: number, surfaceForestiereRegionHa: number, surfaceForestiereBassinHa: number): number;
  /** D-0278 : les régions jouables, un bassin généré par région. */
  regionsJouables(): string[];
  mesurer(zones: Zone[], troncons: Troncon[], placesDeDepot: number): Statistiques;
  /** Les cibles hors de leur fourchette ; une statistique absente compte comme hors fourchette. */
  horsTolerance(statistiques: Statistiques, cibles: Record<string, Fourchette>): string[];
  /** D-0197 C9 : un bassin hors tolérance est rejeté et régénéré avec une autre graine. */
  genererCale<B>(
    generer: (graine: number) => B,
    mesurer: (bassin: B) => Statistiques,
    cibles: Record<string, Fourchette>,
    graineDeDepart: number,
    essaisMax: number,
  ): Essai<B>;
}

// ---------------------------------------------------------------- format commun de bassin [PROPOSITION ARCHITECTURE §8.8, lève O13]

export interface ManifesteDeBassin {
  versionDuFormat: string;
  origine: 'generee' | 'extraite';
  /** Bassin généré : sa graine. */
  graine?: number;
  /** Bassin extrait : sources et millésimes des couches. */
  sources?: { couche: string; millesime: number }[];
  /** Emprise en mètres Lambert-93. */
  emprise: { xMin: number; yMin: number; xMax: number; yMax: number };
}

export interface PaquetDeBassin {
  manifeste: ManifesteDeBassin;
  /** Exposition en degrés entiers par maille, null en plaine sans pente (D-0291) [PROPOSITION ARCHITECTURE §8.8]. */
  relief: { pasM: number; altitudesM: number[][]; expositionsDeg: (number | null)[][] };
  /** Couche hydrographie (D-0296, D-0301) [PROPOSITION ARCHITECTURE §8.8]. */
  hydrographie: {
    coursDEau: { id: string; points: [number, number][]; longueurM: number }[];
    plansDEau: { id: string; polygone: [number, number][]; coursDEauRaccordes: string[] }[];
  };
  zonage: { type: string; polygone: [number, number][] }[];
  reseau: {
    noeuds: { id: string; x: number; y: number }[];
    troncons: { de: string; a: string; type: string; longueurM: number; tonnageMax: number | null; barriereDeDegel: boolean }[];
    placesDeDepot: string[];
  };
  cadastre: { id: string; section: string; surfaceM2: number; polygone: [number, number][]; propriete: string }[];
  unites: { id: string; parcelles: { parcelle: string; surfaceM2: number }[]; type: string }[];
  acteurs: { id: string; nom: string }[];
}

export interface ModuleFormatDeBassin {
  /**
   * Liste des défauts d'un paquet, chacun nommant le fichier en cause ; vide si le paquet est lisible.
   * Coordonnées, surfaces et longueurs en entiers ; aucun nombre à virgule n'entre dans le noyau.
   */
  defauts(paquet: unknown): string[];
}

/** Station et exploitabilité d'une unité (D-0284 P3, P4). [CONTRAT PROPOSÉ] forme. */
export type ClasseDExploitabilite = 'facile' | 'moyenne' | 'difficile' | 'tres_difficile';
export interface ModuleStation {
  /** P3 : sol superficiel sous `seuil_sol_superficiel_cm` (35) de profondeur. */
  solSuperficiel(profondeurCm: number): boolean;
  /** P3 : sol engorgé si une trace d'hydromorphie apparaît avant 50 cm ; null = aucune trace. */
  solEngorge(profondeurHydromorphieCm: number | null): boolean;
  /** P4 : points = distance de débardage + pente de débusquage + 1 si impraticable. */
  pointsDExploitabilite(distanceDebardageM: number, pentePct: number, impraticable: boolean): number;
  /** P4 : 0-1 facile, 2 moyenne, 3 difficile, 4 et plus très difficile ; itinéraire impossible à créer = très difficile. */
  classeDExploitabilite(points: number, itineraireImpossible: boolean): ClasseDExploitabilite;
  /** D-0301 P2 : une unité « très difficile » n'est jamais mise en vente. */
  peutEtreMiseEnVente(classe: ClasseDExploitabilite): boolean;
}

// ---------------------------------------------------------------- formes du bassin et eau (D-0296)

export type SorteDeVoie = 'route' | 'piste' | 'chemin';

/** Règles de forme du bassin tiré (D-0296). Formes des entrées : [CONTRAT PROPOSÉ]. */
export interface ModuleFormesDuBassin {
  /** P1 : surface d'un îlot de forêt, de 7 à 60 ha, médiane autour de 23 ha ; croît avec `tirage` dans [0, 1[. */
  tirerSurfaceDIlot(tirage: number): number;
  /** P3 : un chemin reste visible mais ne compte ni dans la desserte ni dans le débardage. */
  compteDansLaDesserte(voie: SorteDeVoie): boolean;
  compteDansLeDebardage(voie: SorteDeVoie): boolean;
  /** P4 : densité du réseau de cours d'eau, en km par km² (cible 0,76). */
  densiteDeCoursDEau(longueurKm: number, surfaceKm2: number): number;
  /** D-0296 (complément) : la densité mesurée est acceptée à ± `tolerance_densite_cours_d_eau` (20 %) de la cible. */
  densiteAcceptee(densiteMesuree: number, cible: number, tolerance: number): boolean;
  /** P4 : un cours d'eau limite les parcelles : une parcelle ne le traverse jamais. */
  parcelleValide(p: { traverseUnCoursDEau: boolean }): boolean;
  /** P4 : un cours d'eau se franchit seulement au pont d'une route ou d'une piste. */
  franchissable(voie: SorteDeVoie | null, pont: boolean): boolean;
  /** P4 : tout plan d'eau est raccordé au réseau de cours d'eau. */
  planDEauValide(p: { coursDEauRaccordes: number }): boolean;
  /** P5 : aucune unité de forêt entièrement entourée d'eau ; un plan d'eau entouré de forêt reste permis. */
  uniteDeForetValide(sortesDesVoisins: SorteDeZone[]): boolean;
  /** D-0301 P3 : pas de forêt au-dessus de `altitude_limite_foret_m` de la région (ARA 2 100, Occitanie 2 200, Grand Est 1 300) ; pas de limite ailleurs. */
  foretPossible(region: string, altitudeM: number): boolean;
}
