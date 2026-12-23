// Propriétés, parcelles cadastrales et unités de gestion de la forêt générée
// (D-0188, D-0191, D-0197 C3, D-0198, D-0229).
//
// Ordre de construction : les propriétés d'abord (statut, archétype, morceaux
// éventuellement dispersés), puis le cadastre dans chaque morceau, puis les unités de
// gestion, qui regroupent des parcelles entières d'une même propriété. Une unité porte
// un type de peuplement tiré selon son relief (D-0197 C7).

import { AUCUN, cellulesPourHa, composantes, M2_PAR_HA, surfaceCelluleM2, voisines, type Grille, type Relief } from './grille';
import type { Archetype, Fourchette, ParametresDuGenerateur, StatutForet } from './parametres';
import type { Tireur } from './tirage';

// Les grandes propriétés d'abord : posées en dernier, elles ne trouveraient plus que des miettes.
const ARCHETYPES_DANS_L_ORDRE_DE_POSE: Archetype[] = ['A3', 'A4', 'A2', 'A1'];
// D-0188 S3 : nombre de morceaux d'une propriété privée. A3 et A4 : morceaux de 5 à 30 ha.
const MORCEAUX_A2: Fourchette = { min: 1, max: 3 };
const MORCEAU_A3_A4_HA: Fourchette = { min: 5, max: 30 };
const ESSAIS_SUPPLEMENTAIRES = 5; // technique : morceaux de plus quand un morceau reste coincé

export interface Propriete {
  id: number;
  statut: StatutForet;
  archetype: Archetype | null; // null en forêt publique
  cellules: number[];
}

export interface Parcelle {
  id: number;
  propriete: number;
  cellules: number[];
}

export interface Unite {
  id: number;
  propriete: number;
  parcelles: number[];
  type: string;
  relief: Relief;
}

export interface Foncier {
  massif: number[]; // massif de chaque cellule, AUCUN hors forêt
  proprietes: Propriete[];
  parcelles: Parcelle[];
  unites: Unite[];
  proprieteDeLaCellule: number[];
  parcelleDeLaCellule: number[];
  uniteDeLaCellule: number[];
}

function tirerDans(f: Fourchette, tireur: Tireur): number {
  return f.min + (f.max - f.min) * tireur.uniforme();
}

// Fait croître une région depuis une cellule libre, de proche en proche, parmi les
// cellules qui `peuvent` la rejoindre, jusqu'à `taille` cellules ou faute de place.
function croitre(g: Grille, depart: number, taille: number, peut: (i: number) => boolean, prendre: (i: number) => void): number[] {
  const region: number[] = [];
  const file = [depart];
  const vue = new Set([depart]);
  for (let tete = 0; tete < file.length && region.length < taille; tete++) {
    const i = file[tete];
    if (!peut(i)) continue;
    prendre(i);
    region.push(i);
    for (const v of voisines(g, i)) {
      if (!vue.has(v)) {
        vue.add(v);
        file.push(v);
      }
    }
  }
  return region;
}

// Déciles réels → surface tirée : on interpole entre les déciles (et les bornes de la
// distribution, prises au premier et au dernier décile prolongés), ce qui reproduit
// les déciles du cadastre de référence par construction (D-0229 C2).
export function surfaceSelonLesDeciles(deciles: number[], tirage: number): number {
  const points = [deciles[0] / 2, ...deciles, deciles[deciles.length - 1] * 2];
  const position = tirage * (points.length - 1);
  const bas = Math.floor(position);
  const haut = Math.min(bas + 1, points.length - 1);
  return points[bas] + (position - bas) * (points[haut] - points[bas]);
}

