// Ce qui arrive au joueur, en une phrase, avec sa catégorie et son niveau d'alerte
// (D-0268 point 3, D-0253 P3). Sert à la fiche d'une parcelle, au journal et au retour en jeu.

import type { VueDuJournal } from '../../../noyau/src/partie-assemblee/vue-des-finances';
import type { DateDeJeu } from './bassin';
import type { NiveauDAlerte } from './charte';
import { nomDeLEquipe } from './equipes';
import { montantExact } from './montants';

export type Evenement = VueDuJournal<DateDeJeu>['evenements'][number];
export type NomDEvenement = Evenement['nom'];
export type Categorie = 'argent' | 'foret' | 'supply' | 'marche' | 'etat_et_aleas' | 'compte';

export const NOMS_DES_CATEGORIES: Record<Categorie, string> = {
  argent: 'Argent', foret: 'Forêt', supply: 'Supply', marche: 'Marché', etat_et_aleas: 'État et aléas', compte: 'Compte',
};

const PHRASES: Record<NomDEvenement, (montant: string) => string> = {
  expertise_rendue: () => 'expertise rendue.',
  offre_acceptee: (m) => `offre de ${m} acceptée.`,
  offre_refusee: (m) => `offre de ${m} refusée.`,
  contre_proposition: (m) => `le vendeur demande ${m}.`,
  foret_achetee: (m) => `forêt achetée pour ${m}.`,
  priorite_exercee: () => 'un voisin ou une collectivité prioritaire a pris votre place. Vous n’avez rien payé.',
  signature_impossible: () => 'achat annulé, votre trésorerie ne suffisait plus.',
  coupe_mise_en_vente: (m) => `coupe mise en vente, ${m} au minimum.`,
  coupe_autorisation_refusee: () => 'autorisation de couper refusée.',
  coupe_vendue: (m) => `coupe vendue pour ${m}.`,
  coupe_invendue: () => 'coupe invendue, aucun acheteur ne l’a prise.',
  foret_vendue_a_un_autre: () => 'forêt vendue à un autre acheteur.',
  annonce_retiree: () => 'forêt retirée de la vente par son propriétaire.',
  foret_mise_en_vente: (m) => `forêt mise en vente, ${m} au minimum.`,
  foret_retiree_de_la_vente: () => 'votre forêt n’est plus à vendre.',
  acheteur_de_foret_trouve: (m) => `un acheteur prend votre forêt à ${m}. L’argent arrive le jour de la signature.`,
  foret_vendue: (m) => `forêt vendue pour ${m}. S’il restait un prêt sur elle, il est remboursé d’abord.`,
  vente_de_foret_annulee: () => 'vente annulée, l’acheteur n’avait plus l’argent. La forêt reste à vous.',
  foret_certifiee_pefc: (m) => `forêt certifiée PEFC, ${m} pour l’année.`,
  foret_certifiee_fsc: (m) => `forêt certifiée FSC, ${m} pour l’année.`,
  coupe_hors_certification: () => 'coupe finale plus grande que ce que permet la certification. Un audit peut la trouver.',
  certification_suspendue: () => 'un audit a trouvé une coupe trop grande : la certification est suspendue.',
  certification_terminee: () => 'la forêt n’est plus certifiée, comme vous l’avez demandé.',
  certification_impayee: (m) => `la forêt n’est plus certifiée : il fallait ${m} en caisse.`,
  contrat_signe: () => 'contrat signé : les livraisons commencent.',
  contrat_mal_livre: (m) => `contrat mal livré cette année, ${m} de pénalité pour le vendeur. Le volume baisse à ce qui a été livré.`,
  contrat_rompu: (m) => `contrat rompu, ${m} de pénalité pour celui qui rompt.`,
  contrat_termine: () => 'contrat terminé.',
  carte_gagnee: () => 'une nouvelle carte dans votre collection.',
  collection_complete: (m) => `collection de cartes complète : vous recevez ${m}.`,
  commande_en_retard: (m) => `une commande de sciages n’était pas prête à temps, ${m} de pénalité.`,
  commande_sans_effet: () => 'votre demande est arrivée trop tard, la situation avait changé.',
  versement_recu: (m) => `versement de ${m} reçu pour la coupe.`,
  replantation_payee: (m) => `replantation payée, ${m}.`,
  pret_signe: (m) => `prêt de ${m} signé.`,
  pret_rembourse: (m) => `prêt de ${m} entièrement remboursé.`,
  echeance_impayee: (m) => `échéance de prêt impayée, ${m}. La banque saisira un de vos biens si vous ne payez pas à temps.`,
  foret_saisie: () => 'forêt saisie par la banque, qui la met aux enchères.',
  foret_saisie_vendue: (m) => `forêt saisie vendue pour ${m}. La banque s’est remboursée, le surplus est à vous.`,
  scierie_achetee: (m) => `scierie achetée pour ${m}.`,
  scierie_saisie: () => 'scierie saisie par la banque, qui la met aux enchères. Elle n’achète plus de bois.',
  scierie_saisie_vendue: (m) => `scierie saisie vendue pour ${m}. La banque s’est remboursée, le surplus est à vous.`,
  scierie_aux_encheres: () => 'son dirigeant s’en va sans repreneur, la scierie est aux enchères.',
  enchere_deposee: (m) => `vous proposez ${m} aux enchères.`,
  encheres_sans_offre: () => 'personne n’a fait d’offre aux enchères, la banque met la forêt en vente.',
  scierie_fermee: () => 'la scierie a fermé.',
  bois_achete: (m) => `coupe achetée par votre scierie pour ${m}.`,
  offre_de_coupe_acceptee: (m) => `votre offre de ${m} pour la coupe est acceptée.`,
  offre_de_coupe_refusee: (m) => `votre offre de ${m} pour la coupe est refusée.`,
  contre_proposition_de_coupe: (m) => `le vendeur demande ${m} pour la coupe.`,
  offre_de_coupe_perdue: (m) => `votre offre de ${m} pour la coupe n’a pas été retenue.`,
  equipe_achetee: (m) => `machines achetées pour ${m}, aide déduite. Il reste à recruter.`,
  salarie_embauche: () => 'un salarié embauché. Il en manque encore.',
  equipe_complete: () => 'au complet, elle peut travailler.',
  equipe_revendue: (m) => `machines revendues pour ${m}, salariés partis.`,
  equipe_saisie: (m) => `machines saisies par la banque et vendues pour ${m}, salariés partis.`,
  camion_revendu: (m) => `camion revendu pour ${m}.`,
  camion_saisi: (m) => `camion saisi par la banque et vendu pour ${m}.`,
  coupe_exploitee: () => 'la coupe est finie, votre bois est au bord de la route.',
  bois_abattu_vendu: (m) => `bois coupé vendu aux scieries du bassin pour ${m}.`,
  bois_abattu_sans_acheteur: () => 'une partie de votre bois coupé n’a pas trouvé de scierie. Elle attend au bord de la route, où elle s’abîme.',
  bois_propose_a_l_industrie: () => 'bois coupé cédé aux acheteurs d’industrie. Ils le paient dès qu’ils ont de la place.',
  impot_paye: (m) => `impôt sur les bénéfices de l’année payé, ${m}.`,
  perte_reportee: (m) => `année déficitaire, ${m} de perte. Elle se déduira de vos prochains bénéfices.`,
  coupe_en_retard: (m) => `coupe achetée et jamais commencée : pénalité de ${m}. Commencez-la vite, sinon elle reviendra au vendeur.`,
  coupe_perdue: () => 'coupe jamais commencée, elle revient à son vendeur. L’argent versé est perdu.',
  coupe_rendue: () => 'l’acheteur n’a jamais commencé la coupe. Elle vous revient, l’argent reçu aussi : elle est remise en vente.',
  degagement_a_decider: (m) => `jeune plantation : faut-il dégager les plants, pour ${m} ? Répondez sur la fiche de la parcelle.`,
  degagement_commande: (m) => `dégagement commandé, ${m} à payer avec la plantation.`,
  aide_a_demander: (m) => `cette forêt détruite a droit à une aide de ${m} pour replanter. Demandez-la sur la fiche de la parcelle.`,
  aide_accordee: (m) => `aide de ${m} accordée, versée quand la plantation est payée.`,
  assurance_souscrite: (m) => `forêt assurée pour un an, ${m}.`,
  assurance_terminee: () => 'assurance arrêtée comme vous l’avez demandé. La forêt n’est plus couverte.',
  assurance_impayee: (m) => `votre trésorerie ne suffisait pas pour la prime d’assurance de ${m}. La forêt n’est plus couverte.`,
  indemnite_recue: (m) => `l’assurance vous verse ${m}.`,
  passage_en_irregulier: () => 'forêt conduite en futaie irrégulière. Les diamètres mettront des dizaines d’années à se mélanger.',
  passage_en_regulier: () => 'passage en futaie régulière décidé. Il commencera à la prochaine coupe finale.',
  coupe_sans_autorisation: () => 'coupe vendue sans autorisation. Un contrôle peut venir pendant un an.',
  amende_payee: (m) => `contrôle de la coupe faite sans autorisation : amende de ${m}.`,
  tempete: () => 'la tempête a abattu une partie des arbres. Le bois au sol perd de sa valeur chaque mois : vendez-le.',
  scolytes: () => 'des scolytes ont tué des arbres. Leur bois perd de sa valeur chaque mois : vendez-le.',
  incendie: () => 'un feu a détruit une partie des arbres.',
  vol_au_bord_de_la_route: () => 'un camion de bois a été volé au bord de la route.',
  depot_a_autoriser: (m) => `dépôt payé, ${m}. L’administration étudie votre demande : il ouvrira une fois autorisé.`,
  depot_ouvert: () => 'votre dépôt est ouvert, il peut recevoir du bois.',
  depot_revendu: (m) => `dépôt revendu, terrain compris, pour ${m}.`,
  depot_saisi: (m) => `la banque a saisi un dépôt et le bois qu’il contenait. Le dépôt a été vendu ${m}.`,
  desserte_renforcee: (m) => `piste changée en route empierrée, pour ${m}.`,
  bois_bloque_sur_piste: () => 'les pistes sont fermées par la période humide : le bois qui y attend est bloqué jusqu’à ce qu’elles sèchent.',
  camions_reserves: (m) => `camions réservés auprès du transporteur, pour ${m}. Ils se paient le jour du voyage.`,
  reservation_annulee: () => 'camions décommandés à temps : rien à payer.',
  camion_reparti_vide: (m) => `un camion réservé est reparti vide, faute de bois à charger ou de place à l’arrivée. Il vous est facturé ${m}.`,
  camion_achete: (m) => `camion acheté pour ${m}.`,
  deuxieme_camion_achete: (m) => `deuxième camion acheté pour ${m}.`,
  premier_voyage_vendu: (m) => `premier voyage vendu, pour ${m}.`,
  semaine_de_voyages_remplie: () => 'semaine complète : chaque camion a vendu au moins un voyage chaque jour ouvré.',
  relance_recue: (m) => `vous étiez presque à zéro : la partie vous donne ${m} pour repartir.`,
};

