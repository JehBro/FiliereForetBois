// Indice des prix : le seul prix affiché, tiré des transactions (D-0182).
//
// D-0207 M1 : par région et par produit fin. M2 : moyenne des transactions de la
// fenêtre fenetre_indice, pondérée par le volume. M3 : hors ventes à soi-même et hors
// ventes aberrantes (D-0337 P3) ; le gré à gré et les achats du dehors (D-0371 P1) comptent.
// M4 : sans transaction retenue, l'indice garde sa dernière valeur. M7 : les bords comptent.

import type { Centimes } from '../argent/argent';
import { dansLaFenetre } from '../economie/valeur';
import { premierJourDuMois } from '../temps/calendrier';

export interface Transaction {
  id: number;
  produit: string;
  region: string;
  jour: number;
  prixUnitaireCentimes: number;
  volumeM3: number;
  vendeur: number;
  acheteur: number;
  canal?: 'seance' | 'gre_a_gre' | 'contrat';
}

function mediane(prix: Centimes[]): Centimes {
  const tries = [...prix].sort((a, b) => a - b);
  const milieu = Math.floor(tries.length / 2); // constante : milieu d'une liste
  return tries.length % 2 === 1 ? tries[milieu] : (tries[milieu - 1] + tries[milieu]) / 2; // constante : parité, moyenne des deux du milieu
}

// D-0337 P3 : une vente se juge aux autres ventes du même mois. Quand tout le marché s'effondre,
// elles baissent ensemble et comptent ; seule ce mois-là, elle se compare à l'indice précédent.
// [CONTRAT PROPOSÉ] ecartAberrant est relatif : 0,5 = à plus de 50 % de cette référence.
export function venteAberrante(prix: Centimes, prixDesAutresVentesDuMois: Centimes[], indicePrecedent: Centimes, ecartAberrant: number): boolean {
  const reference = prixDesAutresVentesDuMois.length === 0 ? indicePrecedent : mediane(prixDesAutresVentesDuMois);
  return Math.abs(prix - reference) > reference * ecartAberrant;
}

export function indice(
  transactions: Transaction[],
  produit: string,
  region: string,
  jour: number,
  fenetreJours: number,
  indicePrecedent: number,
  ecartAberrant: number,
): number {
  const comparables = transactions.filter(
    (t) =>
      t.produit === produit &&
      t.region === region &&
      t.vendeur !== t.acheteur &&
      dansLaFenetre(t.jour, jour, fenetreJours),
  );
  const duMois = new Map<number, Transaction[]>();
  for (const t of comparables) {
    const mois = premierJourDuMois(t.jour);
    duMois.set(mois, [...(duMois.get(mois) ?? []), t]);
  }
  const retenues = comparables.filter((t) => {
    const autres = duMois.get(premierJourDuMois(t.jour))!.filter((v) => v !== t);
    return !venteAberrante(t.prixUnitaireCentimes, autres.map((v) => v.prixUnitaireCentimes), indicePrecedent, ecartAberrant);
  });
  const volume = retenues.reduce((somme, t) => somme + t.volumeM3, 0);
  if (volume <= 0) return indicePrecedent;
  const valeur = retenues.reduce((somme, t) => somme + t.prixUnitaireCentimes * t.volumeM3, 0);
  return Math.round(valeur / volume);
}
