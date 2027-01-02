// Encyclopédie de la filière (couche C7) : plan, index, niveaux, relecture, site public.
//
// D-0075 : navigation par les 13 domaines de B-0003, étiquettes de discipline et de
// niveau pour filtrer, index alphabétique (termes et variantes), index thématique et
// renvois. D-0167 : repère réel de chaque niveau (P1), ressource non libre liée et
// jamais recopiée (P2), relecture par le fondateur puis par des relecteurs reconnus (P3).
// D-0076 : le site public se lit sans compte. U-0067 : pas de lien cliquable vers une
// fiche vide ou non publiée. U-0090 : chaque variante est sourcée.

export type Niveau = 'sensibilisation' | 'college' | 'bts' | 'master';
// D-0396 : la portée d'une fiche a deux axes, son niveau et son format de lecture.
export type Format = 'info_bulle' | 'fiche_rapide' | 'developpement';
export type Discipline = 'ecologie' | 'biologie' | 'economie' | 'techniques' | 'droit' | 'histoire';
export type Statut = 'brouillon' | 'relue' | 'publiee';
export type Relation = 'est_une_sorte_de' | 'fait_partie_de' | 'prerequis' | 'voir_aussi' | 's_oppose_a' | 'illustre';
export type Phase = 'construction' | 'apres_lancement';
export type Contributeur = 'fondateur' | 'relecteur_reconnu' | 'joueur';

export interface Notion {
  id: string;
  titre: string;
  domaine: number; // numéro du domaine, de 1 à 13
  disciplines: Discipline[];
  textes: Partial<Record<Niveau, string>>; // un niveau absent ou vide n'est pas rempli
  sources: string[];
  statut: Statut;
  relecteur?: string;
  renvois?: { relation: Relation; vers: string }[];
  // D-0329 P3 : l'objectif du jeu dont parle la fiche ; l'atteindre donne sa carte.
  action?: string;
}

// D-0396 : une case de la matrice notion × niveau × format.
export interface Fiche {
  notion: string;
  niveau: Niveau;
  format: Format;
  texte: string;
}

export interface LienInterne {
  texte: string;
  notion: string;
}

export interface Variante {
  forme: string;
  region?: string;
  metier?: string;
  epoque?: string;
  source?: string;
  temoin?: string;
}

export interface Terme {
  reference: string;
  definition: string;
  variantes: Variante[];
  notion: string;
}

export interface EntreeDIndex {
  forme: string;
  renvoieA: string;
  estUneVariante: boolean;
}

// B-0003, adopté par D-0075 : de l'arbre au lexique, dans cet ordre.
const DOMAINES = [
  'L’arbre',
  'Station et phytoécologie',
  'Peuplements et sylvicultures',
  'Risques et santé des forêts',
  'Propriété, gestion et droit',
  'Exploitation et logistique',
  'Marchés du bois',
  'La scierie',
  'Débouchés et seconde transformation',
  'Acteurs et institutions',
  'Forêt et société',
  'Histoire et cultures forestières',
  'Lexique et vocabulaires',
];

const DISCIPLINES: Discipline[] = ['ecologie', 'biologie', 'economie', 'techniques', 'droit', 'histoire'];
const NIVEAUX: Niveau[] = ['sensibilisation', 'college', 'bts', 'master'];
const FORMATS: Format[] = ['info_bulle', 'fiche_rapide', 'developpement'];
const RELATIONS: Relation[] = ['est_une_sorte_de', 'fait_partie_de', 'prerequis', 'voir_aussi', 's_oppose_a', 'illustre'];

// D-0167 P1 : repère réel de chaque niveau ; la sensibilisation n'en a pas.
const REPERES: Record<Niveau, string | null> = {
  sensibilisation: null,
  college: 'programmes des cycles 3 et 4',
  bts: 'bloc de compétences du BTSA GF',
  master: 'sources scientifiques (S-0217, S-0218)',
};

export const domaines = (): string[] => [...DOMAINES];
export const disciplines = (): Discipline[] => [...DISCIPLINES];
export const niveaux = (): Niveau[] => [...NIVEAUX];
export const formats = (): Format[] => [...FORMATS];
export const relations = (): Relation[] => [...RELATIONS];

function estRempli(texte: string | undefined): boolean {
  return texte !== undefined && texte.trim() !== '';
}

// U-0067 : seuls les niveaux remplis sont proposés, dans l'ordre des niveaux.
export function niveauxProposes(notion: Notion): Niveau[] {
  return NIVEAUX.filter((niveau) => estRempli(notion.textes[niveau]));
}

// U-0067 : un mot n'est cliquable que vers une fiche publiée qui a du contenu.
export function lienCliquable(notion: Notion | undefined): boolean {
  return notion !== undefined && notion.statut === 'publiee' && niveauxProposes(notion).length > 0;
}

export function repereDuNiveau(niveau: Niveau): string | null {
  return REPERES[niveau];
}

