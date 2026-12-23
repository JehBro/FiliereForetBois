// Coupe finale et renouvellement (D-0288 P2 et P3).

import { lireTable, valeurDeLaTable, type Parametres } from '../parametres';

export type GroupeDePlantation = 'pin_maritime' | 'autres_resineux' | 'peuplier' | 'feuillus';

export interface ClasseDeDiametre {
  diametreCm: number; // au centre de la classe
  volume: number;
}

const DEMI_CLASSE_CM = 5; // constante : classes de 10 cm, D-0180
// Les classes de l'IGN reprises par D-0180 portent un nom rond : « 50 » va de 47,5 à 57,5 cm.
const DECALAGE_DU_NOM_CM = 2.5; // constante : écart entre le nom et le bas de la classe

export function centreDeLaClasseCm(borneBasseCm: number): number {
  return borneBasseCm + DEMI_CLASSE_CM;
}

export function centreDeLaClasseNommee(nomCm: number): number {
  return centreDeLaClasseCm(nomCm - DECALAGE_DU_NOM_CM);
}

// P2 : diamètre moyen pondéré par le volume.
export function diametreMoyen(classes: ClasseDeDiametre[]): number {
  const total = classes.reduce((s, c) => s + c.volume, 0);
  if (!(total > 0)) throw new RangeError('diamètre moyen : aucun volume');
  return classes.reduce((s, c) => s + c.diametreCm * c.volume, 0) / total;
}

export function exploitable(diametreMoyenCm: number, diametreDExploitabiliteCm: number): boolean {
  return diametreMoyenCm >= diametreDExploitabiliteCm;
}

export function taillisACouper(ageAnnees: number, ageDeCoupe: number): boolean {
  return ageAnnees >= ageDeCoupe;
}

// P3 : résineux et peuplier sont plantés et payés, les feuillus se régénèrent seuls.
export function groupeDePlantation(essence: string, groupe: 'feuillus' | 'resineux'): GroupeDePlantation {
  if (essence === 'pin_maritime' || essence === 'peuplier') return essence;
  return groupe === 'resineux' ? 'autres_resineux' : 'feuillus';
}

export function creerPlantation(parametres: Parametres) {
  const couts = lireTable(parametres, 'cout_plantation_ha');
  return {
    coutDePlantationHa: (groupe: GroupeDePlantation): number => valeurDeLaTable(couts, groupe, 'cout_plantation_ha'),
  };
}
