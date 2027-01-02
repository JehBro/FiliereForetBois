/** Séchage à l'air, exonération de taxe foncière, rotations (D-0405, R-116 ; D-0406, R-117). */
import { describe, expect, it } from 'vitest';
import { Forets, Marche, Taxes } from './branchement';

describe('Séchage à l\'air [D-0405 P1]', () => {
  it('été d\'avril à septembre, hiver d\'octobre à mars', () => {
    expect(Marche.saisonDuSechageALAir(4)).toBe('ete');
    expect(Marche.saisonDuSechageALAir(9)).toBe('ete');
    expect(Marche.saisonDuSechageALAir(10)).toBe('hiver');
    expect(Marche.saisonDuSechageALAir(3)).toBe('hiver');
  });

  it('la consigne est désactivée au départ', () => {
    expect(Marche.sechageALAirActifAuDepart()).toBe(false);
  });

  it('séchoir plein, consigne active, stock libre : à l\'air', () => {
    expect(Marche.destinationDUnSciageASecher({ sechoirPlein: true, consigneAirActive: true, stockDeSciagesPlein: false })).toBe('air');
  });

  it('stock de sciages plein : le surplus part vert chez un sécheur', () => {
    expect(Marche.destinationDUnSciageASecher({ sechoirPlein: true, consigneAirActive: true, stockDeSciagesPlein: true })).toBe('secheur_du_dehors');
  });

  it('consigne désactivée : chez un sécheur ; séchoir libre : au séchoir', () => {
    expect(Marche.destinationDUnSciageASecher({ sechoirPlein: true, consigneAirActive: false, stockDeSciagesPlein: false })).toBe('secheur_du_dehors');
    expect(Marche.destinationDUnSciageASecher({ sechoirPlein: false, consigneAirActive: true, stockDeSciagesPlein: false })).toBe('sechoir');
  });
});

describe('Exonération de taxe foncière [D-0405 P2, P3]', () => {
  const EXO = { peuplier: 10, resineux: 30, feuillus: 50 };
  const IRR = { part: 0.25, duree_ans: 15 };

  it('elle suit l\'âge du peuplement : résineux de 12 ans exonérés, de 40 ans non', () => {
    const jeune = { traitement: 'futaie_reguliere' as const, essences: [{ groupe: 'resineux' as const, partSurface: 1, ageAns: 12 }] };
    const vieux = { traitement: 'futaie_reguliere' as const, essences: [{ groupe: 'resineux' as const, partSurface: 1, ageAns: 40 }] };
    expect(Taxes.partExonereeDeLaTaxeFonciere(jeune, EXO, IRR)).toBe(1);
    expect(Taxes.partExonereeDeLaTaxeFonciere(vieux, EXO, IRR)).toBe(0);
  });

  it('forêt mélangée : essence par essence (60 % de résineux de 40 ans, 40 % de feuillus de 40 ans → 0,4)', () => {
    const melange = {
      traitement: 'futaie_reguliere' as const,
      essences: [
        { groupe: 'resineux' as const, partSurface: 0.6, ageAns: 40 },
        { groupe: 'feuillus' as const, partSurface: 0.4, ageAns: 40 },
      ],
    };
    expect(Taxes.partExonereeDeLaTaxeFonciere(melange, EXO, IRR)).toBeCloseTo(0.4, 9);
  });

  it('le taillis n\'est pas exonéré', () => {
    expect(Taxes.partExonereeDeLaTaxeFonciere({ traitement: 'taillis' }, EXO, IRR)).toBe(0);
  });

  it('la futaie irrégulière est exonérée à 25 % pendant la période', () => {
    expect(Taxes.partExonereeDeLaTaxeFonciere({ traitement: 'futaie_irreguliere', anneesEnIrregulier: 3 }, EXO, IRR)).toBeCloseTo(0.25, 9);
  });

  it('la période de 15 ans se renouvelle d\'elle-même tant que la forêt reste en irrégulier [D-0406, précision]', () => {
    expect(Taxes.partExonereeDeLaTaxeFonciere({ traitement: 'futaie_irreguliere', anneesEnIrregulier: 15 }, EXO, IRR)).toBeCloseTo(0.25, 9);
    expect(Taxes.partExonereeDeLaTaxeFonciere({ traitement: 'futaie_irreguliere', anneesEnIrregulier: 40 }, EXO, IRR)).toBeCloseTo(0.25, 9);
  });
});

describe('Rotations [D-0405 P1, D-0406]', () => {
  it('une éclaircie prévue quitte le calendrier si la forêt est mûre', () => {
    expect(Forets.eclairciePrevueMaintenue(true)).toBe(false);
    expect(Forets.eclairciePrevueMaintenue(false)).toBe(true);
  });

  it('la rotation se compte depuis la dernière intervention, sinon depuis le premier jour', () => {
    expect(Forets.anneesDepuisLaDerniereIntervention(3_650, 1_825, 0, 365)).toBeCloseTo(5, 9);
    expect(Forets.anneesDepuisLaDerniereIntervention(3_650, null, 0, 365)).toBeCloseTo(10, 9);
  });

  it('futaie irrégulière : 10 ans et 25 % par défaut', () => {
    expect(Forets.reglageIrregulierParDefaut()).toEqual({ rotationAns: 10, partEnlevee: 0.25 });
  });

  it('rotation de 8 à 15 ans, part de 1 à 25 %', () => {
    expect(Forets.reglageIrregulierAdmis(8, 0.01)).toBe(true);
    expect(Forets.reglageIrregulierAdmis(15, 0.25)).toBe(true);
    expect(Forets.reglageIrregulierAdmis(7, 0.2)).toBe(false);
    expect(Forets.reglageIrregulierAdmis(10, 0.3)).toBe(false);
  });

  it('la rotation est un repère, pas une interdiction', () => {
    expect(Forets.coupeIrregulierePermise(3, 10)).toBe(true);
  });
});