export function phraseDeLEvenement(nom: NomDEvenement, montant?: number): string {
  return PHRASES[nom](montantExact(montant ?? 0));
}

const CATEGORIES: Record<NomDEvenement, Categorie> = {
  expertise_rendue: 'foret',
  foret_achetee: 'foret',
  offre_acceptee: 'marche',
  offre_refusee: 'marche',
  contre_proposition: 'marche',
  priorite_exercee: 'marche',
  coupe_mise_en_vente: 'marche',
  coupe_vendue: 'marche',
  coupe_invendue: 'marche',
  contrat_signe: 'marche',
  contrat_mal_livre: 'marche',
  contrat_rompu: 'marche',
  commande_en_retard: 'marche',
  contrat_termine: 'marche',
  foret_mise_en_vente: 'marche',
  foret_retiree_de_la_vente: 'marche',
  acheteur_de_foret_trouve: 'marche',
  foret_vendue: 'marche',
  vente_de_foret_annulee: 'marche',
  foret_certifiee_pefc: 'foret',
  foret_certifiee_fsc: 'foret',
  coupe_hors_certification: 'etat_et_aleas',
  certification_suspendue: 'etat_et_aleas',
  certification_terminee: 'foret',
  certification_impayee: 'argent',
  foret_vendue_a_un_autre: 'marche',
  annonce_retiree: 'marche',
  signature_impossible: 'argent',
  versement_recu: 'argent',
  replantation_payee: 'argent',
  pret_signe: 'argent',
  pret_rembourse: 'argent',
  echeance_impayee: 'argent',
  foret_saisie: 'argent',
  foret_saisie_vendue: 'argent',
  scierie_achetee: 'supply',
  scierie_saisie: 'argent',
  scierie_saisie_vendue: 'argent',
  encheres_sans_offre: 'argent',
  scierie_aux_encheres: 'marche',
  enchere_deposee: 'marche',
  scierie_fermee: 'marche',
  bois_achete: 'supply',
  offre_de_coupe_acceptee: 'marche',
  offre_de_coupe_refusee: 'marche',
  contre_proposition_de_coupe: 'marche',
  offre_de_coupe_perdue: 'marche',
  equipe_achetee: 'supply',
  salarie_embauche: 'supply',
  equipe_complete: 'supply',
  equipe_revendue: 'supply',
  equipe_saisie: 'argent',
  camion_revendu: 'supply',
  camion_saisi: 'argent',
  depot_a_autoriser: 'supply',
  depot_ouvert: 'supply',
  depot_revendu: 'supply',
  depot_saisi: 'argent',
  desserte_renforcee: 'supply',
  bois_bloque_sur_piste: 'supply',
  camions_reserves: 'supply',
  reservation_annulee: 'supply',
  camion_reparti_vide: 'supply',
  camion_achete: 'supply',
  deuxieme_camion_achete: 'supply',
  premier_voyage_vendu: 'supply',
  semaine_de_voyages_remplie: 'supply',
  relance_recue: 'argent',
  coupe_exploitee: 'supply',
  bois_abattu_vendu: 'marche',
  bois_abattu_sans_acheteur: 'marche',
  bois_propose_a_l_industrie: 'marche',
  degagement_a_decider: 'foret',
  degagement_commande: 'foret',
  impot_paye: 'argent',
  perte_reportee: 'argent',
  coupe_en_retard: 'supply',
  coupe_perdue: 'supply',
  coupe_rendue: 'marche',
  coupe_autorisation_refusee: 'etat_et_aleas',
  aide_a_demander: 'argent',
  aide_accordee: 'argent',
  assurance_souscrite: 'argent',
  assurance_terminee: 'argent',
  assurance_impayee: 'argent',
  indemnite_recue: 'argent',
  passage_en_irregulier: 'foret',
  passage_en_regulier: 'foret',
  coupe_sans_autorisation: 'etat_et_aleas',
  amende_payee: 'etat_et_aleas',
  tempete: 'etat_et_aleas',
  scolytes: 'etat_et_aleas',
  incendie: 'etat_et_aleas',
  vol_au_bord_de_la_route: 'etat_et_aleas',
  carte_gagnee: 'compte',
  collection_complete: 'compte',
  commande_sans_effet: 'compte',
};

