/**
 * Comptes : connexion par lien e-mail sans mot de passe (D-0058, D-0062), compte ouvert à tous sur
 * base contractuelle, e-mail et pseudonyme seulement (D-0074), lots FOR-1 validés (D-0170, I-0056 M1
 * à M10, stories U-0002 à U-0017).
 */
import { describe, expect, it } from 'vitest';
import type { EtatComptes } from './contrat';
import { Comptes } from './branchement';
import { HEURE, JOUR, MINUTE, PARAMETRES as P, T0, verifierRefus } from './fixtures';

const jetonDe = (envois: { jeton: string }[]) => envois[0].jeton;

/** Inscrit un joueur et ouvre sa première session. */
function joueur(email = 'alice@exemple.fr', pseudonyme = 'Alice', etat: EtatComptes = Comptes.etatVide()) {
  const inscription = Comptes.inscrire(etat, email, pseudonyme, true, T0, P);
  const ouverture = Comptes.utiliserLien(inscription.etat, jetonDe(inscription.envois), T0 + MINUTE, P);
  return ouverture;
}

describe('créer un compte [D-0062, D-0074, U-0002, U-0004]', () => {
  it('e-mail et pseudonyme suffisent : un lien d\'activation part, sans mot de passe', () => {
    const r = Comptes.inscrire(Comptes.etatVide(), 'alice@exemple.fr', 'Alice', true, T0, P);
    expect(r.envois).toHaveLength(1);
    expect(r.envois[0]).toMatchObject({ a: 'alice@exemple.fr', motif: 'activation' });
  });

  it('l\'inscription est impossible sans acceptation explicite des conditions', () => {
    verifierRefus(() => Comptes.inscrire(Comptes.etatVide(), 'alice@exemple.fr', 'Alice', false, T0, P));
  });

  it('une même adresse ne crée pas deux comptes', () => {
    const { etat } = joueur();
    verifierRefus(() => Comptes.inscrire(etat, 'alice@exemple.fr', 'Alicia', true, T0 + HEURE, P));
  });

  it('le pseudonyme est unique', () => {
    const { etat } = joueur();
    verifierRefus(() => Comptes.inscrire(etat, 'autre@exemple.fr', 'Alice', true, T0 + HEURE, P));
  });

  it('aucune autre donnée n\'est gardée : ni date de naissance, ni âge, ni mot de passe [D-0074]', () => {
    const { etat } = joueur();
    expect(JSON.stringify(etat)).not.toMatch(/naissance|birth|"age"|mot_?de_?passe|motDePasse|password/i);
  });

  it('la version des conditions acceptée et sa date sont conservées', () => {
    const r = Comptes.inscrire(Comptes.etatVide(), 'alice@exemple.fr', 'Alice', true, T0, P);
    const o = Comptes.utiliserLien(r.etat, jetonDe(r.envois), T0 + MINUTE, P);
    expect(Comptes.acceptation(o.etat, o.compte)).toEqual({ version: 'v1', instant: T0 });
  });

  it('une nouvelle version des conditions demande une nouvelle acceptation', () => {
    const { etat, compte } = joueur();
    expect(Comptes.doitAccepterLesConditions(etat, compte, 'v1')).toBe(false);
    expect(Comptes.doitAccepterLesConditions(etat, compte, 'v2')).toBe(true);
    const apres = Comptes.accepterLesConditions(etat, compte, 'v2', T0 + JOUR);
    expect(Comptes.doitAccepterLesConditions(apres, compte, 'v2')).toBe(false);
  });
});

