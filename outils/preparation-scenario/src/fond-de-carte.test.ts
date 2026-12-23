// Tests du développeur : le fond de carte montre tout le bassin, et rien de caché.
import { describe, expect, it } from 'vitest';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinEtSonDessin, parametresComplets } from './bassin-d-essai';
import { enPlages, fondDeCarte } from './fond-de-carte';

const P = parametresComplets(PARAMETRES_DU_JEU);
const { bassin, departs, pourLaPartie } = bassinEtSonDessin(PARAMETRES_DU_JEU, 'auvergne_rhone_alpes', 5_000);
const fond = fondDeCarte(bassin, departs, assemblerLaPartie(() => pourLaPartie, P).monde(), P);

describe('fond de carte', () => {
  it('les plages couvrent toute la grille', () => {
    expect(enPlages([0, 0, 3, 3, 3, 0])).toEqual([0, 2, 3, 3, 0, 1]);
    for (const plages of [fond.occupation, fond.unite, fond.massif]) {
      expect(plages.filter((_, i) => i % 2 === 1).reduce((s, n) => s + n, 0)).toBe(fond.largeur * fond.hauteur);
    }
  });

  it('presque toutes les parcelles ont au moins une cellule où cliquer', () => {
    const visibles = new Set(fond.unite.filter((v, i) => i % 2 === 0 && v !== 0));
    expect(visibles.size / fond.unites.length).toBeGreaterThan(0.99);
  });

  it('chaque parcelle a ses arbres, et la somme de leurs parts fait cent', () => {
    for (const u of fond.unites) {
      const total = Object.values(u.arbres).reduce((s, part) => s + part, 0);
      expect(Math.abs(total - 100)).toBeLessThanOrEqual(2);
      expect(u.tigesHa).toBeGreaterThan(0);
    }
  });

  it('ni volume, ni valeur, ni propriétaire ne partent vers le navigateur', () => {
    expect(Object.keys(fond.unites[0]).sort()).toEqual(['arbres', 'desserte', 'publique', 'stade', 'surfaceHa', 'taillis', 'tigesHa', 'type']);
  });
});
