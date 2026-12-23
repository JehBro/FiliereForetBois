// Durable Object d'une partie : un par compte (D-0057). Il garde la partie, la calcule
// à la demande (D-0119) et tient le journal des échecs de la partie (D-0209 R6).

import { DurableObject } from 'cloudflare:workers';
import { creerHorloge, dateCible, noterRequete, type CommandeDeVitesse, type Horloge } from '../../../noyau/src/horloge/horloge';
import type { EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../../../noyau/src/parametres/lecture';
import { COMMANDE_DE_CONSIGNE, regler } from '../../../noyau/src/partie-assemblee/consignes-du-joueur';
import { assemblerLaPartie, type BassinDeLaPartie, type VueDeParcelle } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { consignesParDefaut, lireConsigne, type BoisDuBassin, type Consigne } from '../../../noyau/src/supply/consignes';
import { anneeAffichee, joursParAnnee, positionDansLAnnee } from '../../../noyau/src/temps/calendrier';
import { dureeConservationJournalMs, MS_PAR_JOUR, parametresDuJeu, type Env } from '../configuration';
import { consigner, purger as purgerLeJournal, type EntreeTechnique } from '../journal/journal-technique';
import type { Depart, Piste } from '../partie/depart';
import { noyauDuJeu, type VueDuJoueur } from '../partie/noyau-du-jeu';
import { clesARetirer, decompresser, lire as lireLeCasier, preparer, type Casier } from '../partie/rangement';
import { rattraper, recevoirCommande, reponseAuNavigateur, type Commande, type Noyau, type Partie as PartieDeJeu } from '../partie/serveur-de-partie';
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
  etat: Casier;
  photos: { jour: number; casier: Casier }[];
}

// La partie en mémoire, tant que l'objet reste éveillé.
interface PartieOuverte {
  entete: Entete;
  partie: PartieDeJeu<EtatPartie>;
  noyau: Noyau<EtatPartie, VueDuJoueur>;
  vueDeLaParcelle(etat: EtatPartie, unite: number): VueDeParcelle;
  nombreDeParcelles(): number;
  boisDuBassin(): BoisDuBassin;
  consignes(etat: EtatPartie, joueur: string): Consigne[];
  delaisDeVente(etat: EtatPartie): Record<string, number>;
}

// Ce que l'écran V6 montre (D-0267).
export interface ConsignesDuJoueur {
  consignes: Consigne[];
  parDefaut: Consigne[];
  delaisDeVente: Record<string, number>;
  bois: BoisDuBassin;
  // Métiers où le joueur a des actifs : un onglet chacun. Il ne peut encore rien posséder.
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

  private async assembler(region: string, parametres: Parametres) {
    const reponse = await this.env.FICHIERS.fetch(`https://fichiers/bassins/${region}.json.gz`);
    if (!reponse.ok || reponse.body === null) throw new Error(`bassin « ${region} » absent du serveur`);
    const bassin = await decompresser<BassinDeLaPartie>(reponse.body);
    return assemblerLaPartie(() => bassin, parametres);
  }

