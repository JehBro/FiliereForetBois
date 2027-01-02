/** Portée d'une fiche : niveau × format (D-0396). */
import { describe, expect, it } from 'vitest';
import { Encyclopedie } from './branchement';
import type { Fiche } from './contrat';

const fiche = (niveau: Fiche['niveau'], format: Fiche['format'], notion = 'eclaircie'): Fiche => ({ notion, niveau, format, texte: '…' });

describe('Formats des fiches [D-0396]', () => {
  it('trois formats : info-bulle, fiche rapide, développement', () => {
    expect([...Encyclopedie.formats()].sort()).toEqual(['developpement', 'fiche_rapide', 'info_bulle']);
  });

  it('les quatre niveaux de D-0050 restent', () => {
    expect([...Encyclopedie.niveaux()].sort()).toEqual(['bts', 'college', 'master', 'sensibilisation']);
  });

  it('même notion et même niveau en trois formats : trois fiches distinctes', () => {
    const fiches = [fiche('college', 'info_bulle'), fiche('college', 'fiche_rapide'), fiche('college', 'developpement')];
    expect(Encyclopedie.fichesEnDouble(fiches)).toEqual([]);
  });

  it('même notion, même format, niveaux différents : pas de doublon', () => {
    expect(Encyclopedie.fichesEnDouble([fiche('college', 'fiche_rapide'), fiche('master', 'fiche_rapide')])).toEqual([]);
  });

  it('même case notion × niveau × format : la seconde est en double', () => {
    const seconde = { ...fiche('bts', 'developpement'), texte: 'autre' };
    expect(Encyclopedie.fichesEnDouble([fiche('bts', 'developpement'), seconde])).toEqual([seconde]);
  });
});

describe('Liens internes [CONTRAT PROPOSÉ, PR 98 architecture]', () => {
  it('lit les liens `[texte](notion:identifiant)` et ignore les liens web', () => {
    const texte = 'Une [éclaircie](notion:eclaircie) réduit la densité ; voir [le site](https://exemple.fr) et [le martelage](notion:martelage).';
    expect(Encyclopedie.liensInternes(texte)).toEqual([
      { texte: 'éclaircie', notion: 'eclaircie' },
      { texte: 'le martelage', notion: 'martelage' },
    ]);
  });
});
