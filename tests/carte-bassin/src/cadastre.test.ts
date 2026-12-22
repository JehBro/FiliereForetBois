/**
 * Cadastre et unités de gestion (D-0191, D-0198) : on achète et on vend des parcelles cadastrales ;
 * le type et l'état à l'hectare portent sur l'unité de gestion (D-0187, D-0188).
 */
import { describe, expect, it } from 'vitest';
import type { Bassin } from './contrat';
import { Cadastre } from './branchement';
import { HA, petitBassin, volumeTotal, type EtatDeTest } from './fixtures';

const unitesDe = (b: Bassin<EtatDeTest>, propriete: number) => b.unites.filter((u) => u.propriete === propriete);

describe('surfaces [D-0188, D-0191]', () => {
  it('la surface d\'une unité est la somme de ses couvertures', () => {
    expect(Cadastre.surfaceDeLUnite(petitBassin().unites[0])).toBe(6 * HA);
  });

  it('une propriété est l\'ensemble de ses parcelles cadastrales', () => {
    expect(Cadastre.surfaceDeLaPropriete(petitBassin(), 1)).toBe(10 * HA);
    expect(Cadastre.surfaceDeLaPropriete(petitBassin(), 2)).toBe(4 * HA);
  });
});

describe('vendre des parcelles cadastrales [D-0067, D-0191, D-0198 K3]', () => {
  it('les parcelles vendues passent à la propriété acheteuse', () => {
    const b = Cadastre.vendreDesParcelles(petitBassin(), [4], 3);
    expect(b.parcelles.find((p) => p.id === 4)!.propriete).toBe(3);
  });

  it('une unité entièrement vendue passe à l\'acheteur telle quelle', () => {
    const b = Cadastre.vendreDesParcelles(petitBassin(), [4], 3);
    const [u] = unitesDe(b, 3);
    expect(u).toMatchObject({ typeDePeuplement: 'futaie_reguliere_pin', etatParHectare: { volumeM3Ha: 250, tigesHa: 400 } });
    expect(Cadastre.surfaceDeLUnite(u)).toBe(4 * HA);
    expect(unitesDe(b, 2)).toEqual([]);
  });

  it('une vente qui coupe une unité crée chez l\'acheteur une unité de même type et de même état à l\'hectare', () => {
    const b = Cadastre.vendreDesParcelles(petitBassin(), [2], 3);
    const [achetee] = unitesDe(b, 3);
    expect(achetee).toMatchObject({ typeDePeuplement: 'futaie_reguliere_chene', etatParHectare: { volumeM3Ha: 200, tigesHa: 300 } });
    expect(Cadastre.surfaceDeLUnite(achetee)).toBe(3 * HA);
  });

  it('la nouvelle unité reçoit un identifiant neuf, et le vendeur garde le reste de l\'unité', () => {
    const b = Cadastre.vendreDesParcelles(petitBassin(), [2], 3);
    const [achetee] = unitesDe(b, 3);
    expect([1, 2, 3]).not.toContain(achetee.id);
    const restant = b.unites.find((u) => u.id === 1)!;
    expect(restant.propriete).toBe(1);
    expect(Cadastre.surfaceDeLUnite(restant)).toBe(3 * HA);
    expect(restant.etatParHectare.volumeM3Ha).toBe(200);
  });

  it('une parcelle partagée entre deux unités les coupe toutes les deux', () => {
    const b = Cadastre.vendreDesParcelles(petitBassin(), [3], 3);
    const achetees = unitesDe(b, 3);
    expect(achetees.map((u) => u.typeDePeuplement).sort()).toEqual(['futaie_reguliere_chene', 'taillis']);
    expect(achetees.map((u) => Cadastre.surfaceDeLUnite(u)).sort((a, b) => a - b)).toEqual([1 * HA, 4 * HA]);
  });

  it('le volume total du bassin est conservé [ARCHITECTURE, module bassin]', () => {
    const avant = volumeTotal(petitBassin());
    expect(volumeTotal(Cadastre.vendreDesParcelles(petitBassin(), [2, 3], 3))).toBeCloseTo(avant, 9);
  });

  it('après la vente, chaque unité reste sur une seule propriété : le bassin reste cohérent', () => {
    expect(Cadastre.ecartsDuBassin(Cadastre.vendreDesParcelles(petitBassin(), [3], 3))).toEqual([]);
  });

  it('la surface de chaque propriété suit la vente', () => {
    const b = Cadastre.vendreDesParcelles(petitBassin(), [2], 3);
    expect(Cadastre.surfaceDeLaPropriete(b, 1)).toBe(7 * HA);
    expect(Cadastre.surfaceDeLaPropriete(b, 3)).toBe(3 * HA);
  });
});

describe('format commun du bassin [D-0196, D-0198 K2]', () => {
  it('le petit bassin de test est cohérent', () => {
    expect(Cadastre.ecartsDuBassin(petitBassin())).toEqual([]);
  });

  it('une unité de gestion ne couvre qu\'une seule propriété', () => {
    const b = petitBassin();
    b.unites[2].couvertures.push({ parcelle: 1, surface: HA / 2 });
    expect(Cadastre.ecartsDuBassin(b).length).toBeGreaterThan(0);
  });

  it('les couvertures ne dépassent pas la surface de la parcelle cadastrale', () => {
    const b = petitBassin();
    b.unites[1].couvertures[0].surface = 4.5 * HA; // 1 + 4,5 > 5 ha sur la parcelle 3
    expect(Cadastre.ecartsDuBassin(b).length).toBeGreaterThan(0);
  });

  it('une unité porte sur une parcelle cadastrale qui existe', () => {
    const b = petitBassin();
    b.unites[0].couvertures.push({ parcelle: 99, surface: HA });
    expect(Cadastre.ecartsDuBassin(b).length).toBeGreaterThan(0);
  });

  it('les surfaces sont des entiers à précision fixe [ARCHITECTURE §3 règle 6]', () => {
    const b = petitBassin();
    b.parcelles[0].surface = 2.5;
    expect(Cadastre.ecartsDuBassin(b).length).toBeGreaterThan(0);
  });
});

describe('seuil du plan simple de gestion [D-0198 K5, S-0250]', () => {
  it('au-dessus de 20 ha, un PSG est obligatoire, quel que soit l\'archétype', () => {
    const b = petitBassin();
    b.parcelles.push({ id: 5, propriete: 1, surface: 14 * HA }); // 24 ha
    expect(Cadastre.doitAvoirUnPsg(b, 1, 20)).toBe(true);
  });

  it('en dessous, il ne l\'est pas', () => {
    expect(Cadastre.doitAvoirUnPsg(petitBassin(), 1, 20)).toBe(false);
  });
});
