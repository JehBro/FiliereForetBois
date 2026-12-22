import { describe, expect, it } from 'vitest';
import { doitAvoirUnPsg, ecartsDuBassin, surfaceDeLUnite, vendreDesParcelles, type Bassin } from './bassin';

const HA = 10_000;

// Deux propriétés ; l'unité 1 du vendeur couvre la parcelle 1 en entier et la parcelle 2 en partie.
function bassinDeTest(): Bassin<{ volume: number }> {
  return {
    proprietes: [
      { id: 1, proprietaire: 10 },
      { id: 2, proprietaire: 20 },
    ],
    parcelles: [
      { id: 1, propriete: 1, surface: 3 * HA },
      { id: 2, propriete: 1, surface: 5 * HA },
      { id: 3, propriete: 2, surface: 1 * HA },
    ],
    unites: [
      { id: 1, propriete: 1, typeDePeuplement: 'futaie_reguliere_resineux', couvertures: [{ parcelle: 1, surface: 3 * HA }, { parcelle: 2, surface: 2 * HA }], etatParHectare: { volume: 250 } },
      { id: 2, propriete: 1, typeDePeuplement: 'taillis', couvertures: [{ parcelle: 2, surface: 3 * HA }], etatParHectare: { volume: 80 } },
    ],
    prochaineUnite: 3,
  };
}

describe('bassin [D-0191, D-0198]', () => {
  it('un bassin cohérent ne montre aucun écart', () => {
    expect(ecartsDuBassin(bassinDeTest())).toEqual([]);
  });

  it('une parcelle couverte au-delà de sa surface est signalée [K2]', () => {
    const b = bassinDeTest();
    b.unites[1].couvertures[0].surface = 4 * HA;
    expect(ecartsDuBassin(b)).toContain('parcelle 2 : couverte au-delà de sa surface');
  });

  it('une unité ne couvre que des parcelles de sa propriété [K2]', () => {
    const b = bassinDeTest();
    b.unites[1].couvertures.push({ parcelle: 3, surface: HA });
    expect(ecartsDuBassin(b)).toContain('unité 2 : parcelle 3 d\'une autre propriété');
  });

  it('une vente qui coupe une unité en crée une chez l\'acheteur, même type, même état à l\'hectare [K3]', () => {
    const apres = vendreDesParcelles(bassinDeTest(), [1], 2);
    const gardee = apres.unites.find((u) => u.id === 1)!;
    const creee = apres.unites.find((u) => u.id === 3)!;
    expect(surfaceDeLUnite(gardee)).toBe(2 * HA);
    expect(creee).toMatchObject({ propriete: 2, typeDePeuplement: 'futaie_reguliere_resineux', etatParHectare: { volume: 250 } });
    expect(surfaceDeLUnite(creee)).toBe(3 * HA);
    expect(ecartsDuBassin(apres)).toEqual([]);
  });

  it('une unité entièrement vendue change de propriété sans être coupée', () => {
    const apres = vendreDesParcelles(bassinDeTest(), [1, 2], 2);
    expect(apres.unites.map((u) => [u.id, u.propriete])).toEqual([[1, 2], [2, 2]]);
    expect(apres.prochaineUnite).toBe(3);
  });

  it('une vente de parcelles de deux propriétés, ou à soi-même, est refusée', () => {
    expect(() => vendreDesParcelles(bassinDeTest(), [1, 3], 2)).toThrow(/une seule propriété/);
    expect(() => vendreDesParcelles(bassinDeTest(), [1], 1)).toThrow(/celle du vendeur/);
  });

  it('un PSG est obligatoire à partir du seuil [K5]', () => {
    expect(doitAvoirUnPsg(bassinDeTest(), 1, 8)).toBe(true);
    expect(doitAvoirUnPsg(bassinDeTest(), 1, 20)).toBe(false);
  });
});
