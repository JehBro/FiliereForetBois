// Ce que le générateur reçoit. Les valeurs viennent du fichier de paramètres du jeu
// et des décisions ; celles qui manquent au registre (remontée R-15) n'ont pas de
// valeur par défaut : le générateur refuse de tourner sans elles.

import type { Occupation, Relief } from './grille';

export type StatutForet = 'domaniale' | 'communale' | 'privee_psg' | 'privee_sans_psg';
export type Archetype = 'A1' | 'A2' | 'A3' | 'A4';

export interface Fourchette {
  min: number;
  max: number;
}

export interface ParametresDuGenerateur {
  // R-15 point 1 : taille du territoire, en cellules de pasM mètres.
  largeurCellules: number;
  hauteurCellules: number;
  pasM: number;
  // R-15 point 2 (D-0197 C4) : part de chaque relief dans le territoire.
  partsDuRelief: Record<Relief, number>;
  // D-0197 C1, C2 et R-15 point 3 : part de chaque occupation dans le territoire.
  partsDesOccupations: Record<Occupation, number>;
  // D-0197 C7 : la forêt se place d'abord en relief marqué ; poids de chaque relief.
  attraitDeLaForetSelonLeRelief: Record<Relief, number>;
  // D-0197 C3 : part de chaque statut dans la surface forestière.
  partsDesStatuts: Record<StatutForet, number>;
  // D-0080 : part de chaque archétype dans la surface privée ; D-0188 S3 : bornes de surface.
  partsDesArchetypes: Record<Archetype, number>;
  surfaceDesProprietesHa: Record<Archetype, Fourchette>;
  // D-0188 S4 : parcelles d'aménagement en forêt publique (environ 23 ha).
  surfaceAmenagementPublicHa: Fourchette;
  // D-0198 K5.
  seuilPsgHa: number;
  // D-0229 C2 et R-15 point 5 : déciles des surfaces des parcelles cadastrales réelles, en ha.
  decilesCadastreHa: number[];
  // D-0188 S2, D-0191 : bornes de surface d'une unité de gestion.
  surfaceUniteHa: Fourchette;
  // D-0197 C5 : desserte forestière en m par ha de forêt, et forêt par place de dépôt.
  routesForestieresMHa: Record<Relief, number>;
  pistesMHa: Record<Relief, number>;
  haDeForetParPlaceDeDepot: number;
  // D-0197 C7 : part de chaque type de peuplement, selon le relief (lois tirées des placettes IGN).
  partsDesTypesSelonLeRelief: Record<Relief, Record<string, number>>;
  // R-15 point 7 : villes et usines.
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
  if (!Number.isSafeInteger(p.pasM) || p.pasM <= 0) throw new RangeError('pas de la grille refusé');
  verifierParts('parts du relief', p.partsDuRelief);
  verifierParts('parts des occupations', p.partsDesOccupations);
  verifierParts('parts des statuts', p.partsDesStatuts);
  verifierParts('parts des archétypes', p.partsDesArchetypes);
  for (const [relief, parts] of Object.entries(p.partsDesTypesSelonLeRelief)) verifierParts(`types en ${relief}`, parts);
  if (p.decilesCadastreHa.length !== 9) throw new RangeError('le cadastre de référence doit donner neuf déciles');
}
