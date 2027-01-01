// Le plan de production d'une scierie du joueur (U-0141, D-0160 S2 et S7) : semaine par semaine, ce qu'elle
// scie de chaque essence, classe de diamètre et produit, dans la limite de sa ligne.
//
// Une semaine que le joueur n'a pas remplie se scie en automatique, comme pendant son absence.

import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import type { FamilleDeSciage } from '../marche/prix-des-produits';
import type { LireModule } from './commandes-de-foret';
import { estSaisie, scieCetteEssence, scieriesDuJoueur } from './exploitants';
import type { Monde, Scierie } from './monde';
import type { LotDeBois } from './stocks-et-transport';
import { classeDuLot } from './transferts-entre-parcs';
import type { QualiteSciable } from './valeurs';

export const NIVEAUX_DU_PLAN = ['manuel', 'assiste', 'automatique'] as const;
export type NiveauDuPlan = (typeof NIVEAUX_DU_PLAN)[number];

// Une sorte de grumes : ce qu'un scieur distingue quand il compose sa semaine.
export interface SorteDeGrumes {
  essence: string;
  // null : diamètre inconnu, pour le bois du premier jour et celui du dehors.
  classe: string | null;
  famille: FamilleDeSciage;
}

export interface LigneDuPlan extends SorteDeGrumes {
  // Bois rond à scier dans la semaine.
  volumeM3: number;
}

export interface SemainePlanifiee {
  lundi: number;
  lignes: LigneDuPlan[];
}

export interface ProgrammeDeProduction {
  niveau: NiveauDuPlan;
  semaines: SemainePlanifiee[];
}

export interface ChoixDuNiveau {
  type: 'choisir_le_niveau_du_plan';
  scierie: number;
  niveau: NiveauDuPlan;
}
export interface PlanificationDUneSemaine {
  type: 'planifier_la_production';
  scierie: number;
  lundi: number;
  // null : elle revient à l'automatique.
  lignes: LigneDuPlan[] | null;
}
export type OrdreDeProduction = ChoixDuNiveau | PlanificationDUneSemaine;
export type RefusDePlan = 'scierie_inconnue' | 'semaine_commencee' | 'plan_trop_grand' | 'commande_refusee';

export const SEMAINES_A_PLANIFIER = 4; // constante : technique, un mois d'avance
const LIGNES_AU_PLUS = 300; // constante : technique, plus que toutes les sortes de grumes d'un bassin
const JOURS_PAR_SEMAINE = 7; // constante : calendrier

export const AUTOMATIQUE: ProgrammeDeProduction = { niveau: 'automatique', semaines: [] };

export const cleDeLaSorte = ({ essence, classe, famille }: SorteDeGrumes): string => `${essence}|${classe}|${famille}`;

export function sorteDuLot(lot: Pick<LotDeBois, 'essence' | 'qualite' | 'diametreCm'>, monde: Monde): SorteDeGrumes {
  return { essence: lot.essence, classe: classeDuLot(lot, monde), famille: monde.essences[lot.essence].scie!.familles[lot.qualite as QualiteSciable] };
}

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireOrdreDeProduction(recu: unknown): OrdreDeProduction | null {
  const { type, scierie, niveau, lundi, lignes } = (recu ?? {}) as Record<string, unknown>;
  if (!Number.isSafeInteger(scierie)) return null;
  if (type === 'choisir_le_niveau_du_plan') return NIVEAUX_DU_PLAN.includes(niveau as NiveauDuPlan) ? { type, scierie: scierie as number, niveau: niveau as NiveauDuPlan } : null;
  if (type !== 'planifier_la_production' || !Number.isSafeInteger(lundi)) return null;
  if (lignes === null) return { type, scierie: scierie as number, lundi: lundi as number, lignes };
  if (!Array.isArray(lignes) || lignes.length > LIGNES_AU_PLUS) return null;
  const lues = lignes.map(lireLigne);
  return lues.includes(null) ? null : { type, scierie: scierie as number, lundi: lundi as number, lignes: lues as LigneDuPlan[] };
}

function lireLigne(recu: unknown): LigneDuPlan | null {
  const { essence, classe, famille, volumeM3 } = (recu ?? {}) as Record<string, unknown>;
  const lisible = typeof essence === 'string' && (classe === null || typeof classe === 'string') && typeof famille === 'string' && typeof volumeM3 === 'number' && Number.isFinite(volumeM3) && volumeM3 > 0;
  return lisible ? { essence, classe, famille: famille as FamilleDeSciage, volumeM3 } : null;
}

const volumeDesLignes = (lignes: Pick<LigneDuPlan, 'volumeM3'>[]): number => lignes.reduce((s, l) => s + l.volumeM3, 0);

// Une ligne nomme une sorte de grumes que cette scierie peut scier.
function existe({ essence, classe, famille }: SorteDeGrumes, scierie: Scierie, monde: Monde): boolean {
  if (!Object.hasOwn(monde.essences, essence) || !scieCetteEssence(scierie, essence, monde)) return false;
  return (classe === null || monde.classesDeDiametre.includes(classe)) && Object.values(monde.essences[essence].scie!.familles).includes(famille);
}

