// La vie d'une scierie bot. Elle suit ses prix et ses stocks (D-0317), paie ses salariés (D-0319),
// et disparaît quand sa ligne est usée et ne vaut pas d'être remplacée, ou quand son dirigeant part
// et que personne ne la reprend (D-0316 P3).

import type { Centimes } from '../argent/argent';

export type LigneDeScierie = 'grande_canter' | 'moyenne' | 'petite_ruban';

// Moyenne des dernières années, de la plus ancienne à la plus récente ; null tant qu'il en manque.
export function margeMoyenne(marges: Centimes[], annees: number): number | null {
  const dernieres = marges.slice(-annees);
  return dernieres.length < annees ? null : dernieres.reduce((s, m) => s + m, 0) / annees;
}

// D-0317 P1 : une mauvaise année ne suffit pas à condamner une ligne.
export function ligneEnFinDeVie(margesAnnuelles: Centimes[], anneesDeJugement: number): boolean {
  const moyenne = margeMoyenne(margesAnnuelles, anneesDeJugement);
  return moyenne !== null && moyenne < 0;
}

// D-0320 P2 : une scierie du premier jour a déjà un passé, tiré autour de sa marge de départ.
export function margesPasseesDeDepart(margeDeDepart: Centimes, tirages: number[], ecart: number): Centimes[] {
  const MILIEU = 0.5; // constante : centre d'un tirage entre 0 et 1
  return tirages.map((tirage) => Math.round(margeDeDepart + ((tirage - MILIEU) / MILIEU) * ecart * Math.abs(margeDeDepart)));
}

export interface DateDansLAnnee {
  mois: number;
  jour: number;
}

// D-0320 P2 : chacune à sa date, pour que les fermetures ne tombent pas toutes ensemble.
export const estJourDeJugement = (anniversaire: DateDansLAnnee, date: DateDansLAnnee): boolean => anniversaire.mois === date.mois && anniversaire.jour === date.jour;

export const racheterOuFermer = (margeAnnuelleDUneLigneNeuve: Centimes, annuiteDuRachat: Centimes): 'racheter' | 'fermer' =>
  (margeAnnuelleDUneLigneNeuve > annuiteDuRachat ? 'racheter' : 'fermer');

export const departSansRepreneur = (ligne: LigneDeScierie, tirage: number, chances: Record<LigneDeScierie, number>): boolean => tirage < chances[ligne];

export const issueDesEncheresApresDepart = (nombreDOffres: number): 'reprise' | 'fermeture' => (nombreDOffres > 0 ? 'reprise' : 'fermeture');

// D-0317 P2 b : quand les sciages se vendent plus cher qu'au départ, les scieries restantes scient plus.
export const hausseDeCadence = (prixDeVente: Centimes, prixDeDepart: Centimes, hausseMax: number): number => Math.max(0, Math.min(hausseMax, prixDeVente / prixDeDepart - 1));

export interface LotDeLaScierie {
  id: string;
  ou: 'coupe_en_foret' | 'parc_a_grumes';
}

export interface ReactionAuStock {
  achatsMensuelsM3: number;
  previsionA12MoisM3: number;
  lotsRevendables: string[];
}

// D-0317 P4 : une scierie qui voit son stock monter ralentit ses achats et revoit sa prévision à la
// baisse. Elle peut revendre une coupe encore en forêt, jamais le bois arrivé à son parc.
export function reactionAuStock(stockM3: number, stockCibleM3: number, achatsMensuelsPrevusM3: number, previsionA12MoisM3: number, lots: LotDeLaScierie[]): ReactionAuStock {
  if (stockM3 <= stockCibleM3) return { achatsMensuelsM3: achatsMensuelsPrevusM3, previsionA12MoisM3, lotsRevendables: [] };
  const part = stockCibleM3 / stockM3;
  return {
    achatsMensuelsM3: achatsMensuelsPrevusM3 * part,
    previsionA12MoisM3: previsionA12MoisM3 * part,
    lotsRevendables: lots.filter((l) => l.ou === 'coupe_en_foret').map((l) => l.id),
  };
}

// D-0319 P2 : null tant que l'effectif de la ligne n'est pas connu.
export function salariesDUneLigne(ligne: LigneDeScierie, salaries: Record<LigneDeScierie, number | null>, partSaisonnierePetite: number): { permanents: number; saisonniers: number } | null {
  const effectif = salaries[ligne];
  if (effectif === null) return null;
  const saisonniers = ligne === 'petite_ruban' ? effectif * partSaisonnierePetite : 0;
  return { permanents: effectif - saisonniers, saisonniers };
}

// D-0332 P5 : avant l'hiver, elle garde de quoi scier pendant une période humide de durée moyenne, à
// hauteur de la part de ses achats que cette période bloquerait en forêt.
export function cibleDeStockAvantLHiver(cibleDeBaseM3: number, consommationJourM3: number, [dureeMin, dureeMax]: [number, number], partDesAchatsBloquables: number): number {
  const dureeMoyenne = (dureeMin + dureeMax) / 2; // constante : moyenne de deux bornes
  return cibleDeBaseM3 + consommationJourM3 * dureeMoyenne * partDesAchatsBloquables;
}

export const stockDisponible = (stockTotalM3: number, boisBloqueM3: number): number => stockTotalM3 - boisBloqueM3;