// U-0069 : les joueurs ne voient que les fiches publiées.
export function visiblesDesJoueurs(notions: Notion[]): Notion[] {
  return notions.filter((n) => n.statut === 'publiee');
}

export function publier(notion: Notion, relecteur: string): Notion {
  return { ...notion, statut: 'publiee', relecteur };
}

// D-0167 P3 : seul le fondateur valide, avant comme après le lancement.
export function peutValiderUneCorrection(qui: string, _phase: Phase): boolean {
  return qui === 'fondateur';
}

// D-0167 P3 : jusqu'au lancement, le fondateur seul ; ensuite, les relecteurs reconnus
// proposent aussi. Le registre ne donne ce droit à aucun autre joueur.
export function peutProposerUneCorrection(qui: Contributeur, phase: Phase): boolean {
  if (qui === 'fondateur') return true;
  return qui === 'relecteur_reconnu' && phase === 'apres_lancement';
}

// B-0003 : publiable avec au moins le niveau sensibilisation et une source.
export function publiable(notion: Notion): boolean {
  return estRempli(notion.textes.sensibilisation) && notion.sources.length > 0;
}

// D-0396 : une case ne reçoit qu'une fiche ; la première arrivée l'occupe.
export function fichesEnDouble(fiches: Fiche[]): Fiche[] {
  const occupees = new Set<string>();
  return fiches.filter(({ notion, niveau, format }) => {
    const cle = `${notion}|${niveau}|${format}`;
    const dejaPrise = occupees.has(cle);
    occupees.add(cle);
    return dejaPrise;
  });
}

// [CONTRAT PROPOSÉ] A-0006 §3 : un lien vers une autre notion s'écrit `[texte](notion:identifiant)`.
export const liensInternes = (texte: string): LienInterne[] => [...texte.matchAll(/\[([^\]]+)\]\(notion:([^)\s]+)\)/g)].map(([, libelle, notion]) => ({ texte: libelle, notion }));

// D-0075 : filtres cumulables ; l'ordre reçu est gardé.
export function filtrer(notions: Notion[], filtre: { domaine?: number; discipline?: Discipline; niveau?: Niveau }): Notion[] {
  return notions.filter(
    (n) =>
      (filtre.domaine === undefined || n.domaine === filtre.domaine) &&
      (filtre.discipline === undefined || n.disciplines.includes(filtre.discipline)) &&
      (filtre.niveau === undefined || estRempli(n.textes[filtre.niveau])),
  );
}

// Rangement à la française : on compare d'abord sans accent ni majuscule, puis la forme
// exacte pour départager. Pas de localeCompare : son résultat dépend du moteur (D-0136).
function cleDeRangement(forme: string): string {
  return forme.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function comparerALaFrancaise(a: string, b: string): number {
  const ka = cleDeRangement(a);
  const kb = cleDeRangement(b);
  if (ka !== kb) return ka < kb ? -1 : 1;
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

// D-0075, I-0020 : termes de référence et variantes ; une variante renvoie à son terme.
export function indexAlphabetique(termes: Terme[]): EntreeDIndex[] {
  const entrees: EntreeDIndex[] = [];
  for (const terme of termes) {
    entrees.push({ forme: terme.reference, renvoieA: terme.reference, estUneVariante: false });
    for (const variante of terme.variantes) {
      entrees.push({ forme: variante.forme, renvoieA: terme.reference, estUneVariante: true });
    }
  }
  return entrees.sort((a, b) => comparerALaFrancaise(a.forme, b.forme));
}

// D-0075 : chaque discipline liste ses notions, dans l'ordre reçu.
export function indexThematique(notions: Notion[]): Record<Discipline, string[]> {
  const index = Object.fromEntries(DISCIPLINES.map((d) => [d, [] as string[]])) as Record<Discipline, string[]>;
  for (const notion of notions) {
    for (const discipline of notion.disciplines) index[discipline].push(notion.id);
  }
  return index;
}

// Les renvois vers une notion absente sont ignorés : pas de lien vide (U-0067).
export function renvoisDe(notion: Notion, toutes: Notion[]): Notion[] {
  return (notion.renvois ?? [])
    .map((renvoi) => toutes.find((n) => n.id === renvoi.vers))
    .filter((n): n is Notion => n !== undefined);
}

// U-0090 : chaque variante cite une source ou un témoin.
export function termeValide(terme: Terme): boolean {
  return terme.variantes.every((v) => estRempli(v.source) || estRempli(v.temoin));
}

// D-0167 P2 : une ressource libre peut être reprise ; une ressource non libre est liée.
export function integrationDUneRessource(ressource: { url: string; licenceLibre: boolean }): 'copie' | 'lien' {
  return ressource.licenceLibre ? 'copie' : 'lien';
}

// D-0076 : le site public montre les fiches publiées, connecté ou non.
export function pageDuSitePublic(id: string, notions: Notion[], _connecte: boolean): Notion | null {
  return visiblesDesJoueurs(notions).find((n) => n.id === id) ?? null;
}
