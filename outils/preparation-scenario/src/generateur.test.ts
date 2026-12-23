// Tests du générateur avec des valeurs d'essai. Ces valeurs ne sont PAS celles du jeu :
// plusieurs manquent au registre (remontée R-15). Elles servent seulement à vérifier
// que le générateur fait ce qu'il dit.
import { describe, expect, it } from 'vitest';
import { defauts } from '../../../noyau/src/bassin/format';
import type { ParametresB5, ReperesB5 } from '../../../noyau/src/preparation/calage';
import { decilesDeTirage, defautsB5, genererBassin, paquetDuBassin, statistiquesDuBassin, surfacesDuBassin } from './generateur';
import { contour } from './grille';
import { surfaceSelonLesDeciles } from './foncier';
import type { ParametresDuGenerateur } from './parametres';

const DECILES_D_ESSAI = [0.1, 0.2, 0.35, 0.5, 0.75, 1.1, 1.6, 2.5, 4.5];

export const ESSAI_EXPORT: ParametresDuGenerateur = {
  largeurCellules: 160,
  hauteurCellules: 160,
  pasM: 50, // 0,25 ha par cellule : 6 400 ha
  partsDuRelief: { plaine: 0.5, colline: 0.3, montagne: 0.2 },
  partsDesOccupations: { foret: 0.337, agricole: 0.485, urbain: 0.06, activite: 0.03, eau: 0.02, lande: 0.068 },
  attraitDeLaForetSelonLeRelief: { plaine: 0, colline: 0.3, montagne: 0.6 },
  partsDesStatuts: { domaniale: 0.09, communale: 0.16, privee_psg: 0.18, privee_sans_psg: 0.57 },
  partsDesArchetypes: { A1: 0.15, A2: 0.35, A3: 0.25, A4: 0.25 },
  surfaceDesProprietesHa: { A1: { min: 0.5, max: 4 }, A2: { min: 4, max: 25 }, A3: { min: 40, max: 130 }, A4: { min: 40, max: 130 } },
  surfaceAmenagementPublicHa: { min: 18, max: 28 },
  seuilPsgHa: 20,
  decilesCadastreHa: DECILES_D_ESSAI,
  surfaceUniteHa: { min: 0.5, max: 60 },
  routesForestieresMHa: { plaine: 12, colline: 20, montagne: 35 },
  pistesMHa: { plaine: 10, colline: 10, montagne: 10 },
  haDeForetParPlaceDeDepot: 40,
  partsDesTypesSelonLeRelief: {
    plaine: { '1': 0.4, '2': 0.3, '4': 0.2, '6': 0.1 },
    colline: { '1': 0.2, '2': 0.3, '3': 0.2, '6': 0.3 },
    montagne: { '3': 0.3, '5': 0.7 },
  },
  nombreDeVilles: 3,
  nombreDUsines: 4,
};

describe('générateur du bassin commun (valeurs d’essai)', () => {
  const bassin = genererBassin(ESSAI_EXPORT, 7);
  const s = statistiquesDuBassin(bassin);

  it('même graine, même bassin ; autre graine, autre bassin (D-0137, D-0136)', () => {
    expect(JSON.stringify(paquetDuBassin(genererBassin(ESSAI_EXPORT, 7)))).toBe(JSON.stringify(paquetDuBassin(bassin)));
    expect(JSON.stringify(paquetDuBassin(genererBassin(ESSAI_EXPORT, 8)))).not.toBe(JSON.stringify(paquetDuBassin(bassin)));
  });

  it('part de forêt et parts du relief tombent sur la cible, à une cellule près (D-0197 C1, C4)', () => {
    expect(s.part_foret).toBeCloseTo(0.337, 3);
    const n = ESSAI_EXPORT.largeurCellules * ESSAI_EXPORT.hauteurCellules;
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
      expect(bassin.foncier.parcelleDeLaCellule[i]).toBeGreaterThanOrEqual(0);
      expect(bassin.foncier.uniteDeLaCellule[i]).toBeGreaterThanOrEqual(0);
    }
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

  it('la desserte atteint au moins la densité visée dans chaque relief boisé (D-0197 C5)', () => {
    expect(s.routes_forestieres_m_ha_montagne).toBeGreaterThanOrEqual(35);
    expect(s.pistes_m_ha_plaine).toBeGreaterThanOrEqual(10);
  });

  it('le paquet est au format commun, en entiers (ARCHITECTURE §8.8)', () => {
    expect(defauts(paquetDuBassin(bassin))).toEqual([]);
  });
});

describe('banc B5 sur un bassin d’essai à cellules de 20 m (D-0197, D-0240)', () => {
  // Cellules de 0,04 ha : assez fines pour les premiers déciles du cadastre (0,1 ha à ±20 %).
  const fin = { ...ESSAI_EXPORT, largeurCellules: 400, hauteurCellules: 400, pasM: 20 };
  const bassin = genererBassin({ ...fin, decilesCadastreHa: decilesDeTirage(fin, 1) }, 1);

  it('seules restent hors tolérance les cibles que les valeurs d’essai rendent incompatibles (R-15, point 9)', () => {
    // D-0080 (A3 + A4 = la moitié du privé, 86 ha en moyenne) et D-0198 K5 (PSG dès 20 ha)
    // mettent au moins la moitié du privé sous PSG, contre 18 % visés (D-0197 C3) ; et
    // 15 % du privé en A1 de 0,5 à 4 ha ne donne pas 91 % de propriétaires sous 4 ha.
    expect(defautsB5(bassin, REPERES_D_ESSAI, TOLERANCES_D_ESSAI, fin.decilesCadastreHa)).toEqual([
      'propriete_privee_psg',
      'propriete_privee_sans_psg',
      'proprietaires_prives_sous_4ha',
    ]);
  });
}, 60000);

describe('outils du générateur', () => {
  it('la surface tirée selon les déciles redonne les déciles', () => {
    expect(surfaceSelonLesDeciles(DECILES_D_ESSAI, 0.5)).toBeCloseTo(0.75, 9);
    expect(surfaceSelonLesDeciles(DECILES_D_ESSAI, 0.1)).toBeCloseTo(0.1, 9);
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

export const REPERES_D_ESSAI: ReperesB5 = {
  partForet: 0.337,
  partProprietairesPrivesSous4Ha: 0.9,
  proprietes: { domaniale: 0.09, communale: 0.16, privee_psg: 0.18, privee_sans_psg: 0.57 },
  partsDesTypes: {},
};
export const TOLERANCES_D_ESSAI: ParametresB5 = {
  ecartPartsPoints: 0.03,
  ecartTypesPoints: 0.05,
  routesForestieresMHa: { plaine: { min: 9, max: 16.5 }, montagne: { min: 27, max: 44 } },
  haDeForetParPlaceDeDepot: { min: 27, max: 55 },
  toleranceDecilesCadastre: 0.2,
  uniteHa: { min: 0.5, max: 60 },
  bornesArchetypes: { A1: { min: 0.5, max: 4 }, A2: { min: 4, max: 25 } },
  moyenneA3A4Ha: 86,
  medianeAmenagementPublicHa: 23,
  ecartRelatifSurfaces: 0.3,
};
