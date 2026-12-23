// Propriétés, parcelles cadastrales et unités de gestion de la forêt générée
// (D-0188, D-0191, D-0197 C3, D-0198, D-0229).
//
// Ordre de construction : les propriétés d'abord (statut, archétype, morceaux
// éventuellement dispersés), puis le cadastre dans chaque morceau, puis les unités de
// gestion, qui regroupent des parcelles entières d'une même propriété. Une unité porte
// un type de peuplement tiré selon son relief (D-0197 C7).

import { tirerSurfaceDePropriete } from '../../../noyau/src/preparation/calage';
import { AUCUN, celluleGrossiere, cellulesFines, cellulesPourHa, composantes, morceauxConnexes, M2_PAR_HA, surfaceCelluleM2, voisines, type Grille, type Relief, type Separees } from './grille';
import { Decoupe } from './decoupe';
import type { Ilots } from './ilots';
import type { Archetype, Fourchette, ParametresDuGenerateur, StatutForet } from './parametres';
import type { Rives } from './cours-d-eau';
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
  cellules: number[]; // cellules de la grille du cadastre, plus fine que celle du territoire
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
  grilleDuCadastre: { largeur: number; hauteur: number; pasM: number };
}

function tirerDans(f: Fourchette, tireur: Tireur): number {
  return f.min + (f.max - f.min) * tireur.uniforme();
}

