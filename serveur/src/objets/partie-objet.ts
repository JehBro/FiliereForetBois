// Durable Object d'une partie : un par compte (D-0057). Il garde la partie, la calcule
// à la demande (D-0119) et tient le journal des échecs de la partie (D-0209 R6).

import { DurableObject } from 'cloudflare:workers';
import { creerHorloge, dateCible, noterRequete, reglerVitesses, type CommandeDeVitesse, type Horloge } from '../../../noyau/src/horloge/horloge';
import type { EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { parametresEffectifs } from '../../../noyau/src/parametres/fichier';
import { lireNombre, type Parametres } from '../../../noyau/src/parametres/lecture';
import { COMMANDE_DE_CONSIGNE, regler } from '../../../noyau/src/partie-assemblee/consignes-du-joueur';
import { FORETS_PAR_TRANCHE, foretsDOrigine, preparerLaDecoupe, trancheDe, type Cadastre, type ParcelleDuCadastre } from '../../../noyau/src/bassin/redessins';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { lireCommandeDeForet, lireDemandeDeDecoupe, type CommandeDeForet, type DemandeDeDecoupe, type RefusDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { lireCommandeDePret, type CommandeDePret } from '../../../noyau/src/partie-assemblee/emprunts';
import { fichierDuScenario } from '../../../noyau/src/partie-assemblee/depart-du-scenario';
import { rangDuMois } from '../../../noyau/src/partie-assemblee/mouvements-du-joueur';
import { assemblerLaPartie, type BassinDeLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { VueDesEquipes } from '../../../noyau/src/partie-assemblee/vue-des-equipes';
import { lireCommandeDeChantier, type CommandeDeChantier, type RefusDeChantier } from '../../../noyau/src/partie-assemblee/chantiers';
import { lireCommandeDEquipe, type CommandeDEquipe, type RefusDEquipe } from '../../../noyau/src/partie-assemblee/equipes-du-joueur';
import { lireCommandeDeCertificat, MODULE_DU_CERTIFICAT, type CommandeDeCertificat, type RefusDeCertificat, type VueDuCertificat } from '../../../noyau/src/partie-assemblee/chaine-de-controle';
import { enlevementsDeLaConsigne, MODULE_DU_DEPOT } from '../../../noyau/src/partie-assemblee/depot-du-joueur';
import { lireCommandeDeDepot, type CommandeDeDepot, type RefusDeDepot } from '../../../noyau/src/partie-assemblee/depots-de-la-partie';
import { lireOrdreDeProduction, type OrdreDeProduction, type RefusDePlan } from '../../../noyau/src/partie-assemblee/plan-de-production';
import { lireOrdreDePlan, type OrdreDePlan, type RefusDOrdreDePlan } from '../../../noyau/src/partie-assemblee/plans-du-joueur';
import { lireOrdreDuCarnet, type OrdreDuCarnet, type RefusDeReponse } from '../../../noyau/src/partie-assemblee/carnet-de-commandes';
import { lireCommandeDeTransfert, type CommandeDeTransfert, type RefusDeTransfert } from '../../../noyau/src/partie-assemblee/transferts-entre-parcs';
import { lireCommandeDeVoyage, MODULE_DES_VOYAGES, type CommandeDeVoyage, type RefusDeVoyage } from '../../../noyau/src/partie-assemblee/voyages-reserves';
import type { VueDuDepot } from '../../../noyau/src/partie-assemblee/vue-du-depot';
import { lireCommandeDeCamion, MODULE_DE_LA_FLOTTE, offreDeLaConsigne, type CommandeDeCamion, type RefusDeCamion } from '../../../noyau/src/partie-assemblee/flotte-du-joueur';
import { lireCommandeDeVente, type CommandeDeVente, type RefusDeVente } from '../../../noyau/src/partie-assemblee/ventes-au-bord-de-la-route';
import { lireCommandeDeCoupe, type CommandeDeCoupe, type RefusDeCoupe } from '../../../noyau/src/partie-assemblee/coupes-achetees-par-le-joueur';
import { MODULE_DES_OFFRES } from '../../../noyau/src/partie-assemblee/offres-de-coupe';
import type { BoisExpose } from '../../../noyau/src/partie-assemblee/vue-de-l-absence';
import type { VueDesPrevisions } from '../../../noyau/src/partie-assemblee/vue-des-previsions';
import type { VueDuMarche } from '../../../noyau/src/partie-assemblee/vue-du-marche';
import type { VueDeLaFlotte } from '../../../noyau/src/partie-assemblee/vue-de-la-flotte';
import { MODULE_DU_MATERIEL } from '../../../noyau/src/partie-assemblee/materiel-du-joueur';
import type { SimulationDePret, VueDesFinances, VueDuJournal } from '../../../noyau/src/partie-assemblee/vue-des-finances';
import type { ForetAGerer, ForetAVendre, VueDeParcelle } from '../../../noyau/src/partie-assemblee/vue-des-parcelles';
import { lireCommandeDeScierie, moduleDeLaCommande, type CommandeDeScierie, type RefusDeScierie, type RemplacementDeLigne } from '../../../noyau/src/partie-assemblee/scierie-du-joueur';
import { MODULE_DE_LA_SCIERIE, MODULE_DU_PARC } from '../../../noyau/src/partie-assemblee/exploitants';
import type { MaScierie, ScierieDuBassin } from '../../../noyau/src/partie-assemblee/vue-des-scieries';
import { consignesParDefaut, lireConsigne, seRegleParScierie, type BoisDuBassin, type Consigne } from '../../../noyau/src/supply/consignes';
import { joursParAnnee } from '../../../noyau/src/temps/calendrier';
import { dureeConservationJournalMs, fichierDuJeu, MS_PAR_JOUR, parametresDuJeu, type Env } from '../configuration';
import { consigner, purger as purgerLeJournal, type EntreeTechnique } from '../journal/journal-technique';
import { bassinDuDepart, pisteDeDepart, type Depart, type Piste } from '../partie/depart';
import { memeForme, parametresDuMonde, type ParametreDuJeu, type ReglageDEssai } from '../partie/essai';
import { noyauDuJeu, type VueDuJoueur } from '../partie/noyau-du-jeu';
import { clesARetirer, decompresser, lire as lireLeCasier, preparer, type Casier } from '../partie/rangement';
import { rattraper, recevoirCommande, reponseAuNavigateur, type Commande, type Noyau, type Partie as PartieDeJeu } from '../partie/serveur-de-partie';
import { rangDuJourDeLaCarte } from '../partie/jour-de-la-carte';
import { AUCUNE_VISITE, noterAbsence, noterLecture, noterResumeLu, type Visite, type Visites } from '../partie/visites';
import type { Notion } from '../../../noyau/src/encyclopedie/encyclopedie';
import { lireCommandeDeCarte, MODULE_DES_CARTES, type CommandeDeCarte, type RefusDeCarte, type VueDesCartes } from '../../../noyau/src/partie-assemblee/cartes-du-joueur';
import { lireCommandeDeContrat, MODULE_DES_CONTRATS, type CommandeDeContrat, type RefusDeContrat } from '../../../noyau/src/partie-assemblee/contrats-d-appro';
import { dateDuJoueur, daterLaForetAGerer, daterLaForetAVendre, daterLaParcelle, daterLaScierieDuBassin, daterLaSituation, daterMaScierie, daterLeJournal, daterLaFlotte, daterLeDepot, daterLeMarche, daterLeScenario, daterLesEquipes, daterLesFinances, daterLesPrevisions, type DateDuJoueur } from '../partie/vues-datees';
import { prendre, type Instantane } from '../retours/instantane';

// Choix techniques, pas des règles du jeu. Un jour de jeu coûte environ 10 ms sur un bassin
// entier, et Cloudflare accorde 30 s à une requête.
const BUDGET_JOURS_PAR_REQUETE = 90;
const PHOTOS_GARDEES = 2;
// Pendant l'absence du joueur, la partie avance seule quelques fois par jour réel, pour
// qu'il ne reste presque rien à calculer à son retour (ARCHITECTURE §5.4 bis, point 2).
const MS_ENTRE_DEUX_REVEILS = MS_PAR_JOUR / 4;
// Un joueur parti depuis longtemps ne coûte plus rien : tout se calculera s'il revient.
const JOURS_REELS_D_ABSENCE_SUIVIS = 30;

// D-0290 P4 : les bots jouent seuls une année avant l'arrivée du joueur.
const JOURS_AVANT_LE_JOUEUR = joursParAnnee();

// Ce qui est rangé à chaque requête ; l'état et les photos sont à part, en morceaux.
interface Entete {
  // Choisi une fois, au premier lancement (D-0263).
  depart: Depart;
  // Objectifs suivis ; le joueur en change quand il veut (D-0266 point 3).
  piste: Piste;
  // Jour où le joueur arrive, après l'année des bots seuls.
  arrivee: number;
  jourCalcule: number;
  horloge: Horloge;
  // D-0138 : toutes les commandes datées ; avec une photo, elles redonnent l'état.
  journal: Commande[];
  // Changements de vitesse (U-0125) : ils règlent l'horloge, aucun module du noyau ne les applique.
  journalDesVitesses: CommandeDeVitesse[];
  // Les réglages d'un monde d'essai (D-0139) ; absent d'une partie de joueur.
  essai?: ReglageDEssai[];
  visites: Visites;
  // D-0117 : dernier jour réel, au calendrier universel, où le joueur a reçu sa carte.
  carteDuJour: number | null;
  etat: Casier;
  photos: { jour: number; casier: Casier }[];
}

// La partie en mémoire, tant que l'objet reste éveillé.
interface PartieOuverte {
  entete: Entete;
  partie: PartieDeJeu<EtatPartie>;
  noyau: Noyau<EtatPartie, VueDuJoueur>;
  jeu: ReturnType<typeof assemblerLaPartie>;
  parametres: Parametres;
}

// Une parcelle vue par le joueur, et ce qu'il y a demandé depuis le dernier jour calculé.
export type ParcelleDuJoueur = VueDeParcelle<DateDuJoueur> & { demandeEnAttente: CommandeDeForet['type'] | null };

// Pourquoi une commande n'est pas prise ; le code sert de clé aux phrases de l'écran.
export type RefusDeCommande = 'commande_refusee' | 'demande_en_attente' | RefusDeForet | RefusDeScierie | RefusDEquipe | RefusDeChantier | RefusDeCamion | RefusDeDepot | RefusDeVoyage | RefusDeCoupe | RefusDeVente | RefusDeContrat | RefusDeTransfert | RefusDeReponse | RefusDePlan | RefusDOrdreDePlan | RefusDeCarte | RefusDeCertificat;

export type CartesDuJoueur = VueDesCartes & { enAttente: string[] };

export type MarcheDuJoueur = VueDuMarche<DateDuJoueur> & { lotsEnAttente: number[]; contratEnAttente: boolean; certificat: VueDuCertificat<DateDuJoueur> & { enAttente: boolean } };

// V4 (D-0271) : les scieries du bassin, et celles du joueur, dans l'ordre d'achat (D-0329 P5).
export interface ScieriesDuJoueur {
  scieries: ScierieDuBassin<DateDuJoueur>[];
  miennes: MaScierie<DateDuJoueur>[];
  // Ce qu'on peut choisir d'acheter.
  bois: BoisDuBassin;
  demandeEnAttente: boolean;
}

// V18 : ses équipes et ses chantiers.
export type EquipesDuJoueur = VueDesEquipes<DateDuJoueur> & { demandeEnAttente: boolean };
export type DepotDuJoueur = VueDuDepot<DateDuJoueur> & { demandeEnAttente: boolean; voyageEnAttente: boolean };
export type FlotteDuJoueur = VueDeLaFlotte<DateDuJoueur> & { demandeEnAttente: boolean };

// V15 : ce que l'administrateur lit et exporte.
export interface MondeDEssai {
  version: string;
  region: string;
  jourDeJeu: number;
  parametres: ParametreDuJeu[];
  reglages: ReglageDEssai[];
  vitesses: CommandeDeVitesse[];
}

// U-0125 : en années de jeu par jour réel ; zéro, c'est la pause (D-0149).
export interface VitessesDuTemps {
  connecte: number;
  absence: number;
  minimumAbsence: number;
  maximum: number;
}

// V11 (D-0274 point 1) : avec les finances et les consignes, ce qu'il faut savoir avant de partir.
export interface AvantDePartir {
  vitesses: VitessesDuTemps;
  bois: BoisExpose[];
  parcellesAvecDuBoisAuSol: number[];
  scieries: { rang: number; joursDeSciage: number }[];
}

// V10 : ce qui s'est passé pendant l'absence du joueur, et où en est le rattrapage.
export interface Retour {
  depuis: DateDuJoueur;
  moisRattrapes: number;
  moisTotal: number;
  avant: Omit<Visite, 'jour'>;
  maintenant: Omit<Visite, 'jour'>;
  evenements: VueDuJournal<DateDuJoueur>['evenements'];
}

// V9 ; le filtre « depuis ma dernière visite » part du nombre d'événements plus récents.
export type JournalDuJoueur = VueDuJournal<DateDuJoueur> & { absence: { depuis: DateDuJoueur; nombreDEvenements: number } | null };

// Ce que l'écran V6 montre (D-0267).
export interface ConsignesDuJoueur {
  consignes: Consigne[];
  // Celles de chacune de ses scieries (D-0329 P5).
  scieries: { rang: number; consignes: Consigne[] }[];
  parDefaut: Consigne[];
  delaisDeVente: Record<string, number>;
  bois: BoisDuBassin;
  // Métiers où le joueur a des actifs : un onglet chacun.
  metiers: string[];
  pertesMaximalesParSemaine: number;
}

const CLE_ENTETE = 'partie';
const CLE_JOURNAL = 'journal_technique';

export class Partie extends DurableObject<Env> {
  private ouverte: PartieOuverte | null = null;
  private travailEnCours: Promise<unknown> = Promise.resolve();

  // Deux requêtes arrivées ensemble se suivent : sinon la plus lente à s'enregistrer
  // effacerait le travail de l'autre.
  private chacunSonTour<T>(travail: () => Promise<T>): Promise<T> {
    const suite = this.travailEnCours.then(travail);
    this.travailEnCours = suite.catch(() => undefined);
    return suite;
  }

  async estCommencee(): Promise<boolean> {
    return (await this.ctx.storage.get(CLE_ENTETE)) !== undefined;
  }

  private parametresDe({ essai }: Pick<Entete, 'essai'>): Parametres {
    return essai === undefined ? parametresDuJeu(this.env) : parametresEffectifs(fichierDuJeu(this.env), 'essai', essai);
  }

  private async assembler(depart: Depart, parametres: Parametres) {
    const nom = bassinDuDepart(depart);
    const reponse = await this.env.FICHIERS.fetch(`https://fichiers/bassins/${nom}.json.gz`);
    if (!reponse.ok || reponse.body === null) throw new Error(`bassin « ${nom} » absent du serveur`);
    const bassin = await decompresser<BassinDeLaPartie>(reponse.body);
    const { notions } = await (await this.env.FICHIERS.fetch('https://fichiers/encyclopedie.json')).json<{ notions: Notion[] }>();
    return assemblerLaPartie(() => bassin, parametres, () => notions, depart.scenario === undefined ? null : fichierDuScenario(depart.scenario, parametres));
  }

  // null tant que le joueur n'a pas choisi son départ (V16).
  private async ouvrir(): Promise<PartieOuverte | null> {
    if (this.ouverte !== null) return this.ouverte;
    const entete = await this.ctx.storage.get<Entete>(CLE_ENTETE);
    if (entete === undefined) return null;
    const parametres = this.parametresDe(entete);
    const [assemblee, etat] = await Promise.all([this.assembler(entete.depart, parametres), lireLeCasier<EtatPartie>(this.ctx.storage, entete.etat)]);
    const { jourCalcule, journal } = entete;
    const partie: PartieDeJeu<EtatPartie> = { etat, jourCalcule, journal, photos: [], essai: entete.essai !== undefined };
    this.ouverte = { entete, partie, ...jeuDeLaPartie(assemblee) };
    return this.ouverte;
  }

  // Tout s'écrit d'un seul tenant : l'en-tête ne peut pas désigner des morceaux absents.
  private async ranger(ouverte: PartieOuverte): Promise<void> {
    const { entete, partie } = ouverte;
    const aChange = partie.jourCalcule !== entete.jourCalcule || entete.etat.morceaux === 0;
    // L'état à la date atteinte, à la fin de chaque tranche (D-0119).
    const etat = aChange ? await preparer(`etat:${partie.jourCalcule}`, partie.etat) : null;
    const derniere = partie.photos.at(-1);
    const nouvellePhoto = derniere !== undefined && derniere.jour !== entete.photos.at(-1)?.jour ? derniere : null;
    const photo = nouvellePhoto === null ? null : await preparer(`photo:${nouvellePhoto.jour}`, nouvellePhoto.etat);
    const photos = photo === null ? entete.photos : [...entete.photos, { jour: nouvellePhoto!.jour, casier: photo.casier }].slice(-PHOTOS_GARDEES);

    const suivant: Entete = { ...entete, jourCalcule: partie.jourCalcule, journal: partie.journal, etat: etat?.casier ?? entete.etat, photos };
    const casiers = (e: Entete) => [e.etat, ...e.photos.map((ph) => ph.casier)];
    const ecriture = this.ctx.storage.put({ ...etat?.valeurs, ...photo?.valeurs, [CLE_ENTETE]: suivant });
    const inutiles = clesARetirer(casiers(entete), casiers(suivant));
    const effacement = inutiles.length > 0 ? this.ctx.storage.delete(inutiles) : undefined;
    this.ouverte = { ...ouverte, entete: suivant, partie: { ...partie, photos: partie.photos.slice(-1) } };
    await Promise.all([ecriture, effacement]);
  }

  // L'horloge de la partie part du choix du joueur, pas de sa connexion.
  // Rend false si la partie existe déjà : le départ ne se choisit qu'une fois.
  commencer(depart: Depart, estUnEssai = false): Promise<boolean> {
    return this.chacunSonTour(async () => {
      if (await this.estCommencee()) return false;
      const parametres = parametresDuJeu(this.env);
      const assemblee = await this.assembler(depart, parametres);
      const commune = creerHorloge(Date.now(), parametres);
      // Un scénario s'ouvre à sa date ; une partie ordinaire, à celle de tous les nouveaux joueurs.
      const ouverture = assemblee.monde().scenario?.ouvertureLe;
      const horloge = { ...commune, jourDeReference: ouverture ?? commune.jourDeReference + JOURS_AVANT_LE_JOUEUR };
      const jour = dateCible(horloge, Date.now()) - JOURS_AVANT_LE_JOUEUR;
      // La graine vient de l'aléa du serveur, une fois pour toutes : ensuite tout est déterministe (D-0136).
      const graine = crypto.getRandomValues(new Uint32Array(1))[0];
      const etat = assemblee.nouvellePartie(graine, jour);
      const partie: PartieDeJeu<EtatPartie> = { etat, jourCalcule: jour, journal: [], photos: [{ jour, etat }], essai: estUnEssai };
      const entete: Entete = { depart, piste: pisteDeDepart(depart), arrivee: jour + JOURS_AVANT_LE_JOUEUR, jourCalcule: jour, horloge, journal: [], journalDesVitesses: [], visites: AUCUNE_VISITE, carteDuJour: null, etat: { nom: '', morceaux: 0 }, photos: [], ...(estUnEssai ? { essai: [] } : {}) };
      await this.ranger({ entete, partie, ...jeuDeLaPartie(assemblee) });
      return true;
    });
  }

  // Rattachée à la partie, jamais à l'e-mail ; gardée duree_conservation_journal (R6).
  async consigner(entree: Omit<EntreeTechnique, 'partie' | 'instant'>): Promise<void> {
    const journal = (await this.ctx.storage.get<EntreeTechnique[]>(CLE_JOURNAL)) ?? [];
    const complete: EntreeTechnique = { ...entree, partie: this.ctx.id.toString(), instant: Date.now() };
    const maintenant = Date.now();
    const purge = purgerLeJournal(journal, maintenant, dureeConservationJournalMs(this.env, maintenant));
    await this.ctx.storage.put(CLE_JOURNAL, consigner(purge, complete));
  }

  private calculer(ouverte: PartieOuverte, cible: number, parametres: Parametres): PartieDeJeu<EtatPartie> {
    return rattraper(ouverte.partie, cible, BUDGET_JOURS_PAR_REQUETE, ouverte.noyau, lireNombre(parametres, 'intervalle_photo'));
  }

  // Une requête du joueur : constate une absence éventuelle (U-0125), puis rattrape au
  // plus BUDGET_JOURS_PAR_REQUETE jours. Le client relance tant que termine vaut false ;
  // une partie qui n'a pas fini son rattrapage le signale au journal (calcul trop long).
  avancer(acteur: string) {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const parametres = ouverte.parametres;
      const { entete, noyau } = ouverte;
      const { horloge, commandes } = noterRequete(entete.horloge, Date.now(), parametres);
      const cible = dateCible(horloge, Date.now());
      const jourReel = rangDuJourDeLaCarte(Date.now());
      const calculee = this.calculer(ouverte, cible, parametres);
      const jour = calculee.jourCalcule;
      const termine = jour === cible;
      const carteDue = termine && entete.carteDuJour !== jourReel;
      const partie = carteDue ? donnerLaCarteDuJour(calculee, acteur, jourReel) : calculee;
      const { jeu } = ouverte;
      const situation = jeu.situationDuJoueur(partie.etat);
      const vue: Visite = { jour, tresorerieCentimes: situation.tresorerieCentimes, valeurNetteCentimes: jeu.valeurNette(partie.etat) };
      const absence = commandes.length > 0 ? noterAbsence(entete.visites) : entete.visites;
      const visites = termine ? noterLecture(absence, vue) : absence;
      await this.ranger({ ...ouverte, partie, entete: { ...entete, carteDuJour: carteDue ? jourReel : entete.carteDuJour, horloge, visites, journalDesVitesses: [...entete.journalDesVitesses, ...commandes] } });
      await this.ctx.storage.setAlarm(Date.now() + MS_ENTRE_DEUX_REVEILS);
      const resteAvantLArrivee = Math.max(0, entete.arrivee - jour);
      // L'année des bots prend toujours plusieurs requêtes : ce n'est pas un incident.
      if (!termine && resteAvantLArrivee === 0) await this.consigner({ sorte: 'calcul_trop_long', detail: `jour ${jour} sur ${cible}` });
      return { ...reponseAuNavigateur(partie, acteur, noyau), region: entete.depart.region, bassin: bassinDuDepart(entete.depart), date: dateDuJoueur(jour, parametres), dateCible: cible, termine, resteAvantLArrivee, piste: entete.piste, scenario: daterLeScenario(jeu.vueDuScenario(partie.etat), (j) => dateDuJoueur(j, parametres)), vitesses: vitessesDuTemps(horloge, parametres), essai: entete.essai !== undefined, situation: { ...daterLaSituation(situation, (j) => dateDuJoueur(j, parametres)), valeurNetteCentimes: vue.valeurNetteCentimes }, retour: retourDuJoueur(visites, vue, cible, jeu.journalDuJoueur(partie.etat), parametres) };
    });
  }

  // Réveil pendant l'absence. L'horloge n'est pas modifiée : c'est la prochaine requête du
  // joueur qui constatera l'absence, et le résultat sera le même (D-0136).
  async alarm(): Promise<void> {
    await this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return;
      const parametres = ouverte.parametres;
      const maintenant = Date.now();
      const { horloge } = noterRequete(ouverte.entete.horloge, maintenant, parametres);
      const cible = dateCible(horloge, maintenant);
      const partie = this.calculer(ouverte, cible, parametres);
      await this.ranger({ ...ouverte, partie });
      const absentDepuisMs = maintenant - ouverte.entete.horloge.derniereRequeteMs;
      if (absentDepuisMs > JOURS_REELS_D_ABSENCE_SUIVIS * MS_PAR_JOUR) return;
      await this.ctx.storage.setAlarm(partie.jourCalcule === cible ? maintenant + MS_ENTRE_DEUX_REVEILS : maintenant);
    });
  }

  // V17 : ne touche qu'à l'affichage, donc pas au journal des commandes. Rend false si la
  // partie n'a pas commencé.
  suivre(piste: Piste): Promise<boolean> {
    return this.chacunSonTour(async () => {
      const entete = await this.ctx.storage.get<Entete>(CLE_ENTETE);
      if (entete === undefined) return false;
      const suivant = { ...entete, piste };
      await this.ctx.storage.put(CLE_ENTETE, suivant);
      if (this.ouverte !== null) this.ouverte = { ...this.ouverte, entete: { ...this.ouverte.entete, piste } };
      return true;
    });
  }

  // U-0125. Rend null si la partie n'a pas commencé, false si une vitesse sort des bornes.
  reglerLeTemps(connecte: number, absence: number): Promise<boolean | null> {
    return this.chacunSonTour(async () => {
      const entete = await this.ctx.storage.get<Entete>(CLE_ENTETE);
      if (entete === undefined) return null;
      const parametres = this.parametresDe(entete);
      const bornes = vitessesDuTemps(entete.horloge, parametres);
      const permise = (vitesse: number, minimum: number) => Number.isFinite(vitesse) && vitesse >= minimum && vitesse <= bornes.maximum;
      if (!permise(connecte, 0) || !permise(absence, bornes.minimumAbsence)) return false;
      const constat = noterRequete(entete.horloge, Date.now(), parametres);
      const reglage = reglerVitesses(constat.horloge, Date.now(), { vitesseConnecte: connecte, vitesseAbsence: absence }, parametres);
      const suivant = { ...entete, horloge: reglage.horloge, journalDesVitesses: [...entete.journalDesVitesses, ...constat.commandes, ...reglage.commandes] };
      await this.ctx.storage.put(CLE_ENTETE, suivant);
      if (this.ouverte !== null) this.ouverte = { ...this.ouverte, entete: suivant };
      return true;
    });
  }

  // V15 (U-0109) : le monde d'essai de l'administrateur ; null si ce n'en est pas un.
  mondeDEssai(): Promise<MondeDEssai | null> {
    return this.chacunSonTour(async () => {
      const entete = await this.ctx.storage.get<Entete>(CLE_ENTETE);
      if (entete?.essai === undefined) return null;
      const { essai, depart, jourCalcule, journalDesVitesses } = entete;
      const fichier = fichierDuJeu(this.env);
      return { version: fichier.version, region: depart.region, jourDeJeu: jourCalcule, parametres: parametresDuMonde(fichier, essai), reglages: essai, vitesses: journalDesVitesses };
    });
  }

  // Le réglage vaut à partir du prochain jour calculé. Il est essayé avant d'être gardé : le
  // bassin doit pouvoir s'assembler avec lui.
  reglerUnParametre(auteur: string, nom: string, valeur: unknown): Promise<'reglage_impossible' | null> {
    return this.chacunSonTour(async () => {
      const entete = await this.ctx.storage.get<Entete>(CLE_ENTETE);
      if (entete?.essai === undefined) return 'reglage_impossible';
      const { essai, depart, jourCalcule } = entete;
      const actuel = parametresDuMonde(fichierDuJeu(this.env), essai).find((x) => x.nom === nom);
      if (actuel === undefined || !memeForme(actuel.valeurDuFichier, valeur)) return 'reglage_impossible';
      const suivant: Entete = { ...entete, essai: [...essai, { nom, ancienneValeur: actuel.valeur, valeur, auteur, instantReelMs: Date.now(), jourDeJeu: jourCalcule + 1 }] };
      try {
        (await this.assembler(depart, this.parametresDe(suivant))).monde();
      } catch {
        return 'reglage_impossible';
      }
      await this.ctx.storage.put(CLE_ENTETE, suivant);
      this.ouverte = null; // tout se réassemble avec les nouvelles valeurs
      return null;
    });
  }

  // V11 (U-0095).
  avantDePartir(): Promise<AvantDePartir | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const { jeu, partie, entete } = ouverte;
      return {
        vitesses: vitessesDuTemps(entete.horloge, ouverte.parametres),
        bois: jeu.boisExposes(partie.etat),
        parcellesAvecDuBoisAuSol: jeu.parcellesAvecDuBoisAuSol(partie.etat),
        scieries: jeu.mesScieries(partie.etat).map(({ rang, parc }) => ({ rang, joursDeSciage: parc.joursDeSciage })),
      };
    });
  }

  // V10 : le joueur a lu son résumé. Rend false si la partie n'a pas commencé.
  resumeLu(): Promise<boolean> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return false;
      const entete = { ...ouverte.entete, visites: noterResumeLu(ouverte.entete.visites) };
      await this.ctx.storage.put(CLE_ENTETE, entete);
      this.ouverte = { ...ouverte, entete };
      return true;
    });
  }

  // V9 (D-0268, D-0269).
  journal(): Promise<JournalDuJoueur | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const parametres = ouverte.parametres;
      const dater = (jour: number) => dateDuJoueur(jour, parametres);
      const vue = ouverte.jeu.journalDuJoueur(ouverte.partie.etat);
      const depuis = ouverte.entete.visites.absentDepuis;
      const absence = depuis === null ? null : { depuis: dater(depuis), nombreDEvenements: vue.evenements.filter((e) => e.jour >= depuis).length };
      return { ...daterLeJournal(vue, dater), absence };
    });
  }

  // V8 (D-0270).
  finances(): Promise<VueDesFinances<DateDuJoueur> | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const parametres = ouverte.parametres;
      return daterLesFinances(ouverte.jeu.finances(ouverte.partie.etat), (jour) => dateDuJoueur(jour, parametres));
    });
  }

  simulerUnPret(montantCentimes: number, dureeAnnees: number): Promise<{ pret: SimulationDePret | null } | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      return ouverte === null ? null : { pret: ouverte.jeu.simulerUnPret(ouverte.partie.etat, montantCentimes, dureeAnnees) };
    });
  }

  // V2 : ce que le joueur peut savoir de ces parcelles, à la date déjà calculée.
  parcelles(joueur: string, unites: number[]): Promise<{ parcelles: ParcelleDuJoueur[] } | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const { jeu, partie } = ouverte;
      const parametres = ouverte.parametres;
      if (unites.some((unite) => unite >= (partie.etat.modules.croissance as EtatDeLaForet).unites.length)) return { parcelles: [] };
      const enAttente = commandesDeForetEnAttente(partie, joueur);
      const parcelles = unites.map((unite) => ({
        ...daterLaParcelle(jeu.vueDeLaParcelle(partie.etat, unite), (jour) => dateDuJoueur(jour, parametres)),
        demandeEnAttente: enAttente.find((c) => c.unite === unite || ('avec' in c && c.avec.includes(unite)))?.type ?? null,
      }));
      return { parcelles };
    });
  }

  // D-0273 point 1, U-0110 : les forêts à vendre, et celles qui cherchent un gestionnaire.
  foretsAVendre(): Promise<{ forets: ForetAVendre<DateDuJoueur>[]; aGerer: ForetAGerer<DateDuJoueur>[] } | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const parametres = ouverte.parametres;
      const { jeu, partie: { etat } } = ouverte;
      const dater = (jour: number) => dateDuJoueur(jour, parametres);
      return { forets: jeu.foretsAVendre(etat).map((f) => daterLaForetAVendre(f, dater)), aGerer: jeu.foretsAGerer(etat).map((f) => daterLaForetAGerer(f, dater)) };
    });
  }

  scieries(joueur: string): Promise<ScieriesDuJoueur | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const { jeu, partie } = ouverte;
      const parametres = ouverte.parametres;
      const dater = (jour: number) => dateDuJoueur(jour, parametres);
      return {
        scieries: jeu.scieriesDuBassin(partie.etat).map((s) => daterLaScierieDuBassin(s, dater)),
        miennes: jeu.mesScieries(avecSesPlans(ouverte, joueur)).map((s) => daterMaScierie(s, dater)),
        bois: jeu.boisDuBassin(),
        demandeEnAttente: commandesEnAttente(partie, joueur).some((c) => c.module === MODULE_DE_LA_SCIERIE || c.module === MODULE_DU_PARC),
      };
    });
  }

  // V18 (D-0272).
  equipes(joueur: string): Promise<EquipesDuJoueur | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const { jeu, partie } = ouverte;
      const parametres = ouverte.parametres;
      return {
        ...daterLesEquipes(jeu.vueDesEquipes(avecSesPlans(ouverte, joueur)), (jour) => dateDuJoueur(jour, parametres)),
        demandeEnAttente: commandesEnAttente(partie, joueur).some((c) => c.module === MODULE_DU_MATERIEL || c.module === 'exploitation'),
      };
    });
  }

  // V5 (D-0330).
  depot(joueur: string): Promise<DepotDuJoueur | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const { partie, jeu, parametres } = ouverte;
      return {
        ...daterLeDepot(jeu.vueDuDepot(avecSesPlans(ouverte, joueur)), (jour) => dateDuJoueur(jour, parametres)),
        enlevements: enlevementsDeLaConsigne(consignesReglees(ouverte, joueur)),
        demandeEnAttente: commandesEnAttente(partie, joueur).some((c) => c.module === MODULE_DU_DEPOT),
        voyageEnAttente: commandesEnAttente(partie, joueur).some(reserveDesCamions),
      };
    });
  }

  // V19 (D-0272). La part offerte est celle que le joueur vient de régler, même si le jour n'est pas encore passé.
  flotte(joueur: string): Promise<FlotteDuJoueur | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const { jeu, partie } = ouverte;
      const parametres = ouverte.parametres;
      return {
        ...daterLaFlotte(jeu.vueDeLaFlotte(partie.etat), (jour) => dateDuJoueur(jour, parametres)),
        offre: offreDeLaConsigne(consignesReglees(ouverte, joueur)),
        demandeEnAttente: commandesEnAttente(partie, joueur).some((c) => c.module === MODULE_DE_LA_FLOTTE),
      };
    });
  }

  // V7 (D-0273).
  marche(joueur: string): Promise<MarcheDuJoueur | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const { jeu, partie } = ouverte;
      const dater = (jour: number) => dateDuJoueur(jour, ouverte.parametres);
      const certificat = jeu.vueDuCertificat(partie.etat);
      return {
        ...daterLeMarche(jeu.vueDuMarche(partie.etat), dater),
        certificat: { ...certificat, jusquAu: certificat.jusquAu === null ? null : dater(certificat.jusquAu), enAttente: commandesEnAttente(partie, joueur).some((c) => c.module === MODULE_DU_CERTIFICAT) },
        lotsEnAttente: commandesEnAttente(partie, joueur).flatMap((c) => (c.module === MODULE_DES_OFFRES ? [c.lot] : [])),
        contratEnAttente: commandesEnAttente(partie, joueur).some((c) => c.module === MODULE_DES_CONTRATS),
      };
    });
  }

  // U-0129 à U-0131.
  previsions(): Promise<VueDesPrevisions<DateDuJoueur> | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      return ouverte === null ? null : daterLesPrevisions(ouverte.jeu.vueDesPrevisions(ouverte.partie.etat), (jour) => dateDuJoueur(jour, ouverte.parametres));
    });
  }

  // V13 (D-0274 point 3).
  cartes(joueur: string): Promise<CartesDuJoueur | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const attendues = toutCeQuiAttend(ouverte.partie, joueur).flatMap((c) => (c.module === MODULE_DES_CARTES && c.type !== 'carte_du_jour' ? [c.fiche] : []));
      return { ...ouverte.jeu.vueDesCartes(ouverte.partie.etat), enAttente: attendues };
    });
  }

  // V6 : les consignes telles que le joueur les a laissées, y compris les changements qui
  // attendent le prochain jour de jeu.
  consignes(joueur: string): Promise<ConsignesDuJoueur | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const { jeu, partie } = ouverte;
      const { etat } = partie;
      const consignes = consignesReglees(ouverte, joueur);
      const { miennes, scieries } = jeu.situationDuJoueur(etat);
      const metiers = [...(miennes.length > 0 ? ['forestier'] : []), ...(jeu.vueDesEquipes(etat).equipes.length > 0 ? ['exploitant'] : []), ...(jeu.vueDeLaFlotte(etat).camions.length > 0 ? ['transporteur'] : []), ...(scieries.length > 0 ? ['scieur'] : [])];
      const parametres = ouverte.parametres;
      return { consignes, scieries: scieries.map((rang) => ({ rang, consignes: consignesReglees(ouverte, joueur, rang) })), parDefaut: consignesParDefaut(parametres), delaisDeVente: jeu.delaisDeVente(etat), bois: jeu.boisDuBassin(), metiers, pertesMaximalesParSemaine: lireNombre(parametres, 'plafond_perte_absence') };
    });
  }

  // La commande s'applique au prochain jour calculé : le passé ne se réécrit pas (D-0140).
  // Elle est vérifiée ici : une commande impossible bloquerait le calcul de la partie.
  // Un refus entre au journal avec son motif (R6). Rend null si la partie n'a pas commencé.
  commander(acteur: string, recu: unknown): Promise<{ refus: RefusDeCommande | null } | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const { partie, jeu } = ouverte;
      const decoupe = lireDemandeDeDecoupe(recu);
      const contenu = decoupe !== null ? await this.preparerLaDecoupe(ouverte, decoupe) : lireCommande(recu, jeu.boisDuBassin(), ouverte.entete.depart.metier === 'scieur');
      const refus = contenu === null ? (decoupe === null ? 'commande_refusee' : 'decoupe_impossible') : 'consigne' in contenu ? refusDeConsigne(ouverte, contenu) : refusDuJeu(ouverte, acteur, contenu);
      if (refus !== null) {
        await this.consigner({ sorte: 'commande_refusee', motif: refus });
        return { refus };
      }
      const commande = { id: partie.journal.length + 1, acteur, jour: partie.jourCalcule + 1, contenu };
      try {
        await this.ranger({ ...ouverte, partie: recevoirCommande(partie, commande) });
        return { refus: null };
      } catch (erreur) {
        await this.consigner({ sorte: 'commande_refusee', motif: erreur instanceof Error ? erreur.message : String(erreur) });
        throw erreur;
      }
    });
  }

  // U-0167 : le joueur choisit des parcelles cadastrales, le cadastre dit le reste. La partie ne le garde pas
  // en mémoire : il est dix fois plus lourd qu'elle. null si ce n'est pas une découpe possible.
  private async preparerLaDecoupe({ entete, jeu, partie }: PartieOuverte, { unite, parcelles }: DemandeDeDecoupe): Promise<CommandeLue | null> {
    const { redessins } = jeu.situationDuJoueur(partie.etat);
    if (unite >= (partie.etat.modules.croissance as EtatDeLaForet).unites.length) return null;
    const tranches = new Map<number, ParcelleDuCadastre[][]>();
    for (const tranche of new Set(foretsDOrigine(redessins, unite).map(trancheDe))) {
      const reponse = await this.env.FICHIERS.fetch(`https://fichiers/cadastre/${bassinDuDepart(entete.depart)}/${tranche}.json`);
      // Sans ce fichier, c'est la page du jeu qui répond (wrangler.toml).
      if (!reponse.ok || !reponse.headers.get('content-type')?.includes('json')) return null;
      tranches.set(tranche, await reponse.json<ParcelleDuCadastre[][]>());
    }
    const cadastre: Cadastre = (foret) => tranches.get(trancheDe(foret))?.[foret % FORETS_PAR_TRANCHE] ?? [];
    const decoupe = preparerLaDecoupe(cadastre, redessins, unite, parcelles);
    return decoupe === null ? null : { type: 'decouper_la_foret', unite, apres: redessins.length, ...decoupe, module: 'forets' };
  }

  // D-0210 : pris par le serveur au moment du feedback, limité à ce que le joueur voit.
  instantane(acteur: string): Promise<Instantane<unknown> | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const photos = ouverte.entete.photos.map(({ jour }) => ({ jour, etat: ouverte.partie.etat }));
      return prendre({ ...ouverte.partie, photos }, acteur, ouverte.noyau);
    });
  }

  // U-0013 : la partie et son journal, dans un format lisible.
  async exporter(): Promise<{ partie: unknown; journal: unknown[] }> {
    const entete = await this.ctx.storage.get<Entete>(CLE_ENTETE);
    if (entete === undefined) return { partie: null, journal: [] };
    return { partie: { jour: entete.jourCalcule, depart: entete.depart }, journal: [...entete.journal, ...entete.journalDesVitesses] };
  }

  supprimer(): Promise<void> {
    return this.chacunSonTour(() => this.toutEffacer());
  }

  // D-0263 point 6 : la partie disparaît, le joueur choisit un nouveau départ. Le journal des
  // échecs reste : il sert à corriger le jeu (D-0209 R6).
  recommencer(): Promise<void> {
    return this.chacunSonTour(async () => {
      const journal = await this.ctx.storage.get<EntreeTechnique[]>(CLE_JOURNAL);
      await this.toutEffacer();
      if (journal !== undefined) await this.ctx.storage.put(CLE_JOURNAL, journal);
    });
  }

  private async toutEffacer(): Promise<void> {
    this.ouverte = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
}

