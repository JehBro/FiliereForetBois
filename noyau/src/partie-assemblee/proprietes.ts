// À qui sont les forêts aujourd'hui, et ce que le marché des forêts retient d'un jour à
// l'autre. Le bassin donne les propriétaires du départ ; la partie ne garde que les
// unités qui ont changé de main.

import type { AutomatiqueDesCoupes, CoupeAuCalendrier } from './calendrier-de-coupes';
import type { CertificationDeForet } from './certifications-des-forets';
import type { AssuranceDeForet } from './assurances-des-forets';
import type { ForetDebroussaillee } from './debroussaillement-des-forets';
import type { EtatDeLaGestion } from './gestion-pour-autrui';
import type { Centimes } from '../argent/argent';
import type { Chablis } from '../foret/chablis';
import type { VolumeParHa } from '../foret/grandeurs';
import type { EtatDuPlan } from './plan-de-gestion';
import type { Serie } from './series-de-forets';
import { proprietaireDuJoueur, type Proprietaire } from './unites-du-monde';
import type { Monde } from './monde';

export interface Annonce {
  unite: number;
  vendeur: string;
  depuis: number;
  // Ce que la forêt vaut aux yeux de son vendeur, le jour de la mise en vente.
  estimation: Centimes;
  // Celui d'une forêt que le joueur vend lui-même (U-0045) : il ne le quitte pas.
  prixMinimum?: Centimes;
}

// Un prêt demandé à la banque : pour lui-même, ou pour payer une forêt (D-0256).
export interface PretDemande {
  montant: Centimes;
  dureeAnnees: number;
}

export interface Promesse {
  unite: number;
  vendeur: string;
  // Le joueur, ou un bot qui place son argent (D-0304 P7).
  acheteur: string;
  prix: Centimes;
  frais: Centimes;
  signatureLe: number;
  // Versé le jour de la signature ; toujours null pour un bot.
  pret: PretDemande | null;
  // Un titulaire d'un droit de priorité prendra la vente ce jour-là (D-0163 J1). L'acheteur
  // ne le sait pas d'avance.
  priorite: { acheteur: string; jour: number } | null;
}

export interface Negociation {
  unite: number;
  jour: number;
  offre: Centimes;
  // Contre-propositions déjà reçues ; null : le vendeur a refusé, il faut attendre.
  echanges: number | null;
  contreProposition: Centimes | null;
}

// Photo d'un peuplement, faite par l'expert le jour de sa visite (D-0302 point 3).
export interface Expertise {
  jour: number;
  ageJours: number | null;
  // Avec l'erreur d'estimation de D-0205.
  volumeParClasse: VolumeParHa[];
  // Arbres au sol ou morts ce jour-là.
  chablis?: Chablis[];
}

export type NomDeNouvelle =
  | 'expertise_rendue' | 'offre_acceptee' | 'offre_refusee' | 'contre_proposition' | 'foret_achetee'
  | 'priorite_exercee' | 'signature_impossible' | 'coupe_mise_en_vente' | 'coupe_au_calendrier' | 'coupe_du_calendrier_impossible' | 'coupe_autorisation_refusee'
  | 'coupe_vendue' | 'coupe_invendue' | 'contrat_signe' | 'contrat_mal_livre' | 'contrat_rompu' | 'contrat_termine' | 'carte_gagnee' | 'collection_complete' | 'commande_sans_effet' | 'commande_en_retard' | 'foret_vendue_a_un_autre' | 'annonce_retiree'
  | 'foret_mise_en_vente' | 'foret_retiree_de_la_vente' | 'acheteur_de_foret_trouve' | 'foret_vendue' | 'vente_de_foret_annulee'
  | 'versement_recu' | 'replantation_payee' | 'pret_signe' | 'pret_rembourse' | 'echeance_impayee' | 'foret_saisie'
  | 'foret_saisie_vendue' | 'scierie_achetee' | 'ligne_remplacee' | 'ligne_commandee' | 'scierie_a_l_arret' | 'panne_de_ligne' | 'sciages_achetes' | 'ligne_en_service' | 'scierie_saisie' | 'scierie_saisie_vendue' | 'scierie_aux_encheres' | 'enchere_deposee' | 'scierie_fermee' | 'encheres_sans_offre' | 'bois_achete' | 'relance_recue'
  | 'equipe_achetee' | 'salarie_embauche' | 'equipe_complete' | 'equipe_revendue' | 'equipe_saisie' | 'camion_revendu' | 'camion_saisi'
  | 'offre_de_coupe_acceptee' | 'offre_de_coupe_refusee' | 'contre_proposition_de_coupe' | 'offre_de_coupe_perdue'
  | 'bois_abattu_vendu' | 'bois_abattu_sans_acheteur' | 'bois_vendu_hors_du_bassin' | 'bois_propose_a_l_industrie'
  | 'coupe_exploitee' | 'impot_paye' | 'perte_reportee' | 'coupe_en_retard' | 'coupe_perdue' | 'coupe_rendue'
  | 'tempete' | 'scolytes' | 'incendie' | 'degagement_a_decider' | 'degagement_commande' | 'aide_a_demander' | 'aide_accordee' | 'assurance_souscrite' | 'assurance_terminee' | 'assurance_impayee' | 'debroussaillement_fait' | 'debroussaillement_termine' | 'debroussaillement_impaye' | 'indemnite_recue' | 'vol_au_bord_de_la_route'
  | 'foret_certifiee_pefc' | 'foret_certifiee_fsc' | 'coupe_hors_certification' | 'certification_suspendue' | 'certification_terminee' | 'certification_impayee'
  | 'gestion_prise' | 'entreprise_certifiee' | 'certificat_termine' | 'certificat_impaye' | 'gestion_preavis' | 'gestion_terminee' | 'gestion_rompue' | 'commission_recue' | 'gestion_confiee' | 'gestion_a_reprendre' | 'gestion_reprise' | 'coupe_du_gestionnaire'
  | 'plan_depose' | 'plan_agree' | 'avenant_depose' | 'avenant_agree' | 'avenant_sans_effet' | 'plan_termine'
  | 'forets_reunies' | 'foret_decoupee' | 'foret_detachee'
  | 'passage_en_irregulier' | 'passage_en_regulier' | 'coupe_sans_autorisation' | 'amende_payee'
  | 'depot_a_autoriser' | 'depot_ouvert' | 'depot_revendu' | 'depot_saisi' | 'desserte_renforcee' | 'bois_bloque_sur_piste'
  | 'scenario_termine'
  | 'livraison_demandee' | 'coupe_livree' | 'livraison_impossible'
  | 'camions_reserves' | 'reservation_annulee' | 'camion_reparti_vide'
  | 'camion_achete' | 'deuxieme_camion_achete' | 'premier_voyage_vendu' | 'semaine_de_voyages_remplie';

