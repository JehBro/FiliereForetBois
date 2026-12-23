import { describe, expect, it } from 'vitest';
import { clesARetirer, lire, preparer } from './rangement';

// Un stockage en mémoire, réduit à ce que le rangement utilise.
const stockage = (valeurs: Record<string, Uint8Array>) =>
  ({ get: async (noms: string[]) => new Map(noms.filter((n) => n in valeurs).map((n) => [n, valeurs[n]])) }) as unknown as DurableObjectStorage;

// Du bruit : il ne se compresse presque pas, donc il faut plusieurs morceaux.
const grosEtat = { nombres: Array.from({ length: 400_000 }, (_, i) => (i * 2_654_435_761) % 4_294_967_296) };

describe('rangement d\'un état de partie', () => {
  it('un état se relit tel qu\'il a été rangé, même en plusieurs morceaux', async () => {
    const { casier, valeurs } = await preparer('etat', grosEtat);
    expect(casier.morceaux).toBeGreaterThan(1);
    expect(Math.max(...Object.values(valeurs).map((v) => v.length))).toBeLessThanOrEqual(1_000_000);
    expect(await lire(stockage(valeurs), casier)).toEqual(grosEtat);
  });

  it('un morceau manquant se voit, au lieu de rendre un état faux', async () => {
    const { casier, valeurs } = await preparer('etat', grosEtat);
    delete valeurs['etat:0'];
    await expect(lire(stockage(valeurs), casier)).rejects.toThrow(/morceaux sur/);
  });

  it('seuls les morceaux qui ne servent plus sont retirés', () => {
    const garde = { nom: 'photo:30', morceaux: 1 };
    expect(clesARetirer([{ nom: 'etat:60', morceaux: 2 }, garde], [{ nom: 'etat:90', morceaux: 1 }, garde])).toEqual(['etat:60:0', 'etat:60:1']);
  });
});
