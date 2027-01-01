// Tests du développeur : ce que la carte lit dans le fond de carte (V1, D-0264).

import { describe, expect, it } from 'vitest';
import type { FondDeCarte, UniteDuFond } from '../../../noyau/src/bassin/fond-de-carte';
import type { Redessin } from '../../../noyau/src/bassin/redessins';
import { Bassin, CALQUES_DE_COULEUR, couleursDesCalques, dateEnClair, deplier } from './bassin';

const unite = (type: string, publique: boolean, surfaceHa: number): UniteDuFond => ({
  type, publique, surfaceHa, desserte: 'piste', stade: 'perchis', taillis: false, tigesHa: 800, arbres: { pins: 100 },
});

// Quatre cellules sur trois lignes : deux parcelles en haut, un champ en bas.
const FOND: FondDeCarte = {
  region: 'essai', pasM: 10, largeur: 4, hauteur: 3,
  relief: { pasCellules: 2, origineCellules: 0, largeur: 2, hauteur: 2, altitudesM: [0, 100, 200, 300] },
  alentours: { pasCellules: 2, origineCellules: -2, largeur: 4, hauteur: 4, occupation: [1, 10, 0, 1, 1, 5], type: [0, 10, 4, 1, 0, 5] },
  occupations: ['foret', 'agricole', 'hors_bassin'], occupation: [0, 8, 1, 4],
  unite: [1, 2, 2, 2, 1, 2, 2, 2, 0, 4], massif: [1, 8, 0, 4], typeDuMassif: ['4'],
  unites: [unite('1', true, 3), unite('4', false, 12)],
  routes: {}, coursDEau: {}, placesDeDepot: [], scieries: [{ id: 'scierie-1', taille: 'moyenne', x: 5, y: 5 }],
};
const bassin = new Bassin(FOND, new Set([1]));

