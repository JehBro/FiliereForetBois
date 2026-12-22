// Aléas de la forêt : tempête (D-0230), scolytes (D-0231), incendie (D-0232) et gibier (D-0239).
//
// Ces fonctions décident d'un fait à partir d'un tirage déjà fait : le tirage
// lui-même vient de la source de hasard de la partie (D-0136). Les valeurs
// nommées PARAMÈTRE dans le registre arrivent par `creerAleas`, jamais en dur.
//
// Non construit, faute de valeur dans le registre (remontée R-13) :
// l'inflammabilité chiffrée d'une unité, les chances d'arrêt d'un feu, la chance
// d'un feu de faible intensité, le coût d'une clôture entre 4 et 10 ha, l'effet
// du gibier sur le recrutement en irrégulier, la part d'épicéa tuée après la
// troisième année d'épidémie.

import { longueurDuMois } from '../temps/calendrier';

export type Pression = 'faible' | 'moyenne' | 'forte';
export type CauseDeDepart = 'travaux' | 'infrastructures' | 'interface_habitat_foret' | 'malveillance' | 'foudre';
export type ClasseDInflammabilite = 'tres_elevee' | 'elevee' | 'moyenne' | 'faible';
export type Degats = 'lourds' | 'legers' | 'aucun';

export interface TarifDeCloture {
  // Sous cette surface, le tarif plein s'applique (barème S-0304).
  surfaceMaxTarifPleinHa: number;
  coutTarifPleinCentimesParHa: number;
  // Au-delà de cette surface, le tarif réduit s'applique.
  surfaceMinTarifReduitHa: number;
  coutTarifReduitCentimesParHa: number;
}

export interface ParametresAleas {
  probabiliteTempeteMajeure: number; // probabilite_tempete_majeure
  sensibiliteVent: Record<string, number>; // sensibilite_vent
  facteurSol: { superficiel: number; engorgeEnHiver: number; lesDeux: number }; // facteur_sol
  partEpiceaTueeParAnnee: number[];
  facteurEteChaud: number;
  partSortiePourProteger: number;
  tauxAbroutissement: Record<Pression, number>; // taux_abroutissement
  appetence: Record<string, number>; // appetence
  facteurRegenerationNaturelle: number;
  amendeDebroussaillementParM2Centimes: number;
  cloture: TarifDeCloture;
}

const MOIS_DE_DEBUT_DE_L_HIVER = 10; // constante : D-0230 T1, l'hiver va d'octobre…
const MOIS_DE_FIN_DE_L_HIVER = 3; // constante : …à mars
const DIRECTION_MAXIMALE_DEGRES = 45; // constante : D-0230 T2, de l'ouest-est (0°) au sud-ouest-nord-est (45°)
const PART_DU_COEUR_DU_COULOIR = 0.4; // constante : D-0214 et D-0230 T2, dégâts lourds sur 40 % de la zone touchée
const PRINTEMPS_DE_BASCULE_APRES_TEMPETE = 2; // constante : D-0231 S2, deuxième printemps après la tempête
const ETES_CALMES_POUR_RETOMBER = 2; // constante : D-0231 S5
const MOIS_PAR_AN = 12; // constante : calendrier

// D-0232 I1 ter : ordre des types de végétation tiré de S-0301.
const CLASSE_DES_TYPES: Record<string, ClasseDInflammabilite> = {
  garrigue: 'tres_elevee',
  lande: 'tres_elevee',
  jeune_peuplement: 'tres_elevee',
  pin_d_alep: 'tres_elevee',
  pin_maritime: 'elevee',
  autres_pins: 'elevee',
  melange_feuillus_resineux: 'elevee',
  taillis_chene_vert: 'moyenne',
  chene_pubescent: 'faible',
  feuillus_caducifolies: 'faible',
  foret_riveraine: 'faible',
};