export const categorieDe = (nom: NomDEvenement): Categorie => CATEGORIES[nom];

// Urgent : ce qui coûte un bien si le joueur ne fait rien (D-0253 P3), comme du bois au sol.
const URGENTS: ReadonlySet<NomDEvenement> = new Set(['tempete', 'scolytes', 'coupe_en_retard', 'echeance_impayee', 'foret_saisie', 'scierie_saisie', 'equipe_saisie', 'camion_saisi', 'depot_saisi']);

// À surveiller : ce qui attend une décision du joueur (D-0309 P13).
const A_SURVEILLER: ReadonlySet<NomDEvenement> = new Set(['bois_abattu_sans_acheteur', 'bois_bloque_sur_piste', 'contre_proposition', 'contre_proposition_de_coupe', 'coupe_invendue', 'contrat_mal_livre', 'contrat_rompu', 'contrat_termine', 'commande_en_retard', 'coupe_autorisation_refusee', 'signature_impossible', 'scierie_aux_encheres', 'degagement_a_decider', 'aide_a_demander', 'assurance_impayee', 'foret_retiree_de_la_vente', 'vente_de_foret_annulee', 'certification_suspendue', 'certification_impayee']);

export const niveauDe = (nom: NomDEvenement): NiveauDAlerte => (URGENTS.has(nom) ? 'urgent' : A_SURVEILLER.has(nom) ? 'a_surveiller' : 'information');

