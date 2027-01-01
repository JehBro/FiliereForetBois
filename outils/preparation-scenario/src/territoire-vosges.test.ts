// Les vraies Vosges de « Scolytes dans l'Est », autour de Saulcy-sur-Meurthe (D-0379, U-0165). D-0219 G7 :
// un territoire réel ne passe pas le banc B5, seulement un contrôle de format.

import { describe, expect, it } from 'vitest';
import { defauts } from '../../../noyau/src/bassin/format';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinReelEtSonDessin } from './bassin-d-essai';
import { zonesDuBassin } from './generateur';

const { bassin, pourLaPartie } = bassinReelEtSonDessin(PARAMETRES_DU_JEU, 'vosges');

describe('le territoire réel des Vosges', () => {
  it('s\'écrit au format commun, dans la région Grand Est', () => {
    expect(defauts(pourLaPartie.paquet)).toEqual([]);
    expect(pourLaPartie.region).toBe('grand_est');
    expect(pourLaPartie.paquet.manifeste).toMatchObject({ origine: 'extraite', sources: expect.arrayContaining([{ couche: 'BD Forêt V2', millesime: expect.any(Number) }]) });
  });

  it('porte environ 100 000 ha de forêt, surtout de colline et de montagne', () => {
    const foret = zonesDuBassin(bassin).filter((z) => z.sorte === 'foret');
    const surface = foret.reduce((s, z) => s + z.surfaceHa, 0);
    expect(surface).toBeGreaterThan(90_000);
    expect(surface).toBeLessThan(110_000);
    expect(foret.filter((z) => z.relief !== 'plaine').reduce((s, z) => s + z.surfaceHa, 0) / surface).toBeGreaterThan(0.5);
  });

  it('porte la part de forêt publique mesurée sur ce territoire, environ 59 % (D-0371 P5)', () => {
    const cellules = (publique: boolean) => bassin.foncier.proprietes.filter((pr) => (pr.archetype === null) === publique).reduce((s, pr) => s + pr.cellules.length, 0);
    expect(cellules(true) / (cellules(true) + cellules(false))).toBeCloseTo(0.592, 2);
  });
});
