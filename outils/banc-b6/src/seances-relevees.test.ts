import { describe, expect, it } from 'vitest';
import { resumerLesSeances, type LotReleve } from './seances-relevees';

const lot = (valeurs: Partial<LotReleve>): LotReleve => ({ essence: 'epicea', volumeM3: 100, premiereFois: true, vendu: false, offres: 0, partDeLaLimite: null, causes: null, ...valeurs });

describe('le résumé des séances (D-0398 P2)', () => {
  const resume = resumerLesSeances([{
    jour: 400,
    lots: [
      lot({ vendu: true, offres: 3, partDeLaLimite: 1.1 }),
      lot({ offres: 1, partDeLaLimite: 0.8 }),
      lot({ causes: { ne_le_scie_pas: 4, limite_nulle: 1 } }),
      lot({ essence: 'hetre', causes: { ne_le_scie_pas: 2, place_prise: 1 } }),
    ],
    scieries: [{ offres: 3, gagnees: 1, reserveM3: 400, gagneM3: 100 }, { offres: 1, gagnees: 0, reserveM3: 100, gagneM3: 0 }],
  }]);

  it('un lot sans offre compte pour la scierie la plus proche d’offrir', () => {
    expect(resume).toMatchObject({ lots: 4, vendus: 1, invendusAvecOffre: 1, invendusSansOffre: 2, derniereCause: { ne_le_scie_pas: 0, limite_nulle: 1, place_prise: 1 }, refus: { ne_le_scie_pas: 6, limite_nulle: 1, place_prise: 1 } });
  });

  it('l’écart à la limite du vendeur ne compte que les invendus', () => {
    expect(resume.parEssence.epicea).toMatchObject({ lots: 3, vendus: 1, sansOffre: 1 });
    expect(resume.parEssence.epicea.ecartMedian).toBeCloseTo(0.2);
    expect(resume.parEssence.hetre.ecartMedian).toBeNull();
  });

  it('ce que les scieries réservent, et ce qu’elles gagnent', () => {
    expect(resume).toMatchObject({ offresParLot: 2, partDesOffresGagnees: 0.25, partDuVolumeReserveGagnee: 0.2 });
  });
});
