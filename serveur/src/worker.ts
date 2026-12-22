// Worker d'entrée de ForetBois et ses deux Durable Objects (D-0057).
//
// - `Comptes` : un seul objet pour tous les comptes (adresse et pseudonyme uniques).
// - `Partie` : un objet par compte, qui garde la partie et la calcule à la demande (D-0119).
// Le navigateur n'envoie que des commandes et ne reçoit que sa vue (D-0051, D-0134 R1).
//
// Ce fichier ne fait que traduire HTTP vers les fonctions testées (comptes, serveur de partie) :
// chaque objet relit son état, appelle une fonction, et range le nouvel état.

import { DurableObject } from 'cloudflare:workers';
import { creerHorloge, dateCible, noterRequete, type CommandeDeVitesse, type Horloge } from '../../noyau/src/horloge/horloge';
import { etatInitial, type EtatPartie, type ModuleDuNoyau } from '../../noyau/src/ordonnanceur/ordonnanceur';
import { parametresEffectifs, type FichierParametres } from '../../noyau/src/parametres/fichier';
import type { Parametres } from '../../noyau/src/parametres/lecture';
import * as comptes from './comptes/comptes';
import { expediteurBrevo } from './courriel/courriel';
import { noyauDuJeu } from './partie/noyau-du-jeu';
import { rattraper, recevoirCommande, reponseAuNavigateur, type Partie as PartieDeJeu } from './partie/serveur-de-partie';

export interface Env {
  COMPTES: DurableObjectNamespace<Comptes>;
  PARTIES: DurableObjectNamespace<Partie>;
  // Fichier de paramètres du jeu (D-0139), au format du noyau, en JSON.
  PARAMETRES_DU_JEU: string;
  VERSION_DES_CONDITIONS: string;
  ADRESSE_DU_SITE: string;
  BREVO_CLE_API: string;
  EXPEDITEUR_ADRESSE: string;
}

const MS_PAR_MINUTE = 60_000; // constante : unité de temps
const MS_PAR_JOUR = 86_400_000; // constante : unité de temps
const MS_PAR_SECONDE = 1_000; // constante : unité de temps
const COOKIE_DE_SESSION = 'session';

// Les modules de la filière ne sont pas encore branchés dans l'ordonnanceur :
// la partie avance son calendrier, sans forêt ni marché pour l'instant.
const MODULES_DU_JEU: ModuleDuNoyau[] = [];

function parametresDuJeu(env: Env): Parametres {
  return parametresEffectifs(JSON.parse(env.PARAMETRES_DU_JEU) as FichierParametres, 'publique', []);
}

function lireParametre(parametres: Parametres, nom: string): number {
  const valeur = parametres.valeurs[nom];
  if (typeof valeur !== 'number') throw new Error(`paramètre « ${nom} » absent du fichier de paramètres`);
  return valeur;
}

// Unités du fichier de paramètres : minutes pour les liens, jours pour la session et l'effacement.
function parametresComptes(env: Env): comptes.ParametresComptes {
  const parametres = parametresDuJeu(env);
  return {
    dureeValiditeLienMs: lireParametre(parametres, 'duree_validite_lien') * MS_PAR_MINUTE,
    dureeSessionMs: lireParametre(parametres, 'duree_session') * MS_PAR_JOUR,
    limiteLiensParHeure: lireParametre(parametres, 'limite_liens_par_heure'),
    delaiEffacementMs: lireParametre(parametres, 'delai_effacement') * MS_PAR_JOUR,
    versionConditions: env.VERSION_DES_CONDITIONS,
  };
}

export class Comptes extends DurableObject<Env> {
  private async lire(): Promise<comptes.EtatComptes> {
    const etat = (await this.ctx.storage.get<comptes.EtatComptes>('comptes')) ?? comptes.etatVide();
    // Les adresses des comptes supprimés s'effacent au fil des appels, delai_effacement passé.
    return comptes.purger(etat, Date.now(), parametresComptes(this.env));
  }

  private async ranger(etat: comptes.EtatComptes): Promise<void> {
    await this.ctx.storage.put('comptes', etat);
  }

  async inscrire(email: string, pseudonyme: string, conditionsAcceptees: boolean): Promise<comptes.Envoi[]> {
    const r = comptes.inscrire(await this.lire(), email, pseudonyme, conditionsAcceptees, Date.now(), parametresComptes(this.env));
    await this.ranger(r.etat);
    return r.envois;
  }

  async demanderLien(email: string): Promise<comptes.Envoi[]> {
    const r = comptes.demanderLien(await this.lire(), email, Date.now(), parametresComptes(this.env));
    await this.ranger(r.etat);
    return r.envois;
  }

  async utiliserLien(jeton: string): Promise<{ session: string; pseudonyme: string } | null> {
    try {
      const o = comptes.utiliserLien(await this.lire(), jeton, Date.now(), parametresComptes(this.env));
      await this.ranger(o.etat);
      return { session: o.session, pseudonyme: comptes.nomAffiche(o.etat, o.compte) };
    } catch (erreur) {
      if (erreur instanceof comptes.ErreurDeCompte) return null;
      throw erreur;
    }
  }

