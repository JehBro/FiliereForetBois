/**
 * Règles publiques.
 * D-0161 : une action illégale n'est jamais bloquée ; elle est précédée d'un avertissement qui cite la
 * règle et l'amende encourue, puis un contrôle peut suivre (`probabilite_controle`).
 * D-0169 : les règles de certification suivent le même principe (avertissement, liberté du joueur).
 * D-0082, D-0154, D-0198 : PSG obligatoire au-delà de `seuil_psg_ha` (20 ha par défaut), seuils par scénario.
 * D-0066, R09-01, D-0189 N3 : coupe rase de plus de `seuil_coupe_rase_reconstitution` (1 ha) dans un massif
 * de plus de 4 ha, sans régénération naturelle satisfaisante : reconstitution obligatoire en 5 ans ;
 * sinon amende L163-2 de 1 200 €/ha exploité (S-0233), et l'obligation demeure.
 * Métrique M09-6 : avertissement avant toute action illégale.
 */
import { describe, expect, it } from 'vitest';
import { Reglementation } from './branchement';
import type { CoupeEnvisagee, SeuilsDuScenario } from './contrat';
import { euros, tirageConstant, UN_AN } from './fixtures';

const SEUILS_LOIRE: SeuilsDuScenario = {
  seuilPsgHa: 20,
  seuilCoupeForteHa: 2,
  seuilCoupeRaseReconstitutionHa: 1,
  surfaceMassifMinReconstitutionHa: 4,
};

function coupe(modif: Partial<CoupeEnvisagee> = {}): CoupeEnvisagee {
  return {
    surfaceForetHa: 30,
    surfaceCoupeHa: 1,
    coupeRase: false,
    aUnPSG: true,
    prevueAuPSG: true,
    autorisee: false,
    ...modif,
  };
}

describe('jamais de refus : avertissement et risque [D-0161, M09-6]', () => {
  it('une coupe prévue au PSG est permise', () => {
    expect(Reglementation.verifierCoupe(coupe(), SEUILS_LOIRE).statut).toBe('permise');
  });

  it('une coupe sans PSG ni autorisation au-delà du seuil n\'est pas bloquée : elle est « avec risque »', () => {
    const v = Reglementation.verifierCoupe(coupe({ aUnPSG: false, prevueAuPSG: false }), SEUILS_LOIRE);
    expect(v.statut).toBe('avec_risque');
  });

  it('l\'avertissement cite la règle et l\'amende encourue', () => {
    const v = Reglementation.verifierCoupe(coupe({ aUnPSG: false, prevueAuPSG: false }), SEUILS_LOIRE);
    if (v.statut !== 'avec_risque') throw new Error('avertissement attendu');
    expect(v.regle.length).toBeGreaterThan(0);
    expect(v.amendeEncourueCentimes).toBeGreaterThan(0);
  });

  it('le bois menacé se vend sans autorisation, quelle que soit la surface, avec ou sans plan [D-0388 P1]', () => {
    const v = Reglementation.verifierCoupe(coupe({ aUnPSG: false, prevueAuPSG: false, surfaceCoupeHa: 15, boisMenace: true }), SEUILS_LOIRE);
    expect(v.statut).toBe('permise');
  });

  it('avec une autorisation, la même coupe est permise', () => {
    const v = Reglementation.verifierCoupe(coupe({ aUnPSG: false, prevueAuPSG: false, autorisee: true }), SEUILS_LOIRE);
    expect(v.statut).toBe('permise');
  });

  it('une coupe rase au-delà du plafond de la certification est « avec risque », pas refusée [D-0169]', () => {
    const v = Reglementation.verifierCoupe(
      coupe({ coupeRase: true, surfaceCoupeHa: 6, plafondCoupeRaseCertificationHa: 2 }),
      SEUILS_LOIRE,
    );
    expect(v.statut).toBe('avec_risque');
  });
});

