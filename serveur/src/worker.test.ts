// Le Worker et ses Durable Objects tournent ici pour de vrai, dans le moteur de Cloudflare
// lancé en local (workerd, par miniflare). Les e-mails sont interceptés : rien ne sort.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { Miniflare, Response as ReponseLocale, type Request as RequeteLocale } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SITE = 'https://foretbois.test';
// Le moteur local (miniflare 4) ne va pas jusqu'à la date de wrangler.toml.
const DATE_DU_MOTEUR_LOCAL = '2026-08-06';
const chemin = (relatif: string) => fileURLToPath(new URL(relatif, import.meta.url));

let serveur: Miniflare;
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
  serveur = new Miniflare({
    modules: [{ type: 'ESModule', path: 'worker.js', contents: outputFiles[0].text }],
    compatibilityDate: DATE_DU_MOTEUR_LOCAL,
    compatibilityFlags: ['nodejs_compat'],
    durableObjects: {
      COMPTES: { className: 'Comptes', useSQLite: true },
      PARTIES: { className: 'Partie', useSQLite: true },
    },
    bindings: {
      PARAMETRES_DU_JEU: readFileSync(chemin('../../parametres/parametres-foretbois.json'), 'utf8'),
      VERSION_DES_CONDITIONS: 'v1',
      VERSION_DES_REGLES: 'essai',
      ADMINISTRATEURS: '',
      ADRESSE_DU_SITE: SITE,
      BREVO_CLE_API: 'cle-d-essai',
      EXPEDITEUR_ADRESSE: 'jeu@foretbois.test',
    },
    outboundService: async (requete: RequeteLocale) => {
      dernierCourriel = ((await requete.json()) as { textContent: string }).textContent;
      return ReponseLocale.json({});
    },
  });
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
    expect(await appeler('GET', '/api/partie', session)).toMatchObject({ statut: 200, corps: { region: 'grand_est', date: { annee: 1, mois: expect.any(Number), jourDuMois: expect.any(Number) } } });
    expect((await appeler('GET', '/api/compte/export', session)).corps.partie.depart).toEqual(depart);
  });

  it('le pseudonyme se change ; celui d\'un autre est refusé', async () => {
    const session = await connecter('paul@exemple.fr', 'Paul');
    expect((await appeler('POST', '/api/compte/pseudonyme', session, { pseudonyme: 'jeanne' })).corps).toEqual({ erreur: 'pseudonyme_pris' });
    expect((await appeler('POST', '/api/compte/pseudonyme', session, { pseudonyme: 'Paulo' })).statut).toBe(200);
    expect((await appeler('GET', '/api/depart', session)).corps.pseudonyme).toBe('Paulo');
  });
});