  // null tant que le joueur n'a pas choisi son départ (V16).
  private async ouvrir(): Promise<PartieOuverte | null> {
    if (this.ouverte !== null) return this.ouverte;
    const entete = await this.ctx.storage.get<Entete>(CLE_ENTETE);
    if (entete === undefined) return null;
    const parametres = parametresDuJeu(this.env);
    const [assemblee, etat] = await Promise.all([this.assembler(entete.depart.region, parametres), lireLeCasier<EtatPartie>(this.ctx.storage, entete.etat)]);
    const { jourCalcule, journal } = entete;
    const partie: PartieDeJeu<EtatPartie> = { etat, jourCalcule, journal, photos: [], essai: false };
    this.ouverte = { entete, partie, ...jeuDeLaPartie(assemblee, parametres) };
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
  commencer(depart: Depart): Promise<boolean> {
    return this.chacunSonTour(async () => {
      if (await this.estCommencee()) return false;
      const parametres = parametresDuJeu(this.env);
      const assemblee = await this.assembler(depart.region, parametres);
      const commune = creerHorloge(Date.now(), parametres);
      const jour = dateCible(commune, Date.now());
      const horloge = { ...commune, jourDeReference: commune.jourDeReference + JOURS_AVANT_LE_JOUEUR };
      // La graine vient de l'aléa du serveur, une fois pour toutes : ensuite tout est déterministe (D-0136).
      const graine = crypto.getRandomValues(new Uint32Array(1))[0];
      const etat = assemblee.nouvellePartie(graine, jour);
      const partie: PartieDeJeu<EtatPartie> = { etat, jourCalcule: jour, journal: [], photos: [{ jour, etat }], essai: false };
      const entete: Entete = { depart, piste: depart.metier ?? 'commune', arrivee: jour + JOURS_AVANT_LE_JOUEUR, jourCalcule: jour, horloge, journal: [], journalDesVitesses: [], etat: { nom: '', morceaux: 0 }, photos: [] };
      await this.ranger({ entete, partie, ...jeuDeLaPartie(assemblee, parametres) });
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
      const parametres = parametresDuJeu(this.env);
      const { entete, noyau } = ouverte;
      const { horloge, commandes } = noterRequete(entete.horloge, Date.now(), parametres);
      const cible = dateCible(horloge, Date.now());
      const partie = this.calculer(ouverte, cible, parametres);
      await this.ranger({ ...ouverte, partie, entete: { ...entete, horloge, journalDesVitesses: [...entete.journalDesVitesses, ...commandes] } });
      await this.ctx.storage.setAlarm(Date.now() + MS_ENTRE_DEUX_REVEILS);
      const jour = partie.jourCalcule;
      const termine = jour === cible;
      const resteAvantLArrivee = Math.max(0, entete.arrivee - jour);
      // L'année des bots prend toujours plusieurs requêtes : ce n'est pas un incident.
      if (!termine && resteAvantLArrivee === 0) await this.consigner({ sorte: 'calcul_trop_long', detail: `jour ${jour} sur ${cible}` });
      return { ...reponseAuNavigateur(partie, acteur, noyau), region: entete.depart.region, date: dateDuJoueur(jour, parametres), dateCible: cible, termine, resteAvantLArrivee, piste: entete.piste };
    });
  }

  // Réveil pendant l'absence. L'horloge n'est pas modifiée : c'est la prochaine requête du
  // joueur qui constatera l'absence, et le résultat sera le même (D-0136).
  async alarm(): Promise<void> {
    await this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return;
      const parametres = parametresDuJeu(this.env);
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

  // V2 : ce que le joueur peut savoir de ces parcelles, à la date déjà calculée.
  parcelles(unites: number[]): Promise<{ parcelles: (Omit<VueDeParcelle, 'ventes'> & { ventes: DateDuJoueur[] })[] } | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const parametres = parametresDuJeu(this.env);
      if (unites.some((unite) => unite >= ouverte.nombreDeParcelles())) return { parcelles: [] };
      const vues = unites.map((unite) => ouverte.vueDeLaParcelle(ouverte.partie.etat, unite));
      return { parcelles: vues.map((v) => ({ ...v, ventes: v.ventes.map(({ jour }) => dateDuJoueur(jour, parametres)) })) };
    });
  }

  // V6 : les consignes telles que le joueur les a laissées, y compris les changements qui
  // attendent le prochain jour de jeu.
  consignes(joueur: string): Promise<ConsignesDuJoueur | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const { etat, journal, jourCalcule } = ouverte.partie;
      const enAttente = journal.filter((c) => c.jour > jourCalcule && c.acteur === joueur).map((c) => c.contenu as { type: string; consigne: Consigne });
      const consignes = enAttente.filter((c) => c.type === COMMANDE_DE_CONSIGNE.type).reduce((liste, c) => regler(liste, c.consigne), ouverte.consignes(etat, joueur));
      const parametres = parametresDuJeu(this.env);
      return { consignes, parDefaut: consignesParDefaut(parametres), delaisDeVente: ouverte.delaisDeVente(etat), bois: ouverte.boisDuBassin(), metiers: [], pertesMaximalesParSemaine: lireNombre(parametres, 'plafond_perte_absence') };
    });
  }

  // La commande s'applique au prochain jour calculé : le passé ne se réécrit pas (D-0140).
  // Elle est vérifiée ici : une commande impossible bloquerait le calcul de la partie.
  // Un refus entre au journal avec son motif (R6). Rend null si la partie n'a pas commencé.
  commander(acteur: string, recu: unknown): Promise<'recue' | 'refusee' | null> {
    return this.chacunSonTour(async () => {
      const ouverte = await this.ouvrir();
      if (ouverte === null) return null;
      const { partie } = ouverte;
      const contenu = lireCommande(recu, ouverte.boisDuBassin());
      if (contenu === null) {
        await this.consigner({ sorte: 'commande_refusee', motif: 'commande illisible ou réglage impossible' });
        return 'refusee';
      }
      const commande = { id: partie.journal.length + 1, acteur, jour: partie.jourCalcule + 1, contenu };
      try {
        await this.ranger({ ...ouverte, partie: recevoirCommande(partie, commande) });
        return 'recue';
      } catch (erreur) {
        await this.consigner({ sorte: 'commande_refusee', motif: erreur instanceof Error ? erreur.message : String(erreur) });
        throw erreur;
      }
    });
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
    return this.chacunSonTour(async () => {
      this.ouverte = null;
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
    });
  }
}

// Ce que le serveur demande au jeu, une fois la partie assemblée.
function jeuDeLaPartie(assemblee: ReturnType<typeof assemblerLaPartie>, parametres: Parametres): Omit<PartieOuverte, 'entete' | 'partie'> {
  return {
    noyau: noyauDuJeu(assemblee.modules(), parametres),
    vueDeLaParcelle: assemblee.vueDeLaParcelle,
    nombreDeParcelles: () => assemblee.monde().unites.length,
    boisDuBassin: assemblee.boisDuBassin,
    consignes: assemblee.consignes,
    delaisDeVente: assemblee.delaisDeVente,
  };
}

// Les commandes que le jeu connaît, réduites à ce qui est attendu ; null pour toute autre.
function lireCommande(recu: unknown, bois: BoisDuBassin): Record<string, unknown> | null {
  const { type, consigne } = (recu ?? {}) as { type?: unknown; consigne?: unknown };
  if (type !== COMMANDE_DE_CONSIGNE.type) return null;
  const lue = lireConsigne(consigne, bois);
  return lue === null ? null : { ...COMMANDE_DE_CONSIGNE, consigne: lue };
}

type DateDuJoueur = ReturnType<typeof dateDuJoueur>;

// L'année des bots seuls est « l'année 0 » : le joueur arrive pendant l'année 1.
function dateDuJoueur(jour: number, parametres: Parametres) {
  return { annee: anneeAffichee(jour, parametres) - 1, ...positionDansLAnnee(jour) };
}
