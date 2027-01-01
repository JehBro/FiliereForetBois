// Générateur du bassin commun (D-0137, D-0190, D-0197) : territoire, foncier, réseau,
// puis paquet au format commun (ARCHITECTURE §8.8). Le banc B5 mesure le bassin et le
// rejette s'il sort des tolérances ; on essaie alors la graine suivante (D-0197 C9).

import type { EtatDeDepart, PaquetDeBassin } from '../../../noyau/src/bassin/format';
import {
  deciles,
  fourchettesB5,
  genererCale,
  horsTolerance,
  mesurer,
  surfacesHorsTolerance,
  type Essai,
  type ParametresB5,
  type ReperesB5,
  type Statistiques,
  type SurfacesDuBassin,
  type Zone,
} from '../../../noyau/src/preparation/calage';
import { separationDe, type Limite } from '../../../noyau/src/bassin/redessins';
import type { CourbeParAge } from '../../../noyau/src/foret/croissance';
import type { Troncon } from '../../../noyau/src/geographie/reseau';
import { AUCUN, celluleGrossiere, contour, M2_PAR_HA, surfaceCelluleM2, voisines, type Grille } from './grille';
import { longueurDansLeBassinKm, reculerLesSources, type CoursDEau } from './cours-d-eau';
import { genererFoncier, type Foncier, type Unite } from './foncier';
import { verifierParametres, type ParametresDuGenerateur } from './parametres';
import { tirerEtatDeDepart, type EtatsIgn } from './etat-de-depart';
import { tracerLesIlots, type Ilots } from './ilots';
import { rangerLesLisieres } from './lisieres';
import { genererReseau, type Reseau } from './reseau';
import { genererTerritoire } from './territoire';
import { Tireur } from './tirage';

const VERSION_DU_FORMAT = '1';
const METRES_PAR_KM = 1000;
const HA_PAR_KM2 = 100;
const COURS_D_EAU = 'cours_d_eau_km_km2';
const SEUIL_PETIT_PROPRIETAIRE_HA = 4; // D-0229 C3, D-0240 B8 : propriétaires privés sous 4 ha

const TYPES_DE_PEUPLEMENT = ['1', '2', '3', '4', '5', '6', '7']; // D-0003, D-0107, D-0095
const PASSES_DE_CORRECTION = 3; // technique : la correction converge en deux ou trois passes

// Ce qui peut séparer deux unités voisines.
type Voie = 'route' | 'piste' | null;

export interface BassinGenere {
  graine: number;
  sources?: { couche: string; millesime: number }[]; // territoire réel : les données dont il est extrait
  grille: Grille;
  coursDEau: CoursDEau;
  foncier: Foncier;
  reseau: Reseau;
}

export function genererBassin(p: ParametresDuGenerateur, graine: number): BassinGenere & { ilots: Ilots } {
  verifierParametres(p);
  const tireur = new Tireur(graine);
  const { grille, coursDEau } = genererTerritoire(p, tireur);
  const ilots = tracerLesIlots(grille, coursDEau.rives, p.surfaceDIlotHa, tireur);
  reculerLesSources(coursDEau, (i, v) => ilots.ilot[i] !== ilots.ilot[v] || grille.occupation[i] === 'eau');
  rangerLesLisieres(grille, ilots, coursDEau.rives, p.surfaceUniteHa.min, tireur);
  const foncier = genererFoncier(grille, ilots, coursDEau.rives, p, tireur);
  const reseau = genererReseau(grille, foncier.massif, ilots, coursDEau.rives, p, tireur);
  return { graine, grille, coursDEau, ilots, foncier, reseau };
}

// État de départ de chaque unité, dans l'ordre des unités (D-0042, D-0188). Le hasard est
// à part de celui du bassin : changer les lois d'état ne déplace pas une parcelle.
const DECALAGE_DE_GRAINE = 1_000_000;

