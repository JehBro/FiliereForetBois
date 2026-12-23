/**
 * Lot T11 · Encyclopédie (couche C7). Pédagogie consultable depuis le jeu et en site public.
 * [CONTRAT PROPOSÉ] pour la forme ; le contenu vient des décisions citées sur chaque test.
 */
import { describe, expect, it } from 'vitest';
import { Encyclopedie } from './branchement';
import type { Notion, Terme } from './contrat';

function notion(id: string, modif: Partial<Notion> = {}): Notion {
  return {
    id,
    titre: id,
    domaine: 3,
    disciplines: ['ecologie'],
    textes: { sensibilisation: 'Texte simple.' },
    sources: ['S-0034'],
    statut: 'publiee',
    ...modif,
  };
}

describe('Plan : 13 domaines, étiquettes de discipline et de niveau [D-0075, B-0003]', () => {
  it('13 domaines, de l’arbre au lexique, dans cet ordre', () => {
    const d = Encyclopedie.domaines();
    expect(d).toHaveLength(13);
    expect(d[0]).toBe('L’arbre');
    expect(d[2]).toBe('Peuplements et sylvicultures');
    expect(d[7]).toBe('La scierie');
    expect(d[12]).toBe('Lexique et vocabulaires');
  });

  it('six disciplines et quatre niveaux pour filtrer', () => {
    expect([...Encyclopedie.disciplines()].sort()).toEqual(['biologie', 'droit', 'ecologie', 'economie', 'histoire', 'techniques']);
    expect(Encyclopedie.niveaux()).toEqual(['sensibilisation', 'college', 'bts', 'master']);
  });

  it('les renvois comprennent « s’oppose à », pour exposer les débats sans vainqueur', () => {
    expect(Encyclopedie.relations()).toContain('s_oppose_a');
    expect(Encyclopedie.relations()).toContain('illustre');
  });

  it('on filtre par domaine, par discipline et par niveau', () => {
    const notions = [
      notion('futaie-jardinee', { disciplines: ['ecologie', 'techniques'], textes: { sensibilisation: 'a', bts: 'b' } }),
      notion('ligne-de-sciage', { domaine: 8, disciplines: ['techniques'] }),
      notion('prix-du-bois', { domaine: 7, disciplines: ['economie'] }),
    ];
    expect(Encyclopedie.filtrer(notions, { domaine: 8 }).map((n) => n.id)).toEqual(['ligne-de-sciage']);
    expect(Encyclopedie.filtrer(notions, { discipline: 'techniques' }).map((n) => n.id)).toEqual(['futaie-jardinee', 'ligne-de-sciage']);
    expect(Encyclopedie.filtrer(notions, { niveau: 'bts' }).map((n) => n.id)).toEqual(['futaie-jardinee']);
  });
});

describe('Index pour l’exploration transversale [D-0075]', () => {
  const termes = (): Terme[] => [
    { reference: 'dosse', definition: 'première planche', notion: 'debit', variantes: [{ forme: 'croûte', region: 'Est', source: 'S-0100' }] },
    { reference: 'grume', definition: 'tronc abattu', notion: 'grume', variantes: [] },
  ];

  it('l’index alphabétique contient les termes et leurs variantes, rangés à la française', () => {
    expect(Encyclopedie.indexAlphabetique(termes()).map((e) => e.forme)).toEqual(['croûte', 'dosse', 'grume']);
  });

  it('une variante renvoie à son terme de référence', () => {
    const croute = Encyclopedie.indexAlphabetique(termes()).find((e) => e.forme === 'croûte')!;
    expect(croute).toEqual({ forme: 'croûte', renvoieA: 'dosse', estUneVariante: true });
  });

  it('l’index thématique range les notions par étiquette de discipline', () => {
    const idx = Encyclopedie.indexThematique([notion('a', { disciplines: ['droit'] }), notion('b', { disciplines: ['droit', 'histoire'] })]);
    expect(idx.droit).toEqual(['a', 'b']);
    expect(idx.histoire).toEqual(['b']);
  });

  it('les renvois mènent aux notions citées', () => {
    const toutes = [notion('a', { renvois: [{ relation: 'voir_aussi', vers: 'b' }] }), notion('b'), notion('c')];
    expect(Encyclopedie.renvoisDe(toutes[0]!, toutes).map((n) => n.id)).toEqual(['b']);
  });
});

