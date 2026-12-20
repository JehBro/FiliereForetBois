/**
 * Croissance en futaie régulière et en taillis, au pas mensuel.
 * R03-06 (D-0121, D-0124), R03-11 (D-0176), R03-13/R03-14 (D-0152), D-0183, U-0060, U-0061.
 * Banc B1 (règles) ; les calages par type relèvent du banc B2.
 */
import { describe, expect, it } from 'vitest';
import { Croissance, Grandeurs } from './branchement';
import {
  courbeAttendue,
  enQuatreClasses,
  LOIS_CHENES_DE_TEST,
  LOIS_TAILLIS_DE_TEST,
  m3,
  MOIS_DE_31_JOURS,
  parcelleReguliere,
  surPiedM3,
  TOLERANCE_M3,
  toutDansLaClasse,
} from './fixtures';

const lois = LOIS_CHENES_DE_TEST;
const AGE = 60;
const V60 = courbeAttendue(lois.courbeSurPied, AGE);
const P60 = courbeAttendue(lois.courbeProductionTotale, AGE);

/** Parcelle de 60 ans dont le sur-pied vaut une fraction de V(60). */
function parcelleA(fractionDeV: number, fertilite = 1) {
  return parcelleReguliere({ ageAnnees: AGE, m3ParClasse: enQuatreClasses(fractionDeV * V60), productionTotaleM3: P60, fertilite });
}

function accroissementDeP(etatAvant: ReturnType<typeof parcelleA>, mois = MOIS_DE_31_JOURS, loisDuType = lois): number {
  const { etat } = Croissance.pasMensuelRegulier(etatAvant, loisDuType, mois);
  return m3(etat.productionTotale) - m3(etatAvant.productionTotale);
}

describe('la production totale P avance selon sa courbe [R03-06, D-0121]', () => {
  it('sans gêne de densité, P avance comme la courbe pendant le mois, au facteur de densité près', () => {
    const etat = parcelleA(0.9);
    const densiteRelative = 0.9 / lois.facteurDensiteMax;
    const attendu =
      (courbeAttendue(lois.courbeProductionTotale, AGE + 31 / 365) - P60) * Croissance.facteurDensite(densiteRelative, lois);
    expect(accroissementDeP(etat)).toBeCloseTo(attendu, 2);
  });

  it('l\'âge avance du nombre de jours du mois', () => {
    const etat = parcelleA(0.9);
    expect(Croissance.pasMensuelRegulier(etat, lois, MOIS_DE_31_JOURS).etat.ageJours).toBe(etat.ageJours + 31);
  });

  it('le sur-pied gagne exactement ce que P gagne quand rien ne meurt', () => {
    const etat = parcelleA(0.9);
    const { etat: apres, mortalite } = Croissance.pasMensuelRegulier(etat, lois, MOIS_DE_31_JOURS);
    expect(m3(mortalite)).toBeCloseTo(0, 2);
    expect(surPiedM3(apres) - surPiedM3(etat)).toBeCloseTo(m3(apres.productionTotale) - m3(etat.productionTotale), 2);
  });
});

describe('croissance proportionnelle aux jours du mois [D-0183]', () => {
  it('un mois de 28 jours pousse environ 28/31 d\'un mois de 31 jours', () => {
    const etat = parcelleA(0.9);
    const fevrier = accroissementDeP(etat, { joursDuMois: 28, effetAnnee: 1 });
    const mars = accroissementDeP(etat, { joursDuMois: 31, effetAnnee: 1 });
    expect(fevrier / mars).toBeGreaterThan((28 / 31) * 0.99);
    expect(fevrier / mars).toBeLessThan((28 / 31) * 1.01);
  });
});

describe('multiplicateurs de croissance [D-0176, D-0152 C1]', () => {
  it('une fertilité de 1,2 donne un accroissement 1,2 fois plus grand', () => {
    expect(accroissementDeP(parcelleA(0.9, 1.2)) / accroissementDeP(parcelleA(0.9, 1))).toBeCloseTo(1.2, 2);
  });

  it('un effet année de 0,9 donne un accroissement 0,9 fois plus petit', () => {
    const etat = parcelleA(0.9);
    const anneeSeche = accroissementDeP(etat, { joursDuMois: 31, effetAnnee: 0.9 });
    const anneeNormale = accroissementDeP(etat, { joursDuMois: 31, effetAnnee: 1 });
    expect(anneeSeche / anneeNormale).toBeCloseTo(0.9, 2);
  });
});

describe('facteur de densité [R03-14, D-0152 C2]', () => {
  it('vaut 1 au plafond', () => {
    expect(Croissance.facteurDensite(1, lois)).toBeCloseTo(1, 6);
  });

  it('vaut gain_densite_optimale à densite_optimale', () => {
    expect(Croissance.facteurDensite(lois.densiteOptimale, lois)).toBeCloseTo(lois.gainDensiteOptimale, 6);
  });

  it('est maximal à densite_optimale', () => {
    const auMaximum = Croissance.facteurDensite(lois.densiteOptimale, lois);
    expect(Croissance.facteurDensite(0.6, lois)).toBeLessThan(auMaximum);
    expect(Croissance.facteurDensite(0.85, lois)).toBeLessThan(auMaximum);
  });

  it('décroît de densite_optimale jusqu\'au plafond', () => {
    expect(Croissance.facteurDensite(0.85, lois)).toBeGreaterThan(1);
    expect(Croissance.facteurDensite(0.95, lois)).toBeLessThan(Croissance.facteurDensite(0.85, lois));
  });
});

