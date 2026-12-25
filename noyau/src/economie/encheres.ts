// Les enchères d'un bien saisi (D-0315 P3, D-0316 P2) : pas de mise à prix, la meilleure offre
// gagne. Le produit rembourse la dette, le reste de la dette court, le surplus revient au saisi.

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { prixDOccasion } from './actifs';
import { venteDeLaForetSaisie } from './patrimoine';

export interface Enchere {
  acheteur: string;
  montant: Centimes;
}

export interface VenteAuxEncheres {
  acheteur: string;
  prix: Centimes;
  resteDu: Centimes;
  surplusAuProprietaire: Centimes;
}

// D-0317 P6 : les bots n'investissent pas encore dans les scieries.
export const peutEnchererSurUneScierie = (qui: 'joueur' | 'bot'): boolean => qui === 'joueur';

// D-0321 P5 : la limite de capacité du bassin ne vaut que pour les scieries du premier jour.
export const joueurPeutInstallerUneGrandeLigne = (dejaUneDansLeBassin: boolean): boolean => !dejaUneDansLeBassin;

// D-0322 P7 a : le terrain s'achète à part, à sa part du prix neuf.
export const prixDuTerrainDUneGrandeLigne = (prixNeuf: Centimes, partTerrain: number): Centimes => appliquerTaux(prixNeuf, tauxEnDixMilliemes(partTerrain));

// D-0322 P7 b : à la commande, à mi-parcours et à la mise en service ; le dernier versement solde le prix.
export function paiementsDesTravauxDUneGrandeLigne(prix: Centimes, [commande, miParcours]: [number, number, number], dureeMois: number): { mois: number; montant: Centimes }[] {
  const [premier, deuxieme] = [commande, miParcours].map((part) => appliquerTaux(prix, tauxEnDixMilliemes(part)));
  const milieu = Math.round(dureeMois / 2); // constante : la moitié du chantier
  return [{ mois: 0, montant: premier }, { mois: milieu, montant: deuxieme }, { mois: dureeMois, montant: prix - premier - deuxieme }];
}

// D-0322 P7 c : seule la trésorerie le limite.
export const joueurPeutAcheterUneAutreScierie = (_dejaPossedees: number): boolean => true;

// D-0326 P5 : pas d'achat d'occasion en janvier.
export const joueurPeutAcheterDOccasion = (): boolean => false;

// D-0234 A3 : reprend une scierie dont personne n'a voulu.
const ACHETEUR_D_OCCASION = 'acheteur_d_occasion';

// À montant égal, la première reçue. null : aucune offre.
export function meilleureOffre<T extends Enchere>(offres: T[]): T | null {
  return offres.reduce<T | null>((meilleure, offre) => (meilleure === null || offre.montant > meilleure.montant ? offre : meilleure), null);
}

function vendre({ acheteur, montant }: Enchere, dette: Centimes): VenteAuxEncheres {
  const { resteDu, surplusAuJoueur } = venteDeLaForetSaisie(montant, dette);
  return { acheteur, prix: montant, resteDu, surplusAuProprietaire: surplusAuJoueur };
}

export function encheresDUneScierieSaisie(offres: Enchere[], valeurComptable: Centimes, decoteOccasion: number, dette: Centimes): VenteAuxEncheres {
  return vendre(meilleureOffre(offres) ?? { acheteur: ACHETEUR_D_OCCASION, montant: prixDOccasion(valeurComptable, decoteOccasion) }, dette);
}

export function encheresDUneForetSaisie(offres: Enchere[], dette: Centimes): ({ issue: 'vendue' } & VenteAuxEncheres) | { issue: 'marche_des_forets' } {
  const offre = meilleureOffre(offres);
  return offre === null ? { issue: 'marche_des_forets' } : { issue: 'vendue', ...vendre(offre, dette) };
}
