// Les finances et les scores du joueur (V8, D-0270) : textes et nombres, sans dessin.

import type { SimulationDePret, VueDesFinances } from '../../../noyau/src/partie-assemblee/vue-des-finances';
import { dateEnClair, nomDuMois, type DateDeJeu } from './bassin';
import { ecart, montantExact } from './montants';

export type Finances = VueDesFinances<DateDeJeu>;
type Poste = Finances['aVenir'][number]['poste'];

const POSTES: Record<Poste, string> = {
  vente_de_bois: 'Ventes de bois',
  commission_de_gestion: 'Gestion des forêts des autres',
  remuneration_du_gestionnaire: 'Part du gestionnaire de mes forêts',
  contributions: 'Contributions sur les ventes (CVO)',
  replantation: 'Replantation',
  aide_a_la_replantation: 'Aide à la replantation',
  achat_de_foret: 'Achat de forêts',
  frais_d_achat: 'Taxes et notaire',
  expertise: 'Expertises',
  impots: 'Impôts et cotisations des forêts',
  achat_de_scierie: 'Achat d’une scierie',
  achat_de_ligne: 'Ligne de sciage neuve',
  vente_de_scierie: 'Scierie revendue par la banque',
  aide_au_depart: 'Aide au départ du scieur',
  achat_de_bois: 'Achats de bois pour la scierie',
  travaux_en_foret: 'Travaux en forêt',
  transport: 'Transport',
  sciage: 'Coûts de sciage',
  sechage: 'Énergie des séchoirs',
  salaires: 'Salaires',
  entretien: 'Entretien des machines, des camions et des lignes',
  achat_de_machines: 'Achat de machines',
  vente_de_machines: 'Vente de machines d’occasion',
  vente_de_camion: 'Vente de camions d’occasion',
  licenciements: 'Départ de salariés',
  aide_aux_machines: 'Aide à l’achat de machines',
  achat_de_camion: 'Achat de camions',
  achat_de_terrain: 'Achat de terrain pour un dépôt',
  vente_de_terrain: 'Vente d’un terrain de dépôt',
  achat_de_depot: 'Aménagement de mes dépôts',
  vente_de_depot: 'Vente de l’équipement d’un dépôt',
  aide_au_stockage: 'Aide au stockage du bois tombé',
  renforcement_de_desserte: 'Pistes changées en routes',
  entretien_de_la_desserte: 'Entretien des routes forestières',
  depot: 'Garde et manutention au dépôt',
  vente_de_voyages: 'Voyages vendus',
  frais_des_camions: 'Frais de route de mes camions',
  vente_de_sciages: 'Ventes de sciages',
  vente_de_connexes: 'Ventes de connexes',
  vente_de_bois_d_industrie: 'Ventes de bois d’industrie',
  vente_de_bois_abattu: 'Ventes de bois coupé',
  cvo_de_la_scierie: 'Contribution de la scierie (CVO)',
  impot_sur_les_societes: 'Impôt sur les bénéfices',
  degagement: 'Dégagement des jeunes plants',
  amende: 'Amendes',
  prime_d_assurance: 'Assurance de mes forêts',
  debroussaillement: 'Débroussaillement de mes forêts',
  certification: 'Certification de mes forêts',
  plan_de_gestion: 'Plan de gestion de mes forêts',
  chaine_de_controle: 'Certification de mon entreprise',
  indemnite_d_assurance: 'Indemnités d’assurance',
  achat_de_carte: 'Achats de cartes',
  collection_complete: 'Collections de cartes complètes',
  penalite_de_contrat: 'Pénalités de contrat',
  penalite_de_commande: 'Pénalités de commande de sciages',
  achat_de_sciages: 'Achat de sciages à un négociant',
  penalite_de_retard: 'Pénalités pour coupe non commencée',
  relance: 'Aide de relance',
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
  return `Il vous reste ${montantExact(creancesCentimes)} à encaisser sur vos ventes, à toute échéance.`;
}

const enPourCent = (part: number, decimales = 0) => `${(part * 100).toLocaleString('fr-FR', { maximumFractionDigits: decimales })} %`;

