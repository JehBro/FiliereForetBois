/**
 * Format commun de bassin [PROPOSITION ARCHITECTURE §8.8, lève O13 ; D-0196, D-0136].
 * Le générateur et l'extraction d'un territoire réel écrivent le même paquet, que le noyau lit sans savoir d'où il vient.
 * Tests fondés sur une proposition d'architecture : à revoir si elle change.
 */
import { describe, expect, it } from 'vitest';
import { FormatDeBassin } from './branchement';
import type { PaquetDeBassin } from './contrat';

function paquet(): PaquetDeBassin {
  return {
    manifeste: { versionDuFormat: '1', origine: 'generee', graine: 42, emprise: { xMin: 400_000, yMin: 6_700_000, xMax: 410_000, yMax: 6_710_000 } },
    relief: { pasM: 25, altitudesM: [[120, 125], [130, 128]], expositionsDeg: [[270, null], [180, 90]] },
    hydrographie: {
      coursDEau: [{ id: 'r1', points: [[400_000, 6_700_500], [401_000, 6_700_400]], longueurM: 1_005 }],
      plansDEau: [{ id: 'e1', polygone: [[400_500, 6_700_450], [400_600, 6_700_450], [400_600, 6_700_520]], coursDEauRaccordes: ['r1'] }],
    },
    zonage: [{ type: 'foret', polygone: [[400_000, 6_700_000], [401_000, 6_700_000], [401_000, 6_701_000]] }],
    reseau: {
      noeuds: [{ id: 'n1', x: 400_100, y: 6_700_100 }, { id: 'n2', x: 400_900, y: 6_700_100 }],
      troncons: [{ de: 'n1', a: 'n2', type: 'route', longueurM: 800, tonnageMax: null, barriereDeDegel: false }],
      placesDeDepot: ['n1'],
    },
    cadastre: [{ id: 'A-1', section: 'A', surfaceM2: 12_500, polygone: [[400_000, 6_700_000], [400_100, 6_700_000], [400_100, 6_700_125]], propriete: 'p1' }],
    unites: [{ id: 'u1', parcelles: [{ parcelle: 'A-1', surfaceM2: 12_500 }], type: 'chenaie' }],
    acteurs: [{ id: 'p1', nom: 'Propriétaire fictif' }],
  };
}

describe('format commun de bassin [PROPOSITION §8.8]', () => {
  it('un paquet complet, en entiers, n’a aucun défaut', () => {
    expect(FormatDeBassin.defauts(paquet())).toEqual([]);
  });

  it('le même format sert à un bassin extrait d’un territoire réel (D-0196)', () => {
    const p = paquet();
    p.manifeste = { versionDuFormat: '1', origine: 'extraite', sources: [{ couche: 'cadastre', millesime: 2025 }], emprise: p.manifeste.emprise };
    expect(FormatDeBassin.defauts(p)).toEqual([]);
  });

  it('un fichier manquant est signalé par son nom', () => {
    const p: Partial<PaquetDeBassin> = paquet();
    delete p.cadastre;
    expect(FormatDeBassin.defauts(p).join(' ')).toMatch(/cadastre/);
  });

  it('une coordonnée à virgule est refusée (mètres entiers en Lambert-93)', () => {
    const p = paquet();
    p.reseau.noeuds[0].x = 400_100.5;
    expect(FormatDeBassin.defauts(p).join(' ')).toMatch(/reseau/);
  });

  it('une surface à virgule est refusée (m² entiers)', () => {
    const p = paquet();
    p.cadastre[0].surfaceM2 = 12_500.25;
    expect(FormatDeBassin.defauts(p).join(' ')).toMatch(/cadastre/);
  });

  it('une longueur de tronçon à virgule est refusée (mètres entiers)', () => {
    const p = paquet();
    p.reseau.troncons[0].longueurM = 800.4;
    expect(FormatDeBassin.defauts(p).join(' ')).toMatch(/reseau/);
  });

  it('une couverture d’unité de gestion à virgule est refusée : elle est calculée hors ligne, en m² entiers', () => {
    const p = paquet();
    p.unites[0].parcelles[0].surfaceM2 = 6_250.5;
    expect(FormatDeBassin.defauts(p).join(' ')).toMatch(/unites/);
  });

  it('un manifeste sans version du format est refusé', () => {
    const p = paquet() as unknown as { manifeste: Record<string, unknown> };
    delete p.manifeste.versionDuFormat;
    expect(FormatDeBassin.defauts(p).join(' ')).toMatch(/manifeste|bassin\.json/);
  });

  it('la couche hydrographie est obligatoire (D-0296, D-0301)', () => {
    const p: Partial<PaquetDeBassin> = paquet();
    delete p.hydrographie;
    expect(FormatDeBassin.defauts(p).join(' ')).toMatch(/hydrographie/);
  });

  it('une longueur de cours d’eau à virgule est refusée (mètres entiers)', () => {
    const p = paquet();
    p.hydrographie.coursDEau[0].longueurM = 1_005.5;
    expect(FormatDeBassin.defauts(p).join(' ')).toMatch(/hydrographie/);
  });

  it('une exposition à virgule est refusée (degrés entiers, D-0291)', () => {
    const p = paquet();
    p.relief.expositionsDeg[0][0] = 270.5;
    expect(FormatDeBassin.defauts(p).join(' ')).toMatch(/relief/);
  });
});
