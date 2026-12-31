// Indice des prix : le seul prix affiché, tiré des transactions (D-0182).
//
// D-0207 M1 : par région et par produit fin. M2 : moyenne des transactions de la
// fenêtre fenetre_indice, pondérée par le volume. M3 : hors ventes à soi-même et hors
// ventes aberrantes (D-0337 P3, D-0374 P3) ; le gré à gré et les achats du dehors (D-0371 P1) comptent.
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

export interface AutreVente {
  prix: Centimes;
  volumeM3: number;
}

// D-0374 P3 : chaque m³ compte autant. Les ventes rangées par prix, le premier où le cumul atteint la
// moitié du volume : une grosse vente à bas prix pèse plus que vingt petites.
function medianeEnM3(ventes: AutreVente[]): Centimes {
  const triees = [...ventes].sort((a, b) => a.prix - b.prix);
  const moitie = triees.reduce((s, { volumeM3 }) => s + volumeM3, 0) / 2; // constante : une moitié
  let cumul = 0;
  return triees.find(({ volumeM3 }) => (cumul += volumeM3) >= moitie)!.prix;
}

// D-0337 P3 : une vente se juge aux autres ventes du même mois. Quand tout le marché s'effondre,
// elles baissent ensemble et comptent ; seule ce mois-là, elle se compare à l'indice précédent.
// [CONTRAT PROPOSÉ] ecartAberrant est relatif : 0,5 = à plus de 50 % de cette référence.
export function venteAberrante(prix: Centimes, autresVentesDuMois: AutreVente[], indicePrecedent: Centimes, ecartAberrant: number): boolean {
  const reference = autresVentesDuMois.length === 0 ? indicePrecedent : medianeEnM3(autresVentesDuMois);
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
    return !venteAberrante(t.prixUnitaireCentimes, autres.map((v) => ({ prix: v.prixUnitaireCentimes, volumeM3: v.volumeM3 })), indicePrecedent, ecartAberrant);
  });
  const volume = retenues.reduce((somme, t) => somme + t.volumeM3, 0);
  if (volume <= 0) return indicePrecedent;
  const valeur = retenues.reduce((somme, t) => somme + t.prixUnitaireCentimes * t.volumeM3, 0);
  return Math.round(valeur / volume);
}
