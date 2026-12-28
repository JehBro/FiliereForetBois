// La boutique (D-0312) : tout le parcours d'un achat, sauf le paiement. Le jeu est gratuit ; on
// ne demande jamais une donnée de paiement.

import { ETAPES_D_ACHAT, FORMULES_D_ACHAT, MOYENS_DE_PAIEMENT, type Etape, type Formule, type Moyen } from '../../../noyau/src/economie/boutique';
import type { OffreBoutique } from '../../../noyau/src/economie/parts-du-score';

export type Produit = 'scenario' | 'region' | 'cosmetique' | 'credits' | 'abonnement';

export const etapesDuParcoursDAchat = (): Etape[] => [...ETAPES_D_ACHAT];
export const formulesDAchat = (): Formule[] => [...FORMULES_D_ACHAT];
export const moyensDePaiement = (): Moyen[] => [...MOYENS_DE_PAIEMENT];

// Ce que le joueur choisit à chaque étape : rien ne se saisit au clavier.
const CHAMPS: Partial<Record<Etape, string[]>> = { boutique: ['offre'], formule: ['formule'], moyen_de_paiement: ['moyen'] };
export const champsDemandes = (etape: string): string[] => CHAMPS[etape as Etape] ?? [];

export const offreBoutiqueParDefaut = (): OffreBoutique => 'sans_avantage';

const MERCI = 'Merci d’être allé jusqu’ici : pour l’instant le jeu est 100 % gratuit.';
// Tant que l'adresse de soutien n'est pas connue, on ne promet pas de lien.
export const fenetreDeRemerciement = <Lien extends string | null>(lienSoutien: Lien): { texte: string; lien: Lien } =>
  ({ texte: lienSoutien === null ? MERCI : `${MERCI} Mais si vous voulez nous aider, rendez-vous sur`, lien: lienSoutien });

// Ce que le serveur lit dans le fichier de paramètres ; un prix peut ne pas être fixé.
export interface Boutique {
  offre: OffreBoutique;
  prixEuros: Record<string, number | null>;
  lienSoutien: string | null;
}

const PRODUITS: Record<Produit, { nom: string; description: string }> = {
  scenario: { nom: 'Un scénario', description: 'Une situation de départ à jouer et à rejouer, avec ses propres défis.' },
  region: { nom: 'Une région', description: 'Une région ajoutée après le lancement, avec ses forêts et ses scieries. Les six premières restent gratuites.' },
  cosmetique: { nom: 'Un habillage', description: 'Une livrée de camions, une enseigne ou des couleurs de scierie. Il change l’apparence du jeu, jamais les règles.' },
  credits: { nom: 'Des crédits de jeu', description: 'De l’argent du jeu. Il est compté à part dans votre score et ne compte dans aucun classement.' },
  abonnement: { nom: 'L’abonnement « Soutien »', description: 'Plusieurs parties en parallèle, un historique long à exporter, des statistiques détaillées et les nouvelles régions en avance. Aucun avantage sur l’économie du jeu ni sur le score.' },
};
export const FORMULES: Record<Formule, string> = { ponctuel: 'Achat unique', mensuel: 'Abonnement au mois', annuel: 'Abonnement à l’année' };
export const MOYENS: Record<Moyen, string> = { carte: 'Carte bancaire', paypal: 'PayPal' };

export const offresDeLaBoutique = (offre: OffreBoutique): Produit[] => ['scenario', 'region', 'cosmetique', ...(offre === 'avec_credits' ? (['credits'] as const) : []), 'abonnement'];
// D-0342 P1 : les régions du lancement sont gratuites.
export const regionPayante = (region: string, regionsDeLancement: string[]): boolean => !regionsDeLancement.includes(region);
export const nomDuProduit = (produit: Produit): string => PRODUITS[produit].nom;
export const descriptionDuProduit = (produit: Produit): string => PRODUITS[produit].description;
export const formulesDuProduit = (produit: Produit): Formule[] => (produit === 'abonnement' ? ['mensuel', 'annuel'] : ['ponctuel']);

// En € TTC, tel que le fichier le donne.
export const prixAffiche = (offre: string, prixBoutique: Record<string, number | null>): number | null => prixBoutique[offre] ?? null;

export function texteDuPrix({ prixEuros }: Boutique, produit: Produit, formule: Formule): string {
  const prix = prixAffiche(produit === 'abonnement' ? `abonnement_${formule}` : produit, prixEuros);
  if (prix === null) return 'prix pas encore fixé';
  const euros = prix.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
  return formule === 'mensuel' ? `${euros} par mois` : formule === 'annuel' ? `${euros} par an` : euros;
}