// Fait croître une région depuis une cellule libre, de proche en proche, parmi les
// cellules qui `peuvent` la rejoindre, jusqu'à `taille` cellules ou faute de place.
function croitre(g: { largeur: number; hauteur: number }, depart: number, taille: number, peut: (i: number) => boolean, prendre: (i: number) => void): number[] {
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

// Surface de la plus grande parcelle tirée : au-delà du dernier décile, la surface va en
// ligne droite jusqu'à ce maximum, choisi pour retrouver la surface moyenne réelle.
export function maximumDuCadastre(deciles: number[], moyenneHa: number): number {
  const points = [deciles[0] / 2, ...deciles];
  let sommeDesTranches = 0;
  for (let k = 1; k < points.length; k++) sommeDesTranches += (points[k - 1] + points[k]) / 2;
  const derniere = moyenneHa * points.length - sommeDesTranches;
  const dernierDecile = deciles[deciles.length - 1];
  return Math.max(dernierDecile, 2 * derniere - dernierDecile);
}

// Déciles réels → surface tirée : on interpole entre les déciles et les deux bouts de la
// distribution, ce qui reproduit les déciles du cadastre réel par construction (D-0229 C2).
export function surfaceSelonLesDeciles(deciles: number[], maximumHa: number, tirage: number): number {
  const points = [deciles[0] / 2, ...deciles, Math.max(maximumHa, deciles[deciles.length - 1])];
  const position = tirage * (points.length - 1);
  const bas = Math.floor(position);
  const haut = Math.min(bas + 1, points.length - 1);
  return points[bas] + (position - bas) * (points[haut] - points[bas]);
}

export function genererFoncier(g: Grille, ilots: Ilots, rives: Rives, p: ParametresDuGenerateur, tireur: Tireur): Foncier {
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
  // Une propriété se pose îlot par îlot : ses limites sont surtout des chemins.
  const decoupe = new Decoupe(g, (i) => ilots.ilot[i], (ilot) => ilots.angle[ilot]);
  decoupe.liberer(foret);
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
    const region = decoupe.prendre(depart, taille);
    for (const i of region) proprieteDeLaCellule[i] = pr.id;
    pr.cellules = pr.cellules.concat(region);
    return region.length;
  };

  // Forêt publique : la domaniale en grands blocs ; une forêt communale par ville.
  const cible = (s: 'domaniale' | 'communale') => Math.round(p.partsPubliques[s] * foret.length);
  for (const [statut, nombreDeForets] of [
    ['domaniale', 1],
    ['communale', Math.max(1, p.nombreDeVilles)],
  ] as ['domaniale' | 'communale', number][]) {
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
      const { min, max } = p.surfaceDesProprietesHa[archetype];
      const surfaceHa = tirerSurfaceDePropriete(min, max, tireur.uniforme()); // D-0279 point 6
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
          decoupe.liberer(pr.cellules);
          for (const i of pr.cellules) reserve.push(i);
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
  fondreLesMiettes(g, proprieteDeLaCellule, proprietes, cellulesPourHa(g, p.surfaceUniteHa.min), peutRecevoir, (i, v) => rives.separent(i, v));
  classerParSurface(g, p, proprietes);
  // D-0198 K5 : au-delà du seuil, le PSG est obligatoire (surfaces finales, restes compris).
  for (const pr of proprietes) {
    if (pr.statut !== 'privee_sans_psg') continue;
    if ((pr.cellules.length * surfaceCelluleM2(g)) / M2_PAR_HA >= p.seuilPsgHa) pr.statut = 'privee_psg';
  }

  const finesse = p.pasM / p.pasCadastreM;
  const grilleDuCadastre = { largeur: g.largeur * finesse, hauteur: g.hauteur * finesse, pasM: p.pasCadastreM };
  const parcelles: Parcelle[] = [];
  const unites: Unite[] = [];
  const ilotDeLaCellule = (fine: number) => ilots.ilot[celluleGrossiere(g, finesse, fine)];
  // D-0296 point 4 : une parcelle ne traverse pas un cours d'eau.
  const separees = (fine1: number, fine2: number) => {
    const [i, v] = [celluleGrossiere(g, finesse, fine1), celluleGrossiere(g, finesse, fine2)];
    return i !== v && rives.separent(i, v);
  };
  const decoupeDuCadastre = new Decoupe(grilleDuCadastre, ilotDeLaCellule, (ilot) => ilots.angle[ilot], separees);
  // Propriété par propriété : seules les cellules de la propriété en cours sont libres.
  for (const pr of proprietes) {
    const siennes = decouperLeCadastre(grilleDuCadastre, p, pr, cellulesFines(g, finesse, pr.cellules), decoupeDuCadastre, separees, tireur);
    formerLesUnites(grilleDuCadastre, p, pr, siennes, ilotDeLaCellule, tireur, parcelles, unites);
  }
  for (const u of unites) {
    u.relief = reliefMajoritaire(g, finesse, u.parcelles.map((pa) => parcelles[pa]));
    u.type = tireur.selonLesPoids(Object.entries(p.partsDesTypesSelonLeRelief[u.relief]));
  }
  return { massif, proprietes, parcelles, unites, proprieteDeLaCellule, grilleDuCadastre };
}

// D-0080 : l'archétype d'une propriété privée suit sa surface. Une propriété coincée
// plus petite que prévu, ou grossie par des restes, prend la classe de sa surface finale.
function classerParSurface(g: Grille, p: ParametresDuGenerateur, proprietes: Propriete[]): void {
  for (const pr of proprietes) {
    if (pr.archetype === null) continue;
    const surfaceHa = (pr.cellules.length * surfaceCelluleM2(g)) / M2_PAR_HA;
    if (surfaceHa <= p.surfaceDesProprietesHa.A1.max) pr.archetype = 'A1';
    else if (surfaceHa <= p.surfaceDesProprietesHa.A2.max) pr.archetype = 'A2';
    else if (pr.archetype !== 'A4') pr.archetype = 'A3';
  }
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
    pr.cellules = region;
    restes = restes.filter((i) => proprieteDeLaCellule[i] === AUCUN);
    sansPlafond = false;
  }
}

// Un morceau de propriété plus petit qu'une unité minimale ne peut pas être géré seul :
// il rejoint la propriété avec qui il partage le plus de limite. Un îlot sans voisine
// garde son propriétaire.
function fondreLesMiettes(g: Grille, proprieteDeLaCellule: number[], proprietes: Propriete[], tailleMin: number, peutRecevoir: PeutRecevoir, separees: Separees): void {
  for (const pr of proprietes) {
    for (const cellules of morceauxConnexes(g, pr.cellules, separees)) {
      if (cellules.length >= tailleMin) continue;
      const limite = new Map<number, number>();
      for (const i of cellules) {
        for (const v of voisines(g, i)) {
          const autre = proprieteDeLaCellule[v];
          if (autre !== AUCUN && autre !== pr.id && !separees(i, v)) limite.set(autre, (limite.get(autre) ?? 0) + 1);
        }
      }
      if (limite.size === 0) continue;
      // Toutes les voisines sont à leur plafond : la mieux placée reçoit quand même, et
      // change de classe s'il le faut (classerParSurface).
      const sousPlafond = [...limite.entries()].filter(([autre]) => peutRecevoir(proprietes[autre], cellules.length));
      const hotes = sousPlafond.length > 0 ? sousPlafond : [...limite.entries()];
      const hote = hotes.sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
      for (const i of cellules) proprieteDeLaCellule[i] = hote;
      proprietes[hote].cellules = proprietes[hote].cellules.concat(cellules);
      const retirees = new Set(cellules);
      pr.cellules = pr.cellules.filter((i) => !retirees.has(i));
    }
  }
  // Une propriété vidée disparaît ; les identifiants sont renumérotés dans l'ordre.
  const gardees = proprietes.filter((pr) => pr.cellules.length > 0);
  gardees.forEach((pr, k) => {
    for (const i of pr.cellules) proprieteDeLaCellule[i] = k;
    pr.id = k;
  });
  proprietes.splice(0, proprietes.length, ...gardees);
}

