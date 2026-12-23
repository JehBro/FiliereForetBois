// Comment une coupe se découpe pour la vente (D-0295 P1).

// Le moins de lots possible, sans dépasser le volume permis.
export function nombreDeLots(volumeM3: number, volumeMaxLotM3: number): number {
  if (!(volumeMaxLotM3 > 0)) throw new RangeError(`volume maximum d'un lot refusé : ${volumeMaxLotM3}`);
  return Math.max(1, Math.ceil(volumeM3 / volumeMaxLotM3));
}

// Des lots égaux, chacun avec les essences et les qualités de la coupe en proportion.
export function lotsDUneCoupe(composition: Record<string, number>, volumeMaxLotM3: number): Record<string, number>[] {
  const volumes = Object.entries(composition);
  const nombre = nombreDeLots(volumes.reduce((somme, [, volume]) => somme + volume, 0), volumeMaxLotM3);
  return Array.from({ length: nombre }, () => Object.fromEntries(volumes.map(([cle, volume]) => [cle, volume / nombre])));
}