export function genererFoncier(g: Grille, p: ParametresDuGenerateur, tireur: Tireur): Foncier {
  const n = g.largeur * g.hauteur;
  const estForet = (i: number) => g.occupation[i] === 'foret';
  const { numero: massif } = composantes(g, estForet);
  const proprieteDeLaCellule = new Array<number>(n).fill(AUCUN);
  const foret = [...Array(n).keys()].filter(estForet);
  const proprietes: Propriete[] = [];
  const libre = (i: number) => estForet(i) && proprieteDeLaCellule[i] === AUCUN;

  const nouvellePropriete = (statut: StatutForet, archetype: Archetype | null): Propriete => {
    const pr: Propriete = { id: proprietes.length, statut, archetype, cellules: [] };
    proprietes.push(pr);
    return pr;
  };
  // Réserve des cellules libres : une cellule tirée qui n'est plus libre est retirée,
  // et on tire à nouveau. Le résultat ne dépend que de la graine.
  const reserve = [...foret];
  const tirerUneCelluleLibre = (): number | null => {
    while (reserve.length > 0) {
      const k = tireur.entier(0, reserve.length - 1);
      const i = reserve[k];
      if (libre(i)) return i;
      reserve[k] = reserve[reserve.length - 1];
      reserve.pop();
    }
    return null;
  };
  const poserUnMorceau = (pr: Propriete, taille: number): number => {
    const depart = tirerUneCelluleLibre();
    if (depart === null) return 0;
    const region = croitre(g, depart, taille, libre, (i) => (proprieteDeLaCellule[i] = pr.id));
    pr.cellules.push(...region);
    return region.length;
  };

  // Forêt publique : la domaniale en grands blocs ; une forêt communale par ville.
  const cible = (s: StatutForet) => Math.round(p.partsDesStatuts[s] * foret.length);
  for (const [statut, nombreDeForets] of [
    ['domaniale', 1],
    ['communale', Math.max(1, p.nombreDeVilles)],
  ] as [StatutForet, number][]) {
    for (let k = 0; k < nombreDeForets; k++) {
      const pr = nouvellePropriete(statut, null);
      let manque = Math.round(cible(statut) / nombreDeForets);
      while (manque > 0) {
        const pose = poserUnMorceau(pr, manque);
        if (pose === 0) break;
        manque -= pose;
      }
    }
  }

  // Forêt privée : chaque archétype reçoit sa part de la surface privée restante, en
  // propriétés dont la surface et le nombre de morceaux suivent D-0188 S3.
  const privee = foret.filter(libre).length;
  for (const archetype of ARCHETYPES_DANS_L_ORDRE_DE_POSE) {
    let manque = Math.round(p.partsDesArchetypes[archetype] * privee);
    while (manque > 0) {
      const surfaceHa = tirerDans(p.surfaceDesProprietesHa[archetype], tireur);
      const taille = Math.min(manque, cellulesPourHa(g, surfaceHa));
      const morceaux = morceauxDe(archetype, surfaceHa, tireur);
      const pr = nouvellePropriete('privee_sans_psg', archetype);
      // Un morceau coincé contre ses voisins reste plus petit que prévu : on pose le
      // reste ailleurs (D-0188 : les morceaux d'une propriété peuvent être dispersés),
      // sauf pour A1, qui n'a qu'un morceau : on le reprend alors ailleurs.
      for (let essai = 0; essai < morceaux.length + ESSAIS_SUPPLEMENTAIRES && pr.cellules.length < taille; essai++) {
        const partPrevue = Math.round(taille * (morceaux[essai] ?? 1));
        const pose = poserUnMorceau(pr, Math.max(1, Math.min(partPrevue, taille - pr.cellules.length)));
        if (pose === 0) break;
        if (archetype === 'A1' && pr.cellules.length < taille && essai < ESSAIS_SUPPLEMENTAIRES) {
          for (const i of pr.cellules) proprieteDeLaCellule[i] = AUCUN;
          reserve.push(...pr.cellules);
          pr.cellules = [];
        }
      }
      if (pr.cellules.length === 0) {
        proprietes.pop();
        break;
      }
      manque -= pr.cellules.length;
    }
  }
  // Les cellules restées libres (arrondis) vont à la propriété voisine, puis les
  // morceaux trop petits pour faire une unité vont à la propriété qui les entoure.
  // Une propriété A1 ou A2 ne reçoit des restes que dans la limite de sa classe de
  // surface (D-0080, D-0188 S3) ; les autres n'ont pas de plafond.
  const peutRecevoir = (pr: Propriete, cellules: number) =>
    pr.archetype !== 'A1' && pr.archetype !== 'A2'
      ? true
      : ((pr.cellules.length + cellules) * surfaceCelluleM2(g)) / M2_PAR_HA <= p.surfaceDesProprietesHa[pr.archetype].max;
  rattacherLesRestes(g, foret, proprieteDeLaCellule, proprietes, peutRecevoir);
  fondreLesMiettes(g, proprieteDeLaCellule, proprietes, cellulesPourHa(g, p.surfaceUniteHa.min), peutRecevoir);
  // D-0198 K5 : au-delà du seuil, le PSG est obligatoire (surfaces finales, restes compris).
  for (const pr of proprietes) {
    if (pr.statut !== 'privee_sans_psg') continue;
    if ((pr.cellules.length * surfaceCelluleM2(g)) / M2_PAR_HA >= p.seuilPsgHa) pr.statut = 'privee_psg';
  }

  const { parcelles, parcelleDeLaCellule } = decouperLeCadastre(g, p, proprietes, tireur);
  const { unites, uniteDeLaCellule } = formerLesUnites(g, p, proprietes, parcelles, parcelleDeLaCellule, tireur);
  return { massif, proprietes, parcelles, unites, proprieteDeLaCellule, parcelleDeLaCellule, uniteDeLaCellule };
}

