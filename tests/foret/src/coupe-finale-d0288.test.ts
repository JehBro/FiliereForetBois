/** Coupe finale et renouvellement (D-0288 P2, P3). Paramètres 2026-12-23.17. */
import { describe, expect, it } from 'vitest';
import { Croissance } from './branchement';

describe('Coupe finale au diamètre d’exploitabilité [D-0288 P2]', () => {
  it('diamètre moyen pondéré par le volume : 100 m³ en 40 et 300 m³ en 50 → 52,5 cm', () => {
    expect(Croissance.diametreMoyenPondere([{ borneBasseCm: 40, volumeM3: 100 }, { borneBasseCm: 50, volumeM3: 300 }])).toBeCloseTo(52.5, 9);
  });

  it('exploitable dès que le diamètre atteint celui de l’essence (chêne 55 cm), pas avant', () => {
    expect(Croissance.exploitable(55, 55)).toBe(true);
    expect(Croissance.exploitable(54.9, 55)).toBe(false);
  });

  it('un taillis se coupe à 30 ans', () => {
    expect(Croissance.taillisACouper(30, 30)).toBe(true);
    expect(Croissance.taillisACouper(29, 30)).toBe(false);
  });
});

describe('Renouvellement après la coupe finale [D-0288 P3]', () => {
  it('plantation payée pour les résineux et le peuplier, gratuite pour les feuillus', () => {
    expect(Croissance.coutDePlantationHa('pin_maritime')).toBe(2200);
    expect(Croissance.coutDePlantationHa('autres_resineux')).toBe(5000);
    expect(Croissance.coutDePlantationHa('peuplier')).toBe(5200);
    expect(Croissance.coutDePlantationHa('feuillus')).toBe(0);
  });
});
