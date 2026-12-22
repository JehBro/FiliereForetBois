/**
 * Conversions entre unités de bois (R04-15, S-0163 ; métrique M04-5 : « identité avec les coefficients »).
 * Les définitions exactes de chaque coefficient sont [CONTRAT PROPOSÉ] : R04-15 dit seulement que
 * le passage se fait par essence avec le taux d'écorce, les m³ apparents par m³ et la masse volumique.
 */
import { describe, expect, it } from 'vitest';
import { Conversions } from './branchement';
import type { UniteDeBois } from './contrat';
import { COEFFICIENTS_CHENE, COEFFICIENTS_EPICEA } from './fixtures';

const UNITES: UniteDeBois[] = ['m3_sur_ecorce', 'm3_sous_ecorce', 'm3_apparent', 'tonne'];

describe('aller et retour sans perte [R04-15, M04-5]', () => {
  for (const de of UNITES) {
    for (const vers of UNITES) {
      it(`${de} → ${vers} → ${de} rend la quantité de départ`, () => {
        const aller = Conversions.convertir(37, de, vers, COEFFICIENTS_CHENE);
        expect(Conversions.convertir(aller, vers, de, COEFFICIENTS_CHENE)).toBeCloseTo(37, 6);
      });
    }
  }

  it('passer par une unité intermédiaire donne le même résultat que la conversion directe', () => {
    const direct = Conversions.convertir(50, 'm3_sous_ecorce', 'tonne', COEFFICIENTS_EPICEA);
    const parApparent = Conversions.convertir(
      Conversions.convertir(50, 'm3_sous_ecorce', 'm3_apparent', COEFFICIENTS_EPICEA),
      'm3_apparent',
      'tonne',
      COEFFICIENTS_EPICEA,
    );
    expect(parApparent).toBeCloseTo(direct, 6);
  });
});

describe('sens des coefficients [R04-15, CONTRAT PROPOSÉ]', () => {
  it('le volume sous écorce est le volume sur écorce moins la part d\'écorce', () => {
    expect(Conversions.convertir(100, 'm3_sur_ecorce', 'm3_sous_ecorce', COEFFICIENTS_CHENE)).toBeCloseTo(81, 6);
  });

  it('les tonnes sont le volume sur écorce fois la masse volumique', () => {
    expect(Conversions.convertir(10, 'm3_sur_ecorce', 'tonne', COEFFICIENTS_CHENE)).toBeCloseTo(11, 6);
  });

  it('les m³ apparents sont le volume sur écorce fois le coefficient d\'empilage', () => {
    expect(Conversions.convertir(10, 'm3_sur_ecorce', 'm3_apparent', COEFFICIENTS_CHENE)).toBeCloseTo(16, 6);
  });
});

describe('les coefficients sont ceux de l\'essence [R04-15]', () => {
  it('le même volume sur écorce donne moins de bois sous écorce en chêne (19 %) qu\'en épicéa (12 %)', () => {
    const chene = Conversions.convertir(100, 'm3_sur_ecorce', 'm3_sous_ecorce', COEFFICIENTS_CHENE);
    const epicea = Conversions.convertir(100, 'm3_sur_ecorce', 'm3_sous_ecorce', COEFFICIENTS_EPICEA);
    expect(chene).toBeLessThan(epicea);
  });
});
