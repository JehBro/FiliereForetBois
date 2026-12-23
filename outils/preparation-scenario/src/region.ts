// Réglages du générateur pour une région (D-0278 à D-0281) : ce que dit le fichier de
// paramètres du jeu, plus les types de peuplement comptés sur les placettes de l'IGN.

import { tolerancesDepuis, type ReperesB5 } from '../../../noyau/src/preparation/calage';
import { creerFormesDuBassin } from '../../../noyau/src/preparation/formes';
import { lireListe, lireNombre, lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../../../noyau/src/parametres';
import { M2_PAR_HA, type Relief } from './grille';
import type { TolerancesDuBassin } from './generateur';
import type { Fourchette, ParametresDuGenerateur } from './parametres';

// Choix techniques, sans effet sur les règles : grilles et taille des reliefs.
export interface ReglagesTechniques {
  pasM: number;
  pasCadastreM: number;
  mailleReliefM: number;
}

// Mesures du vrai cadastre et du masque forestier (extraire-cadastre-ign.py, D-0281 point 3).
export interface CadastreIgn {
  regions: Record<string, { decilesHa: number[]; moyenneHa: number; massifs: { nombrePour1000Ha: number; partDeSurfaceSousHa: Record<string, number> } }>;
}

export interface TypesIgn {
  regions: Record<string, Record<Relief, Record<string, number>>>;
}

export interface ReglagesDeLaRegion {
  generateur: ParametresDuGenerateur;
  reperes: ReperesB5;
  tolerances: TolerancesDuBassin;
}

const RELIEFS: Relief[] = ['plaine', 'colline', 'montagne'];

// D-0281 point 3 : réglage du bruit de forêt qui redonne le mieux les massifs réels de la
// région (nombre pour 1 000 ha et part de la surface en massifs de moins de 5, 25, 100,
// 1 000 et 10 000 ha, donnees/cadastre-massifs-ign.json). Trouvé en essayant des mailles
// de 6 400 à 25 600 m et des persistances de 0,4 à 0,8, à 100 000 ha de forêt.
const BRUIT_DE_FORET: Record<string, { mailleM: number; persistance: number }> = {
  bourgogne_franche_comte: { mailleM: 12_800, persistance: 0.8 },
  grand_est: { mailleM: 12_800, persistance: 0.85 },
  nouvelle_aquitaine: { mailleM: 12_800, persistance: 0.8 },
  auvergne_rhone_alpes: { mailleM: 25_600, persistance: 0.8 },
  occitanie: { mailleM: 25_600, persistance: 0.8 },
  centre_val_de_loire: { mailleM: 6400, persistance: 0.8 },
};

// D-0188 S3, D-0080.
const SURFACE_A1_HA: Fourchette = { min: 0.5, max: 4 };
const SURFACE_A2_HA: Fourchette = { min: 4, max: 25 };
const SURFACE_MIN_A3_A4_HA = 25;
// D-0188 S4 : « autour de 23 ha » ; écart de tirage de 5 ha de part et d'autre, sans
// effet sur la médiane.
const ECART_AMENAGEMENT_HA = 5;

function milieu([min, max]: number[]): number {
  return (min + max) / 2;
}

function parts(comptes: Record<string, number>): Record<string, number> {
  const total = Object.values(comptes).reduce((s, n) => s + n, 0);
  if (total === 0) throw new RangeError('aucune placette pour ce relief');
  return Object.fromEntries(Object.entries(comptes).map(([cle, n]) => [cle, n / total]));
}

// D-0188 S3 donne la moyenne de A3 et A4 et D-0080 leur minimum. Avec la loi décroissante
// de D-0279 (uniforme sur le logarithme), la moyenne vaut (max − min) / ln(max / min) :
// le maximum s'en déduit, par dichotomie.
export function maximumPourLaMoyenne(minHa: number, moyenneHa: number): number {
  if (!(moyenneHa > minHa)) throw new RangeError(`moyenne ${moyenneHa} ha sous le minimum ${minHa} ha`);
  const moyenne = (max: number) => (max - minHa) / Math.log(max / minHa);
  let bas = moyenneHa;
  let haut = 2 * moyenneHa;
  while (moyenne(haut) < moyenneHa) haut *= 2;
  for (let k = 0; k < 60; k++) {
    const m = (bas + haut) / 2;
    if (moyenne(m) < moyenneHa) bas = m;
    else haut = m;
  }
  return Math.round(haut);
}

function valeurDeLaRegion<T>(parametres: Parametres, nom: string, region: string): T {
  const valeur = (lireValeur(parametres, nom) as Record<string, T>)[region];
  if (valeur === undefined) throw new Error(`paramètre « ${nom} » : pas de valeur pour la région « ${region} »`);
  return valeur;
}

export function reglagesDeLaRegion(
  parametres: Parametres,
  typesIgn: TypesIgn,
  cadastreIgn: CadastreIgn,
  region: string,
  techniques: ReglagesTechniques,
  surfaceForestiereHa: number = lireNombre(parametres, 'surface_forestiere_bassin_ha'),
): ReglagesDeLaRegion {
  const boisement = valeurDeLaRegion<number>(parametres, 'taux_boisement_region', region);
  const territoireHa = surfaceForestiereHa / boisement; // D-0280
  const cote = Math.round(Math.sqrt((territoireHa * M2_PAR_HA) / (techniques.pasM * techniques.pasM)));

  const cultures = valeurDeLaRegion<Record<string, number>>(parametres, 'occupation_agricole_region', region);
  const agricole = Object.values(cultures).reduce((s, x) => s + x, 0);
  const reste = 1 - boisement - agricole;
  const partsDuReste = lireTable(parametres, 'repartition_reste_territoire');
  const duReste = (cle: string) => reste * valeurDeLaTable(partsDuReste, cle, 'repartition_reste_territoire');

  const placettes = typesIgn.regions[region];
  if (placettes === undefined) throw new Error(`types IGN : pas de région « ${region} »`);
  const tousReliefs: Record<string, number> = {};
  for (const r of RELIEFS) for (const [type, n] of Object.entries(placettes[r])) tousReliefs[type] = (tousReliefs[type] ?? 0) + n;

  const cadastre = cadastreIgn.regions[region];
  if (cadastre === undefined) throw new Error(`cadastre IGN : pas de région « ${region} »`);
  const bruit = BRUIT_DE_FORET[region];
  if (bruit === undefined) throw new Error(`massifs non calés pour la région « ${region} »`);
  const publique = lireTable(parametres, 'part_propriete_foret');
  const desserte = lireValeur(parametres, 'densite_desserte_m_ha') as Record<Relief, { routes: number[]; pistes: number[] }>;
  const formes = creerFormesDuBassin(parametres);
  const { cible, tolerance } = formes.densiteVisee;
  const tolerances = {
    ...tolerancesDepuis(parametres, { A1: SURFACE_A1_HA, A2: SURFACE_A2_HA }),
    coursDEauKmParKm2: { min: cible * (1 - tolerance), max: cible * (1 + tolerance) },
  };
  const grandes = { min: SURFACE_MIN_A3_A4_HA, max: maximumPourLaMoyenne(SURFACE_MIN_A3_A4_HA, tolerances.moyenneA3A4Ha) };
  const acheteurs = Object.values(lireTable(parametres, 'autres_acheteurs_par_bassin')).reduce((s, n) => s + n, 0);
  const mediane = tolerances.medianeAmenagementPublicHa;

  const partsPubliques = { domaniale: publique.domaniale, communale: publique.communale };
  return {
    generateur: {
      largeurCellules: cote,
      hauteurCellules: cote,
      pasM: techniques.pasM,
      pasCadastreM: techniques.pasCadastreM,
      mailleReliefM: techniques.mailleReliefM,
      coursDEauKmParKm2: cible,
      surfaceDIlotHa: formes.tirerSurfaceDIlot,
      altitudeLimiteForetM: lireTable(parametres, 'altitude_limite_foret_m')[region] ?? Infinity,
      bruitDeForet: bruit,
      partsDuRelief: valeurDeLaRegion<Record<Relief, number>>(parametres, 'relief_region', region),
      partsDesOccupations: {
        foret: boisement,
        agricole,
        urbain: duReste('villes'), // D-0283 point 2
        activite: duReste('zones_activite'),
        eau: duReste('eau'),
        lande: duReste('landes'),
      },
      // Les parts de relief de D-0281 sont celles de la forêt, appliquées à tout le
      // bassin : la forêt n'est donc pas attirée par un relief plutôt qu'un autre.
      attraitDeLaForetSelonLeRelief: { plaine: 0, colline: 0, montagne: 0 },
      partsPubliques,
      partsDesArchetypes: lireTable(parametres, 'repartition_archetypes') as ParametresDuGenerateur['partsDesArchetypes'],
      surfaceDesProprietesHa: { A1: SURFACE_A1_HA, A2: SURFACE_A2_HA, A3: grandes, A4: grandes },
      surfaceAmenagementPublicHa: { min: mediane - ECART_AMENAGEMENT_HA, max: mediane + ECART_AMENAGEMENT_HA },
      seuilPsgHa: lireNombre(parametres, 'seuil_psg_ha'),
      decilesCadastreHa: cadastre.decilesHa,
      moyenneCadastreHa: cadastre.moyenneHa,
      surfaceUniteHa: tolerances.uniteHa,
      // D-0197 C5, corrigée par D-0283 points 3 à 5.
      routesForestieresMHa: { plaine: milieu(desserte.plaine.routes), colline: milieu(desserte.colline.routes), montagne: milieu(desserte.montagne.routes) },
      pistesMHa: { plaine: milieu(desserte.plaine.pistes), colline: milieu(desserte.colline.pistes), montagne: milieu(desserte.montagne.pistes) },
      haDeForetParPlaceDeDepot: milieu(lireListe(parametres, 'surface_par_place_depot_ha')),
      partsDesTypesSelonLeRelief: { plaine: parts(placettes.plaine), colline: parts(placettes.colline), montagne: parts(placettes.montagne) },
      nombreDeVilles: Math.max(1, Math.round(territoireHa / lireNombre(parametres, 'territoire_par_ville_ha'))),
      nombreDUsines: valeurDeLaRegion<number>(parametres, 'scieries_bots_par_bassin', region) + acheteurs,
    },
    reperes: {
      partForet: boisement,
      // Le partage avec ou sans PSG n'est qu'une mesure (D-0279 point 5) : aucune cible ne le lit.
      proprietes: { ...partsPubliques, privee_psg: 0, privee_sans_psg: 0 },
      partsDesTypes: parts(tousReliefs),
    },
    tolerances,
  };
}
