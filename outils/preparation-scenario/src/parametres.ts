// Ce que le générateur reçoit. Les valeurs viennent du fichier de paramètres du jeu
// et des décisions (region.ts les rassemble pour chaque région, D-0278).

import type { Occupation, Relief } from './grille';

export type StatutForet = 'domaniale' | 'communale' | 'privee_psg' | 'privee_sans_psg';
export type Archetype = 'A1' | 'A2' | 'A3' | 'A4';

export interface Fourchette {
  min: number;
  max: number;
}

export interface ParametresDuGenerateur {
  // D-0280 : taille du territoire, en cellules de pasM mètres.
  largeurCellules: number;
  hauteurCellules: number;
  pasM: number;
  // Le cadastre est découpé sur une grille plus fine : les vraies parcelles en forêt
  // descendent à moins de 200 m². Doit diviser pasM.
  pasCadastreM: number;
  // D-0281 point 1 (D-0197 C4) : part de chaque relief dans le territoire.
  partsDuRelief: Record<Relief, number>;
  // D-0280, D-0281 point 2 : part de chaque occupation dans le territoire.
  partsDesOccupations: Record<Occupation, number>;
  // D-0296 : longueur de cours d'eau, et surface de forêt d'un îlot selon un tirage de [0, 1[.
  coursDEauKmParKm2: number;
  surfaceDIlotHa: (tirage: number) => number;
  // D-0301 point 6 ; infinie dans les régions sans haute montagne.
  altitudeLimiteForetM: number;
  // Taille des pays de plaine, de colline et de montagne : plus grande maille du bruit, en m.
  mailleReliefM: number;
  // Taille des massifs (D-0197 C6, D-0281 point 3, calée sur le masque forestier réel) :
  // plus grande maille du bruit en m, et poids de chaque échelle par rapport à la
  // précédente. Un poids fort donne beaucoup de petits bois autour des grands massifs.
  bruitDeForet: { mailleM: number; persistance: number };
  // D-0197 C7 : la forêt se place d'abord en relief marqué ; poids de chaque relief.
  attraitDeLaForetSelonLeRelief: Record<Relief, number>;
  // D-0197 C3 : part de la forêt publique ; le reste est privé, et le PSG en découle (D-0279 point 5).
  partsPubliques: Record<'domaniale' | 'communale', number>;
  // D-0080 : part de chaque archétype dans la surface privée ; D-0188 S3 : bornes de surface.
  partsDesArchetypes: Record<Archetype, number>;
  surfaceDesProprietesHa: Record<Archetype, Fourchette>;
  // D-0188 S4 : parcelles d'aménagement en forêt publique (environ 23 ha).
  surfaceAmenagementPublicHa: Fourchette;
  // D-0198 K5.
  seuilPsgHa: number;
  // D-0229 C2, D-0281 point 3 : déciles des surfaces des parcelles cadastrales réelles, en ha.
  decilesCadastreHa: number[];
  // Surface moyenne de ces parcelles : elle fixe la queue au-delà du dernier décile.
  moyenneCadastreHa: number;
  // D-0188 S2, D-0191 : bornes de surface d'une unité de gestion.
  surfaceUniteHa: Fourchette;
  // D-0197 C5 : desserte forestière en m par ha de forêt, et forêt par place de dépôt.
  routesForestieresMHa: Record<Relief, number>;
  pistesMHa: Record<Relief, number>;
  haDeForetParPlaceDeDepot: number;
  // D-0197 C7 : part de chaque type de peuplement, selon le relief (lois tirées des placettes IGN).
  partsDesTypesSelonLeRelief: Record<Relief, Record<string, number>>;
  // D-0281 points 6 et 7 : usines du bassin ; nombre de villes : D-0283 point 1.
  nombreDeVilles: number;
  nombreDUsines: number;
}

const TOLERANCE_SOMME = 1e-9;

// Refuse des parts qui ne font pas 1 : une faute de fichier se voit tout de suite.
export function verifierParts(nom: string, parts: Record<string, number>): void {
  const somme = Object.values(parts).reduce((s, p) => s + p, 0);
  if (Math.abs(somme - 1) > TOLERANCE_SOMME) throw new RangeError(`${nom} : les parts font ${somme}, pas 1`);
  for (const [cle, p] of Object.entries(parts)) if (!(p >= 0)) throw new RangeError(`${nom} : part négative pour ${cle}`);
}

export function verifierParametres(p: ParametresDuGenerateur): void {
  if (!Number.isSafeInteger(p.largeurCellules) || !Number.isSafeInteger(p.hauteurCellules) || p.largeurCellules < 2 || p.hauteurCellules < 2) {
    throw new RangeError('taille du territoire refusée');
  }
  if (!Number.isSafeInteger(p.pasM / p.pasCadastreM)) throw new RangeError('la grille du cadastre doit diviser celle du territoire');
  if (!Number.isSafeInteger(p.pasM) || p.pasM <= 0) throw new RangeError('pas de la grille refusé');
  verifierParts('parts du relief', p.partsDuRelief);
  verifierParts('parts des occupations', p.partsDesOccupations);
  if (p.partsPubliques.domaniale + p.partsPubliques.communale > 1) throw new RangeError('forêt publique : les parts dépassent 1');
  verifierParts('parts des archétypes', p.partsDesArchetypes);
  for (const [relief, parts] of Object.entries(p.partsDesTypesSelonLeRelief)) verifierParts(`types en ${relief}`, parts);
  if (p.decilesCadastreHa.length !== 9) throw new RangeError('le cadastre de référence doit donner neuf déciles');
}