function vitessesDuTemps({ vitesseConnecte, vitesseAbsence }: Horloge, parametres: Parametres): VitessesDuTemps {
  return { connecte: vitesseConnecte, absence: vitesseAbsence, minimumAbsence: lireNombre(parametres, 'vitesse_min_absence'), maximum: lireNombre(parametres, 'vitesse_max') };
}

// Un événement du jour de la dernière lecture a pu arriver après elle : mieux vaut le redire.
function retourDuJoueur({ retourDepuis }: Visites, vue: Visite, cible: number, journal: VueDuJournal, parametres: Parametres): Retour | null {
  if (retourDepuis === null) return null;
  const sansJour = ({ tresorerieCentimes, valeurNetteCentimes }: Visite) => ({ tresorerieCentimes, valeurNetteCentimes });
  const evenements = journal.evenements.filter((e) => e.jour >= retourDepuis.jour);
  const dater = (jour: number) => dateDuJoueur(jour, parametres);
  return {
    depuis: dater(retourDepuis.jour),
    moisRattrapes: rangDuMois(vue.jour) - rangDuMois(retourDepuis.jour),
    moisTotal: rangDuMois(cible) - rangDuMois(retourDepuis.jour),
    avant: sansJour(retourDepuis),
    maintenant: sansJour(vue),
    evenements: daterLeJournal({ evenements, bilans: [] }, dater).evenements,
  };
}