describe('seuils fixés par le scénario [D-0164, D-0198]', () => {
  const foret22ha = coupe({ surfaceForetHa: 22, aUnPSG: false, prevueAuPSG: false });

  it('avec un seuil de PSG à 20 ha, une forêt de 22 ha sans PSG coupe sous risque', () => {
    expect(Reglementation.verifierCoupe(foret22ha, SEUILS_LOIRE).statut).toBe('avec_risque');
  });

  it('avec un seuil de PSG à 25 ha, la même coupe est permise', () => {
    expect(Reglementation.verifierCoupe(foret22ha, { ...SEUILS_LOIRE, seuilPsgHa: 25 }).statut).toBe('permise');
  });
});

describe('obligation de reconstituer après une coupe rase [D-0066, R09-01, D-0189 N3]', () => {
  const rase = { surfaceHa: 3, surfaceMassifHa: 10, regenerationNaturelleSatisfaisante: false };

  it('une coupe rase de 3 ha dans un massif de 10 ha, sans régénération, oblige à reconstituer', () => {
    expect(Reglementation.obligeDeReconstituer(rase, SEUILS_LOIRE)).toBe(true);
  });

  it('pas d\'obligation sous le seuil de surface coupée', () => {
    expect(Reglementation.obligeDeReconstituer({ ...rase, surfaceHa: 0.5 }, SEUILS_LOIRE)).toBe(false);
  });

  it('pas d\'obligation dans un massif de moins de 4 ha', () => {
    expect(Reglementation.obligeDeReconstituer({ ...rase, surfaceMassifHa: 3 }, SEUILS_LOIRE)).toBe(false);
  });

  it('pas d\'obligation si la régénération naturelle est satisfaisante', () => {
    expect(Reglementation.obligeDeReconstituer({ ...rase, regenerationNaturelleSatisfaisante: true }, SEUILS_LOIRE)).toBe(false);
  });

  it('le seuil se règle par scénario (département)', () => {
    expect(Reglementation.obligeDeReconstituer(rase, { ...SEUILS_LOIRE, seuilCoupeRaseReconstitutionHa: 4 })).toBe(false);
  });
});

describe('reconstitution non faite : amende et obligation qui demeure [R09-01, R09-13, D-0161]', () => {
  const obligation = { surfaceHa: 3, jourCoupe: 0, reconstituee: false };
  const parametres = (probabiliteControle: number) => ({
    delaiJours: 5 * UN_AN,
    penaliteParHaCentimes: euros(1_200),
    probabiliteControle,
  });
  const apresLeDelai = 5 * UN_AN + 30;

  it('contrôlée après le délai, une reconstitution non faite coûte 1 200 € par ha exploité', () => {
    const r = Reglementation.controlerReconstitution(obligation, apresLeDelai, parametres(1), tirageConstant(0.5));
    expect(r.amendeCentimes).toBe(euros(3_600));
  });

  it('l\'obligation demeure après l\'amende', () => {
    const r = Reglementation.controlerReconstitution(obligation, apresLeDelai, parametres(1), tirageConstant(0.5));
    expect(r.obligationDemeure).toBe(true);
  });

  it('sans contrôle, pas d\'amende, mais l\'obligation demeure', () => {
    const r = Reglementation.controlerReconstitution(obligation, apresLeDelai, parametres(0), tirageConstant(0.5));
    expect(r.amendeCentimes).toBe(0);
    expect(r.obligationDemeure).toBe(true);
  });

  it('le dernier jour du délai est encore dans les temps [D-0207 M8]', () => {
    const r = Reglementation.controlerReconstitution(obligation, 5 * UN_AN, parametres(1), tirageConstant(0.5));
    expect(r.amendeCentimes).toBe(0);
  });

  it('avant la fin du délai, aucune amende', () => {
    const r = Reglementation.controlerReconstitution(obligation, 4 * UN_AN, parametres(1), tirageConstant(0.5));
    expect(r.amendeCentimes).toBe(0);
  });

  it('une fois la reconstitution faite, plus d\'amende ni d\'obligation', () => {
    const r = Reglementation.controlerReconstitution(
      { ...obligation, reconstituee: true },
      apresLeDelai,
      parametres(1),
      tirageConstant(0.5),
    );
    expect(r.amendeCentimes).toBe(0);
    expect(r.obligationDemeure).toBe(false);
  });
});

