import { describe, expect, it } from 'vitest';
import * as comptes from './comptes';

const MINUTE = 60_000;
const JOUR = 86_400_000;
const P: comptes.ParametresComptes = {
  dureeValiditeLienMs: 15 * MINUTE,
  dureeSessionMs: 30 * JOUR,
  limiteLiensParHeure: 3,
  delaiEffacementMs: 30 * JOUR,
  versionConditions: 'v1',
};

function inscrit(email = 'jeanne@exemple.fr', pseudonyme = 'Jeanne') {
  const r = comptes.inscrire(comptes.etatVide(), email, pseudonyme, true, 0, P);
  return { ...comptes.utiliserLien(r.etat, r.envois[0].jeton, MINUTE, P), envois: r.envois };
}

describe('comptes : cas limites', () => {
  it('la limite de liens atteinte bloque les demandes pendant duree_blocage, puis elles reprennent (U-0017, D-0250)', () => {
    const avecBlocage = { ...P, dureeBlocageMs: 90 * MINUTE };
    let { etat } = inscrit();
    for (const t of [10, 11, 12]) etat = comptes.demanderLien(etat, 'jeanne@exemple.fr', t * MINUTE, avecBlocage).etat;
    // À 80 min, l'heure glissante n'a plus que 0 lien, mais le blocage court jusqu'à 12 + 90 = 102 min.
    expect(comptes.demanderLien(etat, 'jeanne@exemple.fr', 80 * MINUTE, avecBlocage).envois).toEqual([]);
    expect(comptes.demanderLien(etat, 'jeanne@exemple.fr', 80 * MINUTE, P).envois).toHaveLength(1);
    expect(comptes.demanderLien(etat, 'jeanne@exemple.fr', 103 * MINUTE, avecBlocage).envois).toHaveLength(1);
  });

  it('l\'adresse est rangée sans espaces ni majuscules, et une adresse mal formée est refusée', () => {
    const r = comptes.inscrire(comptes.etatVide(), ' Jeanne@Exemple.FR ', 'Jeanne', true, 0, P);
    expect(r.envois[0].a).toBe('jeanne@exemple.fr');
    expect(() => comptes.inscrire(comptes.etatVide(), 'pas-une-adresse', 'Jeanne', true, 0, P)).toThrow('adresse_invalide');
  });

  it('le pseudonyme est unique sans tenir compte des majuscules, et ne peut être vide', () => {
    const { etat } = inscrit();
    expect(() => comptes.inscrire(etat, 'autre@exemple.fr', 'JEANNE', true, 0, P)).toThrow('pseudonyme_pris');
    expect(() => comptes.inscrire(etat, 'autre@exemple.fr', '  ', true, 0, P)).toThrow('pseudonyme_invalide');
  });

  it('le pseudonyme se change, y compris de casse, mais pas pour celui d\'un autre (D-0074)', () => {
    const { etat, compte } = inscrit();
    const deux = comptes.inscrire(etat, 'paul@exemple.fr', 'Paul', true, 0, P).etat;
    expect(comptes.nomAffiche(comptes.changerDePseudonyme(deux, compte, ' JEANNE '), compte)).toBe('JEANNE');
    expect(() => comptes.changerDePseudonyme(deux, compte, 'paul')).toThrow('pseudonyme_pris');
    expect(() => comptes.changerDePseudonyme(deux, compte, ' ')).toThrow('pseudonyme_invalide');
  });

  it('un lien utilisé pile à son expiration passe encore', () => {
    const r = comptes.inscrire(comptes.etatVide(), 'jeanne@exemple.fr', 'Jeanne', true, 0, P);
    expect(() => comptes.utiliserLien(r.etat, r.envois[0].jeton, 15 * MINUTE, P)).not.toThrow();
  });

  it('un compte suspendu perd ses sessions et ne reçoit plus de lien', () => {
    const jeanne = inscrit();
    const inscription = comptes.inscrire(jeanne.etat, 'admin@exemple.fr', 'Admin', true, 0, P);
    const admin = comptes.utiliserLien(inscription.etat, inscription.envois[0].jeton, MINUTE, P);
    const etat = comptes.suspendre(comptes.nommerAdministrateur(admin.etat, admin.compte), admin.compte, jeanne.compte, JOUR);
    expect(comptes.compteDeLaSession(etat, jeanne.session, JOUR, P)).toBeNull();
    expect(comptes.demanderLien(etat, 'jeanne@exemple.fr', JOUR, P).envois).toEqual([]);
  });

  it('une adresse déjà prise par un autre compte ne peut pas être demandée', () => {
    const jeanne = inscrit();
    const r = comptes.inscrire(jeanne.etat, 'paul@exemple.fr', 'Paul', true, 0, P);
    expect(() => comptes.changerDAdresse(r.etat, jeanne.compte, 'paul@exemple.fr', MINUTE, P)).toThrow('adresse_prise');
  });

  it('après suppression, la même adresse peut ouvrir un nouveau compte', () => {
    const jeanne = inscrit();
    const etat = comptes.supprimer(jeanne.etat, jeanne.compte, JOUR);
    expect(() => comptes.inscrire(etat, 'jeanne@exemple.fr', 'Jeanne2', true, JOUR, P)).not.toThrow();
  });

  it('purger retire les liens et sessions échus', () => {
    const jeanne = inscrit();
    const purge = comptes.purger(jeanne.etat, 31 * JOUR, P);
    expect(Object.keys(purge.sessions)).toHaveLength(0);
  });

  it('un compte inconnu est signalé', () => {
    expect(() => comptes.role(comptes.etatVide(), 'compte-99')).toThrow('compte_inconnu');
  });
});

describe('groupes de joueurs [D-0209 R5]', () => {
  function avecAdmin() {
    const jeanne = inscrit();
    const inscription = comptes.inscrire(jeanne.etat, 'admin@exemple.fr', 'Admin', true, 0, P);
    const admin = comptes.utiliserLien(inscription.etat, inscription.envois[0].jeton, MINUTE, P);
    return { etat: comptes.nommerAdministrateur(admin.etat, admin.compte), jeanne: jeanne.compte, admin: admin.compte };
  }

  it('seul un administrateur range un joueur dans un groupe, et c\'est journalisé', () => {
    const { etat, jeanne, admin } = avecAdmin();
    expect(() => comptes.ajouterAuGroupe(etat, jeanne, jeanne, 'testeurs', 0)).toThrow('reserve_aux_administrateurs');
    const apres = comptes.ajouterAuGroupe(etat, admin, jeanne, 'testeurs', JOUR);
    expect(comptes.groupesDuCompte(apres, jeanne)).toEqual(['testeurs']);
    expect(comptes.journalAdministrateur(apres).at(-1)).toMatchObject({ action: 'ajouter_au_groupe', compte: jeanne, instant: JOUR });
  });

  it('ajouter deux fois ne change rien ; retirer enlève le groupe', () => {
    const { etat, jeanne, admin } = avecAdmin();
    const une = comptes.ajouterAuGroupe(etat, admin, jeanne, 'testeurs', JOUR);
    expect(comptes.ajouterAuGroupe(une, admin, jeanne, 'testeurs', JOUR)).toBe(une);
    expect(comptes.groupesDuCompte(comptes.retirerDuGroupe(une, admin, jeanne, 'testeurs', JOUR), jeanne)).toEqual([]);
  });

  it('un nom de groupe vide est refusé', () => {
    const { etat, jeanne, admin } = avecAdmin();
    expect(() => comptes.ajouterAuGroupe(etat, admin, jeanne, ' ', 0)).toThrow('groupe_invalide');
  });
});
