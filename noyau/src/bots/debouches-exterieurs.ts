// Débouchés hors des scieries du bassin (D-0290 P1 et P2, D-0336) : acheteurs d'industrie
// et d'énergie, prix extérieur des négociants.

import type { Centimes } from '../argent/argent';
import { lireTable, valeurDeLaTable, type Parametres } from '../parametres';

const PREMIER_MOIS_DE_CHAUFFE = 10; // constante : D-0290 P1, d'octobre…
const DERNIER_MOIS_DE_CHAUFFE = 3; // constante : …à mars

export const estUnMoisDeChauffe = (mois: number): boolean => mois >= PREMIER_MOIS_DE_CHAUFFE || mois <= DERNIER_MOIS_DE_CHAUFFE;

export type QualiteDeGrume = 'A' | 'B' | 'C' | 'D';
const estDuChene = (essence: string) => essence.startsWith('chene');
const estDeQualite = (qualite: QualiteDeGrume) => qualite === 'A' || qualite === 'B';

// D-0407 P4 : dehors, transport payé, ou à l'industrie du bassin.
export const meilleureRevente = (recetteDehorsM3: number, prixIndustrieM3: number): number => Math.max(recetteDehorsM3, prixIndustrieM3);

export function creerDebouchesExterieurs(parametres: Parametres) {
  const saison = lireTable(parametres, 'saison_chauffe_energie');
  const nombreDAcheteurs = Object.values(lireTable(parametres, 'autres_acheteurs_par_bassin')).reduce((s, n) => s + n, 0);

  return {
    // Les acheteurs se partagent à parts égales le bois que les scieries ne prennent pas.
    capaciteAcheteurIndustrie: (volumeNonSciableDeReferenceM3: number, marge: number): number =>
      (volumeNonSciableDeReferenceM3 / nombreDAcheteurs) * (1 + marge),

    facteurSaisonEnergie(mois: number): number {
      return valeurDeLaTable(saison, estUnMoisDeChauffe(mois) ? 'octobre_mars' : 'avril_septembre', 'saison_chauffe_energie');
    },

    // D-0345 P3 : en attendant la série du scénario du dehors, seul le chêne C et D se paie autrement au
    // port, un peu au-dessus de l'intérieur.
    prixExterieur: (prixDeReference: Centimes, essence: string, qualite: QualiteDeGrume, rapportExportInterieurChene: number): Centimes =>
      estDuChene(essence) && !estDeQualite(qualite) ? Math.round(prixDeReference * rapportExportInterieurChene) : prixDeReference,

    // Le chêne de qualité des forêts publiques est réservé à qui le transforme (S-0152).
    negociantPeutAcheter: (essence: string, qualite: QualiteDeGrume, vendeur: 'publique' | 'prive' | 'joueur'): boolean =>
      vendeur !== 'publique' || !estDuChene(essence) || !estDeQualite(qualite),

    // D-0359 P1 : au-delà de cette part de bois d'œuvre, le lot est un lot de scierie. Le prix se paie au
    // bord de la route, donc sans transport à retirer (D-0360 P3).
    offreIndustrielleSurPied: (partBoisDOeuvre: number, partMax: number, prixBoisIndustrieM3: Centimes, couts: { abattageM3: Centimes; debardageM3: Centimes }): Centimes | null =>
      (partBoisDOeuvre > partMax ? null : prixBoisIndustrieM3 - couts.abattageM3 - couts.debardageM3),

    // D-0404 P2, D-0407 P4 : ce qu'une scierie ne scie pas vaut sa revente au bord de la route ; le reste, sa valeur d'usage.
    valeurDUnLotMixteM3: (parts: { partVolume: number; sciee: boolean; prixDuDehorsM3: Centimes; transportM3: Centimes; prixIndustrieM3: Centimes }[], valeurDUsageM3: Centimes): number =>
      parts.reduce((s, { partVolume, sciee, prixDuDehorsM3, transportM3, prixIndustrieM3 }) => s + partVolume * (sciee ? valeurDUsageM3 : meilleureRevente(prixDuDehorsM3 - transportM3, prixIndustrieM3)), 0),

    partVenteFaconnee: (proprietaire: 'publique' | 'prive', table: { publique: number }): number => (proprietaire === 'publique' ? table.publique : 0),

    // D-0382 P3 : ce que touche le joueur, sans la marge du négociant ni ses conteneurs.
    recetteDeVenteHorsDuBassin: (prixAuPort: Centimes, transport: Centimes, aideOuverte: boolean, aideTransport: Centimes): Centimes =>
      prixAuPort - transport + (aideOuverte ? aideTransport : 0),

    // D-0386 : avoir une scierie n'y change rien.
    venteHorsDuBassinOuverte: (_joueurAUneScierie: boolean): boolean => true,

    // D-0386 : en période humide, un camion ne va pas chercher le bois resté sur une piste.
    partLeJourMeme: (pisteHumide: boolean): boolean => !pisteHumide,

    negociantAchete: (prixLocal: Centimes, prixExterieur: Centimes, coutDuTransport: Centimes): boolean => prixLocal < prixExterieur - coutDuTransport,
  };
}
