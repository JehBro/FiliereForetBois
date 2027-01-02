// Module « marche » : les lots de bois sur pied en vente, les séances sous pli, les prix.
//
// D-0144 : une séance par mois, deux grandes par an ; un invendu part au gré à gré et
// revient à la séance suivante. D-0182 : aucun prix fixé, seulement un indice tiré des ventes.

import { lireNombre, lireTable, type Parametres } from '../parametres';
import { appliquerTaux, depuisEuros, type Centimes } from '../argent/argent';
import type { ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { chablisAVendre } from '../foret/chablis';
import type { EtatDeLaForet } from '../foret/module-croissance';
import { versM3, type Volume, type VolumeParHa } from '../foret/grandeurs';
import { limiteProprietaire } from '../bots/limites';
import { compteDansLaLimiteDeCoupeRase } from '../marche/certification';
import { grandeLigneOffreALaSeanceSurUnGreAGre, rachatAccepteParLeProprietaire } from '../marche/exterieur';
import { prixDemandeApresInvendus, seanceSansAcheteur } from '../marche/invendus';
import { commencerLeMois, type SuiviDeLAttente } from '../supply/attente';
import { indice, type Transaction as Cotation } from '../marche/indice';
import { fermerLeMoisDesSeances, noterUneSeance, type SuiviDesSeances } from '../marche/part-vendue-en-seance';
import { depouiller, type OffreSousPli, type PlafondDeDepense } from '../marche/seances';
import { estPremierJourDuMois, jourDeLaSemaine, positionDansLAnnee } from '../temps/calendrier';
import { arbresDeLaCoupe, type ArbresCoupes } from './bois-par-diametre';
import { aScierM3, aVendreEntier, composer, composerLesChablis, diametreDeLaCoupe, essenceDominante, estimer, partEgale, peutPasserEnSeance, prixAuBordM3, volumeTotal, type Composant, type Eclaircie } from './coupes';
import { boisDuLot } from './achats-du-scieur';
import { creerBoisMenace } from './bois-menace';
import type { BoisDuChantier } from './chantiers';
import { estSaisie, MODULE_DE_LA_SCIERIE, scierieActuelle, scieriesDuJoueur } from './exploitants';
import { creerExterieurDuBassin } from './exterieur-du-bassin';
import { creerBoisCertifie } from './bois-certifie';
import type { Monde } from './monde';
import { MODULE_DU_SCENARIO } from './suivi-du-scenario';
import { creerGestionPourAutrui, estConfiee, leJoueurVend } from './gestion-pour-autrui';
import { proprietesActuelles, type EtatDesForets } from './proprietes';
import { creerRenouvellement } from './renouvellement';
import { sorteDeLaCoupe } from './coupes-du-joueur';
import { annoncer, EXTERIEUR, payerPlusTard, prelever, tirage } from './ordres';

export interface LotSurPied {
  id: number;
  unite: number;
  vendeur: string;
  // Ce lot dans la coupe de l'unité (D-0295 P1) : 1 quand la coupe se vend d'un bloc.
  partDeLaCoupe: number;
  prelevement: VolumeParHa[];
  // Coupe finale : l'unité repart de zéro quand le dernier lot est vendu.
  repartDeZero: boolean;
  // Ce qu'a donné le marquage d'une éclaircie, pour l'afficher (D-0203 F5).
  eclaircie?: Eclaircie;
  // Part du volume restant qui gagne une classe de qualité quand ce lot tombe (D-0202 E6).
  gainDeQualite?: number;
  // Des arbres déjà au sol ou morts, sans coupe d'arbres vivants.
  chablis?: true;
  composants: Composant[];
  // Volume annoncé aux acheteurs, avec son erreur d'estimation (D-0176).
  volumeAnnonce: Volume;
  exploitationM3: Centimes;
  // Jour où son vendeur l'a mis en vente, ou en a demandé l'autorisation.
  creeLe: number;
  // Vide tant que la coupe n'est pas permise.
  enVenteDepuis: number | null;
  enSeance: boolean;
  enGreAGre: boolean;
  // Le propriétaire le fait couper dès que la coupe est permise, et vendra le bois au bord de la route (D-0336 P1).
  faconne?: true;
  // Le joueur n'attend pas l'autorisation que cette coupe demande (D-0161).
  sansAutorisation?: true;
  // Mis en vente par le gestionnaire du joueur (U-0111).
  parLeGestionnaire?: true;
  // Rang de la scierie du joueur qui reçoit cette coupe de ses forêts, sans passer par une vente (U-0155).
  livreeA?: number;
  // Fixé par le joueur ; un bot s'en tient à son estimation.
  prixMinimum?: Centimes;
  // Le bois d'une coupe déjà vendue que son acheteur remet en vente (D-0317 P4) : son chantier attend.
  // `rendu` : le vendeur de la coupe l'a reprise, son acheteur ne l'a jamais commencée (D-0293 P7).
  revente?: { chantier: number; rendu?: true };
  // Séances du mois tenues depuis la mise en vente, sans acheteur (D-0289 P5).
  seancesPassees: number;
  // La plus haute offre refusée des dernières semaines, en part de l'estimation du lot (D-0337 P4).
  offreRefusee?: { jour: number; part: number };
}

export interface UniteRetiree {
  unite: number;
  // Ce qui reste à vendre de la coupe, les autres lots ayant trouvé preneur.
  partDeLaCoupe: number;
  retourLe: number;
}

export interface Vente {
  jour: number;
  lot: number;
  unite: number;
  vendeur: string;
  acheteur: string;
  prix: Centimes;
  aScierM3: number;
  // Tout le bois du lot, tel qu'annoncé.
  volumeAnnonce: Volume;
  // Rang de la scierie à laquelle l'acheteur destine ce bois.
  pour?: number;
}

// Qui achète, à quel prix, et pour quelle scierie.
interface Achat {
  acheteur: string;
  prix: Centimes;
  pour?: number;
}

// D-0144 (I-0043 P9) : ce que chacun peut lire après une séance.
export interface ResultatDUnLot {
  unite: number;
  essence: string;
  volumeAnnonce: Volume;
  // null : invendu.
  prix: Centimes | null;
  offres: number;
  acheteur: string | null;
  offreDuJoueur: Centimes | null;
}

export interface EtatDuMarche {
  derniereSeance: { jour: number; lots: ResultatDUnLot[] } | null;
  prochainLot: number;
  prochaineCotation: number;
  lots: LotSurPied[];
  // Unités dont le lot n'a trouvé personne, en attente d'une nouvelle présentation.
  retires: UniteRetiree[];
  offres: OffreSousPli[];
  // D-0401 P1 : ce que chaque acheteur peut dépenser et recevoir à la séance du jour.
  plafonds?: PlafondDeDepense[];
  indices: Record<string, Centimes>;
  cotations: Cotation[];
  ventes: Vente[];
  // Les coupes des autres en attente d'un acheteur, mois après mois (D-0392 P3).
  attente?: SuiviDeLAttente;
  // Ce que les autres ont présenté et vendu en séance, mois après mois (D-0393 P2).
  seances?: SuiviDesSeances;
}

// De gré à gré, ou resté invendu à une séance : il part quand un acheteur se présente.
export const attendUnAcheteur = (lot: LotSurPied): boolean => lot.enVenteDepuis !== null && (!lot.enSeance || lot.seancesPassees > 0);

export type OrdreDuMarche =
  | { type: 'creer_lot'; lot: Omit<LotSurPied, 'id' | 'creeLe' | 'enVenteDepuis' | 'seancesPassees'> }
  | { type: 'remettre_en_vente'; bois: BoisDuChantier; rendu?: true }
  | { type: 'ouvrir_a_la_vente'; lot: number }
  | { type: 'retirer'; lot: number }
  // Une tempête, des scolytes ou un feu ont changé ce qu'il y a à vendre sur ces unités.
  | { type: 'retirer_apres_un_sinistre'; unites: number[] }
  | { type: 'offrir'; offre: OffreSousPli }
  | { type: 'plafonner'; plafond: PlafondDeDepense }
  | { type: 'refuser_une_offre'; lot: number; montant: Centimes }
  | { type: 'conclure'; lot: number } & Achat;

// Les acheteurs ont un rang pour les séances : les scieries, les industriels, les négociants, puis le joueur.
export function acheteurs(monde: Monde): string[] {
  return [...monde.scieries.map((s) => s.id), ...monde.industriels, ...monde.negociants, monde.joueur];
}

export function estJourDeSeance(jour: number, monde: Monde, p: Parametres): boolean {
  return monde.ventes.estLeJourDeLaSeance(positionDansLAnnee(jour).jourDuMois, jourDeLaSemaine(jour, p));
}

export const estPublic = (lot: LotSurPied, monde: Monde) => lot.revente === undefined && monde.unites[lot.unite].proprietaire.archetype === 'publique';

// Les lots publics ne passent qu'aux grandes séances ; le catalogue paraît à l'avance.
export function lotsDeLaSeance(marche: EtatDuMarche, jour: number, monde: Monde): LotSurPied[] {
  const publicAdmis = monde.ventes.lotPublicAdmis(positionDansLAnnee(jour).mois);
  return marche.lots.filter((lot) => {
    const publie = lot.enVenteDepuis !== null && jour - lot.enVenteDepuis >= monde.ventes.joursDePublication;
    return lot.enSeance && publie && (publicAdmis || !estPublic(lot, monde));
  });
}

// D-0307 P2 : sans acheteur, le vendeur demande moins à chaque séance. Il ne descend pas sous
// ce qu'il accepterait s'il était pressé (I-0061 B1) : quand rien ne le presse, sa limite est son
// estimation, et le prix ne baisserait jamais (R-36).
// `part` : ce qu'il espère encore de son estimation (D-0337 P4). Des offres dérisoires ne le font pas
// descendre plus bas que cette limite.
export function prixDemande(estimation: Centimes, part: number, seancesSansAcheteur: number, p: Parametres): Centimes {
  return prixDemandeApresInvendus(Math.round(estimation * part), seancesSansAcheteur, prixPlancher(estimation, p), lireNombre(p, 'baisse_prix_coupe_invendue'));
}

export const prixPlancher = (estimation: Centimes, p: Parametres): Centimes => limiteProprietaire(estimation, lireNombre(p, 'remise_max_proprietaire'), 1);

export const indicesDeDepart = (p: Parametres): Record<string, Centimes> =>
  Object.fromEntries(Object.entries(lireTable(p, 'prix_reference_sur_pied')).map(([produit, euros]) => [produit, depuisEuros(euros)]));

const JOURS_PAR_SEMAINE = 7; // constante : calendrier

const debutDesOffresRecentes = (jour: number, p: Parametres): number => jour - lireNombre(p, 'memoire_offres_semaines') * JOURS_PAR_SEMAINE;

// D-0337 P4 (I-0061 §2) : quand toutes les offres récentes sur ses invendus sont sous l'indice, un
// propriétaire n'espère plus que la plus haute. Rend la part de l'indice qu'il attend.
export function partAttendue(vendeur: string, lots: LotSurPied[], jour: number, p: Parametres): number {
  const debut = debutDesOffresRecentes(jour, p);
  const recues = lots.flatMap(({ vendeur: v, offreRefusee: o }) => (v === vendeur && o !== undefined && o.jour >= debut ? [o.part] : []));
  return recues.length === 0 ? 1 : Math.min(1, Math.max(...recues));
}

// Deux scieries du même joueur ne montent pas l'une contre l'autre : seule la meilleure offre reste.
function ajouterLOffre(offres: OffreSousPli[], offre: OffreSousPli): OffreSousPli[] {
  const deja = offres.find((o) => o.lot === offre.lot && o.acheteur === offre.acheteur);
  if (deja !== undefined && deja.montantCentimes >= offre.montantCentimes) return offres;
  return [...offres.filter((o) => o !== deja), offre];
}

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier

function enJours(mois: number): number {
  return Math.round((mois * JOURS_PAR_AN) / MOIS_PAR_AN);
}

export function creerMarche(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const gestion = creerGestionPourAutrui(monde, p);
  const vendParLeJoueur = (lot: LotSurPied, { lire }: ContexteDePas) => leJoueurVend(monde(), lire<EtatDesForets>('forets'), lot);
  const boisCertifie = creerBoisCertifie(monde, p);
  const renouvellement = creerRenouvellement(monde, p);
  const fenetre = () => lireNombre(p, 'fenetre_indice');
  const exterieur = creerExterieurDuBassin(monde, p);
  const boisMenace = creerBoisMenace(monde, p);

  // U-0155, D-0165 R2 : au prix de référence, sans frais. La scierie a pu être saisie pendant l'attente d'une autorisation.
  function livrerASaScierie(etat: EtatDuMarche, lot: LotSurPied, pour: number, contexte: ContexteDePas): EtatDuMarche {
    if (scieriesDuJoueur(contexte.lire, monde()).some((s) => s.rang === pour && !estSaisie(contexte.lire, s.id))) {
      return conclure(etat, lot.id, { acheteur: lot.vendeur, prix: Math.max(0, estimer(lot, etat.indices, monde())), pour }, contexte);
    }
    annoncer(contexte, { unite: lot.unite, nom: 'livraison_impossible' });
    return { ...etat, lots: etat.lots.filter((l) => l.id !== lot.id) };
  }

  // D-0336 P1 : le bois reste à son propriétaire, qui paie la coupe d'avance (bois-faconne.ts).
  function faireCouper(etat: EtatDuMarche, lot: LotSurPied, contexte: ContexteDePas): EtatDuMarche {
    const arbres = arbresDuLot(lot, contexte);
    const composants = sortirDeForet(etat, lot, contexte);
    if (composants.length > 0) {
      const vente = { jour: contexte.jourDeJeu, vendeur: lot.vendeur, prix: 0 };
      contexte.ordonner('exploitation', { type: 'ouvrir_un_chantier', chantier: { id: lot.id, unite: lot.unite, acheteur: lot.vendeur, composants, arbres, ...diametreDesArbres(arbres), coutM3: lot.exploitationM3, vente, ...mention(lot, contexte) } });
    }
    return { ...etat, lots: etat.lots.filter((l) => l.id !== lot.id) };
  }

  // Les arbres du lot quittent le compte de la forêt ; l'unité se replante après la dernière coupe finale.
  function sortirDeForet(etat: EtatDuMarche, lot: LotSurPied, contexte: ContexteDePas): Composant[] {
    const unite = contexte.lire<EtatDeLaForet>('croissance').unites[lot.unite];
    const lotsRestants = etat.lots.filter((l) => l.unite === lot.unite && l.revente === undefined).length;
    const bois = lot.chablis ? ramasser(lot, lotsRestants, contexte) : couper(lot, lotsRestants, contexte);
    const vendeur = vendeurDe(lot, contexte);
    if (lotsRestants === 1 && vendeur.id === monde().joueur && !lot.chablis) contexte.ordonner('forets', { type: 'coupe_du_joueur_faite', unite: lot.unite, sorte: sorteDeLaCoupe(lot) });
    if (lot.repartDeZero && lotsRestants === 1) {
      renouvellement.replanter('coupe_finale', vendeur, lot.unite, unite, contexte);
      if (vendeur.id === monde().joueur && compteDansLaLimiteDeCoupeRase(lot.chablis === true)) contexte.ordonner('forets', { type: 'coupe_rase_faite', unite: lot.unite });
    }
    return bois;
  }

  // Le bois est prélevé en forêt et le chantier s'ouvre dès la vente conclue. L'offre
  // porte sur le lot entier : le prix ne change pas si le volume vrai diffère de l'annonce.
  function conclure(etat: EtatDuMarche, id: number, achat: Achat, contexte: ContexteDePas): EtatDuMarche {
    const { acheteur, prix } = achat;
    const lot = etat.lots.find((l) => l.id === id);
    if (lot === undefined) throw new RangeError(`lot ${id} absent du marché`);
    if (lot.revente !== undefined) return cederLaCoupe(etat, lot, lot.revente, achat, contexte);
    const arbres = arbresDuLot(lot, contexte);
    const bois = sortirDeForet(etat, lot, contexte);
    // Trop vieux, les derniers chablis ont rejoint le bois mort depuis la mise en vente.
    if (lot.chablis && bois.length === 0) return { ...etat, lots: etat.lots.filter((l) => l.id !== id) };
    const pourLIndustrie = monde().industriels.includes(acheteur);
    const composants = boisDeLAcheteur(bois, achat, contexte);
    const prixDuBoisM3 = pourLIndustrie ? undefined : prixDuBoisASciageM3(prix, composants, lot.exploitationM3);
    contexte.ordonner('exploitation', { type: 'ouvrir_un_chantier', chantier: { id, unite: lot.unite, acheteur, composants, arbres, ...diametreDesArbres(arbres), coutM3: lot.exploitationM3, vente: { jour: contexte.jourDeJeu, vendeur: lot.vendeur, prix }, ...(pourLIndustrie ? {} : { prixDuBoisM3 }), ...pour(achat), ...mention(lot, contexte) } });
    if (acheteur === monde().joueur) raconterLAchat(lot, achat, contexte);
    payerEnEcheances(lot, acheteur, prix, contexte);
    if (lot.livreeA === undefined && vendParLeJoueur(lot, contexte)) annoncer(contexte, { unite: lot.unite, nom: 'coupe_vendue', montant: prix });
    if (contexte.lire<EtatDesForets>('forets').gestion.contrats.length > 0) contexte.ordonner('forets', { type: 'coupe_geree_vendue', unite: lot.unite, volumeM3: versM3(lot.volumeAnnonce) });
    if (monde().scenario !== undefined && lot.chablis) contexte.ordonner(MODULE_DU_SCENARIO, { type: 'chablis_vendus', vendeur: lot.vendeur, acheteur, composants: bois, prixDuBoisM3: prixDuBoisASciageM3(prix, bois, lot.exploitationM3) });
    if (lot.parLeGestionnaire) contexte.ordonner('forets', { type: 'coupe_du_gestionnaire_vendue', volumeM3: versM3(volumeTotal(lot.composants)) });
    return inscrireLaVente(etat, lot, achat, contexte);
  }

  // Un industriel ne scie rien, même si des arbres ont grossi depuis la mise en vente. Une scierie revend ce qu'elle ne
  // scie pas (D-0404 P2).
  function boisDeLAcheteur(bois: Composant[], { acheteur, pour: rang }: Achat, { lire, jourDeJeu }: ContexteDePas): Composant[] {
    if (monde().industriels.includes(acheteur)) return bois.map((c) => ({ ...c, usage: 'industrie' }));
    return rang === undefined ? bois : exterieur.boisPour(scierieActuelle(lire, monde(), rang), bois, jourDeJeu);
  }

  const mention = (lot: LotSurPied, contexte: ContexteDePas): { certifie?: true } => (boisCertifie.porteLaMention(lot, contexte) ? { certifie: true } : {});

  const pour = (achat: Achat) => (achat.pour === undefined ? {} : { pour: achat.pour });

  // Sa consigne d'achat compte ce bois en moins.
  function raconterLAchat(lot: LotSurPied, { prix, pour: rang }: Achat, contexte: ContexteDePas): void {
    if (rang !== undefined) contexte.ordonner(MODULE_DE_LA_SCIERIE, { type: 'bois_achete', pour: rang, bois: boisDuLot(lot, monde(), contexte.lire) });
    annoncer(contexte, { unite: lot.unite, nom: lot.livreeA === undefined ? 'bois_achete' : 'coupe_livree', montant: prix });
  }

  // Une forêt ne change pas de main pendant que ses coupes sont en vente.
  const vendeurDe = (lot: LotSurPied, { lire }: ContexteDePas) => proprietesActuelles(monde(), lire<EtatDesForets>('forets')).de(lot.unite);

  // Entre la mise en vente et la vente, la forêt a poussé ou perdu des arbres.
  function couper(lot: LotSurPied, lotsRestants: number, contexte: ContexteDePas): Composant[] {
    const unite = contexte.lire<EtatDeLaForet>('croissance').unites[lot.unite];
    const presents = unite.peuplement.volumeParClasse;
    const prelevement = lot.repartDeZero ? partEgale(presents, lotsRestants) : lot.prelevement.map((v, classe) => Math.min(v, presents[classe]));
    const proprietaire = vendeurDe(lot, contexte);
    const repartDeZero = lot.repartDeZero && lotsRestants === 1;
    const coupeRase = repartDeZero ? { coupeRase: { par: proprietaire.id, surfaceM2: monde().unites[lot.unite].surfaceM2 } } : {};
    prelever(contexte, { unite: lot.unite, prelevement, repartDeZero, ...(lot.gainDeQualite === undefined ? {} : { gainDeQualite: lot.gainDeQualite }), ...coupeRase, ...renouvellement.reprise(proprietaire, unite, contexte.jourDeJeu) });
    return composer(prelevement, unite, monde());
  }

  function ramasser(lot: LotSurPied, lotsRestants: number, contexte: ContexteDePas): Composant[] {
    const part = 1 / lotsRestants;
    const bois = composerLesChablis(contexte.lire<EtatDeLaForet>('croissance').unites[lot.unite], monde(), part);
    contexte.ordonner('croissance', { type: 'sortir_les_chablis', unite: lot.unite, part });
    return bois;
  }

  // Les arbres ont déjà quitté le compte de la forêt : seul le bois du chantier change de mains.
  function cederLaCoupe(etat: EtatDuMarche, lot: LotSurPied, { chantier }: NonNullable<LotSurPied['revente']>, achat: Achat, contexte: ContexteDePas): EtatDuMarche {
    const { acheteur, prix } = achat;
    const pourLIndustrie = monde().industriels.includes(acheteur);
    const composants = boisDeLAcheteur(lot.composants, achat, contexte);
    contexte.ordonner('exploitation', { type: 'ceder', id: chantier, acheteur, composants, prix, certifie: boisCertifie.porteLaMention(lot, contexte), ...pour(achat), ...(pourLIndustrie ? {} : { prixDuBoisM3: prixDuBoisASciageM3(prix, composants, lot.exploitationM3) }) });
    if (acheteur === monde().joueur) raconterLAchat(lot, achat, contexte);
    payerEnEcheances(lot, acheteur, prix, contexte);
    return inscrireLaVente(etat, lot, achat, contexte);
  }

  function inscrireLaVente(etat: EtatDuMarche, lot: LotSurPied, achat: Achat, contexte: ContexteDePas): EtatDuMarche {
    const { jourDeJeu: jour } = contexte;
    const { acheteur, prix } = achat;
    const cotations = coter(etat, lot, acheteur, prix, jour);
    return {
      ...etat,
      lots: etat.lots.filter((l) => l.id !== lot.id),
      ventes: [...etat.ventes, { jour, lot: lot.id, unite: lot.unite, vendeur: lot.vendeur, acheteur, prix, aScierM3: aScierM3(boisDeLAcheteur(lot.composants, achat, contexte)), volumeAnnonce: lot.volumeAnnonce, ...pour(achat) }],
      cotations: [...etat.cotations, ...cotations],
      prochaineCotation: etat.prochaineCotation + cotations.length,
    };
  }

  // Ce que coûte sur pied chaque m³ à scier : le prix du lot, moins ce que rapporte le reste
  // de son bois une fois sorti.
  function prixDuBoisASciageM3(prix: Centimes, composants: Composant[], exploitationM3: Centimes): Centimes {
    const aScier = aScierM3(composants);
    const leReste = composants.filter((c) => c.usage !== 'sciage').reduce((s, c) => s + versM3(c.volume) * (prixAuBordM3(c, monde()) - exploitationM3), 0);
    return aScier === 0 ? 0 : Math.round((prix - leReste) / aScier);
  }

  // D-0290 P9 : une vente sur pied se paie en échéances égales ; la dernière porte les
  // centimes restants. Le vendeur verse ses contributions sur chaque encaissement (P6).
  function payerEnEcheances(lot: LotSurPied, acheteur: string, prix: Centimes, contexte: ContexteDePas): void {
    const { nombre, intervalle_mois: intervalleMois } = lireTable(p, 'echeances_paiement_sur_pied');
    const part = Math.floor(prix / nombre);
    // Le propriétaire a déjà versé les contributions de cette coupe à sa première vente.
    const taux = lot.revente === undefined ? monde().unites[lot.unite].prelevementsSurLaVente : 0;
    const forets = contexte.lire<EtatDesForets>('forets');
    const jeGere = lot.revente === undefined && estConfiee(forets, lot.vendeur);
    // D-0226 G4 : une coupe restée invendue à la fin du contrat n'est plus au gestionnaire.
    const { confiee } = forets.gestion;
    for (let rang = 1; rang <= nombre; rang++) {
      const montant = rang === nombre ? prix - part * (nombre - 1) : part;
      const delai = enJours(rang * intervalleMois);
      // Une livraison interne ne déplace pas d'argent ; ses contributions restent dues (U-0155).
      if (acheteur !== lot.vendeur) payerPlusTard(contexte, delai, { de: acheteur, vers: lot.vendeur, montant, motif: { poste: acheteur === monde().joueur ? 'achat_de_bois' : 'vente_de_bois', unite: lot.unite } });
      payerPlusTard(contexte, delai, { de: lot.vendeur, vers: EXTERIEUR, montant: appliquerTaux(montant, taux), motif: { poste: 'contributions', unite: lot.unite } });
      if (jeGere) payerPlusTard(contexte, delai, { de: lot.vendeur, vers: monde().joueur, montant: gestion.commission(montant), motif: { poste: 'commission_de_gestion', unite: lot.unite } });
      if (lot.parLeGestionnaire && confiee !== null) payerPlusTard(contexte, delai, { de: lot.vendeur, vers: EXTERIEUR, montant: gestion.commission(montant, confiee.taux), motif: { poste: 'remuneration_du_gestionnaire', unite: lot.unite } });
    }
  }

  const arbresDuLot = (lot: LotSurPied, { lire }: ContexteDePas): ArbresCoupes[] => arbresDeLaCoupe(lot, lire<EtatDeLaForet>('croissance').unites[lot.unite]);

  const diametreDesArbres = (arbres: ArbresCoupes[]): { diametreCm?: number } =>
    diametreDeLaCoupe(monde().diametresCm.map((_, classe) => arbres.reduce((s, { volumeParClasse }) => s + volumeParClasse[classe], 0)), monde());

  // Un lot mêle souvent plusieurs essences : son prix se partage entre elles selon leur
  // valeur estimée, pour que chacune garde son indice (D-0207 M1, par produit fin).
  function coter(etat: EtatDuMarche, lot: LotSurPied, acheteur: string, prix: Centimes, jour: number): Cotation[] {
    const estimation = estimer(lot, etat.indices, monde());
    // D-0371 P1 : un achat du dehors compte comme toute vente du bassin. Une vente à soi-même, non (D-0207 M3).
    if (estimation === 0 || acheteur === lot.vendeur) return [];
    const rangs = acheteurs(monde());
    return lot.composants.flatMap((c, i): Cotation[] => {
      const scie = monde().essences[c.essence].scie;
      if (c.usage !== 'sciage' || scie === undefined) return [];
      return [{
        id: etat.prochaineCotation + i,
        produit: scie.prixSurPied,
        region: monde().region,
        jour,
        prixUnitaireCentimes: Math.round((etat.indices[scie.prixSurPied] * prix) / estimation),
        volumeM3: c.volume,
        vendeur: rangs.length + lot.unite,
        acheteur: rangs.indexOf(acheteur),
      }];
    });
  }

  // Une offre doit dépasser le prix de retrait (D-0207 M6) : le minimum du joueur, lui, suffit.
  function prixDeRetrait(lot: LotSurPied, etat: EtatDuMarche, contexte: ContexteDePas): Centimes {
    if (lot.prixMinimum !== undefined) return lot.prixMinimum - 1;
    const estimation = estimer(lot, etat.indices, monde());
    const part = partAttendue(lot.vendeur, etat.lots, contexte.jourDeJeu, p);
    return lot.chablis ? Math.min(Math.round(estimation * part), boisMenace.limite(lot, contexte)) : prixDemande(estimation, part, lot.seancesPassees, p);
  }

  // D-0321 P4, D-0360 P2 : la grande ligne restée hors du bassin prend ce que personne n'a pris, si le
  // vendeur accepte son prix ; null sinon.
  function offreDuDehors(lot: LotSurPied, etat: EtatDuMarche, contexte: ContexteDePas): Centimes | null {
    const offre = exterieur.offreDeLaGrandeLigne(lot, contexte.jourDeJeu);
    const limite = lot.prixMinimum ?? prixDeRetrait(lot, etat, contexte);
    return offre !== null && offre > 0 && rachatAccepteParLeProprietaire(offre, limite) ? offre : null;
  }

  function refuserUneOffre(lot: LotSurPied, montant: Centimes, indices: EtatDuMarche['indices'], jour: number): LotSurPied {
    const estimation = estimer(lot, indices, monde());
    if (estimation === 0) return lot;
    const part = montant / estimation;
    // Une offre plus basse n'efface pas la meilleure des dernières semaines.
    if (lot.offreRefusee !== undefined && lot.offreRefusee.jour >= debutDesOffresRecentes(jour, p) && lot.offreRefusee.part >= part) return lot;
    return { ...lot, offreRefusee: { jour, part } };
  }

  function resultat(lot: LotSurPied, offres: OffreSousPli[], vente: { prix: Centimes; acheteur: string } | undefined): ResultatDUnLot {
    const recues = offres.filter((o) => o.lot === lot.id);
    const rangDuJoueur = acheteurs(monde()).indexOf(monde().joueur);
    return {
      unite: lot.unite,
      essence: essenceDominante(lot.composants),
      volumeAnnonce: lot.volumeAnnonce,
      prix: vente?.prix ?? null,
      // La grande ligne hors du bassin n'a pas déposé d'enveloppe, mais elle a bien fait une offre.
      offres: recues.length + (vente?.acheteur === EXTERIEUR ? 1 : 0),
      acheteur: vente?.acheteur ?? null,
      offreDuJoueur: recues.find((o) => o.acheteur === rangDuJoueur)?.montantCentimes ?? null,
    };
  }

  function tenirLaSeance(etat: EtatDuMarche, contexte: ContexteDePas): EtatDuMarche {
    const catalogue = lotsDeLaSeance(etat, contexte.jourDeJeu, monde());
    // D-0184 : le prix de retrait caché est la limite du vendeur, son estimation.
    const lots = catalogue.map((lot) => ({ id: lot.id, vendeur: lot.unite, prixRetraitCentimes: prixDeRetrait(lot, etat, contexte), volumeM3: aScierM3(lot.composants) }));
    const { attributions, invendus } = depouiller(lots, etat.offres, etat.plafonds ?? [], tirage(contexte));
    const rangs = acheteurs(monde());
    const vendus = new Map(attributions.map((a): [number, Achat] => {
      const offre = etat.offres.find((o) => o.lot === a.lot && o.acheteur === a.acheteur)!;
      return [a.lot, { prix: a.prixCentimes, acheteur: rangs[a.acheteur], ...(offre.pour === undefined ? {} : { pour: offre.pour }) }];
    }));
    const { plafonds: _, ...sansPlafonds } = etat;
    let suivant: EtatDuMarche = { ...sansPlafonds, offres: [] };
    for (const [lot, achat] of vendus) suivant = conclure(suivant, lot, achat, contexte);
    for (const lot of catalogue.filter((l) => invendus.includes(l.id))) {
      const prix = offreDuDehors(lot, etat, contexte);
      if (prix === null) continue;
      suivant = conclure(suivant, lot.id, { acheteur: EXTERIEUR, prix }, contexte);
      vendus.set(lot.id, { prix, acheteur: EXTERIEUR });
    }
    const derniereSeance = { jour: contexte.jourDeJeu, lots: catalogue.map((lot) => resultat(lot, etat.offres, vendus.get(lot.id))) };
    const sansAcheteur = (id: number) => {
      const { prixRetraitCentimes } = lots.find((lot) => lot.id === id)!;
      return seanceSansAcheteur(etat.offres.filter((o) => o.lot === id).map((o) => ({ atteintLePrix: o.montantCentimes > prixRetraitCentimes })));
    };
    const voulus = new Set(invendus.filter((id) => !sansAcheteur(id)));
    const lotsRestants = suivant.lots.map((l) => {
      if (!invendus.includes(l.id)) return l;
      // Une offre au-dessus du prix de retrait n'a pas été refusée : son acheteur n'avait plus d'argent ou de place.
      const { prixRetraitCentimes } = lots.find((lot) => lot.id === l.id)!;
      const montants = etat.offres.filter((o) => o.lot === l.id && o.montantCentimes <= prixRetraitCentimes).map((o) => o.montantCentimes);
      const suivantLot = { ...l, enGreAGre: true };
      return montants.length === 0 ? suivantLot : refuserUneOffre(suivantLot, Math.max(...montants), etat.indices, contexte.jourDeJeu);
    });
    const forets = contexte.lire<EtatDesForets>('forets');
    const desAutres = catalogue.filter((l) => !leJoueurVend(monde(), forets, l));
    const m3 = (presentes: LotSurPied[]) => versM3(presentes.reduce((s, l) => s + l.volumeAnnonce, 0));
    const seances = noterUneSeance(etat.seances ?? fermerLeMoisDesSeances(undefined), { presenteM3: m3(desAutres), venduM3: m3(desAutres.filter((l) => vendus.has(l.id))) });
    return retirerLesInvendus({ ...suivant, derniereSeance, lots: lotsRestants, seances }, voulus, contexte);
  }

  // D-0289 P5 : après plusieurs séances sans acheteur, le lot est retiré et revient plus tard.
  // Un lot de gré à gré compte les séances du mois ; un lot public, les seules grandes.
  // `voulus` : ceux qu'un acheteur voulait à ce prix, sans la place ou l'argent pour les prendre.
  function retirerLesInvendus(etat: EtatDuMarche, voulus: Set<number>, contexte: ContexteDePas): EtatDuMarche {
    const jour = contexte.jourDeJeu;
    const { ventes } = monde();
    const publicAdmis = ventes.lotPublicAdmis(positionDansLAnnee(jour).mois);
    const presentes = new Set(lotsDeLaSeance(etat, jour, monde()).map((l) => l.id));
    const lots = etat.lots.map((l) => {
      const attendAussi = !l.enSeance && l.enVenteDepuis !== null && (publicAdmis || !estPublic(l, monde()));
      return (presentes.has(l.id) && !voulus.has(l.id)) || attendAussi ? { ...l, seancesPassees: l.seancesPassees + 1 } : l;
    });
    const vieillis = lots.flatMap((l) => {
      if (!l.chablis || l.revente !== undefined) return l;
      const suivant = boisMenace.rafraichir(l, lots.filter((autre) => autre.unite === l.unite && autre.revente === undefined).length, contexte);
      if (suivant === null && vendParLeJoueur(l, contexte)) annoncer(contexte, { unite: l.unite, nom: 'coupe_invendue' });
      return suivant ?? [];
    });
    // Une coupe rendue reste en vente : personne d'autre ne la fera.
    const aRetirer = (l: LotSurPied) => ventes.lotRetire(l.seancesPassees, l.chablis === true) && l.revente?.rendu === undefined;
    const retourLe = jour + enJours(ventes.moisAvantRepresentation);
    // Un lot de gré à gré n'est jamais passé en séance : sa vente finit ici (D-0360 P2), ou dès cette
    // séance si c'est du bois couché (D-0369 P2).
    const offertAuDehors = (l: LotSurPied) => !l.enSeance && (aRetirer(l) || (l.enGreAGre && l.seancesPassees > 0 && grandeLigneOffreALaSeanceSurUnGreAGre(l.chablis === true)));
    let suivant: EtatDuMarche = { ...etat, lots: vieillis };
    for (const l of vieillis.filter(offertAuDehors)) {
      const prix = offreDuDehors(l, suivant, contexte);
      if (prix !== null) suivant = conclure(suivant, l.id, { acheteur: EXTERIEUR, prix }, contexte);
    }
    // Les lots d'une même coupe ont été présentés ensemble : ils se retirent ensemble.
    const parUnite = new Map<number, number>();
    const auJoueur = new Set<number>();
    for (const l of suivant.lots.filter(aRetirer)) {
      if (l.revente !== undefined) contexte.ordonner('exploitation', { type: 'reprendre', id: l.revente.chantier });
      else if (vendParLeJoueur(l, contexte) && !l.parLeGestionnaire) auJoueur.add(l.unite);
      else parUnite.set(l.unite, (parUnite.get(l.unite) ?? 0) + l.partDeLaCoupe);
    }
    // Le joueur décide lui-même de ce qu'il fait d'une coupe invendue.
    for (const unite of auJoueur) annoncer(contexte, { unite, nom: 'coupe_invendue' });
    const retires = [...parUnite].map(([unite, partDeLaCoupe]): UniteRetiree => ({ unite, partDeLaCoupe, retourLe }));
    return { ...suivant, lots: suivant.lots.filter((l) => !aRetirer(l)), retires: [...suivant.retires, ...retires] };
  }

  function mettreAJourLesIndices(etat: EtatDuMarche, jour: number): EtatDuMarche {
    const cotations = etat.cotations.filter((c) => c.jour > jour - fenetre());
    const ecart = lireNombre(p, 'ecart_aberrant');
    const indices = Object.fromEntries(
      Object.entries(etat.indices).map(([produit, precedent]) => [produit, indice(cotations, produit, monde().region, jour, fenetre(), precedent, ecart)]),
    );
    return { ...etat, cotations, indices, ventes: etat.ventes.filter((v) => v.jour > jour - fenetre()) };
  }

  function remettreEnVente(etat: EtatDuMarche, { id, unite, acheteur, composants, coutM3 }: BoisDuChantier, rendu: true | undefined, jour: number): EtatDuMarche {
    const aVendre = composants.map(aVendreEntier);
    const enSeance = peutPasserEnSeance(aVendre);
    const lot: LotSurPied = {
      id: etat.prochainLot, unite, vendeur: acheteur, partDeLaCoupe: 1, prelevement: [], repartDeZero: false, composants: aVendre, volumeAnnonce: volumeTotal(composants), exploitationM3: coutM3,
      creeLe: jour, enVenteDepuis: jour, enSeance, enGreAGre: !enSeance, revente: { chantier: id, ...(rendu === undefined ? {} : { rendu }) }, seancesPassees: 0,
    };
    return { ...etat, prochainLot: etat.prochainLot + 1, lots: [...etat.lots, lot] };
  }

  function executer(etat: EtatDuMarche, ordre: OrdreDuMarche, contexte: ContexteDePas): EtatDuMarche {
    switch (ordre.type) {
      case 'creer_lot':
        return { ...etat, prochainLot: etat.prochainLot + 1, lots: [...etat.lots, { ...ordre.lot, id: etat.prochainLot, creeLe: contexte.jourDeJeu, enVenteDepuis: null, seancesPassees: 0 }], retires: etat.retires.filter((r) => r.unite !== ordre.lot.unite) };
      case 'remettre_en_vente':
        return remettreEnVente(etat, ordre.bois, ordre.rendu, contexte.jourDeJeu);
      case 'ouvrir_a_la_vente': {
        const lot = etat.lots.find((l) => l.id === ordre.lot);
        if (lot?.faconne) return faireCouper(etat, lot, contexte);
        if (lot?.livreeA !== undefined) return livrerASaScierie(etat, lot, lot.livreeA, contexte);
        return { ...etat, lots: etat.lots.map((l) => (l.id === ordre.lot ? { ...l, enVenteDepuis: contexte.jourDeJeu } : l)) };
      }
      case 'retirer':
        return { ...etat, lots: etat.lots.filter((l) => l.id !== ordre.lot) };
      case 'retirer_apres_un_sinistre': {
        const touchees = new Set(ordre.unites);
        return { ...etat, lots: etat.lots.filter((l) => l.revente !== undefined || !touchees.has(l.unite)), retires: etat.retires.filter((r) => !touchees.has(r.unite)) };
      }
      case 'offrir':
        return { ...etat, offres: ajouterLOffre(etat.offres, ordre.offre) };
      case 'plafonner':
        return { ...etat, plafonds: [...(etat.plafonds ?? []), ordre.plafond] };
      case 'refuser_une_offre':
        return { ...etat, lots: etat.lots.map((l) => (l.id === ordre.lot ? refuserUneOffre(l, ordre.montant, etat.indices, contexte.jourDeJeu) : l)) };
      case 'conclure':
        return conclure(etat, ordre.lot, ordre, contexte);
    }
  }

  return {
    nom: 'marche',
    rythme: 'jour',
    etape: 'marche',
    etatInitial: (): EtatDuMarche => ({
      derniereSeance: null,
      prochainLot: 1,
      prochaineCotation: 1,
      lots: [],
      retires: [],
      offres: [],
      indices: indicesDeDepart(p),
      cotations: [],
      ventes: [],
    }),
    agir(etat, contexte) {
      const { jourDeJeu } = contexte;
      const marche = etat as EtatDuMarche;
      const duJour = estPremierJourDuMois(jourDeJeu) ? { ...marche, seances: fermerLeMoisDesSeances(marche.seances) } : marche;
      const apresLaSeance = estJourDeSeance(jourDeJeu, monde(), p) ? tenirLaSeance(duJour, contexte) : duJour;
      if (!estPremierJourDuMois(jourDeJeu)) return apresLaSeance;
      const forets = contexte.lire<EtatDesForets>('forets');
      const enAttente = apresLaSeance.lots.filter((l) => attendUnAcheteur(l) && !leJoueurVend(monde(), forets, l)).map(({ id, volumeAnnonce }) => ({ id, volume: volumeAnnonce }));
      // Un lot retiré sans acheteur n'est pas vendu : il reviendra (D-0289 P5).
      const vendus = apresLaSeance.ventes.map(({ lot, volumeAnnonce }) => ({ id: lot, volume: volumeAnnonce }));
      return { ...mettreAJourLesIndices(apresLaSeance, jourDeJeu), attente: commencerLeMois(apresLaSeance.attente, enAttente, vendus) };
    },
    executerOrdre: (etat, ordre: Ordre, contexte) => executer(etat as EtatDuMarche, ordre as unknown as OrdreDuMarche, contexte),
  };
}