describe('sous-densité [R03-06, D-0121]', () => {
  it('sous seuil_sous_densite × V(âge), la croissance de P ralentit', () => {
    expect(accroissementDeP(parcelleA(0.25))).toBeLessThan(accroissementDeP(parcelleA(0.5)));
  });

  it('plus la parcelle est clairsemée sous le seuil, moins P pousse', () => {
    expect(accroissementDeP(parcelleA(0.1))).toBeLessThan(accroissementDeP(parcelleA(0.25)));
  });
});

describe('plafond du sur-pied [R03-06, D-0124]', () => {
  const plafondA60 = V60 * lois.facteurDensiteMax;

  function parcelleAuPlafond() {
    // Croissance versée dans la classe 40 seulement : la mortalité se lit dans la classe 10.
    const etat = parcelleReguliere({ ageAnnees: AGE, m3ParClasse: enQuatreClasses(plafondA60), productionTotaleM3: plafondA60 + 10 });
    return { etat, loisDeTest: { ...lois, repartitionCroissance: toutDansLaClasse(3) } };
  }

  it('sans éclaircie, le sur-pied ne dépasse pas V(âge) × facteur_densite_max', () => {
    const { etat, loisDeTest } = parcelleAuPlafond();
    const { etat: apres } = Croissance.pasMensuelRegulier(etat, loisDeTest, MOIS_DE_31_JOURS);
    const plafondApres = courbeAttendue(lois.courbeSurPied, AGE + 31 / 365) * lois.facteurDensiteMax;
    expect(surPiedM3(apres)).toBeLessThanOrEqual(plafondApres + TOLERANCE_M3);
  });

  it('l\'excédent passe en mortalité, et P continue d\'avancer', () => {
    const { etat, loisDeTest } = parcelleAuPlafond();
    const { etat: apres, mortalite } = Croissance.pasMensuelRegulier(etat, loisDeTest, MOIS_DE_31_JOURS);
    expect(m3(mortalite)).toBeGreaterThan(0);
    expect(m3(apres.productionTotale)).toBeGreaterThan(m3(etat.productionTotale));
  });

  it('cette mortalité retire d\'abord dans les petites classes [D-0180, I-0060 D4]', () => {
    const { etat, loisDeTest } = parcelleAuPlafond();
    const { etat: apres, mortalite } = Croissance.pasMensuelRegulier(etat, loisDeTest, MOIS_DE_31_JOURS);
    const perteClasse10 = m3(etat.volumeParClasse[0]) - m3(apres.volumeParClasse[0]);
    expect(perteClasse10).toBeCloseTo(m3(mortalite), 2);
    expect(m3(apres.volumeParClasse[1])).toBeCloseTo(m3(etat.volumeParClasse[1]), 2);
  });
});

describe('taillis [U-0061, R03-08]', () => {
  const taillis = () =>
    parcelleReguliere({ traitement: 'taillis', ageAnnees: 30, m3ParClasse: enQuatreClasses(40), productionTotaleM3: 40 });

  it('la coupe rase récolte tout le sur-pied et remet l\'âge à zéro', () => {
    const avant = taillis();
    const { etat, recolte } = Croissance.couperTaillisARas(avant);
    expect(m3(recolte)).toBeCloseTo(surPiedM3(avant), 2);
    expect(etat.ageJours).toBe(0);
    expect(surPiedM3(etat)).toBeCloseTo(0, 2);
  });

  it('il repousse de souche, sans plantation : un an après la coupe, il a du volume', () => {
    let { etat } = Croissance.couperTaillisARas(taillis());
    for (const joursDuMois of [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]) {
      etat = Croissance.pasMensuelRegulier(etat, LOIS_TAILLIS_DE_TEST, { joursDuMois, effetAnnee: 1 }).etat;
    }
    expect(etat.ageJours).toBe(365);
    expect(surPiedM3(etat)).toBeGreaterThan(0);
  });
});

describe('pureté', () => {
  it('le pas mensuel ne modifie pas l\'état reçu', () => {
    const etat = parcelleA(0.9);
    const copie = JSON.parse(JSON.stringify(etat));
    Croissance.pasMensuelRegulier(etat, lois, MOIS_DE_31_JOURS);
    expect(etat).toEqual(copie);
  });

  it('les volumes restent des entiers à précision fixe [D-0136]', () => {
    const { etat } = Croissance.pasMensuelRegulier(parcelleA(0.9), lois, MOIS_DE_31_JOURS);
    for (const v of [...etat.volumeParClasse, etat.productionTotale]) expect(Number.isInteger(v)).toBe(true);
    expect(Number.isInteger(Grandeurs.depuisM3ParHa(12.3456))).toBe(true);
  });
});
