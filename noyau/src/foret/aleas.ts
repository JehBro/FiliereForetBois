// Aléas de la forêt : tempête (D-0230, D-0248), scolytes (D-0231), incendie (D-0232)
// et gibier (D-0239), avec les valeurs et les formes de D-0241.
//
// Ces fonctions décident d'un fait à partir d'un tirage déjà fait : le tirage
// lui-même vient de la source de hasard de la partie (D-0136). Les valeurs
// nommées PARAMÈTRE dans le registre arrivent par `creerAleas`, lues dans le
// fichier de paramètres par `parametresAleasDepuis`, jamais en dur.

import { longueurDuMois } from '../temps/calendrier';
import {
  cleDuJeu,
  lireListe,
  lireNombre,
  lireTable,
  lireTableParEssence,
  valeurDeLaTable,
  type Parametres,
} from '../parametres';

export type Pression = 'faible' | 'moyenne' | 'forte';
export type CauseDeDepart = 'travaux' | 'infrastructures' | 'interface_habitat_foret' | 'malveillance' | 'foudre';
export type Degats = 'lourds' | 'legers' | 'aucun';
export type GroupeDeHauteur = 'resineux' | 'feuillus';
export type Coupure = 'route' | 'piste_dfci' | 'pare_feu' | 'autre_piste';

// D-0241 R4 : paliers du barème S-0304, en centimes par hectare.
export interface PaliersDeSurface {
  moinsDe4Ha: number;
  de4A10Ha: number;
  plusDe10Ha: number;
}

export interface ParametresAleas {
  probabiliteTempeteMajeure: number; // probabilite_tempete_majeure
  sensibiliteVent: Record<string, number>; // sensibilite_vent
  facteurSol: { superficiel: number; engorgeEnHiver: number; lesDeux: number; autre: number }; // facteur_sol
  facteurExpositionOuest: number; // facteur_exposition_ouest_tempete
  partAbattueSelonLaHauteur: { sousSeuil: number; jusquA25M: number; auDela25M: number }; // part_abattue
  seuilHauteurTempeteM: Record<GroupeDeHauteur, number>; // seuil_hauteur_tempete_m
  partEpiceaTueeParAnnee: number[]; // mortalite_epidemie_scolytes
  facteurEteChaud: number; // facteur_ete_chaud_scolytes
  partSortiePourProteger: number; // part_sortie_lutte_scolytes
  chanceDArret: Record<Coupure, number>; // chance_arret_feu
  facteurMassifEquipe: number; // facteur_massif_equipe_dfci
  partDetruiteSansPreparation: number; // part_detruite_sans_preparation (D-0217 C3, D-0241 R3, D-0250 P4)
  tauxAbroutissement: Record<Pression, number>; // taux_abroutissement
  appetence: Record<string, number>; // appetence
  facteurRegenerationNaturelle: number; // facteur_abroutissement_regeneration_naturelle (D-0239 G1, D-0250 P4)
  amendeDebroussaillementParM2Centimes: number; // amende_old_m2
  cloture: PaliersDeSurface; // cout_cloture_gibier
  protectionsIndividuelles: PaliersDeSurface; // cout_protection_individuelle
}

