/**
 * Paramètres et règles des finances (D-0246), avec les valeurs du fichier de paramètres du registre (version 2026-12-22.8).
 */
import { describe, expect, it } from 'vitest';
import { Actifs, Assurance, Economie, Etat } from './branchement';
import { euros } from './fixtures';

describe('assurance : prime selon le capital garanti [D-0246 P4, S-0206]', () => {
  it('incendie seul : 2,75, 4,06 et 7,98 €/ha par an pour 1 000, 2 000 et 5 000 €/ha garantis', () => {
    expect(Assurance.primeParHa('incendie', euros(1_000))).toBe(euros(2.75));
    expect(Assurance.primeParHa('incendie', euros(2_000))).toBe(euros(4.06));
    expect(Assurance.primeParHa('incendie', euros(5_000))).toBe(euros(7.98));
  });

  it('incendie, tempête et neige : 4,79, 8,13 et 18,17 €/ha par an', () => {
    expect(Assurance.primeParHa('incendie_tempete_neige', euros(1_000))).toBe(euros(4.79));
    expect(Assurance.primeParHa('incendie_tempete_neige', euros(2_000))).toBe(euros(8.13));
    expect(Assurance.primeParHa('incendie_tempete_neige', euros(5_000))).toBe(euros(18.17));
  });
});

describe('relance, saisie et taux [D-0246 P8]', () => {
  it('avec 200 000 € de crédit initial : seuil de 20 000 €, relance de 100 000 €, 3 relances au plus', () => {
    expect(Economie.parametresDeRelance(euros(200_000))).toEqual({ seuilRelanceCentimes: euros(20_000), nbRelancesMax: 3, montantCentimes: euros(100_000) });
  });

  it('on saisit les stocks, puis les camions, puis les machines, puis les dépôts, puis les lignes, puis les forêts [D-0326 P5, D-0333 P1]', () => {
    const actifs = [
      { id: 1, categorie: 'foret' as const },
      { id: 2, categorie: 'camion' as const },
      { id: 3, categorie: 'stock' as const },
      { id: 4, categorie: 'ligne_scierie' as const },
      { id: 5, categorie: 'machines' as const },
      { id: 6, categorie: 'depot' as const },
    ];
    expect(Economie.ordreDeSaisie(actifs)).toEqual([3, 2, 5, 6, 4, 1]);
  });

  it('le taux bouge de 0,25 point par an', () => {
    expect(Economie.tauxDeLAnneeSuivante(0.0384, 0.9)).toBeCloseTo(0.0409, 12);
    expect(Economie.tauxDeLAnneeSuivante(0.0384, 0.1)).toBeCloseTo(0.0359, 12);
  });

  it('il reste entre 1 et 8 %', () => {
    expect(Economie.tauxDeLAnneeSuivante(0.01, 0.1)).toBeCloseTo(0.01, 12);
    expect(Economie.tauxDeLAnneeSuivante(0.08, 0.9)).toBeCloseTo(0.08, 12);
  });
});

describe('entretien des actifs [D-0246 P7]', () => {
  it('camion 10 %, ligne de scierie 5 %, bâtiment 1 %, desserte 2 % du prix d’achat par an', () => {
    expect(Actifs.entretienAnnuel(euros(150_000), 'camion')).toBe(euros(15_000));
    expect(Actifs.entretienAnnuel(euros(2_000_000), 'ligne_scierie')).toBe(euros(100_000));
    expect(Actifs.entretienAnnuel(euros(500_000), 'batiment')).toBe(euros(5_000));
    expect(Actifs.entretienAnnuel(euros(50_000), 'desserte')).toBe(euros(1_000));
  });
});

describe('ornières et tassement [D-0246 P9]', () => {
  it('chance d’ornière : 0,3 sur sol engorgé en saison humide, 0,05 sinon', () => {
    expect(Etat.chanceDOrniere(true, true)).toBe(0.3);
    expect(Etat.chanceDOrniere(true, false)).toBe(0.05);
    expect(Etat.chanceDOrniere(false, true)).toBe(0.05);
  });

  it('la part orniérée pousse 10 % moins vite pendant 10 ans, puis normalement', () => {
    expect(Etat.facteurTassement(0)).toBeCloseTo(0.9, 12);
    expect(Etat.facteurTassement(9)).toBeCloseTo(0.9, 12);
    expect(Etat.facteurTassement(10)).toBe(1);
  });
});

describe('État : amendes, débroussaillement, plan simple de gestion [D-0248]', () => {
  it('coupe illicite : 20 000 €/ha jusqu’à 2 ha, puis 60 000 €/ha (P1)', () => {
    expect(Etat.amendeCoupeIllicite(1)).toBe(euros(20_000));
    expect(Etat.amendeCoupeIllicite(2)).toBe(euros(40_000));
    expect(Etat.amendeCoupeIllicite(3)).toBe(euros(100_000));
  });

  it('débroussaillement : 0,65 €/m² la première fois, 0,325 €/m² d’entretien (P5)', () => {
    expect(Etat.coutDebroussaillementM2(true)).toBe(65);
    expect(Etat.coutDebroussaillementM2(false)).toBe(33);
  });

  it('plan simple de gestion : 500 € + 20 €/ha, valable 15 ans (P6)', () => {
    expect(Etat.coutPSG(40)).toBe(euros(1_300));
    expect(Etat.dureePSGAnnees()).toBe(15);
  });
});
