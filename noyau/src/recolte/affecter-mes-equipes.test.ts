// Les équipes du joueur et ses chantiers (D-0235 E4, U-0149). Tests du développeur.

import { describe, expect, it } from 'vitest';
import { depuisM3 } from '../foret/grandeurs';
import { affecterMesEquipes, type Chantier } from './exploitation';

const chantier = (id: number, entreEnFile: number, equipe?: number): Chantier => ({ id, region: 'r', chaine: 'manuelle', entreEnFile, volumeRestant: depuisM3(100), ...(equipe === undefined ? {} : { equipe }) });
const EQUIPES = [{ id: -1, chaine: 'manuelle' as const }, { id: -2, chaine: 'cheval' as const }];
const affecter = (chantiers: Chantier[], reserves?: Map<number, number>) => Object.fromEntries(affecterMesEquipes(chantiers, EQUIPES, () => true, reserves).map((c) => [c.id, c.equipe]));

describe('affecter mes équipes', () => {
  it('sans choix du joueur, la première libre prend le plus ancien', () => {
    expect(affecter([chantier(1, 5), chantier(2, 3), chantier(3, 9)])).toEqual({ 2: -1, 1: -2, 3: undefined });
  });

  it('l\'équipe choisie prend son chantier avant un plus ancien', () => {
    expect(affecter([chantier(1, 5), chantier(2, 3), chantier(3, 9)], new Map([[3, -1]]))).toEqual({ 3: -1, 2: -2, 1: undefined });
  });

  it('un chantier attend son équipe, même si une autre est libre', () => {
    expect(affecter([chantier(1, 1, -1), chantier(2, 3)], new Map([[2, -1]]))).toEqual({ 1: -1, 2: undefined });
  });

  it('une équipe qui n\'est plus là ne retient rien', () => {
    expect(affecter([chantier(2, 3)], new Map([[2, -7]]))).toEqual({ 2: -1 });
  });
});
