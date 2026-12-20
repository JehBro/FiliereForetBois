/**
 * Classes de diamètre, éclaircies, mortalité de fond, tiges.
 * D-0180 (I-0060 D1 à D5), R03-07, R03-15 (D-0152 C3), D-0121.
 */
import { describe, expect, it } from 'vitest';
import { Croissance, Grandeurs } from './branchement';
import { m3, parcelleReguliere, surPiedM3, TRANCHES_DE_TEST } from './fixtures';

const CLASSES_M3 = [30, 40, 50, 30, 10, 0, 0]; // 160 m³/ha
const parcelle = () => parcelleReguliere({ ageAnnees: 60, m3ParClasse: CLASSES_M3, productionTotaleM3: 200 });

function prochesDe(attendu: number[]) {
  return attendu.map((v) => expect.closeTo(v, 9));
}

function classesM3(etat: { volumeParClasse: number[] }): number[] {
  return etat.volumeParClasse.map(m3);
}

describe('répartition de la croissance entre classes [I-0060 D3]', () => {
  it('à l\'âge de référence d\'une tranche, on prend ses parts', () => {
    expect(Croissance.repartitionA(50, TRANCHES_DE_TEST)).toEqual(prochesDe(TRANCHES_DE_TEST[1].parts));
  });

  // « interpolée entre les tranches » est décidé ; l'interpolation linéaire est [CONTRAT PROPOSÉ].
  it('entre deux tranches, on interpole', () => {
    const milieu = Croissance.repartitionA(40, TRANCHES_DE_TEST);
    TRANCHES_DE_TEST[0].parts.forEach((part, i) => {
      expect(milieu[i]).toBeCloseTo((part + TRANCHES_DE_TEST[1].parts[i]) / 2, 6);
    });
  });

  it('avant la première tranche ou après la dernière, on garde la tranche du bord [CONTRAT PROPOSÉ]', () => {
    expect(Croissance.repartitionA(5, TRANCHES_DE_TEST)).toEqual(prochesDe(TRANCHES_DE_TEST[0].parts));
    expect(Croissance.repartitionA(200, TRANCHES_DE_TEST)).toEqual(prochesDe(TRANCHES_DE_TEST[2].parts));
  });

  it('les parts somment toujours à 1', () => {
    for (const age of [0, 33, 47, 61, 90]) {
      const somme = Croissance.repartitionA(age, TRANCHES_DE_TEST).reduce((a, b) => a + b, 0);
      expect(somme).toBeCloseTo(1, 9);
    }
  });
});

describe('éclaircie [D-0121, I-0060 D5]', () => {
  it('ne change pas la production totale P', () => {
    const avant = parcelle();
    const { etat } = Croissance.eclaircir(avant, Grandeurs.depuisM3ParHa(40), 'par_le_bas');
    expect(etat.productionTotale).toBe(avant.productionTotale);
  });

  it('retire exactement le volume demandé, classe par classe', () => {
    const avant = parcelle();
    const { etat, preleveParClasse } = Croissance.eclaircir(avant, Grandeurs.depuisM3ParHa(40), 'selective');
    expect(preleveParClasse.map(m3).reduce((a, b) => a + b, 0)).toBeCloseTo(40, 2);
    expect(surPiedM3(etat)).toBeCloseTo(120, 2);
  });

  it('par le bas (défaut) : on part des plus petites classes', () => {
    const { etat } = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(40), 'par_le_bas');
    const apres = classesM3(etat);
    expect(apres[0]).toBeCloseTo(0, 2); // les 30 m³ de la classe 10 d'abord
    expect(apres[1]).toBeCloseTo(30, 2); // puis 10 m³ de la classe 20
    expect(apres.slice(2)).toEqual(CLASSES_M3.slice(2).map((v) => expect.closeTo(v, 2)));
  });

  it('par le haut : on ne touche pas à la plus petite classe', () => {
    const { etat } = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(40), 'par_le_haut');
    expect(classesM3(etat)[0]).toBeCloseTo(30, 2);
  });

  it('sélective : la même part est retirée dans toutes les classes', () => {
    const { etat } = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(40), 'selective');
    classesM3(etat).forEach((apres, i) => expect(apres).toBeCloseTo(CLASSES_M3[i] * 0.75, 2));
  });
});

describe('mortalité de fond annuelle [R03-15, D-0152 C3]', () => {
  it('retire le taux tiré du sur-pied, sans changer P', () => {
    const avant = parcelle();
    const { etat, mortalite } = Croissance.mortaliteDeFond(avant, 0.01);
    expect(m3(mortalite)).toBeCloseTo(1.6, 2);
    expect(surPiedM3(etat)).toBeCloseTo(158.4, 2);
    expect(etat.productionTotale).toBe(avant.productionTotale);
  });

  it('retire d\'abord dans les petites classes [I-0060 D4]', () => {
    const { etat } = Croissance.mortaliteDeFond(parcelle(), 0.01);
    expect(classesM3(etat)[0]).toBeCloseTo(30 - 1.6, 2);
    expect(classesM3(etat)[1]).toBeCloseTo(40, 2);
  });
});

describe('tiges par hectare [I-0060 D1]', () => {
  it('se déduisent du volume moyen d\'un arbre de chaque classe', () => {
    const volumeMoyenArbre = [0.05, 0.2, 0.5, 1, 2, 3, 4];
    const attendu = CLASSES_M3.reduce((somme, v, i) => somme + v / volumeMoyenArbre[i], 0);
    expect(Croissance.tigesParHa(parcelle(), volumeMoyenArbre)).toBeCloseTo(attendu, 1);
  });
});
