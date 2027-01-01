// Worker d'entrée de ForetBois (D-0057) : il traduit HTTP vers les deux Durable Objects.
//
// - `Comptes` (objets/comptes-objet.ts) : comptes, feedbacks, compteurs de difficultés.
// - `Partie` (objets/partie-objet.ts) : une partie par compte, calculée à la demande.
// Le navigateur n'envoie que des commandes et ne reçoit que sa vue (D-0051, D-0134 R1).

import * as comptes from './comptes/comptes';
import { lirePassage } from '../../noyau/src/economie/boutique';
import { MS_PAR_JOUR, parametresComptes, parametresDuJeu, reglagesDeLaBoutique, type Env } from './configuration';
import { expediteurBrevo } from './courriel/courriel';
import type { SorteDeDifficulte } from './journal/journal-technique';
import { Comptes, type Session } from './objets/comptes-objet';
import { Partie } from './objets/partie-objet';
import { lireDepart, lirePiste, propositionDeDepart } from './partie/depart';
import type { CategorieRetour, Cible, Image, Localisation } from './retours/retours';

export { Comptes, Partie };

const MS_PAR_SECONDE = 1_000; // constante : unité de temps
const PARCELLES_PAR_DEMANDE = 200; // constante : borne technique d'une sélection sur la carte
const COOKIE_DE_SESSION = 'session';
const COOKIE_DU_MONDE = 'monde';
const MONDE_D_ESSAI = 'essai';
const SORTES_DE_DIFFICULTE: SorteDeDifficulte[] = ['ecran_abandonne', 'action_annulee', 'aide_ouverte', 'refus_repete'];

function objetDesComptes(env: Env) {
  return env.COMPTES.get(env.COMPTES.idFromName('comptes'));
}

// D-0139 : le monde d'essai d'un administrateur est une autre partie, à part de la sienne.
function partieDu(env: Env, compte: string, enEssai = false) {
  return env.PARTIES.get(env.PARTIES.idFromName(enEssai ? `essai:${compte}` : compte));
}

async function envoyer(env: Env, envois: comptes.Envoi[]): Promise<void> {
  const expediteur = expediteurBrevo({ cleApi: env.BREVO_CLE_API, adresseExpediteur: env.EXPEDITEUR_ADRESSE, nomExpediteur: 'ForetBois' });
  for (const envoi of envois) {
    const lien = envoi.jeton === '' ? null : `${env.ADRESSE_DU_SITE}/connexion#${envoi.jeton}`;
    await expediteur.envoyer(envoi, lien);
  }
}

function jetonDeSession(requete: Request): string | null {
  return lireCookie(requete, COOKIE_DE_SESSION);
}

// Le témoin seul ne donne rien : le rôle est vérifié à chaque requête.
function joueEnEssai(requete: Request, { role }: Session): boolean {
  return role === 'administrateur' && lireCookie(requete, COOKIE_DU_MONDE) === MONDE_D_ESSAI;
}

