/** Droit de priorité sous 4 ha (D-0304 P5). */
import { describe, expect, it } from 'vitest';
import { Reglementation } from './branchement';

describe('Titulaire tiré au sort sous 4 ha [D-0304 P5]', () => {
  it('voisin, commune et État, à parts égales', () => {
    const comptes: Record<string, number> = {};
    for (let i = 0; i < 300; i++) {
      const t = Reglementation.titulaireTireAuSort(i / 300);
      comptes[t] = (comptes[t] ?? 0) + 1;
    }
    expect(comptes).toEqual({ voisins: 100, commune: 100, etat: 100 });
  });
});