export function etatsDeDepart(b: BassinGenere, donnees: EtatsIgn, courbeSurPied: Record<string, CourbeParAge>, region: string): EtatDeDepart[] {
  const tireur = new Tireur(b.graine + DECALAGE_DE_GRAINE);
  return b.foncier.unites.map((u) => tirerEtatDeDepart(donnees, courbeSurPied, region, u.type, u.relief, tireur));
}

function haDe(g: { pasM: number }, cellules: number): number {
  return (cellules * surfaceCelluleM2(g)) / M2_PAR_HA;
}

// Ce que mesure le banc B5 : zones agrégées par occupation, relief et statut.
export function zonesDuBassin(b: BassinGenere): Zone[] {
  const { grille: g, foncier } = b;
  const cumul = new Map<string, Zone>();
  for (let i = 0; i < g.occupation.length; i++) {
    if (g.occupation[i] === 'hors_bassin') continue;
    const sorte = g.occupation[i] === 'lande' ? 'protege' : g.occupation[i];
    const statut = sorte === 'foret' ? foncier.proprietes[foncier.proprieteDeLaCellule[i]]?.statut : undefined;
    const cle = `${sorte}|${g.relief[i]}|${statut ?? ''}`;
    const zone = cumul.get(cle) ?? { sorte: sorte as Zone['sorte'], surfaceHa: 0, relief: g.relief[i], ...(statut ? { statut } : {}) };
    zone.surfaceHa += haDe(g, 1);
    cumul.set(cle, zone);
  }
  return [...cumul.values()];
}

export function tronconsDuBassin(b: BassinGenere): Troncon[] {
  return b.reseau.troncons.map((t) => ({ id: t.id, de: t.de, a: t.a, sorte: t.sorte, relief: t.relief, longueurKm: t.longueurM / METRES_PAR_KM }));
}

export function statistiquesDuBassin(b: BassinGenere): Statistiques {
  const s = mesurer(zonesDuBassin(b), tronconsDuBassin(b), b.reseau.placesDeDepot.length);
  const { foncier, grille } = b;
  const privees = foncier.proprietes.filter((pr) => pr.archetype !== null);
  if (privees.length > 0) {
    s.proprietaires_prives_sous_4ha = privees.filter((pr) => haDe(grille, pr.cellules.length) < SEUIL_PETIT_PROPRIETAIRE_HA).length / privees.length;
  }
  s[COURS_D_EAU] = longueurDansLeBassinKm(b.coursDEau, grille) / (haDe(grille, grille.occupation.filter((o) => o !== 'hors_bassin').length) / HA_PAR_KM2);
  // Un type rare peut manquer dans un bassin : sa part vaut alors 0, elle n'est pas inconnue.
  const surfaceDesUnites = new Map<string, number>(TYPES_DE_PEUPLEMENT.map((type) => [type, 0]));
  let total = 0;
  for (const u of foncier.unites) {
    const cellules = u.parcelles.reduce((n, pa) => n + foncier.parcelles[pa].cellules.length, 0);
    surfaceDesUnites.set(u.type, (surfaceDesUnites.get(u.type) ?? 0) + cellules);
    total += cellules;
  }
  for (const [type, cellules] of surfaceDesUnites) s[`type_${type}`] = cellules / total;
  return s;
}

export function surfacesDuBassin(b: BassinGenere): SurfacesDuBassin {
  const { foncier, grille: g } = b;
  const ha = (cellules: number[]) => haDe(g, cellules.length);
  const haDUneParcelle = (pa: number) => haDe(foncier.grilleDuCadastre, foncier.parcelles[pa].cellules.length);
  const haDUneUnite = (u: Unite) => haDe(foncier.grilleDuCadastre, u.parcelles.reduce((n, pa) => n + foncier.parcelles[pa].cellules.length, 0));
  const publique = (pr: number) => foncier.proprietes[pr].archetype === null;
  const parArchetype: SurfacesDuBassin['proprietesParArchetype'] = { A1: [], A2: [], A3: [], A4: [] };
  for (const pr of foncier.proprietes) if (pr.archetype !== null) parArchetype[pr.archetype].push(ha(pr.cellules));
  return {
    parcellesCadastralesHa: foncier.parcelles.filter((pa) => !publique(pa.propriete)).map((pa) => haDUneParcelle(pa.id)),
    unitesHa: foncier.unites.map(haDUneUnite),
    proprietesParArchetype: parArchetype,
    parcellesAmenagementPubliquesHa: foncier.unites.filter((u) => publique(u.propriete)).map(haDUneUnite),
  };
}

