// Grandeurs de la forêt en entiers à précision fixe.
//
// D-0136 : le noyau compte en entiers, pour que les volumes soient exactement
// les mêmes partout. Un volume à l'hectare se compte en dix-millièmes de m³/ha :
// assez fin pour qu'un mois de croissance d'une parcelle peu productive reste visible.

export type VolumeParHa = number;

const UNITES_PAR_M3 = 10_000; // constante : précision fixe, 1 unité = 0,0001 m³/ha

export function depuisM3ParHa(m3: number): VolumeParHa {
  if (!Number.isFinite(m3)) throw new RangeError(`volume refusé : ${m3}`);
  return Math.round(m3 * UNITES_PAR_M3);
}

export function versM3ParHa(volume: VolumeParHa): number {
  return volume / UNITES_PAR_M3;
}

// Volume absolu (un lot, un chantier, un stock), avec la même précision fixe :
// 1 unité = 0,0001 m³. Il ne se mélange jamais avec un volume à l'hectare.
export type Volume = number;

export function depuisM3(m3: number): Volume {
  if (!Number.isFinite(m3)) throw new RangeError(`volume refusé : ${m3}`);
  return Math.round(m3 * UNITES_PAR_M3);
}

export function versM3(volume: Volume): number {
  return volume / UNITES_PAR_M3;
}
