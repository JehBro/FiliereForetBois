// Regrouper et découper des unités de gestion (D-0198 K4).
//
// Le propriétaire peut regrouper ou découper ses unités. Des unités voisines se fondent
// en une seule ; des unités non voisines se regroupent en série, gérées ensemble sans
// être fondues. S'il a un PSG, il lui faut un avenant (`delai_avenant_psg`, appliqué
// par l'appelant).
//
// La partie ne passe pas par ici : ses forêts se redessinent une à une, états différents compris
// (D-0384 P1 ; redessins.ts et foret/redessin-des-peuplements.ts). De types différents, la fusion est
// interdite (D-0353 P5).

import { type Bassin, type Couverture, type UniteDeGestion } from './bassin';

export interface Serie {
  propriete: number;
  unites: number[];
}

export function regrouper<E>(
  bassin: Bassin<E>,
  unites: number[],
  unitesVoisines: [number, number][],
  aUnPsg: boolean,
): { bassin: Bassin<E>; serie?: Serie; avenantPsg: boolean } {
  const choisies = unitesChoisies(bassin, unites);
  const propriete = choisies[0].propriete;
  if (choisies.some((u) => u.propriete !== propriete)) {
    throw new Error('regroupement refusé : les unités doivent être d\'une seule propriété (D-0198 K4)');
  }
  if (!sontToutesReliees(unites, unitesVoisines)) {
    return { bassin, serie: { propriete, unites: [...unites] }, avenantPsg: aUnPsg };
  }
  const [premiere, ...autres] = choisies;
  if (autres.some((u) => u.typeDePeuplement !== premiere.typeDePeuplement || !memesValeurs(u.etatParHectare, premiere.etatParHectare))) {
    throw new Error('fusion refusée : unités de types ou d\'états différents (D-0353 P5, D-0384 P1)');
  }
  const fondue: UniteDeGestion<E> = { ...premiere, couvertures: additionnerCouvertures(choisies.flatMap((u) => u.couvertures)) };
  const retirees = new Set(autres.map((u) => u.id));
  const nouvellesUnites = bassin.unites.filter((u) => !retirees.has(u.id)).map((u) => (u.id === premiere.id ? fondue : u));
  return { bassin: { ...bassin, unites: nouvellesUnites }, avenantPsg: aUnPsg };
}

// Les couvertures détachées deviennent une unité neuve, de même type et de même état à
// l'hectare ; l'unité d'origine garde le reste.
export function decouper<E>(
  bassin: Bassin<E>,
  unite: number,
  couverturesDetachees: Couverture[],
  aUnPsg: boolean,
): { bassin: Bassin<E>; nouvelleUnite: number; avenantPsg: boolean } {
  const [origine] = unitesChoisies(bassin, [unite]);
  const detachees = additionnerCouvertures(couverturesDetachees);
  const restantes = new Map(origine.couvertures.map((c) => [c.parcelle, c.surface]));
  for (const c of detachees) {
    const couverte = restantes.get(c.parcelle) ?? 0;
    if (!(Number.isSafeInteger(c.surface) && c.surface > 0) || c.surface > couverte) {
      throw new Error(`découpe refusée : l'unité ${unite} ne couvre pas ${c.surface} m² de la parcelle ${c.parcelle}`);
    }
    restantes.set(c.parcelle, couverte - c.surface);
  }
  const gardees = origine.couvertures
    .map((c) => ({ parcelle: c.parcelle, surface: restantes.get(c.parcelle) ?? 0 }))
    .filter((c) => c.surface > 0);
  if (gardees.length === 0) throw new Error(`découpe refusée : elle viderait l'unité ${unite}`);

  const nouvelleUnite = bassin.prochaineUnite;
  const unites = bassin.unites.flatMap((u) =>
    u.id === unite ? [{ ...u, couvertures: gardees }, { ...u, id: nouvelleUnite, couvertures: detachees }] : [u],
  );
  return { bassin: { ...bassin, unites, prochaineUnite: nouvelleUnite + 1 }, nouvelleUnite, avenantPsg: aUnPsg };
}

function unitesChoisies<E>(bassin: Bassin<E>, ids: number[]): UniteDeGestion<E>[] {
  if (ids.length === 0 || new Set(ids).size !== ids.length) throw new Error('unités choisies vides ou en double');
  return ids.map((id) => {
    const unite = bassin.unites.find((u) => u.id === id);
    if (unite === undefined) throw new Error(`unité ${id} inconnue`);
    return unite;
  });
}

// Vrai si les unités choisies forment un seul bloc par leurs paires de voisinage.
function sontToutesReliees(unites: number[], voisines: [number, number][]): boolean {
  const choisies = new Set(unites);
  const atteintes = new Set([unites[0]]);
  let aAjoute = true;
  while (aAjoute) {
    aAjoute = false;
    for (const [a, b] of voisines) {
      if (!choisies.has(a) || !choisies.has(b)) continue;
      if (atteintes.has(a) !== atteintes.has(b)) {
        atteintes.add(a);
        atteintes.add(b);
        aAjoute = true;
      }
    }
  }
  return atteintes.size === choisies.size;
}

// Une seule couverture par parcelle, dans l'ordre de première apparition.
function additionnerCouvertures(couvertures: Couverture[]): Couverture[] {
  const parParcelle = new Map<number, number>();
  for (const c of couvertures) parParcelle.set(c.parcelle, (parParcelle.get(c.parcelle) ?? 0) + c.surface);
  return [...parParcelle].map(([parcelle, surface]) => ({ parcelle, surface }));
}

// Égalité de valeur de deux états à l'hectare, quelle que soit leur forme.
function memesValeurs(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const clesA = Object.keys(a);
  const clesB = Object.keys(b);
  if (clesA.length !== clesB.length) return false;
  return clesA.every((cle) => memesValeurs((a as Record<string, unknown>)[cle], (b as Record<string, unknown>)[cle]));
}
