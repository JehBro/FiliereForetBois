/** Réglages de V20, choix de la scierie à l'achat (D-0329 P4, P5). Indicatif (D-0185). */
import { describe, expect, it } from 'vitest';
import { Interface } from './branchement';

describe('Réglages de V20 [D-0329 P4]', () => {
  it('le réglage « animations » existe, pas de réglage « son » en janvier', () => {
    const reglages = Interface.reglagesDeV20();
    expect(reglages).toContain('animations');
    expect(reglages).not.toContain('son');
  });
});

describe('Choisir la scierie à l’achat [D-0329 P5]', () => {
  it('avec plusieurs scieries, le joueur choisit', () => {
    expect(Interface.scierieALAchat(['scierie-1', 'scierie-2'])).toEqual({ aChoisir: ['scierie-1', 'scierie-2'] });
  });

  it('[précision] avec une seule, elle est prise sans question ; sans scierie, aucune', () => {
    expect(Interface.scierieALAchat(['scierie-1'])).toEqual({ scierie: 'scierie-1' });
    expect(Interface.scierieALAchat([])).toBeNull();
  });
});
