// Les trois autres plans du joueur (U-0147, D-0160 S7, R05-01 bis) : les achats de chacune de ses scieries,
// ses chantiers et ses camions. Le plan de production est dans plan-de-production.ts.
//
// Une semaine fixée remplace l'automatique :
// - achats : la scierie cherche ces bois et rien d'autre, sans regarder la consigne C2 ;
// - chantiers : ceux qui n'y sont pas ne commencent pas, et gardent leur place dans la file. Celui qu'une équipe du
//   joueur doit faire l'attend toute la semaine (U-0149) ;
// - camions : le transporteur ne vient que pour les camions réservés. Ceux du joueur roulent toujours.

import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import { lireConsigne, type BoisDuBassin } from '../supply/consignes';
import type { LigneDAchat } from './achats-du-scieur';
import { creerReglesDeChantier, type ChantierDuPlan, type RefusDeChantier } from './chantiers';
import type { LireModule } from './commandes-de-foret';
import { estSaisie, scieriesDuJoueur } from './exploitants';
import type { Monde } from './monde';
import { AUTOMATIQUE, choisirLeNiveau, estUnNiveau, fixerLaSemaine, lundisAPlanifier, sansLesSemainesFinies, type NiveauDuPlan, type Programme } from './programme';
import { creerReglesDeVoyage, MODULE_DES_VOYAGES, type RefusDeVoyage, type VoyagePlanifie } from './voyages-reserves';

export interface PlansDuJoueur {
  // Par rang de scierie.
  achats?: Record<number, Programme<LigneDAchat>>;
  // Les chantiers qui peuvent commencer dans la semaine.
  chantiers?: Programme<ChantierDuPlan>;
  // Les voyages sont des réservations, gardées avec les autres : ici, seulement les semaines fixées.
  camions?: Programme<never>;
}

export type OrdreDePlan =
  | { type: 'choisir_le_niveau_des_achats'; scierie: number; niveau: NiveauDuPlan }
  | { type: 'choisir_le_niveau_des_chantiers' | 'choisir_le_niveau_des_camions'; niveau: NiveauDuPlan }
  // `lignes` null : la semaine revient à l'automatique.
  | { type: 'planifier_les_achats'; scierie: number; lundi: number; lignes: LigneDAchat[] | null }
  | { type: 'planifier_les_chantiers'; lundi: number; lignes: ChantierDuPlan[] | null }
  | { type: 'planifier_les_camions'; lundi: number; lignes: VoyagePlanifie[] | null };

export type RefusDOrdreDePlan = 'scierie_inconnue' | 'semaine_commencee' | 'commande_refusee' | RefusDeChantier | RefusDeVoyage;

const TYPES: string[] = ['choisir_le_niveau_des_achats', 'choisir_le_niveau_des_chantiers', 'choisir_le_niveau_des_camions', 'planifier_les_achats', 'planifier_les_chantiers', 'planifier_les_camions'] satisfies OrdreDePlan['type'][];
const PLAN_DE_LA_SEMAINE = { planifier_les_achats: 'achats', planifier_les_chantiers: 'chantiers', planifier_les_camions: 'camions' } as const;
const LIGNES_AU_PLUS = 300; // constante : technique, un mois de chantiers ou de camions d'un très gros joueur

export const estUnOrdreDePlan = <O extends { type: string }>(ordre: O | OrdreDePlan): ordre is OrdreDePlan => TYPES.includes(ordre.type);

const estUnEntier = (recu: unknown): recu is number => Number.isSafeInteger(recu) && (recu as number) >= 0;

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireOrdreDePlan(recu: unknown, bois: BoisDuBassin): OrdreDePlan | null {
  const { type, scierie, niveau, lundi, lignes } = (recu ?? {}) as Record<string, unknown>;
  if (type === 'choisir_le_niveau_des_achats') return estUnEntier(scierie) && estUnNiveau(niveau) ? { type, scierie, niveau } : null;
  if (type === 'choisir_le_niveau_des_chantiers' || type === 'choisir_le_niveau_des_camions') return estUnNiveau(niveau) ? { type, niveau } : null;
  if (!estUnEntier(lundi) || (lignes !== null && (!Array.isArray(lignes) || lignes.length > LIGNES_AU_PLUS))) return null;
  if (type === 'planifier_les_achats') {
    const lues = lignes === null ? null : lireLesAchats(lignes, bois);
    return estUnEntier(scierie) && lues !== undefined ? { type, scierie, lundi, lignes: lues } : null;
  }
  if (type === 'planifier_les_chantiers') {
    const lues = lireChaque(lignes, lireUnChantier);
    return lues === undefined ? null : { type, lundi, lignes: lues };
  }
  if (type !== 'planifier_les_camions') return null;
  const lus = lireChaque(lignes, lireUnVoyage);
  return lus === undefined ? null : { type, lundi, lignes: lus };
}

