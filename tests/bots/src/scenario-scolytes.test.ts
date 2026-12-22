/**
 * Fichier du scénario SC2 « Scolytes dans l'Est » (D-0216).
 * La forme du fichier est un [CONTRAT PROPOSÉ] ; les valeurs viennent de D-0216 P1 à P6.
 */
import { describe, expect, it } from 'vitest';
import { Scenarios } from './branchement';

const SC2 = () => Scenarios.sc2(100_000);

describe('Dates et prix (P1)', () => {
  it('du 1er avril 2018 au 31 mars 2021, année affichée 2018', () => {
    expect(SC2()).toMatchObject({
      ouverture: { annee: 2018, mois: 4, jour: 1 },
      fin: { annee: 2021, mois: 3, jour: 31 },
      anneeAfficheeDepart: 2018,
    });
  });

  it('l’épicéa sur pied démarre à 46 € le m³ ; les autres produits gardent leur rapport actuel', () => {
    expect(SC2()).toMatchObject({ essenceDeReference: 'epicea', prixDeReferenceM3: 4_600 });
    expect(Scenarios.prixDeDepart({ epicea: 6_000, sapin: 4_500 }, 'epicea', 4_600)).toEqual({ epicea: 4_600, sapin: 3_450 });
  });
});

describe('La scierie du joueur (P2)', () => {
  it('une ligne résineuse de `conso_scierie_sc2` m³ de grumes par an', () => {
    expect(SC2().scierie.consommationAnnuelleM3).toBe(100_000);
    expect(Scenarios.sc2(60_000).scierie.consommationAnnuelleM3).toBe(60_000);
  });

  it('parc de deux mois, moitié en contrats annuels, deux mois d’achats en trésorerie, trois mois de commandes fermes', () => {
    expect(SC2().scierie).toMatchObject({ parcEnMois: 2, partSousContratsAnnuels: 0.5, moisDAchatsEnTresorerie: 2, moisDeCommandesFermes: 3 });
  });

  it('ni forêt, ni dette', () => {
    expect(SC2().scierie).toMatchObject({ aUneForet: false, dette: 0 });
  });

  it('état de départ tiré de la consommation (120 000 m³ par an, grumes à 60 € le m³, rendement 0,5)', () => {
    const depart = Scenarios.departDeLaScierieSc2(Scenarios.sc2(120_000), 6_000, 0.5);
    expect(depart.stockM3).toBeCloseTo(20_000, 6); // deux mois
    expect(depart.volumeSousContratParAnM3).toBeCloseTo(60_000, 6); // la moitié
    expect(depart.tresorerie).toBe(120_000_000); // 20 000 m³ × 6 000 centimes
    expect(depart.commandesFermesSciagesM3).toBeCloseTo(15_000, 6); // 120 000 × 0,5 × 3/12
  });
});

describe('Le déclenchement et l’ampleur (P3, P4)', () => {
  it('l’été sec est imposé : déclenchement le 1er juillet 2018', () => {
    expect(SC2().declenchement).toEqual({ annee: 2018, mois: 7, jour: 1 });
  });

  it('part de l’épicéa sur pied tuée : 2 %, puis 7 %, puis 9 % par an', () => {
    expect(SC2().partTueeParAn).toEqual([0.02, 0.07, 0.09]);
  });

  it('les foyers s’étendent aux peuplements voisins', () => {
    expect(SC2().foyersQuiSEtendent).toBe(true);
  });

  it('le joueur ne connaît pas la date du déclenchement (P6)', () => {
    const fiche = JSON.stringify(Scenarios.ficheDOuvertureSc2(SC2()));
    expect(fiche).not.toMatch(/"declenchement"/);
    expect(fiche).not.toMatch(/"partTueeParAn"/);
  });
});

describe('L’aide au transport (P5)', () => {
  it('15 € le m³ pour sortir le bois scolyté du bassin, à partir de la 2e année', () => {
    expect(SC2().aideTransportHorsBassin).toEqual({ montantM3: 1_500, aPartirDeLAnnee: 2 });
  });
});
