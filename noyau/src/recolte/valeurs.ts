// Règles chiffrées de la récolte (D-0247), lues dans le fichier de paramètres.
//
// P1 : coût d'abattage et de débardage tiré uniformément dans une plage, plus
// l'organisation du chantier. P5 : erreur d'une classe sur la qualité annoncée,
// prix de départ par classe, effet de l'élagage. P6 : niveaux de desserte.

import { lireNombre, lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';
import type { ClasseDExploitabilite } from '../geographie/station';
import type { ClasseQualite } from '../supply/stocks';

export type TerrainDeRecolte = 'mecanisable' | 'cable';
export type NiveauDeDesserte = 'sans_desserte' | 'piste' | 'route_empierree';

export type DestinationDuBois = 'sciage' | 'industrie_energie';
export type NiveauDuFichierDeDesserte = 'aucune' | 'piste' | 'route_empierree';

interface NiveauDuFichier {
  multiplicateur_debardage: number;
  cout_m: number;
  humide_possible: boolean;
}

// Le fichier nomme « aucune » ce que le jeu appelle « sans desserte ».
const CLE_DU_NIVEAU: Record<NiveauDeDesserte, string> = {
  sans_desserte: 'aucune',
  piste: 'piste',
  route_empierree: 'route_empierree',
};

const CLASSES: ClasseQualite[] = ['Q1', 'Q2', 'Q3', 'rebut'];
const MOITIE = 0.5; // constante : le sens de l'erreur est tiré à pile ou face

export interface RegleDeRecolte {
  coutAbattageDebardageM3(terrain: TerrainDeRecolte, tirage: number, desserte?: NiveauDeDesserte): number;
  classeAnnoncee(vraie: ClasseQualite, martele: boolean, tirageErreur: number, tirageSens: number): ClasseQualite;
  prixDeReferenceDeLaClasse(prixQ2: number, classe: ClasseQualite, groupe: 'feuillus' | 'resineux'): number;
  partMonteeParLElagage(anneesDepuisLElagage: number): number;
  facteurDebardage(niveau: NiveauDeDesserte): number;
  chantierPossible(niveau: NiveauDeDesserte, periodeHumide: boolean): boolean;
  estEnPeriodeHumide(enRalentissementDHiver: boolean): boolean;
  chargesAnnexesETF(prixDuChantier: number): number;
  coutDeCreationParM(niveau: 'piste' | 'route_empierree'): number;
  destinationDuBois(diametreCm: number, groupe: 'resineux' | 'feuillus', taillis: boolean, essenceSciee: boolean): DestinationDuBois;
  prixBoisIndustrieParTonne(): number;
  cableNecessaire(pentePct: number, pisteAPorteeDeTreuil: boolean): boolean;
  desserteDeDepart(classe: ClasseDExploitabilite): NiveauDuFichierDeDesserte;
  niveauDeDepart(classe: ClasseDExploitabilite): NiveauDeDesserte;
}

export function creerRecolte(parametres: Parametres): RegleDeRecolte {
  const plages = lireValeur(parametres, 'cout_abattage_debardage') as Record<TerrainDeRecolte, [number, number]>;
  const organisation = lireNombre(parametres, 'cout_organisation_exploitation');
  const partDuDebardage = lireNombre(parametres, 'part_debardage_prix_exploitation');
  const partChargesAnnexes = lireNombre(parametres, 'part_charges_annexes_etf');
  const erreur = lireTable(parametres, 'erreur_qualite');
  // D-0289 P2 : en résineux, la qualité joue moins sur le prix.
  const ecarts = { feuillus: lireTable(parametres, 'ecarts_prix_qualite'), resineux: lireTable(parametres, 'ecarts_prix_qualite_resineux') };
  const elagage = lireTable(parametres, 'effet_intervention_qualite');
  const niveaux = lireValeur(parametres, 'niveaux_desserte') as Record<string, NiveauDuFichier>;

  const diametresMin = lireTable(parametres, 'diametre_min_sciage_cm');
  const prixIndustrie = lireNombre(parametres, 'prix_bois_industrie_t');
  const penteCable = lireNombre(parametres, 'pente_cable_pct');
  const dessertes = lireValeur(parametres, 'desserte_par_exploitabilite') as Record<ClasseDExploitabilite, NiveauDuFichierDeDesserte>;

  const niveau = (n: NiveauDeDesserte): NiveauDuFichier => {
    const trouve = niveaux[CLE_DU_NIVEAU[n]];
    if (trouve === undefined) throw new Error(`paramètre « niveaux_desserte » : pas de niveau « ${CLE_DU_NIVEAU[n]} »`);
    return trouve;
  };

  const desserteDeDepart = (classe: ClasseDExploitabilite): NiveauDuFichierDeDesserte => {
    const trouve = dessertes[classe];
    if (trouve === undefined) throw new Error(`paramètre « desserte_par_exploitabilite » : pas de classe « ${classe} »`);
    return trouve;
  };

  return {
    // P1 : uniforme entre les deux bornes, plus cout_organisation_exploitation.
    // D-0289 P3 : une mauvaise desserte renchérit le débardage, une part de ce prix.
    coutAbattageDebardageM3(terrain, tirage, desserte = 'route_empierree') {
      const plage = plages[terrain];
      if (plage === undefined) throw new Error(`paramètre « cout_abattage_debardage » : pas de terrain « ${terrain} »`);
      const surcout = partDuDebardage * (niveau(desserte).multiplicateur_debardage - 1);
      return (plage[0] + (plage[1] - plage[0]) * tirage) * (1 + surcout) + organisation;
    },

    // P5 : l'annonce est fausse d'une classe avec la chance d'erreur_qualite. Le sens
    // est tiré à pile ou face (D-0241 : lois uniformes) ; une classe extrême ne peut
    // se tromper que vers sa seule voisine.
    classeAnnoncee(vraie, martele, tirageErreur, tirageSens) {
      const chance = valeurDeLaTable(erreur, martele ? 'martelage_payant' : 'defaut', 'erreur_qualite');
      if (tirageErreur >= chance) return vraie;
      const rang = CLASSES.indexOf(vraie);
      const versLeHaut = rang === CLASSES.length - 1 || (rang > 0 && tirageSens < MOITIE);
      return CLASSES[versLeHaut ? rang - 1 : rang + 1];
    },

    prixDeReferenceDeLaClasse(prixQ2, classe, groupe) {
      return prixQ2 * valeurDeLaTable(ecarts[groupe], classe, 'ecarts_prix_qualite');
    },

    partMonteeParLElagage(anneesDepuisLElagage) {
      const delai = valeurDeLaTable(elagage, 'delai_ans', 'effet_intervention_qualite');
      return anneesDepuisLElagage < delai ? 0 : valeurDeLaTable(elagage, 'part_bille_pied', 'effet_intervention_qualite');
    },

    facteurDebardage: (n) => niveau(n).multiplicateur_debardage,
    chantierPossible: (n, periodeHumide) => !periodeHumide || niveau(n).humide_possible,
    // D-0293 P8 : la période humide, ce sont les jours du ralentissement d'hiver.
    estEnPeriodeHumide: (enRalentissementDHiver) => enRalentissementDHiver,
    // D-0293 P2 : gazole, assurance et transferts de machines.
    chargesAnnexesETF: (prixDuChantier) => prixDuChantier * partChargesAnnexes,
    coutDeCreationParM: (n) => niveau(n).cout_m,

    // D-0288 P7.
    destinationDuBois(diametreCm, groupe, taillis, essenceSciee) {
      const assezGros = diametreCm >= valeurDeLaTable(diametresMin, groupe, 'diametre_min_sciage_cm');
      return assezGros && !taillis && essenceSciee ? 'sciage' : 'industrie_energie';
    },
    prixBoisIndustrieParTonne: () => prixIndustrie,

    // D-0288 P9. La pente connue est le bas d'une classe de l'IGN : une unité classée
    // « 30 à 45 % » est donc au-delà de 30 %.
    // D-0301 P4 : avec une piste à portée de treuil, les engins travaillent depuis la piste.
    cableNecessaire: (pentePct, pisteAPorteeDeTreuil) => pentePct >= penteCable && !pisteAPorteeDeTreuil,
    desserteDeDepart,
    niveauDeDepart(classe) {
      const nom = desserteDeDepart(classe);
      return nom === 'aucune' ? 'sans_desserte' : nom;
    },
  };
}