// Un scénario a ses propres prix de départ et son année : la partie se lit avec ses paramètres à elle.
function jeuDeLaPartie(jeu: ReturnType<typeof assemblerLaPartie>): Pick<PartieOuverte, 'noyau' | 'jeu' | 'parametres'> {
  return { noyau: noyauDuJeu(jeu.modules(), jeu.parametres), jeu, parametres: jeu.parametres };
}

// D-0117 : à la première connexion d'un jour réel. Elle s'applique au prochain jour de jeu.
function donnerLaCarteDuJour(partie: PartieDeJeu<EtatPartie>, acteur: string, jourReel: number): PartieDeJeu<EtatPartie> {
  const contenu = { type: 'carte_du_jour', jourReel, module: MODULE_DES_CARTES } satisfies CommandeDeCarte & { module: string };
  return recevoirCommande(partie, { id: partie.journal.length + 1, acteur, jour: partie.jourCalcule + 1, contenu });
}

// `scierie` : le rang de celle que la consigne règle.
type ConsigneLue = typeof COMMANDE_DE_CONSIGNE & { consigne: Consigne; scierie?: number };
type CommandeLue = ConsigneLue | (CommandeDeForet & { module: 'forets' }) | (CommandeDePret & { module: 'emprunts' }) | ((CommandeDeScierie | RemplacementDeLigne) & { module: ReturnType<typeof moduleDeLaCommande> })
  | (CommandeDEquipe & { module: typeof MODULE_DU_MATERIEL }) | (CommandeDeChantier & { module: 'exploitation' })
  | (CommandeDeCamion & { module: typeof MODULE_DE_LA_FLOTTE }) | (CommandeDeCoupe & { module: typeof MODULE_DES_OFFRES })
  | (CommandeDeVente & { module: 'bots' }) | (CommandeDeDepot & { module: typeof MODULE_DU_DEPOT })
  | (CommandeDeVoyage & { module: typeof MODULE_DES_VOYAGES }) | (CommandeDeContrat & { module: typeof MODULE_DES_CONTRATS })
  | (CommandeDeCarte & { module: typeof MODULE_DES_CARTES }) | (CommandeDeTransfert & { module: 'stocks' }) | (OrdreDuCarnet & { module: 'scierie' }) | ((OrdreDeProduction | OrdreDePlan) & { module: 'plans' })
  | (CommandeDeCertificat & { module: typeof MODULE_DU_CERTIFICAT });

