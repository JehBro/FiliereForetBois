// Le monde de la partie, une fois que le joueur a réuni ou découpé des forêts (U-0167, D-0384 P1).
//
// Le monde du premier jour ne change jamais : celui du jour s'en déduit en rejouant la liste des
// redessins, gardée dans l'état de la forêt. Le même état donne donc toujours le même monde.

import type { Redessin, Separation, Situation } from '../bassin/redessins';
import { creerMelange } from '../foret/redessin-des-peuplements';
import type { Monde } from './monde';
import type { UniteDuMonde } from './unites-du-monde';

type Voisinage = Map<number, Separation>;

const voisinage = ({ voisines, separations }: Pick<Situation, 'voisines' | 'separations'>): Voisinage => new Map(voisines.map((voisine, k) => [voisine, separations[k] ?? null]));
const enListes = (autour: Voisinage): Pick<Situation, 'voisines' | 'separations'> => {
  const rangees = [...autour].sort(([a], [b]) => a - b);
  return { voisines: rangees.map(([voisine]) => voisine), separations: rangees.map(([, separation]) => separation) };
};

// Un feu passe par le côté le moins protégé.
const PROTECTION: Separation[] = [null, 'piste', 'route'];
const laPlusFaible = (a: Separation, b: Separation): Separation => PROTECTION[Math.min(PROTECTION.indexOf(a), PROTECTION.indexOf(b))];

export function redessinerLeMonde(depart: Monde, redessins: Redessin[]): Monde {
  const unites = [...depart.unites];
  const massifs = new Map(depart.massifs);
  const videes: number[] = [];

  function changerLesAlentours(voisine: number, changer: (autour: Voisinage) => void): void {
    const autour = voisinage(unites[voisine]);
    changer(autour);
    unites[voisine] = { ...unites[voisine], ...enListes(autour) };
  }

  // D-0384 P1. La plus grande garde sa route, sa pente et son sol ; l'autre y gagne ou y perd.
  function reunir(unite: number, avec: number): void {
    const [a, b] = [unites[unite], unites[avec]];
    const melanger = creerMelange(a.surfaceM2, b.surfaceM2);
    const autour = voisinage(a);
    for (const [voisine, separation] of voisinage(b)) autour.set(voisine, autour.has(voisine) ? laPlusFaible(autour.get(voisine)!, separation) : separation);
    autour.delete(unite);
    autour.delete(avec);
    unites[unite] = {
      ...a,
      ...enListes(autour),
      surfaceM2: a.surfaceM2 + b.surfaceM2,
      bordeUneRoute: a.bordeUneRoute || b.bordeUneRoute,
      centre: { x: Math.round(melanger(a.centre.x, b.centre.x)), y: Math.round(melanger(a.centre.y, b.centre.y)) },
      distanceAuBatiM: Math.min(a.distanceAuBatiM, b.distanceAuBatiM),
      facteurTempete: melanger(a.facteurTempete, b.facteurTempete),
      indiceDeHauteur: Math.round(melanger(a.indiceDeHauteur, b.indiceDeHauteur)),
    };
    unites[avec] = { ...b, surfaceM2: 0, exploitable: false, bordeUneRoute: false, voisines: [], separations: [] };
    for (const voisine of b.voisines) {
      if (voisine === unite) continue;
      changerLesAlentours(voisine, (sien) => {
        sien.delete(avec);
        sien.set(unite, autour.get(voisine)!);
      });
    }
    massifs.set(b.massif, massifs.get(b.massif)!.filter((rang) => rang !== avec));
    videes.push(avec);
  }

  function detacher({ unite, nouvelle, surfaceM2, detachee, reste, separation }: Extract<Redessin, { type: 'detacher' }>): void {
    const origine = unites[unite];
    const part = (situation: Situation, surface: number, autre: number): UniteDuMonde =>
      ({ ...origine, surfaceM2: surface, centre: situation.centre, bordeUneRoute: situation.bordeUneRoute, ...enListes(voisinage(situation).set(autre, separation)) });
    unites[unite] = part(reste, origine.surfaceM2 - surfaceM2, nouvelle);
    unites[nouvelle] = { ...part(detachee, surfaceM2, unite), surfaceDeDepartM2: 0 };
    for (const voisine of new Set([...origine.voisines, ...detachee.voisines, ...reste.voisines])) {
      changerLesAlentours(voisine, (sien) => {
        sien.delete(unite);
        for (const [rang, situation] of [[unite, reste], [nouvelle, detachee]] as const) {
          const place = situation.voisines.indexOf(voisine);
          if (place !== -1) sien.set(rang, situation.separations[place]);
        }
      });
    }
    massifs.set(origine.massif, [...massifs.get(origine.massif)!, nouvelle]);
  }

  for (const redessin of redessins) {
    if (redessin.type === 'reunir') reunir(redessin.unite, redessin.avec);
    else detacher(redessin);
  }
  return { ...depart, unites, massifs, videes };
}
