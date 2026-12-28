// Le carnet de commandes d'une scierie du joueur (D-0338, R06-18) : des commandes fermes de sciages,
// à livrer à une date promise.

import type { Centimes } from '../argent/argent';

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

// P3 : parc plein, le surplus part au comptant ; la ligne ne ralentit pas.
export function entreeAuParcASciages(stockM3: number, productionM3: number, capaciteM3: number): { stockM3: number; surplusVenduAuComptantM3: number } {
  const surplusVenduAuComptantM3 = Math.max(0, stockM3 + productionM3 - capaciteM3);
  return { stockM3: stockM3 + productionM3 - surplusVenduAuComptantM3, surplusVenduAuComptantM3 };
}
