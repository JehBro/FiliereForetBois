/**
 * Forme attendue du module `encyclopedie` (couche C7, lot T11).
 * Décisions : D-0050, D-0052, D-0055, D-0075 à D-0078, D-0167, D-0168 ; stories U-0067, U-0069, U-0090.
 *
 * Le reste de C7 est déjà testé ailleurs : aléas (tests/foret), collection de cartes (tests/marche-argent),
 * scénarios régionaux (tests/bots).
 *
 * [CONTRAT PROPOSÉ] noms et découpage en fonctions. Les champs d'une entrée suivent la proposition de B-0003.
 */

export type Niveau = 'sensibilisation' | 'college' | 'bts' | 'master';
export type Discipline = 'ecologie' | 'biologie' | 'economie' | 'techniques' | 'droit' | 'histoire';
export type Statut = 'brouillon' | 'relue' | 'publiee';
export type Relation = 'est_une_sorte_de' | 'fait_partie_de' | 'prerequis' | 'voir_aussi' | 's_oppose_a' | 'illustre';

export interface Notion {
  id: string;
  titre: string;
  /** Numéro du domaine, de 1 à 13. */
  domaine: number;
  disciplines: Discipline[];
  /** Texte par niveau ; un niveau absent ou vide n'est pas rempli. */
  textes: Partial<Record<Niveau, string>>;
  sources: string[];
  statut: Statut;
  relecteur?: string;
  renvois?: { relation: Relation; vers: string }[];
}

export interface Variante { forme: string; region?: string; metier?: string; epoque?: string; source?: string; temoin?: string }
export interface Terme { reference: string; definition: string; variantes: Variante[]; notion: string }

export interface EntreeDIndex { forme: string; renvoieA: string; estUneVariante: boolean }

export type Phase = 'construction' | 'apres_lancement';

export interface ModuleEncyclopedie {
  // D-0075 plan
  domaines(): string[];
  disciplines(): Discipline[];
  niveaux(): Niveau[];
  relations(): Relation[];

  // U-0067
  niveauxProposes(notion: Notion): Niveau[];
  lienCliquable(notion: Notion | undefined): boolean;
  /** Repère réel du niveau (D-0167 P1) ; null pour la sensibilisation. */
  repereDuNiveau(niveau: Niveau): string | null;

  // U-0069, D-0167 P3
  visiblesDesJoueurs(notions: Notion[]): Notion[];
  publier(notion: Notion, relecteur: string): Notion;
  peutValiderUneCorrection(qui: string, phase: Phase): boolean;
  peutProposerUneCorrection(qui: 'fondateur' | 'relecteur_reconnu' | 'joueur', phase: Phase): boolean;

  // B-0003 critère : publiable si niveau sensibilisation et au moins une source
  publiable(notion: Notion): boolean;

  // D-0075 filtres et index
  filtrer(notions: Notion[], filtre: { domaine?: number; discipline?: Discipline; niveau?: Niveau }): Notion[];
  indexAlphabetique(termes: Terme[]): EntreeDIndex[];
  indexThematique(notions: Notion[]): Record<Discipline, string[]>;
  renvoisDe(notion: Notion, toutes: Notion[]): Notion[];

  // U-0090
  termeValide(terme: Terme): boolean;

  // D-0167 P2
  integrationDUneRessource(ressource: { url: string; licenceLibre: boolean }): 'copie' | 'lien';

  // D-0076 site public, sans compte
  pageDuSitePublic(id: string, notions: Notion[], connecte: boolean): Notion | null;
}
