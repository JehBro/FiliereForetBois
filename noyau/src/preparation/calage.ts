// Calage du générateur de bassin, banc B5 (D-0190, D-0197).
//
// On mesure un bassin en proportions et à l'hectare, jamais en volumes absolus (D-0187),
// on compare aux cibles C1 à C9 (fourchettes de tolérance : PARAMÈTRES), et un bassin
// hors tolérance est rejeté et régénéré avec une autre graine (D-0197 C9).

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

export interface Essai<B> {
  bassin: B;
  graine: number;
  graines: number[];
}

const STATUTS: StatutForet[] = ['domaniale', 'communale', 'privee_psg', 'privee_sans_psg'];
const RELIEFS: Relief[] = ['plaine', 'colline', 'montagne'];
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
  for (let essai = 0; essai < essaisMax; essai++) {
    const graine = graineDeDepart + essai;
    graines.push(graine);
    const bassin = generer(graine);
    if (horsTolerance(mesurerUnBassin(bassin), cibles).length === 0) return { bassin, graine, graines };
  }
  throw new Error(`calage échoué : aucun bassin dans les tolérances en ${essaisMax} essais (D-0197 C9)`);
}
