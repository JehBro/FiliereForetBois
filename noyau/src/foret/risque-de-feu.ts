// Où et quand la forêt risque de brûler (D-0293 P5, D-0295 P4).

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

export interface EtatDuCombustible {
  sousBoisDeLande: boolean;
  debroussaillee: boolean;
  anneesDepuisEclaircie: number | null;
}

const ANNEES_D_EFFET_DE_L_ECLAIRCIE = 5; // constante : D-0241 R1, nommé dans facteurs_inflammabilite (éclairci_5_ans)

export function creerRisqueDeFeu(parametres: Parametres) {
  const poids = lireTable(parametres, 'poids_mensuel_feu');
  const combustibilites = lireTable(parametres, 'combustibilite_type');
  const facteurs = lireTable(parametres, 'facteurs_inflammabilite');
  const facteur = (nom: string) => valeurDeLaTable(facteurs, nom, 'facteurs_inflammabilite');
  const partsBrulees = lireTable(parametres, 'part_foret_brulee_an');
  return {
    poidsMensuelDuFeu: (mois: number): number => valeurDeLaTable(poids, String(mois), 'poids_mensuel_feu'),
    // D-0295 P4 : une seule échelle, celle du type ; l'état du sous-bois la multiplie (D-0241 R1).
    combustibilite(type: TypeCombustible, etat: EtatDuCombustible): number {
      const eclairciRecemment = etat.anneesDepuisEclaircie !== null && etat.anneesDepuisEclaircie < ANNEES_D_EFFET_DE_L_ECLAIRCIE;
      return (
        valeurDeLaTable(combustibilites, NOM_DU_FICHIER[type], 'combustibilite_type') *
        (etat.sousBoisDeLande ? facteur('lande') : 1) *
        (etat.debroussaillee ? facteur('débroussaillé') : 1) *
        (eclairciRecemment ? facteur('éclairci_5_ans') : 1)
      );
    },
    partDeForetBruleeParAn: (region: string): number => valeurDeLaTable(partsBrulees, region, 'part_foret_brulee_an'),
  };
}