// Parts de la surface d'une propriété privée dans chacun de ses morceaux.
function morceauxDe(archetype: Archetype, surfaceHa: number, tireur: Tireur): number[] {
  let nombre = 1;
  if (archetype === 'A2') nombre = tireur.entier(MORCEAUX_A2.min, MORCEAUX_A2.max);
  if (archetype === 'A3' || archetype === 'A4') {
    nombre = Math.max(1, Math.round(surfaceHa / tirerDans(MORCEAU_A3_A4_HA, tireur)));
  }
  return new Array<number>(nombre).fill(1 / nombre);
}

type PeutRecevoir = (pr: Propriete, cellules: number) => boolean;

function rattacherLesRestes(g: Grille, foret: number[], proprieteDeLaCellule: number[], proprietes: Propriete[], peutRecevoir: PeutRecevoir): void {
  let restes = foret.filter((i) => proprieteDeLaCellule[i] === AUCUN);
  let sansPlafond = false;
  while (restes.length > 0) {
    const avant = restes.length;
    for (const i of restes) {
      const voisine = voisines(g, i).find((v) => proprieteDeLaCellule[v] !== AUCUN && (sansPlafond || peutRecevoir(proprietes[proprieteDeLaCellule[v]], 1)));
      if (voisine === undefined) continue;
      proprieteDeLaCellule[i] = proprieteDeLaCellule[voisine];
      proprietes[proprieteDeLaCellule[i]].cellules.push(i);
    }
    restes = restes.filter((i) => proprieteDeLaCellule[i] === AUCUN);
    if (restes.length < avant) {
      sansPlafond = false;
      continue;
    }
    // Plus aucune voisine sous son plafond : le reste va à n'importe quelle voisine.
    if (!sansPlafond) {
      sansPlafond = true;
      continue;
    }
    // Îlot isolé : il devient une petite propriété A1 (D-0188 S3).
    const pr: Propriete = { id: proprietes.length, statut: 'privee_sans_psg', archetype: 'A1', cellules: [] };
    proprietes.push(pr);
    const estForet = new Set(restes);
    const region = croitre(g, restes[0], Number.MAX_SAFE_INTEGER, (i) => proprieteDeLaCellule[i] === AUCUN && estForet.has(i), (i) => (proprieteDeLaCellule[i] = pr.id));
    pr.cellules.push(...region);
    restes = restes.filter((i) => proprieteDeLaCellule[i] === AUCUN);
    sansPlafond = false;
  }
}

// Un morceau de propriété plus petit qu'une unité minimale ne peut pas être géré seul :
// il rejoint la propriété avec qui il partage le plus de limite. Un îlot sans voisine
// garde son propriétaire.
function fondreLesMiettes(g: Grille, proprieteDeLaCellule: number[], proprietes: Propriete[], tailleMin: number, peutRecevoir: PeutRecevoir): void {
  for (const pr of proprietes) {
    const siennes = new Set(pr.cellules);
    const { numero, tailles } = composantes(g, (i) => siennes.has(i));
    tailles.forEach((taille, morceau) => {
      if (taille >= tailleMin) return;
      const cellules = pr.cellules.filter((i) => numero[i] === morceau);
      const limite = new Map<number, number>();
      for (const i of cellules) {
        for (const v of voisines(g, i)) {
          const autre = proprieteDeLaCellule[v];
          if (autre !== AUCUN && autre !== pr.id) limite.set(autre, (limite.get(autre) ?? 0) + 1);
        }
      }
      const hotes = [...limite.entries()].filter(([autre]) => peutRecevoir(proprietes[autre], cellules.length));
      if (hotes.length === 0) return;
      const hote = hotes.sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
      for (const i of cellules) proprieteDeLaCellule[i] = hote;
      proprietes[hote].cellules.push(...cellules);
      const retirees = new Set(cellules);
      pr.cellules = pr.cellules.filter((i) => !retirees.has(i));
    });
  }
  // Une propriété vidée disparaît ; les identifiants sont renumérotés dans l'ordre.
  const gardees = proprietes.filter((pr) => pr.cellules.length > 0);
  gardees.forEach((pr, k) => {
    for (const i of pr.cellules) proprieteDeLaCellule[i] = k;
    pr.id = k;
  });
  proprietes.splice(0, proprietes.length, ...gardees);
}

