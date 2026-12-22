/**
 * Gré à gré et contrats vus du bot (D-0184, I-0061 §6 et §7). Les valeurs du gré à gré sont des
 * PARAMÈTRES sans source (D-0184) : les tests passent les leurs et ne figent que la règle.
 */
import { describe, expect, it } from 'vitest';
import { GreAGreBot } from './branchement';
import { euros } from './fixtures';

describe('qui prend l\'initiative [D-0184, I-0061 §6]', () => {
  const scierie = { archetype: 'scierie', boisDeChauffage: false };

  it('un bot prend l\'initiative quand son urgence dépasse le seuil', () => {
    expect(GreAGreBot.prendLInitiative(0.5, 0.3, scierie)).toBe(true);
    expect(GreAGreBot.prendLInitiative(0.2, 0.3, scierie)).toBe(false);
  });

  it('un propriétaire A1 ne prend pas l\'initiative, même pressé (S-0081)', () => {
    expect(GreAGreBot.prendLInitiative(0.9, 0.3, { archetype: 'A1', boisDeChauffage: false })).toBe(false);
  });

  it('sauf pour son bois de chauffage', () => {
    expect(GreAGreBot.prendLInitiative(0.9, 0.3, { archetype: 'A1', boisDeChauffage: true })).toBe(true);
  });
});

describe('propositions, validité, relance [D-0184, I-0061 §6]', () => {
  it('au plus N propositions par tour, aux partenaires les mieux classés', () => {
    expect(GreAGreBot.destinataires([7, 3, 9, 1, 4], 3)).toEqual([7, 3, 9]);
  });

  it('moins de partenaires que le maximum : il les sollicite tous', () => {
    expect(GreAGreBot.destinataires([7, 3], 3)).toEqual([7, 3]);
  });

  it('une proposition reste ouverte le nombre de tours prévu, tour d\'émission compris', () => {
    expect(GreAGreBot.propositionOuverte(10, 10, 3)).toBe(true);
    expect(GreAGreBot.propositionOuverte(10, 12, 3)).toBe(true);
    expect(GreAGreBot.propositionOuverte(10, 13, 3)).toBe(false);
  });

  it('après un échec, pas de relance du même partenaire avant le délai', () => {
    expect(GreAGreBot.peutRelancer(100, 103, 7)).toBe(false);
    expect(GreAGreBot.peutRelancer(100, 107, 7)).toBe(true);
  });
});

describe('contrats d\'approvisionnement [D-0184, I-0061 §7]', () => {
  it('une scierie sous sa part visée propose un contrat (un tiers, S-0172)', () => {
    expect(GreAGreBot.doitProposerUnContrat(20_000, 90_000, 1 / 3)).toBe(true);
    expect(GreAGreBot.doitProposerUnContrat(40_000, 90_000, 1 / 3)).toBe(false);
  });

  it('le vendeur accepte un peu moins contre la sécurité du débouché', () => {
    expect(GreAGreBot.limiteContrat(euros(100), 0.03)).toBe(euros(97));
  });

  it('un bot rompt un contrat seulement si le gain ailleurs dépasse la pénalité', () => {
    expect(GreAGreBot.rompreLeContrat(euros(5_000), euros(3_000))).toBe(true);
    expect(GreAGreBot.rompreLeContrat(euros(2_000), euros(3_000))).toBe(false);
  });
});
