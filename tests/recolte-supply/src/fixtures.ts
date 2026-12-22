/**
 * Données de test de la récolte et de la supply. Ce sont des VALEURS DE TEST,
 * choisies pour que les calculs tombent juste. Quand une source existe, l'ordre
 * de grandeur la suit (cité en commentaire), mais aucun test ne fige un PARAMÈTRE du jeu.
 */
import { Grandeurs } from './branchement';
import type {
  ChaineExploitation,
  CoefficientsDeConversion,
  ParametresCoutExploitation,
  ParametresDegradation,
  ProfilDeTige,
  Tirage,
} from './contrat';

/** Volume interne depuis des m³. */
export const v = (m3: number) => Grandeurs.depuisM3(m3);
/** m³ depuis un volume interne. */
export const m3 = (volume: number) => Grandeurs.versM3(volume);

/**
 * Hasard de test, déterministe (mulberry32). Le jeu, lui, prend son hasard dans le
 * socle (D-0136) ; ce générateur ne sert qu'à fournir des tirages reproductibles.
 */
export function tirageDeTest(graine: number): Tirage {
  let a = graine >>> 0;
  return {
    uniforme() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/** Tirage qui rend toujours la même valeur : pour forcer un événement. */
export const tirageConstant = (valeur: number): Tirage => ({ uniforme: () => valeur });

/** Vérifie un refus sans le confondre avec un module pas encore construit. */
export function verifierRefus(appel: () => unknown): void {
  let erreur: unknown = null;
  try {
    appel();
  } catch (e) {
    erreur = e;
  }
  if (erreur === null) throw new Error("aucun refus : l'appel a été accepté");
  if (erreur instanceof Error && /pas encore construit/.test(erreur.message)) throw erreur;
}

// ---------------------------------------------------------------- conversions (ordres de grandeur S-0163)

export const COEFFICIENTS_CHENE: CoefficientsDeConversion = {
  tauxEcorce: 0.19,
  m3ApparentParM3: 1.6,
  masseVolumiqueKgParM3: 1100,
};

export const COEFFICIENTS_EPICEA: CoefficientsDeConversion = {
  tauxEcorce: 0.12,
  m3ApparentParM3: 1.5,
  masseVolumiqueKgParM3: 850,
};

// ---------------------------------------------------------------- billonnage

export const PROFIL_DE_TEST: ProfilDeTige = { decroissanceCmParM: 1, ecorceCm: 1.5 };

// ---------------------------------------------------------------- exploitation (ordres de grandeur S-0163, S-0157)

export const CHAINE_MECANISEE: ChaineExploitation = {
  nom: 'mecanisee',
  postes: [
    { nom: 'abatteuse', coutCentimesParM3: 1000 },
    { nom: 'porteur', coutCentimesParM3: 700 },
  ],
  rendementM3ParJour: 100,
};

export const CHAINE_MANUELLE: ChaineExploitation = {
  nom: 'manuelle',
  postes: [
    { nom: 'bucheronnage', coutCentimesParM3: 1200 },
    { nom: 'debusqueur', coutCentimesParM3: 900 },
  ],
  rendementM3ParJour: 25,
};

export const CHAINES_DE_TEST = [CHAINE_MECANISEE, CHAINE_MANUELLE];

/** 17 €/m³ de postes × 1,12 + 4 €/m³ = 23,04 €/m³ : tombe juste au centime. */
export const COUT_EXPLOITATION_DE_TEST: ParametresCoutExploitation = {
  tauxStructureEtMarge: 0.12,
  organisationCentimesParM3: 400,
};

// ---------------------------------------------------------------- dégradation (classes D-0104)

export const SAISONS_DE_TEST = [
  { nom: 'hiver', debutDansLAnnee: 0 },
  { nom: 'printemps', debutDansLAnnee: 90 },
  { nom: 'ete', debutDansLAnnee: 180 },
  { nom: 'automne', debutDansLAnnee: 270 },
];

export const DEGRADATION_DE_TEST: ParametresDegradation = {
  classeDeLEssence: { pin_maritime: 'rapide', douglas: 'moyenne', chene: 'lente' },
  saisons: SAISONS_DE_TEST,
  delaiSansPerteJours: {
    rapide: { hiver: 60, printemps: 30, ete: 20, automne: 45 },
    moyenne: { hiver: 120, printemps: 60, ete: 40, automne: 90 },
    lente: { hiver: 300, printemps: 180, ete: 120, automne: 240 },
  },
  joursParDeclassement: 30,
  risqueAttaqueParJour: { rapide: 0, moyenne: 0, lente: 0 },
  suspensionArroseJours: 1460,
};
