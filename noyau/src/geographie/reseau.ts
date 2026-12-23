// Réseau de desserte et distances (D-0192).
//
// Le transport va de la place de dépôt à l'usine par le plus court chemin praticable
// par un grumier : routes publiques et routes forestières, jamais les pistes. Chaque
// tronçon peut porter une restriction de tonnage ou être fermé pendant les barrières
// de dégel (PARAMÈTRES par tronçon). Les chemins se calculent de façon déterministe
// (D-0136), sont précalculés, et recalculés seulement quand le réseau change.
//
// Les longueurs sont additionnées en mètres entiers, pour qu'une égalité de longueur
// soit exacte ; à longueur égale, le chemin retenu est celui dont la suite
// d'identifiants de tronçons vient d'abord dans l'ordre alphabétique.

export type SorteDeTroncon = 'route_publique' | 'route_forestiere' | 'piste';
export type Relief = 'plaine' | 'colline' | 'montagne';

export interface Troncon {
  id: string;
  de: string;
  a: string;
  longueurKm: number;
  sorte: SorteDeTroncon;
  relief: Relief;
  tonnageMaxT?: number;
  fermeEnDegel?: boolean;
}

export interface Circulation {
  tonnageT: number;
  degel: boolean;
}

interface Chemin {
  metres: number;
  troncons: string[];
}

export type Itineraires = {
  troncons: Troncon[];
  circulation: Circulation;
  // chemins[depart][arrivee]
  chemins: Record<string, Record<string, Chemin>>;
};

const METRES_PAR_KM = 1000; // constante : définition du kilomètre

export function estPraticable(troncon: Troncon, circulation: Circulation): boolean {
  if (troncon.sorte === 'piste') return false;
  if (troncon.tonnageMaxT !== undefined && circulation.tonnageT > troncon.tonnageMaxT) return false;
  if (circulation.degel && troncon.fermeEnDegel === true) return false;
  return true;
}

export function precalculer(troncons: Troncon[], circulation: Circulation): Itineraires {
  const praticables = troncons.filter((t) => estPraticable(t, circulation));
  const noeuds = [...new Set(praticables.flatMap((t) => [t.de, t.a]))].sort();
  const chemins: Record<string, Record<string, Chemin>> = {};
  for (const depart of noeuds) chemins[depart] = cheminsDepuis(depart, praticables);
  return { troncons: [...troncons], circulation, chemins };
}

export function distanceKm(itineraires: Itineraires, de: string, a: string): number | null {
  const chemin = itineraires.chemins[de]?.[a];
  return chemin === undefined ? null : chemin.metres / METRES_PAR_KM;
}

export function chemin(itineraires: Itineraires, de: string, a: string): string[] {
  return [...(itineraires.chemins[de]?.[a]?.troncons ?? [])];
}

// Un réseau de bassin reste petit : un calcul complet sur le nouveau réseau donne
// exactement les mêmes itinéraires qu'une mise à jour, sans risque d'écart.
export function ajouterTroncon(itineraires: Itineraires, troncon: Troncon): Itineraires {
  return precalculer([...itineraires.troncons, troncon], itineraires.circulation);
}

// Dijkstra : à chaque pas, on fixe le nœud non fixé au chemin le plus court, puis le
// plus petit dans l'ordre des identifiants, ce qui ne dépend pas de l'ordre des tronçons.
function cheminsDepuis(depart: string, troncons: Troncon[]): Record<string, Chemin> {
  const meilleurs = new Map<string, Chemin>([[depart, { metres: 0, troncons: [] }]]);
  const fixes = new Set<string>();
  for (;;) {
    let courant: string | undefined;
    for (const [noeud, c] of meilleurs) {
      if (fixes.has(noeud)) continue;
      if (courant === undefined || estAvant(c, meilleurs.get(courant)!)) courant = noeud;
    }
    if (courant === undefined) break;
    fixes.add(courant);
    const base = meilleurs.get(courant)!;
    for (const t of troncons) {
      if (t.de !== courant && t.a !== courant) continue;
      const voisin = t.de === courant ? t.a : t.de;
      if (fixes.has(voisin)) continue;
      const candidat = { metres: base.metres + Math.round(t.longueurKm * METRES_PAR_KM), troncons: [...base.troncons, t.id] };
      const actuel = meilleurs.get(voisin);
      if (actuel === undefined || estAvant(candidat, actuel)) meilleurs.set(voisin, candidat);
    }
  }
  return Object.fromEntries(meilleurs);
}

function estAvant(x: Chemin, y: Chemin): boolean {
  if (x.metres !== y.metres) return x.metres < y.metres;
  const n = Math.min(x.troncons.length, y.troncons.length);
  for (let i = 0; i < n; i++) {
    if (x.troncons[i] !== y.troncons[i]) return x.troncons[i] < y.troncons[i];
  }
  return x.troncons.length < y.troncons.length;
}

// Distances en mètres depuis un nœud vers tous les autres, sans garder les chemins : de
// quoi équiper un grand bassin, où une usine dessert des milliers de places de dépôt.
export function distancesDepuis(depart: string, troncons: Pick<Troncon, 'de' | 'a'>[], metres: number[]): Map<string, number> {
  const voisins = new Map<string, { noeud: string; metres: number }[]>();
  const ajouter = (de: string, a: string, longueur: number) => {
    const liste = voisins.get(de);
    if (liste === undefined) voisins.set(de, [{ noeud: a, metres: longueur }]);
    else liste.push({ noeud: a, metres: longueur });
  };
  troncons.forEach((t, i) => {
    ajouter(t.de, t.a, metres[i]);
    ajouter(t.a, t.de, metres[i]);
  });
  const distances = new Map([[depart, 0]]);
  // Correction de proche en proche : un nœud repasse dans la file quand sa distance baisse.
  const file = [depart];
  for (let tete = 0; tete < file.length; tete++) {
    const base = distances.get(file[tete])!;
    for (const v of voisins.get(file[tete]) ?? []) {
      const distance = base + v.metres;
      if (distance >= (distances.get(v.noeud) ?? Infinity)) continue;
      distances.set(v.noeud, distance);
      file.push(v.noeud);
    }
  }
  return distances;
}
