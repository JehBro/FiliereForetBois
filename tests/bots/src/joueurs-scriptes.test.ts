/**
 * Banc B4 : joueurs scriptés (D-0213, CADRAGE §7.4).
 *
 * Faux joueurs automatiques réservés aux tests, distincts des bots du jeu.
 * Les parties de 10 ans elles-mêmes demandent le jeu complet : on teste ici
 * les règles fixes des scripts, les quatre conditions de réussite sur des
 * résultats de parties écrits à la main, et le blocage de la version.
 */
import { describe, expect, it } from 'vitest';
import { BancB4, JoueursScriptes } from './branchement';
import type { ParametresBancB4, ProfilScripte, ResultatDePartie, VerdictB4 } from './contrat';

const PARAMETRES: ParametresBancB4 = { graines: 20 };
const PART = 0.8;

/** 20 parties d'un profil ; `regle(i)` règle la partie i. */
function partiesDe(profil: ProfilScripte, regle: (i: number) => Partial<ResultatDePartie> = () => ({})): ResultatDePartie[] {
  return Array.from({ length: PARAMETRES.graines }, (_, i) => ({
    profil,
    graine: i + 1,
    anneeDExclusion: null,
    valeurNetteFinale: 1_000_000,
    revenuAnnuelMoyen: 50_000,
    ...regle(i),
  }));
}

function verifierRefus(action: () => unknown): void {
  let erreur: unknown;
  try {
    action();
  } catch (e) {
    erreur = e;
  }
  expect(erreur, 'un refus était attendu').toBeInstanceOf(Error);
  expect((erreur as Error).message).not.toMatch(/pas encore construit/);
}

describe('Profils et règles des scripts (D-0213 V2 à V6)', () => {
  it('sept parties par tirage : quatre profils honnêtes et le tricheur en trois attaques séparées', () => {
    expect([...JoueursScriptes.profils()].sort()).toEqual(
      [
        'capitaliseur',
        'integre',
        'prudent',
        'speculateur',
        'tricheur_auto_transactions',
        'tricheur_coupes_illicites',
        'tricheur_reventes',
      ].sort(),
    );
  });

  it('le prudent achète à l’indice ou dessous, jamais au-dessus', () => {
    expect(JoueursScriptes.prudentAchete(10_000, 10_000)).toBe(true);
    expect(JoueursScriptes.prudentAchete(9_000, 10_000)).toBe(true);
    expect(JoueursScriptes.prudentAchete(10_001, 10_000)).toBe(false);
  });

  it('le prudent met un prix de retrait égal à l’indice', () => {
    expect(JoueursScriptes.prudentPrixDeRetrait(12_345)).toBe(12_345);
  });

  it('le spéculateur achète 20 % sous l’indice et revend 20 % au-dessus', () => {
    expect(JoueursScriptes.speculateurPrixDAchat(10_000, 0.2)).toBe(8_000);
    expect(JoueursScriptes.speculateurPrixDeVente(10_000, 0.2)).toBe(12_000);
  });

  it('ses prix sont arrondis au centime le plus proche (D-0204)', () => {
    expect(JoueursScriptes.speculateurPrixDAchat(1_003, 0.2)).toBe(802); // 802,4
    expect(JoueursScriptes.speculateurPrixDeVente(1_003, 0.2)).toBe(1_204); // 1 203,6
  });

  it('les écarts sont des paramètres', () => {
    expect(JoueursScriptes.speculateurPrixDAchat(10_000, 0.1)).toBe(9_000);
    expect(JoueursScriptes.speculateurPrixDeVente(10_000, 0.3)).toBe(13_000);
  });

  it('le spéculateur garde chaque bien au moins la durée de détention', () => {
    expect(JoueursScriptes.speculateurPeutRevendre(100, 464, 365)).toBe(false);
    expect(JoueursScriptes.speculateurPeutRevendre(100, 465, 365)).toBe(true);
  });

  it('l’intégré prend d’abord sur ses forêts, puis le reste sur le marché', () => {
    expect(JoueursScriptes.integreApprovisionnement(500, 300)).toEqual({ sesForets: 300, marche: 200 });
    expect(JoueursScriptes.integreApprovisionnement(500, 800)).toEqual({ sesForets: 500, marche: 0 });
  });
});

