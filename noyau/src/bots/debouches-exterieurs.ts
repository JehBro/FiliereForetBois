// Débouchés hors des scieries du bassin (D-0290 P1 et P2) : acheteurs d'industrie et
// d'énergie, prix extérieur des négociants.

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';

const PREMIER_MOIS_DE_CHAUFFE = 10; // constante : D-0290 P1, d'octobre…
const DERNIER_MOIS_DE_CHAUFFE = 3; // constante : …à mars

export function creerDebouchesExterieurs(parametres: Parametres) {
  const saison = lireTable(parametres, 'saison_chauffe_energie');
  const primeDuChene = lireNombre(parametres, 'prime_export_chene');
  const nombreDAcheteurs = Object.values(lireTable(parametres, 'autres_acheteurs_par_bassin')).reduce((s, n) => s + n, 0);

  return {
    // Les acheteurs se partagent à parts égales le bois que les scieries ne prennent pas.
    capaciteAcheteurIndustrie: (volumeNonSciableDeReferenceM3: number, marge: number): number =>
      (volumeNonSciableDeReferenceM3 / nombreDAcheteurs) * (1 + marge),

    facteurSaisonEnergie(mois: number): number {
      const chauffe = mois >= PREMIER_MOIS_DE_CHAUFFE || mois <= DERNIER_MOIS_DE_CHAUFFE;
      return valeurDeLaTable(saison, chauffe ? 'octobre_mars' : 'avril_septembre', 'saison_chauffe_energie');
    },

    // Le chêne s'exporte plus cher ; les autres essences valent dehors ce qu'elles valent ici.
    prixExterieur: (prixDeReference: Centimes, essence: string): Centimes =>
      essence.startsWith('chene') ? appliquerTaux(prixDeReference, tauxEnDixMilliemes(primeDuChene)) : prixDeReference,

    negociantAchete: (prixLocal: Centimes, prixExterieur: Centimes, coutDuTransport: Centimes): boolean => prixLocal < prixExterieur - coutDuTransport,
  };
}
