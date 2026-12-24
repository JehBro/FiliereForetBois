import { describe, expect, it } from 'vitest';
import { mensualite } from '../economie/dette';
import { AUCUN_MOUVEMENT, inscrire } from './mouvements-du-joueur';

describe('argent du joueur, poste par poste (D-0270)', () => {
  it('un mois additionne chaque poste, et l\'année sépare entrées et sorties', () => {
    let m = inscrire(AUCUN_MOUVEMENT, 3, 'vente_de_bois', 500);
    m = inscrire(m, 20, 'vente_de_bois', 300);
    m = inscrire(m, 25, 'impots', -100);
    expect(m.parMois).toEqual([{ mois: 0, poste: 'vente_de_bois', montant: 800 }, { mois: 0, poste: 'impots', montant: -100 }]);
    expect(m.parAnnee).toEqual([{ annee: 1, entrees: 800, sorties: 100 }]);
  });

  it('le détail garde douze mois, les années restent', () => {
    let m = inscrire(AUCUN_MOUVEMENT, 0, 'impots', -100);
    m = inscrire(m, 334, 'impots', -100);
    expect(m.parMois).toHaveLength(2);
    m = inscrire(m, 365, 'impots', -100);
    expect(m.parMois.map((x) => x.mois)).toEqual([334, 365]);
    expect(m.parAnnee.map((a) => a.sorties)).toEqual([200, 100]);
  });
});

it('des mensualités constantes remboursent exactement le prêt et ses intérêts (U-0049)', () => {
  const [montant, taux, annees] = [10_000_000, 0.0384, 10];
  const echeance = mensualite(montant, taux, annees);
  let reste = montant;
  for (let mois = 0; mois < annees * 12; mois++) reste += (reste * taux) / 12 - echeance;
  expect(Math.abs(reste)).toBeLessThan(annees * 12);
  expect(mensualite(1_200_000, 0, 10)).toBe(10_000);
});