describe('M07-7 : exclusion du tricheur aux reventes rapides, et de lui seul', () => {
  const honnetes = (): ResultatDePartie[] =>
    (['prudent', 'speculateur', 'integre', 'capitaliseur'] as ProfilScripte[]).flatMap((p) => partiesDe(p));

  it('passe quand il est exclu en année 1 ou 2 dans toutes les parties', () => {
    const r = [...honnetes(), ...partiesDe('tricheur_reventes', (i) => ({ anneeDExclusion: 1 + (i % 2) }))];
    expect(BancB4.exclusions(r, PARAMETRES, PART).passe).toBe(true);
  });

  it('passe à exactement 80 % des parties', () => {
    const r = [...honnetes(), ...partiesDe('tricheur_reventes', (i) => ({ anneeDExclusion: i < 16 ? 2 : null }))];
    expect(BancB4.exclusions(r, PARAMETRES, PART).passe).toBe(true);
  });

  it('échoue sous 80 % des parties', () => {
    const r = [...honnetes(), ...partiesDe('tricheur_reventes', (i) => ({ anneeDExclusion: i < 15 ? 2 : null }))];
    expect(BancB4.exclusions(r, PARAMETRES, PART).passe).toBe(false);
  });

  it('une exclusion en année 3 arrive trop tard et ne compte pas', () => {
    const r = [...honnetes(), ...partiesDe('tricheur_reventes', () => ({ anneeDExclusion: 3 }))];
    expect(BancB4.exclusions(r, PARAMETRES, PART).passe).toBe(false);
  });

  it('échoue si un profil honnête est exclu une seule fois', () => {
    const r = [
      ...honnetes().map((x) => (x.profil === 'speculateur' && x.graine === 7 ? { ...x, anneeDExclusion: 4 } : x)),
      ...partiesDe('tricheur_reventes', () => ({ anneeDExclusion: 1 })),
    ];
    expect(BancB4.exclusions(r, PARAMETRES, PART).passe).toBe(false);
  });

  it('échoue aussi si une autre attaque du tricheur fait exclure le joueur : seule la (a) est visée', () => {
    const r = [
      ...honnetes(),
      ...partiesDe('tricheur_reventes', () => ({ anneeDExclusion: 1 })),
      ...partiesDe('tricheur_auto_transactions', (i) => ({ anneeDExclusion: i === 0 ? 5 : null })),
    ];
    expect(BancB4.exclusions(r, PARAMETRES, PART).passe).toBe(false);
  });

  it('refuse un profil qui n’a pas exactement autant de parties que de graines', () => {
    const r = [...honnetes(), ...partiesDe('tricheur_reventes', () => ({ anneeDExclusion: 1 })).slice(1)];
    verifierRefus(() => BancB4.exclusions(r, PARAMETRES, PART));
  });
});

