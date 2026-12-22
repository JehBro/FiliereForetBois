import { describe, expect, it } from 'vitest';
import { rattraper, recevoirCommande, type Noyau, type Partie } from './serveur-de-partie';

const noyau: Noyau<number, number> = { avancerUnJour: (n) => n + 1, vue: (_a, n) => n, empreinte: String };
const partie = (): Partie<number> => ({ etat: 0, jourCalcule: 10, journal: [], photos: [{ jour: 10, etat: 0 }], essai: false });

describe('serveur de partie : cas limites', () => {
  it('refuse une commande pour un jour déjà calculé, ou reçue deux fois', () => {
    expect(() => recevoirCommande(partie(), { id: 1, acteur: 'a', jour: 10, contenu: null })).toThrow(/déjà calculé/);
    const p = recevoirCommande(partie(), { id: 1, acteur: 'a', jour: 11, contenu: null });
    expect(() => recevoirCommande(p, { id: 1, acteur: 'a', jour: 12, contenu: null })).toThrow(/déjà reçue/);
  });

  it('refuse un budget ou un intervalle de photo nul', () => {
    expect(() => rattraper(partie(), 20, 0, noyau, 30)).toThrow(RangeError);
    expect(() => rattraper(partie(), 20, 5, noyau, 0)).toThrow(RangeError);
  });

  it('une date cible dans le passé ne recule pas la partie', () => {
    expect(rattraper(partie(), 5, 5, noyau, 30).jourCalcule).toBe(10);
  });
});
