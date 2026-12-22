/**
 * Trésorerie, réputation et joueur absent (D-0184, I-0061 §11, §12, §15).
 */
import { describe, expect, it } from 'vitest';
import { ComptesDuBot, Moule } from './branchement';
import { euros } from './fixtures';

describe('trésorerie [D-0184, I-0061 §11]', () => {
  it('disponible = trésorerie − plancher − engagements réservés', () => {
    expect(ComptesDuBot.disponible(euros(50_000), euros(10_000), euros(15_000))).toBe(euros(25_000));
  });

  it('le disponible n\'est jamais négatif', () => {
    expect(ComptesDuBot.disponible(euros(8_000), euros(10_000), 0)).toBe(0);
  });

  it('sous le plancher, le bot n\'achète plus que pour éviter l\'arrêt', () => {
    expect(ComptesDuBot.peutAcheter(euros(8_000), euros(10_000), 0.6)).toBe(false);
    expect(ComptesDuBot.peutAcheter(euros(8_000), euros(10_000), 1)).toBe(true);
    expect(ComptesDuBot.peutAcheter(euros(20_000), euros(10_000), 0)).toBe(true);
  });
});

describe('réputation [D-0184, I-0061 §12, D-0131]', () => {
  const revente = { jourAchat: 100, jourRevente: 110, prixAchat: euros(10_000), prixRevente: euros(14_000), transforme: false };

  it('une revente rapide à forte marge sans transformation est suspecte', () => {
    expect(ComptesDuBot.reventeSuspecte(revente, 30, 0.25)).toBe(true);
  });

  it('pas si le bois a été transformé', () => {
    expect(ComptesDuBot.reventeSuspecte({ ...revente, transforme: true }, 30, 0.25)).toBe(false);
  });

  it('pas si la revente est lente ou la marge faible', () => {
    expect(ComptesDuBot.reventeSuspecte({ ...revente, jourRevente: 200 }, 30, 0.25)).toBe(false);
    expect(ComptesDuBot.reventeSuspecte({ ...revente, prixRevente: euros(10_500) }, 30, 0.25)).toBe(false);
  });

  it('sous le seuil de réputation, le bot refuse de traiter', () => {
    expect(ComptesDuBot.refuseDeTraiter(0.1, 0.2)).toBe(true);
    expect(ComptesDuBot.refuseDeTraiter(0.5, 0.2)).toBe(false);
  });
});

describe('joueur absent : le même moule, ses réglages [D-0184, I-0061 §15]', () => {
  const caracteres = { dur: 0.5, moyen: 1, conciliant: 2 };

  it('sa limite et son espoir se lisent en part de l\'indice', () => {
    const p = ComptesDuBot.positionDuJoueurAbsent(
      { limiteEnPartDeLIndice: 0.9, espoirEnPartDeLIndice: 1.1, caractere: 'dur' },
      euros(200),
      0.4,
      caracteres,
    );
    expect(p).toEqual({ limite: euros(180), espoir: euros(220), urgence: 0.4, caractere: 0.5 });
  });

  it('il ne joue ni mieux ni moins bien qu\'un bot de même réglage : même prix', () => {
    const p = ComptesDuBot.positionDuJoueurAbsent(
      { limiteEnPartDeLIndice: 0.75, espoirEnPartDeLIndice: 1, caractere: 'moyen' },
      euros(200),
      0.5,
      caracteres,
    );
    const bot = { espoir: euros(200), limite: euros(150), urgence: 0.5, caractere: 1 };
    expect(Moule.prixDuMoment('vendeur', p)).toBe(Moule.prixDuMoment('vendeur', bot));
  });
});