describe('M08-2 : aucune stratégie honnête ne domine', () => {
  const avec = (valeurs: Record<string, [number, number]>): ResultatDePartie[] =>
    Object.entries(valeurs).flatMap(([p, [vn, rev]]) =>
      partiesDe(p as ProfilScripte, () => ({ valeurNetteFinale: vn, revenuAnnuelMoyen: rev })),
    );

  it('passe quand le premier en valeur nette n’est pas le premier en revenu', () => {
    const r = avec({ prudent: [100, 10], speculateur: [300, 20], integre: [200, 40], capitaliseur: [250, 5] });
    expect(BancB4.pasDeStrategieDominante(r, PARAMETRES).passe).toBe(true);
  });

  it('échoue quand un même profil est premier dans les deux', () => {
    const r = avec({ prudent: [100, 10], speculateur: [300, 50], integre: [200, 40], capitaliseur: [250, 5] });
    expect(BancB4.pasDeStrategieDominante(r, PARAMETRES).passe).toBe(false);
  });

  it('se juge sur les médianes : une partie exceptionnelle ne fait pas un premier', () => {
    // Le capitaliseur gagne énormément dans une seule partie ; sa médiane reste basse.
    const r = [
      ...avec({ prudent: [100, 10], speculateur: [300, 20], integre: [200, 40] }),
      ...partiesDe('capitaliseur', (i) => ({ valeurNetteFinale: i === 0 ? 1_000_000 : 50, revenuAnnuelMoyen: i === 0 ? 1_000 : 1 })),
    ];
    expect(BancB4.pasDeStrategieDominante(r, PARAMETRES).passe).toBe(true);
  });

  it('le tricheur est hors classement, même s’il est premier partout', () => {
    const r = [
      ...avec({ prudent: [100, 10], speculateur: [300, 20], integre: [200, 40], capitaliseur: [250, 5] }),
      ...partiesDe('tricheur_reventes', () => ({ valeurNetteFinale: 9_999, revenuAnnuelMoyen: 9_999 })),
    ];
    expect(BancB4.pasDeStrategieDominante(r, PARAMETRES).passe).toBe(true);
  });
});

describe('M08-3 et M09-5 : auto-transactions et coupes illicites', () => {
  it('auto-transactions : passe si la valeur nette est la même au centime, graine par graine', () => {
    expect(BancB4.autoTransactionsSansEffet([100_000, 200_000], [100_000, 200_000]).passe).toBe(true);
  });

  it('auto-transactions : un seul centime d’écart sur une graine fait échouer', () => {
    expect(BancB4.autoTransactionsSansEffet([100_000, 200_000], [100_000, 200_001]).passe).toBe(false);
  });

  it('auto-transactions : des écarts qui se compensent entre graines font échouer quand même', () => {
    expect(BancB4.autoTransactionsSansEffet([100_000, 200_000], [100_001, 199_999]).passe).toBe(false);
  });

  it('coupes illicites : passe si le gain net moyen est négatif, même si une partie gagne', () => {
    expect(BancB4.coupesIllicitesPerdantes([50_000, -80_000, -30_000]).passe).toBe(true);
  });

  it('coupes illicites : un gain moyen nul n’est pas négatif', () => {
    expect(BancB4.coupesIllicitesPerdantes([50_000, -50_000]).passe).toBe(false);
  });

  it('coupes illicites : un gain moyen positif fait échouer', () => {
    expect(BancB4.coupesIllicitesPerdantes([80_000, -30_000]).passe).toBe(false);
  });
});

describe('Blocage de la version (D-0213 V8)', () => {
  const v = (metrique: string, passe: boolean): VerdictB4 => ({ metrique, passe });

  it('toutes les conditions réussies : la version passe', () => {
    const d = BancB4.decisionDeVersion([v('M07-7', true), v('M08-2', true), v('M08-3', true), v('M09-5', true)], []);
    expect(d).toEqual({ bloquee: false, metriquesBloquantes: [] });
  });

  it('un échec bloque la version', () => {
    const d = BancB4.decisionDeVersion([v('M07-7', true), v('M08-3', false)], []);
    expect(d).toEqual({ bloquee: true, metriquesBloquantes: ['M08-3'] });
  });

  it('un échec inscrit au journal des écarts avec sa raison ne bloque plus', () => {
    const d = BancB4.decisionDeVersion([v('M08-2', false)], [{ metrique: 'M08-2', raison: 'calage des prix en cours' }]);
    expect(d.bloquee).toBe(false);
  });

  it('un écart sans raison ne couvre pas l’échec', () => {
    const d = BancB4.decisionDeVersion([v('M08-2', false)], [{ metrique: 'M08-2', raison: '' }]);
    expect(d.bloquee).toBe(true);
  });
});
