/** Séchage : sec et vert, deux produits (D-0348 P2). La table vient d'un témoignage privé : ici, des nombres inventés. */
import { describe, expect, it } from 'vitest';
import { Marche } from './branchement';

const table = { construction: 0.6, menuiserie: 0.6, exterieur: 0.6, divers: 0.6, emballage: 0.2 };

describe('Séchage [D-0348 P2]', () => {
  it('la part de la demande qui part séchée dépend de la famille', () => {
    for (const f of ['construction', 'menuiserie', 'exterieur', 'divers']) expect(Marche.partDemandeSechee(f, table)).toBe(0.6);
    expect(Marche.partDemandeSechee('emballage', table)).toBe(0.2);
  });

  it('au départ, l’indice du sec vaut le prix vert plus l’énergie du séchage : 200 + 15 €/m³', () => {
    expect(Marche.indiceDeDepartDuSec(20_000, 1_500)).toBe(21_500);
  });
});
