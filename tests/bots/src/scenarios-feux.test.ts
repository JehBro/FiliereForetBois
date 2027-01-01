/**
 * Fichiers des scénarios SC3 « Corbières » (D-0217) et SC4 « mégafeu » (D-0218),
 * et règles du bois brûlé (D-0218 B1 à B5).
 * La forme des fichiers est un [CONTRAT PROPOSÉ].
 */
import { describe, expect, it } from 'vitest';
import { BoisBrule, Scenarios } from './branchement';

const SC3 = () => Scenarios.sc3(100);
const SC4 = () => Scenarios.sc4(60_000); // ligne moyenne, comme SC2 (D-0289 P7, précision de D-0218)

describe('SC3 « Corbières » (D-0217)', () => {
  it('s’ouvre le 1er septembre 2024, feu le 5 août 2025, fin le 31 août 2029 (C1)', () => {
    expect(SC3()).toMatchObject({
      ouverture: { annee: 2024, mois: 9, jour: 1 },
      anneeAfficheeDepart: 2024,
      feu: { annee: 2025, mois: 8, jour: 5 },
      fin: { annee: 2029, mois: 8, jour: 31 },
    });
  });

  it('`surface_joueur_sc3` de pin d’Alep, pin parasol, garrigue et chêne vert, en zone DFCI, sans assurance (C2)', () => {
    expect(SC3().joueur).toMatchObject({ surfaceHa: 100, zoneDfci: true, assure: false });
    expect(SC3().joueur).toMatchObject({ massifEquipe: true, paieLaCotisationDfci: true }); // D-0383 P4
    expect([...SC3().joueur.essences].sort()).toEqual(['chene_vert', 'garrigue', 'pin_d_alep', 'pin_parasol']);
    expect(Scenarios.sc3(80).joueur.surfaceHa).toBe(80);
  });

  it('trésorerie : un an de frais, plus de quoi payer le débroussaillement ou l’assurance, pas les deux (C2)', () => {
    const frais = 1_000_000;
    const debroussaillement = 600_000;
    const assurance = 400_000;
    const marge = Scenarios.tresorerieDeDepartSc3(frais, debroussaillement, assurance) - frais;
    expect(marge).toBeGreaterThanOrEqual(Math.max(debroussaillement, assurance));
    expect(marge).toBeLessThan(debroussaillement + assurance);
  });

  it('le feu traverse toutes les parcelles du joueur ; 70 % détruites sans préparation (C3)', () => {
    expect(SC3().feuTraverseToutesLesParcellesDuJoueur).toBe(true);
    expect(SC3().partDetruiteSansPreparation).toBe(0.7);
    expect(Scenarios.partDetruite(SC3(), 0, 0.5)).toBeCloseTo(0.7, 9);
  });

  it('la préparation réduit la part détruite, d’autant plus qu’elle est complète', () => {
    const partielle = Scenarios.partDetruite(SC3(), 0.5, 0.5);
    const complete = Scenarios.partDetruite(SC3(), 1, 0.5);
    expect(partielle).toBeLessThan(0.7);
    expect(complete).toBeLessThan(partielle);
    expect(complete).toBeGreaterThanOrEqual(0);
  });

  it('pas d’aide propre au scénario (C6)', () => {
    expect(SC3().aidesPropres).toEqual([]);
  });

  it('le joueur ne connaît pas la date du feu', () => {
    const fiche = JSON.stringify(Scenarios.ficheDOuvertureSc3(SC3()));
    expect(fiche).not.toMatch(/"feu"/);
    expect(fiche).not.toMatch(/2025/);
  });
});

describe('SC4 « mégafeu » (D-0218 M1 à M6)', () => {
  it('non daté : du 15 septembre de l’année 1 au 15 mars de l’année 3', () => {
    expect(SC4()).toMatchObject({ date: false, ouverture: { annee: 1, mois: 9, jour: 15 }, fin: { annee: 3, mois: 3, jour: 15 } });
  });

  it('la scierie a les réglages de SC2, ligne moyenne comprise [D-0218, D-0289 P7, précision]', () => {
    expect(SC4().scierie).toEqual(Scenarios.sc2(60_000).scierie);
    expect(SC4().scierie.ligne).toBe('moyenne');
    expect(SC4().scierie.consommationAnnuelleM3).toBe(60_000);
  });

  it('le volume brûlé vaut six mois de récolte normale du bassin', () => {
    expect(Scenarios.volumeBrule(2_400_000)).toBeCloseTo(1_200_000, 6);
  });

  it('pas d’aide propre au scénario ; stockage arrosé possible, aux frais du joueur', () => {
    expect(SC4()).toMatchObject({ aidesPropres: [], stockageArrosePossible: true });
  });
});

describe('Bois brûlé (D-0218 B3, B5)', () => {
  it('un propriétaire bot récolte toute la parcelle quand la majorité des tiges est tuée', () => {
    expect(BoisBrule.recolteTotale(0.6, 0.5)).toBe(true);
    expect(BoisBrule.recolteTotale(0.4, 0.5)).toBe(false);
  });

  it('le seuil est un paramètre', () => {
    expect(BoisBrule.recolteTotale(0.6, 0.7)).toBe(false);
  });

  it('les fentes de séchage apparaissent après `delai_fentes` sur un arbre mort sur pied', () => {
    expect(BoisBrule.fentesApparues(100, 400, 365)).toBe(false);
    expect(BoisBrule.fentesApparues(100, 465, 365)).toBe(true);
  });

  it('une tige survivante ne se dégrade pas tant qu’elle est vivante ; une tige morte sur pied, si', () => {
    expect(BoisBrule.seDegrade({ vivante: true, morteSurPied: false })).toBe(false);
    expect(BoisBrule.seDegrade({ vivante: false, morteSurPied: true })).toBe(true);
  });
});
