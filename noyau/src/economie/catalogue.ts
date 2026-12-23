// Catalogue des actifs neufs (D-0257, D-0258), lu dans le fichier de paramètres.
//
// Le jeu fixe le prix neuf ; un actif d'occasion est estimé à sa valeur comptable
// (actifs.ts) et son prix se négocie (D-0182).

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';

export type ActifDuCatalogue =
  | 'camion'
  | 'grande_canter'
  | 'moyenne'
  | 'petite_ruban'
  | 'sechoir'
  | 'atelier_granulation'
  | 'atelier_plaquettes'
  | 'abatteuse'
  | 'porteur'
  | 'debusqueur'
  | 'cable_mat'
  | 'equipement_bucheron'
  | 'cheval';

// D-0258, I-0116 P5 : l'aide porte sur le prix « des machines », plus le cheval. Le petit
// équipement de bûcheron, catégorie à part, n'y a pas droit, ni le reste du catalogue.
const ACTIFS_AIDES: ReadonlySet<ActifDuCatalogue> = new Set<ActifDuCatalogue>([
  'abatteuse',
  'porteur',
  'debusqueur',
  'cable_mat',
  'cheval',
]);

export function creerCatalogue(parametres: Parametres) {
  const prix = lireTable(parametres, 'prix_achat_neuf');
  const prixDepotParM3 = lireNombre(parametres, 'prix_depot_par_m3');
  const entretienDuCheval = lireNombre(parametres, 'entretien_cheval_an');
  const aides = lireTable(parametres, 'aide_investissement_machines');
  const partDeBase = valeurDeLaTable(aides, 'base', 'aide_investissement_machines');

  return {
    prixNeuf: (actif: ActifDuCatalogue): Centimes => depuisEuros(valeurDeLaTable(prix, actif, 'prix_achat_neuf')),

    prixDuDepot(capaciteM3: number): Centimes {
      if (!(capaciteM3 > 0)) throw new RangeError(`capacité de dépôt refusée : ${capaciteM3}`);
      return depuisEuros(prixDepotParM3 * capaciteM3);
    },

    entretienAnnuelDuCheval: (): Centimes => depuisEuros(entretienDuCheval),

    // Le câble-mât et le cheval ont leur propre part ; les autres machines, la part de base.
    aideALInvestissement(actif: ActifDuCatalogue, prixPaye: Centimes): Centimes {
      if (!ACTIFS_AIDES.has(actif)) return 0;
      return appliquerTaux(prixPaye, tauxEnDixMilliemes(aides[actif] ?? partDeBase));
    },
  };
}
