// Limites et urgences, type par type (D-0184, I-0061 §3 et §11).
//
// Chaque limite se calcule sur les comptes de l'acteur : un effet de prix sort d'un
// mécanisme, jamais d'un réglage (D-0166 amendée). Montants en centimes.

import { auCentime, borner } from './moule';

export interface ComptesDeSciage {
  rendementSciage: number;
  prixSciagesM3: number;
  valeurConnexesM3: number;
  coutSciageM3: number;
  transportM3: number;
  exploitationM3: number;
  surPied: boolean;
}

export interface Couverture {
  stockM3: number;
  achetesNonLivresM3: number;
  contratsAttendusM3: number;
  consommationJourM3: number;
}

// B1 : un propriétaire pressé baisse sa limite sous son estimation.
export function limiteProprietaire(estimation: number, remiseMax: number, urgence: number): number {
  return auCentime(estimation * (1 - remiseMax * urgence));
}

// D-0337 P2 : du bois qui se perd ne se garde pas pour plus tard. Il vaut ce qu'il vaudrait encore
// s'il n'était pas vendu, sans le plancher de remise_max_proprietaire.
export const limiteDuBoisMenace = (valeurApresDegradation: number, seraPerdu: boolean): number => (seraPerdu ? 0 : valeurApresDegradation);

// D-0346 P2 : des offres basses ne font pas descendre plus bas un vendeur que rien ne presse.
export const limiteBorneeParLePlancher = (limiteCalculee: number, indice: number, remiseMax: number, boisMenace: boolean): number =>
  (boisMenace ? limiteCalculee : Math.max(limiteCalculee, limiteProprietaire(indice, remiseMax, 1)));

// B1 : un bois menacé (chablis, scolytes, dépérissement) presse au maximum.
export function urgenceProprietaire(u: { besoinArgent: number; boisMenace: boolean; degradation: number }): number {
  if (u.boisMenace) return 1;
  return borner(Math.max(u.besoinArgent, u.degradation));
}

// B2 : ce que rapporte 1 m³ de grumes une fois scié ; l'exploitation ne compte que sur pied.
export function valeurDUsage(c: ComptesDeSciage): number {
  const produits = c.rendementSciage * c.prixSciagesM3 + (1 - c.rendementSciage) * c.valeurConnexesM3;
  const couts = c.coutSciageM3 + c.transportM3 + (c.surPied ? c.exploitationM3 : 0);
  return auCentime(produits - couts);
}

// B2 : à stock confortable elle garde sa marge ; quand il va manquer, elle peut payer
// au-dessus de sa valeur d'usage, jusqu'au coût de l'arrêt qu'elle évite (R07-10).
export function limiteScierie(valeurDUsageM3: number, margeCible: number, coutArretEviteM3: number, urgence: number): number {
  return auCentime(valeurDUsageM3 - margeCible * (1 - urgence) + coutArretEviteM3 * urgence);
}

export function coutArretEvite(fraisFixesJour: number, consommationJourM3: number): number {
  if (!(consommationJourM3 > 0)) throw new RangeError(`consommation journalière refusée : ${consommationJourM3}`);
  return auCentime(fraisFixesJour / consommationJourM3);
}

// B2 : jours couverts par le stock, les achats non livrés et les contrats attendus.
export function urgenceStock(joursStockCible: number, c: Couverture): number {
  if (!(joursStockCible > 0) || !(c.consommationJourM3 > 0)) throw new RangeError('jours cibles et consommation doivent être positifs');
  const joursCouverts = (c.stockM3 + c.achetesNonLivresM3 + c.contratsAttendusM3) / c.consommationJourM3;
  return borner((joursStockCible - joursCouverts) / joursStockCible);
}

// B3 : une scierie qui vend ses sciages descend sous son coût de revient quand elle est pressée.
export function limiteVenteDuStock(coutDeRevient: number, remiseMax: number, urgence: number): number {
  return auCentime(coutDeRevient * (1 - remiseMax * urgence));
}

// B4 : un négociant paie au plus ce qu'il revendra ailleurs, frais et transport déduits.
export function limiteNegociant(prixExterieur: number, transport: number, frais: number, margeCible: number, urgence: number): number {
  return auCentime(prixExterieur - transport - frais - margeCible * (1 - urgence));
}

// B6 : coût de revient du voyage (D-0102) plus sa marge minimale.
export function limiteTransporteur(coutFixeVoyage: number, coutKm: number, distanceKm: number, margeMin: number): number {
  return auCentime((coutFixeVoyage + coutKm * distanceKm) * (1 + margeMin));
}

// D-0222 : la mémoire de relation divise ce qu'un client vaut pour le prestataire
// (l'urgence du transporteur envers lui, le gain d'un chantier pour l'ETF, D-0235 E3)
// par 1 + annulations retenues × effet_annulation. Sans annulation, rien ne change.
export function selonLaMemoireDeRelation(valeur: number, annulationsRetenues: number, effetAnnulation: number): number {
  return valeur / (1 + annulationsRetenues * effetAnnulation);
}

// B7 : une file courte presse l'ETF ; une file longue lui permet d'être cher.
export function urgenceETF(fileDAttente: number, fileCible: number): number {
  if (!(fileCible > 0)) throw new RangeError(`file cible refusée : ${fileCible}`);
  return borner(1 - fileDAttente / fileCible);
}

// B15 : s'ajoute aux urgences de vente ; on retient la plus forte.
export function urgenceTresorerie(tresorerie: number, seuilAlerte: number): number {
  if (!(seuilAlerte > 0)) throw new RangeError(`seuil d'alerte refusé : ${seuilAlerte}`);
  return borner((seuilAlerte - tresorerie) / seuilAlerte);
}

// D-0293 P6 : un besoin d'argent personnel presse au maximum, jusqu'à la prochaine vente.
export function urgenceBesoinDArgent(jour: number, debutDuBesoin: number, prochaineVente: number): number {
  return jour >= debutDuBesoin && jour < prochaineVente ? 1 : 0;
}