  async compteDeLaSession(session: string): Promise<{ compte: string; doitAccepterLesConditions: boolean } | null> {
    const etat = await this.lire();
    const compte = comptes.compteDeLaSession(etat, session, Date.now(), parametresComptes(this.env));
    if (compte === null) return null;
    return { compte, doitAccepterLesConditions: comptes.doitAccepterLesConditions(etat, compte, this.env.VERSION_DES_CONDITIONS) };
  }

  async accepterLesConditions(compte: string): Promise<void> {
    await this.ranger(comptes.accepterLesConditions(await this.lire(), compte, this.env.VERSION_DES_CONDITIONS, Date.now()));
  }

  async changerDAdresse(compte: string, nouvelEmail: string): Promise<comptes.Envoi[]> {
    const r = comptes.changerDAdresse(await this.lire(), compte, nouvelEmail, Date.now(), parametresComptes(this.env));
    await this.ranger(r.etat);
    return r.envois;
  }

  async deconnecter(session: string): Promise<void> {
    await this.ranger(comptes.deconnecter(await this.lire(), session));
  }

  async exporter(compte: string, partie: unknown, journal: unknown[]) {
    return comptes.exporter(await this.lire(), compte, partie, journal);
  }

  async supprimer(compte: string): Promise<void> {
    await this.ranger(comptes.supprimer(await this.lire(), compte, Date.now()));
  }
}

interface EtatDeLaPartie {
  partie: PartieDeJeu<EtatPartie>;
  horloge: Horloge;
  // Changements de vitesse (U-0125) : ils règlent l'horloge, aucun module du noyau ne les applique.
  journalDesVitesses: CommandeDeVitesse[];
}

export class Partie extends DurableObject<Env> {
  private async lire(): Promise<EtatDeLaPartie> {
    const existante = await this.ctx.storage.get<EtatDeLaPartie>('partie');
    if (existante !== undefined) return existante;
    const parametres = parametresDuJeu(this.env);
    const horloge = creerHorloge(Date.now(), parametres);
    const jour = dateCible(horloge, Date.now());
    // La graine vient de l'aléa du serveur, une fois pour toutes : ensuite tout est déterministe (D-0136).
    const graine = crypto.getRandomValues(new Uint32Array(1))[0];
    const etat = etatInitial(MODULES_DU_JEU, graine, jour);
    return { partie: { etat, jourCalcule: jour, journal: [], photos: [{ jour, etat }], essai: false }, horloge, journalDesVitesses: [] };
  }

  // Une requête du joueur : constate une absence éventuelle (U-0125), puis rattrape au
  // plus budget_jours_par_requete jours. Le client relance tant que termine vaut false.
  async avancer(acteur: string) {
    const parametres = parametresDuJeu(this.env);
    const etat = await this.lire();
    const { horloge, commandes } = noterRequete(etat.horloge, Date.now(), parametres);
    const cible = dateCible(horloge, Date.now());
    const noyau = noyauDuJeu(MODULES_DU_JEU, parametres);
    const partie = rattraper(
      etat.partie,
      cible,
      lireParametre(parametres, 'budget_jours_par_requete'),
      noyau,
      lireParametre(parametres, 'intervalle_photo'),
    );
    await this.ctx.storage.put('partie', { partie, horloge, journalDesVitesses: [...etat.journalDesVitesses, ...commandes] });
    return { ...reponseAuNavigateur(partie, acteur, noyau), dateCible: cible, termine: partie.jourCalcule === cible };
  }

  // La commande s'applique au prochain jour calculé : le passé ne se réécrit pas (D-0140).
  async commander(acteur: string, contenu: unknown): Promise<void> {
    const etat = await this.lire();
    const commande = { id: etat.partie.journal.length + 1, acteur, jour: etat.partie.jourCalcule + 1, contenu };
    await this.ctx.storage.put('partie', { ...etat, partie: recevoirCommande(etat.partie, commande) });
  }

  // U-0013 : la partie et son journal, dans un format lisible.
  async exporter(): Promise<{ partie: unknown; journal: unknown[] }> {
    const etat = await this.ctx.storage.get<EtatDeLaPartie>('partie');
    if (etat === undefined) return { partie: null, journal: [] };
    return { partie: { jour: etat.partie.jourCalcule }, journal: [...etat.partie.journal, ...etat.journalDesVitesses] };
  }

