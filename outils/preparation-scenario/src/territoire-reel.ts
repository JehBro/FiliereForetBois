// Bassin d'un scénario sur un territoire réel (U-0165, D-0196, D-0229), à partir du fichier
// écrit par extraire-territoire-ign.py. Le terrain, l'eau, les routes et les limites des
// parcelles sont vrais et d'aujourd'hui (écart E17) ; propriétaires, peuplements et usines
// sont fictifs.

import { Rives } from './cours-d-eau';
import { foncierDuCadastre } from './foncier-reel';
import type { BassinGenere } from './generateur';
import type { Grille, Occupation, Relief } from './grille';
import type { ParametresDuGenerateur } from './parametres';
import { reseauDesRoutes, type RouteReelle } from './reseau-reel';
import { Tireur } from './tirage';

type Plages = number[]; // valeur, longueur, valeur, longueur…

export interface TerritoireExtrait {
  nom: string;
  sources: { couche: string; millesime: number }[];
  communes: string[];
  pasM: number;
  pasCadastreM: number;
  cellules: number;
  partsPubliques: ParametresDuGenerateur['partsPubliques']; // mesurées dans la forêt du territoire (D-0371 P5)
  margeCellules: number;
  pasDuDecorCellules: number;
  occupations: (Occupation | 'hors_bassin')[];
  altitudesM: number[];
  altitudesDuDecorM: number[];
  occupation: Plages;
  occupationDuDecor: Plages;
  parcelles: Plages;
  coursDEau: { ordre: number; points: [number, number][] }[]; // de l'amont vers l'aval
  routes: RouteReelle[];
}

// D-0281 point 1 : classes de relief selon la pente.
const PENTE_MAX: { relief: Relief; pente: number }[] = [
  { relief: 'plaine', pente: 0.15 },
  { relief: 'colline', pente: 0.3 },
];
// Les altitudes sont en mètres entiers : sur une seule cellule, l'arrondi ferait des pentes.
const PORTEE_DE_LA_PENTE_CELLULES = 2;

export function bassinDuTerritoire(t: TerritoireExtrait, p: ParametresDuGenerateur, graine: number): BassinGenere {
  if (t.pasM !== p.pasM || t.pasCadastreM !== p.pasCadastreM) throw new RangeError('le territoire extrait n\'a pas le pas des bassins générés');
  const grille = grilleDuTerritoire(t);
  const numeros = deplier(t.parcelles, (t.cellules * t.pasM) / t.pasCadastreM);
  const foncier = foncierDuCadastre(grille, numeros, { ...p, partsPubliques: t.partsPubliques }, new Tireur(graine));
  return {
    graine,
    sources: t.sources,
    grille,
    coursDEau: {
      biefs: t.coursDEau.map(({ ordre, points }) => ({ ordre, points: points.map(([x, y]): [number, number] => [x / t.pasM, y / t.pasM]), noeuds: [], coins: [], aval: -1 })),
      rives: new Rives(grille),
    },
    foncier,
    reseau: reseauDesRoutes(grille, foncier.massif, t.routes, p),
  };
}

function deplier(plages: Plages, cote: number): Int32Array {
  const valeurs = new Int32Array(cote * cote);
  let debut = 0;
  for (let k = 0; k < plages.length; k += 2) valeurs.fill(plages[k], debut, (debut += plages[k + 1]));
  if (debut !== valeurs.length) throw new RangeError('grille du territoire incomplète');
  return valeurs;
}

function grilleDuTerritoire(t: TerritoireExtrait): Grille {
  const { cellules: cote, altitudesM } = t;
  const coteDuDecor = (cote + 2 * t.margeCellules) / t.pasDuDecorCellules;
  const occupation = Array.from(deplier(t.occupation, cote), (o) => t.occupations[o]);
  const decor = deplier(t.occupationDuDecor, coteDuDecor);
  const borne = (c: number, max: number) => Math.min(max - 1, Math.max(0, Math.floor(c)));
  const altitude = (x: number, y: number) => altitudesM[borne(y, cote) * cote + borne(x, cote)];
  const duDecor = (x: number, y: number) =>
    borne((y + t.margeCellules) / t.pasDuDecorCellules, coteDuDecor) * coteDuDecor + borne((x + t.margeCellules) / t.pasDuDecorCellules, coteDuDecor);
  const relief = altitudesM.map((_, i): Relief => {
    const [x, y, r] = [i % cote, Math.floor(i / cote), PORTEE_DE_LA_PENTE_CELLULES];
    const pente = Math.hypot(altitude(x + r, y) - altitude(x - r, y), altitude(x, y + r) - altitude(x, y - r)) / (2 * r * t.pasM);
    return PENTE_MAX.find((classe) => pente < classe.pente)?.relief ?? 'montagne';
  });
  return {
    largeur: cote,
    hauteur: cote,
    pasM: t.pasM,
    altitudesM,
    relief,
    occupation,
    alentours: {
      margeCellules: t.margeCellules,
      pasCellules: t.pasDuDecorCellules,
      occupationEn: (x, y) => {
        const o = t.occupations[decor[duDecor(x, y)]];
        return o === 'hors_bassin' ? 'agricole' : o;
      },
      altitudeEn: (x, y) => (x >= 0 && y >= 0 && x < cote && y < cote ? altitude(x, y) : t.altitudesDuDecorM[duDecor(x, y)]),
    },
  };
}
