/** Reconstitution après sinistre, report des déficits, amortissement des prestataires, dégagement, camion gagé (D-0331). Paramètres 2026-12-25.6. */
import { describe, expect, it } from 'vitest';
import { Economie, Etat, Gestion, Taxes } from './branchement';
import { euros } from './fixtures';

const report = { plafond_annuel_euros: 1_000_000, part_du_benefice_au_dela: 0.5 };

describe('Reconstitution après une tempête ou un feu [D-0331 P5]', () => {
  it('obligatoire, avec l’aide automatique, comme après une coupe finale', () => {
    const attendu = Etat.reconstitutionApres('coupe_finale');
    expect(Etat.reconstitutionApres('tempete')).toEqual(attendu);
    expect(Etat.reconstitutionApres('feu')).toEqual(attendu);
    expect(attendu).toEqual({ obligatoire: true, aideAutomatique: true });
  });
});

describe('Report des déficits [D-0331 P6]', () => {
  it('sous 1 M€ de bénéfice, tout le bénéfice peut être effacé', () => {
    expect(Taxes.deductionDesDeficits(euros(600_000), euros(2_000_000), report)).toEqual({
      deduction: euros(600_000),
      resteAReporter: euros(1_400_000),
    });
  });

  it('au-delà de 1 M€, seulement 50 % du bénéfice qui dépasse : 3 M€ → 2 M€ déduits', () => {
    expect(Taxes.deductionDesDeficits(euros(3_000_000), euros(5_000_000), report)).toEqual({
      deduction: euros(2_000_000),
      resteAReporter: euros(3_000_000),
    });
  });

  it('jamais plus que le déficit reporté', () => {
    expect(Taxes.deductionDesDeficits(euros(600_000), euros(100_000), report)).toEqual({ deduction: euros(100_000), resteAReporter: 0 });
  });

  it('une année en perte ne déduit rien', () => {
    expect(Taxes.deductionDesDeficits(euros(-50_000), euros(100_000), report)).toEqual({ deduction: 0, resteAReporter: euros(100_000) });
  });
});

describe('Amortissement du matériel d’un prestataire [D-0331 P6]', () => {
  it('valeur neuve ÷ durée, quel que soit l’âge', () => {
    expect(Taxes.amortissementDuMaterielDUnPrestataire(euros(350_000), 7, 1)).toBe(euros(50_000));
    expect(Taxes.amortissementDuMaterielDUnPrestataire(euros(350_000), 7, 12)).toBe(euros(50_000));
  });
});

describe('Dégagement après plantation [D-0331 P7]', () => {
  it('sans dégagement, 5 ans de retard ; avec, aucun', () => {
    expect(Gestion.retardDeRegeneration(false, 5)).toBe(5);
    expect(Gestion.retardDeRegeneration(true, 5)).toBe(0);
  });
});

describe('Revente d’un camion gagé [D-0331 P8]', () => {
  it('la vente rembourse d’abord le prêt', () => {
    expect(Economie.reventeDUnCamionGage(euros(60_000), euros(45_000))).toEqual({
      remboursementDuPret: euros(45_000),
      auVendeur: euros(15_000),
      pretEncoreDu: 0,
    });
  });

  it('vendu moins cher que le prêt, le reste du prêt reste dû [précision]', () => {
    expect(Economie.reventeDUnCamionGage(euros(30_000), euros(45_000))).toEqual({
      remboursementDuPret: euros(30_000),
      auVendeur: 0,
      pretEncoreDu: euros(15_000),
    });
  });
});
