// Débouchés hors des scieries du bassin (D-0290 P1 et P2, D-0336) : acheteurs d'industrie
// et d'énergie, prix extérieur des négociants.

import type { Centimes } from '../argent/argent';
import { lireTable, valeurDeLaTable, type Parametres } from '../parametres';

const PREMIER_MOIS_DE_CHAUFFE = 10; // constante : D-0290 P1, d'octobre…
const DERNIER_MOIS_DE_CHAUFFE = 3; // constante : …à mars

export type QualiteDeGrume = 'A' | 'B' | 'C' | 'D';
const estDuChene = (essence: string) => essence.startsWith('chene');
const estDeQualite = (qualite: QualiteDeGrume) => qualite === 'A' || qualite === 'B';

export function creerDebouchesExterieurs(parametres: Parametres) {
  const saison = lireTable(parametres, 'saison_chauffe_energie');
  const nombreDAcheteurs = Object.values(lireTable(parametres, 'autres_acheteurs_par_bassin')).reduce((s, n) => s + n, 0);

  return {
    // Les acheteurs se partagent à parts égales le bois que les scieries ne prennent pas.
    capaciteAcheteurIndustrie: (volumeNonSciableDeReferenceM3: number, marge: number): number =>
      (volumeNonSciableDeReferenceM3 / nombreDAcheteurs) * (1 + marge),

    facteurSaisonEnergie(mois: number): number {
      const chauffe = mois >= PREMIER_MOIS_DE_CHAUFFE || mois <= DERNIER_MOIS_DE_CHAUFFE;
      return valeurDeLaTable(saison, chauffe ? 'octobre_mars' : 'avril_septembre', 'saison_chauffe_energie');
    },

    // En attendant la série du scénario du dehors, seul le chêne C et D a son propre prix au port.
    prixExterieur: (prixDeReference: Centimes, essence: string, qualite: QualiteDeGrume, prixExportCheneCD: Centimes): Centimes =>
      estDuChene(essence) && !estDeQualite(qualite) ? prixExportCheneCD : prixDeReference,

    // Le chêne de qualité des forêts publiques est réservé à qui le transforme (S-0152).
    negociantPeutAcheter: (essence: string, qualite: QualiteDeGrume, vendeur: 'publique' | 'prive' | 'joueur'): boolean =>
      vendeur !== 'publique' || !estDuChene(essence) || !estDeQualite(qualite),

    partVenteFaconnee: (proprietaire: 'publique' | 'prive', table: { publique: number }): number => (proprietaire === 'publique' ? table.publique : 0),

    negociantAchete: (prixLocal: Centimes, prixExterieur: Centimes, coutDuTransport: Centimes): boolean => prixLocal < prixExterieur - coutDuTransport,
  };
}
