/**
 * Taxes et contributions (D-0162, R08-12 bis ; métrique M08-5).
 * Les taux de test reprennent les taux 2026 de S-0197 (CVO) et de S-0202 (impôt sur les sociétés) ;
 * l'arrondi suit D-0204 : au centime le plus proche, la moitié vers le haut.
 */
import { describe, expect, it } from 'vitest';
import { Taxes } from './branchement';
import { euros, UN_AN } from './fixtures';

const TAUX_CVO_PROPRIETAIRE = { sur_pied: 0.005, bord_de_route: 0.0033, rendu_usine: 0.0025, energie: 0.0015 };
const IS = { tauxReduit: 0.15, plafondTauxReduitCentimes: euros(42_500), tauxNormal: 0.25 };
const EXONERATIONS = { peuplier: 10, resineux: 30, feuillus: 50 };

describe('contribution interprofessionnelle du propriétaire [D-0162]', () => {
  it('le taux dépend du stade de la vente', () => {
    expect(Taxes.cvoProprietaire(euros(10_000), 'sur_pied', TAUX_CVO_PROPRIETAIRE)).toBe(euros(50));
    expect(Taxes.cvoProprietaire(euros(10_000), 'bord_de_route', TAUX_CVO_PROPRIETAIRE)).toBe(euros(33));
    expect(Taxes.cvoProprietaire(euros(10_000), 'rendu_usine', TAUX_CVO_PROPRIETAIRE)).toBe(euros(25));
    expect(Taxes.cvoProprietaire(euros(10_000), 'energie', TAUX_CVO_PROPRIETAIRE)).toBe(euros(15));
  });

  it('est en centimes entiers [D-0136]', () => {
    expect(Number.isInteger(Taxes.cvoProprietaire(euros(10_000), 'bord_de_route', TAUX_CVO_PROPRIETAIRE))).toBe(true);
  });

  it('arrondit au centime le plus proche [D-0204]', () => {
    // 1 234,56 € × 0,33 % = 4,074048 € → 4,07 €
    expect(Taxes.cvoProprietaire(123_456, 'bord_de_route', TAUX_CVO_PROPRIETAIRE)).toBe(407);
  });

  it('une moitié de centime s\'arrondit vers le haut [D-0204]', () => {
    // 3,00 € × 0,50 % = 1,5 centime → 2 centimes
    expect(Taxes.cvoProprietaire(300, 'sur_pied', TAUX_CVO_PROPRIETAIRE)).toBe(2);
  });
});

describe('impôt sur les sociétés [D-0162]', () => {
  it('une PME paie le taux réduit jusqu\'au plafond, le taux normal au-delà', () => {
    // 42 500 × 0,15 + 57 500 × 0,25 = 6 375 + 14 375
    expect(Taxes.impotSocietes(euros(100_000), true, IS)).toBe(euros(20_750));
  });

  it('une entreprise qui n\'est pas une PME paie le taux normal sur tout le bénéfice', () => {
    expect(Taxes.impotSocietes(euros(100_000), false, IS)).toBe(euros(25_000));
  });

  it('sous le plafond, une PME ne paie que le taux réduit', () => {
    expect(Taxes.impotSocietes(euros(20_000), true, IS)).toBe(euros(3_000));
  });

  it('arrondit au centime le plus proche [D-0204]', () => {
    // 1 000,01 € × 15 % = 150,0015 € → 150,00 €
    expect(Taxes.impotSocietes(100_001, true, IS)).toBe(15_000);
  });

  it('pas d\'impôt sur une perte', () => {
    expect(Taxes.impotSocietes(-euros(5_000), true, IS)).toBe(0);
  });
});

describe('taxe foncière exonérée après plantation [D-0162]', () => {
  const montant = euros(120);
  const resineuxPlantes = { jour: 0, groupe: 'resineux' as const };

  it('exonérée pendant la durée propre au groupe planté', () => {
    expect(Taxes.taxeFonciereDue(29 * UN_AN, resineuxPlantes, EXONERATIONS, montant)).toBe(0);
  });

  it('due une fois l\'exonération finie', () => {
    expect(Taxes.taxeFonciereDue(31 * UN_AN, resineuxPlantes, EXONERATIONS, montant)).toBe(montant);
  });

  it('la durée dépend du groupe : peuplier 10 ans, feuillus 50 ans', () => {
    expect(Taxes.taxeFonciereDue(11 * UN_AN, { jour: 0, groupe: 'peuplier' }, EXONERATIONS, montant)).toBe(montant);
    expect(Taxes.taxeFonciereDue(40 * UN_AN, { jour: 0, groupe: 'feuillus' }, EXONERATIONS, montant)).toBe(0);
  });

  it('sans plantation, la taxe est due', () => {
    expect(Taxes.taxeFonciereDue(5 * UN_AN, null, EXONERATIONS, montant)).toBe(montant);
  });
});