describe('Mots cliquables et niveaux [U-0067, D-0167 P1]', () => {
  it('seuls les niveaux remplis sont proposés', () => {
    expect(Encyclopedie.niveauxProposes(notion('a', { textes: { sensibilisation: 'x', college: '', master: 'y' } }))).toEqual(['sensibilisation', 'master']);
  });

  it('un lien vers une fiche sans contenu n’est pas cliquable', () => {
    expect(Encyclopedie.lienCliquable(notion('vide', { textes: {} }))).toBe(false);
    expect(Encyclopedie.lienCliquable(undefined)).toBe(false);
    expect(Encyclopedie.lienCliquable(notion('pleine'))).toBe(true);
  });

  it('un lien vers une fiche non publiée n’est pas cliquable pour le joueur', () => {
    expect(Encyclopedie.lienCliquable(notion('brouillon', { statut: 'brouillon' }))).toBe(false);
  });

  it('chaque niveau renvoie à un repère réel : cycles 3 et 4, BTSA GF, sources scientifiques', () => {
    expect(Encyclopedie.repereDuNiveau('college')).toMatch(/cycles 3 et 4/);
    expect(Encyclopedie.repereDuNiveau('bts')).toMatch(/BTSA GF/);
    expect(Encyclopedie.repereDuNiveau('master')).toMatch(/sources scientifiques/);
    expect(Encyclopedie.repereDuNiveau('sensibilisation')).toBeNull();
  });
});

describe('Rédaction et relecture [U-0069, D-0167 P3, D-0168]', () => {
  it('seules les fiches publiées sont visibles des joueurs', () => {
    const n = [notion('a', { statut: 'brouillon' }), notion('b', { statut: 'relue' }), notion('c')];
    expect(Encyclopedie.visiblesDesJoueurs(n).map((x) => x.id)).toEqual(['c']);
  });

  it('publier enregistre le relecteur sur la fiche', () => {
    const p = Encyclopedie.publier(notion('a', { statut: 'relue' }), 'fondateur');
    expect(p.statut).toBe('publiee');
    expect(p.relecteur).toBe('fondateur');
  });

  it('une notion publiée a au moins le niveau sensibilisation et une source [B-0003]', () => {
    expect(Encyclopedie.publiable(notion('ok'))).toBe(true);
    expect(Encyclopedie.publiable(notion('sans-source', { sources: [] }))).toBe(false);
    expect(Encyclopedie.publiable(notion('sans-sensibilisation', { textes: { bts: 'x' } }))).toBe(false);
  });

  it('jusqu’au lancement, c’est le fondateur qui relit et valide', () => {
    expect(Encyclopedie.peutValiderUneCorrection('fondateur', 'construction')).toBe(true);
    expect(Encyclopedie.peutValiderUneCorrection('relecteur_reconnu', 'construction')).toBe(false);
  });

  it('après le lancement, des relecteurs reconnus proposent et le fondateur valide', () => {
    expect(Encyclopedie.peutProposerUneCorrection('relecteur_reconnu', 'apres_lancement')).toBe(true);
    expect(Encyclopedie.peutValiderUneCorrection('relecteur_reconnu', 'apres_lancement')).toBe(false);
    expect(Encyclopedie.peutValiderUneCorrection('fondateur', 'apres_lancement')).toBe(true);
  });
});

describe('Lexique : variantes sourcées [U-0090]', () => {
  it('chaque variante cite sa source ou son témoin', () => {
    const base = { reference: 'dosse', definition: 'première planche', notion: 'debit' };
    expect(Encyclopedie.termeValide({ ...base, variantes: [{ forme: 'croûte', region: 'Est', source: 'S-0100' }] })).toBe(true);
    expect(Encyclopedie.termeValide({ ...base, variantes: [{ forme: 'flache', metier: 'scieur', temoin: 'cas Piveteau' }] })).toBe(true);
    expect(Encyclopedie.termeValide({ ...base, variantes: [{ forme: 'croûte', region: 'Est' }] })).toBe(false);
  });
});

describe('Ressources extérieures [D-0167 P2]', () => {
  it('une ressource dont la licence n’est pas libre est liée, jamais recopiée', () => {
    expect(Encyclopedie.integrationDUneRessource({ url: 'https://exemple.fr/cours', licenceLibre: false })).toBe('lien');
  });
});

describe('Site public sans compte [D-0076]', () => {
  it('une fiche publiée se lit sans être connecté', () => {
    expect(Encyclopedie.pageDuSitePublic('a', [notion('a')], false)?.id).toBe('a');
  });

  it('une fiche non publiée n’apparaît pas sur le site public', () => {
    expect(Encyclopedie.pageDuSitePublic('a', [notion('a', { statut: 'relue' })], false)).toBeNull();
  });
});