// Tolérances du registre, plus la densité de cours d'eau en km par km² (D-0296, complément).
export type TolerancesDuBassin = ParametresB5 & { coursDEauKmParKm2: { min: number; max: number } };

function ciblesB5(reperes: ReperesB5, tolerances: TolerancesDuBassin): ReturnType<typeof fourchettesB5> {
  return { ...fourchettesB5(reperes, tolerances), [COURS_D_EAU]: tolerances.coursDEauKmParKm2 };
}

// Le banc B5 complet : statistiques du territoire et contrôles des surfaces.
export function defautsB5(b: BassinGenere, reperes: ReperesB5, tolerances: TolerancesDuBassin, decilesCadastreHa: number[]): string[] {
  return [
    ...horsTolerance(statistiquesDuBassin(b), ciblesB5(reperes, tolerances)),
    ...surfacesHorsTolerance(surfacesDuBassin(b), { decilesHa: decilesCadastreHa }, tolerances),
  ];
}

// D-0197 C9 : un bassin hors tolérance est rejeté et régénéré avec la graine suivante.
export function genererBassinCale(
  p: ParametresDuGenerateur,
  reperes: ReperesB5,
  tolerances: TolerancesDuBassin,
  graineDeDepart: number,
  essaisMax: number,
): Essai<BassinGenere> {
  const cibles = ciblesB5(reperes, tolerances);
  // Les contrôles de surface entrent dans la mesure comme des statistiques à 0 (passe) ou 1.
  for (const nom of ['parcelles_cadastrales_deciles', 'unites_bornes', 'unites_mediane_sous_moyenne', 'A1_bornes', 'A2_bornes', 'A3_A4_moyenne', 'amenagement_public_mediane']) {
    cibles[`surface_${nom}`] = { min: 0, max: 0 };
  }
  const mesurerUnBassin = (b: BassinGenere): Statistiques => {
    const s = statistiquesDuBassin(b);
    const echecs = new Set(surfacesHorsTolerance(surfacesDuBassin(b), { decilesHa: p.decilesCadastreHa }, tolerances));
    for (const nom of Object.keys(cibles)) if (nom.startsWith('surface_')) s[nom] = echecs.has(nom.slice('surface_'.length)) ? 1 : 0;
    return s;
  };
  const pourTirer = { ...p, decilesCadastreHa: decilesDeTirage(p, graineDeDepart) };
  return genererCale((graine) => genererBassin(pourTirer, graine), mesurerUnBassin, cibles, graineDeDepart, essaisMax);
}

// Une parcelle tirée grande est souvent coupée par la limite de sa propriété : les
// surfaces obtenues sortent plus petites que les surfaces tirées. On corrige donc les
// déciles du tirage, décile par décile, du rapport entre la cible et ce qui a été
// obtenu, jusqu'à retomber sur les déciles du cadastre réel (D-0229 C2). La cible ne
// change pas : seul le tirage est corrigé.
export function decilesDeTirage(p: ParametresDuGenerateur, graine: number): number[] {
  let tirage = [...p.decilesCadastreHa];
  for (let passe = 0; passe < PASSES_DE_CORRECTION; passe++) {
    const obtenus = deciles(surfacesDuBassin(genererBassin({ ...p, decilesCadastreHa: tirage }, graine)).parcellesCadastralesHa);
    tirage = tirage.map((d, k) => d * (p.decilesCadastreHa[k] / obtenus[k]));
    // Les déciles du tirage doivent rester croissants pour l'interpolation.
    for (let k = 1; k < tirage.length; k++) tirage[k] = Math.max(tirage[k], tirage[k - 1]);
  }
  return tirage;
}

