// Tests du développeur pour la sauvegarde, en plus des tests du registre (tests/socle).
import {
  recevoir, describe, expect, it } from 'vitest';
import { empreinte, etatInitial, type ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { changerDeVersion, jouer, restaurer, type Sauvegarde } from './partie';

const parametres = { version: 'p-1', valeurs: { intervalle_photo: 10 } };
const modules: ModuleDuNoyau[] = [
  {
    nom: 'cuve',
    rythme: 'jour',
    etatInitial: () => ({ niveau: 0 }),
    agir: (etat, contexte) => ({ niveau: (etat as { niveau: number }).niveau + contexte.tirerEntier(1, 3) }),
    appliquerCommande: () => ({ niveau: 0 }),
  },
];

function sauvegardeNeuve(): Sauvegarde {
  const etat = etatInitial(modules, 7, 0);
  return {
    photos: [{ jourDeJeu: 0, etat, empreinte: empreinte(etat), versionParametres: 'p-1', versionRegles: 'r-1' }],
    journalDesCommandes: [],
  };
}

describe('partie : refus', () => {
  it('écarte une commande datée d\'un jour déjà calculé, avec son motif (D-0228 S2)', () => {
    const sauvegarde = jouer(modules, sauvegardeNeuve(), [], 20, parametres);
    const enRetard = { id: 1, jourDeJeu: 5, type: 'vider', module: 'cuve' };
    expect(recevoir(sauvegarde, enRetard, false)).toMatchObject({ acceptee: false, motif: expect.stringMatching(/déjà calculé/) });
    expect(jouer(modules, sauvegarde, [enRetard], 30, parametres).journalDesCommandes).toEqual([]);
  });

  it('refuse un changement de version dans le passé', () => {
    const sauvegarde = jouer(modules, sauvegardeNeuve(), [], 20, parametres);
    const version = { versionRegles: 'r-2', parametres, modules };
    expect(() => changerDeVersion(modules, sauvegarde, 15, parametres, version)).toThrow(/déjà plus loin/);
  });

  it('refuse de restaurer avant la première photo', () => {
    const sauvegarde = jouer(modules, sauvegardeNeuve(), [], 20, parametres);
    expect(() => restaurer(modules, { ...sauvegarde, photos: sauvegarde.photos.slice(1) }, 5, parametres)).toThrow(/aucune photo/);
  });

  it('refuse un intervalle de photo nul', () => {
    const sansIntervalle = { version: 'p-1', valeurs: { intervalle_photo: 0 } };
    expect(() => jouer(modules, sauvegardeNeuve(), [], 20, sansIntervalle)).toThrow(/intervalle_photo/);
  });
});

describe('partie : photos', () => {
  it('jouer jusqu\'à la date déjà atteinte n\'ajoute aucune photo', () => {
    const sauvegarde = jouer(modules, sauvegardeNeuve(), [], 20, parametres);
    expect(jouer(modules, sauvegarde, [], 20, parametres).photos).toHaveLength(sauvegarde.photos.length);
  });

  it('une sauvegarde survit à un passage en JSON', () => {
    const sauvegarde = jouer(modules, sauvegardeNeuve(), [], 25, parametres);
    const rechargee = JSON.parse(JSON.stringify(sauvegarde)) as Sauvegarde;
    expect(empreinte(restaurer(modules, rechargee, 25, parametres))).toBe(empreinte(restaurer(modules, sauvegarde, 25, parametres)));
  });
});
