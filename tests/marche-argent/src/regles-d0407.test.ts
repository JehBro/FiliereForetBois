/** Lots de bois d'industrie, régénération naturelle, entretien de desserte (D-0407, R-118). */
import { describe, expect, it } from 'vitest';
import { Actifs, Gestion, Marche } from './branchement';
import { euros } from './fixtures';

describe('Lots de bois d\'industrie [D-0407 P2]', () => {
  it('ils ne passent plus en séance : gré à gré', () => {
    expect(Marche.voieDeVenteDUnLot(true)).toBe('gre_a_gre');
    expect(Marche.voieDeVenteDUnLot(false)).toBe('seance');
  });
});

describe('Offre tombée : ni baisse ni retrait [D-0407 P1]', () => {
  it('la séance ne compte pas sans acheteur', () => {
    expect(Marche.seanceSansAcheteur([{ atteintLePrix: true, tombeeFauteDePlaceOuDArgent: true }])).toBe(false);
  });
});

describe('Retard de régénération naturelle [D-0407 P1]', () => {
  const base = { partFeuillus: 1, retardNaturelAns: 3, retardSansDegagementAns: 5 };

  it('feuillus, dégagés : 3 ans ; non dégagés : 3 + 5 = 8 ans', () => {
    expect(Gestion.retardDeRegenerationNaturelle({ ...base, peuplement: 'feuillus', degagementFait: true })).toBe(3);
    expect(Gestion.retardDeRegenerationNaturelle({ ...base, peuplement: 'feuillus', degagementFait: false })).toBe(8);
  });

  it('forêt mélangée à 40 % de feuillus, dégagée : 0,4 × 3 = 1,2 an', () => {
    expect(Gestion.retardDeRegenerationNaturelle({ ...base, peuplement: 'melange', partFeuillus: 0.4, degagementFait: true })).toBeCloseTo(1.2, 9);
  });

  it('forêt mélangée non dégagée : les 5 ans en entier, les 3 ans à proportion → 1,2 + 5 = 6,2 ans [D-0407, précision]', () => {
    expect(Gestion.retardDeRegenerationNaturelle({ ...base, peuplement: 'melange', partFeuillus: 0.4, degagementFait: false })).toBeCloseTo(6.2, 9);
  });

  it('un pin ressemé après un feu prend aussi les 3 ans ; un taillis non', () => {
    expect(Gestion.retardDeRegenerationNaturelle({ ...base, peuplement: 'pin_ressemé_apres_feu', partFeuillus: 0, degagementFait: true })).toBe(3);
    expect(Gestion.retardDeRegenerationNaturelle({ ...base, peuplement: 'taillis', degagementFait: true })).toBe(0);
  });
});

describe('Entretien d\'une desserte renforcée [D-0407 P1]', () => {
  it('2 % par an de ce qui a été payé, un douzième par mois : 60 000 € → 100 € par mois', () => {
    expect(Actifs.entretienMensuelDeLaDesserte(euros(60_000), 0.02)).toBe(euros(100));
  });

  it('la desserte du départ ne coûte rien', () => {
    expect(Actifs.entretienMensuelDeLaDesserte(0, 0.02)).toBe(0);
  });
});