// Côté vers lequel descend chaque cellule, en degrés depuis le nord (D-0291) ; le haut de la
// carte est au nord.
function expositions(g: Grille): (number | null)[][] {
  const { largeur, hauteur, altitudesM } = g;
  const en = (x: number, y: number) => altitudesM[Math.min(hauteur - 1, Math.max(0, y)) * largeur + Math.min(largeur - 1, Math.max(0, x))];
  return Array.from({ length: hauteur }, (_, y) => Array.from({ length: largeur }, (_, x) => {
    const [versLEst, versLeSud] = [en(x - 1, y) - en(x + 1, y), en(x, y - 1) - en(x, y + 1)];
    if (versLEst === 0 && versLeSud === 0) return null;
    return (Math.round((Math.atan2(versLEst, -versLeSud) * 180) / Math.PI) + 360) % 360;
  }));
}

function hydrographie({ grille: g, coursDEau, sources }: BassinGenere): PaquetDeBassin['hydrographie'] {
  const enMetres = ([x, y]: [number, number]): [number, number] => [Math.round(x * g.pasM), Math.round(y * g.pasM)];
  const biefs = coursDEau.biefs.filter((b) => b.points.length > 1).map((b, rang) => {
    const points = b.points.map(enMetres);
    const longueurM = Math.round(points.reduce((s, [x, y], k) => (k === 0 ? 0 : s + Math.hypot(x - points[k - 1][0], y - points[k - 1][1])), 0));
    return { id: `r-${rang}`, points, longueurM, cellules: b.points.map(([x, y]) => [Math.floor(x), Math.floor(y)]) };
  });
  const lacs = paquetsConnexes(g).filter((z) => z.type === 'eau');
  const raccorde = ({ coursDEauRaccordes }: { coursDEauRaccordes: string[] }) => coursDEauRaccordes.length > 0;
  return {
    coursDEau: biefs.map(({ id, points, longueurM }) => ({ id, points, longueurM })),
    plansDEau: lacs.map(({ cellules }, rang) => {
      const lac = new Set(cellules);
      // Un cours d'eau suit les côtés des cellules : il touche le lac par l'une ou l'autre rive.
      const touche = ([x, y]: number[]) => [y * g.largeur + x, y * g.largeur + x - 1, (y - 1) * g.largeur + x, (y - 1) * g.largeur + x - 1].some((i) => lac.has(i));
      return { id: `e-${rang}`, polygone: contour(g, cellules), coursDEauRaccordes: biefs.filter((b) => b.cellules.some(touche)).map((b) => b.id) };
      // Un vrai territoire a des étangs sans cours d'eau : ils restent dans le zonage seulement.
    }).filter((lac) => sources === undefined || raccorde(lac)),
  };
}

// Zonage : un polygone par paquet connexe d'une même occupation.
const zonesDessinees = (g: Grille) => paquetsConnexes(g).map(({ type, cellules }) => ({ type, polygone: contour(g, cellules) }));

function paquetsConnexes(g: Grille): { type: string; cellules: number[] }[] {
  const zones: { type: string; cellules: number[] }[] = [];
  const vue = new Array<boolean>(g.occupation.length).fill(false);
  for (let depart = 0; depart < g.occupation.length; depart++) {
    if (vue[depart]) continue;
    const occupation = g.occupation[depart];
    const paquet = [depart];
    vue[depart] = true;
    for (let t = 0; t < paquet.length; t++) {
      for (const v of voisines(g, paquet[t])) {
        if (!vue[v] && g.occupation[v] === occupation) {
          vue[v] = true;
          paquet.push(v);
        }
      }
    }
    if (occupation !== 'hors_bassin') zones.push({ type: occupation, cellules: paquet });
  }
  return zones;
}

function celluleDuMilieu({ foncier }: BassinGenere, unite: Unite): number {
  const { cellules } = foncier.parcelles[unite.parcelles[0]];
  return cellules[Math.floor(cellules.length / 2)];
}

