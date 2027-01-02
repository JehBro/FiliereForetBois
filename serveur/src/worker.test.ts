// Le Worker et ses Durable Objects tournent ici pour de vrai, dans le moteur de Cloudflare
// lancé en local (workerd, par miniflare). Les e-mails sont interceptés : rien ne sort.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { Miniflare, type MiniflareOptions, Response as ReponseLocale, type Request as RequeteLocale } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FORETS_PAR_TRANCHE, trancheDe } from '../../noyau/src/bassin/redessins';
import { paquetDePartie } from '../../noyau/src/bassin/paquet-de-partie';
import type { FichierParametres } from '../../noyau/src/parametres/fichier';
import { bassinDEssai, bassinEtSonDessin, parametresComplets } from '../../outils/preparation-scenario/src/bassin-d-essai';
import { cadastreDuBassin, parTranches } from '../../outils/preparation-scenario/src/cadastre';
import { PARAMETRES_DU_JEU } from '../../tests/commun/parametres-du-jeu';

const SITE = 'https://foretbois.test';
// Le moteur local (miniflare 4) ne va pas jusqu'à la date de wrangler.toml.
const DATE_DU_MOTEUR_LOCAL = '2026-08-06';
const chemin = (relatif: string) => fileURLToPath(new URL(relatif, import.meta.url));

// Le fichier public, complété par les valeurs privées (ou leurs remplaçantes d'essai).
function fichierDuJeu(): string {
  const fichier = JSON.parse(readFileSync(chemin('../../parametres/parametres-foretbois.json'), 'utf8')) as FichierParametres;
  const connus = new Set(fichier.entrees.map((e) => e.nom));
  // La surface de « Après Klaus », à l'échelle du petit bassin.
  const valeurs = { ...parametresComplets(PARAMETRES_DU_JEU).valeurs, surface_joueur_sc1: 50 };
  const ajouts = Object.entries(valeurs).filter(([nom]) => !connus.has(nom));
  const entrees = ajouts.map(([nom, valeur]) => ({ nom, valeur, unite: 'essai', source: 'sans source', version: fichier.version }));
  return JSON.stringify({ ...fichier, entrees: [...fichier.entrees, ...entrees] });
}

// Un petit bassin, le même pour toutes les régions, sauf celle du scénario : il lui faut des pins.
const bassinCompresse = (essai: ReturnType<typeof bassinDEssai>): Uint8Array =>
  gzipSync(JSON.stringify({ ...essai, paquet: paquetDePartie(essai.paquet) }));

const NOTIONS = [1, 2].map((n) => ({ id: `fiche-${n}`, titre: `Fiche ${n}`, domaine: 1, disciplines: ['biologie'], textes: { sensibilisation: 'texte' }, sources: ['s'], statut: 'publiee' }));

let serveur: Miniflare;
let cadastre: ReturnType<typeof cadastreDuBassin>;
let options: MiniflareOptions & { bindings: Record<string, string> };
let dernierCourriel = '';

