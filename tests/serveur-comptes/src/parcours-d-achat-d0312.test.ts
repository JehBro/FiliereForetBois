/** Télémétrie agrégée du parcours d'achat (D-0312, D-0120). */
import { describe, expect, it } from 'vitest';
import { Telemetrie } from './branchement';

describe('Parcours d’achat compté [D-0312]', () => {
  const passages = [
    { joueur: 'a', etape: 'boutique' },
    { joueur: 'b', etape: 'boutique' },
    { joueur: 'b', etape: 'boutique' },
    { joueur: 'a', etape: 'formule', formule: 'mensuel' },
    { joueur: 'a', etape: 'moyen_de_paiement', moyen: 'paypal' },
  ];

  it('compte les joueurs à chaque étape, chacun une fois', () => {
    expect(Telemetrie.parcoursDAchat(passages).joueursParEtape).toEqual({ boutique: 2, formule: 1, moyen_de_paiement: 1 });
  });

  it('compte l’offre et le moyen de paiement choisis', () => {
    const r = Telemetrie.parcoursDAchat(passages);
    expect(r.formules).toEqual({ mensuel: 1 });
    expect(r.moyens).toEqual({ paypal: 1 });
  });

  it('agrégée : aucun identifiant de joueur dans le résultat', () => {
    const texte = JSON.stringify(Telemetrie.parcoursDAchat(passages));
    expect(texte).not.toMatch(/"a"|"b"/);
  });
});
