// Tests du développeur pour la croissance, en plus des tests du registre (tests/foret).
import { describe, expect, it } from 'vitest';
import {
  couperTaillisARas,
  eclaircir,
  facteurDensite,
  mortaliteDeFond,
  pasMensuelIrregulier,
  pasMensuelRegulier,
  repartitionA,
  volumeCourbe,
  volumeSurPied,
  type EtatParcelleReguliere,
  type LoisDuType,
} from './croissance';
import { depuisM3ParHa, versM3ParHa } from './grandeurs';

function parcelle(volumeParClasse: number[], traitement: 'regulier' | 'taillis' = 'regulier'): EtatParcelleReguliere {
  return { traitement, ageJours: 3650, productionTotale: 5000, volumeParClasse, fertilite: 1 };
}

describe('grandeurs', () => {
  it('aller-retour exact au dix-millième de m³/ha', () => {
    expect(versM3ParHa(depuisM3ParHa(12.3456))).toBe(12.3456);
  });

  it('refuse un volume non fini', () => {
    expect(() => depuisM3ParHa(Number.NaN)).toThrow(RangeError);
  });
});

describe('éclaircie', () => {
  it('systématique : la somme retirée est exacte même quand les parts tombent mal', () => {
    const etat = parcelle([7, 13, 29, 3, 1, 0, 0]);
    const { preleveParClasse } = eclaircir(etat, 17, 'systematique');
    expect(preleveParClasse.reduce((a, b) => a + b, 0)).toBe(17);
    preleveParClasse.forEach((retire, classe) => expect(retire).toBeLessThanOrEqual(etat.volumeParClasse[classe]));
  });

  it('refuse de retirer plus que le sur-pied', () => {
    expect(() => eclaircir(parcelle([10, 10, 0, 0, 0, 0, 0]), 21, 'systematique')).toThrow(RangeError);
  });

  it('les types fondés sur le diamètre moyen sont refusés tant que son calcul n\'est pas tranché', () => {
    for (const mode of ['par_le_bas', 'par_le_haut', 'mixte'] as const) {
      expect(() => eclaircir(parcelle([10, 10, 0, 0, 0, 0, 0]), 5, mode)).toThrow(/R-6/);
    }
  });

  it('un volume nul ne retire rien', () => {
    expect(eclaircir(parcelle([10, 10, 0, 0, 0, 0, 0]), 0, 'systematique').preleveParClasse).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it('ne modifie pas l\'état reçu', () => {
    const etat = parcelle([10, 10, 0, 0, 0, 0, 0]);
    eclaircir(etat, 5, 'systematique');
    expect(etat.volumeParClasse).toEqual([10, 10, 0, 0, 0, 0, 0]);
  });
});

describe('mortalité de fond', () => {
  it('refuse un taux hors de 0 à 1', () => {
    expect(() => mortaliteDeFond(parcelle([10, 0, 0, 0, 0, 0, 0]), 1.5)).toThrow(RangeError);
  });

  it('un taux nul ne tue rien', () => {
    expect(mortaliteDeFond(parcelle([10, 5, 0, 0, 0, 0, 0]), 0).mortalite).toBe(0);
  });
});

describe('taillis', () => {
  it('refuse la coupe rase de taillis sur une futaie régulière', () => {
    expect(() => couperTaillisARas(parcelle([10, 0, 0, 0, 0, 0, 0]))).toThrow(/taillis/);
  });

  it('la récolte est tout le sur-pied', () => {
    const etat = parcelle([10, 20, 0, 0, 0, 0, 0], 'taillis');
    expect(couperTaillisARas(etat).recolte).toBe(volumeSurPied(etat));
  });
});

describe('courbes et répartition', () => {
  it('refuse un âge négatif', () => {
    expect(() => volumeCourbe({ A: 100, k: 0.02, c: 1.5 }, -1)).toThrow(RangeError);
  });

  it('une seule tranche s\'applique à tous les âges', () => {
    expect(repartitionA(99, [{ reference: 10, parts: [1, 0] }])).toEqual([1, 0]);
  });

  it('refuse une liste de tranches vide', () => {
    expect(() => repartitionA(10, [])).toThrow();
  });
});

const lois: LoisDuType = {
  courbeSurPied: { A: 270, k: 0.021, c: 1.7 },
  courbeProductionTotale: { A: 1097, k: 0.004, c: 1.2 },
  facteurDensiteMax: 1.37,
  seuilSousDensite: 0.5,
  densiteOptimale: 0.7,
  gainDensiteOptimale: 1.16,
  repartitionCroissance: [{ reference: 0, parts: [0.25, 0.25, 0.25, 0.25, 0, 0, 0] }],
};

describe('facteur de densité [D-0199]', () => {
  const seuil = 0.5 / 1.37;

  it('vaut 1 au seuil de sous-densité et la moitié à mi-seuil', () => {
    expect(facteurDensite(seuil, lois)).toBeCloseTo(1, 12);
    expect(facteurDensite(seuil / 2, lois)).toBeCloseTo(0.5, 12);
  });

  it('est continu de part et d\'autre de densite_optimale', () => {
    expect(facteurDensite(0.7 - 1e-9, lois)).toBeCloseTo(facteurDensite(0.7 + 1e-9, lois), 6);
  });

  it('refuse des lois où le seuil dépasse l\'optimum', () => {
    expect(() => facteurDensite(0.5, { ...lois, seuilSousDensite: 1.2 })).toThrow(/incohérentes/);
  });

  it('au-delà du plafond, garde la valeur du plafond', () => {
    expect(facteurDensite(1.2, lois)).toBe(1);
  });
});

describe('pas mensuels : volumes entiers et refus', () => {
  it('le pas régulier garde des entiers et conserve le volume (gain = accroissement de P - mortalité)', () => {
    const etat: EtatParcelleReguliere = { traitement: 'regulier', ageJours: 40 * 365, productionTotale: 1_000_000, volumeParClasse: [300_000, 300_000, 300_000, 0, 0, 0, 0], fertilite: 1 };
    const { etat: apres, mortalite } = pasMensuelRegulier(etat, lois, { joursDuMois: 30, effetAnnee: 1 });
    const gainP = apres.productionTotale - etat.productionTotale;
    expect(volumeSurPied(apres) - volumeSurPied(etat)).toBe(gainP - mortalite);
    for (const v of apres.volumeParClasse) expect(Number.isInteger(v)).toBe(true);
  });

  it('refuse un mois de zéro jour ou un effet année négatif', () => {
    const etat: EtatParcelleReguliere = { traitement: 'regulier', ageJours: 3650, productionTotale: 0, volumeParClasse: [0, 0, 0, 0, 0, 0, 0], fertilite: 1 };
    expect(() => pasMensuelRegulier(etat, lois, { joursDuMois: 0, effetAnnee: 1 })).toThrow(RangeError);
    expect(() => pasMensuelRegulier(etat, lois, { joursDuMois: 31, effetAnnee: -0.1 })).toThrow(RangeError);
  });

  it('en irrégulier, la classe de capital est relue : à 49 puis 51 m³/ha, le taux change', () => {
    const taux = [{ capitalMin: 0, taux: 0.071 }, { capitalMin: 50, taux: 0.041 }];
    const tranches = [{ reference: 0, parts: [1, 0, 0, 0, 0, 0, 0] }];
    const gain = (m3: number) => {
      const etat = { traitement: 'irregulier' as const, groupe: 'feuillus' as const, volumeParClasse: [m3 * 10_000, 0, 0, 0, 0, 0, 0], fertilite: 1 };
      return volumeSurPied(pasMensuelIrregulier(etat, taux, tranches, { joursDuMois: 365, effetAnnee: 1 }).etat) / (m3 * 10_000) - 1;
    };
    expect(gain(49)).toBeCloseTo(0.071, 4);
    expect(gain(51)).toBeCloseTo(0.041, 4);
  });
});