// Ce qui fait atteindre un objectif de départ (D-0261). Les autres objectifs demandent des écrans
// à venir, ou une consigne que le joueur règle lui-même.
export const OBJECTIFS_ATTEINTS_PAR: Partial<Record<NomDeNouvelle, string[]>> = {
  foret_achetee: ['acheter_foret'],
  coupe_mise_en_vente: ['commander_coupe'],
  coupe_vendue: ['vendre_premiere_coupe'],
  scierie_achetee: ['acheter_petite_scierie'],
  equipe_complete: ['monter_son_equipe'],
  camion_achete: ['acheter_camion'],
  premier_voyage_vendu: ['vendre_premier_voyage'],
  semaine_de_voyages_remplie: ['remplir_une_semaine'],
  deuxieme_camion_achete: ['acheter_deuxieme_camion'],
  bois_achete: ['acheter_lot_de_grumes', 'acheter_coupe_sur_pied'],
  coupe_exploitee: ['faire_exploiter'],
  bois_abattu_vendu: ['vendre_par_qualite'],
  foret_certifiee_pefc: ['obtenir_pefc'],
};

// Ce qui est arrivé au joueur, pour sa fiche de parcelle puis son journal.
export interface Nouvelle {
  jour: number;
  // null : la nouvelle ne parle pas d'une parcelle (un prêt, une échéance).
  unite: number | null;
  // Rang de la scierie dont parle la nouvelle.
  scierie?: number;
  // Numéro de l'équipe du joueur.
  equipe?: number;
  nom: NomDeNouvelle;
  montant?: Centimes;
}

export interface DegagementADecider {
  unite: number;
  cout: Centimes;
  // Jour où la plantation se paie : passé ce jour, sans réponse, personne ne dégage.
  jusquAu: number;
}

// L'aide à replanter une forêt détruite, que le joueur n'a pas encore demandée (U-0154, D-0348 P1).
export interface DossierDAide {
  unite: number;
  montant: Centimes;
  // L'aide se verse quand les travaux sont finis.
  travauxFinisLe: number;
  jusquAu: number;
}

export interface VenteDeForet {
  jour: number;
  unite: number;
  vendeur: string;
  acheteur: string;
  prix: Centimes;
  // Ce jour-là : le joueur a pu la redessiner depuis.
  surfaceM2: number;
  // Celle de la forêt le jour de la vente (D-0131 point 5).
  categorie: string;
}