type GrilleDuCadastre = Foncier['grilleDuCadastre'];

// Parcelles d'une seule propriété, numérotées à partir de zéro, avec leurs voisines.
interface CadastreDUnePropriete {
  cellules: number[][];
  voisines: number[][];
}

// D-0229 C2 : en forêt privée, surfaces tirées dans la distribution du cadastre réel.
// D-0198 K1 : en forêt publique, de grandes parcelles, à la taille des parcelles
// d'aménagement (D-0188 S4).
function decouperLeCadastre(g: GrilleDuCadastre, p: ParametresDuGenerateur, pr: Propriete, cellules: number[], decoupe: Decoupe, separees: Separees, tireur: Tireur): CadastreDUnePropriete {
  const parcelleDeLaCellule = new Map<number, number>(cellules.map((i) => [i, AUCUN]));
  decoupe.liberer(cellules);
  const maximumHa = maximumDuCadastre(p.decilesCadastreHa, p.moyenneCadastreHa);
  const parcelles: number[][] = [];
  const prevues: number[] = [];
  // Une parcelle ne contient pas toujours la cellule d'où elle part : on y revient alors.
  for (let rang = 0; rang < cellules.length; ) {
    const depart = cellules[rang];
    if (!decoupe.estLibre(depart)) {
      rang++;
      continue;
    }
    const surfaceHa =
      pr.archetype === null ? tirerDans(p.surfaceAmenagementPublicHa, tireur) : surfaceSelonLesDeciles(p.decilesCadastreHa, maximumHa, tireur.uniforme());
    const id = parcelles.length;
    prevues.push(cellulesPourHa(g, surfaceHa));
    const parcelle = decoupe.prendre(depart, prevues[id]);
    for (const i of parcelle) parcelleDeLaCellule.set(i, id);
    parcelles.push(parcelle);
  }
  fondreLesChutes(g, parcelles, prevues, parcelleDeLaCellule, separees);

  // Les parcelles vidées par la fusion disparaissent ; les autres sont renumérotées.
  const gardees = parcelles.filter((pa) => pa.length > 0);
  gardees.forEach((pa, k) => {
    for (const i of pa) parcelleDeLaCellule.set(i, k);
  });
  return { cellules: gardees, voisines: gardees.map((pa, k) => parcellesAutour(g, pa, k, parcelleDeLaCellule, separees)) };
}

// Autres parcelles de la même propriété qui touchent celle-ci sur la même rive, dans l'ordre des numéros.
function parcellesAutour(g: GrilleDuCadastre, cellules: number[], id: number, parcelleDeLaCellule: Map<number, number>, separees: Separees): number[] {
  const autour = new Set<number>();
  for (const i of cellules) {
    for (const v of voisines(g, i)) {
      const autre = parcelleDeLaCellule.get(v);
      if (autre !== undefined && autre !== id && !separees(i, v)) autour.add(autre);
    }
  }
  return [...autour].sort((a, b) => a - b);
}

// Une parcelle coincée entre ses voisines n'atteint pas la surface tirée : c'est une
// chute de découpe, pas une parcelle du cadastre. Si elle n'a pas la moitié de sa
// surface prévue, elle rejoint la plus petite parcelle voisine de la même propriété,
// pour ne pas fausser la distribution des surfaces (D-0229 C2).
function fondreLesChutes(g: GrilleDuCadastre, parcelles: number[][], prevues: number[], parcelleDeLaCellule: Map<number, number>, separees: Separees): void {
  parcelles.forEach((cellules, id) => {
    if (2 * cellules.length >= prevues[id]) return;
    const autour = parcellesAutour(g, cellules, id, parcelleDeLaCellule, separees);
    if (autour.length === 0) return;
    const hote = autour.reduce((petite, v) => (parcelles[v].length < parcelles[petite].length ? v : petite));
    for (const i of cellules) {
      parcelleDeLaCellule.set(i, hote);
      parcelles[hote].push(i);
    }
    parcelles[id] = [];
  });
}