const MOIS_DE_DEBUT_DE_L_HIVER = 10; // constante : D-0230 T1, l'hiver va d'octobre…
const MOIS_DE_FIN_DE_L_HIVER = 3; // constante : …à mars
const DIRECTION_MAXIMALE_DEGRES = 45; // constante : D-0230 T2, de l'ouest-est (0°) au sud-ouest-nord-est (45°)
const PART_DU_COEUR_DU_COULOIR = 0.4; // constante : D-0214 et D-0230 T2, dégâts lourds sur 40 % de la zone touchée
const PRINTEMPS_DE_BASCULE_APRES_TEMPETE = 2; // constante : D-0231 S2, deuxième printemps après la tempête
const ETES_CALMES_POUR_RETOMBER = 2; // constante : D-0231 S5
const OUEST_DE_DEGRES = 225; // constante : D-0291, du sud-ouest…
const OUEST_A_DEGRES = 315; // constante : …au nord-ouest
const MOIS_PAR_AN = 12; // constante : calendrier
const HAUTEUR_DU_DERNIER_PALIER_M = 25; // constante : D-0248 P3, palier nommé dans part_abattue (jusqu_a_25_m)
const SURFACE_DU_PREMIER_PALIER_HA = 4; // constante : D-0241 R4, paliers du barème S-0304 nommés dans le fichier
const SURFACE_DU_DERNIER_PALIER_HA = 10; // constante : idem
const CENTIMES_PAR_EURO = 100; // constante : D-0136, l'argent compte en centimes

const CAUSES_DE_DEPART: CauseDeDepart[] = ['travaux', 'infrastructures', 'interface_habitat_foret', 'malveillance', 'foudre'];

function verifierTirage(tirage: number): void {
  if (!Number.isFinite(tirage) || tirage < 0 || tirage >= 1) throw new RangeError(`tirage refusé : ${tirage} (attendu dans [0, 1[)`);
}

function valeurDe(table: Record<string, number>, cle: string, quoi: string): number {
  const valeur = table[cle];
  if (valeur === undefined) throw new RangeError(`${quoi} inconnue pour « ${cle} »`);
  return valeur;
}

// D-0241 R4 : sous 4 ha, de 4 à 10 ha compris, au-delà.
function selonLaSurface(paliers: PaliersDeSurface, surfaceHa: number): number {
  if (!(surfaceHa > 0)) throw new RangeError(`surface refusée : ${surfaceHa}`);
  if (surfaceHa < SURFACE_DU_PREMIER_PALIER_HA) return paliers.moinsDe4Ha;
  if (surfaceHa <= SURFACE_DU_DERNIER_PALIER_HA) return paliers.de4A10Ha;
  return paliers.plusDe10Ha;
}

// Mois de l'hiver dans l'ordre : octobre, novembre, décembre, janvier, février, mars.
function moisDeLHiver(): number[] {
  const mois: number[] = [];
  for (let m = MOIS_DE_DEBUT_DE_L_HIVER; m !== MOIS_DE_FIN_DE_L_HIVER + 1; m = (m % MOIS_PAR_AN) + 1) mois.push(m);
  return mois;
}

// sensibilite_vent nomme des groupes d'essences ; les pins et les chênes y sont réunis.
// `autres_resineux` suit l'épicéa, comme dans correspondance_essences.
const GROUPE_AU_VENT: Record<string, string> = {
  autres_resineux: 'epicea', peuplier: 'peupliers', pin_sylvestre: 'autres_pins', pin_laricio: 'autres_pins',
  chene_rouvre: 'chenes', chene_pedoncule: 'chenes', chene_pubescent: 'chenes', chataignier: 'autres_feuillus',
};

