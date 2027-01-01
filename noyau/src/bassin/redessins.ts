// Les forêts que le joueur a redessinées (D-0198 K4, U-0167) : réunies avec une voisine, ou découpées le
// long du cadastre. La liste, dans l'ordre, suffit à retrouver à quelle forêt est chaque parcelle
// cadastrale : le noyau, le serveur et la carte la lisent de la même façon.
//
// Une forêt garde son rang toute la partie. Réunie à une autre, elle reste dans la liste, vide ;
// une part détachée prend le rang suivant.

export type Separation = 'route' | 'piste' | null;

// Rang, au premier jour, de la forêt qui contenait cette parcelle, puis rang de la parcelle dans cette forêt.
export type ParcelleCadastrale = [foret: number, rang: number];

// Ce qui entoure une part de forêt, l'autre part mise à part.
export interface Situation {
  // Son milieu, en mètres ; y croît vers le sud.
  centre: { x: number; y: number };
  bordeUneRoute: boolean;
  // Dans le même ordre : les forêts qui la touchent, et ce qui l'en sépare.
  voisines: number[];
  separations: Separation[];
}

export interface Decoupe {
  parcelles: ParcelleCadastrale[];
  surfaceM2: number;
  detachee: Situation;
  reste: Situation;
  // Entre les deux parts.
  separation: Separation;
}

export type Redessin =
  // `avec` rejoint `unite`, qui garde son rang.
  | { type: 'reunir'; unite: number; avec: number }
  | ({ type: 'detacher'; unite: number; nouvelle: number } & Decoupe);

// Une limite commune se compte en côtés de cellules du cadastre.
export interface Limite {
  total: number;
  route: number;
  piste: number;
}

// Ce que l'outil de préparation écrit pour chaque parcelle, forêt par forêt.
export interface ParcelleDuCadastre {
  surfaceM2: number;
  centre: { x: number; y: number };
  bordeUneRoute: boolean;
  voisines: { parcelle: ParcelleCadastrale; limite: Limite }[];
  // Couples [première cellule, nombre de cellules] sur la grille de la carte.
  cellules: number[];
}

// Les parcelles de chaque forêt du premier jour.
export type Cadastre = (foret: number) => ParcelleDuCadastre[];

// Le cadastre est écrit par tranches, pour n'en lire que ce qui sert.
export const FORETS_PAR_TRANCHE = 100; // constante : taille d'un fichier du cadastre
export const trancheDe = (foret: number): number => Math.floor(foret / FORETS_PAR_TRANCHE);

// D-0232 I2 : la voie qui les sépare sur plus de la moitié de leur limite.
export function separationDe({ total, route, piste }: Limite): Separation {
  if (route + route > total) return 'route';
  return route + piste + route + piste > total ? 'piste' : null;
}

const memeParcelle = ([a, b]: ParcelleCadastrale, [c, d]: ParcelleCadastrale): boolean => a === c && b === d;
const contient = (parcelles: ParcelleCadastrale[], cherchee: ParcelleCadastrale): boolean => parcelles.some((pa) => memeParcelle(pa, cherchee));

export function foretDeLaParcelle(redessins: Redessin[], parcelle: ParcelleCadastrale): number {
  let [foret] = parcelle;
  for (const redessin of redessins) {
    if (redessin.type === 'reunir') foret = foret === redessin.avec ? redessin.unite : foret;
    else if (foret === redessin.unite && contient(redessin.parcelles, parcelle)) foret = redessin.nouvelle;
  }
  return foret;
}

// Les forêts du premier jour dont cette forêt peut tenir des parcelles.
export function foretsDOrigine(redessins: Redessin[], unite: number): number[] {
  const origines = new Set([unite]);
  const detachees = new Set<number>();
  for (const redessin of [...redessins].reverse()) {
    if (redessin.type === 'reunir' && origines.has(redessin.unite)) origines.add(redessin.avec);
    if (redessin.type === 'detacher' && origines.has(redessin.nouvelle)) origines.add(redessin.unite);
    if (redessin.type === 'detacher') detachees.add(redessin.nouvelle);
  }
  return [...origines].filter((foret) => !detachees.has(foret)).sort((a, b) => a - b);
}