// Les mêmes lignes que la consigne C2, mais une semaine peut ne rien acheter ; undefined si c'est illisible.
function lireLesAchats(lignes: unknown[], bois: BoisDuBassin): LigneDAchat[] | undefined {
  if (lignes.length === 0) return [];
  return lireConsigne({ code: 'C2', active: true, parametres: { lignes } }, bois)?.parametres.lignes as LigneDAchat[] | undefined;
}

// undefined si une seule ligne est illisible.
function lireChaque<L>(lignes: unknown[] | null, lire: (recu: unknown) => L | null): L[] | null | undefined {
  const lues = lignes && lignes.map(lire);
  return lues?.includes(null) ? undefined : (lues as L[] | null);
}

function lireUnChantier(recu: unknown): ChantierDuPlan | null {
  const { chantier, equipe } = (recu ?? {}) as Record<string, unknown>;
  return estUnEntier(chantier) && (equipe === null || estUnEntier(equipe)) ? { chantier, equipe } : null;
}

function lireUnVoyage(recu: unknown): VoyagePlanifie | null {
  const { unite, jour, voyages } = (recu ?? {}) as Record<string, unknown>;
  return estUnEntier(unite) && estUnEntier(jour) && estUnEntier(voyages) && voyages > 0 ? { unite, jour, voyages } : null;
}

export function avecLOrdreDePlan<E extends PlansDuJoueur>(etat: E, ordre: OrdreDePlan): E {
  switch (ordre.type) {
    case 'choisir_le_niveau_des_achats': return { ...etat, achats: { ...etat.achats, [ordre.scierie]: choisirLeNiveau(etat.achats?.[ordre.scierie] ?? AUTOMATIQUE, ordre.niveau) } };
    case 'planifier_les_achats': return { ...etat, achats: { ...etat.achats, [ordre.scierie]: fixerLaSemaine(etat.achats?.[ordre.scierie] ?? AUTOMATIQUE, ordre.lundi, ordre.lignes) } };
    case 'choisir_le_niveau_des_chantiers': return { ...etat, chantiers: choisirLeNiveau(etat.chantiers ?? AUTOMATIQUE, ordre.niveau) };
    case 'planifier_les_chantiers': return { ...etat, chantiers: fixerLaSemaine(etat.chantiers ?? AUTOMATIQUE, ordre.lundi, ordre.lignes) };
    case 'choisir_le_niveau_des_camions': return { ...etat, camions: choisirLeNiveau(etat.camions ?? AUTOMATIQUE, ordre.niveau) };
    case 'planifier_les_camions': return { ...etat, camions: fixerLaSemaine(etat.camions ?? AUTOMATIQUE, ordre.lundi, ordre.lignes && []) };
  }
}

export function creerPlansDuJoueur(monde: () => Monde, p: Parametres) {
  const chantiers = creerReglesDeChantier(monde, p);

  // Rend null si l'ordre peut être suivi.
  function refus(ordre: OrdreDePlan, jour: number, lire: LireModule): RefusDOrdreDePlan | null {
    if ('scierie' in ordre) {
      const scierie = scieriesDuJoueur(lire, monde()).find((s) => s.rang === ordre.scierie);
      if (scierie === undefined || estSaisie(lire, scierie.id)) return 'scierie_inconnue';
    }
    if ('niveau' in ordre) return null;
    if (ordre.lundi < jour) return 'semaine_commencee';
    if (!lundisAPlanifier(PLAN_DE_LA_SEMAINE[ordre.type], jour, p).includes(ordre.lundi)) return 'commande_refusee';
    if (ordre.lignes === null || ordre.type === 'planifier_les_achats') return null;
    if (ordre.type === 'planifier_les_camions') return creerReglesDeVoyage(monde, p).refusDeLaSemaine(ordre.lundi, ordre.lignes, jour, lire);
    // Un chantier qui a commencé continue, quel que soit le plan.
    return ordre.lignes.map((ligne) => chantiers.refusDAffecter(ligne, lire)).find((r) => r !== null) ?? null;
  }

  return {
    refus,

    suivre<E extends PlansDuJoueur>(etat: E, ordre: OrdreDePlan, contexte: ContexteDePas): E {
      if (ordre.type === 'planifier_les_camions' && ordre.lignes !== null) contexte.ordonner(MODULE_DES_VOYAGES, { type: 'suivre_le_plan', lundi: ordre.lundi, voyages: ordre.lignes });
      return avecLOrdreDePlan(etat, ordre);
    },

    // Les semaines finies s'oublient, et une scierie perdue laisse son plan.
    ranger({ achats = {}, chantiers: desChantiers, camions }: PlansDuJoueur, jour: number, lire: LireModule): PlansDuJoueur {
      const siennes = scieriesDuJoueur(lire, monde()).filter((s) => achats[s.rang] !== undefined);
      return {
        achats: Object.fromEntries(siennes.map((s) => [s.rang, sansLesSemainesFinies(achats[s.rang], jour)])),
        ...(desChantiers === undefined ? {} : { chantiers: sansLesSemainesFinies(desChantiers, jour) }),
        ...(camions === undefined ? {} : { camions: sansLesSemainesFinies(camions, jour) }),
      };
    },
  };
}
