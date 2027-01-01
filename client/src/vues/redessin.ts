// Réunir et découper ses forêts (U-0167, D-0198 K4, D-0384 P1) : textes et plan de découpe, sans dessin.

import { FORETS_PAR_TRANCHE, parcellesDeLaForet, trancheDe, type Cadastre, type ParcelleCadastrale, type ParcelleDuCadastre, type Redessin } from '../../../noyau/src/bassin/redessins';
import { deplierLesSuites, nombreHa } from './bassin';
import { nomDeLaParcelle } from './evenements';
import { contourAdouci } from './lissage';
import { nomDeLEssence, type VueDeParcelle } from './fiche-de-parcelle';

export const A_QUOI_SERT_UNE_REUNION = 'Deux forêts voisines du même type peuvent n’en faire qu’une. Son âge et son volume par hectare sont la moyenne des leurs. La plus grande garde son numéro.';
export const REUNION_A_COMPLETER = 'Cochez au moins une forêt voisine.';
export const COMMENT_SE_DECOUPE_UNE_FORET = 'Choisissez sur le plan les parcelles du cadastre à détacher. Elles formeront une nouvelle forêt, avec les mêmes arbres et les mêmes contrats. Chaque part doit rester d’un seul tenant.';
export const DECOUPE_A_COMPLETER = 'Choisissez au moins une parcelle, sans les prendre toutes.';
export const UNE_SEULE_PARCELLE = 'Cette forêt tient sur une seule parcelle du cadastre : elle ne se découpe pas.';

const M2_PAR_HA = 10_000;

export type VoisineAReunir = NonNullable<VueDeParcelle['redessin']>['voisines'][number];
export const nomDeLaVoisine = ({ unite, surfaceHa, essencePrincipale }: VoisineAReunir): string => `${nomDeLaParcelle(unite)}, ${nomDeLEssence(essencePrincipale).toLowerCase()}, ${nombreHa(surfaceHa)}`;

// Le cadastre est écrit par tranches ; une tranche déjà lue ne se redemande pas.
export function lecteurDuCadastre(lire: (tranche: number) => Promise<ParcelleDuCadastre[][]>): (forets: number[]) => Promise<Cadastre> {
  const lues = new Map<number, ParcelleDuCadastre[][]>();
  return async (forets) => {
    const manquantes = [...new Set(forets.map(trancheDe))].filter((tranche) => !lues.has(tranche));
    await Promise.all(manquantes.map(async (tranche) => lues.set(tranche, await lire(tranche))));
    return (foret) => lues.get(trancheDe(foret))![foret % FORETS_PAR_TRANCHE];
  };
}

export interface ParcelleDuPlan {
  parcelle: ParcelleCadastrale;
  surfaceHa: number;
  // Son contour adouci, comme sur la carte : un tracé SVG, en cellules depuis le coin du plan.
  trace: string;
}

export interface PlanDeDecoupe {
  largeur: number;
  hauteur: number;
  parcelles: ParcelleDuPlan[];
}

// La forêt vue de dessus, le nord en haut.
export function planDeDecoupe(cadastre: Cadastre, redessins: Redessin[], unite: number, largeurDeLaCarte: number): PlanDeDecoupe {
  const parcelles = parcellesDeLaForet(cadastre, redessins, unite).map((parcelle) => {
    const { surfaceM2, cellules } = cadastre(parcelle[0])[parcelle[1]];
    return { parcelle, surfaceHa: surfaceM2 / M2_PAR_HA, points: deplierLesSuites(cellules).map((c) => ({ x: c % largeurDeLaCarte, y: Math.floor(c / largeurDeLaCarte) })) };
  });
  const points = parcelles.flatMap((pa) => pa.points);
  const bornes = (axe: 'x' | 'y') => points.reduce(({ min, max }, p) => ({ min: Math.min(min, p[axe]), max: Math.max(max, p[axe]) }), { min: Infinity, max: -Infinity });
  const [enX, enY] = [bornes('x'), bornes('y')];
  const largeur = enX.max - enX.min + 1;
  return {
    largeur,
    hauteur: enY.max - enY.min + 1,
    parcelles: parcelles.map(({ points: siens, ...pa }) => ({ ...pa, trace: traceDe(new Set(siens.map(({ x, y }) => (y - enY.min) * largeur + x - enX.min)), largeur) })),
  };
}

function traceDe(cellules: ReadonlySet<number>, largeur: number): string {
  const segments = contourAdouci(cellules, largeur);
  let trace = '';
  for (let i = 0; i < segments.length; i += 4) {
    // Un segment qui ne part pas du bout du précédent commence une autre boucle.
    const suite = i > 0 && segments[i] === segments[i - 2] && segments[i + 1] === segments[i - 1];
    trace += `${suite ? '' : `M${segments[i]} ${segments[i + 1]}`}L${segments[i + 2]} ${segments[i + 3]}`;
  }
  return `${trace}Z`;
}

const surfaceDe = (parcelles: ParcelleDuPlan[]) => parcelles.reduce((s, { surfaceHa }) => s + surfaceHa, 0);

export function phraseDeLaDecoupe({ parcelles }: PlanDeDecoupe, choisies: ReadonlySet<ParcelleDuPlan>): string {
  if (choisies.size === 0) return `${parcelles.length} parcelles, ${nombreHa(surfaceDe(parcelles))} en tout.`;
  const detachee = surfaceDe([...choisies]);
  return `Part détachée : ${nombreHa(detachee)}. Il reste ${nombreHa(surfaceDe(parcelles) - detachee)}.`;
}