export function parcellesDeLaForet(cadastre: Cadastre, redessins: Redessin[], unite: number): ParcelleCadastrale[] {
  return foretsDOrigine(redessins, unite)
    .flatMap((foret) => cadastre(foret).map((_, rang): ParcelleCadastrale => [foret, rang]))
    .filter((parcelle) => foretDeLaParcelle(redessins, parcelle) === unite);
}

const ajouter = (a: Limite | undefined, b: Limite): Limite => (a === undefined ? b : { total: a.total + b.total, route: a.route + b.route, piste: a.piste + b.piste });

// Nombre de blocs d'un seul tenant que forment des parcelles.
function nombreDeBlocs(cadastre: Cadastre, parcelles: ParcelleCadastrale[]): number {
  const restantes = new Map(parcelles.map((pa) => [String(pa), pa]));
  let blocs = 0;
  for (const depart of parcelles) {
    if (!restantes.delete(String(depart))) continue;
    blocs++;
    const file = [depart];
    for (const [foret, rang] of file) {
      for (const { parcelle } of cadastre(foret)[rang].voisines) if (restantes.delete(String(parcelle))) file.push(parcelle);
    }
  }
  return blocs;
}

// Ce que devient la forêt si ces parcelles en sortent. null si elles n'en sont pas, si rien ne reste, ou
// si une part se retrouve en morceaux : des forêts qui ne se touchent pas sont une série, pas une forêt
// (D-0198 K4).
export function preparerLaDecoupe(cadastre: Cadastre, redessins: Redessin[], unite: number, choisies: ParcelleCadastrale[]): Decoupe | null {
  const toutes = parcellesDeLaForet(cadastre, redessins, unite);
  const detachees = toutes.filter((pa) => contient(choisies, pa));
  const gardees = toutes.filter((pa) => !contient(choisies, pa));
  if (detachees.length === 0 || gardees.length === 0 || detachees.length !== choisies.length) return null;
  if (nombreDeBlocs(cadastre, detachees) > 1 || nombreDeBlocs(cadastre, gardees) > nombreDeBlocs(cadastre, toutes)) return null;

  const fiche = ([foret, rang]: ParcelleCadastrale) => cadastre(foret)[rang];
  const surface = (parcelles: ParcelleCadastrale[]) => parcelles.reduce((s, pa) => s + fiche(pa).surfaceM2, 0);

  function situation(parcelles: ParcelleCadastrale[]): Situation {
    const limites = new Map<number, Limite>();
    for (const { parcelle, limite } of parcelles.flatMap((pa) => fiche(pa).voisines)) {
      const foret = foretDeLaParcelle(redessins, parcelle);
      if (foret !== unite) limites.set(foret, ajouter(limites.get(foret), limite));
    }
    const rangees = [...limites].sort(([a], [b]) => a - b);
    const milieu = (axe: 'x' | 'y') => Math.round(parcelles.reduce((s, pa) => s + fiche(pa).centre[axe] * fiche(pa).surfaceM2, 0) / surface(parcelles));
    return {
      centre: { x: milieu('x'), y: milieu('y') },
      bordeUneRoute: parcelles.some((pa) => fiche(pa).bordeUneRoute),
      voisines: rangees.map(([foret]) => foret),
      separations: rangees.map(([, limite]) => separationDe(limite)),
    };
  }

  const communes = detachees.flatMap((pa) => fiche(pa).voisines).filter(({ parcelle }) => contient(gardees, parcelle));
  const commune = communes.reduce<Limite | undefined>((somme, { limite }) => ajouter(somme, limite), undefined);
  return {
    parcelles: detachees,
    surfaceM2: surface(detachees),
    detachee: situation(detachees),
    reste: situation(gardees),
    separation: commune === undefined ? null : separationDe(commune),
  };
}
