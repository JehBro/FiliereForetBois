// Gré à gré et contrats vus du bot (D-0184, I-0061 §6 et §7).

import { auCentime } from './moule';

export interface QuiPrendLInitiative {
  archetype: string;
  boisDeChauffage: boolean;
}

// Les sollicitations d'A1 viennent des acheteurs : c'est ce qui reproduit les 11 %
// de propriétaires qui vendent à des professionnels (S-0081).
export function prendLInitiative(urgence: number, seuilInitiative: number, qui: QuiPrendLInitiative): boolean {
  if (qui.archetype === 'A1' && !qui.boisDeChauffage) return false;
  return urgence > seuilInitiative;
}

// Les partenaires arrivent déjà classés (I-0061 §4).
export function destinataires<T>(partenairesClasses: T[], propositionsMaxParTour: number): T[] {
  return partenairesClasses.slice(0, propositionsMaxParTour);
}

// Le tour d'émission compte : ouverte pendant les tours t, t+1, …, t+validite−1.
export function propositionOuverte(tourDEmission: number, tourActuel: number, validiteTours: number): boolean {
  const ecoules = tourActuel - tourDEmission;
  return ecoules >= 0 && ecoules < validiteTours;
}

export function peutRelancer(jourDeLEchec: number, jour: number, delaiRelanceJours: number): boolean {
  return jour - jourDeLEchec >= delaiRelanceJours;
}

// D-0304 P8 : une scierie à court d'argent offre ce qu'elle peut payer au lieu de renoncer.
export function offreDeLaScierie(limite: number, tresorerieDisponible: number): number {
  return Math.max(0, Math.min(limite, tresorerieDisponible));
}

export function doitProposerUnContrat(volumeSousContratM3: number, besoinAnnuelM3: number, partContratCible: number): boolean {
  return volumeSousContratM3 < besoinAnnuelM3 * partContratCible;
}

// Le vendeur accepte un peu moins contre la sécurité du débouché.
export function limiteContrat(limite: number, primeSecurite: number): number {
  return auCentime(limite * (1 - primeSecurite));
}

export function rompreLeContrat(gainAilleurs: number, penalite: number): boolean {
  return gainAilleurs > penalite;
}
