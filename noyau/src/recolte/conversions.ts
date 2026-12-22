// Conversions entre unités de bois, par essence (R04-15, coefficients S-0163).
//
// Toutes les conversions passent par le m³ sur écorce, l'unité où les trois
// coefficients de l'essence sont définis : l'aller-retour est donc sans perte.

export interface CoefficientsDeConversion {
  // Part du volume sur écorce occupée par l'écorce.
  tauxEcorce: number;
  // m³ apparents (ex-stères) pour 1 m³ de bois sur écorce.
  m3ApparentParM3: number;
  // Masse volumique du bois vert sur écorce, en kg/m³.
  masseVolumiqueKgParM3: number;
}

export type UniteDeBois = 'm3_sur_ecorce' | 'm3_sous_ecorce' | 'm3_apparent' | 'tonne';

const KG_PAR_TONNE = 1000; // constante : unité de masse

export function convertir(
  quantite: number,
  de: UniteDeBois,
  vers: UniteDeBois,
  coefficients: CoefficientsDeConversion,
): number {
  verifierCoefficients(coefficients);
  if (!Number.isFinite(quantite)) throw new RangeError(`quantité refusée : ${quantite}`);
  return depuisSurEcorce(versSurEcorce(quantite, de, coefficients), vers, coefficients);
}

function versSurEcorce(quantite: number, de: UniteDeBois, c: CoefficientsDeConversion): number {
  switch (de) {
    case 'm3_sur_ecorce':
      return quantite;
    case 'm3_sous_ecorce':
      return quantite / (1 - c.tauxEcorce);
    case 'm3_apparent':
      return quantite / c.m3ApparentParM3;
    case 'tonne':
      return (quantite * KG_PAR_TONNE) / c.masseVolumiqueKgParM3;
  }
}

function depuisSurEcorce(surEcorce: number, vers: UniteDeBois, c: CoefficientsDeConversion): number {
  switch (vers) {
    case 'm3_sur_ecorce':
      return surEcorce;
    case 'm3_sous_ecorce':
      return surEcorce * (1 - c.tauxEcorce);
    case 'm3_apparent':
      return surEcorce * c.m3ApparentParM3;
    case 'tonne':
      return (surEcorce * c.masseVolumiqueKgParM3) / KG_PAR_TONNE;
  }
}

function verifierCoefficients(c: CoefficientsDeConversion): void {
  if (!(c.tauxEcorce >= 0 && c.tauxEcorce < 1)) throw new RangeError(`taux d'écorce refusé : ${c.tauxEcorce}`);
  if (!(c.m3ApparentParM3 > 0)) throw new RangeError(`coefficient d'empilage refusé : ${c.m3ApparentParM3}`);
  if (!(c.masseVolumiqueKgParM3 > 0)) throw new RangeError(`masse volumique refusée : ${c.masseVolumiqueKgParM3}`);
}
