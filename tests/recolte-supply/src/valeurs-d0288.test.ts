/** Bois d'industrie, câble et desserte de départ (D-0288 P7, P9). Paramètres 2026-12-23.17. */
import { describe, expect, it } from 'vitest';
import { Recolte } from './branchement';

describe('Bois d’industrie et d’énergie [D-0288 P7]', () => {
  it('sous 20 cm en résineux, sous 30 cm en feuillus', () => {
    expect(Recolte.destinationDuBois(18, 'resineux', false, true)).toBe('industrie_energie');
    expect(Recolte.destinationDuBois(25, 'resineux', false, true)).toBe('sciage');
    expect(Recolte.destinationDuBois(25, 'feuillus', false, true)).toBe('industrie_energie');
    expect(Recolte.destinationDuBois(35, 'feuillus', false, true)).toBe('sciage');
  });

  it('taillis et essences non sciées vont toujours à l’industrie', () => {
    expect(Recolte.destinationDuBois(40, 'feuillus', true, true)).toBe('industrie_energie');
    expect(Recolte.destinationDuBois(40, 'feuillus', false, false)).toBe('industrie_energie');
  });

  it('un prix à la tonne, bord de route (D-0328) : ici, un prix d’essai', () => {
    expect(Recolte.prixBoisIndustrieParTonne()).toBe(40);
  });
});

describe('Câble et desserte de départ [D-0288 P9]', () => {
  it('câble au-delà de 30 % de pente, seulement sans piste à portée de treuil (D-0301)', () => {
    expect(Recolte.cableNecessaire(35, false)).toBe(true);
    expect(Recolte.cableNecessaire(30, false)).toBe(true); // la classe qui commence à 30 % compte comme « au-delà » (D-0292 P9)
    expect(Recolte.cableNecessaire(25, false)).toBe(false);
  });

  it('au-delà de 30 % avec une piste ou une route proche : mécanisé, pas de câble (D-0301)', () => {
    expect(Recolte.cableNecessaire(35, true)).toBe(false);
  });

  it('route empierrée si facile, piste si moyenne, aucune au-delà', () => {
    expect(Recolte.desserteDeDepart('facile')).toBe('route_empierree');
    expect(Recolte.desserteDeDepart('moyenne')).toBe('piste');
    expect(Recolte.desserteDeDepart('difficile')).toBe('aucune');
    expect(Recolte.desserteDeDepart('tres_difficile')).toBe('aucune');
  });
});
