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
