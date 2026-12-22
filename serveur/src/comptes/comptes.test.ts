import { describe, expect, it } from 'vitest';
import { coffreEnMemoire } from '../coffre';
import type { Outils } from '../outils';
import { creerServiceDeComptes } from './comptes';

const PARAMETRES = { dureeValiditeLienMs: 15 * 60_000, dureeSessionMs: 30 * 86_400_000, delaiEffacementMs: 30 * 86_400_000 };

function banc() {
  let maintenant = 1_000_000;
  let compteur = 0;
  const outils: Outils = {
    maintenantMs: () => maintenant,
    jetonAleatoire: () => `jeton-${++compteur}`,
    empreinte: async (texte) => `empreinte(${texte})`,
  };
  const coffre = coffreEnMemoire();
  return {
    service: creerServiceDeComptes(coffre, outils, PARAMETRES),
    coffre,
    avancer: (ms: number) => {
      maintenant += ms;
    },
  };
}

describe('créer un compte [U-0002, D-0062, D-0074]', () => {
  it('envoie un lien d\'activation, et le premier lien confirme l\'adresse', async () => {
    const { service } = banc();
    const courriel = await service.creerCompte(' Jeanne@Exemple.fr ', 'Jeanne');
    expect(courriel).toMatchObject({ a: 'jeanne@exemple.fr', type: 'activation' });
    const connexion = await service.utiliserLien(courriel.jeton);
    expect(connexion?.compte.adresseConfirmee).toBe(true);
  });

  it('une adresse déjà inscrite reçoit un lien de connexion, sans second compte', async () => {
    const { service } = banc();
    await service.creerCompte('jeanne@exemple.fr', 'Jeanne');
    const second = await service.creerCompte('jeanne@exemple.fr', 'Autre');
    expect(second.type).toBe('connexion');
    const connexion = await service.utiliserLien(second.jeton);
    expect(connexion?.compte.pseudonyme).toBe('Jeanne');
  });

  it('le pseudonyme est unique, sans tenir compte des majuscules', async () => {
    const { service } = banc();
    await service.creerCompte('a@exemple.fr', 'Chene');
    await expect(service.creerCompte('b@exemple.fr', 'chene')).rejects.toThrow('pseudonyme_pris');
  });

  it('refuse une adresse mal formée', async () => {
    await expect(banc().service.creerCompte('pas-une-adresse', 'X')).rejects.toThrow('adresse_invalide');
  });

  it('ne stocke jamais un jeton en clair', async () => {
    const { service, coffre } = banc();
    const courriel = await service.creerCompte('a@exemple.fr', 'A');
    expect(await coffre.get(`lien:${courriel.jeton}`)).toBeUndefined();
  });
});

describe('se connecter [U-0006, D-0062]', () => {
  it('une adresse inconnue ne reçoit rien', async () => {
    expect(await banc().service.demanderConnexion('inconnu@exemple.fr')).toBeNull();
  });

  it('le lien ne sert qu\'une fois', async () => {
    const { service } = banc();
    const { jeton } = await service.creerCompte('a@exemple.fr', 'A');
    expect(await service.utiliserLien(jeton)).not.toBeNull();
    expect(await service.utiliserLien(jeton)).toBeNull();
  });

  it('le lien expire après duree_validite_lien', async () => {
    const b = banc();
    const { jeton } = await b.service.creerCompte('a@exemple.fr', 'A');
    b.avancer(PARAMETRES.dureeValiditeLienMs + 1);
    expect(await b.service.utiliserLien(jeton)).toBeNull();
  });

  it('la session dure duree_session', async () => {
    const b = banc();
    const { jeton } = await b.service.creerCompte('a@exemple.fr', 'A');
    const { jetonDeSession } = (await b.service.utiliserLien(jeton))!;
    expect((await b.service.compteDeLaSession(jetonDeSession))?.pseudonyme).toBe('A');
    b.avancer(PARAMETRES.dureeSessionMs + 1);
    expect(await b.service.compteDeLaSession(jetonDeSession)).toBeNull();
  });
});

describe('se déconnecter [U-0008]', () => {
  it('d\'un appareil, ou de tous', async () => {
    const { service } = banc();
    const lien1 = await service.creerCompte('a@exemple.fr', 'A');
    const s1 = (await service.utiliserLien(lien1.jeton))!;
    const s2 = (await service.utiliserLien((await service.demanderConnexion('a@exemple.fr'))!.jeton))!;
    const s3 = (await service.utiliserLien((await service.demanderConnexion('a@exemple.fr'))!.jeton))!;
    await service.deconnecter(s1.jetonDeSession);
    expect(await service.compteDeLaSession(s1.jetonDeSession)).toBeNull();
    expect(await service.compteDeLaSession(s2.jetonDeSession)).not.toBeNull();
    await service.deconnecterPartout(s1.compte.id);
    expect(await service.compteDeLaSession(s2.jetonDeSession)).toBeNull();
    expect(await service.compteDeLaSession(s3.jetonDeSession)).toBeNull();
  });
});

describe('exporter et supprimer [U-0013, U-0014, D-0074]', () => {
  it('l\'export contient l\'adresse et le pseudonyme', async () => {
    const { service } = banc();
    const { jeton } = await service.creerCompte('a@exemple.fr', 'A');
    const { compte } = (await service.utiliserLien(jeton))!;
    expect(await service.exporter(compte.id)).toMatchObject({ email: 'a@exemple.fr', pseudonyme: 'A' });
  });

  it('la suppression demande une confirmation', async () => {
    const { service } = banc();
    const { jeton } = await service.creerCompte('a@exemple.fr', 'A');
    const { compte } = (await service.utiliserLien(jeton))!;
    await expect(service.supprimerCompte(compte.id, false)).rejects.toThrow('confirmation_manquante');
  });

  it('après suppression : sessions coupées, « ancien joueur », adresse effacée après le délai', async () => {
    const b = banc();
    const { jeton } = await b.service.creerCompte('a@exemple.fr', 'A');
    const { compte, jetonDeSession } = (await b.service.utiliserLien(jeton))!;
    await b.service.supprimerCompte(compte.id, true);
    expect(await b.service.compteDeLaSession(jetonDeSession)).toBeNull();
    expect(await b.service.nomAffiche(compte.id)).toBe('ancien joueur');
    expect(await b.service.effacerLesAdressesEchues()).toBe(0);
    b.avancer(PARAMETRES.delaiEffacementMs);
    expect(await b.service.effacerLesAdressesEchues()).toBe(1);
    expect((await b.coffre.get<{ email: string | null }>(`compte:${compte.id}`))?.email).toBeNull();
  });
});