beforeAll(async () => {
  const { outputFiles } = await build({
    entryPoints: [chemin('./worker.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    external: ['cloudflare:workers'],
  });
  const essai = bassinEtSonDessin(PARAMETRES_DU_JEU, 'grand_est', 10_000);
  cadastre = cadastreDuBassin(essai.bassin);
  const tranches = parTranches(cadastre);
  const bassin = bassinCompresse(essai.pourLaPartie);
  const bassinDuScenario = bassinCompresse(bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 12_000));
  const fichier = (adresse: string) => {
    const tranche = /\/cadastre\/grand_est\/(\d+)\.json$/.exec(adresse);
    // La dernière tranche manque : le site répond alors par sa page.
    if (tranche !== null) return Number(tranche[1]) === tranches.length - 1 ? new ReponseLocale('<!doctype html>', { headers: { 'content-type': 'text/html' } }) : ReponseLocale.json(tranches[Number(tranche[1])]);
    if (adresse.endsWith('/encyclopedie.json')) return ReponseLocale.json({ notions: NOTIONS });
    return new ReponseLocale(adresse.includes('/landes.') ? bassinDuScenario : bassin);
  };
  options = {
    modules: [{ type: 'ESModule', path: 'worker.js', contents: outputFiles[0].text }],
    compatibilityDate: DATE_DU_MOTEUR_LOCAL,
    compatibilityFlags: ['nodejs_compat'],
    durableObjects: {
      COMPTES: { className: 'Comptes', useSQLite: true },
      PARTIES: { className: 'Partie', useSQLite: true },
    },
    bindings: {
      PARAMETRES_DU_JEU: fichierDuJeu(),
      VERSION_DES_CONDITIONS: 'v1',
      VERSION_DES_REGLES: 'essai',
      ADMINISTRATEURS: 'chef@exemple.fr',
      ADRESSE_DU_SITE: SITE,
      BREVO_CLE_API: 'cle-d-essai',
      EXPEDITEUR_ADRESSE: 'jeu@foretbois.test',
    },
    serviceBindings: { FICHIERS: async (requete: RequeteLocale) => fichier(requete.url) },
    outboundService: async (requete: RequeteLocale) => {
      dernierCourriel = ((await requete.json()) as { textContent: string }).textContent;
      return ReponseLocale.json({});
    },
  };
  serveur = new Miniflare(options);
  await serveur.ready;
}, 60_000);

afterAll(() => serveur?.dispose());

async function appeler(methode: 'GET' | 'POST', route: string, session = '', contenu?: unknown) {
  const reponse = await serveur.dispatchFetch(`${SITE}${route}`, {
    method: methode,
    headers: { cookie: session },
    body: contenu === undefined ? undefined : JSON.stringify(contenu),
  });
  return { statut: reponse.status, corps: (await reponse.json()) as Record<string, any>, cookie: reponse.headers.get('set-cookie') };
}

async function connecter(email: string, pseudonyme: string): Promise<string> {
  await appeler('POST', '/api/compte', '', { email, pseudonyme, conditionsAcceptees: true });
  const jeton = /connexion#(\S+)/.exec(dernierCourriel)?.[1];
  const { cookie } = await appeler('POST', '/api/connexion/lien', '', { jeton });
  return cookie!.split(';')[0];
}

describe('premier lancement (V16), de bout en bout', () => {
  it('sans session, rien n\'est donné', async () => {
    expect((await appeler('GET', '/api/depart')).statut).toBe(401);
  });

  it('le départ se choisit une fois, et la partie n\'existe qu\'ensuite', async () => {
    const session = await connecter('jeanne@exemple.fr', 'Jeanne');
    const avant = await appeler('GET', '/api/depart', session);
    expect(avant.corps).toMatchObject({ pseudonyme: 'Jeanne', aChoisir: true });
    expect(avant.corps.proposition.regions).toHaveLength(6);
    expect(await appeler('GET', '/api/partie', session)).toMatchObject({ statut: 409, corps: { erreur: 'depart_a_choisir' } });

    const refus = await appeler('POST', '/api/depart', session, { entree: 'metier', region: 'grand_est' });
    expect(refus).toMatchObject({ statut: 400, corps: { erreur: 'depart_invalide' } });

    const depart = { entree: 'metier', metier: 'transporteur', region: 'grand_est' };
    expect((await appeler('POST', '/api/depart', session, depart)).statut).toBe(201);
    expect(await appeler('POST', '/api/depart', session, depart)).toMatchObject({ statut: 409, corps: { erreur: 'depart_deja_choisi' } });

    expect((await appeler('GET', '/api/depart', session)).corps).toEqual({ pseudonyme: 'Jeanne', aChoisir: false, proposition: null });
    // Les bots jouent seuls une année avant l'arrivée du joueur (D-0290 P4), par tranches.
    const debut = await appeler('GET', '/api/partie', session);
    expect(debut.corps).toMatchObject({ region: 'grand_est', termine: false });
    expect(debut.corps.resteAvantLArrivee).toBeGreaterThan(200);
    let { corps } = debut;
    for (let i = 0; i < 10 && !corps.termine; i++) corps = (await appeler('GET', '/api/partie', session)).corps;
    expect(corps).toMatchObject({ termine: true, resteAvantLArrivee: 0, date: { annee: 1, mois: expect.any(Number), jourDuMois: expect.any(Number) } });
    expect(corps.jour).toBe(corps.dateCible);
    expect((await appeler('GET', '/api/compte/export', session)).corps.partie.depart).toEqual(depart);

    // V17 : les objectifs du métier choisi, dont le joueur peut changer sans toucher au départ (D-0266).
    expect(corps.piste).toBe('transporteur');
    expect((await appeler('POST', '/api/objectifs', session, { piste: 'pirate' })).statut).toBe(400);
    expect((await appeler('POST', '/api/objectifs', session, { piste: 'scieur' })).statut).toBe(200);
    expect((await appeler('GET', '/api/partie', session)).corps.piste).toBe('scieur');
  });

  it('« Après Klaus » s\'ouvre le 1er octobre 2008, avec les forêts du joueur et sans annoncer la tempête (D-0214)', async () => {
    const session = await connecter('maud@exemple.fr', 'Maud');
    const { proposition } = (await appeler('GET', '/api/depart', session)).corps;
    expect(proposition.scenarios).toEqual(['klaus', 'scolytes', 'corbieres']);
    expect((await appeler('POST', '/api/depart', session, { entree: 'scenario', scenario: 'klaus' })).statut).toBe(201);
    let { corps } = await appeler('GET', '/api/partie', session);
    expect(corps.scenario).toBeNull();
    for (let i = 0; i < 10 && !corps.termine; i++) corps = (await appeler('GET', '/api/partie', session)).corps;
    expect(corps).toMatchObject({ termine: true, region: 'nouvelle_aquitaine', bassin: 'landes', date: { annee: 2008, mois: 10, jourDuMois: 1 }, scenario: { id: 'klaus', tempete: null, bilan: null } });
    expect(corps.situation.miennes).toHaveLength(10);
  }, 60_000);

  it('V2 : une parcelle se lit avec une estimation, sans l\'état vrai', async () => {
    const session = await connecter('lea@exemple.fr', 'Lea');
    expect((await appeler('GET', '/api/parcelles?unites=0', session)).statut).toBe(409);
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', region: 'grand_est' });
    const { statut, corps } = await appeler('GET', '/api/parcelles?unites=0,3', session);
    expect(statut).toBe(200);
    expect(corps.parcelles.map((p: { unite: number }) => p.unite)).toEqual([0, 3]);
    expect(Object.keys(corps.parcelles[0])).not.toContain('fertilite');
    // D-0302 : sans expertise, ni volume ni diamètres.
    expect(corps.parcelles[0].expertise).toBeNull();
    expect(JSON.stringify(corps.parcelles[0])).not.toMatch(/volume/i);
    expect((await appeler('GET', '/api/parcelles?unites=toutes', session)).corps).toEqual({ erreur: 'parcelles_illisibles' });
  });

  it('V3 : une forêt à vendre s\'expertise et s\'achète ; ce qui est impossible est refusé avec sa raison', async () => {
    const session = await connecter('ines@exemple.fr', 'Ines');
    expect((await appeler('GET', '/api/forets', session)).statut).toBe(409);
    await appeler('POST', '/api/depart', session, { entree: 'metier', metier: 'proprietaire', region: 'grand_est' });
    let partie = (await appeler('GET', '/api/partie', session)).corps;
    for (let i = 0; i < 10 && !partie.termine; i++) partie = (await appeler('GET', '/api/partie', session)).corps;
    expect(partie.situation).toMatchObject({ miennes: [], achats: [], objectifsAtteints: [] });

    const { forets, aGerer } = (await appeler('GET', '/api/forets', session)).corps;
    // Les offres du 1er janvier, tirées pendant l'année des bots seuls (U-0110).
    expect(aGerer[0]).toMatchObject({ unite: expect.any(Number), volumeMaxM3: expect.any(Number), depuis: { mois: 1 } });
    const abordable = forets.find((f: { prixDemandeCentimes: number }) => f.prixDemandeCentimes < partie.situation.disponibleCentimes / 2);
    expect(abordable.depuis).toMatchObject({ mois: expect.any(Number) });
    const { unite, prixDemandeCentimes: prix } = abordable;
    const commander = (commande: unknown) => appeler('POST', '/api/partie/commandes', session, commande);
    const lire = async () => (await appeler('GET', `/api/parcelles?unites=${unite}`, session)).corps.parcelles[0];

    expect(await commander({ type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: true, prixMinimum: 1 })).toMatchObject({ statut: 400, corps: { erreur: 'pas_a_vous' } });
    expect((await commander({ type: 'faire_une_offre', unite, prix: partie.situation.disponibleCentimes })).corps).toEqual({ erreur: 'tresorerie_insuffisante' });
    expect((await commander({ type: 'faire_une_offre', unite, prix: 'cher' })).corps).toEqual({ erreur: 'commande_refusee' });
    expect(await lire()).toMatchObject({ proprietaire: 'prive', demandeEnAttente: null, aVendre: { prixDemandeCentimes: prix } });
    expect((await commander({ type: 'faire_une_offre', unite, prix })).statut).toBe(202);
    expect((await commander({ type: 'commander_une_expertise', unite })).corps).toEqual({ erreur: 'demande_en_attente' });
    expect((await lire()).demandeEnAttente).toBe('faire_une_offre');
  }, 30_000);

  it('V8 et V9 : finances et journal se lisent, un prêt se simule dans ses bornes', async () => {
    const session = await connecter('noe@exemple.fr', 'Noe');
    for (const route of ['/api/finances', '/api/journal', '/api/finances/pret?montant=100&annees=5']) expect((await appeler('GET', route, session)).statut).toBe(409);
    expect((await appeler('POST', '/api/partie/resume-lu', session)).statut).toBe(409);
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', region: 'grand_est' });
    // Pas d'absence, donc rien à raconter.
    expect((await appeler('GET', '/api/partie', session)).corps.retour).toBeNull();
    const journal = (await appeler('GET', '/api/journal', session)).corps;
    expect(journal).toMatchObject({ bilans: [], absence: null });
    // La graine change à chaque partie : une scierie du bassin a pu fermer juste avant l'arrivée du joueur.
    expect(journal.evenements.filter((e: { unite: number | null }) => e.unite !== null)).toEqual([]);
    const finances = (await appeler('GET', '/api/finances', session)).corps;
    expect(finances).toMatchObject({ aVenir: [], patrimoine: [], creancesCentimes: 0, emprunts: { capaciteCentimes: 0, prets: [] }, carboneTonnes: 0 });
    expect(finances.valeurNetteCentimes).toBe(finances.tresorerieCentimes);
    expect((await appeler('GET', '/api/finances/pret?montant=5000000&annees=10', session)).corps).toMatchObject({ dureeAnnees: 10, mensualiteCentimes: expect.any(Number) });
    expect(await appeler('GET', '/api/finances/pret?montant=5000000&annees=80', session)).toMatchObject({ statut: 400, corps: { erreur: 'pret_hors_bornes' } });
    expect(await appeler('POST', '/api/partie/commandes', session, { type: 'signer_un_pret', montant: 5_000_000, dureeAnnees: 10 })).toMatchObject({ statut: 400, corps: { erreur: 'plafond_emprunt_depasse' } });
    expect((await appeler('POST', '/api/partie/resume-lu', session)).statut).toBe(200);
  }, 30_000);

  it('V4 : les scieries à vendre se lisent, une offre se fait, et le bassin garde ses comptes pour lui', async () => {
    const session = await connecter('ida@exemple.fr', 'Ida');
    expect((await appeler('GET', '/api/scieries', session)).statut).toBe(409);
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', region: 'grand_est' });
    const avant = (await appeler('GET', '/api/scieries', session)).corps;
    expect(avant).toMatchObject({ miennes: [], demandeEnAttente: false });
    expect(Object.keys(avant.scieries[0]).sort()).toEqual(['aVendre', 'ageDeLaLigneAnnees', 'capaciteM3ParJour', 'cellulesDeSechoir', 'encheres', 'exigeDuCertifie', 'fermee', 'ligne', 'rang', 'seuilDiametreCm']);
    const { rang, aVendre } = avant.scieries.find((s: { ligne: string }) => s.ligne === 'petite_ruban');
    const offre = { type: 'offrir_pour_une_scierie', scierie: rang, prix: aVendre.prixDemandeCentimes };
    const offrir = (commande: unknown) => appeler('POST', '/api/partie/commandes', session, commande);
    expect((await offrir({ ...offre, prix: 'cher' })).corps).toEqual({ erreur: 'commande_refusee' });
    expect((await offrir({ ...offre, prix: 100_000_000 })).corps).toEqual({ erreur: 'tresorerie_insuffisante' });
    expect((await offrir({ ...offre, type: 'encherir_pour_une_scierie' })).corps).toEqual({ erreur: 'pas_aux_encheres' });
    // Une vieille ligne se cède pour presque rien : la banque n'a alors rien à prêter.
    const avecCredit = { ...offre, credit: true, pret: aVendre.pretMaximumCentimes === 0 ? null : { montant: aVendre.pretMaximumCentimes, dureeAnnees: 15 } };
    expect((await offrir(avecCredit)).statut).toBe(202);
    expect((await offrir(avecCredit)).corps).toEqual({ erreur: 'demande_en_attente' });
    expect((await appeler('GET', '/api/scieries', session)).corps.demandeEnAttente).toBe(true);
  }, 30_000);

  it('V18 : une équipe se monte, une demande impossible est refusée', async () => {
    const session = await connecter('lou@exemple.fr', 'Lou');
    expect((await appeler('GET', '/api/equipes', session)).statut).toBe(409);
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', region: 'grand_est' });
    const commander = (commande: unknown) => appeler('POST', '/api/partie/commandes', session, commande);
    expect((await appeler('GET', '/api/equipes', session)).corps).toMatchObject({ equipes: [], chantiers: [], demandeEnAttente: false });
    expect((await commander({ type: 'monter_une_equipe', chaine: 'fusee' })).corps).toEqual({ erreur: 'commande_refusee' });
    expect((await commander({ type: 'monter_une_equipe', chaine: 'mecanisee' })).corps).toEqual({ erreur: 'tresorerie_insuffisante' });
    expect((await commander({ type: 'confier_un_chantier', chantier: 3, aMesEquipes: true })).corps).toEqual({ erreur: 'chantier_inconnu' });
    expect((await commander({ type: 'monter_une_equipe', chaine: 'cheval' })).statut).toBe(202);
    expect((await commander({ type: 'monter_une_equipe', chaine: 'cheval' })).corps).toEqual({ erreur: 'demande_en_attente' });
    expect((await appeler('GET', '/api/equipes', session)).corps.demandeEnAttente).toBe(true);
  }, 30_000);

  it('V7 : le marché se lit, une coupe s\'achète même sans scierie', async () => {
    const session = await connecter('zoe@exemple.fr', 'Zoe');
    expect((await appeler('GET', '/api/marche', session)).statut).toBe(409);
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', region: 'grand_est' });
    const commander = (commande: unknown) => appeler('POST', '/api/partie/commandes', session, commande);
    const { corps } = await appeler('GET', '/api/marche', session);
    expect(corps.seances).toHaveLength(12);
    expect(corps.lotsEnAttente).toEqual([]);
    expect(corps.releves[0].jour).toHaveProperty('annee');
    expect((await commander({ type: 'offrir_pour_une_coupe', lot: 1, prix: 0 })).corps).toEqual({ erreur: 'commande_refusee' });
    expect((await commander({ type: 'offrir_pour_une_coupe', lot: 999_999, prix: 5_000 })).corps).toEqual({ erreur: 'coupe_plus_a_vendre' });
    if (corps.coupes.length > 0) expect((await commander({ type: 'offrir_pour_une_coupe', lot: corps.coupes[0].lot, prix: 5_000 })).corps).not.toHaveProperty('erreur');
    expect(corps.monBois).toEqual([]);
    expect((await commander({ type: 'vendre_au_bord_de_la_route', essence: 'epicea', qualite: 'Q2', acheteurs: 'scieries', lieu: 'bord_de_route' })).corps).toEqual({ erreur: 'rien_a_vendre' });
    expect((await commander({ type: 'vendre_au_bord_de_la_route', essence: 'epicea', qualite: 'rebut', acheteurs: 'scieries', lieu: 'bord_de_route' })).corps).toEqual({ erreur: 'commande_refusee' });
  }, 30_000);

  it('les prévisions se lisent, avec les dates du joueur', async () => {
    const session = await connecter('previsions@exemple.fr', 'Previsionniste');
    expect((await appeler('GET', '/api/previsions', session)).statut).toBe(409);
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', region: 'grand_est' });
    const { corps } = await appeler('GET', '/api/previsions', session);
    expect(corps.ventes.mois).toHaveLength(12);
    expect(corps.ventes.mois[0]).toHaveProperty('annee');
    expect(corps.transports.mois).toHaveLength(6);
    expect(corps.ventes.bois.length).toBeGreaterThan(0);
    expect(corps.scieries).toEqual([]);
    // U-0150 : sans forêt, rien à programmer.
    expect(corps.calendrier).toMatchObject({ coupes: [], proposees: [], forets: [] });
    expect(corps.calendrier.moisPossibles[0].le).toHaveProperty('annee');
    const demande = { type: 'programmer_une_coupe', unite: 0, mois: corps.calendrier.moisPossibles[0].numero, demande: { type: 'vendre_une_coupe', unite: 0, coupe: 'finale', enSeance: true, prixMinimum: 100_000 } };
    expect((await appeler('POST', '/api/partie/commandes', session, demande)).corps).toEqual({ erreur: 'pas_a_vous' });
    expect((await appeler('POST', '/api/partie/commandes', session, { ...demande, demande: null })).corps).toEqual({ erreur: 'commande_refusee' });
  }, 30_000);

  it('V7 : un contrat que personne ne propose est refusé', async () => {
    const session = await connecter('iris@exemple.fr', 'Iris');
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', region: 'grand_est' });
    const commander = (commande: unknown) => appeler('POST', '/api/partie/commandes', session, commande);
    expect((await appeler('GET', '/api/marche', session)).corps).toMatchObject({ contrats: [], contratEnAttente: false, reglesDesContrats: { dureesAnnees: [1, 2, 3] } });
    const { corps: { certificat } } = await appeler('GET', '/api/marche', session);
    expect(certificat).toMatchObject({ jusquAu: null, arrete: false, chiffreDAffairesBoisCentimes: 0, enAttente: false });
    expect(certificat.cotisationCentimes).toBeGreaterThan(0);
    expect((await commander({ type: 'arreter_le_certificat' })).corps).toEqual({ erreur: 'entreprise_pas_certifiee' });
    const contrat = { type: 'signer_un_contrat', scierie: 0, vendeur: 'joueur', essence: 'inconnue', volumeAnnuelM3: 50, dureeAns: 1 };
    expect((await commander(contrat)).corps).toEqual({ erreur: 'contrat_impossible' });
    expect((await commander({ ...contrat, dureeAns: 9 })).corps).toEqual({ erreur: 'contrat_impossible' });
    expect((await commander({ type: 'rompre_un_contrat', contrat: 1 })).corps).toEqual({ erreur: 'contrat_inconnu' });
  }, 30_000);

  it('V4 : sans scierie, ni transfert de grumes ni commande de sciages', async () => {
    const session = await connecter('basile@exemple.fr', 'Basile');
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', region: 'grand_est' });
    const commander = (commande: unknown) => appeler('POST', '/api/partie/commandes', session, commande);
    expect((await commander({ type: 'transferer_des_grumes', de: 0, vers: 1, essence: 'chene_sessile', classe: null })).corps).toEqual({ erreur: 'scierie_inconnue' });
    expect((await commander({ type: 'repondre_a_une_commande', scierie: 0, commande: 1, accepter: true })).corps).toEqual({ erreur: 'scierie_inconnue' });
    expect((await commander({ type: 'acheter_des_sciages', scierie: 0, commande: 1 })).corps).toEqual({ erreur: 'scierie_inconnue' });
    expect((await commander({ type: 'acheter_des_sciages', scierie: 0 })).corps).toEqual({ erreur: 'commande_refusee' });
    expect((await commander({ type: 'repondre_a_une_commande', scierie: 0, commande: 1 })).corps).toEqual({ erreur: 'commande_refusee' });
    expect((await commander({ type: 'choisir_le_niveau_du_plan', scierie: 0, niveau: 'manuel' })).corps).toEqual({ erreur: 'scierie_inconnue' });
    expect((await commander({ type: 'planifier_la_production', scierie: 0, lundi: 7, lignes: 'tout' })).corps).toEqual({ erreur: 'commande_refusee' });
  }, 30_000);

  it('U-0147 : le niveau choisi se voit tout de suite, avant que le jour ne passe', async () => {
    const session = await connecter('nina@exemple.fr', 'Nina');
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', region: 'grand_est' });
    const commander = (commande: unknown) => appeler('POST', '/api/partie/commandes', session, commande);
    expect((await appeler('GET', '/api/equipes', session)).corps.planDesChantiers.niveau).toBe('automatique');
    expect((await commander({ type: 'choisir_le_niveau_des_chantiers', niveau: 'assiste' })).statut).toBe(202);
    const { planDesChantiers } = (await appeler('GET', '/api/equipes', session)).corps;
    expect(planDesChantiers).toMatchObject({ niveau: 'assiste', semaines: [{ lignes: null, proposition: [], du: { jourDuMois: expect.any(Number) } }, {}, {}, {}] });
    const [{ lundi }] = planDesChantiers.semaines;
    expect((await commander({ type: 'planifier_les_camions', lundi, lignes: [] })).statut).toBe(202);
    expect((await appeler('GET', '/api/depot', session)).corps).toMatchObject({ voyageEnAttente: true, voyages: { plan: { niveau: 'manuel' } } });
    expect((await commander({ type: 'planifier_les_chantiers', lundi, lignes: [{ chantier: 1, equipe: 'deux' }] })).corps).toEqual({ erreur: 'commande_refusee' });
    expect((await commander({ type: 'planifier_les_achats', scierie: 0, lundi, lignes: [] })).corps).toEqual({ erreur: 'scierie_inconnue' });
    expect((await appeler('GET', '/api/scieries', session)).corps.bois.classesDeDiametre.length).toBeGreaterThan(0);
  }, 30_000);

  it('V13 : une fiche lue attend sa carte, sans bloquer les autres demandes', async () => {
    const session = await connecter('gael@exemple.fr', 'Gael');
    expect((await appeler('GET', '/api/cartes', session)).statut).toBe(409);
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', region: 'grand_est' });
    const commander = (commande: unknown) => appeler('POST', '/api/partie/commandes', session, commande);
    expect((await appeler('GET', '/api/cartes', session)).corps).toMatchObject({ cartesParJour: 1, enAttente: [], collections: [{ nom: 'L’arbre', cartes: [{ fiche: 'fiche-1', gagnee: false }, { fiche: 'fiche-2' }] }] });
    expect((await commander({ type: 'carte_du_jour', jourReel: 1 })).corps).toEqual({ erreur: 'commande_refusee' });
    expect((await commander({ type: 'fiche_lue', fiche: 'ailleurs' })).corps).toEqual({ erreur: 'carte_inconnue' });
    expect((await commander({ type: 'fiche_lue', fiche: 'fiche-1' })).statut).toBe(202);
    expect((await appeler('GET', '/api/cartes', session)).corps.enAttente).toEqual(['fiche-1']);
    expect((await commander({ type: 'monter_une_equipe', chaine: 'cheval' })).statut).toBe(202);
  }, 30_000);

  it('la boutique donne ses réglages et ne compte que des nombres (D-0312)', async () => {
    const session = await connecter('rita@exemple.fr', 'Rita');
    expect((await appeler('GET', '/api/boutique', session)).corps).toMatchObject({ offre: 'sans_avantage', lienSoutien: expect.stringMatching(/^https:/), prixEuros: { region: expect.any(Number) } });
    const passer = (passage: unknown) => appeler('POST', '/api/boutique/passage', session, passage);
    expect((await passer({ etape: 'moyen_de_paiement', moyen: 'paypal' })).statut).toBe(202);
    expect((await passer({ etape: 'caisse' })).statut).toBe(400);
    expect((await passer({ etape: 'formule', formule: '4970 1234' })).statut).toBe(400);
    expect((await appeler('GET', '/api/admin/boutique', session)).statut).not.toBe(200);
  }, 30_000);

  it('V19 : un camion s\'achète avec un prêt, la part offerte se voit tout de suite', async () => {
    const session = await connecter('ada@exemple.fr', 'Ada');
    expect((await appeler('GET', '/api/flotte', session)).statut).toBe(409);
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', region: 'grand_est' });
    const commander = (commande: unknown) => appeler('POST', '/api/partie/commandes', session, commande);
    expect((await appeler('GET', '/api/flotte', session)).corps).toMatchObject({ camions: [], clients: [], offre: { partPourCent: 0, serviceSiManque: true }, demandeEnAttente: false });
    expect((await commander({ type: 'acheter_un_camion', pret: null })).corps).toEqual({ erreur: 'tresorerie_insuffisante' });
    expect((await commander({ type: 'acheter_un_camion', pret: { montant: 13_200_000, dureeAnnees: 5 } })).statut).toBe(202);
    expect((await commander({ type: 'regler_consigne', consigne: { code: 'C5', active: true, parametres: { partOffertePourCent: 80, serviceSiManque: 'non' } } })).statut).toBe(202);
    expect((await appeler('GET', '/api/flotte', session)).corps).toMatchObject({ offre: { partPourCent: 80, serviceSiManque: false }, demandeEnAttente: true });
  }, 30_000);

  it('V5 : un dépôt se construit, et les camions y vont dès que le joueur le demande', async () => {
    const session = await connecter('yves@exemple.fr', 'Yves');
    expect((await appeler('GET', '/api/depot', session)).statut).toBe(409);
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', region: 'grand_est' });
    const commander = (commande: unknown) => appeler('POST', '/api/partie/commandes', session, commande);
    const vue = (await appeler('GET', '/api/depot', session)).corps;
    expect(vue).toMatchObject({ depots: [], demandeEnAttente: false, enlevements: { destination: 'scierie' }, autorisation: { auDelaDeM3: 1000, mois: 9 } });
    expect(vue.terrains.length).toBeGreaterThan(0);
    const projet = { type: 'construire_un_depot', sorte: 'sec', lieu: { site: 0 }, surfaceM2: 10_000, terrainM2: 10_000, pret: null };
    expect((await commander({ ...projet, terrainM2: 9_999 })).corps).toEqual({ erreur: 'surface_hors_bornes' });
    expect((await commander(projet)).corps).toEqual({ erreur: 'tresorerie_insuffisante' });
    expect((await commander({ ...projet, surfaceM2: 50, terrainM2: 50 })).statut).toBe(202);
    expect((await commander({ type: 'regler_consigne', consigne: { code: 'C4', active: true, parametres: { priorite: 'plus_anciens', destination: 'depot' } } })).statut).toBe(202);
    expect((await appeler('GET', '/api/depot', session)).corps).toMatchObject({ enlevements: { destination: 'depot' }, demandeEnAttente: true, voyageEnAttente: false, voyages: { parcelles: [], reservations: [], annulations: 0, memoireSemaines: 12 } });
    expect((await commander({ type: 'reserver_des_voyages', unite: 0, jour: 400, voyages: 1 })).corps).toEqual({ erreur: 'aucun_bois_a_transporter' });
    expect((await commander({ type: 'annuler_une_reservation', reservation: 1 })).corps).toEqual({ erreur: 'reservation_inconnue' });
  }, 30_000);

  it('U-0167 : une découpe se lit dans le cadastre, et seul le propriétaire la demande', async () => {
    const session = await connecter('lise@exemple.fr', 'Lise');
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', region: 'grand_est' });
    const demander = async (commande: unknown) => (await appeler('POST', '/api/partie/commandes', session, commande)).corps.erreur;
    const unite = cadastre.findIndex((parcelles) => parcelles.length === 2);
    const decouper = (parcelles: unknown) => demander({ type: 'decouper_la_foret', unite, parcelles });
    expect(await decouper([[unite, 1]])).toBe('pas_a_vous');
    expect(await decouper([[unite, 0], [unite, 1]])).toBe('decoupe_impossible');
    expect(await decouper([[unite + 1, 0]])).toBe('decoupe_impossible');
    const sansCadastre = trancheDe(cadastre.length - 1) * FORETS_PAR_TRANCHE;
    expect(await demander({ type: 'decouper_la_foret', unite: sansCadastre, parcelles: [[sansCadastre, 0]] })).toBe('decoupe_impossible');
    expect(await decouper('tout')).toBe('commande_refusee');
    expect(await demander({ type: 'decouper_la_foret', unite: 10 ** 7, parcelles: [[0, 0]] })).toBe('decoupe_impossible');
    // Le navigateur ne dit pas lui-même ce que devient la forêt.
    expect(await demander({ type: 'decouper_la_foret', unite, apres: 0, surfaceM2: 1, parcelles: 'tout' })).toBe('commande_refusee');
    expect(await demander({ type: 'reunir_des_forets', unite, avec: [unite + 1] })).toBe('pas_a_vous');
    expect((await appeler('GET', '/api/partie', session)).corps.situation.redessins).toEqual([]);
  }, 30_000);

  it('V6 : une consigne se règle, un réglage impossible est refusé sans bloquer la partie', async () => {
    const session = await connecter('max@exemple.fr', 'Max');
    expect((await appeler('GET', '/api/consignes', session)).statut).toBe(409);
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', region: 'grand_est' });
    const avant = (await appeler('GET', '/api/consignes', session)).corps;
    expect(avant.consignes.filter((c: { active: boolean }) => c.active).map((c: { code: string }) => c.code)).toEqual(['C1', 'C4', 'C6']);
    expect(avant).toMatchObject({ metiers: [], pertesMaximalesParSemaine: 0.02 });

    const regler = (consigne: unknown) => appeler('POST', '/api/partie/commandes', session, { type: 'regler_consigne', consigne });
    expect(await regler({ code: 'C4', active: true, parametres: { priorite: 'au_hasard', destination: 'scierie' } })).toMatchObject({ statut: 400, corps: { erreur: 'commande_refusee' } });
    expect((await appeler('POST', '/api/partie/commandes', session, { type: 'devenir_riche' })).statut).toBe(400);
    const reglee = { code: 'C4', active: true, parametres: { priorite: 'plus_proches', destination: 'scierie' } };
    expect((await regler(reglee)).statut).toBe(202);

    // Visible tout de suite, puis toujours là une fois les jours calculés.
    expect((await appeler('GET', '/api/consignes', session)).corps.consignes).toContainEqual(reglee);
    expect((await appeler('GET', '/api/partie', session)).statut).toBe(200);
    expect((await appeler('GET', '/api/consignes', session)).corps.consignes).toContainEqual(reglee);
  });

  it('l\'état vrai d\'un bassin n\'est jamais donné au navigateur', async () => {
    const reponse = await serveur.dispatchFetch(`${SITE}/bassins/grand_est.json.gz`);
    expect(reponse.status).toBe(404);
  });

  it('le pseudonyme se change ; celui d\'un autre est refusé', async () => {
    const session = await connecter('paul@exemple.fr', 'Paul');
    expect((await appeler('POST', '/api/compte/pseudonyme', session, { pseudonyme: 'jeanne' })).corps).toEqual({ erreur: 'pseudonyme_pris' });
    expect((await appeler('POST', '/api/compte/pseudonyme', session, { pseudonyme: 'Paulo' })).statut).toBe(200);
    expect((await appeler('GET', '/api/depart', session)).corps.pseudonyme).toBe('Paulo');
  });

  it('U-0125 : la vitesse et la pause se règlent dans leurs bornes', async () => {
    const session = await connecter('rose@exemple.fr', 'Rosé');
    expect((await appeler('POST', '/api/partie/vitesses', session, { connecte: 0, absence: 0 })).statut).toBe(409);
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', metier: null, region: 'grand_est' });
    const regler = (connecte: unknown, absence: unknown) => appeler('POST', '/api/partie/vitesses', session, { connecte, absence });
    for (const [connecte, absence] of [[11, 1], [-1, 1], [1, 11], ['1', 1], [1, null]]) expect((await regler(connecte, absence)).corps).toEqual({ erreur: 'vitesse_refusee' });
    expect((await regler(0, 2)).statut).toBe(200);
    expect((await appeler('GET', '/api/partie', session)).corps.vitesses).toEqual({ connecte: 0, absence: 2, minimumAbsence: 0, maximum: 10 });
    expect((await appeler('GET', '/api/compte/export', session)).corps.journal).toContainEqual(expect.objectContaining({ type: 'changement_de_vitesse', nouvelleVitesse: 0 }));
  });

  it('V11 : avant de partir, un joueur sans affaire n\'a rien à craindre', async () => {
    const session = await connecter('marc@exemple.fr', 'Marc');
    expect((await appeler('GET', '/api/avant-de-partir', session)).statut).toBe(409);
    await appeler('POST', '/api/depart', session, { entree: 'carte_libre', metier: null, region: 'grand_est' });
    expect((await appeler('GET', '/api/avant-de-partir', session)).corps).toMatchObject({ bois: [], scieries: [], vitesses: { absence: 1 } });
  });

  it('V14 : le compte se lit, la partie se recommence, puis tout se supprime', async () => {
    const session = await connecter('zelie@exemple.fr', 'Zélie');
    expect((await appeler('GET', '/api/compte', session)).corps).toEqual({ email: 'zelie@exemple.fr', pseudonyme: 'Zélie', administrateur: false, joursAvantEffacement: 7 });
    const depart = { entree: 'carte_libre', metier: null, region: 'grand_est' };
    await appeler('POST', '/api/depart', session, depart);
    expect((await appeler('POST', '/api/partie/recommencer', session)).statut).toBe(200);
    expect((await appeler('GET', '/api/partie', session)).statut).toBe(409);
    expect((await appeler('GET', '/api/depart', session)).corps.aChoisir).toBe(true);
    expect((await appeler('POST', '/api/depart', session, depart)).statut).toBe(201);

    expect((await appeler('POST', '/api/compte/suppression', session)).statut).toBe(200);
    expect((await appeler('GET', '/api/compte', session)).statut).toBe(401);
  });

  it('U-0008 : se déconnecter partout ferme aussi les autres sessions', async () => {
    const premiere = await connecter('tom@exemple.fr', 'Tom');
    await appeler('POST', '/api/connexion', '', { email: 'tom@exemple.fr' });
    const { cookie } = await appeler('POST', '/api/connexion/lien', '', { jeton: /connexion#(\S+)/.exec(dernierCourriel)?.[1] });
    const seconde = cookie!.split(';')[0];
    expect((await appeler('POST', '/api/deconnexion/partout', seconde)).statut).toBe(200);
    for (const session of [premiere, seconde]) expect((await appeler('GET', '/api/compte', session)).statut).toBe(401);
  });

  it('V15 : le monde d\'essai est à part, ses réglages ne touchent pas la partie de l\'administrateur', async () => {
    const depart = { entree: 'carte_libre', metier: null, region: 'grand_est' };
    const joueur = await connecter('eve@exemple.fr', 'Eve');
    expect((await appeler('GET', '/api/essai', joueur)).statut).toBe(403);
    expect((await appeler('POST', '/api/essai/entrer', joueur, { dedans: true })).statut).toBe(403);
    // Le témoin posé à la main par un joueur ne change rien.
    await appeler('POST', '/api/depart', `${joueur}; monde=essai`, depart);
    expect((await appeler('GET', '/api/partie', joueur)).corps.essai).toBe(false);

    const chef = await connecter('chef@exemple.fr', 'Chef');
    expect((await appeler('GET', '/api/admin/boutique', chef)).corps).toEqual({ joueursParEtape: { moyen_de_paiement: 1 }, formules: {}, moyens: { paypal: 1 } });
    expect((await appeler('GET', '/api/compte', chef)).corps.administrateur).toBe(true);
    const { cookie } = await appeler('POST', '/api/essai/entrer', chef, { dedans: true });
    const dedans = `${chef}; ${cookie!.split(';')[0]}`;
    expect((await appeler('GET', '/api/essai', dedans)).statut).toBe(409);
    await appeler('POST', '/api/depart', dedans, depart);
    expect((await appeler('GET', '/api/depart', chef)).corps.aChoisir).toBe(true);

    const regler = (nom: string, valeur: unknown) => appeler('POST', '/api/essai/parametre', dedans, { nom, valeur });
    for (const [nom, valeur] of [['inconnu', 1], ['vitesse_max', 'vite'], ['vitesse_max', { a: 1 }]] as const) expect((await regler(nom, valeur)).corps).toEqual({ erreur: 'reglage_impossible' });
    expect((await regler('vitesse_max', 100)).statut).toBe(200);
    expect((await appeler('POST', '/api/partie/vitesses', dedans, { connecte: 50, absence: 1 })).statut).toBe(200);
    expect((await appeler('GET', '/api/partie', dedans)).corps).toMatchObject({ essai: true, vitesses: { connecte: 50, maximum: 100 } });

    const { reglages, parametres, vitesses } = (await appeler('GET', '/api/essai', dedans)).corps;
    expect(reglages).toMatchObject([{ nom: 'vitesse_max', ancienneValeur: 10, valeur: 100 }]);
    expect(parametres.find((x: { nom: string }) => x.nom === 'vitesse_max')).toMatchObject({ valeur: 100, valeurDuFichier: 10 });
    expect(vitesses.at(-1)).toMatchObject({ nouvelleVitesse: 50 });

    await appeler('POST', '/api/depart', chef, depart);
    expect((await appeler('GET', '/api/partie', chef)).corps).toMatchObject({ essai: false, vitesses: { maximum: 10 } });
  });
});

// En dernier : le serveur redémarre avec de nouvelles conditions.
describe('les conditions d\'utilisation (U-0004, D-0329 P1)', () => {
  it('une inscription sans accord est refusée', async () => {
    const reponse = await appeler('POST', '/api/compte', '', { email: 'refus@exemple.fr', pseudonyme: 'Refus', conditionsAcceptees: false });
    expect(reponse).toMatchObject({ statut: 400, corps: { erreur: 'conditions_non_acceptees' } });
  });

  it('une nouvelle version s\'accepte avant de jouer ; qui refuse garde l\'accès à ses données', async () => {
    const session = await connecter('accord@exemple.fr', 'Accord');
    await serveur.setOptions({ ...options, bindings: { ...options.bindings, VERSION_DES_CONDITIONS: 'v2' } });
    expect(await appeler('GET', '/api/depart', session)).toMatchObject({ statut: 403, corps: { erreur: 'conditions_a_accepter' } });
    expect((await appeler('GET', '/api/compte', session)).corps).toMatchObject({ pseudonyme: 'Accord' });
    expect((await appeler('GET', '/api/compte/export', session)).statut).toBe(200);
    expect((await appeler('POST', '/api/conditions', session)).corps).toEqual({ acceptees: true });
    expect((await appeler('GET', '/api/depart', session)).statut).toBe(200);
  }, 30_000);
});
