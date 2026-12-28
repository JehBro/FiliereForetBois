// Le carnet de commandes d'une scierie du joueur (D-0338, R06-18) : des commandes fermes de sciages,
// à livrer à une date promise.

import type { Centimes } from '../argent/argent';
import { penaliteDeRetard } from './transformation';

const JOURS_PAR_SEMAINE = 7; // constante : calendrier
const AVRIL = 4; // constante : calendrier
const OCTOBRE = 10; // constante : calendrier

export interface FamilleSciee {
  famille: string;
  essence: string;
}

export const commandeProposable = (famille: string, essence: string, dejaSciees: FamilleSciee[]): boolean =>
  dejaSciees.some((s) => s.famille === famille && s.essence === essence);

export const prixDUneCommande = (prixDuJour: Centimes, prime: number): Centimes => Math.round(prixDuJour * (1 + prime));

export const echeanceDUneCommande = (jourDeCommande: number, delaiSemaines: number): number => jourDeCommande + delaiSemaines * JOURS_PAR_SEMAINE;

// P4 : les baisses se multiplient, la part ne tombe donc jamais à zéro.
export const facteurDeReputation = (agesDesRetardsMois: number[], baisseParRetard: number, dureeMemoireMois: number): number =>
  agesDesRetardsMois.filter((age) => age <= dureeMemoireMois).reduce((facteur) => facteur * (1 - baisseParRetard), 1);

export const volumeProposeEnCommandes = (productionDeLaSemaine: number, partEnCommandes: number, reputation: number): number =>
  productionDeLaSemaine * partEnCommandes * reputation;

export interface SaisonnaliteDeLaDemande {
  avril_octobre: number;
  novembre_mars: number;
}

// La construction et l'extérieur travaillent surtout à la belle saison.
export const facteurSaisonnierDeLaDemande = (mois: number, table: SaisonnaliteDeLaDemande): number =>
  (mois >= AVRIL && mois <= OCTOBRE ? table.avril_octobre : table.novembre_mars);

// P3 : stock plein, le surplus part au comptant ; la ligne ne ralentit pas.
export function entreeAuStockDeSciages(stockM3: number, productionM3: number, capaciteM3: number): { stockM3: number; surplusVenduAuComptantM3: number } {
  const surplusVenduAuComptantM3 = Math.max(0, stockM3 + productionM3 - capaciteM3);
  return { stockM3: stockM3 + productionM3 - surplusVenduAuComptantM3, surplusVenduAuComptantM3 };
}

// D-0344 P1.
export const capaciteDuStockDeSciages = (productionParSemaineM3: number, semaines: number): number => productionParSemaineM3 * semaines;

// D-0344 P2 : au comptant, on brade un peu ; une commande se paie au prix du scénario.
export const prixAuComptant = (prixDuScenario: Centimes, decoteComptant: number): Centimes => Math.round(prixDuScenario * (1 - decoteComptant));

export interface CommandeATenir {
  volumeM3: number;
  sorte: 'vert' | 'sec';
  sechagePossibleAvantLaLivraison?: boolean;
}

// D-0354 P3 : la consigne ne promet que ce que la scierie possède déjà, en stock ou en grumes. Un
// sciage vert n'est pas livrable en sec, et des grumes ne le sont que si le séchage finit à temps.
export function accepterCeQueLaScieriePeutTenir(
  dejaPromisM3: number,
  { volumeM3, sorte, sechagePossibleAvantLaLivraison }: CommandeATenir,
  sciagesDuParcAGrumesM3: number,
  stock: { vertM3: number; secM3: number },
): boolean {
  const grumesUtiles = sorte === 'vert' || sechagePossibleAvantLaLivraison === true;
  const possedeM3 = (sorte === 'vert' ? stock.vertM3 : stock.secM3) + (grumesUtiles ? sciagesDuParcAGrumesM3 : 0);
  return dejaPromisM3 + volumeM3 <= possedeM3;
}

// D-0344 P4 : le client prend et paie ce qui est prêt ; seul ce qui manque coûte une pénalité.
export function clotureALEcheance(volumeCommandeM3: number, volumePretM3: number, prixM3: Centimes, penaliteRetard: number): { livreM3: number; payeCentimes: Centimes; penaliteCentimes: Centimes; close: true } {
  const manquant = Math.round((volumeCommandeM3 - volumePretM3) * prixM3);
  return { livreM3: volumePretM3, payeCentimes: Math.round(volumePretM3 * prixM3), penaliteCentimes: penaliteDeRetard(manquant, penaliteRetard), close: true };
}
