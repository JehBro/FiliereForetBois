// Coupe finale et renouvellement (D-0288 P2 et P3).

import { lireTable, valeurDeLaTable, type Parametres } from '../parametres';

export type GroupeDePlantation = 'pin_maritime' | 'autres_resineux' | 'peuplier' | 'feuillus';

export interface ClasseDeDiametre {
  diametreCm: number; // celui de la classe
  volume: number;
}

// D-0292 P8 : une classe de 10 cm porte le nom de son centre (« 50 » va de 45 à 55 cm) ; la
// dernière, ouverte, compte pour diametre_classe_ouverte_cm.
export function diametreDeLaClasseCm(nomCm: number, ouverte: boolean, diametreClasseOuverteCm: number): number {
  return ouverte ? diametreClasseOuverteCm : nomCm;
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
