import { describe, expect, it } from 'vitest';
import { ecransExpliques, etapesDuTutoriel } from './tutoriels';
import { objectifsSuivis, PISTES, resumeDesObjectifs, rolesDEntree } from './objectifs';

describe('panneau d’objectifs, V17 [D-0260, D-0266]', () => {
  it('le premier objectif non atteint est en cours, les suivants attendent', () => {
    expect(objectifsSuivis('scieur', ['acheter_petite_scierie']).map((o) => o.etat)).toEqual(['atteint', 'en_cours', 'a_venir', 'a_venir']);
  });

  it('un objectif atteint en avance reste coché, sans changer l’ordre', () => {
    expect(objectifsSuivis('transporteur', ['remplir_une_semaine']).map((o) => o.etat)).toEqual(['en_cours', 'a_venir', 'atteint', 'a_venir']);
  });

  it('replié, une seule ligne : l’objectif en cours', () => {
    expect(resumeDesObjectifs(objectifsSuivis('proprietaire', []))).toEqual({ rang: 'Objectif 1 sur 4', texte: 'Acheter une première forêt' });
  });

  it('quand les quatre sont atteints, il le dit', () => {
    const tous = objectifsSuivis('exploitant', []).map((o) => o.id);
    expect(resumeDesObjectifs(objectifsSuivis('exploitant', tous)).texte).toBe('Atteints : essayez un autre métier');
  });

  it('le tutoriel guidé fait acheter, commander une coupe, puis vendre (D-0252)', () => {
    const suivis = objectifsSuivis('tutoriel', ['acheter_foret']);
    expect(suivis.map((o) => [o.id, o.etat])).toEqual([['acheter_foret', 'atteint'], ['commander_coupe', 'en_cours'], ['vendre_premiere_coupe', 'a_venir']]);
    for (const { ou } of suivis) expect(ou).not.toContain('n’existe pas');
  });

  it('chaque écran expliqué a des étapes, un autre n’en a pas', () => {
    for (const ecran of ecransExpliques()) expect(etapesDuTutoriel(ecran).length).toBeGreaterThan(0);
    expect(etapesDuTutoriel('Mode test')).toEqual([]);
  });

  it('la carte libre n’a pas encore d’objectifs : le registre ne les nomme pas (R-27)', () => {
    expect(objectifsSuivis('commune', [])).toEqual([]);
  });

  it('on peut suivre chacun des cinq métiers, le tutoriel ou la carte libre', () => {
    expect(PISTES.map((p) => p.piste).sort()).toEqual([...rolesDEntree(), 'commune', 'tutoriel'].sort());
  });
});
