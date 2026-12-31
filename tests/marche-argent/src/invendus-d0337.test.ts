/** Invendus, ventes aberrantes, valeur nette (D-0337). Paramètres 2026-12-28.5. */
import { describe, expect, it } from 'vitest';
import { Economie, Marche } from './branchement';

describe('Vente aberrante [D-0337 P3]', () => {
  it('jugée par rapport à la médiane des autres ventes du mois', () => {
    expect(Marche.venteAberrante(50_000, [{ prix: 21_000, volumeM3: 100 }, { prix: 22_000, volumeM3: 100 }], 18_000, 0.5)).toBe(true);
    expect(Marche.venteAberrante(21_000, [{ prix: 22_000, volumeM3: 100 }, { prix: 50_000, volumeM3: 100 }], 18_000, 0.5)).toBe(false);
  });

  it('loin de l’indice précédent mais proche des autres ventes : elle compte', () => {
    expect(Marche.venteAberrante(30_000, [{ prix: 31_000, volumeM3: 100 }, { prix: 32_000, volumeM3: 100 }], 18_000, 0.5)).toBe(false);
  });

  it('la vente jugée n’entre pas dans la médiane : 210 € et 500 € s’écartent l’une l’autre [précision]', () => {
    expect(Marche.venteAberrante(21_000, [{ prix: 50_000, volumeM3: 100 }], 18_000, 0.5)).toBe(true);
    expect(Marche.venteAberrante(50_000, [{ prix: 21_000, volumeM3: 100 }], 18_000, 0.5)).toBe(true);
  });

  it('médiane pondérée par les m³ : 500 € sur 1 000 m³ face à deux petites ventes à 210 et 220 € n’est pas aberrante [D-0374 P3]', () => {
    const autres = [{ prix: 21_000, volumeM3: 10 }, { prix: 22_000, volumeM3: 10 }, { prix: 50_000, volumeM3: 1_000 }];
    expect(Marche.venteAberrante(49_000, autres, 18_000, 0.5)).toBe(false);
    expect(Marche.venteAberrante(21_500, autres, 18_000, 0.5)).toBe(true);
  });

  it('seule ce mois-là : comparée à l’indice précédent', () => {
    expect(Marche.venteAberrante(30_000, [], 18_000, 0.5)).toBe(true);
    expect(Marche.venteAberrante(25_000, [], 18_000, 0.5)).toBe(false);
  });
});

describe('Bois menacé jamais retiré [D-0337 P2]', () => {
  it('un lot de bois menacé revient à chaque séance', () => {
    expect(Marche.lotRetire(3, true)).toBe(false);
    expect(Marche.lotRetire(10, true)).toBe(false);
  });
});

describe('Valeur nette : couper est un coût, seule la vente est un gain [D-0337 P6]', () => {
  it('bois coupé invendu = le plus bas entre son coût et ce qu’il peut rapporter', () => {
    expect(Economie.valeurDuBoisCoupeInvendu(100_000, 140_000)).toBe(100_000);
    expect(Economie.valeurDuBoisCoupeInvendu(100_000, 60_000)).toBe(60_000);
  });
});

describe('Valeur du bois menacé et prix du dehors [D-0374 P2]', () => {
  it('le prix du dehors sert quand il est plus bas que le prix affiché', () => {
    expect(Marche.prixPourLaValeurDuBoisMenace(3_000, 1_040)).toBe(1_040);
    expect(Marche.prixPourLaValeurDuBoisMenace(3_000, 3_500)).toBe(3_000);
  });
});
