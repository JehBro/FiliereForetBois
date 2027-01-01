// Les vraies Corbières de « Feu des Corbières », autour de Ribaute (D-0217, U-0165). D-0219 G7 : un
// territoire réel ne passe pas le banc B5, seulement un contrôle de format.

import { describe, expect, it } from 'vitest';
import { defauts } from '../../../noyau/src/bassin/format';
import { fichierDuScenario, mondeDuScenario, type DepartDesCorbieres } from '../../../noyau/src/partie-assemblee/depart-du-scenario';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinReelEtSonDessin, parametresComplets } from './bassin-d-essai';
import { zonesDuBassin } from './generateur';

const { bassin, pourLaPartie } = bassinReelEtSonDessin(PARAMETRES_DU_JEU, 'corbieres');

describe('le territoire réel des Corbières', () => {
  it('s\'écrit au format commun, dans la région Occitanie', () => {
    expect(defauts(pourLaPartie.paquet)).toEqual([]);
    expect(pourLaPartie.region).toBe('occitanie');
    expect(pourLaPartie.paquet.manifeste).toMatchObject({ origine: 'extraite', sources: expect.arrayContaining([{ couche: 'BD Forêt V2', millesime: expect.any(Number) }]) });
  });

  it('porte environ 100 000 ha de forêt', () => {
    const surface = zonesDuBassin(bassin).filter((z) => z.sorte === 'foret').reduce((s, z) => s + z.surfaceHa, 0);
    expect(surface).toBeGreaterThan(90_000);
    expect(surface).toBeLessThan(110_000);
  });

  it('porte la part de forêt publique mesurée sur ce territoire, environ 28 % (D-0371 P5)', () => {
    const cellules = (publique: boolean) => bassin.foncier.proprietes.filter((pr) => (pr.archetype === null) === publique).reduce((s, pr) => s + pr.cellules.length, 0);
    expect(cellules(true) / (cellules(true) + cellules(false))).toBeCloseTo(0.283, 2);
  });

  it('a sur le passage du feu de quoi donner au joueur environ 100 ha de pins et de chênes (D-0217 C2)', () => {
    const complets = parametresComplets(PARAMETRES_DU_JEU);
    // Le fichier ne donne pas encore ces deux surfaces (R-98).
    const p = { ...complets, valeurs: { ...complets.valeurs, surface_joueur_sc3: 100, surface_parcourue_feu_sc3: 16_000 } };
    const monde = mondeDuScenario(fichierDuScenario('corbieres', p)!, pourLaPartie, p);
    const { foretsDuJoueur, traversees } = monde.scenario as DepartDesCorbieres;
    const surfaceHa = (rangs: number[]) => rangs.reduce((s, rang) => s + monde.unites[rang].surfaceM2, 0) / 10_000;
    expect(surfaceHa(foretsDuJoueur.map(({ unite }) => unite)) / 100).toBeCloseTo(1, 1);
    expect(surfaceHa(traversees.map(({ unite }) => unite)) / 16_000).toBeCloseTo(1, 1);
  });
});