// Les commandes que le jeu connaît, réduites à ce qui est attendu ; null pour toute autre.
function lireCommande(recu: unknown, bois: BoisDuBassin, scieurDeDepart: boolean): CommandeLue | null {
  const { type, consigne, scierie: pour } = (recu ?? {}) as { type?: unknown; consigne?: unknown; scierie?: unknown };
  if (type === COMMANDE_DE_CONSIGNE.type) {
    const lue = lireConsigne(consigne, bois);
    if (lue === null || pour === undefined) return lue && { ...COMMANDE_DE_CONSIGNE, consigne: lue };
    return Number.isSafeInteger(pour) && seRegleParScierie(lue.code) ? { ...COMMANDE_DE_CONSIGNE, consigne: lue, scierie: pour as number } : null;
  }
  const pret = lireCommandeDePret(recu);
  if (pret !== null) return { ...pret, module: 'emprunts' };
  const scierie = lireCommandeDeScierie(recu, scieurDeDepart);
  if (scierie !== null) return { ...scierie, module: moduleDeLaCommande(scierie) };
  const equipe = lireCommandeDEquipe(recu);
  if (equipe !== null) return { ...equipe, module: MODULE_DU_MATERIEL };
  const camion = lireCommandeDeCamion(recu);
  if (camion !== null) return { ...camion, module: MODULE_DE_LA_FLOTTE };
  const depot = lireCommandeDeDepot(recu);
  if (depot !== null) return { ...depot, module: MODULE_DU_DEPOT };
  const voyage = lireCommandeDeVoyage(recu);
  if (voyage !== null) return { ...voyage, module: MODULE_DES_VOYAGES };
  const carte = lireCommandeDeCarte(recu);
  if (carte !== null) return { ...carte, module: MODULE_DES_CARTES };
  const certificat = lireCommandeDeCertificat(recu);
  if (certificat !== null) return { ...certificat, module: MODULE_DU_CERTIFICAT };
  const contrat = lireCommandeDeContrat(recu);
  if (contrat !== null) return { ...contrat, module: MODULE_DES_CONTRATS };
  const transfert = lireCommandeDeTransfert(recu);
  if (transfert !== null) return { ...transfert, module: 'stocks' };
  const carnet = lireOrdreDuCarnet(recu);
  if (carnet !== null) return { ...carnet, module: 'scierie' };
  const plan = lireOrdreDeProduction(recu) ?? lireOrdreDePlan(recu, bois);
  if (plan !== null) return { ...plan, module: 'plans' };
  const coupe = lireCommandeDeCoupe(recu);
  if (coupe !== null) return { ...coupe, module: MODULE_DES_OFFRES };
  // Ce sont les scieries du bassin qui répondent.
  const vente = lireCommandeDeVente(recu);
  if (vente !== null) return { ...vente, module: 'bots' };
  const chantier = lireCommandeDeChantier(recu);
  if (chantier !== null) return { ...chantier, module: 'exploitation' };
  const commande = lireCommandeDeForet(recu);
  return commande === null ? null : { ...commande, module: 'forets' };
}