// D-0229 C2 : en forêt privée, surfaces tirées dans la distribution du cadastre réel.
// D-0198 K1 : en forêt publique, de grandes parcelles, à la taille des parcelles
// d'aménagement (D-0188 S4).
function decouperLeCadastre(g: Grille, p: ParametresDuGenerateur, proprietes: Propriete[], tireur: Tireur) {
  const parcelleDeLaCellule = new Array<number>(g.largeur * g.hauteur).fill(AUCUN);
  const parcelles: Parcelle[] = [];
  for (const pr of proprietes) {
    const dansLaPropriete = new Set(pr.cellules);
    const libre = (i: number) => dansLaPropriete.has(i) && parcelleDeLaCellule[i] === AUCUN;
    const siennes: { parcelle: Parcelle; prevue: number }[] = [];
    for (const depart of [...pr.cellules].sort((a, b) => a - b)) {
      if (!libre(depart)) continue;
      const surfaceHa =
        pr.archetype === null ? tirerDans(p.surfaceAmenagementPublicHa, tireur) : surfaceSelonLesDeciles(p.decilesCadastreHa, tireur.uniforme());
      const id = parcelles.length;
      const prevue = cellulesPourHa(g, surfaceHa);
      const cellules = croitre(g, depart, prevue, libre, (i) => (parcelleDeLaCellule[i] = id));
      const parcelle = { id, propriete: pr.id, cellules };
      parcelles.push(parcelle);
      siennes.push({ parcelle, prevue });
    }
    fondreLesChutes(g, siennes, parcelleDeLaCellule);
  }
  // Les parcelles vidées par la fusion disparaissent ; les identifiants sont renumérotés.
  const gardees = parcelles.filter((pa) => pa.cellules.length > 0);
  gardees.forEach((pa, k) => {
    pa.id = k;
    for (const i of pa.cellules) parcelleDeLaCellule[i] = k;
  });
  return { parcelles: gardees, parcelleDeLaCellule };
}

// Une parcelle coincée entre ses voisines n'atteint pas la surface tirée : c'est une
// chute de découpe, pas une parcelle du cadastre. Si elle n'a pas la moitié de sa
// surface prévue, elle rejoint la plus petite parcelle voisine de la même propriété,
// pour ne pas fausser la distribution des surfaces (D-0229 C2).
function fondreLesChutes(g: Grille, siennes: { parcelle: Parcelle; prevue: number }[], parcelleDeLaCellule: number[]): void {
  const parId = new Map(siennes.map((s) => [s.parcelle.id, s.parcelle]));
  for (const { parcelle, prevue } of siennes) {
    if (parcelle.cellules.length === 0 || 2 * parcelle.cellules.length >= prevue) continue;
    const voisinesDeLaPropriete = new Set<number>();
    for (const i of parcelle.cellules) {
      for (const v of voisines(g, i)) {
        const autre = parcelleDeLaCellule[v];
        if (autre !== parcelle.id && parId.has(autre) && parId.get(autre)!.cellules.length > 0) voisinesDeLaPropriete.add(autre);
      }
    }
    if (voisinesDeLaPropriete.size === 0) continue;
    const hote = [...voisinesDeLaPropriete].map((id) => parId.get(id)!).sort((a, b) => a.cellules.length - b.cellules.length || a.id - b.id)[0];
    for (const i of parcelle.cellules) parcelleDeLaCellule[i] = hote.id;
    hote.cellules.push(...parcelle.cellules);
    parcelle.cellules = [];
  }
}

