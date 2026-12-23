// Réglages par région (D-0278 à D-0281), lus dans le fichier de paramètres du jeu.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { regionsJouables } from '../../../noyau/src/preparation/calage';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { cellulesPourHa, composantes } from './grille';
import { defautsB5, genererBassin, genererBassinCale } from './generateur';
import { maximumPourLaMoyenne, reglagesDeLaRegion, type CadastreIgn, type ReglagesTechniques, type TypesIgn } from './region';
import { genererTerritoire } from './territoire';
import { Tireur } from './tirage';

const TYPES_IGN = JSON.parse(readFileSync(new URL('../donnees/types-ign.json', import.meta.url), 'utf8')) as TypesIgn;
const CADASTRE_IGN = JSON.parse(readFileSync(new URL('../donnees/cadastre-massifs-ign.json', import.meta.url), 'utf8')) as CadastreIgn;
const SURFACE_D_ESSAI_HA = 20_000; // assez pour que chaque relief ait de la forêt, même en Centre-Val de Loire

const TECHNIQUES: ReglagesTechniques = {
  pasM: 36,
  pasCadastreM: 9,
  mailleReliefM: 9000,
};

describe('réglages par région', () => {
  it.each(regionsJouables(PARAMETRES_DU_JEU))('%s : 100 000 ha de forêt au taux de boisement de la région (D-0280)', (region) => {
    const { generateur: p, reperes } = reglagesDeLaRegion(PARAMETRES_DU_JEU, TYPES_IGN, CADASTRE_IGN, region, TECHNIQUES);
    const territoireHa = (p.largeurCellules * p.hauteurCellules * p.pasM * p.pasM) / 10_000;
    expect(Math.abs(territoireHa * reperes.partForet - 100_000)).toBeLessThan(100);
    expect(Object.values(p.partsDesOccupations).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 9);
  });

  it('usines : les scieries de la région, une trituration et deux acheteurs de bois énergie (D-0280, D-0281)', () => {
    expect(reglagesDeLaRegion(PARAMETRES_DU_JEU, TYPES_IGN, CADASTRE_IGN, 'bourgogne_franche_comte', TECHNIQUES).generateur.nombreDUsines).toBe(9 + 1 + 2);
  });

  it('villes et desserte de D-0283 : une ville pour 25 000 ha, desserte propre à chaque relief', () => {
    const { generateur: p } = reglagesDeLaRegion(PARAMETRES_DU_JEU, TYPES_IGN, CADASTRE_IGN, 'bourgogne_franche_comte', TECHNIQUES);
    const territoireHa = (p.largeurCellules * p.hauteurCellules * p.pasM * p.pasM) / 10_000;
    expect(p.nombreDeVilles).toBe(Math.round(territoireHa / 25_000));
    expect(p.partsDesOccupations.urbain / p.partsDesOccupations.activite).toBeCloseTo(49 / 21, 9);
    expect(p.routesForestieresMHa).toEqual({ plaine: 12.5, colline: 17.5, montagne: 22.5 });
    expect(p.pistesMHa).toEqual({ plaine: 10, colline: 15, montagne: 12.5 });
  });

  it('le plafond de A3 et A4 donne bien 86 ha de moyenne avec la loi décroissante (D-0188 S3, D-0279)', () => {
    const max = maximumPourLaMoyenne(25, 86);
    expect((max - 25) / Math.log(max / 25)).toBeCloseTo(86, 0);
  });

  it('une région hors de la liste est refusée', () => {
    expect(() => reglagesDeLaRegion(PARAMETRES_DU_JEU, TYPES_IGN, CADASTRE_IGN, 'bretagne', TECHNIQUES)).toThrow(/bretagne/);
  });

  // Le cadastre est à part : ses déciles demandent la correction du tirage (genererBassinCale).
  it.each(regionsJouables(PARAMETRES_DU_JEU))('%s : un petit bassin passe le banc B5, cadastre à part', (region) => {
    const r = reglagesDeLaRegion(PARAMETRES_DU_JEU, TYPES_IGN, CADASTRE_IGN, region, TECHNIQUES, SURFACE_D_ESSAI_HA);
    const defautsAvec = (graine: number) =>
      defautsB5(genererBassin(r.generateur, graine), r.reperes, r.tolerances, r.generateur.decilesCadastreHa).filter((d) => d !== 'parcelles_cadastrales_deciles');
    // Un bassin refusé laisse la place à la graine suivante (D-0197 C9) : en Centre-Val de
    // Loire, un petit bassin peut ne pas avoir de forêt en colline.
    const premier = defautsAvec(1);
    expect(premier.length === 0 ? premier : defautsAvec(2)).toEqual([]);
  }, 90_000);

  it('avec la correction du tirage, le banc B5 passe en entier, déciles du vrai cadastre compris (D-0229 C2)', () => {
    const r = reglagesDeLaRegion(PARAMETRES_DU_JEU, TYPES_IGN, CADASTRE_IGN, 'occitanie', TECHNIQUES, SURFACE_D_ESSAI_HA);
    const essai = genererBassinCale(r.generateur, r.reperes, r.tolerances, 1, 3);
    expect(defautsB5(essai.bassin, r.reperes, r.tolerances, r.generateur.decilesCadastreHa)).toEqual([]);
  }, 240_000);

  it('des massifs de toutes les tailles, comme le masque réel : des grands et beaucoup de petits (D-0197 C6)', () => {
    const { generateur } = reglagesDeLaRegion(PARAMETRES_DU_JEU, TYPES_IGN, CADASTRE_IGN, 'nouvelle_aquitaine', TECHNIQUES);
    const { grille } = genererTerritoire(generateur, new Tireur(1));
    const { tailles } = composantes(grille, (i) => grille.occupation[i] === 'foret');
    const total = tailles.reduce((s, t) => s + t, 0);
    const partSous = (ha: number) => tailles.filter((t) => t < cellulesPourHa(grille, ha)).reduce((s, t) => s + t, 0) / total;
    const reel = CADASTRE_IGN.regions.nouvelle_aquitaine.massifs.partDeSurfaceSousHa;
    for (const ha of [25, 100, 1000]) expect(Math.abs(partSous(ha) - reel[ha])).toBeLessThan(0.05);
  }, 60_000);
});