describe('se connecter par lien [D-0062, U-0003, U-0006, U-0017]', () => {
  it('le premier lien active le compte et ouvre une session', () => {
    const o = joueur();
    expect(Comptes.compteDeLaSession(o.etat, o.session, T0 + 2 * MINUTE, P)).toBe(o.compte);
  });

  it('un lien de connexion part vers l\'adresse du compte', () => {
    const { etat } = joueur();
    const r = Comptes.demanderLien(etat, 'alice@exemple.fr', T0 + 2 * HEURE, P);
    expect(r.envois).toHaveLength(1);
    expect(r.envois[0]).toMatchObject({ a: 'alice@exemple.fr', motif: 'connexion' });
  });

  it('la réponse affichée est la même que l\'adresse existe ou non, et rien ne part vers une adresse inconnue', () => {
    const { etat } = joueur();
    const connue = Comptes.demanderLien(etat, 'alice@exemple.fr', T0 + 2 * HEURE, P);
    const inconnue = Comptes.demanderLien(etat, 'personne@exemple.fr', T0 + 2 * HEURE, P);
    expect(inconnue.reponse).toBe(connue.reponse);
    expect(inconnue.envois).toEqual([]);
  });

  it('un lien ne sert qu\'une fois', () => {
    const { etat } = joueur();
    const r = Comptes.demanderLien(etat, 'alice@exemple.fr', T0 + 2 * HEURE, P);
    const o = Comptes.utiliserLien(r.etat, jetonDe(r.envois), T0 + 2 * HEURE + MINUTE, P);
    verifierRefus(() => Comptes.utiliserLien(o.etat, jetonDe(r.envois), T0 + 2 * HEURE + 2 * MINUTE, P));
  });

  it('un lien expiré est refusé (`duree_validite_lien`)', () => {
    const { etat } = joueur();
    const r = Comptes.demanderLien(etat, 'alice@exemple.fr', T0 + 2 * HEURE, P);
    verifierRefus(() => Comptes.utiliserLien(r.etat, jetonDe(r.envois), T0 + 2 * HEURE + 20 * MINUTE, P));
  });

  it('un jeton inventé est refusé', () => {
    const { etat } = joueur();
    verifierRefus(() => Comptes.utiliserLien(etat, 'jeton-invente', T0 + HEURE, P));
  });

  it('la session dure `duree_session`, puis il faut un nouveau lien', () => {
    const o = joueur();
    expect(Comptes.compteDeLaSession(o.etat, o.session, T0 + 29 * JOUR, P)).toBe(o.compte);
    expect(Comptes.compteDeLaSession(o.etat, o.session, T0 + 31 * JOUR, P)).toBeNull();
  });

  it('les demandes de lien sont plafonnées par adresse et par heure (`limite_liens_par_heure`)', () => {
    let { etat } = joueur();
    const debut = T0 + 2 * HEURE;
    for (let i = 0; i < 3; i++) {
      const r = Comptes.demanderLien(etat, 'alice@exemple.fr', debut + i * MINUTE, P);
      expect(r.envois).toHaveLength(1);
      etat = r.etat;
    }
    const quatrieme = Comptes.demanderLien(etat, 'alice@exemple.fr', debut + 5 * MINUTE, P);
    expect(quatrieme.envois).toEqual([]);
    const plusTard = Comptes.demanderLien(quatrieme.etat, 'alice@exemple.fr', debut + 2 * HEURE, P);
    expect(plusTard.envois).toHaveLength(1);
  });

  it('le plafond d\'une adresse ne bloque pas les autres', () => {
    let { etat } = joueur();
    etat = joueur('bob@exemple.fr', 'Bob', etat).etat;
    const debut = T0 + 2 * HEURE;
    for (let i = 0; i < 4; i++) etat = Comptes.demanderLien(etat, 'alice@exemple.fr', debut + i * MINUTE, P).etat;
    expect(Comptes.demanderLien(etat, 'bob@exemple.fr', debut + 5 * MINUTE, P).envois).toHaveLength(1);
  });

  it('se déconnecter invalide la session de cet appareil, pas celle d\'un autre [U-0008, U-0012]', () => {
    const o = joueur();
    const r = Comptes.demanderLien(o.etat, 'alice@exemple.fr', T0 + 2 * HEURE, P);
    const autreAppareil = Comptes.utiliserLien(r.etat, jetonDe(r.envois), T0 + 2 * HEURE + MINUTE, P);
    const apres = Comptes.deconnecter(autreAppareil.etat, o.session);
    expect(Comptes.compteDeLaSession(apres, o.session, T0 + 3 * HEURE, P)).toBeNull();
    expect(Comptes.compteDeLaSession(apres, autreAppareil.session, T0 + 3 * HEURE, P)).toBe(o.compte);
  });

  it('[PROPOSITION ARCHITECTURE §8.5] l\'état ne garde ni le lien ni la session en clair, seulement leur empreinte', () => {
    const o = joueur();
    const r = Comptes.demanderLien(o.etat, 'alice@exemple.fr', T0 + 2 * HEURE, P);
    const texte = JSON.stringify(r.etat);
    expect(texte).not.toContain(jetonDe(r.envois));
    expect(texte).not.toContain(o.session);
  });
});

describe('changer d\'adresse [U-0011, I-0056 M5]', () => {
  it('la nouvelle adresse reçoit un lien de confirmation et l\'ancienne est prévenue', () => {
    const o = joueur();
    const r = Comptes.changerDAdresse(o.etat, o.compte, 'alice.neuve@exemple.fr', T0 + HEURE, P);
    expect(r.envois).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ a: 'alice.neuve@exemple.fr', motif: 'confirmation_adresse' }),
        expect.objectContaining({ a: 'alice@exemple.fr', motif: 'avis_changement_adresse' }),
      ]),
    );
  });

  it('l\'adresse ne change qu\'une fois la nouvelle confirmée', () => {
    const o = joueur();
    const r = Comptes.changerDAdresse(o.etat, o.compte, 'alice.neuve@exemple.fr', T0 + HEURE, P);
    expect(Comptes.emailDuCompte(r.etat, o.compte)).toBe('alice@exemple.fr');
    const lien = r.envois.find((e) => e.motif === 'confirmation_adresse')!.jeton;
    const confirme = Comptes.utiliserLien(r.etat, lien, T0 + HEURE + MINUTE, P);
    expect(Comptes.emailDuCompte(confirme.etat, o.compte)).toBe('alice.neuve@exemple.fr');
  });
});

