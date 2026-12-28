// Le joueur envoie des grumes du parc d'une de ses scieries à celui d'une autre, pour que chaque ligne
// reçoive les diamètres qu'elle sait scier (D-0341 P2). Le voyage se paie comme tous les autres.

import { estSaisie, scieriesDuJoueur } from './exploitants';
import type { LireModule } from './commandes-de-foret';
import type { Monde } from './monde';
import type { EtatDesStocks, LotDeBois } from './stocks-et-transport';

export interface CommandeDeTransfert {
  type: 'transferer_des_grumes';
  // Rangs des deux scieries ; `vers` vaut `de` pour annuler ce qui n'est pas encore parti.
  de: number;
  vers: number;
  essence: string;
  // Classe de diamètre des arbres ; null quand on ne la connaît pas.
  classe: string | null;
}
export type RefusDeTransfert = 'scierie_inconnue' | 'rien_a_transferer';

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireCommandeDeTransfert(recu: unknown): CommandeDeTransfert | null {
  const { type, de, vers, essence, classe } = (recu ?? {}) as Record<string, unknown>;
  if (type !== 'transferer_des_grumes' || typeof essence !== 'string' || (classe !== null && typeof classe !== 'string')) return null;
  return Number.isSafeInteger(de) && Number.isSafeInteger(vers) ? { type, de: de as number, vers: vers as number, essence, classe } : null;
}

export function classeDuLot({ diametreCm }: Pick<LotDeBois, 'diametreCm'>, { classesDeDiametre, diametresCm }: Monde): string | null {
  if (diametreCm === undefined) return null;
  const ecart = (rang: number) => Math.abs(diametresCm[rang] - diametreCm);
  return classesDeDiametre[diametresCm.reduce((proche, _, rang) => (ecart(rang) < ecart(proche) ? rang : proche), 0)];
}

const concerne = (lot: LotDeBois, { de, essence, classe }: CommandeDeTransfert, monde: Monde): boolean =>
  lot.proprietaire === monde.joueur && lot.emplacement.type === 'stock_entree' && lot.emplacement.scierie === de && lot.essence === essence && classeDuLot(lot, monde) === classe;

export function refusDeTransfert(commande: CommandeDeTransfert, lire: LireModule, monde: Monde, stocks: EtatDesStocks): RefusDeTransfert | null {
  const libres = scieriesDuJoueur(lire, monde).filter((s) => !estSaisie(lire, s.id)).map((s) => s.rang);
  if (!libres.includes(commande.de) || !libres.includes(commande.vers)) return 'scierie_inconnue';
  return stocks.lots.some((l) => concerne(l, commande, monde)) ? null : 'rien_a_transferer';
}

export function sansTransfert({ transfertVers: _, ...lot }: LotDeBois): LotDeBois {
  return lot;
}

export function transferer(etat: EtatDesStocks, commande: CommandeDeTransfert, monde: Monde): EtatDesStocks {
  const marquer = (lot: LotDeBois) => (commande.vers === commande.de ? sansTransfert(lot) : { ...lot, transfertVers: commande.vers });
  return { ...etat, lots: etat.lots.map((l) => (concerne(l, commande, monde) ? marquer(l) : l)) };
}

export const distanceDuTransfertM = ({ emplacement, transfertVers }: LotDeBois, monde: Monde): number =>
  monde.distancesEntreScieriesM[(emplacement as { scierie: number }).scierie][transfertVers!];
