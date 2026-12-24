/** Disparition des petites scieries bots par mécanismes (D-0316 P3, P4). Paramètres 2026-12-24.43. */
import { describe, expect, it } from 'vitest';
import { BancB6, VieDesScieriesBots } from './branchement';

const chances = { petite_ruban: 0.04, moyenne: 0.02, grande_canter: 0.005 };

describe('Fin de vie d’une ligne [D-0316 P3 a]', () => {
  it('fin de vie quand la moyenne des marges des 3 dernières années est négative [D-0317 P1]', () => {
    expect(VieDesScieriesBots.ligneEnFinDeVie([4_000_000, -1_000_000, -2_000_000, -3_000_000], 3)).toBe(true);
    expect(VieDesScieriesBots.ligneEnFinDeVie([-9_000_000, 2_000_000, 2_000_000, -3_000_000], 3)).toBe(false);
  });

  it('le bot rachète une ligne neuve si elle rapporte plus que son rachat ne coûte, sinon il ferme', () => {
    expect(VieDesScieriesBots.racheterOuFermer(8_000_000, 5_000_000)).toBe('racheter');
    expect(VieDesScieriesBots.racheterOuFermer(3_000_000, 5_000_000)).toBe('fermer');
  });
});

describe('Départ du dirigeant sans repreneur [D-0316 P3 b]', () => {
  it('4 % par an pour une petite ruban, 0,5 % pour une grande canter', () => {
    expect(VieDesScieriesBots.departSansRepreneur('petite_ruban', 0.03, chances)).toBe(true);
    expect(VieDesScieriesBots.departSansRepreneur('grande_canter', 0.03, chances)).toBe(false);
    expect(VieDesScieriesBots.departSansRepreneur('moyenne', 0.01, chances)).toBe(true);
  });

  it('la scierie part aux enchères et ferme sans acheteur', () => {
    expect(VieDesScieriesBots.issueDesEncheresApresDepart(0)).toBe('fermeture');
    expect(VieDesScieriesBots.issueDesEncheresApresDepart(2)).toBe('reprise');
  });
});

describe('Repère des fermetures de scieries [D-0316 P4]', () => {
  it('alerte hors de 3 à 5 % du parc par an', () => {
    expect(BancB6.alerteFermeturesDeScieries(2, 50, [0.03, 0.05])).toBe(false);
    expect(BancB6.alerteFermeturesDeScieries(0, 50, [0.03, 0.05])).toBe(true);
    expect(BancB6.alerteFermeturesDeScieries(5, 50, [0.03, 0.05])).toBe(true);
  });
});
