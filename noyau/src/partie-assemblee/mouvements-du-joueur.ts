// L'argent du joueur, poste par poste, pour l'écran des finances (V8, D-0270 point 2) et les
// bilans annuels de son journal (D-0269).

import type { Centimes } from '../argent/argent';
import { anneeDe, positionDansLAnnee, premierJourDuMois } from '../temps/calendrier';
import type { Poste } from './ordres';

const MOIS_GARDES = 12; // constante : D-0270 point 2, la courbe porte sur 12 mois

export interface MouvementDuMois {
  // Premier jour du mois.
  mois: number;
  poste: Poste;
  // Positif : le joueur encaisse.
  montant: Centimes;
}

export interface MouvementsDuJoueur {
  parMois: MouvementDuMois[];
  parAnnee: { annee: number; entrees: Centimes; sorties: Centimes }[];
}

export const AUCUN_MOUVEMENT: MouvementsDuJoueur = { parMois: [], parAnnee: [] };

export function inscrire({ parMois, parAnnee }: MouvementsDuJoueur, jour: number, poste: Poste, montant: Centimes): MouvementsDuJoueur {
  const mois = premierJourDuMois(jour);
  const recents = parMois.filter((m) => rangDuMois(m.mois) > rangDuMois(mois) - MOIS_GARDES);
  const dejaLa = recents.find((m) => m.mois === mois && m.poste === poste);
  const autres = recents.filter((m) => m !== dejaLa);

  const annee = anneeDe(jour);
  const bilan = parAnnee.find((a) => a.annee === annee) ?? { annee, entrees: 0, sorties: 0 };
  const suivant = montant > 0 ? { ...bilan, entrees: bilan.entrees + montant } : { ...bilan, sorties: bilan.sorties - montant };
  return {
    parMois: [...autres, { mois, poste, montant: (dejaLa?.montant ?? 0) + montant }],
    parAnnee: [...parAnnee.filter((a) => a.annee !== annee), suivant],
  };
}

const MOIS_PAR_AN = 12; // constante : calendrier

// Numéro du mois depuis le début de la partie.
export function rangDuMois(jour: number): number {
  return anneeDe(jour) * MOIS_PAR_AN + positionDansLAnnee(jour).mois;
}
