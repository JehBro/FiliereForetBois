// Indice des prix : le seul prix affiché, tiré des transactions (D-0182).
//
// D-0207 M1 : par région et par produit fin. M2 : moyenne des transactions de la
// fenêtre fenetre_indice, pondérée par le volume. M3 : hors ventes à soi-même et hors
// transactions à plus de ecart_aberrant de l'indice précédent ; le gré à gré compte.
// M4 : sans transaction retenue, l'indice garde sa dernière valeur. M7 : les bords comptent.

import { dansLaFenetre } from '../economie/valeur';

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

// [CONTRAT PROPOSÉ] ecartAberrant est relatif : 0,5 = à plus de 50 % de l'indice précédent.
export function indice(
  transactions: Transaction[],
  produit: string,
  region: string,
  jour: number,
  fenetreJours: number,
  indicePrecedent: number,
  ecartAberrant: number,
): number {
  const ecartMax = indicePrecedent * ecartAberrant;
  const retenues = transactions.filter(
    (t) =>
      t.produit === produit &&
      t.region === region &&
      t.vendeur !== t.acheteur &&
      dansLaFenetre(t.jour, jour, fenetreJours) &&
      Math.abs(t.prixUnitaireCentimes - indicePrecedent) <= ecartMax,
  );
  const volume = retenues.reduce((somme, t) => somme + t.volumeM3, 0);
  if (volume <= 0) return indicePrecedent;
  const valeur = retenues.reduce((somme, t) => somme + t.prixUnitaireCentimes * t.volumeM3, 0);
  return Math.round(valeur / volume);
}
