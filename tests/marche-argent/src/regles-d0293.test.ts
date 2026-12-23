/** Trésorerie, indice des sciages, acheteurs d'industrie, coupes non exploitées, impôt (D-0293). Paramètres 2026-12-23.24. */
import { describe, expect, it } from 'vitest';
import { Economie, Marche, Taxes } from './branchement';

describe('Trésorerie réservée par une scierie [D-0293 P1]', () => {
  it('seules les échéances dues dans les 3 mois sont réservées', () => {
    const echeances = [
      { dueDansMois: 1, montant: 1_000_000 },
      { dueDansMois: 3, montant: 2_000_000 },
      { dueDansMois: 4, montant: 5_000_000 },
    ];
    expect(Economie.echeancesReservees(echeances, 3)).toBe(3_000_000);
  });

  it('les sciages déjà facturés comptent comme une rentrée', () => {
    expect(Economie.tresorerieDisponible(4_000_000, 1_500_000, 3_000_000)).toBe(2_500_000);
  });
});

describe('Indice des sciages [D-0293 P3]', () => {
  it('5 % de variation pour 10 % d’écart offre-demande', () => {
    expect(Marche.variationDeLIndiceDesSciages(0.04)).toBeCloseTo(0.02, 9);
    expect(Marche.variationDeLIndiceDesSciages(-0.04)).toBeCloseTo(-0.02, 9);
  });

  it('au plus 3 % par mois, dans un sens comme dans l’autre', () => {
    expect(Marche.variationDeLIndiceDesSciages(0.1)).toBeCloseTo(0.03, 9);
    expect(Marche.variationDeLIndiceDesSciages(-0.2)).toBeCloseTo(-0.03, 9);
  });

  it('cinq familles de sciages', () => {
    expect(Marche.familleDeSciage({ essence: 'epicea', groupe: 'resineux', choix: 2, enExterieur: false })).toBe('construction');
    expect(Marche.familleDeSciage({ essence: 'pin_maritime', groupe: 'resineux', choix: 3, enExterieur: false })).toBe('emballage');
    expect(Marche.familleDeSciage({ essence: 'peuplier', groupe: 'peuplier', choix: 1, enExterieur: false })).toBe('emballage');
    expect(Marche.familleDeSciage({ essence: 'chene', groupe: 'feuillus', choix: 1, enExterieur: false })).toBe('menuiserie');
    expect(Marche.familleDeSciage({ essence: 'douglas', groupe: 'resineux', choix: 1, enExterieur: true })).toBe('exterieur');
    expect(Marche.familleDeSciage({ essence: 'chataignier', groupe: 'feuillus', choix: 2, enExterieur: true })).toBe('exterieur');
    expect(Marche.familleDeSciage({ essence: 'hetre', groupe: 'feuillus', choix: 3, enExterieur: false })).toBe('divers');
  });
});

describe('Acheteurs d’industrie et d’énergie [D-0293 P4]', () => {
  it('prix maximum = indice courant × 1,1', () => {
    expect(Marche.prixMaxAcheteurIndustrie(4_000)).toBe(4_400);
  });
});

describe('Coupe vendue et non exploitée [D-0293 P7]', () => {
  it('18 mois pour exploiter, puis 6 mois de plus une seule fois, puis le bois revient au propriétaire', () => {
    expect(Marche.sortDUneCoupeNonExploitee(18)).toBe('dans_les_delais');
    expect(Marche.sortDUneCoupeNonExploitee(19)).toBe('prolongee_avec_penalite');
    expect(Marche.sortDUneCoupeNonExploitee(24)).toBe('prolongee_avec_penalite');
    expect(Marche.sortDUneCoupeNonExploitee(25)).toBe('rendue_au_proprietaire');
  });

  it('la prolongation coûte 10 % du prix de la coupe', () => {
    expect(Marche.penaliteDeProlongation(5_000_000)).toBe(500_000);
  });
});

describe('Bénéfice imposable [D-0293 P9]', () => {
  it('recettes − dépenses − amortissements ± variation des stocks', () => {
    expect(Taxes.beneficeImposable({ recettes: 10_000_000, depenses: 6_000_000, amortissements: 1_000_000, variationDesStocks: 500_000 })).toBe(3_500_000);
    expect(Taxes.beneficeImposable({ recettes: 10_000_000, depenses: 6_000_000, amortissements: 1_000_000, variationDesStocks: -500_000 })).toBe(2_500_000);
  });
});
