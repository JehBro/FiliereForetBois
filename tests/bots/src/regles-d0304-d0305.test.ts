/** Offre de la scierie de gré à gré (D-0304 P8) et règles du banc B6 (D-0305). */
import { describe, expect, it } from 'vitest';
import { BancB6, GreAGreBot } from './branchement';

describe('Offre de gré à gré d’une scierie [D-0304 P8]', () => {
  it('elle offre ce qu’elle peut payer au lieu de renoncer', () => {
    expect(GreAGreBot.offreDeLaScierie(5_000_000, 3_000_000)).toBe(3_000_000);
    expect(GreAGreBot.offreDeLaScierie(5_000_000, 8_000_000)).toBe(5_000_000);
  });
});

describe('Banc B6 [D-0305]', () => {
  it('seuil d’alerte : la tolérance de B2 quand le repère en a une, sinon deux fois l’écart entre deux graines', () => {
    expect(BancB6.seuilDAlerte(0.25, 0.04)).toBe(0.25);
    expect(BancB6.seuilDAlerte(null, 0.04)).toBeCloseTo(0.08, 12);
  });

  it('faillite : départ d’un bot faute d’argent ou saisie du joueur', () => {
    expect(BancB6.estUneFaillite('depart_bot_faute_d_argent')).toBe(true);
    expect(BancB6.estUneFaillite('saisie_joueur')).toBe(true);
    expect(BancB6.estUneFaillite('depart_bot_autre_motif')).toBe(false);
    expect(BancB6.estUneFaillite('tresorerie_negative')).toBe(false);
  });

  it('une table varie en multipliant toutes ses valeurs ensemble', () => {
    expect(BancB6.varierUneTable({ a: 2, b: 4 }, 1.5)).toEqual({ a: 3, b: 6 });
  });
});

describe('Repère des prix de forêts au banc B6 [D-0313 P2]', () => {
  it('90 % des ventes dans [720, 14 400] €/ha', () => {
    const prix = [800, 1_500, 3_000, 4_850, 6_000, 7_500, 9_000, 12_000, 14_000, 20_000];
    expect(BancB6.repereDesPrixDeForets(prix, [720, 14_400], 0.9)).toEqual({ partDansLaFourchette: 0.9, respecte: true });
  });

  it('moins de 90 % : repère manqué', () => {
    const prix = [500, 600, 3_000, 4_850, 6_000, 7_500, 9_000, 12_000, 14_000, 20_000];
    expect(BancB6.repereDesPrixDeForets(prix, [720, 14_400], 0.9).respecte).toBe(false);
  });
});