const CAUSES_DE_DEPART: CauseDeDepart[] = ['travaux', 'infrastructures', 'interface_habitat_foret', 'malveillance', 'foudre'];

function verifierTirage(tirage: number): void {
  if (!Number.isFinite(tirage) || tirage < 0 || tirage >= 1) throw new RangeError(`tirage refusé : ${tirage} (attendu dans [0, 1[)`);
}

function valeurDe(table: Record<string, number>, cle: string, quoi: string): number {
  const valeur = table[cle];
  if (valeur === undefined) throw new RangeError(`${quoi} inconnue pour « ${cle} »`);
  return valeur;
}

function nonConstruit(regle: string): never {
  throw new Error(`${regle} : pas encore construit, valeur absente du registre (remontée R-13)`);
}

// Mois de l'hiver dans l'ordre : octobre, novembre, décembre, janvier, février, mars.
function moisDeLHiver(): number[] {
  const mois: number[] = [];
  for (let m = MOIS_DE_DEBUT_DE_L_HIVER; m !== MOIS_DE_FIN_DE_L_HIVER + 1; m = (m % MOIS_PAR_AN) + 1) mois.push(m);
  return mois;
}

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
      return 1;
    },

    // D-0230 T3 : part_abattue[hauteur] × sensibilite_vent[essence] × facteur_sol, au plus tout le peuplement.
    partAbattue(partSelonHauteur: number, sensibiliteVent: number, facteurSol: number): number {
      return Math.min(1, partSelonHauteur * sensibiliteVent * facteurSol);
    },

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
    partEpiceaTuee(anneeDEpidemie: number, eteChaud: boolean, parametres: ParametresAleas): number {
      if (!Number.isSafeInteger(anneeDEpidemie) || anneeDEpidemie < 1) {
        throw new RangeError(`année d'épidémie refusée : ${anneeDEpidemie}`);
      }
      const profil = parametres.partEpiceaTueeParAnnee;
      if (anneeDEpidemie > profil.length) nonConstruit(`part d'épicéa tuée l'année ${anneeDEpidemie} d'une épidémie`);
      return profil[anneeDEpidemie - 1] * (eteChaud ? parametres.facteurEteChaud : 1);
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

    classeDuType(type: string): ClasseDInflammabilite {
      const classe = CLASSE_DES_TYPES[type];
      if (classe === undefined) throw new RangeError(`type de végétation inconnu : « ${type} »`);
      return classe;
    },

    inflammabilite(_type: string, _etat: { sousBoisDeLande: boolean; debroussaillee: boolean; eclaircie: boolean }): number {
      return nonConstruit('inflammabilité d\'une unité (D-0232 I1 ter)');
    },

    chanceDArret(_coupure: 'route' | 'piste' | 'coupure_dfci', _equipeeDFCI: boolean): number {
      return nonConstruit('chance qu\'une coupure arrête le feu (D-0232 I3)');
    },

    chanceFaibleIntensite(_type: string, _preparee: boolean): number {
      return nonConstruit('chance d\'un feu de faible intensité (D-0232 I4)');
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

    // D-0239 G4 : tarif plein pour les petits enclos, réduit pour les grands.
    coutClotureParHaCentimes(surfaceHa: number): number {
      const tarif = p.cloture;
      if (surfaceHa <= tarif.surfaceMaxTarifPleinHa) return tarif.coutTarifPleinCentimesParHa;
      if (surfaceHa >= tarif.surfaceMinTarifReduitHa) return tarif.coutTarifReduitCentimesParHa;
      return nonConstruit('coût d\'une clôture entre les deux tarifs (D-0239 G4)');
    },

    effetSurLIrregulier(_pression: Pression): { facteurRecrutement: number; facteurAccroissement: number } {
      return nonConstruit('effet du gibier sur le recrutement en irrégulier (D-0239 G5)');
    },
  };
}

export type ModuleAleas = ReturnType<typeof creerAleas>;
