/** Formes du bassin et eau (D-0296). Paramètres 2026-12-23.29. */
import { describe, expect, it } from 'vitest';
import { FormesDuBassin } from './branchement';

describe('Îlots de forêt [D-0296 P1]', () => {
  it('de 7 à 60 ha', () => {
    for (const t of [0, 0.01, 0.25, 0.5, 0.75, 0.99, 0.999999]) {
      const s = FormesDuBassin.tirerSurfaceDIlot(t);
      expect(s).toBeGreaterThanOrEqual(7);
      expect(s).toBeLessThanOrEqual(60);
    }
  });

  it('médiane autour de 23 ha', () => {
    expect(FormesDuBassin.tirerSurfaceDIlot(0.5)).toBeCloseTo(23, 0);
  });

  it('la surface croît avec le tirage', () => {
    expect(FormesDuBassin.tirerSurfaceDIlot(0.2)).toBeLessThan(FormesDuBassin.tirerSurfaceDIlot(0.8));
  });
});

describe('Chemins [D-0296 P3]', () => {
  it('un chemin ne compte ni dans la desserte ni dans le débardage', () => {
    expect(FormesDuBassin.compteDansLaDesserte('chemin')).toBe(false);
    expect(FormesDuBassin.compteDansLeDebardage('chemin')).toBe(false);
    expect(FormesDuBassin.compteDansLaDesserte('route')).toBe(true);
    expect(FormesDuBassin.compteDansLaDesserte('piste')).toBe(true);
  });
});

describe('Cours d’eau et plans d’eau [D-0296 P4, P5]', () => {
  it('densité du réseau en km par km² : 76 km sur 100 km² font 0,76', () => {
    expect(FormesDuBassin.densiteDeCoursDEau(76, 100)).toBeCloseTo(0.76, 12);
  });

  it('densité acceptée à ± 20 % de 0,76, soit de 0,608 à 0,912 km/km² (complément de D-0296)', () => {
    expect(FormesDuBassin.densiteAcceptee(0.61, 0.76, 0.2)).toBe(true);
    expect(FormesDuBassin.densiteAcceptee(0.91, 0.76, 0.2)).toBe(true);
    expect(FormesDuBassin.densiteAcceptee(0.6, 0.76, 0.2)).toBe(false);
    expect(FormesDuBassin.densiteAcceptee(0.92, 0.76, 0.2)).toBe(false);
  });

  it('un cours d’eau limite les parcelles', () => {
    expect(FormesDuBassin.parcelleValide({ traverseUnCoursDEau: true })).toBe(false);
    expect(FormesDuBassin.parcelleValide({ traverseUnCoursDEau: false })).toBe(true);
  });

  it('il se franchit seulement aux ponts des routes et des pistes', () => {
    expect(FormesDuBassin.franchissable('route', true)).toBe(true);
    expect(FormesDuBassin.franchissable('piste', true)).toBe(true);
    expect(FormesDuBassin.franchissable('chemin', true)).toBe(false);
    expect(FormesDuBassin.franchissable('route', false)).toBe(false);
    expect(FormesDuBassin.franchissable(null, false)).toBe(false);
  });

  it('tout plan d’eau est raccordé au réseau de cours d’eau', () => {
    expect(FormesDuBassin.planDEauValide({ coursDEauRaccordes: 0 })).toBe(false);
    expect(FormesDuBassin.planDEauValide({ coursDEauRaccordes: 1 })).toBe(true);
  });

  it('aucune unité de forêt entièrement entourée d’eau', () => {
    expect(FormesDuBassin.uniteDeForetValide(['eau', 'eau', 'eau'])).toBe(false);
    expect(FormesDuBassin.uniteDeForetValide(['eau', 'foret', 'eau'])).toBe(true);
    expect(FormesDuBassin.uniteDeForetValide(['foret', 'agricole'])).toBe(true);
  });
});

describe('Limite de la forêt en altitude [D-0301 P3]', () => {
  it('pas de forêt au-dessus de 2 100 m en Auvergne-Rhône-Alpes, 2 200 m en Occitanie, 1 300 m dans le Grand Est', () => {
    expect(FormesDuBassin.foretPossible('auvergne_rhone_alpes', 2_100)).toBe(true);
    expect(FormesDuBassin.foretPossible('auvergne_rhone_alpes', 2_101)).toBe(false);
    expect(FormesDuBassin.foretPossible('occitanie', 2_200)).toBe(true);
    expect(FormesDuBassin.foretPossible('occitanie', 2_201)).toBe(false);
    expect(FormesDuBassin.foretPossible('grand_est', 1_300)).toBe(true);
    expect(FormesDuBassin.foretPossible('grand_est', 1_301)).toBe(false);
  });
});
