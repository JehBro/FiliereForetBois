// Quelle part de chaque classe de diamètre les scieries du bassin peuvent scier (D-0308 P6,
// D-0310), et ce que la qualité change au prix (D-0307 P3).
//
// Les classes de l'IGN se mesurent à 1,30 m, sur écorce ; une ligne regarde le fin bout de la
// bille, sous écorce. D-0008 passe de l'un à l'autre. Une classe large de 10 cm est rarement
// tout entière d'un côté : elle est comptée au prorata.

import { diametreFinBoutSousEcorce, type ProfilDeTige } from '../recolte/billonnage';
import type { RegleDeRecolte } from '../recolte/valeurs';
import { groupeDeLEssence } from '../foret/lois-du-fichier';
import { lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';
import { creerDiametreMinDeSciage, usageDuBoisPourLaValeur, type FourchetteDeDiametre } from '../scierie/bois-sciable';
import type { ClasseQualite } from '../supply/stocks';
import type { TailleDeLigne } from './valeurs';

// R-36 : le registre donne l'écorce et la décroissance de huit essences. Les autres prennent
// celles de l'essence dont correspondance_essences leur donne déjà le prix ou le rendement.
const PROFIL_VOISIN: Record<string, string> = {
  chene_rouvre: 'chenes', chene_pedoncule: 'chenes', chene_pubescent: 'chenes', frene: 'chenes',
  peuplier: 'hetre', charme: 'hetre', autres_feuillus: 'hetre',
  meleze: 'douglas', autres_resineux: 'epicea', pin_laricio: 'pin_sylvestre', autres_pins: 'pin_sylvestre',
};
const DEMI_CLASSE_CM = 5; // constante : une classe de diamètre fait 10 cm
const PAS_CM = 0.5; // constante : technique, finesse du prorata dans une classe
const MM_PAR_CM = 10; // constante : unité de longueur
const HAUTEUR_DE_MESURE_M = 1.3; // constante : le diamètre se mesure à 1,30 m
const CLASSES: ClasseQualite[] = ['Q1', 'Q2', 'Q3', 'rebut'];

export type PartsSciables = Record<string, number[]>;

// Ce qu'une ligne accepte de cette essence, au fin bout de la bille, sous écorce.
export function bornesDeSciage(p: Parametres): (ligne: TailleDeLigne, essence: string) => FourchetteDeDiametre {
  const catalogue = lireValeur(p, 'catalogue_lignes') as Record<TailleDeLigne, { seuil_diametre_scierie_cm: number }>;
  const minDeSciage = creerDiametreMinDeSciage(p);
  return (ligne, essence) => ({ minCm: minDeSciage(ligne, ligne !== 'grande_canter', essence), maxCm: catalogue[ligne].seuil_diametre_scierie_cm });
}

// Le fin bout, sous écorce, d'une bille de longueur moyenne tirée d'un arbre de ce diamètre.
export function finBoutDesBilles(p: Parametres): (essence: string, diametreCm: number) => number {
  const mix = Object.entries(lireTable(p, 'mix_longueur_diametre'));
  const longueurM = mix.reduce((s, [m, part]) => s + Number(m) * part, 0);
  return (essence, diametreCm) => diametreFinBoutSousEcorce(diametreCm, longueurM - HAUTEUR_DE_MESURE_M, profilDe(essence, p));
}

export function partsSciables(essences: string[], lignes: TailleDeLigne[], diametresCm: number[], p: Parametres): PartsSciables {
  const bornes = bornesDeSciage(p);
  const longueurs = Object.entries(lireTable(p, 'mix_longueur_diametre')).map(([m, part]) => ({ longueurM: Number(m), part }));

  function fourchettes(essence: string): FourchetteDeDiametre[] {
    // D-0243 P1 : la grande ligne ne scie que des résineux ; les autres scient aussi de l'emballage.
    const possibles = [...new Set(lignes)].filter((l) => l !== 'grande_canter' || groupeDeLEssence(essence) === 'resineux');
    return possibles.map((ligne) => bornes(ligne, essence));
  }

  function partDeLaClasse(centreCm: number, profil: ProfilDeTige, admises: FourchetteDeDiametre[]): number {
    const diametres = Array.from({ length: (2 * DEMI_CLASSE_CM) / PAS_CM }, (_, i) => centreCm - DEMI_CLASSE_CM + (i + 1 / 2) * PAS_CM); // constante : milieu de chaque pas
    // La hauteur de souche n'est pas fixée (R-36) : la bille de pied part du sol.
    return longueurs.reduce((total, { longueurM, part }) => {
      const scies = diametres.filter((d) => usageDuBoisPourLaValeur(diametreFinBoutSousEcorce(d, longueurM - HAUTEUR_DE_MESURE_M, profil), true, admises) === 'sciage');
      return total + (part * scies.length) / diametres.length;
    }, 0);
  }

  return Object.fromEntries(essences.map((essence) => {
    const profil = profilDe(essence, p);
    const admises = fourchettes(essence);
    return [essence, diametresCm.map((d) => partDeLaClasse(d, profil, admises))];
  }));
}

function profilDe(essence: string, p: Parametres): ProfilDeTige {
  const cle = PROFIL_VOISIN[essence] ?? essence;
  return {
    decroissanceCmParM: valeurDeLaTable(lireTable(p, 'decroissance_cm_par_m'), cle, 'decroissance_cm_par_m'),
    ecorceCm: valeurDeLaTable(lireTable(p, 'ecorce_mm'), cle, 'ecorce_mm') / MM_PAR_CM,
  };
}

// Prix du bois à scier d'une essence, rapporté à celui de la qualité Q2 : la moyenne des
// qualités que l'IGN relève pour elle dans la région.
export function facteurDeQualite(essence: string, parts: Record<ClasseQualite, number>, recolte: RegleDeRecolte): number {
  return CLASSES.reduce((somme, q) => somme + parts[q] * recolte.prixDeReferenceDeLaClasse(1, q, groupeDeLEssence(essence)), 0);
}
