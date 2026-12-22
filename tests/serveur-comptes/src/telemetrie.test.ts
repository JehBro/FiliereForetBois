/**
 * Télémétrie agrégée (D-0118, D-0120, D-0170 M11).
 *
 * Elle mesure des métriques de décision et des métriques usuelles, sans aucun
 * identifiant, réservées à l'éditeur, et ne garde rien plus de 25 mois : c'est
 * ce qui l'exempte de bandeau de cookies. Les difficultés de jeu (D-0209 R7)
 * sont déjà comptées dans `journal-technique.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { Telemetrie } from './branchement';
import type { Mesure } from './contrat';
import { MINUTE, verifierRefus } from './fixtures';

const MAINTENANT = Date.UTC(2028, 5, 15); // 15 juin 2028
const ilYA = (mois: number) => Date.UTC(2028, 5 - mois, 15);

describe('Mesurer sans identifier (D-0120, M11)', () => {
  it('une mesure ne garde que sa sorte, son instant et sa valeur', () => {
    const m = Telemetrie.mesurer([], 'retour_du_joueur', MAINTENANT, 90 * MINUTE);
    expect(m).toHaveLength(1);
    expect(Object.keys(m[0]).sort()).toEqual(['instant', 'sorte', 'valeur']);
    expect(m[0]).toEqual({ sorte: 'retour_du_joueur', instant: MAINTENANT, valeur: 90 * MINUTE });
  });

  it('les quatre sortes de D-0118 se mesurent : retours, décisions après un retour, consignes avant départ, sessions', () => {
    let m: Mesure[] = [];
    for (const sorte of ['retour_du_joueur', 'decision_apres_retour', 'consignes_avant_depart', 'session'] as const) {
      m = Telemetrie.mesurer(m, sorte, MAINTENANT);
    }
    expect(m.map((x) => x.sorte)).toEqual(['retour_du_joueur', 'decision_apres_retour', 'consignes_avant_depart', 'session']);
  });
});

describe('Statistiques réservées à l’éditeur (D-0120)', () => {
  const mesures: Mesure[] = [
    { sorte: 'retour_du_joueur', instant: MAINTENANT, valeur: 60 * MINUTE },
    { sorte: 'retour_du_joueur', instant: MAINTENANT, valeur: 120 * MINUTE },
    { sorte: 'session', instant: MAINTENANT },
    { sorte: 'session', instant: MAINTENANT },
    { sorte: 'session', instant: MAINTENANT },
  ];

  it('un administrateur lit des nombres et des moyennes par sorte', () => {
    const s = Telemetrie.statistiques(mesures, 'administrateur');
    expect(s.retour_du_joueur).toEqual({ nombre: 2, moyenne: 90 * MINUTE });
    expect(s.session).toEqual({ nombre: 3 });
  });

  it('un joueur ne peut pas les lire', () => {
    verifierRefus(() => Telemetrie.statistiques(mesures, 'joueur'));
  });
});

describe('Conservation de 25 mois au plus (D-0170 M11)', () => {
  const mesures: Mesure[] = [
    { sorte: 'session', instant: ilYA(26) },
    { sorte: 'session', instant: ilYA(24) },
    { sorte: 'session', instant: ilYA(1) },
  ];

  it('efface les mesures de plus de 25 mois, garde les autres', () => {
    expect(Telemetrie.purger(mesures, MAINTENANT, 25).map((m) => m.instant)).toEqual([ilYA(24), ilYA(1)]);
  });

  it('une durée plus courte efface davantage', () => {
    expect(Telemetrie.purger(mesures, MAINTENANT, 12).map((m) => m.instant)).toEqual([ilYA(1)]);
  });

  it('refuse une durée de conservation de plus de 25 mois', () => {
    verifierRefus(() => Telemetrie.purger(mesures, MAINTENANT, 26));
  });
});
