/** Choix d'une éclaircie, taxe foncière dans l'impôt forfaitaire, séchage à l'air (D-0403, R-114). */
import { describe, expect, it } from 'vitest';
import { Forets, Marche, Taxes } from './branchement';
import { euros, UN_AN } from './fixtures';

describe('Éclaircie au calendrier de coupes [D-0403 P1, P2]', () => {
  it('trois intensités : 10, 15 et 20 %', () => {
    expect([...Forets.intensitesDEclaircie()].sort()).toEqual([0.1, 0.15, 0.2]);
  });

  it('on choisit le type et l\'intensité ; une intensité hors des trois est refusée', () => {
    expect(Forets.eclaircieProgrammable('par_le_haut', 0.2)).toBe(true);
    expect(Forets.eclaircieProgrammable('systematique', 0.1)).toBe(true);
    expect(Forets.eclaircieProgrammable('mixte', 0.25)).toBe(false);
  });

  it('part du bois restant qui gagne une classe, selon le type (effet_qualite_eclaircie, D-0249)', () => {
    const table = { par_le_haut: 0.15, mixte: 0.1, par_le_bas: 0.05, systematique: 0 };
    expect(Forets.partQuiGagneUneClasse('par_le_haut', table)).toBe(0.15);
    expect(Forets.partQuiGagneUneClasse('par_le_bas', table)).toBe(0.05);
    expect(Forets.partQuiGagneUneClasse('systematique', table)).toBe(0);
  });

  it('les séries et le gestionnaire restent par le bas, à 15 %', () => {
    expect(Forets.eclaircieDesSeriesEtDuGestionnaire()).toEqual({ type: 'par_le_bas', intensite: 0.15 });
  });
});

describe('Taxe foncière, moitié de l\'impôt forfaitaire [D-0403 P3]', () => {
  const EXONERATIONS = { peuplier: 10, resineux: 30, feuillus: 50 };
  const p = { impotForfaitaireHaCentimes: euros(10), surfaceHa: 10, partTaxeFonciere: 0.5 };

  it('sans plantation : tout l\'impôt, 10 €/ha × 10 ha = 100 €', () => {
    expect(Taxes.impotForfaitaireDu(5 * UN_AN, null, EXONERATIONS, p)).toBe(euros(100));
  });

  it('résineux plantés il y a 5 ans : seule la moitié taxe foncière est exonérée → 50 €', () => {
    expect(Taxes.impotForfaitaireDu(5 * UN_AN, { jour: 0, groupe: 'resineux' }, EXONERATIONS, p)).toBe(euros(50));
  });

  it('après l\'exonération, tout l\'impôt revient', () => {
    expect(Taxes.impotForfaitaireDu(31 * UN_AN, { jour: 0, groupe: 'resineux' }, EXONERATIONS, p)).toBe(euros(100));
  });
});

describe('Séchage à l\'air [D-0403 P4]', () => {
  const table = { resineux_ete: 6, resineux_hiver: 16, feuillus_ete: 16, feuillus_hiver: 32 };

  it('la durée vient de duree_sechage_air_semaines, selon le groupe et la saison', () => {
    expect(Marche.dureeDuSechageALAir('resineux', 'ete', table, { cellulesLibres: 2, chaudiereEnMarche: true })).toBe(6);
    expect(Marche.dureeDuSechageALAir('feuillus', 'hiver', table, { cellulesLibres: 2, chaudiereEnMarche: true })).toBe(32);
  });

  it('elle n\'attend ni les cellules ni la chaudière', () => {
    expect(Marche.dureeDuSechageALAir('resineux', 'hiver', table, { cellulesLibres: 0, chaudiereEnMarche: false })).toBe(16);
  });
});