// `capaciteM3` : ce que la ligne peut scier cette semaine-là.
export function refusDePlan(ordre: OrdreDeProduction, jour: number, prochainLundi: number, capaciteM3: (scierie: Scierie, lundi: number) => number, lire: LireModule, monde: Monde): RefusDePlan | null {
  const scierie = scieriesDuJoueur(lire, monde).find((s) => s.rang === ordre.scierie);
  if (scierie === undefined || estSaisie(lire, scierie.id)) return 'scierie_inconnue';
  if (ordre.type === 'choisir_le_niveau_du_plan') return null;
  const { lundi, lignes } = ordre;
  if (lundi < jour) return 'semaine_commencee';
  if ((lundi - prochainLundi) % JOURS_PAR_SEMAINE !== 0 || lundi >= prochainLundi + SEMAINES_A_PLANIFIER * JOURS_PAR_SEMAINE) return 'commande_refusee';
  if (lignes === null) return null;
  if (!lignes.every((l) => existe(l, scierie, monde)) || new Set(lignes.map(cleDeLaSorte)).size < lignes.length) return 'commande_refusee';
  // Le joueur saisit des mètres cubes entiers.
  return volumeDesLignes(lignes) > Math.ceil(capaciteM3(scierie, lundi)) ? 'plan_trop_grand' : null;
}

export function suivreLOrdre(programme: ProgrammeDeProduction, ordre: OrdreDeProduction): ProgrammeDeProduction {
  // Repasser en automatique oublie les semaines remplies.
  if (ordre.type === 'choisir_le_niveau_du_plan') return { niveau: ordre.niveau, semaines: ordre.niveau === 'automatique' ? [] : programme.semaines };
  const { lundi, lignes } = ordre;
  const autres = programme.semaines.filter((s) => s.lundi !== lundi);
  return { niveau: programme.niveau === 'automatique' ? 'manuel' : programme.niveau, semaines: lignes === null ? autres : [...autres, { lundi, lignes }].sort((a, b) => a.lundi - b.lundi) };
}

// Les semaines finies s'oublient.
export const sansLesSemainesFinies = ({ niveau, semaines }: ProgrammeDeProduction, jour: number): ProgrammeDeProduction => ({ niveau, semaines: semaines.filter((s) => s.lundi + JOURS_PAR_SEMAINE > jour) });

// Ce que le joueur a rempli pour cette semaine ; null : elle se scie en automatique.
export const lignesDeLaSemaine = (programmes: Record<number, ProgrammeDeProduction> | undefined, rang: number, lundi: number): LigneDuPlan[] | null =>
  programmes?.[rang]?.semaines.find((s) => s.lundi === lundi)?.lignes ?? null;

export interface SemaineSciee {
  lundi: number;
  lignes: LigneDuPlan[];
  // Par sorte de grumes.
  scie: Record<string, Volume>;
}

export interface Prise {
  lot: LotDeBois;
  volume: Volume;
}

// Chaque jour, une part égale de ce qui reste du plan : le bois arrivé en retard se rattrape en fin de semaine,
// dans la limite de ce que la ligne scie en un jour.
export function aScierAujourdhui({ lignes, scie }: SemaineSciee, ecart: number, joursRestants: number, capaciteJour: Volume): { cle: string; volume: Volume }[] {
  let place = Math.round(capaciteJour * (1 + ecart));
  return lignes.map((ligne) => {
    const cle = cleDeLaSorte(ligne);
    const reste = Math.max(0, Math.round(depuisM3(ligne.volumeM3) * (1 + ecart)) - (scie[cle] ?? 0));
    const volume = Math.min(place, Math.ceil(reste / joursRestants));
    place -= volume;
    return { cle, volume };
  });
}

// Les lots de chaque sorte, du plus ancien au plus récent.
export function prendreSelonLePlan(lots: LotDeBois[], voulus: { cle: string; volume: Volume }[], monde: Monde): Prise[] {
  return voulus.flatMap(({ cle, volume }) => prendre(lots.filter((l) => cleDeLaSorte(sorteDuLot(l, monde)) === cle), volume));
}

export function prendre(lots: LotDeBois[], voulu: Volume): Prise[] {
  const prises: Prise[] = [];
  let reste = voulu;
  for (const lot of lots) {
    if (reste === 0) break;
    const volume = Math.min(reste, lot.volume);
    reste -= volume;
    prises.push({ lot, volume });
  }
  return prises;
}

export function noterLesPrises(semaine: SemaineSciee, prises: Prise[], monde: Monde): SemaineSciee {
  const scie = { ...semaine.scie };
  for (const { lot, volume } of prises) {
    const cle = cleDeLaSorte(sorteDuLot(lot, monde));
    scie[cle] = (scie[cle] ?? 0) + volume;
  }
  return { ...semaine, scie };
}

// Mode assisté : ce que l'automatique scierait, le bois du parc d'abord, du plus ancien au plus récent.
export function proposerLesSemaines(lots: LotDeBois[], semaines: { capacite: Volume; lignes: LigneDuPlan[] | null }[], monde: Monde): LigneDuPlan[][] {
  const restants = new Map(lots.map((l) => [l, l.volume]));
  const libres = () => lots.flatMap((l) => (restants.get(l) === 0 ? [] : [{ ...l, volume: restants.get(l)! }]));
  const parId = new Map(lots.map((l) => [l.id, l]));
  return semaines.map(({ capacite, lignes }) => {
    const proposees = prendre(libres(), capacite);
    // Une semaine déjà remplie prend son bois avant que la suivante se propose.
    const prises = lignes === null ? proposees : prendreSelonLePlan(libres(), lignes.map((l) => ({ cle: cleDeLaSorte(l), volume: depuisM3(l.volumeM3) })), monde);
    for (const { lot, volume } of prises) restants.set(parId.get(lot.id)!, restants.get(parId.get(lot.id)!)! - volume);
    const parSorte = new Map<string, LigneDuPlan>();
    for (const { lot, volume } of proposees) {
      const sorte = sorteDuLot(lot, monde);
      const cle = cleDeLaSorte(sorte);
      parSorte.set(cle, { ...sorte, volumeM3: (parSorte.get(cle)?.volumeM3 ?? 0) + versM3(volume) });
    }
    return [...parSorte.values()];
  });
}
