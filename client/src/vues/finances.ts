// Les finances et les scores du joueur (V8, D-0270) : textes et nombres, sans dessin.

import type { SimulationDePret, VueDesFinances } from '../../../noyau/src/partie-assemblee/vue-des-finances';
import { nomDuMois, type DateDeJeu } from './bassin';
import { ecart, montantExact } from './montants';

export type Finances = VueDesFinances<DateDeJeu>;
type Poste = Finances['aVenir'][number]['poste'];

const POSTES: Record<Poste, string> = {
  vente_de_bois: 'Ventes de bois',
  contributions: 'Contributions sur les ventes (CVO)',
  replantation: 'Replantation',
  achat_de_foret: 'Achat de forêts',
  frais_d_achat: 'Taxes et notaire',
  expertise: 'Expertises',
  impots: 'Impôts des forêts',
};

export const nomDuPoste = (poste: Poste) => POSTES[poste];

export interface MoisEnClair {
  titre: string;
  lignes: { nom: string; entree: string; sortie: string }[];
  solde: string;
}

export function moisEnClair({ mois, mouvements }: Finances['mois'][number]): MoisEnClair {
  const lignes = [...mouvements].sort((a, b) => b.montantCentimes - a.montantCentimes).map(({ poste, montantCentimes: m }) => ({
    nom: nomDuPoste(poste),
    entree: m > 0 ? montantExact(m) : '',
    sortie: m < 0 ? montantExact(-m) : '',
  }));
  return { titre: `${nomDuMois(mois)}, année ${mois.annee}`, lignes, solde: ecart(mouvements.reduce((s, m) => s + m.montantCentimes, 0)) };
}

const MOIS_ABREGES = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

// Un point par premier du mois, puis aujourd'hui.
export const repereDeLaCourbe = ({ mois }: DateDeJeu, estAujourdhui: boolean) => (estAujourdhui ? 'auj.' : MOIS_ABREGES[mois - 1]);

export function phraseDesReserves({ tresorerieCentimes, disponibleCentimes }: Finances): string | null {
  const reserve = tresorerieCentimes - disponibleCentimes;
  return reserve > 0 ? `dont ${montantExact(reserve)} réservés pour vos achats en cours` : null;
}

export function phraseDesCreances({ creancesCentimes }: Finances): string {
  if (creancesCentimes === 0) return 'Aucune vente en attente de paiement.';
  return `Il vous reste ${montantExact(creancesCentimes)} à encaisser sur vos ventes de bois, à toute échéance.`;
}

const enPourCent = (part: number, decimales = 0) => `${(part * 100).toLocaleString('fr-FR', { maximumFractionDigits: decimales })} %`;

export function phraseDuPlafond({ emprunts: { partDesActifs, plafondCentimes } }: Finances): string {
  const regle = `La banque prête au plus ${enPourCent(partDesActifs)} de la valeur de vos biens, bien acheté avec le prêt compris.`;
  return plafondCentimes === 0 ? regle : `${regle} Avec vos forêts d’aujourd’hui : ${montantExact(plafondCentimes)}.`;
}

export function phraseDuPret({ mensualiteCentimes, dureeAnnees, tauxAnnuel, coutCentimes }: SimulationDePret): string {
  return `${montantExact(mensualiteCentimes)} par mois de jeu pendant ${dureeAnnees} ans, au taux de ${enPourCent(tauxAnnuel, 2)} par an. Le prêt coûte ${montantExact(coutCentimes)} d’intérêts en tout.`;
}