function lireCookie(requete: Request, nom: string): string | null {
  const cookies = requete.headers.get('cookie') ?? '';
  const trouve = cookies.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${nom}=`));
  return trouve === undefined ? null : trouve.slice(nom.length + 1);
}

const json = (corps: unknown, statut = 200, entetes: Record<string, string> = {}) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { 'content-type': 'application/json', ...entetes } });

// Aucune partie n'existe avant le choix du premier lancement.
const departAChoisir = () => json({ erreur: 'depart_a_choisir' }, 409);

async function corps<T>(requete: Request): Promise<T> {
  return (await requete.json()) as T;
}

// ---------------------------------------------------------------- sans session

async function routerSansSession(requete: Request, env: Env, chemin: string): Promise<Response | null> {
  if (requete.method !== 'POST') return null;
  if (chemin === '/api/compte') {
    const { email, pseudonyme, conditionsAcceptees } = await corps<{ email: string; pseudonyme: string; conditionsAcceptees?: boolean }>(requete);
    await envoyer(env, await objetDesComptes(env).inscrire(email, pseudonyme, conditionsAcceptees === true));
    return json({ message: 'Un lien d\'activation vient de partir vers cette adresse.' }, 202);
  }
  if (chemin === '/api/connexion') {
    const { email } = await corps<{ email: string }>(requete);
    await envoyer(env, await objetDesComptes(env).demanderLien(email));
    return json({ message: 'Si cette adresse peut recevoir un lien, il vient de partir.' }, 202);
  }
  if (chemin === '/api/connexion/lien') {
    const { jeton } = await corps<{ jeton: string }>(requete);
    const ouverture = await objetDesComptes(env).utiliserLien(jeton);
    if (ouverture === null) return json({ erreur: 'lien_invalide_ou_expire' }, 401);
    const dureeS = Math.floor(parametresComptes(env).dureeSessionMs / MS_PAR_SECONDE);
    const cookie = `${COOKIE_DE_SESSION}=${ouverture.session}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${dureeS}`;
    return json({ pseudonyme: ouverture.pseudonyme }, 200, { 'set-cookie': cookie });
  }
  return null;
}

// ---------------------------------------------------------------- joueur connecté

async function routerJoueur(requete: Request, env: Env, chemin: string, jeton: string, session: Session): Promise<Response | null> {
  const { compte } = session;
  const enEssai = joueEnEssai(requete, session);
  const partie = partieDu(env, compte, enEssai);
  const methode = requete.method;
  const url = new URL(requete.url);
  // V16 (D-0263) : l'écran de premier lancement s'affiche tant que la partie n'a pas commencé.
  if (methode === 'GET' && chemin === '/api/depart') {
    const pseudonyme = await objetDesComptes(env).pseudonyme(compte);
    const aChoisir = !(await partie.estCommencee());
    return json({ pseudonyme, aChoisir, proposition: aChoisir ? propositionDeDepart(parametresDuJeu(env)) : null });
  }
  if (methode === 'POST' && chemin === '/api/depart') {
    const depart = lireDepart(await requete.json(), parametresDuJeu(env));
    if (depart === null) return json({ erreur: 'depart_invalide' }, 400);
    const commencee = await partie.commencer(depart, enEssai);
    return commencee ? json({ commencee: true }, 201) : json({ erreur: 'depart_deja_choisi' }, 409);
  }
  if (methode === 'GET' && chemin === '/api/partie') {
    const vue = await partie.avancer(compte);
    return vue === null ? departAChoisir() : json(vue);
  }
  // V2 : /api/parcelles?unites=12,57
  if (methode === 'GET' && chemin === '/api/parcelles') {
    const unites = new URL(requete.url).searchParams.get('unites')?.split(',').map(Number) ?? [];
    const lisible = unites.length > 0 && unites.length <= PARCELLES_PAR_DEMANDE && unites.every((u) => Number.isSafeInteger(u) && u >= 0);
    if (!lisible) return json({ erreur: 'parcelles_illisibles' }, 400);
    const vue = await partie.parcelles(compte, unites);
    return vue === null ? departAChoisir() : json(vue);
  }
  // D-0273 : la liste des forêts à vendre.
  if (methode === 'GET' && chemin === '/api/forets') {
    const vue = await partie.foretsAVendre();
    return vue === null ? departAChoisir() : json(vue);
  }
  // V4 (D-0271).
  if (methode === 'GET' && chemin === '/api/scieries') {
    const vue = await partie.scieries(compte);
    return vue === null ? departAChoisir() : json(vue);
  }
  // V18 (D-0272).
  if (methode === 'GET' && chemin === '/api/equipes') {
    const vue = await partie.equipes(compte);
    return vue === null ? departAChoisir() : json(vue);
  }
  // V5 (D-0330).
  if (methode === 'GET' && chemin === '/api/depot') {
    const vue = await partie.depot(compte);
    return vue === null ? departAChoisir() : json(vue);
  }
  // V19 (D-0272).
  if (methode === 'GET' && chemin === '/api/flotte') {
    const vue = await partie.flotte(compte);
    return vue === null ? departAChoisir() : json(vue);
  }
  // V7 (D-0273).
  if (methode === 'GET' && chemin === '/api/marche') {
    const vue = await partie.marche(compte);
    return vue === null ? departAChoisir() : json(vue);
  }
  // U-0129 à U-0131.
  if (methode === 'GET' && chemin === '/api/previsions') {
    const vue = await partie.previsions();
    return vue === null ? departAChoisir() : json(vue);
  }
  // V13 (D-0274 point 3).
  if (methode === 'GET' && chemin === '/api/cartes') {
    const vue = await partie.cartes(compte);
    return vue === null ? departAChoisir() : json(vue);
  }
  // D-0312.
  if (methode === 'GET' && chemin === '/api/boutique') return json(reglagesDeLaBoutique(env));
  if (methode === 'POST' && chemin === '/api/boutique/passage') {
    const passage = lirePassage(await requete.json());
    if (passage === null) return json({ erreur: 'passage_inconnu' }, 400);
    await objetDesComptes(env).compterUnPassageEnBoutique(passage);
    return json({ compte: true }, 202);
  }
  // V9, V8 et V10 (D-0268 à D-0270).
  if (methode === 'GET' && chemin === '/api/avant-de-partir') {
    const vue = await partie.avantDePartir();
    return vue === null ? departAChoisir() : json(vue);
  }
  if (methode === 'POST' && chemin === '/api/partie/vitesses') {
    const { connecte, absence } = await corps<{ connecte: number; absence: number }>(requete);
    const reglees = await partie.reglerLeTemps(connecte, absence);
    if (reglees === null) return departAChoisir();
    return reglees ? json({ reglees }) : json({ erreur: 'vitesse_refusee' }, 400);
  }
  // V14 : la confirmation se fait à l'écran (D-0263 point 6).
  if (methode === 'POST' && chemin === '/api/partie/recommencer') {
    await partie.recommencer();
    return json({ effacee: true });
  }
  if (methode === 'GET' && chemin === '/api/journal') {
    const vue = await partie.journal();
    return vue === null ? departAChoisir() : json(vue);
  }
  if (methode === 'GET' && chemin === '/api/finances') {
    const vue = await partie.finances();
    return vue === null ? departAChoisir() : json(vue);
  }
  if (methode === 'GET' && chemin === '/api/finances/pret') {
    const simulation = await partie.simulerUnPret(Number(url.searchParams.get('montant')), Number(url.searchParams.get('annees')));
    if (simulation === null) return departAChoisir();
    return simulation.pret === null ? json({ erreur: 'pret_hors_bornes' }, 400) : json(simulation.pret);
  }
  if (methode === 'POST' && chemin === '/api/partie/resume-lu') {
    return (await partie.resumeLu()) ? json({ lu: true }) : departAChoisir();
  }
  if (methode === 'POST' && chemin === '/api/objectifs') {
    const piste = lirePiste(await requete.json());
    if (piste === null) return json({ erreur: 'piste_inconnue' }, 400);
    return (await partie.suivre(piste)) ? json({ piste }) : departAChoisir();
  }
  if (methode === 'GET' && chemin === '/api/consignes') {
    const vue = await partie.consignes(compte);
    return vue === null ? departAChoisir() : json(vue);
  }
  if (methode === 'POST' && chemin === '/api/partie/commandes') {
    const recue = await partie.commander(compte, await requete.json());
    if (recue === null) return departAChoisir();
    return recue.refus === null ? json({ recue: true }, 202) : json({ erreur: recue.refus }, 400);
  }
  if (methode === 'POST' && chemin === '/api/deconnexion') {
    await objetDesComptes(env).deconnecter(jeton);
    await partie.consigner({ sorte: 'deconnexion' });
    return json({ deconnecte: true });
  }
  if (methode === 'POST' && chemin === '/api/deconnexion/partout') {
    await objetDesComptes(env).deconnecterPartout(compte);
    return json({ deconnecte: true });
  }
  if (methode === 'GET' && chemin === '/api/compte') {
    const { email, pseudonyme } = await objetDesComptes(env).identite(compte);
    return json({ email, pseudonyme, administrateur: session.role === 'administrateur', joursAvantEffacement: parametresComptes(env).delaiEffacementMs / MS_PAR_JOUR });
  }
  if (methode === 'POST' && chemin === '/api/compte/pseudonyme') {
    const { pseudonyme } = await corps<{ pseudonyme: unknown }>(requete);
    await objetDesComptes(env).changerDePseudonyme(compte, String(pseudonyme ?? ''));
    return json({ change: true });
  }
  if (methode === 'POST' && chemin === '/api/compte/adresse') {
    const { email } = await corps<{ email: string }>(requete);
    await envoyer(env, await objetDesComptes(env).changerDAdresse(compte, email));
    return json({ message: 'Un lien de confirmation vient de partir vers la nouvelle adresse.' }, 202);
  }
  if (methode === 'GET' && chemin === '/api/compte/export') {
    const { partie: exportee, journal } = await partieDu(env, compte).exporter();
    return json(await objetDesComptes(env).exporter(compte, exportee, journal));
  }
  // La confirmation de la suppression se fait à l'écran (U-0014).
  if (methode === 'POST' && chemin === '/api/compte/suppression') {
    await objetDesComptes(env).supprimer(compte);
    await Promise.all([partieDu(env, compte).supprimer(), partieDu(env, compte, true).supprimer()]);
    return json({ supprime: true });
  }
  // D-0209 R5 : l'écran n'affiche le bouton « Feedback » que là où le joueur y a accès.
  if (methode === 'GET' && chemin === '/api/feedback/possible') {
    return json({ possible: await objetDesComptes(env).peutFaireUnFeedback(compte, url.searchParams.get('vue') ?? '') });
  }
  // D-0209 R1, D-0210 : l'instantané est pris par le serveur, jamais fourni par le navigateur.
  if (methode === 'POST' && chemin === '/api/feedback') {
    const recu = await corps<{ localisation: Localisation; categorie: CategorieRetour; texte: string; image?: { source: Image['source']; donnees: string } }>(requete);
    const instantane = await partie.instantane(compte);
    if (instantane === null) return departAChoisir();
    const id = await objetDesComptes(env).deposerUnFeedback({ compte, ...recu, image: recu.image ?? null, instantane });
    return json({ id }, 201);
  }
  // D-0209 R7 : mesure anonyme, aucun identifiant ne quitte cette ligne.
  if (methode === 'POST' && chemin === '/api/difficulte') {
    const { sorte, vue } = await corps<{ sorte: SorteDeDifficulte; vue: string }>(requete);
    if (!SORTES_DE_DIFFICULTE.includes(sorte)) return json({ erreur: 'sorte_inconnue' }, 400);
    await objetDesComptes(env).compterDifficulte(sorte, vue);
    return json({ compte: true }, 202);
  }
  return null;
}

// ---------------------------------------------------------------- administrateur (U-0015, U-0016, D-0209)
// Chaque méthode de l'objet des comptes revérifie le rôle de l'auteur.

async function routerAdministrateur(requete: Request, env: Env, chemin: string, auteur: string): Promise<Response | null> {
  if (!chemin.startsWith('/api/admin/')) return null;
  const objet = objetDesComptes(env);
  const url = new URL(requete.url);
  const methode = requete.method;
  if (methode === 'POST' && chemin === '/api/admin/feedback/acces') {
    const { cible, vues } = await corps<{ cible: Cible; vues: string[] }>(requete);
    await objet.autoriserLeFeedback(auteur, cible, vues);
    return json({ autorise: true });
  }
  // D-0209 R3 : le fichier à déposer dans le projet de spécification.
  if (methode === 'GET' && chemin === '/api/admin/feedback/export') {
    return json(await objet.exporterLesFeedbacks(auteur), 200, { 'content-disposition': 'attachment; filename="feedbacks.json"' });
  }
  if (methode === 'GET' && chemin === '/api/admin/feedback/image') {
    const image = await objet.imageDUnFeedback(auteur, url.searchParams.get('id') ?? '');
    return image === null ? json({ erreur: 'inconnu' }, 404) : json({ donnees: image });
  }
  if (methode === 'POST' && chemin === '/api/admin/feedback/traite') {
    await objet.marquerTraite(auteur, (await corps<{ id: string }>(requete)).id);
    return json({ traite: true });
  }
  if (methode === 'GET' && chemin === '/api/admin/boutique') return json(await objet.parcoursEnBoutique(auteur));
  if (methode === 'GET' && chemin === '/api/admin/difficultes') return json(await objet.difficultes(auteur));
  if (methode === 'GET' && chemin === '/api/admin/journal') return json(await objet.journalAdministrateur(auteur));
  if (methode === 'GET' && chemin === '/api/admin/compte') return json(await objet.fiche(auteur, url.searchParams.get('id') ?? ''));
  if (methode === 'POST' && chemin === '/api/admin/compte/suspendre') {
    await objet.suspendre(auteur, (await corps<{ compte: string }>(requete)).compte);
    return json({ suspendu: true });
  }
  if (methode === 'POST' && chemin === '/api/admin/compte/reactiver') {
    await objet.reactiver(auteur, (await corps<{ compte: string }>(requete)).compte);
    return json({ suspendu: false });
  }
  if (methode === 'POST' && chemin === '/api/admin/groupe/ajouter') {
    const { compte, groupe } = await corps<{ compte: string; groupe: string }>(requete);
    await objet.ajouterAuGroupe(auteur, compte, groupe);
    return json({ ajoute: true });
  }
  if (methode === 'POST' && chemin === '/api/admin/groupe/retirer') {
    const { compte, groupe } = await corps<{ compte: string; groupe: string }>(requete);
    await objet.retirerDuGroupe(auteur, compte, groupe);
    return json({ retire: true });
  }
  return json({ erreur: 'inconnu' }, 404);
}

// ---------------------------------------------------------------- mode test (U-0050, U-0109)

async function routerModeTest(requete: Request, env: Env, chemin: string, { compte, role }: Session): Promise<Response | null> {
  if (!chemin.startsWith('/api/essai')) return null;
  if (role !== 'administrateur') return json({ erreur: 'reserve_aux_administrateurs' }, 403);
  const essai = partieDu(env, compte, true);
  // Entrer dans le monde d'essai, ou en sortir : c'est un témoin dans le navigateur.
  if (requete.method === 'POST' && chemin === '/api/essai/entrer') {
    const { dedans } = await corps<{ dedans: unknown }>(requete);
    const cookie = dedans === true ? `${COOKIE_DU_MONDE}=${MONDE_D_ESSAI}` : `${COOKIE_DU_MONDE}=; Max-Age=0`;
    return json({ dedans: dedans === true }, 200, { 'set-cookie': `${cookie}; HttpOnly; Secure; SameSite=Lax; Path=/` });
  }
  if (requete.method === 'GET' && chemin === '/api/essai') {
    const monde = await essai.mondeDEssai();
    return monde === null ? departAChoisir() : json(monde);
  }
  if (requete.method === 'POST' && chemin === '/api/essai/parametre') {
    const { nom, valeur } = await corps<{ nom: unknown; valeur: unknown }>(requete);
    const refus = await essai.reglerUnParametre(compte, String(nom), valeur);
    return refus === null ? json({ regle: true }) : json({ erreur: refus }, 400);
  }
  return json({ erreur: 'inconnu' }, 404);
}

// ---------------------------------------------------------------- entrée

// Qui n'accepte pas les nouvelles conditions peut encore partir avec ses données (U-0013, U-0014).
const OUVERT_SANS_ACCORD: ReadonlySet<string> = new Set(['/api/deconnexion', '/api/compte', '/api/compte/export', '/api/compte/suppression']);

async function router(requete: Request, env: Env, chemin: string, jeton: string, session: Session): Promise<Response> {
  // U-0004 : une nouvelle version des conditions doit être acceptée avant de jouer.
  if (requete.method === 'POST' && chemin === '/api/conditions') {
    await objetDesComptes(env).accepterLesConditions(session.compte);
    return json({ acceptees: true });
  }
  if (session.doitAccepterLesConditions && !OUVERT_SANS_ACCORD.has(chemin)) return json({ erreur: 'conditions_a_accepter' }, 403);
  const reponse = (await routerAdministrateur(requete, env, chemin, session.compte)) ?? (await routerModeTest(requete, env, chemin, session)) ?? (await routerJoueur(requete, env, chemin, jeton, session));
  return reponse ?? json({ erreur: 'inconnu' }, 404);
}

export default {
  async fetch(requete: Request, env: Env): Promise<Response> {
    const chemin = new URL(requete.url).pathname;
    // Le site a aussi des fichiers réservés au serveur (bassins/) : ils n'ont pas d'adresse publique.
    if (!chemin.startsWith('/api/')) return json({ erreur: 'inconnu' }, 404);
    let session: Session | null = null;
    try {
      const sansSession = await routerSansSession(requete, env, chemin);
      if (sansSession !== null) return sansSession;
      const jeton = jetonDeSession(requete);
      session = jeton === null ? null : await objetDesComptes(env).session(jeton);
      if (jeton === null || session === null) return json({ erreur: 'non_connecte' }, 401);
      return await router(requete, env, chemin, jeton, session);
    } catch (erreur) {
      // Une erreur venue d'un Durable Object n'en garde que le message.
      const message = erreur instanceof Error ? erreur.message : String(erreur);
      if ((comptes.CODES_D_ERREUR as readonly string[]).includes(message)) return json({ erreur: message }, 400);
      // D-0209 R6 : toute autre erreur entre au journal de la partie du joueur connecté.
      if (session !== null) await partieDu(env, session.compte).consigner({ sorte: 'erreur', detail: message });
      return json({ erreur: 'refuse', detail: message }, 400);
    }
  },
} satisfies ExportedHandler<Env>;
