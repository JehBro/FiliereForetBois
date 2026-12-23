// Tests du générateur avec les valeurs d'essai de essai.ts, qui ne sont PAS celles du
// jeu : ils vérifient que le générateur fait ce qu'il dit.
import { describe, expect, it } from 'vitest';
import { defauts } from '../../../noyau/src/bassin/format';
import { decilesDeTirage, defautsB5, genererBassin, paquetDuBassin, statistiquesDuBassin, surfacesDuBassin } from './generateur';
import { contour } from './grille';
import { surfaceSelonLesDeciles } from './foncier';
import { DECILES_D_ESSAI, ESSAI, REPERES_D_ESSAI, TOLERANCES_D_ESSAI } from './essai';

describe('générateur du bassin commun (valeurs d’essai)', () => {
  const bassin = genererBassin(ESSAI, 7);
  const s = statistiquesDuBassin(bassin);

  it('même graine, même bassin ; autre graine, autre bassin (D-0137, D-0136)', () => {
    expect(JSON.stringify(paquetDuBassin(genererBassin(ESSAI, 7)))).toBe(JSON.stringify(paquetDuBassin(bassin)));
    expect(JSON.stringify(paquetDuBassin(genererBassin(ESSAI, 8)))).not.toBe(JSON.stringify(paquetDuBassin(bassin)));
  });

  it('part de forêt et parts du relief tombent sur la cible, à une cellule près (D-0197 C1, C4)', () => {
    expect(s.part_foret).toBeCloseTo(0.337, 3);
    const n = ESSAI.largeurCellules * ESSAI.hauteurCellules;
    expect(bassin.grille.relief.filter((r) => r === 'montagne').length / n).toBeCloseTo(0.2, 3);
  });

  it('la forêt est d’abord en relief marqué (D-0197 C7)', () => {
    const partForet = (r: string) => {
      const cellules = bassin.grille.relief.map((x, i) => (x === r ? i : -1)).filter((i) => i >= 0);
      return cellules.filter((i) => bassin.grille.occupation[i] === 'foret').length / cellules.length;
    };
    expect(partForet('montagne')).toBeGreaterThan(partForet('plaine'));
  });

  it('forêt publique près de ses parts ; chaque cellule de forêt a une propriété, une parcelle, une unité', () => {
    expect(s.propriete_domaniale).toBeCloseTo(0.09, 1);
    expect(s.propriete_communale).toBeCloseTo(0.16, 1);
    const foret = bassin.grille.occupation.map((o, i) => (o === 'foret' ? i : -1)).filter((i) => i >= 0);
    for (const i of foret) {
      expect(bassin.foncier.proprieteDeLaCellule[i]).toBeGreaterThanOrEqual(0);
    }
    // Les parcelles couvrent toute la forêt sans se chevaucher, chacune dans une seule unité.
    const { parcelles, unites, grilleDuCadastre } = bassin.foncier;
    const fines = parcelles.flatMap((pa) => pa.cellules);
    expect(new Set(fines).size).toBe(fines.length);
    expect(fines.length * grilleDuCadastre.pasM ** 2).toBe(foret.length * bassin.grille.pasM ** 2);
    expect(unites.flatMap((u) => u.parcelles).sort((a, b) => a - b)).toEqual(parcelles.map((pa) => pa.id));
  });

  it('une unité ne couvre que des parcelles d’une seule propriété (D-0198 K2)', () => {
    for (const u of bassin.foncier.unites) {
      for (const pa of u.parcelles) expect(bassin.foncier.parcelles[pa].propriete).toBe(u.propriete);
    }
  });

  it('les unités restent sous 60 ha ; une propriété privée de 20 ha ou plus a un PSG (D-0188 S2, D-0198 K5)', () => {
    expect(Math.max(...surfacesDuBassin(bassin).unitesHa)).toBeLessThanOrEqual(60);
    for (const pr of bassin.foncier.proprietes.filter((x) => x.archetype !== null)) {
      if (pr.cellules.length * 0.25 >= 20) expect(pr.statut).toBe('privee_psg');
    }
  });

  it('la desserte atteint la densité visée, à 5 % près, dans chaque relief boisé (D-0197 C5)', () => {
    expect(s.routes_forestieres_m_ha_montagne).toBeGreaterThan(0.95 * 35);
    expect(s.pistes_m_ha_plaine).toBeGreaterThan(0.95 * 10);
  });

  it('le paquet est au format commun, en entiers (ARCHITECTURE §8.8)', () => {
    expect(defauts(paquetDuBassin(bassin))).toEqual([]);
  });
});

describe('banc B5 sur un bassin d’essai (D-0197, D-0240)', () => {
  const fin = { ...ESSAI, largeurCellules: 200, hauteurCellules: 200 };
  const bassin = genererBassin({ ...fin, decilesCadastreHa: decilesDeTirage(fin, 1) }, 1);

  it('tout le banc passe', () => {
    expect(defautsB5(bassin, REPERES_D_ESSAI, TOLERANCES_D_ESSAI, fin.decilesCadastreHa)).toEqual([]);
  });
}, 60000);

describe('outils du générateur', () => {
  it('la surface tirée selon les déciles redonne les déciles', () => {
    expect(surfaceSelonLesDeciles(DECILES_D_ESSAI, 9, 0.5)).toBeCloseTo(0.75, 9);
    expect(surfaceSelonLesDeciles(DECILES_D_ESSAI, 9, 0.1)).toBeCloseTo(0.1, 9);
  });

  it('le contour d’un carré de 2 × 2 cellules a quatre sommets', () => {
    expect(contour({ largeur: 10, pasM: 50 }, [0, 1, 10, 11])).toEqual([
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ]);
  });
});

