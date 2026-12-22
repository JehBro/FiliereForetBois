// Tests du développeur pour l'économie, les taxes et les règles publiques.
import { describe, expect, it } from 'vitest';
import { appliquerTaux } from '../argent/argent';
import { dansLaFenetre } from '../economie/valeur';
import { controlerReconstitution } from './reglementation';
import { impotSocietes } from './taxes';

describe('arrondi au centime [D-0204]', () => {
  it('un montant négatif hors moitié s\'arrondit au plus proche', () => {
    expect(appliquerTaux(-149, 100)).toBe(-1);
    expect(appliquerTaux(-151, 100)).toBe(-2);
  });

  it('une moitié exacte sur un montant négatif est refusée (non tranchée)', () => {
    expect(() => appliquerTaux(-300, 50)).toThrow(/D-0204/);
  });
});

describe('fenêtre glissante', () => {
  it('une transaction pile au bord compte, une transaction future non [D-0207 M7]', () => {
    expect(dansLaFenetre(100, 190, 90)).toBe(true);
    expect(dansLaFenetre(101, 190, 90)).toBe(true);
    expect(dansLaFenetre(191, 190, 90)).toBe(false);
  });
});

describe('impôt sur les sociétés', () => {
  it('pile au plafond du taux réduit, rien au taux normal', () => {
    expect(impotSocietes(4_250_000, true, { tauxReduit: 0.15, plafondTauxReduitCentimes: 4_250_000, tauxNormal: 0.25 })).toBe(637_500);
  });
});

describe('reconstitution', () => {
  it('le lendemain de la fin du délai, l\'amende tombe si contrôle [D-0207 M8]', () => {
    const obligation = { surfaceHa: 1, jourCoupe: 0, reconstituee: false };
    const parametres = { delaiJours: 100, penaliteParHaCentimes: 7, probabiliteControle: 1 };
    expect(controlerReconstitution(obligation, 100, parametres, { uniforme: () => 0 }).amendeCentimes).toBe(0);
    expect(controlerReconstitution(obligation, 101, parametres, { uniforme: () => 0 }).amendeCentimes).toBe(7);
  });
});