// Une semaine de camions à la fois, comme une réservation.
const reserveDesCamions = ({ module, type }: { module?: unknown; type: string }): boolean => module === MODULE_DES_VOYAGES || type === 'planifier_les_camions';

// Ses plans tels qu'il les a laissés, même si le jour n'est pas encore passé.
const avecSesPlans = ({ partie, jeu }: PartieOuverte, joueur: string): EtatPartie =>
  jeu.avecLesPlans(partie.etat, commandesEnAttente(partie, joueur).flatMap((c) => (c.module === 'plans' ? [c] : [])));

const refusDeConsigne = ({ partie, jeu }: PartieOuverte, { scierie }: ConsigneLue): RefusDeCommande | null =>
  (scierie === undefined || jeu.situationDuJoueur(partie.etat).scieries.includes(scierie) ? null : 'commande_refusee');

const REDESSINS: CommandeDeForet['type'][] = ['reunir_des_forets', 'decouper_la_foret'];

// Une seule demande par forêt et par jour de jeu, un seul prêt, une seule offre de scierie : la suivante dépend de la réponse.
function refusDuJeu({ partie, jeu }: PartieOuverte, acteur: string, commande: Exclude<CommandeLue, { consigne: Consigne }>): RefusDeCommande | null {
  if (commande.module === MODULE_DES_CARTES) return jeu.refusDeCarte(partie.etat, commande);
  if (commande.module === 'emprunts') {
    const dejaDemande = commandesEnAttente(partie, acteur).some((c) => c.type === 'signer_un_pret');
    return commande.type === 'signer_un_pret' && dejaDemande ? 'demande_en_attente' : jeu.refusDuPret(partie.etat, commande);
  }
  if (commande.module === 'forets') {
    if (commandesDeForetEnAttente(partie, acteur).some((c) => c.unite === commande.unite)) return 'demande_en_attente';
    // Une forêt redessinée change les limites de ses voisines : la suivante attend le lendemain.
    if (REDESSINS.includes(commande.type) && commandesDeForetEnAttente(partie, acteur).some((c) => REDESSINS.includes(c.type))) return 'demande_en_attente';
    return jeu.refus(partie.etat, commande);
  }
  if (commande.module === MODULE_DU_DEPOT) return commandesEnAttente(partie, acteur).some((c) => c.type !== COMMANDE_DE_CONSIGNE.type) ? 'demande_en_attente' : jeu.refusDeDepot(partie.etat, commande);
  // Deux réservations du même jour se disputeraient les mêmes camions.
  if (commande.module === MODULE_DES_VOYAGES) return commandesEnAttente(partie, acteur).some(reserveDesCamions) ? 'demande_en_attente' : jeu.refusDeVoyage(partie.etat, commande);
  // Deux contrats du même jour se partageraient le même bois.
  if (commande.module === MODULE_DES_CONTRATS) return commandesEnAttente(partie, acteur).some((c) => c.module === MODULE_DES_CONTRATS) ? 'demande_en_attente' : jeu.refusDeContrat(partie.etat, commande);
  if (commande.module === MODULE_DU_CERTIFICAT) return commandesEnAttente(partie, acteur).some((c) => c.module === MODULE_DU_CERTIFICAT) ? 'demande_en_attente' : jeu.refusDeCertificat(partie.etat, commande);
  if (commande.module === 'scierie') {
    // Le dernier réglage du jour compte ; une commande, elle, n'attend qu'une réponse.
    const numero = 'commande' in commande ? commande.commande : null;
    const dejaRepondu = numero !== null && commandesEnAttente(partie, acteur).some((c) => c.module === 'scierie' && c.scierie === commande.scierie && 'commande' in c && c.commande === numero);
    return dejaRepondu ? 'demande_en_attente' : jeu.refusDeReponse(partie.etat, commande);
  }
  // Le dernier réglage du jour compte, pour le niveau comme pour chaque semaine.
  if (commande.module === 'plans' && reserveDesCamions(commande) && commandesEnAttente(partie, acteur).some(reserveDesCamions)) return 'demande_en_attente';
  if (commande.module === 'plans') return jeu.refusDePlan(partie.etat, commande);
  if (commande.module === 'stocks') return jeu.refusDeTransfert(partie.etat, commande);
  if (commande.module === 'exploitation') return jeu.refusDeChantier(partie.etat, commande);
  // Plusieurs coupes le même jour, mais une seule offre par coupe : le noyau revérifie la caisse à chacune.
  if (commande.module === MODULE_DES_OFFRES) {
    const dejaOfferte = commandesEnAttente(partie, acteur).some((c) => c.module === MODULE_DES_OFFRES && c.lot === commande.lot);
    return dejaOfferte ? 'demande_en_attente' : jeu.refusDeCoupe(partie.etat, commande);
  }
  if (commande.module === 'bots') {
    const dejaDemande = commandesEnAttente(partie, acteur).some((c) => c.module === 'bots' && c.essence === commande.essence && c.qualite === commande.qualite);
    return dejaDemande ? 'demande_en_attente' : jeu.refusDeVente(partie.etat, commande);
  }
  // Un prêt ou une offre du même jour changerait la réponse : tout ce qui engage la caisse attend.
  if (commandesEnAttente(partie, acteur).some((c) => c.type !== COMMANDE_DE_CONSIGNE.type)) return 'demande_en_attente';
  if (commande.module === MODULE_DU_MATERIEL) return jeu.refusDEquipe(partie.etat, commande);
  return commande.module === MODULE_DE_LA_FLOTTE ? jeu.refusDeCamion(partie.etat, commande) : jeu.refusDeScierie(partie.etat, commande);
}

