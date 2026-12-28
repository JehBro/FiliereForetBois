// Propriétaires : décider de couper (D-0184, I-0061 §8).

import { puissance } from '../calcul/fonctions';
import { DIX_MILLIEMES, tauxEnDixMilliemes } from '../argent/argent';

const MOIS_EN_CINQ_ANS = 60; // constante : le taux de récolte observé porte sur 5 ans (S-0081, S-0083)

// Probabilité mensuelle qui, tenue 60 mois, redonne le taux observé sur 5 ans.
export function probabiliteMensuelleDeBase(tauxCinqAns: number): number {
  if (!(tauxCinqAns >= 0 && tauxCinqAns < 1)) throw new RangeError(`taux sur 5 ans refusé : ${tauxCinqAns}`);
  return 1 - puissance(1 - tauxCinqAns, 1 / MOIS_EN_CINQ_ANS);
}

// Un prix au-dessus de la moyenne longue pousse à couper (sens S-0083).
export function facteurPrix(indice: number, moyenneLongue: number, sensibilite: number): number {
  if (!(indice > 0) || !(moyenneLongue > 0)) throw new RangeError('indice et moyenne longue doivent être positifs');
  return puissance(indice / moyenneLongue, sensibilite);
}

// Facteurs : mûr ou jeune, prix, besoin d'argent, document de gestion, traits du propriétaire.
export function probabiliteDuMois(base: number, facteurs: number[]): number {
  return facteurs.reduce((probabilite, facteur) => probabilite * facteur, base);
}

// A3, A4 et forêt publique : un an de report sous la moyenne, un an d'avance au-dessus,
// au-delà de la tolérance ; jamais plus loin que le décalage maximal. + = report.
export function decalageDuPlan(
  decalageActuel: number,
  indice: number,
  moyenneLongue: number,
  tolerance: number,
  decalageMaxAns: number,
): number {
  // Comparaison en entiers (dix-millièmes) : pile à la tolérance, le plan ne bouge pas.
  const ecart = (indice - moyenneLongue) * DIX_MILLIEMES;
  const seuil = moyenneLongue * tauxEnDixMilliemes(tolerance);
  let decalage = decalageActuel;
  if (ecart < -seuil) decalage += 1;
  else if (ecart > seuil) decalage -= 1;
  return Math.max(-decalageMaxAns, Math.min(decalageMaxAns, decalage));
}

// A1 coupe d'abord son bois de chauffage ; il ne vend à un professionnel que bien payé.
export function a1AccepteLaSollicitation(offre: number, estimation: number, primeSollicitation: number): boolean {
  return offre * DIX_MILLIEMES > estimation * tauxEnDixMilliemes(1 + primeSollicitation);
}

// D-0293 P11 : les petits propriétaires acceptent le retard de la régénération.
export function payeLeDegagement(archetype: 'A1' | 'A2' | 'A3' | 'A4' | 'publique'): boolean {
  return archetype !== 'A1' && archetype !== 'A2';
}

// D-0337 P5, D-0343 P3 : qui n'a pas vendu tous ses lots garde la même part de ses nouvelles coupes
// pour plus tard. Un bois menacé n'attend pas.
export const partDesNouvellesCoupesReportee = (partDesLotsInvendus: number, boisMenace: boolean): number => (boisMenace ? 0 : partDesLotsInvendus);

// Une grande forêt (A3, A4, publique) n'attend que là où un lot n'est pas parti.
export const coupeDeLUniteReportee = (lotInvenduDansLUnite: boolean, boisMenace: boolean): boolean => lotInvenduDansLUnite && !boisMenace;
