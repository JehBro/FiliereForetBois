// Worker d'entrée de ForetBois et ses deux Durable Objects (D-0057).
//
// - `Comptes` : un seul objet pour tous les comptes (adresse et pseudonyme uniques).
// - `Partie` : un objet par compte, qui garde la partie dans sa base et la calcule
//   à la demande (D-0119).
// Le navigateur n'envoie que des commandes et ne reçoit que sa progression (D-0051).
//
// Ce fichier ne fait que traduire HTTP vers les services testés (comptes, salle).

import { DurableObject } from 'cloudflare:workers';
import { parametresEffectifs, type FichierParametres } from '../../noyau/src/parametres/fichier';
import type { Parametres } from '../../noyau/src/parametres/lecture';
import { CODES_D_ERREUR, creerServiceDeComptes, type CourrielAEnvoyer, type ParametresComptes } from './comptes/comptes';
import { expediteurBrevo } from './courriel/courriel';
import { outilsDeLaPlateforme } from './outils';
import { ouvrirLaSalle, recevoirUneCommande, traiterUneRequete, type EtatDeLaSalle, type ReglesDuJeu } from './partie/salle';

export interface Env {
  COMPTES: DurableObjectNamespace<Comptes>;
  PARTIES: DurableObjectNamespace<Partie>;
  // Fichier de paramètres du jeu (D-0139), au format du noyau, en JSON.
  PARAMETRES_DU_JEU: string;
  VERSION_DES_REGLES: string;
  ADRESSE_DU_SITE: string;
  BREVO_CLE_API: string;
  EXPEDITEUR_ADRESSE: string;
}

const MS_PAR_MINUTE = 60_000; // constante : unité de temps
const MS_PAR_JOUR = 86_400_000; // constante : unité de temps
const MS_PAR_SECONDE = 1_000; // constante : unité de temps
const COOKIE_DE_SESSION = 'session';
const REPONSE_NEUTRE = { message: 'Si cette adresse peut recevoir un lien, il vient de partir.' };

function parametresDuJeu(env: Env): Parametres {
  return parametresEffectifs(JSON.parse(env.PARAMETRES_DU_JEU) as FichierParametres, 'publique', []);
}

function lireParametre(parametres: Parametres, nom: string): number {
  const valeur = parametres.valeurs[nom];
  if (typeof valeur !== 'number') throw new Error(`paramètre « ${nom} » absent du fichier de paramètres`);
  return valeur;
}

// Unités du fichier de paramètres : minutes pour les liens, jours pour la session et l'effacement.
function parametresComptes(parametres: Parametres): ParametresComptes {
  return {
    dureeValiditeLienMs: lireParametre(parametres, 'duree_validite_lien') * MS_PAR_MINUTE,
    dureeSessionMs: lireParametre(parametres, 'duree_session') * MS_PAR_JOUR,
    delaiEffacementMs: lireParametre(parametres, 'delai_effacement') * MS_PAR_JOUR,
  };
}

export class Comptes extends DurableObject<Env> {
  private service() {
    return creerServiceDeComptes(this.ctx.storage, outilsDeLaPlateforme(), parametresComptes(parametresDuJeu(this.env)));
  }
  creerCompte(email: string, pseudonyme: string) {
    return this.service().creerCompte(email, pseudonyme);
  }
  demanderConnexion(email: string) {
    return this.service().demanderConnexion(email);
  }
  utiliserLien(jeton: string) {
    return this.service().utiliserLien(jeton);
  }
  compteDeLaSession(jeton: string) {
    return this.service().compteDeLaSession(jeton);
  }
  deconnecter(jeton: string) {
    return this.service().deconnecter(jeton);
  }
  deconnecterPartout(compte: string) {
    return this.service().deconnecterPartout(compte);
  }
  exporter(compte: string) {
    return this.service().exporter(compte);
  }
  supprimerCompte(compte: string, confirmation: boolean) {
    return this.service().supprimerCompte(compte, confirmation);
  }
}

export class Partie extends DurableObject<Env> {
  private regles(): ReglesDuJeu {
    // Les modules de la filière ne sont pas encore branchés dans l'ordonnanceur :
    // la partie avance son calendrier, sans forêt ni marché pour l'instant.
    return { modules: [], parametres: parametresDuJeu(this.env), versionRegles: this.env.VERSION_DES_REGLES };
  }

  private async salle(): Promise<EtatDeLaSalle> {
    const existante = await this.ctx.storage.get<EtatDeLaSalle>('salle');
    if (existante !== undefined) return existante;
    // La graine vient de l'aléa du serveur, une fois pour toutes : ensuite tout est déterministe (D-0136).
    const graine = crypto.getRandomValues(new Uint32Array(1))[0];
    const salle = ouvrirLaSalle(graine, Date.now(), this.regles());
    await this.ctx.storage.put('salle', salle);
    return salle;
  }

