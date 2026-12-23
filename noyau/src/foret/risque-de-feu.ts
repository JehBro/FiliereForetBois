// Où et quand la forêt risque de brûler (D-0293 P5).

import { lireTable, valeurDeLaTable, type Parametres } from '../parametres';

export type TypeCombustible = 'resineux_plantation' | 'resineux_montagne' | 'chenes' | 'autres_feuillus' | 'taillis' | 'peupleraie';

// Le fichier nomme les types comme les lois de peuplement ; les feuillus irréguliers y ont
// la valeur des autres feuillus.
const NOM_DU_FICHIER: Record<TypeCombustible, string> = {
  resineux_plantation: '4 Résineux plantation',
  resineux_montagne: '5 Résineux montagne',
  chenes: '1 Chênes réguliers',
  autres_feuillus: '2 Autres feuillus réguliers',
  taillis: '6 Taillis',
  peupleraie: '7 Peupleraie',
};

export function creerRisqueDeFeu(parametres: Parametres) {
  const poids = lireTable(parametres, 'poids_mensuel_feu');
  const combustibilites = lireTable(parametres, 'combustibilite_type');
  const partsBrulees = lireTable(parametres, 'part_foret_brulee_an');
  return {
    poidsMensuelDuFeu: (mois: number): number => valeurDeLaTable(poids, String(mois), 'poids_mensuel_feu'),
    // À ne pas confondre avec la combustibilité d'un sous-bois (D-0241 R1, foret/aleas.ts).
    combustibiliteDuPeuplement: (type: TypeCombustible): number => valeurDeLaTable(combustibilites, NOM_DU_FICHIER[type], 'combustibilite_type'),
    partDeForetBruleeParAn: (region: string): number => valeurDeLaTable(partsBrulees, region, 'part_foret_brulee_an'),
  };
}
