// Les finances et les scores du joueur (V8, D-0270) : textes et nombres, sans dessin.

import type { SimulationDePret, VueDesFinances } from '../../../noyau/src/partie-assemblee/vue-des-finances';
import { dateEnClair, nomDuMois, type DateDeJeu } from './bassin';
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
  vente_de_foret: 'Ventes de forêts',
  frais_de_vente: 'Frais de vente de forêts',
  pret_recu: 'Prêts reçus',
  echeance_de_pret: 'Échéances de prêt',
  remboursement_de_pret: 'Remboursement après saisie',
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

export function phraseDuPlafond({ emprunts: { partDesActifs, capaciteCentimes, impayeCentimes } }: Finances): string {
  if (impayeCentimes > 0) return 'La banque ne prête plus tant qu’une échéance est en retard.';
  const regle = `La banque prête au plus ${enPourCent(partDesActifs)} de la valeur de vos biens, dettes comprises.`;
  const achat = 'Un prêt pour acheter une forêt se demande avec l’offre, sur la fiche de la parcelle : la forêt achetée compte alors dans vos biens.';
  return capaciteCentimes === 0 ? `${regle} ${achat}` : `${regle} Elle vous prêterait encore ${montantExact(capaciteCentimes)}. ${achat}`;
}

export type Emprunts = Finances['emprunts'];

export function lignesDuPret({ signeLe, montantCentimes, restantDuCentimes, tauxAnnuel, dureeAnnees, prochaineEcheance: { jour, montantCentimes: echeance } }: Emprunts['prets'][number]): string[] {
  return [dateEnClair(signeLe), montantExact(montantCentimes), `${enPourCent(tauxAnnuel, 2)} sur ${dureeAnnees} ans`, montantExact(restantDuCentimes), `${montantExact(echeance)} le ${dateEnClair(jour)}`];
}

export function phraseDuRetard({ impayeCentimes, saisieLe }: Pick<Emprunts, 'impayeCentimes' | 'saisieLe'>): string {
  const retard = `Vous devez ${montantExact(impayeCentimes)} d’échéances en retard. La somme sera prise dès que votre caisse le permet.`;
  return saisieLe === null ? retard : `${retard} Sinon, la banque saisira une forêt le ${dateEnClair(saisieLe)}.`;
}

export const phraseDuCarbone = ({ carboneTonnes }: Finances) => `${carboneTonnes.toLocaleString('fr-FR')} tonnes de CO₂`;

export function phraseDuPret({ mensualiteCentimes, dureeAnnees, tauxAnnuel, coutCentimes }: SimulationDePret): string {
  return `${montantExact(mensualiteCentimes)} par mois de jeu pendant ${dureeAnnees} ans, au taux de ${enPourCent(tauxAnnuel, 2)} par an. Le prêt coûte ${montantExact(coutCentimes)} d’intérêts en tout.`;
}