  async supprimer(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}

function objetDesComptes(env: Env) {
  return env.COMPTES.get(env.COMPTES.idFromName('comptes'));
}

function partieDu(env: Env, compte: string) {
  return env.PARTIES.get(env.PARTIES.idFromName(compte));
}

async function envoyer(env: Env, envois: comptes.Envoi[]): Promise<void> {
  const expediteur = expediteurBrevo({ cleApi: env.BREVO_CLE_API, adresseExpediteur: env.EXPEDITEUR_ADRESSE, nomExpediteur: 'ForetBois' });
  for (const envoi of envois) {
    const lien = envoi.jeton === '' ? null : `${env.ADRESSE_DU_SITE}/connexion#${envoi.jeton}`;
    await expediteur.envoyer(envoi, lien);
  }
}

function jetonDeSession(requete: Request): string | null {
  const cookies = requete.headers.get('cookie') ?? '';
  const trouve = cookies.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE_DE_SESSION}=`));
  return trouve === undefined ? null : trouve.slice(COOKIE_DE_SESSION.length + 1);
}

const json = (corps: unknown, statut = 200, entetes: Record<string, string> = {}) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { 'content-type': 'application/json', ...entetes } });

async function routerSansSession(requete: Request, env: Env, chemin: string): Promise<Response | null> {
  if (requete.method !== 'POST') return null;
  if (chemin === '/api/compte') {
    const { email, pseudonyme, conditionsAcceptees } = (await requete.json()) as { email: string; pseudonyme: string; conditionsAcceptees?: boolean };
    await envoyer(env, await objetDesComptes(env).inscrire(email, pseudonyme, conditionsAcceptees === true));
    return json({ message: 'Un lien d\'activation vient de partir vers cette adresse.' }, 202);
  }
  if (chemin === '/api/connexion') {
    const { email } = (await requete.json()) as { email: string };
    await envoyer(env, await objetDesComptes(env).demanderLien(email));
    return json({ message: 'Si cette adresse peut recevoir un lien, il vient de partir.' }, 202);
  }
  if (chemin === '/api/connexion/lien') {
    const { jeton } = (await requete.json()) as { jeton: string };
    const ouverture = await objetDesComptes(env).utiliserLien(jeton);
    if (ouverture === null) return json({ erreur: 'lien_invalide_ou_expire' }, 401);
    const dureeS = Math.floor(parametresComptes(env).dureeSessionMs / MS_PAR_SECONDE);
    const cookie = `${COOKIE_DE_SESSION}=${ouverture.session}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${dureeS}`;
    return json({ pseudonyme: ouverture.pseudonyme }, 200, { 'set-cookie': cookie });
  }
  return null;
}

async function routerAvecSession(requete: Request, env: Env, chemin: string, session: string, compte: string): Promise<Response | null> {
  const methode = requete.method;
  if (methode === 'GET' && chemin === '/api/partie') return json(await partieDu(env, compte).avancer(compte));
  if (methode === 'POST' && chemin === '/api/partie/commandes') {
    await partieDu(env, compte).commander(compte, await requete.json());
    return json({ recue: true }, 202);
  }
  if (methode === 'POST' && chemin === '/api/deconnexion') {
    await objetDesComptes(env).deconnecter(session);
    return json({ deconnecte: true });
  }
  if (methode === 'POST' && chemin === '/api/compte/adresse') {
    const { email } = (await requete.json()) as { email: string };
    await envoyer(env, await objetDesComptes(env).changerDAdresse(compte, email));
    return json({ message: 'Un lien de confirmation vient de partir vers la nouvelle adresse.' }, 202);
  }
  if (methode === 'GET' && chemin === '/api/compte/export') {
    const { partie, journal } = await partieDu(env, compte).exporter();
    return json(await objetDesComptes(env).exporter(compte, partie, journal));
  }
  // La confirmation de la suppression se fait à l'écran (U-0014).
  if (methode === 'POST' && chemin === '/api/compte/suppression') {
    await objetDesComptes(env).supprimer(compte);
    await partieDu(env, compte).supprimer();
    return json({ supprime: true });
  }
  return null;
}

export default {
  async fetch(requete: Request, env: Env): Promise<Response> {
    const chemin = new URL(requete.url).pathname;
    try {
      const sansSession = await routerSansSession(requete, env, chemin);
      if (sansSession !== null) return sansSession;
      const session = jetonDeSession(requete);
      const connu = session === null ? null : await objetDesComptes(env).compteDeLaSession(session);
      if (session === null || connu === null) return json({ erreur: 'non_connecte' }, 401);
      // U-0004 : une nouvelle version des conditions doit être acceptée avant de jouer.
      if (requete.method === 'POST' && chemin === '/api/conditions') {
        await objetDesComptes(env).accepterLesConditions(connu.compte);
        return json({ acceptees: true });
      }
      if (connu.doitAccepterLesConditions) return json({ erreur: 'conditions_a_accepter' }, 403);
      return (await routerAvecSession(requete, env, chemin, session, connu.compte)) ?? json({ erreur: 'inconnu' }, 404);
    } catch (erreur) {
      // Une erreur venue d'un Durable Object n'en garde que le message.
      const message = erreur instanceof Error ? erreur.message : '';
      if ((comptes.CODES_D_ERREUR as readonly string[]).includes(message)) return json({ erreur: message }, 400);
      throw erreur;
    }
  },
} satisfies ExportedHandler<Env>;