describe('Seuil de coupe forte d’un seul tenant [D-0387 P4]', () => {
  const voisines: [number, number][] = [[1, 2], [2, 3]];
  const coupe = { foret: 1, surfaceHa: 1.5, date: '2028-03-14' };

  it('on additionne les coupes du même propriétaire dans une forêt voisine, faites dans les 12 mois', () => {
    expect(Reglementation.surfaceDUnSeulTenant(coupe, [{ foret: 2, surfaceHa: 1, date: '2027-09-01', finale: true }], voisines, 12)).toBeCloseTo(2.5, 9);
  });

  it('une forêt non voisine ne compte pas', () => {
    expect(Reglementation.surfaceDUnSeulTenant(coupe, [{ foret: 4, surfaceHa: 1, date: '2027-09-01', finale: true }], voisines, 12)).toBeCloseTo(1.5, 9);
  });

  it('une coupe précédente dans la même forêt compte', () => {
    expect(Reglementation.surfaceDUnSeulTenant(coupe, [{ foret: 1, surfaceHa: 0.8, date: '2028-01-10', finale: true }], voisines, 12)).toBeCloseTo(2.3, 9);
  });

  it('mois du calendrier : une coupe du 15 mars 2027 compte jusqu’au 14 mars 2028 compris, plus le 15 mars 2028 (précision)', () => {
    const avant = [{ foret: 2, surfaceHa: 1, date: '2027-03-15', finale: true }];
    expect(Reglementation.surfaceDUnSeulTenant(coupe, avant, voisines, 12)).toBeCloseTo(2.5, 9);
    expect(Reglementation.surfaceDUnSeulTenant({ ...coupe, date: '2028-03-15' }, avant, voisines, 12)).toBeCloseTo(1.5, 9);
  });

  it('de proche en proche : A, B et C comptent ensemble si B est coupée dans la fenêtre (précision)', () => {
    const avecB = [{ foret: 2, surfaceHa: 0.5, date: '2027-10-01', finale: true }, { foret: 3, surfaceHa: 1, date: '2027-11-01', finale: true }];
    expect(Reglementation.surfaceDUnSeulTenant(coupe, avecB, voisines, 12)).toBeCloseTo(3, 9);
  });

  it('sans coupe en B, A et C ne se touchent pas et comptent à part (précision)', () => {
    expect(Reglementation.surfaceDUnSeulTenant(coupe, [{ foret: 3, surfaceHa: 1, date: '2027-11-01', finale: true }], voisines, 12)).toBeCloseTo(1.5, 9);
  });

  it('seules les coupes finales s’additionnent ; une forêt revendue ne compte plus [D-0389]', () => {
    const voisines2: [number, number][] = [[1, 2]];
    const c = { foret: 1, surfaceHa: 1.5, date: '2028-03-14' };
    expect(Reglementation.surfaceDUnSeulTenant(c, [{ foret: 2, surfaceHa: 1, date: '2027-09-01', finale: false }], voisines2, 12)).toBeCloseTo(1.5, 9);
    expect(Reglementation.surfaceDUnSeulTenant(c, [{ foret: 2, surfaceHa: 1, date: '2027-09-01', finale: true, foretRevendue: true }], voisines2, 12)).toBeCloseTo(1.5, 9);
    expect(Reglementation.surfaceDUnSeulTenant(c, [{ foret: 2, surfaceHa: 1, date: '2027-09-01', finale: true }], voisines2, 12)).toBeCloseTo(2.5, 9);
  });
});
