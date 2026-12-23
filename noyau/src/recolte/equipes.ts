// Équipes de chantier (D-0258) : une équipe = des machines et des salariés.
// Une équipe incomplète ne travaille pas.

import { lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';

export type TypeDEquipe = 'mecanisee' | 'manuelle' | 'cable' | 'cheval';
export type MembreDEquipe = 'abatteuse' | 'porteur' | 'debusqueur' | 'cable_mat' | 'equipement_bucheron' | 'cheval' | 'salaries';
export type Effectif = Partial<Record<MembreDEquipe, number>>;

export function creerEquipes(parametres: Parametres) {
  const compositions = lireValeur(parametres, 'composition_equipe') as Record<TypeDEquipe, Effectif>;
  const capacites = lireTable(parametres, 'capacite_chantiers_mois');

  // Ce qui manque pour former l'équipe ; vide si elle est complète.
  function manquesDeLEquipe(type: TypeDEquipe, disponible: Effectif): Effectif {
    const composition = compositions[type];
    if (composition === undefined) throw new Error(`paramètre « composition_equipe » : pas d'équipe « ${type} »`);
    const manques: Effectif = {};
    for (const [membre, voulu] of Object.entries(composition) as [MembreDEquipe, number][]) {
      const manque = voulu - (disponible[membre] ?? 0);
      if (manque > 0) manques[membre] = manque;
    }
    return manques;
  }

  return {
    manquesDeLEquipe,
    // Du matériel en plus ne fait pas travailler plus vite : c'est la capacité d'une équipe.
    capaciteMensuelle(type: TypeDEquipe, disponible: Effectif): number {
      const complete = Object.keys(manquesDeLEquipe(type, disponible)).length === 0;
      return complete ? valeurDeLaTable(capacites, type, 'capacite_chantiers_mois') : 0;
    },
  };
}
