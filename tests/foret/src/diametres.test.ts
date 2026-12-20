/**
 * Classes de diamètre, éclaircies, mortalité de fond, tiges.
 * D-0180 (I-0060 D1 à D4), D-0202 et D-0203 (types d'éclaircie et rapport Ve/V, amendent I-0060 D5), R03-07, R03-15 (D-0152 C3), D-0121.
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

// Valeurs de test : les cibles reprennent les valeurs de départ de D-0203 F2.
const VOLUME_MOYEN_ARBRE = [0.05, 0.2, 0.5, 1, 2, 3, 4];
const CIBLES = { systematique: 1, par_le_bas: 0.6, mixte: 0.8, par_le_haut: 1.1 } as const;
const options = (mode: keyof typeof CIBLES) => ({ rapportCible: CIBLES[mode], volumeMoyenArbreM3: VOLUME_MOYEN_ARBRE });

/** Ve/V recalculé côté test à partir des classes, pour vérifier le rapport rendu. */
function rapportVeV(avantM3: number[], preleveM3: number[]): number {
  const tiges = (volumes: number[]) => volumes.reduce((somme, v, i) => somme + v / VOLUME_MOYEN_ARBRE[i], 0);
  const total = (volumes: number[]) => volumes.reduce((a, b) => a + b, 0);
  const volumeMoyenEnleve = total(preleveM3) / tiges(preleveM3);
  const volumeMoyenAvant = total(avantM3) / tiges(avantM3);
  return volumeMoyenEnleve / volumeMoyenAvant;
}

/** Part retirée dans chaque classe non vide. */
function partsRetirees(preleveM3: number[]): number[] {
  return CLASSES_M3.map((v, i) => (v > 0 ? preleveM3[i] / v : NaN)).filter((x) => !Number.isNaN(x));
}

const MODES = ['systematique', 'par_le_bas', 'mixte', 'par_le_haut'] as const;

describe('éclaircie : règles communes [D-0121, D-0203]', () => {
  it('ne change pas la production totale P', () => {
    const avant = parcelle();
    const { etat } = Croissance.eclaircir(avant, Grandeurs.depuisM3ParHa(40), 'par_le_bas', options('par_le_bas'));
    expect(etat.productionTotale).toBe(avant.productionTotale);
  });

  for (const mode of MODES) {
    it(`retire exactement le volume demandé (${mode})`, () => {
      const { etat, preleveParClasse } = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(40), mode, options(mode));
      expect(preleveParClasse.map(m3).reduce((a, b) => a + b, 0)).toBeCloseTo(40, 2);
      expect(surPiedM3(etat)).toBeCloseTo(120, 2);
    });

    it(`atteint le rapport Ve/V cible et le rend pour l'affichage (${mode}) [F2, F5]`, () => {
      const { preleveParClasse, rapportObtenu, avertissement } = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(40), mode, options(mode));
      expect(avertissement).toBeUndefined();
      expect(rapportObtenu).toBeCloseTo(CIBLES[mode], 2);
      expect(rapportObtenu).toBeCloseTo(rapportVeV(CLASSES_M3, preleveParClasse.map(m3)), 3);
    });

    it(`prélève dans toutes les classes qui ont du volume (${mode}) [F3]`, () => {
      const { preleveParClasse } = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(40), mode, options(mode));
      for (const part of partsRetirees(preleveParClasse.map(m3))) expect(part).toBeGreaterThan(0);
    });
  }
});

describe('éclaircie : pondération monotone en diamètre [D-0203 F3]', () => {
  it('systématique : la même part dans toutes les classes [D-0202 E2]', () => {
    const { etat } = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(40), 'systematique', options('systematique'));
    classesM3(etat).forEach((apres, i) => expect(apres).toBeCloseTo(CLASSES_M3[i] * 0.75, 2));
  });

  for (const mode of ['par_le_bas', 'mixte'] as const) {
    it(`${mode} : la part retirée ne croît pas avec le diamètre`, () => {
      const parts = partsRetirees(Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(40), mode, options(mode)).preleveParClasse.map(m3));
      for (let i = 1; i < parts.length; i++) expect(parts[i]).toBeLessThanOrEqual(parts[i - 1] + 1e-3);
    });
  }

  it('par le haut : la part retirée ne décroît pas avec le diamètre', () => {
    const parts = partsRetirees(Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(40), 'par_le_haut', options('par_le_haut')).preleveParClasse.map(m3));
    for (let i = 1; i < parts.length; i++) expect(parts[i]).toBeGreaterThanOrEqual(parts[i - 1] - 1e-3);
  });

  it('le calcul est déterministe', () => {
    const a = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(40), 'par_le_bas', options('par_le_bas'));
    const b = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(40), 'par_le_bas', options('par_le_bas'));
    expect(b).toEqual(a);
  });
});

describe('éclaircie : cible inaccessible [D-0203 F4]', () => {
  it('peuplement d\'une seule classe : volume demandé prélevé, rapport 1, joueur averti', () => {
    const uneClasse = parcelleReguliere({ ageAnnees: 60, m3ParClasse: [0, 0, 100, 0, 0, 0, 0], productionTotaleM3: 120 });
    const { etat, rapportObtenu, avertissement } = Croissance.eclaircir(uneClasse, Grandeurs.depuisM3ParHa(30), 'par_le_bas', options('par_le_bas'));
    expect(avertissement).toBeTruthy();
    expect(surPiedM3(etat)).toBeCloseTo(70, 2);
    expect(rapportObtenu).toBeCloseTo(1, 3);
  });

  it('volume demandé presque égal au sur-pied : on prélève au rapport le plus proche et on avertit', () => {
    const { rapportObtenu, avertissement, etat } = Croissance.eclaircir(parcelle(), Grandeurs.depuisM3ParHa(155), 'par_le_bas', options('par_le_bas'));
    expect(avertissement).toBeTruthy();
    expect(surPiedM3(etat)).toBeCloseTo(5, 2);
    expect(rapportObtenu).toBeGreaterThan(0.6);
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
