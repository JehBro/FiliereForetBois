// Comment une scierie bot disparaît (D-0316 P3) : sa ligne est usée et ne vaut pas d'être
// remplacée, ou son dirigeant part et personne ne la reprend.

import type { Centimes } from '../argent/argent';

export type LigneDeScierie = 'grande_canter' | 'moyenne' | 'petite_ruban';

export const ligneEnFinDeVie = (margeAnnuelle: Centimes): boolean => margeAnnuelle < 0;

export const racheterOuFermer = (margeAnnuelleDUneLigneNeuve: Centimes, annuiteDuRachat: Centimes): 'racheter' | 'fermer' =>
  (margeAnnuelleDUneLigneNeuve > annuiteDuRachat ? 'racheter' : 'fermer');

export const departSansRepreneur = (ligne: LigneDeScierie, tirage: number, chances: Record<LigneDeScierie, number>): boolean => tirage < chances[ligne];

export const issueDesEncheresApresDepart = (nombreDOffres: number): 'reprise' | 'fermeture' => (nombreDOffres > 0 ? 'reprise' : 'fermeture');
