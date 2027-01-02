// Le calendrier de coupes du joueur (U-0150, D-0160 S10) : une coupe, un mois, et comment elle se vendra.
//
// R05-01 : les décisions forestières se prennent une à une. Rien n'entre ici sans le joueur : s'il a activé
// l'automatique, seules les coupes qu'il a choisies dans son plan agréé s'y inscrivent (D-0397). Le premier du mois
// choisi, sa demande part comme s'il la faisait ce jour-là, aux mêmes règles : une coupe hors de son plan de
// gestion attend son autorisation (D-0154 A1 à A4).

import { lireNombre, type Parametres } from '../parametres';
import { anneeDe, moisPlusTard, premierJourDuMois } from '../temps/calendrier';
import type { LivrerUneCoupe, RefusDeForet, VendreUneCoupe } from './commandes-de-foret';
import type { CoupePrevue } from './plan-de-gestion';
import { MOIS_PREVUS } from './previsions-de-ventes';
import type { EtatDesForets } from './proprietes';

export type DemandeDeCoupe = VendreUneCoupe | LivrerUneCoupe;

export interface CoupeAuCalendrier {
  // Le premier jour du mois.
  mois: number;
  demande: DemandeDeCoupe;
}

// D-0397 P2 : présent quand le joueur a activé l'automatique.
export interface AutomatiqueDesCoupes {
  // Les coupes qu'il a retirées du calendrier depuis : l'automatique n'y revient pas. `annee` : celle de la vente.
  retirees: { unite: number; annee: number }[];
}

export const automatiqueEstActif = ({ coupesAutomatiques }: Pick<EtatDesForets, 'coupesAutomatiques'>): boolean => coupesAutomatiques !== undefined;

// Les seules coupes du plan agréé, vendues l'année prévue.
export const inscriteParLAutomatique = (actif: boolean, { auPlan, anneePrevue }: { auPlan: boolean; anneePrevue: number }, anneeDeVente: number): boolean => actif && auPlan && anneePrevue === anneeDeVente;

export interface CoupeDuPlan {
  auPlan: boolean;
  anneePrevue: number;
  retireeParLeJoueur: boolean;
  foretExpertisee: boolean;
  foretConfiee: boolean;
}

// D-0401 P3 : une forêt sans expertise attend que le joueur fixe son prix. null : ce n'est pas l'affaire de l'automatique.
export function sortDeLaCoupe(actif: boolean, coupe: CoupeDuPlan, anneeDeVente: number): 'inscrite' | 'attend_un_prix' | null {
  if (coupe.retireeParLeJoueur || coupe.foretConfiee || !inscriteParLAutomatique(actif, coupe, anneeDeVente)) return null;
  return coupe.foretExpertisee ? 'inscrite' : 'attend_un_prix';
}

// D-0397 P1 : le bois d'une forêt rattachée va à la scierie du joueur ; les autres passent en séance.
export const voieProposee = (estRattachee: boolean): 'livraison' | 'seance' => (estRattachee ? 'livraison' : 'seance');

export const calendrierDuJoueur = ({ calendrier }: Pick<EtatDesForets, 'calendrier'>): CoupeAuCalendrier[] => calendrier ?? [];

export const coupeProgrammee = (forets: EtatDesForets, unite: number): CoupeAuCalendrier | null => calendrierDuJoueur(forets).find((c) => c.demande.unite === unite) ?? null;

// Les mois où une coupe peut s'inscrire : ceux des prévisions, sans le mois commencé.
export const moisDuCalendrier = (jour: number): number[] => Array.from({ length: MOIS_PREVUS - 1 }, (_, rang) => moisPlusTard(premierJourDuMois(jour), rang + 1));

export const refusDuMois = (mois: number, jour: number): RefusDeForet | null => (moisDuCalendrier(jour).includes(mois) ? null : 'mois_impossible');

export const sansLaForet = (forets: EtatDesForets, unite: number): EtatDesForets =>
  (coupeProgrammee(forets, unite) === null ? forets : { ...forets, calendrier: calendrierDuJoueur(forets).filter((c) => c.demande.unite !== unite) });

// Une coupe que le joueur retire n'est plus l'affaire de l'automatique.
export const retirerLaCoupe = (forets: EtatDesForets, unite: number): EtatDesForets => {
  const { coupesAutomatiques: automatique } = forets;
  const coupe = coupeProgrammee(forets, unite);
  if (coupe === null || automatique === undefined) return sansLaForet(forets, unite);
  return { ...sansLaForet(forets, unite), coupesAutomatiques: { retirees: [...automatique.retirees, { unite, annee: anneeDe(coupe.mois) }] } };
};

// Une seule coupe par forêt : la nouvelle remplace l'ancienne.
export const avecLaCoupe = (forets: EtatDesForets, coupe: CoupeAuCalendrier): EtatDesForets =>
  ({ ...forets, calendrier: [...calendrierDuJoueur(sansLaForet(forets, coupe.demande.unite)), coupe].sort((a, b) => a.mois - b.mois || a.demande.unite - b.demande.unite) });

// Mode assisté : le mois de l'année du programme où il se vendra le moins de bois, le calendrier du joueur compris.
// Une coupe en retard se fait à la première occasion de l'année qui reste, dans la tolérance du plan.
export function moisPropose({ annee }: Pick<CoupePrevue, 'annee'>, volumesM3: Map<number, number>, jour: number, p: Parametres): number | null {
  const dansLesDelais = moisDuCalendrier(jour).filter((m) => anneeDe(m) >= annee && anneeDe(m) - annee <= lireNombre(p, 'tolerance_programme_ans'));
  const deSonAnnee = dansLesDelais.filter((m) => anneeDe(m) === annee);
  const possibles = deSonAnnee.length > 0 ? deSonAnnee : dansLesDelais;
  return possibles.reduce<number | null>((choisi, m) => (choisi === null || volumesM3.get(m)! < volumesM3.get(choisi)! ? m : choisi), null);
}
