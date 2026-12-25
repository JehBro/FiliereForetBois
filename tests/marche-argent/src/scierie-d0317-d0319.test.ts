/** Importations, sur-mesure local, valeur et prix d'une scierie (D-0317, D-0319). Paramètres 2026-12-24.46. */
import { describe, expect, it } from 'vitest';
import { Actifs, Economie, Marche } from './branchement';
import { euros } from './fixtures';

describe('Importations de sciages [D-0317 P2 a] [EN ATTENTE Q-0334]', () => {
  it('au-delà de 1,3 × le prix de départ, la demande non servie est importée', () => {
    expect(Marche.sciagesImportes(euros(400), euros(300), 1.3, 2_000)).toBe(2_000);
    expect(Marche.sciagesImportes(euros(380), euros(300), 1.3, 2_000)).toBe(0);
  });

  it('les importations plafonnent le prix', () => {
    expect(Marche.prixAvecImportations(euros(450), euros(300), 1.3)).toBe(euros(390));
    expect(Marche.prixAvecImportations(euros(350), euros(300), 1.3)).toBe(euros(350));
  });
});

describe('Débouché sur mesure local [D-0319 P1]', () => {
  const primes = { petite_ruban: 2.5, moyenne: 1.6 };

  it('petite ruban × 2,5, moyenne × 1,6', () => {
    expect(Marche.prixSurMesure(euros(200), 'petite_ruban', primes)).toBe(euros(500));
    expect(Marche.prixSurMesure(euros(200), 'moyenne', primes)).toBe(euros(320));
  });

  it('fermé à la grande canter', () => {
    expect(Marche.prixSurMesure(euros(200), 'grande_canter', primes)).toBeNull();
  });

  it('dans la limite du volume du bassin', () => {
    expect(Marche.volumeSurMesureVendu(300, 120)).toBe(120);
    expect(Marche.volumeSurMesureVendu(80, 120)).toBe(80);
  });
});

describe('Valeur comptable complète d’une scierie [D-0317 P5]', () => {
  const parts = { lignes: 0.6, batiments_parc: 0.3, terrain: 0.1 };

  it('neuve : le prix neuf', () => {
    expect(Actifs.valeurComptableDUneScierie(euros(1_000_000), 0, 0, parts)).toBe(euros(1_000_000));
  });

  it('lignes de 5 ans, site de 15 ans : 300 000 + 150 000 + 100 000', () => {
    expect(Actifs.valeurComptableDUneScierie(euros(1_000_000), 5, 15, parts)).toBe(euros(550_000));
  });

  it('tout amorti : il reste le terrain', () => {
    expect(Actifs.valeurComptableDUneScierie(euros(1_000_000), 40, 40, parts)).toBe(euros(100_000));
  });
});

describe('Prix demandé par un bot vendeur [D-0317 P5, D-0326 P2]', () => {
  const marges = [euros(80_000), euros(100_000), euros(120_000)];

  it('à 3 années réelles, encore la valeur comptable [D-0326 P2]', () => {
    expect(Actifs.prixDemandePourUneScierie(euros(300_000), marges, 3, 5, 3, 0.5)).toBe(euros(300_000));
  });

  it('à 4 ans et demi, moitié valeur comptable, moitié valeur de rendement (moyenne 3 ans × 5) [D-0326 P2]', () => {
    expect(Actifs.prixDemandePourUneScierie(euros(300_000), marges, 4.5, 5, 3, 0.5)).toBe(euros(400_000));
  });

  it('dès 6 ans, la valeur de rendement seule, même plus basse [D-0326 P2]', () => {
    expect(Actifs.prixDemandePourUneScierie(euros(600_000), marges, 6, 5, 3, 0.5)).toBe(euros(500_000));
    expect(Actifs.prixDemandePourUneScierie(euros(600_000), marges, 9, 5, 3, 0.5)).toBe(euros(500_000));
  });

  it('jamais sous le prix de l’acheteur d’occasion : valeur comptable × (1 − décote) [D-0326 précision]', () => {
    const faibles = [euros(10_000), euros(20_000), euros(30_000)];
    expect(Actifs.prixDemandePourUneScierie(euros(600_000), faibles, 6, 5, 3, 0.5)).toBe(euros(300_000));
  });
});

describe('Enchères sur une scierie pour janvier [D-0317 P6]', () => {
  it('seul le joueur enchérit', () => {
    expect(Economie.peutEnchererSurUneScierie('joueur')).toBe(true);
    expect(Economie.peutEnchererSurUneScierie('bot')).toBe(false);
  });
});