  async avancer() {
    const regles = this.regles();
    const budget = lireParametre(regles.parametres, 'budget_jours_par_requete');
    const { salle, progression } = traiterUneRequete(await this.salle(), Date.now(), regles, budget);
    await this.ctx.storage.put('salle', salle);
    return progression;
  }

  async commander(commande: { type: string; module: string; [champ: string]: unknown }) {
    await this.ctx.storage.put('salle', recevoirUneCommande(await this.salle(), commande));
  }

  // U-0013 : la partie et son journal, dans un format lisible.
  async exporter() {
    const salle = await this.ctx.storage.get<EtatDeLaSalle>('salle');
    return salle === undefined ? null : { journalDesCommandes: salle.sauvegarde.journalDesCommandes, journalDesVitesses: salle.journalDesVitesses };
  }

  async supprimer() {
    await this.ctx.storage.deleteAll();
  }
}

function comptes(env: Env) {
  return env.COMPTES.get(env.COMPTES.idFromName('comptes'));
}

function partieDu(env: Env, compte: string) {
  return env.PARTIES.get(env.PARTIES.idFromName(compte));
}

async function envoyer(env: Env, courriel: CourrielAEnvoyer | null): Promise<void> {
  if (courriel === null) return;
  const lien = `${env.ADRESSE_DU_SITE}/connexion#${courriel.jeton}`;
  await expediteurBrevo({ cleApi: env.BREVO_CLE_API, adresseExpediteur: env.EXPEDITEUR_ADRESSE, nomExpediteur: 'ForetBois' }).envoyer(courriel, lien);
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
    const { email, pseudonyme } = (await requete.json()) as { email: string; pseudonyme: string };
    await envoyer(env, await comptes(env).creerCompte(email, pseudonyme));
    return json(REPONSE_NEUTRE, 202);
  }
  if (chemin === '/api/connexion') {
    const { email } = (await requete.json()) as { email: string };
    await envoyer(env, await comptes(env).demanderConnexion(email));
    return json(REPONSE_NEUTRE, 202);
  }
  if (chemin === '/api/connexion/lien') {
    const { jeton } = (await requete.json()) as { jeton: string };
    const resultat = await comptes(env).utiliserLien(jeton);
    if (resultat === null) return json({ erreur: 'lien_invalide_ou_expire' }, 401);
    const dureeS = Math.floor(parametresComptes(parametresDuJeu(env)).dureeSessionMs / MS_PAR_SECONDE);
    const cookie = `${COOKIE_DE_SESSION}=${resultat.jetonDeSession}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${dureeS}`;
    return json({ pseudonyme: resultat.compte.pseudonyme }, 200, { 'set-cookie': cookie });
  }
  return null;
}

async function routerAvecSession(requete: Request, env: Env, chemin: string, jeton: string, compte: string): Promise<Response> {
  const methode = requete.method;
  if (methode === 'GET' && chemin === '/api/partie') return json(await partieDu(env, compte).avancer());
  if (methode === 'POST' && chemin === '/api/partie/commandes') {
    await partieDu(env, compte).commander((await requete.json()) as { type: string; module: string });
    return json({ recue: true }, 202);
  }
  if (methode === 'POST' && chemin === '/api/deconnexion') {
    const { partout } = (await requete.json().catch(() => ({}))) as { partout?: boolean };
    if (partout === true) await comptes(env).deconnecterPartout(compte);
    else await comptes(env).deconnecter(jeton);
    return json({ deconnecte: true });
  }
  if (methode === 'GET' && chemin === '/api/compte/export') {
    return json({ compte: await comptes(env).exporter(compte), partie: await partieDu(env, compte).exporter() });
  }
  if (methode === 'POST' && chemin === '/api/compte/suppression') {
    const { confirmation } = (await requete.json()) as { confirmation?: boolean };
    await comptes(env).supprimerCompte(compte, confirmation === true);
    await partieDu(env, compte).supprimer();
    return json({ supprime: true });
  }
  return json({ erreur: 'inconnu' }, 404);
}

export default {
  async fetch(requete: Request, env: Env): Promise<Response> {
    const chemin = new URL(requete.url).pathname;
    try {
      const sansSession = await routerSansSession(requete, env, chemin);
      if (sansSession !== null) return sansSession;
      const jeton = jetonDeSession(requete);
      const compte = jeton === null ? null : await comptes(env).compteDeLaSession(jeton);
      if (jeton === null || compte === null) return json({ erreur: 'non_connecte' }, 401);
      return await routerAvecSession(requete, env, chemin, jeton, compte.id);
    } catch (erreur) {
      // Une erreur venue d'un Durable Object n'en garde que le message.
      const message = erreur instanceof Error ? erreur.message : '';
      if ((CODES_D_ERREUR as readonly string[]).includes(message)) return json({ erreur: message }, 400);
      throw erreur;
    }
  },
} satisfies ExportedHandler<Env>;