// Les grands événements : ceux qui changent ce que le joueur possède, ou qui l'attendent.
const GRANDS: ReadonlySet<NomDEvenement> = new Set([...URGENTS, ...A_SURVEILLER, 'amende_payee', 'coupe_perdue', 'coupe_rendue', 'incendie', 'camion_reparti_vide', 'depot_ouvert', 'vol_au_bord_de_la_route', 'foret_saisie_vendue', 'foret_vendue', 'acheteur_de_foret_trouve', 'pret_rembourse', 'foret_achetee', 'scierie_achetee', 'scierie_saisie_vendue', 'scierie_fermee', 'bois_abattu_vendu', 'equipe_complete', 'premier_voyage_vendu', 'semaine_de_voyages_remplie', 'relance_recue', 'priorite_exercee', 'coupe_vendue', 'offre_acceptee', 'indemnite_recue']);

export const estUnGrandEvenement = ({ nom }: Pick<Evenement, 'nom'>): boolean => GRANDS.has(nom);

export const nomDeLaParcelle = (unite: number) => `Parcelle ${unite + 1}`;
export const nomDeLaScierie = (rang: number) => `Scierie ${rang + 1}`;

// Le bien dont parle un événement ; null pour un prêt ou une échéance.
export function bienConcerne({ unite, scierie, equipe }: Pick<Evenement, 'unite' | 'scierie' | 'equipe'>): string | null {
  if (unite !== null) return nomDeLaParcelle(unite);
  if (equipe !== undefined) return nomDeLEquipe(equipe);
  return scierie === undefined ? null : nomDeLaScierie(scierie);
}
