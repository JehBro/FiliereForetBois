/**
 * Classes de diamètre, éclaircies, mortalité de fond, tiges.
 * D-0180 (I-0060 D1 à D4), D-0202 (types d'éclaircie, amende I-0060 D5), R03-07, R03-15 (D-0152 C3), D-0121.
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

describe('éclaircie : règles communes [D-0121, D-0202]', () => {
  it('ne change pas la production totale P', () => {
    const avant = parcelle();
    const { etat } = Croissance.eclaircir(avant, Grandeurs.depuisM3ParHa(40), 'par_le_bas');
    expect(etat.productionTotale).toBe(avant.productionTotale);
  });

  for (const mode of ['systematique', 'par_le_bas', 'par_le_haut', 'mixte'] as const) {
    it(`retire exactement le volume demandé quand il est disponible (${mode})`, () => {
      const { etat, preleveParClasse, avertissement } = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(20), mode, { partHautMixte: 0.5 });
      expect(avertissement).toBeUndefined();
      expect(preleveParClasse.map(m3).reduce((a, b) => a + b, 0)).toBeCloseTo(20, 2);
      expect(surPiedM3(etat)).toBeCloseTo(140, 2);
    });
  }
});

describe('éclaircie systématique [D-0202 E2]', () => {
  it('retire la même part dans toutes les classes', () => {
    const { etat } = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(40), 'systematique');
    classesM3(etat).forEach((apres, i) => expect(apres).toBeCloseTo(CLASSES_M3[i] * 0.75, 2));
  });
});

describe('éclaircie par le bas, type par défaut [D-0202 E3, E7]', () => {
  it('part de la plus petite classe', () => {
    const { etat } = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(40), 'par_le_bas');
    const apres = classesM3(etat);
    expect(apres[0]).toBeCloseTo(0, 2); // les 30 m³ de la classe 10 d'abord
    expect(apres[1]).toBeCloseTo(30, 2); // puis 10 m³ de la classe 20
  });

  it('ne prend rien au-dessus du diamètre moyen', () => {
    const avant = parcelle();
    const moyen = Croissance.classeDuDiametreMoyen(avant);
    const { etat } = Croissance.eclaircir(avant, Grandeurs.depuisM3ParHa(40), 'par_le_bas');
    for (let i = moyen + 1; i < CLASSES_M3.length; i++) expect(m3(etat.volumeParClasse[i])).toBeCloseTo(CLASSES_M3[i], 2);
  });

  it('avertit le joueur si le volume demandé dépasse l\'étage dominé, sans toucher à l\'étage dominant', () => {
    const avant = parcelle();
    const moyen = Croissance.classeDuDiametreMoyen(avant);
    const { etat, avertissement } = Croissance.eclaircir(avant, Grandeurs.depuisM3ParHa(150), 'par_le_bas');
    expect(avertissement).toBeTruthy();
    for (let i = moyen + 1; i < CLASSES_M3.length; i++) expect(m3(etat.volumeParClasse[i])).toBeCloseTo(CLASSES_M3[i], 2);
  });
});

describe('éclaircie par le haut [D-0202 E4]', () => {
  it('ne touche pas aux classes sous le diamètre moyen', () => {
    const avant = parcelle();
    const moyen = Croissance.classeDuDiametreMoyen(avant);
    const { etat } = Croissance.eclaircir(avant, Grandeurs.depuisM3ParHa(20), 'par_le_haut');
    for (let i = 0; i < moyen; i++) expect(m3(etat.volumeParClasse[i])).toBeCloseTo(CLASSES_M3[i], 2);
  });

  it('prélève dans les classes du diamètre moyen et au-dessus, en proportion de leur volume', () => {
    const avant = parcelle();
    const moyen = Croissance.classeDuDiametreMoyen(avant);
    const etageDominant = CLASSES_M3.slice(moyen).reduce((a, b) => a + b, 0);
    const { preleveParClasse } = Croissance.eclaircir(avant, Grandeurs.depuisM3ParHa(20), 'par_le_haut');
    for (let i = moyen; i < CLASSES_M3.length; i++) {
      expect(m3(preleveParClasse[i])).toBeCloseTo((20 * CLASSES_M3[i]) / etageDominant, 2);
    }
  });
});

describe('éclaircie mixte [D-0202 E5]', () => {
  it('prend part_haut_mixte du volume comme par le haut, et le reste comme par le bas', () => {
    const avant = parcelle();
    const moyen = Croissance.classeDuDiametreMoyen(avant);
    const etageDominant = CLASSES_M3.slice(moyen).reduce((a, b) => a + b, 0);
    const { preleveParClasse } = Croissance.eclaircir(avant, Grandeurs.depuisM3ParHa(20), 'mixte', { partHautMixte: 0.5 });
    // Au-dessus du diamètre moyen, seule la part « par le haut » (10 m³) prélève.
    for (let i = moyen + 1; i < CLASSES_M3.length; i++) {
      expect(m3(preleveParClasse[i])).toBeCloseTo((10 * CLASSES_M3[i]) / etageDominant, 2);
    }
    // La part « par le bas » (10 m³) part de la plus petite classe.
    expect(m3(preleveParClasse[0])).toBeCloseTo(10, 2);
  });

  it('avec part_haut_mixte = 1, elle revient à une éclaircie par le haut', () => {
    const haut = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(20), 'par_le_haut').preleveParClasse.map(m3);
    const mixte = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(20), 'mixte', { partHautMixte: 1 }).preleveParClasse.map(m3);
    mixte.forEach((v, i) => expect(v).toBeCloseTo(haut[i], 2));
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