// Les consignes du joueur, ou d'une de ses scieries, avec les changements qui attendent le prochain jour de jeu.
function consignesReglees({ partie, jeu }: PartieOuverte, joueur: string, scierie?: number): Consigne[] {
  const enAttente = (contenusEnAttente(partie, joueur) as ConsigneLue[]).filter((c) => c.type === COMMANDE_DE_CONSIGNE.type && c.scierie === scierie);
  return enAttente.reduce((liste, c) => regler(liste, c.consigne), scierie === undefined ? jeu.consignes(partie.etat) : jeu.consignesDeLaScierie(partie.etat, scierie));
}

// Reçues, mais le jour où elles s'appliquent n'est pas encore calculé.
function contenusEnAttente({ journal, jourCalcule }: PartieDeJeu<EtatPartie>, acteur: string): unknown[] {
  return journal.filter((c) => c.jour > jourCalcule && c.acteur === acteur).map((c) => c.contenu);
}

const toutCeQuiAttend = (partie: PartieDeJeu<EtatPartie>, acteur: string) => contenusEnAttente(partie, acteur) as CommandeLue[];
// Une carte n'empêche aucune autre demande.
const commandesEnAttente = (partie: PartieDeJeu<EtatPartie>, acteur: string) => toutCeQuiAttend(partie, acteur).filter((c) => c.module !== MODULE_DES_CARTES);

function commandesDeForetEnAttente(partie: PartieDeJeu<EtatPartie>, acteur: string): CommandeDeForet[] {
  return commandesEnAttente(partie, acteur).flatMap((c) => (c.module === 'forets' ? [c] : []));
}
