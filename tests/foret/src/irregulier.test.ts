/**
 * Futaie irrégulière : modèle de capital sans âge.
 * R03-09 (D-0021, D-0189 T2), U-0062, D-0183, passage régulier → irrégulier (D-0131, C-0003 point 17).
 */
import { describe, expect, it } from 'vitest';
import { Croissance } from './branchement';
import type { EtatParcelleIrreguliere } from './contrat';
import { enQuatreClasses, LONGUEURS_DES_MOIS, m3, parcelleReguliere, surPiedM3, TAUX_FEUILLUS_DE_TEST, toutDansLaClasse, volumes } from './fixtures';

function irreguliere(capitalM3: number): EtatParcelleIrreguliere {
  return { traitement: 'irregulier', groupe: 'feuillus', volumeParClasse: volumes(enQuatreClasses(capitalM3)), fertilite: 1 };
}

function uneAnnee(etat: EtatParcelleIrreguliere): EtatParcelleIrreguliere {
  for (const joursDuMois of LONGUEURS_DES_MOIS) {
    etat = Croissance.pasMensuelIrregulier(etat, TAUX_FEUILLUS_DE_TEST, toutDansLaClasse(4), { joursDuMois, effetAnnee: 1 }).etat;
  }
  return etat;
}

describe('accroissement par classe de capital [R03-09, D-0189]', () => {
  // Le mode de capitalisation mensuelle n'est pas décidé : la tolérance couvre
  // un taux simple et un taux composé sur douze mois.
  it('à 120 m³/ha (classe 100-149), le capital gagne environ 3,3 % en un an', () => {
    expect(surPiedM3(uneAnnee(irreguliere(120)))).toBeCloseTo(120 * 1.033, 0);
  });

  it('à 30 m³/ha (classe sous 50), il gagne environ 7,1 % en un an', () => {
    expect(surPiedM3(uneAnnee(irreguliere(30)))).toBeCloseTo(30 * 1.071, 0);
  });

  it('un capital plus fort pousse plus en volume mais moins en proportion', () => {
    const petit = irreguliere(30);
    const gros = irreguliere(250);
    const gainPetit = surPiedM3(uneAnnee(petit)) - 30;
    const gainGros = surPiedM3(uneAnnee(gros)) - 250;
    expect(gainGros).toBeGreaterThan(gainPetit);
    expect(gainGros / 250).toBeLessThan(gainPetit / 30);
  });

  it('la croissance va dans les classes de la répartition de sa tranche [I-0060 D3]', () => {
    const avant = irreguliere(120);
    const apres = uneAnnee(avant);
    expect(m3(apres.volumeParClasse[0])).toBeCloseTo(m3(avant.volumeParClasse[0]), 2);
    expect(m3(apres.volumeParClasse[4])).toBeGreaterThan(0);
  });

  it('un mois de 28 jours pousse environ 28/31 d\'un mois de 31 jours [D-0183]', () => {
    const etat = irreguliere(120);
    const gain = (jours: number) =>
      surPiedM3(Croissance.pasMensuelIrregulier(etat, TAUX_FEUILLUS_DE_TEST, toutDansLaClasse(4), { joursDuMois: jours, effetAnnee: 1 }).etat) - 120;
    expect(gain(28) / gain(31)).toBeCloseTo(28 / 31, 2);
  });
});

describe('passage du régulier à l\'irrégulier [D-0131, C-0003 point 17]', () => {
  it('le capital vaut le volume sur pied au moment du changement, classe par classe', () => {
    const reguliere = parcelleReguliere({ ageAnnees: 80, m3ParClasse: [5, 20, 40, 50, 30, 10, 5], productionTotaleM3: 300 });
    const irr = Croissance.passerEnIrregulier(reguliere, 'feuillus');
    expect(irr.traitement).toBe('irregulier');
    expect(irr.volumeParClasse).toEqual(reguliere.volumeParClasse);
    expect(surPiedM3(irr)).toBeCloseTo(160, 2);
  });
});
