// Le départ de « Scolytes dans l'Est » dans la partie complète (U-0162, D-0216, D-0375) : la scierie du
// joueur, ce qu'elle a en stock, en contrats et en commandes, et les années de l'épidémie.

import type { Centimes } from '../argent/argent';
import { volumeSurPied } from '../foret/croissance';
import { depuisM3, versM3ParHa } from '../foret/grandeurs';
import type { UniteForestiere } from '../foret/module-croissance';
import { lireTable, type Parametres } from '../parametres';
import { departDeLaScierieSc2, foyersActifs, jourDeJeuDe, type FichierScolytes } from '../scenarios/scenarios';
import type { DepartDesScolytes, VagueDeFoyers } from './depart-du-scenario';
import { creerExterieurDuBassin } from './exterieur-du-bassin';
import type { Monde, Scierie } from './monde';

export interface ScierieDuScenario {
  // Celle du scénario : son bois, ses contrats et ses commandes la prennent d'abord.
  essence: string;
  rang: number;
  stockM3: number;
  // Ce que ce bois a coûté, rendu au bord de la route.
  prixGrumesM3: Centimes;
  volumeSousContratParAnM3: number;
  commandesFermesSciagesM3: number;
  moisDeCommandesFermes: number;
  tresorerie: Centimes;
}

const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie
const MOIS_PAR_AN = 12; // constante : calendrier

export function creerDepartDesScolytes(fichier: FichierScolytes, monde: Monde, unites: UniteForestiere[], p: Parametres): { depart: DepartDesScolytes; scierie: Scierie } {
  const { ouverture, essenceDeReference: essence, aideTransportHorsBassin } = fichier;
  const choisie = choisirLaScierie(essence, monde, unites);
  const prixGrumesM3 = lireTable(p, 'prix_reference_sur_pied')[essence] * CENTIMES_PAR_EURO + creerExterieurDuBassin(() => monde, p).travauxMoyensM3();
  const { stockM3, ...reste } = departDeLaScierieSc2(fichier, prixGrumesM3, monde.essences[essence].scie!.partSciee);
  return {
    // D-0216 P2 : une ligne résineuse, et un parc de deux mois.
    scierie: { ...choisie, resineuse: true, capaciteParc: Math.max(choisie.capaciteParc, depuisM3(stockM3)) },
    depart: {
      nom: 'scolytes',
      fichier,
      foretsDuJoueur: [],
      scierie: { ...reste, rang: choisie.rang, essence: fichier.essenceDeReference, stockM3, prixGrumesM3, moisDeCommandesFermes: fichier.scierie.moisDeCommandesFermes },
      vagues: vaguesDeFoyers(fichier),
      ouvertureLe: jourDeJeuDe(ouverture, fichier),
      finLe: jourDeJeuDe(fichier.fin, fichier),
      aidesLe: jourDeJeuDe(aideTransportHorsBassin.aPartirDu, fichier),
    },
  };
}

// D-0381 P2 : la part de l'année se répartit également entre les mois de la saison. Chaque mois prend la
// sienne sur ce qui reste vivant, donc une part un peu plus grande que le mois d'avant.
function vaguesDeFoyers(fichier: FichierScolytes): VagueDeFoyers[] {
  const { declenchement, saisonDesFoyers, partTueeParAn } = fichier;
  return partTueeParAn.flatMap((partDeLAnnee, n) => {
    const annee = declenchement.annee + n;
    const mois = Array.from({ length: MOIS_PAR_AN }, (_, rang) => rang + 1).filter((m) => foyersActifs({ annee, mois: m }, declenchement, saisonDesFoyers));
    const duMois = partDeLAnnee / mois.length;
    return mois.map((m, rang) => ({ le: jourDeJeuDe({ annee, mois: m, jour: 1 }, fichier), annee: n + 1, part: duMois / (1 - rang * duMois) }));
  });
}

// D-0375 P3 : la ligne moyenne du jeu. Entre plusieurs, la scierie la plus près de l'épicéa. Un petit
// bassin d'essai n'en a pas : une de ses scieries change de ligne.
function choisirLaScierie(essence: string, monde: Monde, unites: UniteForestiere[]): Scierie {
  const moyennes = monde.scieries.filter((s) => s.ligne === 'moyenne');
  const volumes = unites.map(({ peuplement, essences }, rang) =>
    versM3ParHa(volumeSurPied(peuplement)) * (essences.find((e) => e.essence === essence)?.dixMilliemes ?? 0) * monde.unites[rang].surfaceM2);
  const eloignement = ({ distancesM }: Scierie) => volumes.reduce((s, volume, rang) => s + volume * distancesM[rang], 0);
  const rangees = (moyennes.length > 0 ? moyennes : monde.scieries).map((scierie) => ({ scierie, loin: eloignement(scierie) })).sort((a, b) => a.loin - b.loin || a.scierie.rang - b.scierie.rang);
  return monde.avecLaLigne(rangees[0].scierie, 'moyenne');
}

// La veille de l'ouverture au soir, le joueur a sa scierie : il la trouve prête le lendemain matin.
export const scierieRemiseCeSoir = ({ scenario }: Monde, jour: number): ScierieDuScenario | null =>
  (scenario?.nom === 'scolytes' && jour === scenario.ouvertureLe - 1 ? scenario.scierie : null);
