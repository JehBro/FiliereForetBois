/** Objectifs de rôle (D-0298). Indicatif (D-0185). */
import { describe, expect, it } from 'vitest';
import { Interface } from './branchement';

describe('Objectifs [D-0298]', () => {
  it('pas d’objectifs communs en janvier', () => {
    expect(Interface.objectifsCommuns()).toEqual([]);
  });

  it('après les quatre objectifs d’un rôle, le panneau propose un autre métier', () => {
    expect(Interface.proposeUnAutreMetier(4)).toBe(true);
    expect(Interface.proposeUnAutreMetier(3)).toBe(false);
  });

  it('semaine complète de voyages : au moins un voyage vendu chaque jour du lundi au vendredi, pour chaque camion', () => {
    expect(Interface.semaineCompleteDeVoyages([[1, 2, 1, 1, 3], [1, 1, 1, 1, 1]])).toBe(true);
    expect(Interface.semaineCompleteDeVoyages([[1, 2, 1, 1, 3], [1, 1, 0, 1, 1]])).toBe(false);
  });

  it('écouler un stock avant qu’il se dégrade : tout le lot vendu avant la perte d’une classe de qualité', () => {
    expect(Interface.stockEcouleAvantDegradation({ partVendue: 1, classePerdueAvantLaFinDeLaVente: false })).toBe(true);
    expect(Interface.stockEcouleAvantDegradation({ partVendue: 0.9, classePerdueAvantLaFinDeLaVente: false })).toBe(false);
    expect(Interface.stockEcouleAvantDegradation({ partVendue: 1, classePerdueAvantLaFinDeLaVente: true })).toBe(false);
  });
});
