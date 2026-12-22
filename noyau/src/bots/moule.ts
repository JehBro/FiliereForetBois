// Le moule commun des bots (D-0184, I-0061 §2).
//
// Un bot a, pour chaque chose à acheter ou à vendre, un espoir (le meilleur prix
// qu'il pense obtenir), une limite (le pire qu'il accepte), une urgence entre 0 et 1
// et un caractère tiré à sa création. Son prix va de l'espoir vers la limite selon
// urgence^(1/caractère) (S-0237). Il accepte une offre qui vaut au moins ce prix ;
// sinon il contre-propose ce prix, jamais un partage de l'écart (S-0238).

import { exponentielle, logarithme, puissance } from '../calcul/fonctions';

export type Cote = 'vendeur' | 'acheteur';

export interface Position {
  espoir: number;
  limite: number;
  urgence: number;
  caractere: number;
}

export type Reponse = { action: 'refuse' } | { action: 'accepte' } | { action: 'contre_propose'; prix: number };

export function prixDuMoment(cote: Cote, position: Position): number {
  const { espoir, limite, urgence, caractere } = position;
  if (!(urgence >= 0 && urgence <= 1)) throw new RangeError(`urgence refusée : ${urgence}`);
  if (!(caractere > 0)) throw new RangeError(`caractère refusé : ${caractere}`);
  const concession = puissance(urgence, 1 / caractere);
  // Même écriture pour les deux côtés : l'espoir se rapproche de la limite.
  return auCentime(espoir + (limite - espoir) * concession);
}

export function repondre(cote: Cote, position: Position, offre: number): Reponse {
  const horsLimite = cote === 'vendeur' ? offre < position.limite : offre > position.limite;
  if (horsLimite) return { action: 'refuse' };
  const prix = prixDuMoment(cote, position);
  const auMoinsAussiBonne = cote === 'vendeur' ? offre >= prix : offre <= prix;
  return auMoinsAussiBonne ? { action: 'accepte' } : { action: 'contre_propose', prix };
}

// Au-dessus de l'indice pour un vendeur, en dessous pour un acheteur ; sans indice
// (produit jamais vendu), à partir du prix de départ réel (R07-02 bis).
export function espoir(cote: Cote, indice: number | null, prixDeDepart: number, ecartEspoir: number): number {
  const base = indice ?? prixDeDepart;
  return auCentime(base * (cote === 'vendeur' ? 1 + ecartEspoir : 1 - ecartEspoir));
}

export interface Tirage {
  uniforme(): number;
}

// D-0208 N3 : le caractère est tiré une fois, à la création, uniformément sur le
// logarithme entre min et max. De 0,5 à 2, autant de bots durs que de conciliants,
// et le bot médian vaut 1.
export function caractereALaCreation(caractereMin: number, caractereMax: number, tirage: Tirage): number {
  if (!(caractereMin > 0) || !(caractereMax >= caractereMin)) {
    throw new RangeError(`plage de caractère refusée : ${caractereMin} à ${caractereMax}`);
  }
  const bas = logarithme(caractereMin);
  const haut = logarithme(caractereMax);
  return exponentielle(bas + tirage.uniforme() * (haut - bas));
}

export function urgenceRetenue(urgences: number[]): number {
  return borner(Math.max(0, ...urgences));
}

// D-0204 : au centime le plus proche, la moitié vers le haut. Les formules des bots
// sont continues (puissances, parts) : on calcule la valeur exacte, puis on arrondit une fois.
export function auCentime(montant: number): number {
  return Math.round(montant);
}

export function borner(valeur: number): number {
  return Math.min(1, Math.max(0, valeur));
}