export function phraseDuPlafond({ emprunts: { partDesActifs, capaciteCentimes, impayeCentimes } }: Finances): string {
  if (impayeCentimes > 0) return 'La banque ne prête plus tant qu’une échéance est en retard.';
  const regle = `La banque prête au plus ${enPourCent(partDesActifs)} de la valeur de vos biens, dettes comprises.`;
  const achat = 'Un prêt pour acheter une forêt ou une scierie se demande avec l’offre : le bien acheté compte alors dans vos biens.';
  return capaciteCentimes === 0 ? `${regle} ${achat}` : `${regle} Elle vous prêterait encore ${montantExact(capaciteCentimes)}. ${achat}`;
}

export type Emprunts = Finances['emprunts'];

const enAnnees = (n: number) => `${n} an${n > 1 ? 's' : ''}`;

export function lignesDuPret({ nature, signeLe, montantCentimes, restantDuCentimes, tauxAnnuel, dureeAnnees, prochaineEcheance: { jour, montantCentimes: echeance } }: Emprunts['prets'][number]): string[] {
  return [nature === 'pret' ? 'Prêt' : 'Crédit de trésorerie', dateEnClair(signeLe), montantExact(montantCentimes), `${enPourCent(tauxAnnuel, 2)} sur ${enAnnees(dureeAnnees)}`, montantExact(restantDuCentimes), `${montantExact(echeance)} le ${dateEnClair(jour)}`];
}

export function phraseDuRetard({ impayeCentimes, saisieLe }: Pick<Emprunts, 'impayeCentimes' | 'saisieLe'>): string {
  const retard = `Vous devez ${montantExact(impayeCentimes)} d’échéances en retard. La somme sera prise dès que votre caisse le permet.`;
  return saisieLe === null ? retard : `${retard} Sinon, la banque saisira un de vos biens le ${dateEnClair(saisieLe)}.`;
}

export function dateDuPaiement({ jour, jusquAu }: Finances['aVenir'][number]): string {
  return jusquAu === null ? dateEnClair(jour) : `${dateEnClair(jour)} au ${dateEnClair(jusquAu)}`;
}

// Ce qui compose la valeur nette, caisse comprise.
export function detailDeLaValeurNette({ tresorerieCentimes, patrimoine, scieries, materielCentimes, depotCentimes, desserteCentimes, boisAcheteCentimes, creancesCentimes, boisAPayerCentimes, emprunts: { prets, impayeCentimes } }: Finances): string {
  const forets = patrimoine.reduce((s, f) => s + f.valeurDeMarcheCentimes, 0);
  const dettes = prets.reduce((s, x) => s + x.restantDuCentimes, impayeCentimes + boisAPayerCentimes);
  const parts: [number, (montant: string) => string][] = [
    [scieries.reduce((s, x) => s + x.valeurComptableCentimes, 0), (m) => `${m} de scierie${scieries.length > 1 ? 's' : ''}`],
    [materielCentimes, (m) => `${m} de machines et de camions`],
    [depotCentimes, (m) => `${m} de dépôts`],
    [desserteCentimes, (m) => `${m} de routes forestières`],
    [boisAcheteCentimes, (m) => `${m} de bois acheté`],
    [creancesCentimes, (m) => `${m} de ventes à encaisser`],
    [dettes, (m) => `moins ${m} de dettes`],
  ];
  return [`${montantExact(tresorerieCentimes)} en caisse`, `${montantExact(forets)} de forêts`, ...parts.flatMap(([m, phrase]) => (m === 0 ? [] : [phrase(montantExact(m))]))].join(', ');
}

export const phraseDuCarbone = ({ carboneTonnes }: Finances) => `${carboneTonnes.toLocaleString('fr-FR')} tonnes de CO₂`;

export function phraseDuPret({ mensualiteCentimes, dureeAnnees, tauxAnnuel, coutCentimes }: SimulationDePret): string {
  return `${montantExact(mensualiteCentimes)} par mois de jeu pendant ${dureeAnnees} ans, au taux de ${enPourCent(tauxAnnuel, 2)} par an. Le prêt coûte ${montantExact(coutCentimes)} d’intérêts en tout.`;
}