export interface EtatDesForets {
  // Nouveau propriétaire des unités vendues, par rang d'unité.
  acquises: Record<string, string>;
  annonces: Annonce[];
  promesses: Promesse[];
  negociations: Negociation[];
  expertises: Record<string, Expertise>;
  expertisesCommandees: { unite: number; rendueLe: number }[];
  nouvelles: Nouvelle[];
  // Années trop anciennes pour garder le détail : combien de fois chaque chose est arrivée (D-0269).
  bilans: Record<string, Partial<Record<NomDeNouvelle, number>>>;
  // Ce que le joueur a payé ses forêts, frais non compris.
  // `erreur` : rapport entre le bois que le joueur a cru voir ce jour-là et le bois vrai.
  achetees: Record<string, { jour: number; prix: Centimes; erreur: number }>;
  // Forêts du joueur saisies par la banque, jusqu'à leur vente (D-0309 P10).
  saisies: number[];
  // D-0316 P2 : elles passent d'abord aux enchères ; sans offre, la banque les met en vente.
  encheres: { unite: number; clotureLe: number }[];
  sansOffre: number[];
  // Ce que le joueur a déjà réussi au moins une fois (objectifs de D-0261).
  reussites: NomDeNouvelle[];
  // Jeunes plantations du joueur dont il n'a pas encore dit s'il les fait dégager (D-0331 P7).
  degagements: DegagementADecider[];
  dossiersDAide: DossierDAide[];
  // Forêts que le joueur a assurées (U-0153).
  assurances: AssuranceDeForet[];
  // Forêts que le joueur a débroussaillées contre le feu (U-0078).
  debroussaillees: ForetDebroussaillee[];
  // Forêts que le joueur a certifiées (U-0136).
  certifications: CertificationDeForet[];
  // Forêts que d'autres confient au joueur (U-0110), et les siennes s'il les confie (U-0111).
  gestion: EtatDeLaGestion;
  // Rang de la scierie du joueur que sert chaque forêt rattachée (U-0155, D-0165 R1).
  rattachements: Record<string, number>;
  // Ses forêts gérées ensemble, chacune dans une série au plus (U-0167).
  series: Serie[];
  // Son plan simple de gestion (U-0128) ; absent s'il n'en a jamais demandé.
  plan?: EtatDuPlan;
  // Ses coupes à venir, mois par mois (U-0150).
  calendrier?: CoupeAuCalendrier[];
  coupesAutomatiques?: AutomatiqueDesCoupes;
  // Ventes de forêts signées, pour la valeur des forêts du joueur (D-0063).
  ventes: VenteDeForet[];
}

export interface Proprietes {
  proprietaires: Proprietaire[];
  de(unite: number): Proprietaire;
}

const M2_PAR_HA = 10_000; // constante : unité de surface

// Refaire la liste coûte un parcours du bassin : elle ne change que le jour d'une signature, ou quand le
// joueur redessine ses forêts, ce qui change aussi `acquises`.
const dejaCalculees = new WeakMap<EtatDesForets['acquises'], Proprietes>();

// Une forêt réunie à une autre n'est plus à personne.
const PERSONNE: Proprietaire = { id: '', archetype: 'A1', unites: [], surfaceHa: 0 };

export function proprietesActuelles(monde: Monde, { acquises }: Pick<EtatDesForets, 'acquises'>): Proprietes {
  const connues = dejaCalculees.get(acquises);
  if (connues !== undefined) return connues;
  const changements = Object.entries(acquises).map(([unite, id]) => ({ unite: Number(unite), id }));
  const parId = new Map(monde.proprietaires.map((pr) => [pr.id, pr]));
  parId.set(monde.joueur, proprietaireDuJoueur(monde.joueur));
  const { videes } = monde;
  const touches = new Set([...videes.map((unite) => monde.unites[unite].proprietaire.id), ...changements.flatMap(({ unite, id }) => [monde.unites[unite].proprietaire.id, id])]);
  for (const id of touches) parId.set(id, { ...parId.get(id)!, unites: [...parId.get(id)!.unites] });
  // Celui du premier jour rend ce que la forêt mesurait ce jour-là, même redessinée depuis.
  const retirer = (unite: number): void => {
    const { proprietaire, surfaceDeDepartM2 } = monde.unites[unite];
    const ancien = parId.get(proprietaire.id)!;
    ancien.unites = ancien.unites.filter((u) => u !== unite);
    ancien.surfaceHa -= surfaceDeDepartM2 / M2_PAR_HA;
  };
  for (const unite of videes) retirer(unite);
  for (const { unite, id } of changements) {
    retirer(unite);
    const { surfaceM2 } = monde.unites[unite];
    const nouveau = parId.get(id)!;
    nouveau.unites.push(unite);
    nouveau.surfaceHa += surfaceM2 / M2_PAR_HA;
  }
  const proprietes: Proprietes = {
    proprietaires: [...parId.values()],
    de: (unite) => (videes.includes(unite) ? PERSONNE : parId.get(acquises[unite] ?? monde.unites[unite].proprietaire.id)!),
  };
  dejaCalculees.set(acquises, proprietes);
  return proprietes;
}
