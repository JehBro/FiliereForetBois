// V16, écran de premier lancement : ses étapes et ses textes, sans dessin.
//
// D-0263 : pseudonyme, puis trois entrées, puis cinq métiers. D-0278 ajoute le choix de la
// région. Textes courts, lisibles par un enfant (D-0074).

import { objectifsDuRole, type RoleDEntree } from './objectifs';
import { SCENARIOS, type NomDeScenario } from './scenario';

export type Entree = 'metier' | 'tutoriel' | 'carte_libre' | 'scenario';
export type Etape = 'pseudonyme' | 'entree' | 'metier' | 'region';

export interface Parcours {
  etape: Etape;
  entree: Entree | null;
  metier: RoleDEntree | null;
}

// Montants en centimes, calculés par le serveur.
export interface AchatDeDepart {
  prix: number;
  apport: number;
  emprunt: number;
  reste: number;
}

export type Relief = Record<'plaine' | 'colline' | 'montagne', number>;

export interface RegionProposee {
  id: string;
  partBoisee: number;
  relief: Relief;
  scieries: number;
}

export interface PropositionDeDepart {
  creditInitial: number;
  camion: AchatDeDepart;
  petiteScierie: AchatDeDepart;
  regions: RegionProposee[];
  scenarios: NomDeScenario[];
}

// ---------------------------------------------------------------- étapes

// D-0286 : la région se choisit en dernier ; le tutoriel et un scénario se jouent dans une région imposée.
export function etapesDuParcours(entree: Entree): Etape[] {
  if (entree === 'tutoriel' || entree === 'scenario') return ['pseudonyme', 'entree'];
  if (entree === 'metier') return ['pseudonyme', 'entree', 'metier', 'region'];
  return ['pseudonyme', 'entree', 'region'];
}

function voisine(parcours: Parcours, entree: Entree, ecart: 1 | -1): Etape {
  const etapes = etapesDuParcours(entree);
  return etapes[etapes.indexOf(parcours.etape) + ecart] ?? parcours.etape;
}

export function debutDuParcours(): Parcours {
  return { etape: 'pseudonyme', entree: null, metier: null };
}

export function pseudonymeValide(parcours: Parcours): Parcours {
  return { ...parcours, etape: 'entree' };
}

export function choisirEntree(parcours: Parcours, entree: Entree): Parcours {
  return { etape: voisine({ ...parcours, etape: 'entree' }, entree, 1), entree, metier: null };
}

export function choisirMetier(parcours: Parcours, metier: RoleDEntree): Parcours {
  return { ...parcours, etape: 'region', metier };
}

export function revenir(parcours: Parcours): Parcours {
  return { ...parcours, etape: voisine(parcours, parcours.entree ?? 'metier', -1) };
}

// Repères en haut de l'écran. Le métier fait partie du choix du départ : ainsi le nombre
// de repères ne change pas selon l'entrée choisie.
export function reperes(etape: Etape): { libelle: string; etat: 'fait' | 'en_cours' | 'a_venir' }[] {
  const libelles = ['Pseudonyme', 'Départ', 'Région'];
  const courant = { pseudonyme: 0, entree: 1, metier: 1, region: 2 }[etape];
  return libelles.map((libelle, i) => ({ libelle, etat: i < courant ? 'fait' : i === courant ? 'en_cours' : 'a_venir' }));
}

// ---------------------------------------------------------------- textes

export interface CarteDEntree {
  entree: Entree;
  // Seulement pour l'entrée « scenario ».
  scenario?: NomDeScenario;
  titre: string;
  phrase: string;
  miseEnAvant: boolean;
}