describe('le bassin de la carte', () => {
  it('un point de la carte donne sa parcelle, ou rien hors forêt et hors carte', () => {
    expect([bassin.uniteEn(5, 5), bassin.uniteEn(25, 15), bassin.uniteEn(5, 25), bassin.uniteEn(-1, 5)]).toEqual([0, 1, null, null]);
    expect(bassin.occupationEn(5, 25)).toBe('Champs et prés');
  });

  it('de loin, un massif prend la couleur de son type principal ; de près, chaque parcelle a la sienne', () => {
    expect(bassin.couleurDeLaCellule(0, 'type', 'bassin')).toBe(bassin.couleurDeLaCellule(3, 'type', 'bassin'));
    expect(bassin.couleurDeLaCellule(0, 'type', 'massif')).not.toBe(bassin.couleurDeLaCellule(3, 'type', 'massif'));
  });

  it('la légende ne montre que ce qui est sur la carte, et mes parcelles à part', () => {
    expect(bassin.legende('type').map((l) => l.libelle)).toEqual(['Chênes', 'Résineux de plantation', 'Champs et prés']);
    expect(bassin.legende('propriete').map((l) => l.libelle)).toEqual(['Mes parcelles', 'Forêt publique', 'Champs et prés']);
  });

  it('les forêts que je gère, et celles qui cherchent un gestionnaire, se distinguent (U-0110)', () => {
    expect(new Bassin(FOND, new Set(), new Set(), new Set([1]), new Set([0])).legende('vente').map((l) => l.libelle)).toEqual(['Cherche un gestionnaire', 'Que je gère', 'Champs et prés']);
  });

  it('les forêts à vendre ont leur calque, et mes parcelles y restent reconnaissables (D-0273)', () => {
    const marche = new Bassin(FOND, new Set([1]), new Set([0]));
    expect(marche.legende('vente').map((l) => l.libelle)).toEqual(['À vendre', 'Mes parcelles', 'Champs et prés']);
    expect(marche.infoBulle(0)[2]).toContain('à vendre');
    expect([marche.distanceDeMesParcellesKm(0), new Bassin(FOND, new Set()).distanceDeMesParcellesKm(0)]).toEqual([expect.any(Number), null]);
  });

  it('deux couleurs d\'un même calque ne sont jamais identiques', () => {
    for (const { id } of CALQUES_DE_COULEUR) {
      const couleurs = couleursDesCalques(id);
      expect(new Set(couleurs).size).toBe(couleurs.length);
    }
  });

  it('plusieurs parcelles : surfaces additionnées, la plus étendue d\'abord (D-0264 point 7)', () => {
    expect(bassin.selection([0, 1])).toEqual({
      nombre: 2, surfaceHa: 15,
      parType: [{ libelle: 'Résineux de plantation', surfaceHa: 12 }, { libelle: 'Chênes', surfaceHa: 3 }],
    });
  });

  it('le contour d\'une parcelle est une boucle fermée', () => {
    const contour = bassin.contour(new Set([0]));
    expect(contour).toHaveLength(4 * 8);
    // De part et d'autre du contour dessiné : la parcelle, puis autre chose.
    expect(bassin.uniteEn(10, 10)).toBe(0);
    const sommets = Array.from({ length: 8 }, (_, i) => contour.slice(4 * i, 4 * i + 4));
    sommets.forEach((s, i) => expect(s.slice(2)).toEqual(sommets[(i + 1) % 8].slice(0, 2)));
  });

  it('un angle isolé de parcelle est arrondi, le cœur reste en place', () => {
    const champ: FondDeCarte = { ...FOND, largeur: 6, hauteur: 6, occupation: [1, 36], massif: [0, 36], unite: [0, 14, 1, 2, 0, 4, 1, 2, 0, 14] };
    const carre = new Bassin(champ, new Set());
    // Le carré va de 20 à 40 m.
    expect(carre.uniteEn(30, 30)).toBe(0);
    expect(carre.uniteEn(20.5, 20.5)).toBeNull();
  });

  it('le relief est lu sur les mêmes triangles que le dessin', () => {
    expect([bassin.altitudeEn(0, 0), bassin.altitudeEn(10, 0), bassin.altitudeEn(10, 10)].map(Math.round)).toEqual([0, 50, 150]);
  });

  it('hors du bassin, le paysage continue mais rien ne se choisit', () => {
    const borde = new Bassin({ ...FOND, occupation: [0, 8, 1, 3, 2, 1] }, new Set());
    expect(borde.occupationEn(35, 25)).toBe('Hors du bassin');
    expect(borde.occupationEn(-50, 5)).toBe('Hors du bassin');
    expect(borde.uniteEn(35, 25)).toBeNull();
    expect(borde.couleurDeLaCellule(11, 'type', 'massif')).toBe(borde.couleurDeLaCellule(3, 'type', 'massif'));
    expect(borde.legende('type').map((l) => l.libelle)).not.toContain('Hors du bassin');
  });

  it('les forêts réunies ou découpées changent sur la carte (U-0167)', async () => {
    const carte = new Bassin(structuredClone(FOND), new Set([0, 1]));
    const situation = { centre: { x: 5, y: 15 }, bordeUneRoute: false, voisines: [], separations: [] };
    // La parcelle cadastrale du bas de la première forêt : ses cellules 4 et 5.
    const cadastre = async () => () => [0, 1].map((rang) => ({ surfaceM2: 10_000, centre: situation.centre, bordeUneRoute: false, voisines: [], cellules: [4 * rang, 2] }));
    const decoupe = { type: 'detacher', unite: 0, nouvelle: 2, parcelles: [[0, 1]], surfaceM2: 10_000, detachee: situation, reste: situation, separation: null } as Redessin;
    expect(await carte.suivreLesRedessins([decoupe], cadastre)).toBe(true);
    expect([carte.cellulesParUnite()[0], carte.cellulesParUnite()[2]]).toEqual([[0, 1], [4, 5]]);
    expect(carte.fond.unites.map((u) => u.surfaceHa)).toEqual([2, 12, 1]);
    // Une forêt nouvelle ne se confond pas avec le champ voisin.
    expect(new Set([...carte.identites].filter((_, c) => c < 4 || c > 5)).has(carte.identites[4])).toBe(false);
    const reunion: Redessin = { type: 'reunir', unite: 1, avec: 2 };
    expect(await carte.suivreLesRedessins([decoupe, reunion], cadastre)).toBe(true);
    expect([carte.cellulesParUnite()[1], carte.cellulesParUnite()[2], carte.rangActuel(2), carte.fond.unites[1].surfaceHa]).toEqual([[2, 3, 4, 5, 6, 7], [], 1, 13]);
    expect(await carte.suivreLesRedessins([decoupe, reunion], cadastre)).toBe(false);
  });

  it('un fond de carte incomplet est refusé', () => {
    expect(() => deplier([1, 3], 4)).toThrow(/illisible/);
  });

  it('la date s\'écrit en toutes lettres', () => {
    expect(dateEnClair({ annee: 2, mois: 8, jourDuMois: 1 })).toBe('1er août, année 2');
  });
});
