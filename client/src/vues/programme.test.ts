import { describe, expect, it } from 'vitest';
import type { BoisDuBassin } from '../../../noyau/src/supply/consignes';
import { ACHATS_ILLISIBLES, CAMIONS_ILLISIBLES, champsDesCamions, lireLesAchats, lireLesCamions, prixDeLaSemaine, saisiesDesAchats, saisiesDesCamions } from './plans-du-joueur';
import { boutonPourFixer, intituleDeLaSemaine, lignesInscrites } from './programme';

const date = (jourDuMois: number) => ({ annee: 1, mois: 5, jourDuMois });
const SEMAINE = { lignes: null, proposition: [1, 2] };

describe('un plan tenu semaine par semaine (U-0147)', () => {
  it('en assisté la proposition est déjà inscrite ; à la main, rien', () => {
    expect(lignesInscrites('assiste', SEMAINE)).toEqual([1, 2]);
    expect(lignesInscrites('manuel', SEMAINE)).toEqual([]);
  });

  it('une semaine fixée garde ce que le joueur a voulu, même vide', () => {
    expect(lignesInscrites('assiste', { ...SEMAINE, lignes: [] })).toEqual([]);
    expect(intituleDeLaSemaine({ du: date(7), lignes: [] })).toContain('(fixée)');
    expect(boutonPourFixer('assiste', SEMAINE)).toBe('Valider cette semaine');
    expect(boutonPourFixer('assiste', { lignes: [] })).toBe('Fixer cette semaine');
  });

  it('les achats se relisent comme ils ont été proposés ; une ligne double se refuse', () => {
    const bois: BoisDuBassin = { essences: ['douglas'], classesDeDiametre: ['40'] };
    const lignes = [{ essence: 'douglas', classe: '40', volumeM3ParSemaine: 50, prixMaximalCentimesM3: 9_000 }];
    const saisies = saisiesDesAchats(lignes, bois);
    expect(lireLesAchats(saisies, bois)).toEqual(lignes);
    expect(lireLesAchats([], bois)).toEqual([]);
    expect(lireLesAchats([...saisies, ...saisies], bois)).toBe(ACHATS_ILLISIBLES);
    expect(lireLesAchats([{}], bois)).toBe(ACHATS_ILLISIBLES);
  });

  it('les camions : mêmes bois et jour réunis, pas plus que les places du jour, et leur prix', () => {
    const semaine = { jours: [{ numero: 133, jour: date(7), places: 3 }] };
    const voyages = { parcelles: [{ unite: 4, tarifCentimes: 30_000 }, { unite: 9, tarifCentimes: null }] } as unknown as Parameters<typeof prixDeLaSemaine>[1];
    const [une] = saisiesDesCamions([{ unite: 4, jour: 133, voyages: 1 }]);
    expect(lireLesCamions([une, { ...une, voyages: '2' }], semaine)).toEqual([{ unite: 4, jour: 133, voyages: 3 }]);
    expect(lireLesCamions([{ ...une, voyages: '4' }], semaine)).toBe(CAMIONS_ILLISIBLES);
    expect(lireLesCamions([{ ...une, voyages: '1,5' }], semaine)).toBe(CAMIONS_ILLISIBLES);
    expect(prixDeLaSemaine(lireLesCamions([une, une], semaine), voyages)).toContain('600');
    expect(prixDeLaSemaine([], voyages)).toContain('ne viendra pas');
    expect(champsDesCamions({ ...voyages, parcelles: [] }, semaine)[1].choix).toHaveLength(1);
  });
});