// Une unité regroupe des parcelles entières et voisines d'une même propriété, jusqu'à
// une surface tirée entre les bornes de D-0188 S2. Une unité plus petite que le
// minimum est fondue dans une unité voisine de la même propriété quand il y en a une.
// Ajoute les parcelles et les unités de la propriété à celles du bassin.
function formerLesUnites(
  g: GrilleDuCadastre,
  p: ParametresDuGenerateur,
  pr: Propriete,
  cadastre: CadastreDUnePropriete,
  ilotDe: (cellule: number) => number,
  tireur: Tireur,
  parcelles: Parcelle[],
  unites: Unite[],
): void {
  const haDe = (cellules: number) => (cellules * surfaceCelluleM2(g)) / M2_PAR_HA;
  const uniteDeLaParcelle = cadastre.cellules.map(() => AUCUN);
  const ilotDeLaParcelle = cadastre.cellules.map((cellules) => ilotDe(cellules[cellules.length >> 1]));
  const groupes: { parcelles: number[]; cellules: number }[] = [];
  cadastre.cellules.forEach((_, premiere) => {
    if (uniteDeLaParcelle[premiere] !== AUCUN) return;
    const cibleHa = tirerDans(pr.archetype === null ? p.surfaceAmenagementPublicHa : p.surfaceUniteHa, tireur);
    const groupe = { parcelles: [] as number[], cellules: 0 };
    // Les parcelles du même îlot d'abord : l'unité s'arrête de préférence à un chemin.
    const file = [premiere];
    while (file.length > 0) {
      const dansLIlot = file.findIndex((pa) => ilotDeLaParcelle[pa] === ilotDeLaParcelle[premiere]);
      const [pa] = file.splice(Math.max(0, dansLIlot), 1);
      if (uniteDeLaParcelle[pa] !== AUCUN) continue;
      const cellules = cadastre.cellules[pa].length;
      if (groupe.parcelles.length > 0 && haDe(groupe.cellules + cellules) > cibleHa) continue;
      uniteDeLaParcelle[pa] = groupes.length;
      groupe.parcelles.push(pa);
      groupe.cellules += cellules;
      for (const v of cadastre.voisines[pa]) if (uniteDeLaParcelle[v] === AUCUN) file.push(v);
    }
    groupes.push(groupe);
  });

  groupes.forEach((groupe, id) => {
    if (haDe(groupe.cellules) >= p.surfaceUniteHa.min) return;
    const autour = groupe.parcelles.flatMap((pa) => cadastre.voisines[pa]).map((pa) => uniteDeLaParcelle[pa]).filter((u) => u !== id);
    if (autour.length === 0) return;
    const hote = autour.reduce((petite, u) => (groupes[u].cellules < groupes[petite].cellules ? u : petite));
    for (const pa of groupe.parcelles) uniteDeLaParcelle[pa] = hote;
    groupes[hote].parcelles.push(...groupe.parcelles);
    groupes[hote].cellules += groupe.cellules;
    groupes[id] = { parcelles: [], cellules: 0 };
  });

  const premiereParcelle = parcelles.length;
  for (const cellules of cadastre.cellules) parcelles.push({ id: parcelles.length, propriete: pr.id, cellules });
  for (const groupe of groupes) {
    if (groupe.parcelles.length === 0) continue;
    unites.push({ id: unites.length, propriete: pr.id, parcelles: groupe.parcelles.map((pa) => premiereParcelle + pa), type: '', relief: 'plaine' });
  }
}

function reliefMajoritaire(g: Grille, finesse: number, parcelles: Parcelle[]): Relief {
  const compte: Record<Relief, number> = { plaine: 0, colline: 0, montagne: 0 };
  for (const pa of parcelles) for (const i of pa.cellules) compte[g.relief[celluleGrossiere(g, finesse, i)]]++;
  return (['montagne', 'colline', 'plaine'] as Relief[]).reduce((m, r) => (compte[r] > compte[m] ? r : m), 'plaine');
}