describe('exporter et supprimer ses données [D-0074, U-0013, U-0014]', () => {
  it('l\'export contient l\'e-mail, le pseudonyme, la partie et le journal', () => {
    const o = joueur();
    const e = Comptes.exporter(o.etat, o.compte, { jour: 12 }, [{ id: 1 }]);
    expect(e).toEqual({ email: 'alice@exemple.fr', pseudonyme: 'Alice', partie: { jour: 12 }, journal: [{ id: 1 }] });
  });

  it('l\'export est lisible : du texte structuré, sans binaire', () => {
    const o = joueur();
    const e = Comptes.exporter(o.etat, o.compte, { jour: 12 }, []);
    expect(JSON.parse(JSON.stringify(e))).toEqual(e);
  });

  it('après suppression, l\'historique partagé affiche « ancien joueur »', () => {
    const o = joueur();
    expect(Comptes.nomAffiche(o.etat, o.compte)).toBe('Alice');
    const apres = Comptes.supprimer(o.etat, o.compte, T0 + JOUR);
    expect(Comptes.nomAffiche(apres, o.compte)).toBe('ancien joueur');
  });

  it('l\'e-mail est effacé une fois passé `delai_effacement`', () => {
    const o = joueur();
    const supprime = Comptes.supprimer(o.etat, o.compte, T0 + JOUR);
    const purge = Comptes.purger(supprime, T0 + JOUR + 31 * JOUR, P);
    expect(Comptes.emailDuCompte(purge, o.compte)).toBeNull();
    expect(JSON.stringify(purge)).not.toContain('alice@exemple.fr');
  });

  it('avant ce délai, l\'e-mail est encore là', () => {
    const o = joueur();
    const supprime = Comptes.supprimer(o.etat, o.compte, T0 + JOUR);
    const tot = Comptes.purger(supprime, T0 + 2 * JOUR, P);
    expect(Comptes.emailDuCompte(tot, o.compte)).toBe('alice@exemple.fr');
  });

  it('un compte supprimé ne reçoit plus de lien de connexion', () => {
    const o = joueur();
    const supprime = Comptes.supprimer(o.etat, o.compte, T0 + JOUR);
    expect(Comptes.demanderLien(supprime, 'alice@exemple.fr', T0 + 2 * JOUR, P).envois).toEqual([]);
  });
});

describe('rôles et administration [U-0015, U-0016, I-0056 M9]', () => {
  function avecAdmin() {
    const alice = joueur();
    const admin = joueur('admin@exemple.fr', 'Admin', alice.etat);
    const etat = Comptes.nommerAdministrateur(admin.etat, admin.compte);
    return { etat, alice: alice.compte, admin: admin.compte };
  }

  it('un nouveau compte est joueur ; il n\'y a que deux rôles', () => {
    const { etat, alice, admin } = avecAdmin();
    expect(Comptes.role(etat, alice)).toBe('joueur');
    expect(Comptes.role(etat, admin)).toBe('administrateur');
  });

  it('seul un administrateur suspend un compte', () => {
    const { etat, alice, admin } = avecAdmin();
    verifierRefus(() => Comptes.suspendre(etat, alice, admin, T0 + JOUR));
    expect(Comptes.ficheAdministrateur(Comptes.suspendre(etat, admin, alice, T0 + JOUR), admin, alice).suspendu).toBe(true);
  });

  it('suspendre puis réactiver, chaque action journalisée avec son auteur et sa date', () => {
    const { etat, alice, admin } = avecAdmin();
    const s = Comptes.suspendre(etat, admin, alice, T0 + JOUR);
    const r = Comptes.reactiver(s, admin, alice, T0 + 2 * JOUR);
    expect(Comptes.ficheAdministrateur(r, admin, alice).suspendu).toBe(false);
    const journal = Comptes.journalAdministrateur(r).map(({ auteur, compte, instant }) => ({ auteur, compte, instant }));
    expect(journal).toEqual([
      { auteur: admin, compte: alice, instant: T0 + JOUR },
      { auteur: admin, compte: alice, instant: T0 + 2 * JOUR },
    ]);
  });

  it('l\'administrateur ne voit jamais un lien de connexion ni un jeton de session', () => {
    const { etat, alice, admin } = avecAdmin();
    const r = Comptes.demanderLien(etat, 'alice@exemple.fr', T0 + 3 * HEURE, P);
    const fiche = JSON.stringify(Comptes.ficheAdministrateur(r.etat, admin, alice));
    expect(fiche).not.toContain(jetonDe(r.envois));
  });
});
