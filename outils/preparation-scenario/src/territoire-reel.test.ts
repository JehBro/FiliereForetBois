// Les vraies Landes d'« Après Klaus » (U-0165, D-0196, D-0229). D-0219 G7 : un territoire réel ne
// passe pas le banc B5, seulement un contrôle de format.

import { describe, expect, it } from 'vitest';
import { defauts } from '../../../noyau/src/bassin/format';
import { avancer } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { DepartApresKlaus } from '../../../noyau/src/partie-assemblee/depart-du-scenario';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { VueApresKlaus } from '../../../noyau/src/partie-assemblee/suivi-apres-klaus';
import { sc1 } from '../../../noyau/src/scenarios/scenarios';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinReelEtSonDessin, parametresComplets } from './bassin-d-essai';
import { zonesDuBassin } from './generateur';

const PREMIER_OCTOBRE = 273;
const { bassin, pourLaPartie } = bassinReelEtSonDessin(PARAMETRES_DU_JEU, 'landes');
const { foncier, reseau } = bassin;
const { paquet } = pourLaPartie;

describe('le territoire réel des Landes', () => {
  it('s\'écrit au format commun, avec ses sources et leur millésime', () => {
    expect(defauts(paquet)).toEqual([]);
    expect(paquet.manifeste).toMatchObject({ origine: 'extraite', sources: expect.arrayContaining([{ couche: 'BD Forêt V2', millesime: 2018 }]) });
  });

  it('porte environ 100 000 ha de forêt, d\'un pays plat', () => {
    const foret = zonesDuBassin(bassin).filter((z) => z.sorte === 'foret');
    const surface = foret.reduce((s, z) => s + z.surfaceHa, 0);
    expect(surface).toBeGreaterThan(90_000);
    expect(surface).toBeLessThan(110_000);
    expect(foret.filter((z) => z.relief === 'plaine').reduce((s, z) => s + z.surfaceHa, 0) / surface).toBeGreaterThan(0.95);
  });

  it('garde les vraies parcelles entières, chacune dans une propriété et une unité', () => {
    const dansUneUnite = foncier.unites.flatMap((u) => u.parcelles);
    expect(dansUneUnite).toHaveLength(foncier.parcelles.length);
    expect(new Set(dansUneUnite).size).toBe(foncier.parcelles.length);
    for (const u of foncier.unites) expect(u.parcelles.every((pa) => foncier.parcelles[pa].propriete === u.propriete)).toBe(true);
  });

  it('partage la forêt privée entre petites et grandes propriétés, comme dans D-0080', () => {
    const cellules = (archetype: string) => foncier.proprietes.filter((pr) => pr.archetype === archetype).reduce((s, pr) => s + pr.cellules.length, 0);
    const parts = ['A1', 'A2', 'A3', 'A4'].map(cellules);
    const total = parts.reduce((s, x) => s + x, 0);
    const voulues = PARAMETRES_DU_JEU.valeurs.repartition_archetypes as Record<string, number>;
    parts.forEach((part, k) => expect(Math.abs(part / total - voulues[`A${k + 1}`])).toBeLessThan(0.03));
  });

  it('porte la part de forêt publique mesurée sur ce territoire, environ 10 % (D-0371 P5)', () => {
    const cellules = (publique: boolean) => foncier.proprietes.filter((pr) => (pr.archetype === null) === publique).reduce((s, pr) => s + pr.cellules.length, 0);
    expect(cellules(true) / (cellules(true) + cellules(false))).toBeCloseTo(0.099, 2);
  });

  it('relie par la route toutes ses places de dépôt et ses usines', () => {
    const voisins = new Map<string, string[]>();
    for (const { sorte, de, a } of reseau.troncons) {
      if (sorte === 'piste') continue;
      voisins.set(de, [...(voisins.get(de) ?? []), a]);
      voisins.set(a, [...(voisins.get(a) ?? []), de]);
    }
    const atteints = new Set([reseau.usines[0]]);
    for (const n of atteints) for (const v of voisins.get(n) ?? []) atteints.add(v);
    expect([...reseau.placesDeDepot, ...reseau.usines].filter((n) => !atteints.has(n))).toEqual([]);
  });

  it('porte « Après Klaus » jusqu\'au lendemain de la tempête : près de trois ans de récolte au sol', () => {
    const partie = assemblerLaPartie(() => pourLaPartie, parametresComplets(PARAMETRES_DU_JEU), () => [], sc1(150));
    const { tempete } = partie.monde().scenario as DepartApresKlaus;
    const { etat } = avancer(partie.modules(), partie.nouvellePartie(1, PREMIER_OCTOBRE), [], tempete.le + 1, partie.parametres);
    const vue = partie.vueDuScenario(etat) as VueApresKlaus;
    expect(vue.surfaceDuJoueurHa).toBeGreaterThan(130);
    expect(vue.tempete!.anneesDeRecolte).toBeGreaterThan(2);
    expect(vue.tempete!.anneesDeRecolte).toBeLessThan(4);
  }, 100_000);
});
