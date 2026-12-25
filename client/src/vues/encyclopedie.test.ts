import { describe, expect, it } from 'vitest';
import type { Notion, Terme } from '../../../noyau/src/encyclopedie/encyclopedie';
import { Encyclopedie, sourceEtAdresse } from './encyclopedie';

const notion = (id: string, plus: Partial<Notion> = {}): Notion => ({ id, titre: id, domaine: 1, disciplines: ['techniques'], textes: { sensibilisation: 'x' }, sources: ['s'], statut: 'publiee', ...plus });
const terme = (reference: string, vers: string, ...formes: string[]): Terme => ({ reference, definition: '', notion: vers, variantes: formes.map((forme) => ({ forme, source: 's' })) });

const encyclopedie = new Encyclopedie({
  notions: [notion('grume', { disciplines: ['techniques', 'economie'] }), notion('eclaircie'), notion('bois'), notion('bois_rond'), notion('cachee', { statut: 'relue' }), notion('vide', { textes: {} })],
  termes: [terme('Grume', 'grume', 'bille'), terme('Éclaircie', 'eclaircie'), terme('Bois', 'bois'), terme('Bois rond', 'bois_rond'), terme('Cachée', 'cachee'), terme('Vide', 'vide')],
});
const cliquables = (texte: string) => encyclopedie.decouper(texte).filter((m) => m.notion !== null).map((m) => [m.texte, m.notion]);

describe('encyclopédie dans le jeu (V12)', () => {
  it('une fiche vide ou non publiée ne se voit nulle part', () => {
    expect(encyclopedie.notions.map((n) => n.id)).toEqual(['grume', 'eclaircie', 'bois', 'bois_rond']);
    expect(cliquables('une cachée et une vide')).toEqual([]);
    expect(encyclopedie.index('cach')).toEqual([]);
    expect(new Encyclopedie({ notions: [notion('a', { statut: 'brouillon' })], termes: [] }).estVide()).toBe(true);
  });

  it('les mots se reconnaissent sans accent, au pluriel, et une seule fois', () => {
    expect(cliquables('Deux eclaircies, puis une éclaircie.')).toEqual([['eclaircies', 'eclaircie']]);
    expect(cliquables('Le bois rond, le bois scié')).toEqual([['bois rond', 'bois_rond'], ['bois', 'bois']]);
    expect(cliquables('Il a déboisé, boisson, billes')).toEqual([['billes', 'grume']]);
  });

  it('découper ne perd aucune lettre', () => {
    for (const texte of ['', 'Le Bois', 'œuf, bois : 12 m³', 'À l’éclaircie']) expect(encyclopedie.decouper(texte).map((m) => m.texte).join('')).toBe(texte);
  });

  it('la recherche trouve aussi les variantes ; l\'index thématique range par discipline', () => {
    expect(encyclopedie.index('BILL')).toEqual([{ forme: 'bille', renvoieA: 'Grume', estUneVariante: true, notion: 'grume' }]);
    expect(encyclopedie.parDiscipline().map((d) => [d.nom, d.notions.length])).toEqual([['Économie', 1], ['Techniques', 4]]);
  });

  it('l\'adresse d\'une source se détache de son texte', () => {
    expect(sourceEtAdresse('IGN, Mémento, https://exemple.fr/a.')).toEqual({ texte: 'IGN, Mémento, .', adresse: 'https://exemple.fr/a' });
    expect(sourceEtAdresse('IGN')).toEqual({ texte: 'IGN', adresse: null });
  });
});
