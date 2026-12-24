/** Le prêteur est une fiche du catalogue (D-0311). Paramètres 2026-12-24.38. */
import { describe, expect, it } from 'vitest';
import { Economie } from './branchement';
import type { FicheDePreteur } from './contrat';
import { euros, verifierRefus } from './fixtures';

const banque: FicheDePreteur = {
  public: 'tous',
  objets: 'tous',
  ecart_taux: 0,
  plafond_part_actifs: 0.6,
  duree_ans: [2, 15],
  differe_mois: 0,
  garantie: 'saisie des actifs (D-0064)',
  adossement: null,
};

describe('Catalogue des prêteurs [D-0311]', () => {
  it('en janvier, une seule fiche, « banque », qui reprend les règles actuelles', () => {
    expect(Economie.ficheDuPreteur({ banque }, 'banque')).toEqual(banque);
  });

  it('le prêt lit son plafond dans la fiche du prêteur : 60 % pour la banque', () => {
    expect(Economie.emprunterAupres(banque, 0, euros(132_000), 0, euros(220_000))).toBe(euros(132_000));
    verifierRefus(() => Economie.emprunterAupres(banque, 0, euros(132_001), 0, euros(220_000)));
  });

  it('une autre fiche donne d’autres conditions, sans changer de règle', () => {
    const prudent = { ...banque, plafond_part_actifs: 0.5 };
    verifierRefus(() => Economie.emprunterAupres(prudent, 0, euros(132_000), 0, euros(220_000)));
    expect(Economie.emprunterAupres(prudent, 0, euros(110_000), 0, euros(220_000))).toBe(euros(110_000));
  });

  it('la durée tient dans la fourchette de la fiche : de 2 à 15 ans pour la banque', () => {
    expect(Economie.dureeAcceptee(banque, 2)).toBe(true);
    expect(Economie.dureeAcceptee(banque, 15)).toBe(true);
    expect(Economie.dureeAcceptee(banque, 1)).toBe(false);
    expect(Economie.dureeAcceptee(banque, 16)).toBe(false);
  });
});