// D-0192 : le bois d'une unité se débarde à la place de dépôt la plus proche. Distance de
// Manhattan, comme les liaisons du réseau ; à égalité, la première place créée.
function placeDeDepotDe(b: BassinGenere, unite: Unite, distanceAuBati: (lieu: { x: number; y: number }) => number): { placeDeDepot: string; distanceDebardageM: number; massif: number; distanceAuBatiM: number } {
  const { foncier, reseau } = b;
  const gc = foncier.grilleDuCadastre;
  const cellule = celluleDuMilieu(b, unite);
  const x = (cellule % gc.largeur) * gc.pasM;
  const y = Math.floor(cellule / gc.largeur) * gc.pasM;
  const places = new Set(reseau.placesDeDepot);
  let meilleure = { id: '', distance: Infinity, x: 0, y: 0 };
  for (const n of reseau.noeuds) {
    if (!places.has(n.id)) continue;
    const distance = Math.abs(n.x - x) + Math.abs(n.y - y);
    if (distance < meilleure.distance) meilleure = { id: n.id, distance, x: n.x, y: n.y };
  }
  return { placeDeDepot: meilleure.id, distanceDebardageM: meilleure.distance, massif: foncier.massif[celluleGrossiere(b.grille, b.grille.pasM / gc.pasM, cellule)], distanceAuBatiM: distanceAuBati(meilleure) };
}

// Nombre de cellules de chaque cellule à la plus proche des cellules de départ ; −1 s'il n'y en a pas.
function pasDepuis(departs: number[], { largeur, hauteur }: { largeur: number; hauteur: number }): Int32Array {
  const pas = new Int32Array(largeur * hauteur).fill(-1);
  let front = departs;
  for (let distance = 0; front.length > 0; distance++) {
    const suivant: number[] = [];
    for (const i of front) {
      if (pas[i] >= 0) continue;
      pas[i] = distance;
      const x = i % largeur;
      if (x > 0) suivant.push(i - 1);
      if (x < largeur - 1) suivant.push(i + 1);
      if (i >= largeur) suivant.push(i - largeur);
      if (i + largeur < pas.length) suivant.push(i + largeur);
    }
    front = suivant;
  }
  return pas;
}

// Distance de chaque lieu à la zone habitée la plus proche.
function distancesAuBati(g: Grille): (lieu: { x: number; y: number }) => number {
  const { largeur, hauteur, occupation, pasM } = g;
  const pas = pasDepuis(occupation.flatMap((o, i) => (o === 'urbain' ? [i] : [])), g);
  // Un bassin d'essai minuscule n'a pas toujours de zone habitée : tout y est loin.
  return ({ x, y }) => {
    const cellule = Math.min(hauteur - 1, Math.floor(y / pasM)) * largeur + Math.min(largeur - 1, Math.floor(x / pasM));
    return pas[cellule] < 0 ? largeur * pasM : pas[cellule] * pasM;
  };
}

// D-0330 P2, U-0170 : les carrefours d'une route publique qui touchent une zone d'activité ou
// agricole. Les nœuds des villes et des usines sont déjà pris.
function sitesDeDepot({ grille: g, reseau }: BassinGenere): { noeud: string; terrain: 'agricole' | 'zone_activite' }[] {
  const surLaRoute = new Set(reseau.troncons.filter((t) => t.sorte === 'route_publique').flatMap((t) => [t.de, t.a]));
  const occupes = new Set([...reseau.usines, ...reseau.villes]);
  const occupations = ({ x, y }: { x: number; y: number }) => {
    const [cx, cy] = [Math.floor(x / g.pasM), Math.floor(y / g.pasM)];
    return [[cx, cy], [cx - 1, cy], [cx, cy - 1], [cx - 1, cy - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < g.largeur && b < g.hauteur).map(([a, b]) => g.occupation[b * g.largeur + a]);
  };
  return reseau.noeuds.filter((n) => surLaRoute.has(n.id) && !occupes.has(n.id)).flatMap((n): { noeud: string; terrain: 'agricole' | 'zone_activite' }[] => {
    const autour = occupations(n);
    // Au contact d'une zone d'activité, le terrain se vend à son prix.
    if (autour.includes('activite')) return [{ noeud: n.id, terrain: 'zone_activite' }];
    return autour.includes('agricole') ? [{ noeud: n.id, terrain: 'agricole' }] : [];
  });
}

// Les cellules du cadastre que traverse une voie ; une route l'emporte sur une piste.
export function voiesParCellule({ foncier: { grilleDuCadastre: gc }, reseau }: BassinGenere): Voie[] {
  const voies = new Array<Voie>(gc.largeur * gc.hauteur).fill(null);
  for (const { sorte, points } of reseau.troncons) {
    const voie = sorte === 'piste' ? 'piste' : 'route';
    for (let k = 1; k < points.length; k++) {
      const [[x1, y1], [x2, y2]] = [points[k - 1], points[k]];
      const pas = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / (gc.pasM / 2)));
      for (let t = 0; t <= pas; t++) {
        const x = Math.floor((x1 + ((x2 - x1) * t) / pas) / gc.pasM);
        const y = Math.floor((y1 + ((y2 - y1) * t) / pas) / gc.pasM);
        const cellule = y * gc.largeur + x;
        if (x < 0 || y < 0 || x >= gc.largeur || y >= gc.hauteur || voies[cellule] === 'route') continue;
        voies[cellule] = voie;
      }
    }
  }
  return voies;
}