export function cartesDEntree({ scenarios }: Pick<PropositionDeDepart, 'scenarios'>): CarteDEntree[] {
  return [
    { entree: 'metier', titre: 'Choisir un métier', phrase: 'Le jeu vous propose quatre objectifs, dans l’ordre, pour débuter dans le métier qui vous attire.', miseEnAvant: true },
    { entree: 'tutoriel', titre: 'Apprendre pas à pas', phrase: 'Le jeu vous guide pour acheter une parcelle, commander une coupe et vendre un lot. Vous pouvez arrêter quand vous voulez.', miseEnAvant: false },
    { entree: 'carte_libre', titre: 'Carte libre', phrase: 'Toute la carte est ouverte, avec des objectifs facultatifs.', miseEnAvant: false },
    ...scenarios.map((scenario) => ({ entree: 'scenario' as const, scenario, titre: SCENARIOS[scenario].titre, phrase: SCENARIOS[scenario].phrase, miseEnAvant: false })),
  ];
}

export interface CarteDeMetier {
  metier: RoleDEntree;
  titre: string;
  phrase: string;
  situation: string;
  premierObjectif: string;
}

const METIERS: { metier: RoleDEntree; titre: string; phrase: string }[] = [
  { metier: 'proprietaire', titre: 'Propriétaire forestier', phrase: 'Vous faites pousser des forêts et vous vendez leurs coupes.' },
  { metier: 'exploitant', titre: 'Exploitant', phrase: 'Vous achetez des arbres sur pied, vous les faites couper et vous vendez le bois.' },
  { metier: 'transporteur', titre: 'Transporteur', phrase: 'Vos camions portent le bois de la forêt aux scieries.' },
  { metier: 'scieur', titre: 'Scieur', phrase: 'Vous achetez des grumes et vous les sciez pour vos clients.' },
  { metier: 'negociant', titre: 'Négociant', phrase: 'Vous achetez du bois et vous le revendez avec une marge.' },
];

export function cartesDeMetier(proposition: PropositionDeDepart): CarteDeMetier[] {
  return METIERS.map((m) => ({ ...m, situation: situationDeDepart(m.metier, proposition), premierObjectif: objectifsDuRole(m.metier)[0].texte }));
}

// D-0256, D-0261 : le scieur et le transporteur commencent par un achat à crédit.
function situationDeDepart(metier: RoleDEntree, p: PropositionDeDepart): string {
  const caisse = `${euros(p.creditInitial)} en caisse.`;
  if (metier === 'transporteur') return `${caisse} ${achat('Un camion grumier', p.camion)}`;
  if (metier === 'scieur') return `${caisse} ${achat('Une petite scierie, au prix du neuf,', p.petiteScierie)}`;
  return `${caisse} Vous ne possédez encore rien.`;
}

function achat(bien: string, a: AchatDeDepart): string {
  return `${bien} coûte ${euros(a.prix)} : si vous empruntez ${euros(a.emprunt)}, il vous reste ${euros(a.reste)}.`;
}

export function nomDeRegion(id: string): string {
  return NOMS_DES_REGIONS[id] ?? id;
}

const NOMS_DES_REGIONS: Record<string, string> = {
  bourgogne_franche_comte: 'Bourgogne-Franche-Comté',
  grand_est: 'Grand Est',
  nouvelle_aquitaine: 'Nouvelle-Aquitaine',
  auvergne_rhone_alpes: 'Auvergne-Rhône-Alpes',
  occitanie: 'Occitanie',
  centre_val_de_loire: 'Centre-Val de Loire',
};

export interface CarteDeRegion {
  id: string;
  nom: string;
  foret: string;
  relief: string;
  scieries: string;
}

export function carteDeRegion(region: RegionProposee): CarteDeRegion {
  const { plaine, colline, montagne } = region.relief;
  return {
    id: region.id,
    nom: nomDeRegion(region.id),
    foret: `${pourCent(region.partBoisee)} de forêt`,
    relief: `${pourCent(plaine)} plaine, ${pourCent(colline)} colline, ${pourCent(montagne)} montagne`,
    scieries: `${region.scieries} scieries`,
  };
}

const JOURS_PAR_MOIS = 30;

