// Contrat d'approvisionnement à prix révisé sur l'indice (D-0142, D-0144, I-0043 P4).
//
// À la signature, le prix de chaque qualité est l'indice du jour. Il est révisé
// tous les periode_revision_contrat jours après la signature, et reste fixe
// entre deux révisions : le marché se répercute avec retard (S-0152).

export interface ContratAppro {
  signeLe: number;
  periodeRevisionJours: number;
  prixParQualite: Record<string, number>;
}

export type IndiceParQualiteAuJour = (jour: number) => Record<string, number>;

export function signerContrat(jour: number, indice: IndiceParQualiteAuJour, periodeRevisionJours: number): ContratAppro {
  if (!Number.isSafeInteger(periodeRevisionJours) || periodeRevisionJours <= 0) {
    throw new RangeError(`période de révision refusée : ${periodeRevisionJours}`);
  }
  return { signeLe: jour, periodeRevisionJours, prixParQualite: { ...indice(jour) } };
}

export function prixDuContrat(contrat: ContratAppro, jour: number, indice: IndiceParQualiteAuJour): Record<string, number> {
  if (jour < contrat.signeLe) throw new RangeError(`jour ${jour} antérieur à la signature (${contrat.signeLe})`);
  const revisionsPassees = Math.floor((jour - contrat.signeLe) / contrat.periodeRevisionJours);
  if (revisionsPassees === 0) return { ...contrat.prixParQualite };
  return { ...indice(contrat.signeLe + revisionsPassees * contrat.periodeRevisionJours) };
}

// D-0339 P2 : un trimestre maigre se rattrape dans l'année.
export const contratLivreSurLAnnee = (livraisonsDeLAnneeM3: number[], volumeAnnuelM3: number): boolean =>
  livraisonsDeLAnneeM3.reduce((s, v) => s + v, 0) >= volumeAnnuelM3;

// D-0339 P2 : une forêt publique sert ses contrats avant de mettre son bois en vente.
export function boisFaconnePublic(volumeM3: number, resteDuAuxContratsM3: number): { auxContrats: number; misEnVente: number } {
  const auxContrats = Math.min(volumeM3, resteDuAuxContratsM3);
  return { auxContrats, misEnVente: volumeM3 - auxContrats };
}

export const dureeDeContratAdmise = (ans: number, { min, max }: { min: number; max: number }): boolean => ans >= min && ans <= max;