export function creerAleas(p: ParametresAleas) {
  return {
    parametres: (): ParametresAleas => p,

    // D-0230 T1 : une tempête majeure frappe la région cet hiver si le tirage est sous la probabilité.
    tempeteCetHiver(tirage: number, probabilite: number): boolean {
      return tirage < probabilite;
    },

    // D-0230 T1 : la date est tirée dans l'hiver ; chaque jour d'octobre à mars a la même chance.
    moisDeLaTempete(tirage: number): number {
      verifierTirage(tirage);
      const mois = moisDeLHiver();
      const joursDeLHiver = mois.reduce((somme, m) => somme + longueurDuMois(m), 0);
      let jour = Math.floor(tirage * joursDeLHiver);
      for (const m of mois) {
        if (jour < longueurDuMois(m)) return m;
        jour -= longueurDuMois(m);
      }
      return MOIS_DE_FIN_DE_L_HIVER;
    },

    // D-0230 T2 : direction tirée entre ouest-est (0°) et sud-ouest-nord-est (45°).
    directionDuCouloir(tirage: number): number {
      verifierTirage(tirage);
      return tirage * DIRECTION_MAXIMALE_DEGRES;
    },

    // D-0230 T2, D-0214 : distance à l'axe rapportée à la demi-largeur du couloir.
    degatsDansLeCouloir(distanceRelativeALAxe: number): Degats {
      const distance = Math.abs(distanceRelativeALAxe);
      if (distance <= PART_DU_COEUR_DU_COULOIR) return 'lourds';
      if (distance <= 1) return 'legers';
      return 'aucun';
    },

    // D-0230 T3 : d'après les relevés IGN (PROF2, PGLEY, PPSEUDO) hérités par l'unité.
    facteurSol(sol: { superficiel: boolean; engorgeEnHiver: boolean }): number {
      if (sol.superficiel && sol.engorgeEnHiver) return p.facteurSol.lesDeux;
      if (sol.superficiel) return p.facteurSol.superficiel;
      if (sol.engorgeEnHiver) return p.facteurSol.engorgeEnHiver;
      return p.facteurSol.autre;
    },

    // D-0291 : null pour une unité de plaine sans pente, qui n'a pas d'exposition.
    facteurExposition(expositionDegres: number | null): number {
      const alOuest = expositionDegres !== null && expositionDegres >= OUEST_DE_DEGRES && expositionDegres <= OUEST_A_DEGRES;
      return alOuest ? p.facteurExpositionOuest : 1;
    },

    // D-0248 P3 : sous le seuil du groupe, jusqu'à 25 m compris, au-delà.
    partSelonLaHauteur(hauteurDominanteM: number, groupe: GroupeDeHauteur): number {
      const parts = p.partAbattueSelonLaHauteur;
      if (hauteurDominanteM < p.seuilHauteurTempeteM[groupe]) return parts.sousSeuil;
      if (hauteurDominanteM <= HAUTEUR_DU_DERNIER_PALIER_M) return parts.jusquA25M;
      return parts.auDela25M;
    },

    // D-0230 T3 : par essence du jeu.
    sensibiliteAuVent: (essence: string): number => valeurDe(p.sensibiliteVent, GROUPE_AU_VENT[essence] ?? essence, 'sensibilité au vent'),

    // D-0230 T3 : part_abattue[hauteur] × sensibilite_vent[essence] × facteur_sol, au plus tout le peuplement.
    partAbattue(partSelonHauteur: number, sensibiliteVent: number, facteurSol: number): number {
      return Math.min(1, partSelonHauteur * sensibiliteVent * facteurSol);
    },

    // D-0331 P4 : moins de dégâts sur les bords du couloir qu'en son cœur.
    partAbattueSurLesBords: (partAuCoeur: number, partBords: number): number => partAuCoeur * partBords,

    // D-0231 S1 : hôtes du typographe et des scolytes des pins.
    peutEtreAttaquee(
      essence: 'epicea' | 'sapin' | 'pin',
      situation: { chablis: boolean; epidemie: boolean; anneeSeche: boolean },
    ): boolean {
      if (essence === 'epicea') return situation.chablis || situation.epidemie;
      if (essence === 'sapin') return situation.anneeSeche;
      return situation.chablis;
    },

    // D-0231 S2 : bascule au deuxième printemps après une tempête si les chablis
    // d'épicéa restés dépassent le seuil, ou après un été sec.
    basculeEnEpidemie(e: {
      printempsDepuisLaTempete: number | null;
      chablisEpiceaRestesM3Ha: number;
      seuilChablis: number;
      zClimatiqueDeLEte: number;
      seuilSecheresse: number;
    }): boolean {
      const apresTempete =
        e.printempsDepuisLaTempete === PRINTEMPS_DE_BASCULE_APRES_TEMPETE && e.chablisEpiceaRestesM3Ha > e.seuilChablis;
      const apresSecheresse = e.zClimatiqueDeLEte < e.seuilSecheresse;
      return apresTempete || apresSecheresse;
    },

    // D-0231 S3 : profil 2 %, 7 %, 9 % (S-0230) ; un été chaud multiplie la mortalité de l'année.
    // D-0241 R9 : après la dernière année du profil, la dernière valeur jusqu'à la retombée.
    partEpiceaTuee(anneeDEpidemie: number, eteChaud: boolean, parametres: ParametresAleas): number {
      if (!Number.isSafeInteger(anneeDEpidemie) || anneeDEpidemie < 1) {
        throw new RangeError(`année d'épidémie refusée : ${anneeDEpidemie}`);
      }
      const profil = parametres.partEpiceaTueeParAnnee;
      const part = profil[Math.min(anneeDEpidemie, profil.length) - 1];
      return part * (eteChaud ? parametres.facteurEteChaud : 1);
    },

    // D-0231 S4 : sortir assez d'arbres attaqués avant l'envol de fin avril évite un nouveau foyer.
    creeUnFoyer(partSortie: number, sortieAvantLEnvol: boolean): boolean {
      return !(sortieAvantLEnvol && partSortie >= p.partSortiePourProteger);
    },

    // D-0231 S5 : l'épidémie retombe après deux étés sans sécheresse et sans chablis frais.
    epidemieRetombe(etesCalmesDeSuite: number): boolean {
      return etesCalmesDeSuite >= ETES_CALMES_POUR_RETOMBER;
    },

    // D-0232 I1 bis : chaque départ vient d'une cause localisée sur la carte.
    causesDeDepart(): CauseDeDepart[] {
      return [...CAUSES_DE_DEPART];
    },

    // D-0232 I1 bis : chaque chance est multipliée par le danger du jour.
    chanceDeDepart(chanceDeBase: number, dangerDuJour: number): number {
      return chanceDeBase * dangerDuJour;
    },

    // D-0241 R2 : chance par type de coupure, × facteur en massif équipé, au plus 1.
    chanceDArret(coupure: Coupure, massifEquipeDFCI: boolean): number {
      const chance = valeurDe(p.chanceDArret, coupure, 'chance d\'arrêt');
      return Math.min(1, chance * (massifEquipeDFCI ? p.facteurMassifEquipe : 1));
    },

    // D-0333 P4 : les secours viennent par une voie que leurs engins peuvent prendre, route ou piste
    // DFCI ; ailleurs, ils n'y changent rien. D-0334 P1 : sans coupure, une lisière peut encore suffire.
    chanceDArretAvecSecours(coupure: Coupure | null, massifEquipeDFCI: boolean, { chanceArretSecours, facteurMassifEquipe, chanceArretSansCoupure }: { chanceArretSecours: number; facteurMassifEquipe: number; chanceArretSansCoupure: number }): number {
      if (coupure === null) return Math.min(1, chanceArretSansCoupure * (massifEquipeDFCI ? facteurMassifEquipe : 1));
      const secours = coupure === 'route' || coupure === 'piste_dfci' ? chanceArretSecours : 0;
      return Math.min(1, (valeurDe(p.chanceDArret, coupure, 'chance d\'arrêt') + secours) * (massifEquipeDFCI ? facteurMassifEquipe : 1));
    },

    // D-0333 P4.
    voisinesAtteintesParLeFeu: (voisines: { id: number; sousLeVent: boolean }[]): number[] => voisines.filter((v) => v.sousLeVent).map((v) => v.id),

    // D-0334 P1 : un feu commence petit, et une attaque rapide peut l'éteindre là.
    surfaceDuFeuNaissant: (surfaceDeLaParcelleHa: number, partFeuNaissant: number): number => surfaceDeLaParcelleHa * partFeuNaissant,
    // D-0335 P2 : les jours de danger extrême, les secours éteignent moins souvent un départ.
    eteintAuDepart: (tirage: number, chanceExtinction: number, chanceExtinctionDangerExtreme: number, dangerExtreme: boolean): boolean => tirage < (dangerExtreme ? chanceExtinctionDangerExtreme : chanceExtinction),
    surfaceBruleeDansLaParcelleDeDepart: (surfaceDeLaParcelleHa: number, partFeuNaissant: number, eteintAuDepart: boolean): number => (eteintAuDepart ? surfaceDeLaParcelleHa * partFeuNaissant : surfaceDeLaParcelleHa),

    // D-0334 P5 : massifs_equipes_dfci_depart.
    massifEquipeDFCIAuDepart: (region: string, essenceDuMassif: string, table: Record<string, string[]>): boolean => (table[region] ?? []).includes(essenceDuMassif),

    // D-0332 P4 : les deux conditions à la fois. L'effet de l'année est compté depuis sa moyenne.
    dangerDeFeuExtreme: (poidsDuMois: number, effetAnnee: number, ecartTypeEffetAnnee: number, seuilDanger: number): boolean => poidsDuMois >= seuilDanger && effetAnnee < -ecartTypeEffetAnnee,

    // D-0241 R3 : règle des Corbières, part détruite = 0,7 × (1 − effet × préparation).
    partFaibleIntensite(preparation: number, effetEquipementsDfci: number): number {
      if (!(preparation >= 0 && preparation <= 1) || !(effetEquipementsDfci >= 0 && effetEquipementsDfci <= 1)) {
        throw new RangeError('préparation et effet_equipements_dfci doivent être entre 0 et 1');
      }
      return 1 - p.partDetruiteSansPreparation * (1 - effetEquipementsDfci * preparation);
    },

    // D-0239 G1 et G4 : taux selon la pression × appétence de l'essence ; moins en
    // régénération naturelle ; rien pour un plant protégé.
    partAbroutie(
      pression: Pression,
      essence: string,
      regenerationNaturelle: boolean,
      protege: boolean,
      parametres: ParametresAleas,
    ): number {
      if (protege) return 0;
      const taux = valeurDe(parametres.tauxAbroutissement, pression, 'taux d\'abroutissement');
      const appetence = valeurDe(parametres.appetence, essence, 'appétence');
      return taux * appetence * (regenerationNaturelle ? parametres.facteurRegenerationNaturelle : 1);
    },

    // D-0239 G1 : chaque année abroutie retarde d'un an la sortie d'atteinte.
    ageDeSortieDAtteinte(ageSansAbroutissement: number, anneesAbrouties: number): number {
      return ageSansAbroutissement + anneesAbrouties;
    },

    // D-0239 G2 : sous le seuil de réussite, la plantation échoue et doit être refaite.
    plantationEchoue(densiteVivanteNonRetardee: number, seuilDeReussite: number): boolean {
      return densiteVivanteNonRetardee < seuilDeReussite;
    },

    // D-0239 G3 : le cerf écorce seulement en pression forte.
    ecorcage(pression: Pression): boolean {
      return pression === 'forte';
    },

    // D-0241 R4 : paliers du barème S-0304.
    coutClotureParHaCentimes(surfaceHa: number): number {
      return selonLaSurface(p.cloture, surfaceHa);
    },

    coutProtectionsIndividuellesParHaCentimes(surfaceHa: number): number {
      return selonLaSurface(p.protectionsIndividuelles, surfaceHa);
    },

    // D-0241 R5 : le recrutement perd la part abroutie ; l'accroissement du capital ne change pas.
    effetSurLIrregulier(partAbroutie: number): { facteurRecrutement: number; facteurAccroissement: number } {
      if (!(partAbroutie >= 0 && partAbroutie <= 1)) throw new RangeError(`part abroutie refusée : ${partAbroutie}`);
      return { facteurRecrutement: 1 - partAbroutie, facteurAccroissement: 1 };
    },
  };
}