// Une unité regroupe des parcelles entières et voisines d'une même propriété, jusqu'à
// une surface tirée entre les bornes de D-0188 S2. Une unité plus petite que le
// minimum est fondue dans une unité voisine de la même propriété quand il y en a une.
function formerLesUnites(
  g: Grille,
  p: ParametresDuGenerateur,
  proprietes: Propriete[],
  parcelles: Parcelle[],
  parcelleDeLaCellule: number[],
  tireur: Tireur,
) {
  const uniteDeLaCellule = new Array<number>(g.largeur * g.hauteur).fill(AUCUN);
  const uniteDeLaParcelle = new Array<number>(parcelles.length).fill(AUCUN);
  const unites: Unite[] = [];
  const haDe = (cellules: number) => (cellules * surfaceCelluleM2(g)) / M2_PAR_HA;
  const parcellesVoisines = (pa: Parcelle) => {
    const ids = new Set<number>();
    for (const i of pa.cellules) for (const v of voisines(g, i)) if (parcelleDeLaCellule[v] !== AUCUN && parcelleDeLaCellule[v] !== pa.id) ids.add(parcelleDeLaCellule[v]);
    return [...ids].sort((a, b) => a - b);
  };

  const parcellesParPropriete: Parcelle[][] = proprietes.map(() => []);
  for (const pa of parcelles) parcellesParPropriete[pa.propriete].push(pa);
  for (const pr of proprietes) {
    for (const premiere of parcellesParPropriete[pr.id]) {
      if (uniteDeLaParcelle[premiere.id] !== AUCUN) continue;
      const cibleHa = pr.archetype === null ? tirerDans(p.surfaceAmenagementPublicHa, tireur) : tirerDans(p.surfaceUniteHa, tireur);
      const id = unites.length;
      const membres: number[] = [];
      let cellules = 0;
      const file = [premiere.id];
      for (let tete = 0; tete < file.length; tete++) {
        const pa = parcelles[file[tete]];
        if (uniteDeLaParcelle[pa.id] !== AUCUN || pa.propriete !== pr.id) continue;
        if (membres.length > 0 && haDe(cellules + pa.cellules.length) > Math.min(cibleHa, p.surfaceUniteHa.max)) continue;
        uniteDeLaParcelle[pa.id] = id;
        membres.push(pa.id);
        cellules += pa.cellules.length;
        file.push(...parcellesVoisines(pa));
      }
      unites.push({ id, propriete: pr.id, parcelles: membres, type: '', relief: 'plaine' });
    }
  }
  fondreLesPetitesUnites(unites, parcelles, uniteDeLaParcelle, haDe, p.surfaceUniteHa, parcellesVoisines);

  const restantes = unites.filter((u) => u.parcelles.length > 0);
  restantes.forEach((u, k) => {
    u.id = k;
    for (const pa of u.parcelles) for (const i of parcelles[pa].cellules) uniteDeLaCellule[i] = k;
    u.relief = reliefMajoritaire(g, u.parcelles.flatMap((pa) => parcelles[pa].cellules));
    const parts = p.partsDesTypesSelonLeRelief[u.relief];
    u.type = tireur.selonLesPoids(Object.entries(parts));
  });
  return { unites: restantes, uniteDeLaCellule };
}

function fondreLesPetitesUnites(
  unites: Unite[],
  parcelles: Parcelle[],
  uniteDeLaParcelle: number[],
  haDe: (cellules: number) => number,
  bornes: Fourchette,
  parcellesVoisines: (pa: Parcelle) => number[],
): void {
  const surface = (u: Unite) => haDe(u.parcelles.reduce((s, pa) => s + parcelles[pa].cellules.length, 0));
  for (const u of unites) {
    if (u.parcelles.length === 0 || surface(u) >= bornes.min) continue;
    const voisines = u.parcelles.flatMap((pa) => parcellesVoisines(parcelles[pa])).map((pa) => uniteDeLaParcelle[pa]);
    const hote = voisines.map((id) => unites[id]).find((v) => v !== undefined && v.id !== u.id && v.propriete === u.propriete && v.parcelles.length > 0);
    if (hote === undefined) continue;
    for (const pa of u.parcelles) uniteDeLaParcelle[pa] = hote.id;
    hote.parcelles.push(...u.parcelles);
    u.parcelles = [];
  }
}

function reliefMajoritaire(g: Grille, cellules: number[]): Relief {
  const compte: Record<Relief, number> = { plaine: 0, colline: 0, montagne: 0 };
  for (const i of cellules) compte[g.relief[i]]++;
  return (['montagne', 'colline', 'plaine'] as Relief[]).reduce((m, r) => (compte[r] > compte[m] ? r : m), 'plaine');
}
