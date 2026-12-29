/** Sur-mesure, âge des sites, prix de départ, échanges avec l'extérieur (D-0320, D-0321). Paramètres 2026-12-24.49. */
import { describe, expect, it } from 'vitest';
import { Actifs, Economie, Marche } from './branchement';
import { euros } from './fixtures';

describe('Volume du sur-mesure [D-0320 P1]', () => {
  it('4 % de la production rapportée au bassin : 79 000 m³ → 3 160 m³', () => {
    expect(Marche.volumeSurMesureDuBassin(79_000, 0.04)).toBeCloseTo(3_160, 6);
  });
});

describe('Âge du site d’une scierie [D-0320 P8]', () => {
  it('grande : entre 5 et 30 ans', () => {
    expect(Actifs.ageDeDepartDuSite([[1, 5, 30]], 0.2, 0.4, 3)).toBeCloseTo(15, 9);
  });

  it('jamais plus jeune que sa ligne', () => {
    expect(Actifs.ageDeDepartDuSite([[1, 5, 30]], 0.2, 0, 12)).toBe(12);
  });
});

describe('Prix de départ d’une scierie [D-0320 P5]', () => {
  it('sans marges réelles, la valeur comptable seule', () => {
    expect(Actifs.prixDemandePourUneScierie(euros(300_000), [], 0, 5, 3, 0.5)).toBe(euros(300_000));
  });
});

describe('Prix du bois rond acheté à l’extérieur, en attendant la série [D-0321 P2, D-0339 P5 précision]', () => {
  it('prix de référence sur pied + abattage et débardage moyens du bassin + transport [D-0322 P2]', () => {
    expect(Marche.prixDAchatALExterieur(euros(70), euros(20), euros(15))).toBe(euros(105));
  });
});

describe('Bois rond acheté à l’extérieur [D-0321 P2] [EN ATTENTE Q-0334]', () => {

  it('suit le mélange d’essences et de qualités des lots du bassin [D-0322 P1]', () => {
    const lots = Marche.lotsAchetesDehors(1_000, { 'epicea_sapin/B': 0.6, 'epicea_sapin/C': 0.3, 'douglas/B': 0.1 });
    expect(lots['epicea_sapin/B']).toBeCloseTo(600, 9);
    expect(lots['epicea_sapin/C']).toBeCloseTo(300, 9);
    expect(lots['douglas/B']).toBeCloseTo(100, 9);
  });

  it('au plus la moitié de la capacité dans l’année', () => {
    expect(Marche.volumeAchetableALExterieur(10_000, 0, 0.5)).toBe(5_000);
    expect(Marche.volumeAchetableALExterieur(10_000, 4_000, 0.5)).toBe(1_000);
    expect(Marche.volumeAchetableALExterieur(10_000, 6_000, 0.5)).toBe(0);
  });
});

describe('Sciages vendus à l’extérieur [D-0321 P3] [EN ATTENTE Q-0334]', () => {
  it('prix de départ × 0,9', () => {
    expect(Marche.prixDeVenteDesSciagesALExterieur(euros(300), 0.9)).toBe(euros(270));
  });
});

describe('Grande ligne extérieure, acheteur de dernier recours [D-0321 P4, D-0360 P2]', () => {
  it('rachète un lot de résineux sciable resté sans offre au prix extérieur moins le transport', () => {
    expect(Marche.rachatParLaGrandeLigneExterieure({ resineux: true, sciable: true, invendu: true }, euros(70), euros(15))).toBe(euros(55));
  });

  it('de toutes essences : feuillus et lots mixtes compris [D-0360 P2]', () => {
    expect(Marche.rachatParLaGrandeLigneExterieure({ resineux: false, sciable: true, invendu: true }, euros(70), euros(15))).toBe(euros(55));
  });

  it('pas un lot sans bois d’œuvre [D-0363 P3]', () => {
    expect(Marche.rachatParLaGrandeLigneExterieure({ resineux: true, sciable: false, invendu: true }, euros(70), euros(15))).toBeNull();
  });

  it('pas un lot encore en vente', () => {
    expect(Marche.rachatParLaGrandeLigneExterieure({ resineux: true, sciable: true, invendu: false }, euros(70), euros(15))).toBeNull();
  });

  it('le propriétaire peut refuser une offre sous sa limite [D-0360 P2]', () => {
    expect(Marche.rachatAccepteParLeProprietaire(euros(55), euros(60))).toBe(false);
    expect(Marche.rachatAccepteParLeProprietaire(euros(55), euros(50))).toBe(true);
    expect(Marche.rachatAccepteParLeProprietaire(euros(55), euros(55))).toBe(true);
  });
});

describe('Grande ligne du joueur [D-0321 P5]', () => {
  it('possible s’il n’y en a pas déjà une dans le bassin', () => {
    expect(Economie.joueurPeutInstallerUneGrandeLigne(false)).toBe(true);
    expect(Economie.joueurPeutInstallerUneGrandeLigne(true)).toBe(false);
  });
});