export type ModuleAleas = ReturnType<typeof creerAleas>;

function paliersEnCentimes(parametres: Parametres, nom: string): PaliersDeSurface {
  const t = lireTable(parametres, nom);
  return {
    moinsDe4Ha: valeurDeLaTable(t, 'moins de 4 ha', nom) * CENTIMES_PAR_EURO,
    de4A10Ha: valeurDeLaTable(t, '4 à 10 ha', nom) * CENTIMES_PAR_EURO,
    plusDe10Ha: valeurDeLaTable(t, 'plus de 10 ha', nom) * CENTIMES_PAR_EURO,
  };
}

function tableAuxClesDuJeu(table: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(table).map(([cle, valeur]) => [cleDuJeu(cle), valeur]));
}

// Valeurs lues dans le fichier de paramètres.
export function parametresAleasDepuis(parametres: Parametres): ParametresAleas {
  const sol = lireTable(parametres, 'facteur_sol');
  const hauteur = lireTable(parametres, 'part_abattue');
  const seuils = lireTable(parametres, 'seuil_hauteur_tempete_m');
  return {
    probabiliteTempeteMajeure: lireNombre(parametres, 'probabilite_tempete_majeure'),
    sensibiliteVent: lireTableParEssence(parametres, 'sensibilite_vent'),
    facteurSol: {
      superficiel: valeurDeLaTable(sol, 'superficiel', 'facteur_sol'),
      engorgeEnHiver: valeurDeLaTable(sol, 'engorgé', 'facteur_sol'),
      lesDeux: valeurDeLaTable(sol, 'superficiel et engorgé', 'facteur_sol'),
      autre: valeurDeLaTable(sol, 'autre', 'facteur_sol'),
    },
    facteurExpositionOuest: lireNombre(parametres, 'facteur_exposition_ouest_tempete'),
    partAbattueSelonLaHauteur: {
      sousSeuil: valeurDeLaTable(hauteur, 'sous_seuil', 'part_abattue'),
      jusquA25M: valeurDeLaTable(hauteur, 'jusqu_a_25_m', 'part_abattue'),
      auDela25M: valeurDeLaTable(hauteur, 'au_dela_25_m', 'part_abattue'),
    },
    seuilHauteurTempeteM: {
      resineux: valeurDeLaTable(seuils, 'resineux', 'seuil_hauteur_tempete_m'),
      feuillus: valeurDeLaTable(seuils, 'feuillus', 'seuil_hauteur_tempete_m'),
    },
    partEpiceaTueeParAnnee: lireListe(parametres, 'mortalite_epidemie_scolytes'),
    facteurEteChaud: lireNombre(parametres, 'facteur_ete_chaud_scolytes'),
    partSortiePourProteger: lireNombre(parametres, 'part_sortie_lutte_scolytes'),
    chanceDArret: tableAuxClesDuJeu(lireTable(parametres, 'chance_arret_feu')) as Record<Coupure, number>,
    facteurMassifEquipe: lireNombre(parametres, 'facteur_massif_equipe_dfci'),
    partDetruiteSansPreparation: lireNombre(parametres, 'part_detruite_sans_preparation'),
    tauxAbroutissement: lireTable(parametres, 'taux_abroutissement') as Record<Pression, number>,
    appetence: lireTableParEssence(parametres, 'appetence'),
    facteurRegenerationNaturelle: lireNombre(parametres, 'facteur_abroutissement_regeneration_naturelle'),
    amendeDebroussaillementParM2Centimes: lireNombre(parametres, 'amende_old_m2') * CENTIMES_PAR_EURO,
    cloture: paliersEnCentimes(parametres, 'cout_cloture_gibier'),
    protectionsIndividuelles: paliersEnCentimes(parametres, 'cout_protection_individuelle'),
  };
}
