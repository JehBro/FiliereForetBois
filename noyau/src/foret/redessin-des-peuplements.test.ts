// Tests du développeur : réunir deux peuplements, en détacher une part (D-0361 P5, D-0384 P1).

import { describe, expect, it } from 'vitest';
import type { UniteForestiere } from './module-croissance';
import { detacherLePeuplement, peuventSeReunir, reunirLesPeuplements } from './redessin-des-peuplements';

const foret = (surfaceM2: number, ageAns: number, volumes: number[], essence: string, enPlus: Partial<UniteForestiere> = {}): UniteForestiere => ({
  id: essence, type: '4', surfaceM2, essences: [{ essence, dixMilliemes: 10_000 }], boisMort: { surPied: 0, auSol: 400 }, mortaliteDeLAnnee: 0,
  peuplement: { traitement: 'regulier', ageJours: ageAns * 365, volumeParClasse: volumes, productionTotale: 1000, fertilite: 1 }, ...enPlus,
} as UniteForestiere);
const volumeM3 = (u: UniteForestiere) => (u.peuplement.volumeParClasse.reduce((s, v) => s + v, 0) * u.surfaceM2) / 1e8;

describe('réunir deux peuplements', () => {
  const grande = foret(30_000, 20, [1_000_000, 0], 'douglas');
  const petite = foret(10_000, 60, [0, 3_000_000], 'epicea', { chablis: [{ cause: 'tempete', jour: 5, volumeParClasse: [0, 400_000] }] as unknown as UniteForestiere['chablis'], repriseLe: 500 });
  const reunie = reunirLesPeuplements(grande, petite, 100);

  it('les volumes s\'additionnent, l\'âge se moyenne selon la surface', () => {
    expect(volumeM3(reunie)).toBe(volumeM3(grande) + volumeM3(petite));
    expect([reunie.surfaceM2, reunie.peuplement]).toMatchObject([40_000, { ageJours: 30 * 365, volumeParClasse: [750_000, 750_000] }]);
  });

  it('les essences comptent pour leur part du volume', () => {
    expect([...reunie.essences].sort((a, b) => a.essence.localeCompare(b.essence))).toEqual([{ essence: 'douglas', dixMilliemes: 5000 }, { essence: 'epicea', dixMilliemes: 5000 }]);
  });

  it('le bois au sol s\'étale, l\'attente de la reprise se partage', () => {
    expect([reunie.chablis![0].volumeParClasse, reunie.repriseLe]).toEqual([[0, 100_000], 200]);
  });

  it('pas entre deux types, ni entre deux traitements', () => {
    expect([peuventSeReunir(grande, petite), peuventSeReunir(grande, { ...petite, type: '5' }), peuventSeReunir(grande, { ...petite, conversion: 'irregulier' as UniteForestiere['conversion'] })]).toEqual([true, false, false]);
  });

  it('les coupes rases suivent la forêt où elle va (D-0387 P4)', () => {
    const coupee = { ...petite, coupesRases: [{ le: 50, par: 'joueur', surfaceM2: 10_000 }] };
    expect(reunirLesPeuplements(grande, coupee, 100).coupesRases).toEqual(coupee.coupesRases);
    const { reste, detachee } = detacherLePeuplement(coupee, 4000, 7);
    expect([reste.coupesRases![0].surfaceM2, detachee.coupesRases![0].surfaceM2]).toEqual([6000, 4000]);
    expect(reste.coupesRases![0].le).toBe(50);
  });

  it('une part détachée garde l\'état à l\'hectare', () => {
    const { reste, detachee } = detacherLePeuplement(petite, 4000, 7);
    expect([reste.surfaceM2, detachee.surfaceM2, detachee.peuplement, detachee.id]).toEqual([6000, 4000, petite.peuplement, 'epicea:7']);
  });
});
