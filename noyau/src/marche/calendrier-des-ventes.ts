// Canaux de vente des bots propriétaires et calendrier des séances (D-0288 P4 et P5).

import { lireNombre, lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';

export type Vendeur = 'A1' | 'A2' | 'A3' | 'A4' | 'publique';

interface CalendrierDuFichier {
  mois_des_grandes: number[];
  jour_de_la_semaine: number; // 0 = lundi
  publication_jours: number;
}

const JOURS_PAR_SEMAINE = 7; // constante : calendrier

export function creerCalendrierDesVentes(parametres: Parametres) {
  const parts = lireTable(parametres, 'part_vente_en_seance');
  const seances = lireValeur(parametres, 'calendrier_seances') as CalendrierDuFichier;
  const seancesAvantRetrait = lireNombre(parametres, 'seances_avant_retrait');
  const estUneGrandeSeance = (mois: number): boolean => seances.mois_des_grandes.includes(mois);

  return {
    partVendueEnSeance: (vendeur: Vendeur): number => valeurDeLaTable(parts, vendeur, 'part_vente_en_seance'),
    canalDUnInvendu: (): 'gre_a_gre' => 'gre_a_gre',
    estUneGrandeSeance,
    // Les lots publics ne passent qu'aux grandes séances.
    lotPublicAdmis: estUneGrandeSeance,
    // La séance du mois tombe la première fois que ce jour de la semaine arrive.
    estLeJourDeLaSeance: (jourDuMois: number, jourDeLaSemaine: number): boolean =>
      jourDuMois <= JOURS_PAR_SEMAINE && jourDeLaSemaine === seances.jour_de_la_semaine,
    joursDePublication: seances.publication_jours,
    // D-0289 P5 : un lot que personne ne prend est retiré, puis représenté plus tard.
    // D-0337 P2 : un bois menacé, lui, revient à chaque séance.
    lotRetire: (seancesSansVente: number, boisMenace: boolean): boolean => !boisMenace && seancesSansVente >= seancesAvantRetrait,
    moisAvantRepresentation: lireNombre(parametres, 'delai_representation_mois'),
  };
}
