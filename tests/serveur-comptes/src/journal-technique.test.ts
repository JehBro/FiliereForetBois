/**
 * Journal des échecs et mesure des difficultés (D-0209 R6, R7) : erreurs, commandes refusées avec leur
 * motif, calculs trop longs, déconnexions, rattachés à la partie et conservés 6 mois (S-0273) ;
 * difficultés comptées de façon anonyme (télémétrie exemptée, D-0170 M11).
 */
import { describe, expect, it } from 'vitest';
import type { EntreeTechnique } from './contrat';
import { JournalTechnique } from './branchement';
import { JOUR, T0, verifierRefus } from './fixtures';

const SIX_MOIS = 182 * JOUR; // `duree_conservation_journal`, valeur de test proche de 6 mois

describe('journal des échecs [D-0209 R6]', () => {
  it('il enregistre les quatre sortes d\'échec, rattachées à la partie', () => {
    let j: EntreeTechnique[] = [];
    j = JournalTechnique.consigner(j, { sorte: 'erreur', partie: 'p1', instant: T0, detail: 'TypeError' });
    j = JournalTechnique.consigner(j, { sorte: 'commande_refusee', partie: 'p1', instant: T0 + 1, motif: 'trésorerie insuffisante' });
    j = JournalTechnique.consigner(j, { sorte: 'calcul_trop_long', partie: 'p2', instant: T0 + 2 });
    j = JournalTechnique.consigner(j, { sorte: 'deconnexion', partie: 'p1', instant: T0 + 3 });
    expect(JournalTechnique.entreesDeLaPartie(j, 'p1').map((e) => e.sorte)).toEqual(['erreur', 'commande_refusee', 'deconnexion']);
  });

  it('une commande refusée est enregistrée avec son motif : sans motif, l\'entrée est rejetée', () => {
    verifierRefus(() => JournalTechnique.consigner([], { sorte: 'commande_refusee', partie: 'p1', instant: T0 }));
  });

  it('il est conservé `duree_conservation_journal`, puis effacé', () => {
    let j: EntreeTechnique[] = [];
    j = JournalTechnique.consigner(j, { sorte: 'erreur', partie: 'p1', instant: T0 });
    j = JournalTechnique.consigner(j, { sorte: 'erreur', partie: 'p1', instant: T0 + 100 * JOUR });
    expect(JournalTechnique.purger(j, T0 + 150 * JOUR, SIX_MOIS)).toHaveLength(2);
    expect(JournalTechnique.purger(j, T0 + 200 * JOUR, SIX_MOIS).map((e) => e.instant)).toEqual([T0 + 100 * JOUR]);
  });
});

describe('difficultés de jeu, mesurées de façon anonyme [D-0209 R7, D-0170 M11]', () => {
  it('un compteur par vue et par sorte, qui additionne les joueurs sans les distinguer', () => {
    let c: Record<string, number> = {};
    c = JournalTechnique.compterDifficulte(c, 'ecran_abandonne', 'marche');
    c = JournalTechnique.compterDifficulte(c, 'ecran_abandonne', 'marche');
    c = JournalTechnique.compterDifficulte(c, 'aide_ouverte', 'scierie');
    expect(Object.values(c).sort()).toEqual([1, 2]);
  });

  it('les compteurs ne contiennent que des nombres', () => {
    let c: Record<string, number> = {};
    for (const s of ['ecran_abandonne', 'action_annulee', 'aide_ouverte', 'refus_repete'] as const) {
      c = JournalTechnique.compterDifficulte(c, s, 'parcelle');
    }
    expect(Object.values(c).every((n) => typeof n === 'number')).toBe(true);
    expect(Object.values(c).reduce((a, b) => a + b, 0)).toBe(4);
  });
});