// Entre des groupes de parcelles : la longueur de chaque limite commune, en côtés de cellules, et la voie
// qui la longe.
export function limitesEntre({ foncier: { parcelles, grilleDuCadastre: gc } }: BassinGenere, groupes: number[][], voies: Voie[]): { autour: Map<number, Limite>[]; bordeUneRoute: boolean[] } {
  const groupeDe = new Int32Array(gc.largeur * gc.hauteur).fill(AUCUN);
  groupes.forEach((groupe, rang) => groupe.forEach((pa) => parcelles[pa].cellules.forEach((i) => (groupeDe[i] = rang))));
  const autour = groupes.map(() => new Map<number, Limite>());
  const bordeUneRoute = groupes.map(() => false);
  groupeDe.forEach((groupe, i) => {
    if (groupe !== AUCUN && voies[i] === 'route') bordeUneRoute[groupe] = true;
    for (const v of [i % gc.largeur === gc.largeur - 1 ? AUCUN : i + 1, i + gc.largeur]) {
      const autre = v === AUCUN ? AUCUN : (groupeDe[v] ?? AUCUN);
      if (groupe === autre || (groupe === AUCUN && autre === AUCUN)) continue;
      const voie = [voies[i], voies[v]].includes('route') ? 'route' : (voies[i] ?? voies[v]);
      if (voie === 'route') for (const g of [groupe, autre]) if (g !== AUCUN) bordeUneRoute[g] = true;
      if (groupe === AUCUN || autre === AUCUN) continue;
      const limite = autour[groupe].get(autre) ?? { total: 0, route: 0, piste: 0 };
      limite.total++;
      if (voie !== null) limite[voie]++;
      autour[groupe].set(autre, limite);
      autour[autre].set(groupe, limite);
    }
  });
  return { autour, bordeUneRoute };
}

// Autour de chaque unité : celles qui la touchent, dans l'ordre des rangs, et la voie qui les
// sépare sur plus de la moitié de leur limite. Le feu s'arrête parfois à cette voie (D-0232 I2).
function alentoursDesUnites(b: BassinGenere): { voisines: number[]; separations: Voie[]; bordeUneRoute: boolean; distanceRouteM: number }[] {
  const { unites, grilleDuCadastre: gc } = b.foncier;
  const voies = voiesParCellule(b);
  const { autour, bordeUneRoute } = limitesEntre(b, unites.map((u) => u.parcelles), voies);
  // D-0332 P1 : du milieu de l'unité à la route la plus proche. Sans aucune route, tout est loin.
  const pasDUneRoute = pasDepuis([...voies.keys()].filter((i) => voies[i] === 'route'), gc);
  const distanceRouteM = (unite: Unite) => {
    const pas = pasDUneRoute[celluleDuMilieu(b, unite)];
    return (pas < 0 ? gc.largeur : pas) * gc.pasM;
  };
  return autour.map((limites, unite) => {
    const rangees = [...limites].sort(([a], [z]) => a - z);
    return { voisines: rangees.map(([autre]) => autre), separations: rangees.map(([, limite]) => separationDe(limite)), bordeUneRoute: bordeUneRoute[unite], distanceRouteM: distanceRouteM(unites[unite]) };
  });
}