export const MESSAGES_DE_REFUS: Record<string, string> = {
  commande_inconnue: 'Cette commande n’est plus proposée.',
  semaine_commencee: 'Cette semaine a déjà commencé. Choisissez la suivante.',
  plan_trop_grand: 'C’est plus que ce que la ligne peut scier en une semaine.',
  rien_a_transferer: 'Ce bois n’est plus au parc.',
  pseudonyme_pris: 'Ce pseudonyme est déjà pris. Essayez-en un autre.',
  pseudonyme_invalide: 'Écrivez un pseudonyme court, d’au moins une lettre.',
  lien_invalide_ou_expire: 'Ce lien a déjà servi ou n’est plus valable. Demandez-en un nouveau.',
  depart_deja_choisi: 'Votre partie a déjà commencé. Rechargez la page.',
  pret_hors_bornes: 'La banque ne prête pas dans ces conditions.',
  commande_refusee: 'Cette demande est impossible. Vérifiez les valeurs.',
  demande_en_attente: 'Votre demande précédente n’a pas encore reçu de réponse. Attendez le prochain jour de jeu.',
  tresorerie_insuffisante: 'Votre trésorerie ne suffit pas, une fois comptés les achats déjà promis.',
  expertise_en_cours: 'Une expertise est déjà commandée ici.',
  pas_a_vendre: 'Cette forêt n’est plus à vendre.',
  achat_en_cours: 'Vous avez déjà un accord pour cette forêt.',
  vendeur_a_relancer: 'Le vendeur vient de refuser. Laissez passer quelques jours avant une nouvelle offre.',
  deja_assuree: 'Cette forêt est déjà assurée.',
  forets_pas_voisines: 'Ces forêts ne se touchent pas. Pour les gérer ensemble, formez une série.',
  types_differents: 'Ces forêts n’ont pas le même type d’arbres.',
  traitements_differents: 'Ces forêts ne sont pas conduites de la même façon : l’une est régulière, l’autre irrégulière.',
  terrains_differents: 'Le bois de ces forêts ne se sort pas avec les mêmes machines.',
  contrats_differents: 'Ces forêts n’ont pas la même assurance, la même certification ou le même entretien. Arrêtez ces contrats, ou prenez les mêmes.',
  depot_sur_la_plus_petite: 'La plus petite de ces forêts porte un dépôt ou une route que vous avez fait construire.',
  foret_gagee: 'Cette forêt garantit un prêt : la banque n’accepte pas qu’on la découpe avant la fin du prêt.',
  replantation_a_decider: 'Répondez d’abord à la question sur la jeune plantation.',
  scenario_en_cours: 'Les limites des forêts ne changent pas pendant un scénario.',
  decoupe_impossible: 'Cette découpe est impossible : chaque part doit rester d’un seul tenant, et il doit rester au moins une parcelle dans la forêt.',
  foret_redessinee_depuis: 'Les limites de vos forêts viennent de changer. Recommencez.',
  plan_en_instruction: 'L’administration examine déjà une demande sur votre plan de gestion. Attendez sa réponse.',
  pas_de_plan: 'Vos forêts n’ont pas de plan de gestion en vigueur.',
  programme_impossible: 'Ce programme contient une forêt qui n’est pas à vous, ou une année hors du plan. Recommencez.',
  deja_en_serie: 'L’une de ces forêts est déjà dans une série.',
  pas_en_serie: 'Cette forêt n’est dans aucune série.',
  serie_sans_foret_a_servir: 'Aucune forêt de la série ne peut suivre cet ordre aujourd’hui.',
  pas_assuree: 'Cette forêt n’a pas d’assurance à arrêter.',
  deja_debroussaillee: 'Cette forêt est déjà débroussaillée.',
  pas_debroussaillee: 'Cette forêt n’a pas d’entretien à arrêter.',
  garantie_inconnue: 'L’assureur ne propose pas ce capital.',
  pas_a_vous: 'Cette parcelle n’est pas à vous.',
  chantier_en_cours: 'Une coupe est déjà en cours sur cette parcelle.',
  deja_en_vente: 'Une coupe est déjà en vente sur cette parcelle.',
  inexploitable: 'Aucune équipe du bassin ne peut sortir le bois d’ici.',
  surface_hors_bornes: 'Cette surface de dépôt est impossible.',
  emplacement_impossible: 'On ne peut pas construire ici.',
  depot_inconnu: 'Ce dépôt n’est plus à vous.',
  pas_de_reserve: 'Votre terrain n’est pas assez grand pour cela.',
  depot_pas_vide: 'Pour revendre ce dépôt, videz-le d’abord.',
  depot_en_foret: 'Une place en forêt ne se vend pas sans sa parcelle.',
  desserte_deja_bonne: 'La route empierrée est déjà assez près de cette parcelle.',
  aucun_bois_a_transporter: 'Aucun bois coupé à vous n’attend un camion ici.',
  voyage_sans_destination: 'Ce bois n’a nulle part où aller : il vous faut une scierie, ou un dépôt hors forêt qui reçoit votre bois.',
  date_de_voyage_impossible: 'On ne peut pas réserver pour cette date.',
  camions_pas_assez: 'Le transporteur n’a plus assez de camions ce jour-là.',
  reservation_inconnue: 'Cette réservation est passée, ou déjà annulée.',
  carte_inconnue: 'Cette carte n’existe pas.',
  carte_deja_gagnee: 'Vous avez déjà cette carte.',
  contrat_inconnu: 'Ce contrat n’existe plus.',
  contrat_impossible: 'Personne ne signe ce contrat aujourd’hui.',
  contrat_trop_gros: 'Votre partenaire ne signe pas pour un volume aussi grand.',
  foret_en_vente: 'Votre forêt est à vendre : retirez-la d’abord de la vente.',
  foret_pas_en_vente: 'Cette forêt n’est pas à vendre.',
  vente_de_foret_promise: 'Un acheteur a déjà votre accord : la vente ira à son terme.',
  deja_certifiee: 'Cette forêt est déjà certifiée.',
  entreprise_deja_certifiee: 'Votre entreprise est déjà certifiée.',
  entreprise_pas_certifiee: 'Votre entreprise n’est pas certifiée, ou ne le sera plus à l’échéance.',
  pas_a_gerer: 'Son propriétaire ne cherche plus de gestionnaire.',
  pas_en_gestion: 'Vous ne gérez pas cette forêt.',
  preavis_deja_donne: 'Votre préavis est déjà donné.',
  deja_confiee: 'Un gestionnaire s’occupe déjà de vos forêts.',
  pas_confiee: 'Aucun gestionnaire ne s’occupe de vos forêts.',
  foret_confiee: 'Vos forêts sont confiées à un gestionnaire : lui seul y vend des coupes. Reprenez d’abord vos forêts en main.',
  gestionnaire_introuvable: 'Aucun gestionnaire n’accepte une part aussi faible.',
  volume_de_gestion_depasse: 'Cette coupe dépasse le volume que le propriétaire accepte pour ce contrat. Vous pouvez vendre quand même, plus bas.',
  pas_certifiee: 'Cette forêt n’est pas certifiée, ou ne le sera plus à l’échéance.',
  traitement_impossible: 'Cette forêt ne laisse pas ce choix.',
  rythme_impossible: 'Ce réglage sort des limites permises.',
  pas_d_aide: 'Aucune aide n’est à demander pour cette forêt.',
  rien_a_degager: 'Aucune jeune plantation n’attend votre réponse ici.',
  eclaircie_impossible: 'Cette éclaircie n’est pas possible ici.',
  rien_a_couper: 'Il n’y a rien à couper ainsi pour l’instant.',
  mois_impossible: 'Ce mois ne se choisit plus : rouvrez votre calendrier.',
  pas_au_calendrier: 'Cette coupe n’est plus à votre calendrier.',
  pas_en_vente: 'Aucune coupe n’est en vente ici.',
  plafond_emprunt_depasse: 'La banque ne prête pas autant : vos biens ne garantissent pas ce montant.',
  echeance_impayee: 'La banque ne prête plus tant qu’une échéance est en retard.',
  pas_de_saisie: 'La banque ne prépare aucune saisie.',
  foret_saisie: 'La banque a saisi cette forêt.',
  scierie_inconnue: 'Cette scierie n’existe pas dans votre bassin.',
  scierie_fermee: 'Cette scierie a fermé.',
  aux_encheres: 'Cette scierie est maintenant aux enchères.',
  pas_aux_encheres: 'Les enchères sont closes.',
  pas_votre_scierie: 'Cette scierie n’est pas à vous.',
  deja_la_votre: 'Cette scierie est déjà à vous.',
  scierie_a_choisir: 'Choisissez la scierie qui recevra ce bois.',
  coupe_plus_a_vendre: 'Cette coupe n’est plus à vendre.',
  rien_a_vendre: 'Vous n’avez plus de ce bois au bord de la route.',
  bois_reserve_a_la_scierie: 'Votre bois va à votre scierie. Il ne peut se vendre que hors du bassin.',
  bois_bloque_sur_piste: 'Ce bois est resté sur une piste : aucun camion ne peut le prendre pendant la période humide.',
  transport_trop_cher: 'Le transport coûterait plus que ce bois ne vaut hors du bassin.',
  scierie_saisie: 'La banque a saisi votre scierie : elle n’achète plus de bois.',
  ligne_en_chantier: 'Une nouvelle ligne est déjà commandée pour cette scierie.',
  bois_inadapte: 'Votre scierie ne peut pas scier ce bois.',
  chantier_inconnu: 'Ce chantier est terminé, ou n’est plus à vous.',
  chantier_deja_avance: 'Une équipe d’une autre région vient déjà exprès pour ce chantier.',
  chantier_commence: 'Ce chantier a déjà commencé : l’équipe en place le termine.',
  chantier_en_vente: 'Cette coupe est remise en vente.',
  equipe_inconnue: 'Cette équipe n’est plus à vous.',
  equipe_au_travail: 'Cette équipe est sur un chantier. Vous pourrez la revendre quand il sera fini.',
  camion_inconnu: 'Ce camion n’est plus à vous.',
  pas_d_equipe: 'Aucune de vos équipes au complet ne sait faire ce chantier.',
  reglage_impossible: 'Le jeu ne peut pas tourner avec cette valeur, ou elle n’a pas la même forme que celle du fichier.',
  vitesse_refusee: 'Cette vitesse n’est pas permise.',
  conditions_non_acceptees: 'Lisez les conditions d’utilisation, puis cochez la case pour les accepter.',
  adresse_invalide: 'Cette adresse n’a pas la forme d’une adresse e-mail.',
  adresse_prise: 'Un autre compte utilise déjà cette adresse.',
  non_connecte: 'Il faut d’abord vous connecter : ouvrez le lien reçu par e-mail.',
};

export function messageDeRefus(code: string): string {
  return MESSAGES_DE_REFUS[code] ?? 'Le serveur n’a pas répondu comme prévu. Réessayez dans un instant.';
}

// Titre et phrase pendant que le serveur calcule. Avant l'arrivée du joueur, les autres
// acteurs jouent seuls une année (D-0290 P4).
export function messageDAttente(joursAvantLArrivee: number, date: string): [string, string] {
  if (joursAvantLArrivee === 0) return ['La partie vous rattrape', `Calcul des jours passés en votre absence : nous sommes au ${date}.`];
  const mois = Math.max(1, Math.ceil(joursAvantLArrivee / JOURS_PAR_MOIS));
  return ['La filière se met en route', `Avant votre arrivée, forestiers et scieurs travaillent seuls pendant un an. Encore ${mois} mois.`];
}

function euros(centimes: number): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(centimes / 100);
}

function pourCent(part: number): string {
  return new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 }).format(part);
}
