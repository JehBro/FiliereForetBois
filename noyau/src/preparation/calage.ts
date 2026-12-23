// Calage du générateur de bassin, banc B5 (D-0190, D-0197).
//
// On mesure un bassin en proportions et à l'hectare, jamais en volumes absolus (D-0187),
// on compare aux cibles C1 à C9 (fourchettes de tolérance : PARAMÈTRES), et un bassin
// hors tolérance est rejeté et régénéré avec une autre graine (D-0197 C9).

import { exponentielle, logarithme } from '../calcul/fonctions';
import { lireListe, lireNombre, lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';
import type { Relief, Troncon } from '../geographie/reseau';

export type StatutForet = 'domaniale' | 'communale' | 'privee_psg' | 'privee_sans_psg';
export type SorteDeZone = 'foret' | 'agricole' | 'urbain' | 'activite' | 'protege' | 'eau';

export interface Zone {
  sorte: SorteDeZone;
  surfaceHa: number;
  relief: Relief;
  statut?: StatutForet;
}

export type Statistiques = Record<string, number>;

export interface Fourchette {
  min: number;
  max: number;
}

// Repères dont dépendent les fourchettes (D-0197 C1, C3, C7).
export interface ReperesB5 {
  partForet: number;
  proprietes: Record<StatutForet, number>;
  partsDesTypes: Record<string, number>;
}

export type Archetype = 'A1' | 'A2' | 'A3' | 'A4';

export interface SurfacesDuBassin {
  parcellesCadastralesHa: number[];
  unitesHa: number[];
  proprietesParArchetype: Record<Archetype, number[]>;
  parcellesAmenagementPubliquesHa: number[];
}

// D-0219 G8 : toutes les tolérances du banc B5 sont des PARAMÈTRES, lus dans le fichier.
export interface ParametresB5 {
  // G1 : écart permis sur les parts du territoire et de la propriété, en part (3 points = 0,03).
  ecartPartsPoints: number;
  // G3 : écart permis sur la part de chaque type de peuplement.
  ecartTypesPoints: number;
  // G2 : fourchettes de desserte, par relief, et de surface de forêt par place de dépôt.
  routesForestieresMHa: Partial<Record<Relief, Fourchette>>;
  haDeForetParPlaceDeDepot: Fourchette;
  // D-0240 B8 (remplace la médiane fixe de G4) : écart relatif permis sur chaque décile.
  toleranceDecilesCadastre: number;
  // G5, avec les bornes d'archétypes de D-0188 S3.
  uniteHa: Fourchette;
  bornesArchetypes: { A1: Fourchette; A2: Fourchette };
  moyenneA3A4Ha: number;
  medianeAmenagementPublicHa: number;
  ecartRelatifSurfaces: number;
}

export interface Essai<B> {
  bassin: B;
  graine: number;
  graines: number[];
}

const STATUTS: StatutForet[] = ['domaniale', 'communale', 'privee_psg', 'privee_sans_psg'];
const STATUTS_CIBLES: StatutForet[] = ['domaniale', 'communale'];
const RELIEFS: Relief[] = ['plaine', 'colline', 'montagne'];
const POINTS_PAR_UNITE = 100; // constante : un point de pourcentage
const METRES_PAR_KM = 1000; // constante : définition du kilomètre

// Noms stables : part_foret, propriete_<statut>, routes_forestieres_m_ha_<relief>,
// pistes_m_ha_<relief>, ha_de_foret_par_place_de_depot. La desserte se rapporte à la
// forêt du même relief ; les routes publiques n'en font pas partie.
export function mesurer(zones: Zone[], troncons: Troncon[], placesDeDepot: number): Statistiques {
  const surface = (filtre: (z: Zone) => boolean) => zones.filter(filtre).reduce((total, z) => total + z.surfaceHa, 0);
  const longueurM = (filtre: (t: Troncon) => boolean) =>
    troncons.filter(filtre).reduce((total, t) => total + t.longueurKm * METRES_PAR_KM, 0);
  const territoire = surface(() => true);
  const foret = surface((z) => z.sorte === 'foret');
  const statistiques: Statistiques = {};
  if (territoire > 0) statistiques.part_foret = foret / territoire;
  if (foret > 0) {
    for (const statut of STATUTS) {
      statistiques[`propriete_${statut}`] = surface((z) => z.sorte === 'foret' && z.statut === statut) / foret;
    }
  }
  for (const relief of RELIEFS) {
    const foretDuRelief = surface((z) => z.sorte === 'foret' && z.relief === relief);
    if (foretDuRelief === 0) continue;
    statistiques[`routes_forestieres_m_ha_${relief}`] =
      longueurM((t) => t.sorte === 'route_forestiere' && t.relief === relief) / foretDuRelief;
    statistiques[`pistes_m_ha_${relief}`] = longueurM((t) => t.sorte === 'piste' && t.relief === relief) / foretDuRelief;
  }
  if (placesDeDepot > 0) statistiques.ha_de_foret_par_place_de_depot = foret / placesDeDepot;
  return statistiques;
}

// D-0219 G1 à G3 : fourchettes nommées comme les statistiques mesurées.
export function fourchettesB5(reperes: ReperesB5, p: ParametresB5): Record<string, Fourchette> {
  const autour = (cible: number, ecart: number): Fourchette => ({ min: cible - ecart, max: cible + ecart });
  const fourchettes: Record<string, Fourchette> = { part_foret: autour(reperes.partForet, p.ecartPartsPoints) };
  // D-0279 point 5 : la forêt soumise à PSG et la taille des propriétés privées sont
  // mesurées, pas imposées ; elles découlent des archétypes.
  for (const statut of STATUTS_CIBLES) fourchettes[`propriete_${statut}`] = autour(reperes.proprietes[statut], p.ecartPartsPoints);
  for (const relief of RELIEFS) {
    const f = p.routesForestieresMHa[relief];
    if (f !== undefined) fourchettes[`routes_forestieres_m_ha_${relief}`] = { ...f };
  }
  fourchettes.ha_de_foret_par_place_de_depot = { ...p.haDeForetParPlaceDeDepot };
  for (const [type, part] of Object.entries(reperes.partsDesTypes)) fourchettes[`type_${type}`] = autour(part, p.ecartTypesPoints);
  return fourchettes;
}

// Les neuf déciles du cadastre réel des régions du bassin (D-0229 C2, D-0240 B8).
export interface ReperesDuCadastre {
  decilesHa: number[];
}

const NOMBRE_DE_TRANCHES = 10; // constante : définition des déciles

// Les neuf déciles d'une liste, par interpolation linéaire entre les valeurs triées :
// la même méthode sert au cadastre réel et au cadastre généré.
export function deciles(surfacesHa: number[]): number[] {
  if (surfacesHa.length === 0) throw new RangeError('déciles d\'une liste vide');
  const triees = [...surfacesHa].sort((a, b) => a - b);
  const resultat: number[] = [];
  for (let k = 1; k < NOMBRE_DE_TRANCHES; k++) {
    const position = ((triees.length - 1) * k) / NOMBRE_DE_TRANCHES;
    const bas = Math.floor(position);
    const haut = Math.min(bas + 1, triees.length - 1);
    resultat.push(triees[bas] + (position - bas) * (triees[haut] - triees[bas]));
  }
  return resultat;
}

// D-0240 B8 : chaque décile généré reste à ±tolerance_deciles_cadastre du décile réel.
function decilesCales(parcellesHa: number[], reel: ReperesDuCadastre, tolerance: number): boolean {
  if (parcellesHa.length === 0) return false;
  const generes = deciles(parcellesHa);
  if (reel.decilesHa.length !== generes.length) throw new RangeError('le cadastre réel doit donner neuf déciles');
  return generes.every((d, i) => Math.abs(d - reel.decilesHa[i]) <= tolerance * reel.decilesHa[i]);
}

// D-0219 G5, D-0240 B8 : contrôles des surfaces d'un bassin préparé. Une liste vide
// passe un contrôle de bornes ; une médiane, une moyenne ou des déciles sur une liste vide échouent.
export function surfacesHorsTolerance(s: SurfacesDuBassin, cadastreReel: ReperesDuCadastre, p: ParametresB5): string[] {
  const dans = (v: number, f: Fourchette) => v >= f.min && v <= f.max;
  const toutesDans = (valeurs: number[], f: Fourchette) => valeurs.every((v) => dans(v, f));
  const aPlusOuMoins = (cible: number): Fourchette => ({
    min: cible * (1 - p.ecartRelatifSurfaces),
    max: cible * (1 + p.ecartRelatifSurfaces),
  });
  const a3a4 = [...s.proprietesParArchetype.A3, ...s.proprietesParArchetype.A4];
  const controles: [string, boolean][] = [
    ['parcelles_cadastrales_deciles', decilesCales(s.parcellesCadastralesHa, cadastreReel, p.toleranceDecilesCadastre)],
    ['unites_bornes', toutesDans(s.unitesHa, p.uniteHa)],
    ['unites_mediane_sous_moyenne', s.unitesHa.length > 0 && mediane(s.unitesHa) < moyenne(s.unitesHa)],
    ['A1_bornes', toutesDans(s.proprietesParArchetype.A1, p.bornesArchetypes.A1)],
    ['A2_bornes', toutesDans(s.proprietesParArchetype.A2, p.bornesArchetypes.A2)],
    ['A3_A4_moyenne', a3a4.length > 0 && dans(moyenne(a3a4), aPlusOuMoins(p.moyenneA3A4Ha))],
    [
      'amenagement_public_mediane',
      s.parcellesAmenagementPubliquesHa.length > 0 &&
        dans(mediane(s.parcellesAmenagementPubliquesHa), aPlusOuMoins(p.medianeAmenagementPublicHa)),
    ],
  ];
  return controles.filter(([, passe]) => !passe).map(([nom]) => nom);
}

function mediane(valeurs: number[]): number {
  const triees = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(triees.length / 2); // constante : moitié de la liste
  return triees.length % 2 === 1 ? triees[milieu] : (triees[milieu - 1] + triees[milieu]) / 2; // constante : moyenne des deux valeurs du milieu
}

function moyenne(valeurs: number[]): number {
  return valeurs.reduce((a, b) => a + b, 0) / valeurs.length;
}

export function horsTolerance(statistiques: Statistiques, cibles: Record<string, Fourchette>): string[] {
  return Object.entries(cibles)
    .filter(([nom, f]) => {
      const valeur = statistiques[nom];
      return valeur === undefined || valeur < f.min || valeur > f.max;
    })
    .map(([nom]) => nom);
}

// Les graines essayées se suivent à partir de la graine de départ : le résultat ne
// dépend que d'elle (D-0136, D-0137). Sans bon bassin, le banc échoue.
export function genererCale<B>(
  generer: (graine: number) => B,
  mesurerUnBassin: (bassin: B) => Statistiques,
  cibles: Record<string, Fourchette>,
  graineDeDepart: number,
  essaisMax: number,
): Essai<B> {
  const graines: number[] = [];
  const manquees = new Set<string>();
  for (let essai = 0; essai < essaisMax; essai++) {
    const graine = graineDeDepart + essai;
    graines.push(graine);
    const bassin = generer(graine);
    const horsCible = horsTolerance(mesurerUnBassin(bassin), cibles);
    if (horsCible.length === 0) return { bassin, graine, graines };
    for (const nom of horsCible) manquees.add(nom);
  }
  // D-0219 G6 : on ne garde jamais un mauvais bassin ; le rapport nomme les statistiques manquées.
  throw new Error(
    `calage échoué : aucun bassin dans les tolérances en ${essaisMax} essais (D-0197 C9, D-0219 G6) ; manquées : ${[...manquees].join(', ')}`,
  );
}

// D-0279 point 6 : beaucoup de très petites propriétés, peu de grandes. La loi exacte
// n'est pas fixée ; on prend la plus simple loi décroissante sur une fourchette, uniforme
// sur le logarithme : autant de propriétés de 4 à 8 ha que de 8 à 16 ha.
export function tirerSurfaceDePropriete(minHa: number, maxHa: number, tirage: number): number {
  if (!(minHa > 0 && maxHa >= minHa)) throw new RangeError(`fourchette de surface refusée : ${minHa} à ${maxHa} ha`);
  if (!(tirage >= 0 && tirage < 1)) throw new RangeError(`tirage refusé : ${tirage}`);
  const surface = minHa * exponentielle(tirage * logarithme(maxHa / minHa));
  return Math.min(maxHa, Math.max(minHa, surface));
}

// D-0280 : autant de scieries à l'hectare de forêt que dans la région.
export function scieriesBotsDuBassin(entreprisesDeLaRegion: number, surfaceForestiereRegionHa: number, surfaceForestiereBassinHa: number): number {
  if (!(surfaceForestiereRegionHa > 0)) throw new RangeError(`surface forestière de la région refusée : ${surfaceForestiereRegionHa}`);
  return Math.round((entreprisesDeLaRegion * surfaceForestiereBassinHa) / surfaceForestiereRegionHa);
}

// D-0278, D-0279 : les régions que le joueur peut choisir, un bassin par région.
export function regionsJouables(parametres: Parametres): string[] {
  return [...(lireValeur(parametres, 'regions_jouables') as string[])];
}

// D-0188 S3 : bornes de surface d'une unité A1 et d'une propriété A2, en ha. Le fichier
// de paramètres ne les nomme pas ; l'appelant les donne.
export type BornesDArchetypes = ParametresB5['bornesArchetypes'];

// D-0279 point 4 : tolérances du banc B5 lues dans le fichier de paramètres.
export function tolerancesDepuis(parametres: Parametres, bornesArchetypes: BornesDArchetypes): ParametresB5 {
  const t = lireTable(parametres, 'tolerances_b5');
  const lire = (cle: string) => valeurDeLaTable(t, cle, 'tolerances_b5');
  const desserte = lireValeur(parametres, 'densite_desserte_m_ha') as Record<Relief, { routes: [number, number] }>;
  // Calcul en centièmes, pour tomber juste sur les bornes décidées (50 ha + 10 % = 55 ha).
  const elargissement = lire('desserte_elargissement') * POINTS_PAR_UNITE;
  const elargir = ([min, max]: number[]): Fourchette => ({
    min: (min * (POINTS_PAR_UNITE - elargissement)) / POINTS_PAR_UNITE,
    max: (max * (POINTS_PAR_UNITE + elargissement)) / POINTS_PAR_UNITE,
  });
  if (lire('ecart_moyenne_a3_a4') !== lire('ecart_mediane_public')) {
    throw new Error('paramètre « tolerances_b5 » : le banc attend le même écart pour A3-A4 et pour la forêt publique');
  }
  return {
    ecartPartsPoints: lire('parts_points') / POINTS_PAR_UNITE,
    ecartTypesPoints: lire('types_points') / POINTS_PAR_UNITE,
    routesForestieresMHa: {
      plaine: elargir(desserte.plaine.routes),
      colline: elargir(desserte.colline.routes),
      montagne: elargir(desserte.montagne.routes),
    },
    haDeForetParPlaceDeDepot: elargir(lireListe(parametres, 'surface_par_place_depot_ha')),
    toleranceDecilesCadastre: lireNombre(parametres, 'tolerance_deciles_cadastre'),
    uniteHa: { min: lire('unite_min_ha'), max: lire('unite_max_ha') },
    bornesArchetypes,
    moyenneA3A4Ha: lire('moyenne_a3_a4_ha'),
    medianeAmenagementPublicHa: lire('mediane_amenagement_public_ha'),
    ecartRelatifSurfaces: lire('ecart_moyenne_a3_a4'),
  };
}