// Le milieu des cellules d'une unité, en mètres entiers.
export function centreDe({ parcelles, grilleDuCadastre: gc }: Foncier, unite: Pick<Unite, 'parcelles'>): { x: number; y: number } {
  const cellules = unite.parcelles.flatMap((pa) => parcelles[pa].cellules);
  const moyenne = (coordonnee: (i: number) => number) => Math.round((cellules.reduce((s, i) => s + coordonnee(i) + 0.5, 0) / cellules.length) * gc.pasM);
  return { x: moyenne((i) => i % gc.largeur), y: moyenne((i) => Math.floor(i / gc.largeur)) };
}

// Paquet au format commun. Les polygones suivent les côtés des cellules, en mètres
// entiers ; le noyau ne lit que les surfaces et les couvertures (ARCHITECTURE §8.8).

export function paquetDuBassin(b: BassinGenere, departs?: EtatDeDepart[]): PaquetDeBassin {
  const { grille: g, foncier, reseau } = b;
  const gc = foncier.grilleDuCadastre;
  const altitudesM: number[][] = [];
  const alentours = alentoursDesUnites(b);
  const distanceAuBati = distancesAuBati(g);
  for (let y = 0; y < g.hauteur; y++) altitudesM.push(g.altitudesM.slice(y * g.largeur, (y + 1) * g.largeur));
  return {
    manifeste: {
      versionDuFormat: VERSION_DU_FORMAT,
      ...(b.sources === undefined ? { origine: 'generee', graine: b.graine } : { origine: 'extraite', sources: b.sources }),
      emprise: { xMin: 0, yMin: 0, xMax: g.largeur * g.pasM, yMax: g.hauteur * g.pasM },
    },
    relief: { pasM: g.pasM, altitudesM, expositionsDeg: expositions(g) },
    hydrographie: hydrographie(b),
    zonage: zonesDessinees(g),
    reseau: {
      noeuds: reseau.noeuds.map((n) => ({ id: n.id, x: n.x, y: n.y })),
      troncons: reseau.troncons.map((t) => ({ de: t.de, a: t.a, type: t.sorte, longueurM: t.longueurM, tonnageMax: null, barriereDeDegel: false })),
      placesDeDepot: reseau.placesDeDepot,
      usines: reseau.usines,
      sitesDeDepot: sitesDeDepot(b),
    },
    cadastre: foncier.parcelles.map((pa) => ({
      id: `p-${pa.id}`,
      section: `m-${foncier.massif[celluleGrossiere(g, g.pasM / gc.pasM, pa.cellules[0])]}`,
      surfaceM2: pa.cellules.length * surfaceCelluleM2(gc),
      polygone: contour(gc, pa.cellules),
      propriete: `pr-${pa.propriete}`,
    })),
    unites: foncier.unites.map((u) => ({
      id: `u-${u.id}`,
      parcelles: u.parcelles.map((pa) => ({ parcelle: `p-${pa}`, surfaceM2: foncier.parcelles[pa].cellules.length * surfaceCelluleM2(gc) })),
      type: u.type,
      propriete: `pr-${u.propriete}`,
      ...placeDeDepotDe(b, u, distanceAuBati),
      relief: u.relief,
      ...alentours[u.id],
      centre: centreDe(foncier, u),
      ...(departs === undefined ? {} : { depart: departs[u.id] }),
    })),
    acteurs: foncier.proprietes.map((pr) => ({ id: `pr-${pr.id}`, nom: pr.archetype === null ? pr.statut : `${pr.statut} ${pr.archetype}`, ...(pr.archetype === null ? { statut: pr.statut === 'domaniale' ? 'domaniale' : 'communale' } : { archetype: pr.archetype }) })),
  };
}
