// Ce que « Scolytes dans l'Est » mesure pendant la partie, et son bilan (U-0162, D-0216 P7, D-0211 T3) :
// la marche de la scierie du joueur, ses ruptures et sa marge, et ce que devient l'épicéa mort.

import { appliquerTaux, type Centimes } from '../argent/argent';
import { volumeSurPied } from '../foret/croissance';
import { versM3, versM3ParHa } from '../foret/grandeurs';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import { estPremierJourDuMois, jourDeLaSemaine } from '../temps/calendrier';
import { estALArret } from './changement-de-ligne';
import type { LireModule } from './commandes-de-foret';
import type { DepartDesScolytes } from './depart-du-scenario';
import { scieriesDuJoueur } from './exploitants';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde, Scierie } from './monde';
import { annoncer, EXTERIEUR } from './ordres';
import type { EtatDesScieries } from './sciage';
import type { ChablisVendus } from './suivi-du-scenario';
import { creerValeurDesScieries } from './valeur-des-scieries';

interface Situation {
  valeurNetteCentimes: Centimes;
  prixDeLEpiceaM3: Centimes;
}

// La scierie du joueur, depuis l'ouverture.
interface MarcheDeLaScierie {
  scieM3: number;
  // Ce que la ligne aurait scié, toujours approvisionnée.
  possibleM3: number;
  // Jours ouvrés où elle n'a rien scié, faute de bois.
  joursSansBois: number;
  // Après les charges fixes et les contributions, avant l'impôt.
  margeCentimes: Centimes;
}

// L'épicéa tué par les scolytes et vendu pour être scié.
interface VentesDEpiceaMort {
  m3: number;
  horsDuBassinM3: number;
  prixCentimes: Centimes;
  // Le même volume, au prix de l'épicéa sain le jour de chaque vente.
  prixSainCentimes: Centimes;
}

export interface SuiviDesScolytes {
  // La veille au soir : le joueur arrive le matin de l'ouverture.
  ouverture: Situation | null;
  scierie: MarcheDeLaScierie;
  // Un relevé par vague de foyers.
  mortsM3: number[];
  // Juste avant les premiers foyers.
  prixAvantM3: Centimes | null;
  ventes: VentesDEpiceaMort;
  // Le prix de l'épicéa le plus bas depuis les premiers foyers.
  creux: { prixM3: Centimes; jour: number } | null;
  bilan: (Situation & { scierieTenue: boolean }) | null;
}

export interface VueDesScolytes<D = number> {
  id: 'scolytes';
  ouverture: Situation & { consommationAnnuelleM3: number };
  finLe: D;
  scierie: { tauxDeMarche: number; joursSansBois: number; margeCentimes: Centimes };
  // null : rien n'est encore arrivé (D-0216 P3).
  epidemie: { depuisLe: D; aidesLe: D; mortsM3: number; partDeLEpicea: number } | null;
  bilan: Situation & {
    scierieTenue: boolean;
    mortsParAnM3: number[];
    // null : aucun épicéa mort n'a été vendu.
    decoteDuBoisMort: number | null;
    partSortieDuBassin: number | null;
    baisseDuPrixDeLEpicea: number;
    anneesJusquAuCreux: number;
  } | null;
}

const M2_PAR_HA = 10_000; // constante : unité de surface
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const JOURS_OUVRES = 5; // constante : du lundi au vendredi

export function creerSuiviDesScolytes(monde: () => Monde, scenario: () => DepartDesScolytes, valeurNette: (lire: LireModule, jour: number) => Centimes, p: Parametres) {
  const valeurs = creerValeurDesScieries(p);
  const prixDeLEpicea = (lire: LireModule): Centimes => lire<EtatDuMarche>('marche').indices[scenario().fichier.essenceDeReference];
  const situation = (lire: LireModule, jour: number): Situation => ({ valeurNetteCentimes: valeurNette(lire, jour), prixDeLEpiceaM3: prixDeLEpicea(lire) });
  // null quand il l'a perdue.
  const saScierie = (lire: LireModule): Scierie | null => scieriesDuJoueur(lire, monde()).find(({ rang }) => rang === scenario().scierie.rang) ?? null;

  function mortsCeJourM3(lire: LireModule, jour: number): number {
    return lire<EtatDeLaForet>('croissance').unites.reduce((s, { chablis = [] }, rang) => {
      const parHa = chablis.filter((c) => c.cause === 'scolytes' && c.depuis === jour).reduce((t, c) => t + volumeSurPied(c), 0);
      return s + versM3ParHa(parHa) * (monde().unites[rang].surfaceM2 / M2_PAR_HA);
    }, 0);
  }

  function mesurerLaScierie(avant: MarcheDeLaScierie, { lire, jourDeJeu: jour }: ContexteDePas): MarcheDeLaScierie {
    const scierie = saScierie(lire);
    if (scierie === null) return avant;
    const { dernierJour, mois } = lire<EtatDesScieries>('scierie').duJoueur[scierie.rang] ?? { dernierJour: null, mois: [] };
    const suivant = { ...avant };
    if (jourDeLaSemaine(jour, p) < JOURS_OUVRES && !estALArret(lire, scierie, jour)) {
      const scieM3 = dernierJour?.jour === jour ? dernierJour.scieM3 : 0;
      suivant.scieM3 += scieM3;
      suivant.possibleM3 += versM3(valeurs.capaciteJour(scierie, jour, lire));
      if (scieM3 === 0) suivant.joursSansBois += 1;
    }
    if (!estPremierJourDuMois(jour + 1)) return suivant;
    const fini = mois.at(-1);
    const ventes = fini === undefined ? 0 : fini.ventesCentimes + fini.connexesCentimes;
    const depenses = fini === undefined ? 0 : fini.boisCentimes + fini.transformationCentimes + appliquerTaux(ventes, monde().tauxCvo.scierie);
    return { ...suivant, margeCentimes: suivant.margeCentimes + ventes - depenses - valeurs.chargesFixesDuMois(scierie, jour, lire) };
  }

  function agir(etat: SuiviDesScolytes, contexte: ContexteDePas): SuiviDesScolytes {
    const { jourDeJeu: jour, lire } = contexte;
    const { ouvertureLe, vagues, finLe } = scenario();
    if (jour === ouvertureLe - 1) return { ...etat, ouverture: situation(lire, jour) };
    if (jour < ouvertureLe || jour > finLe) return etat;
    let suivant = { ...etat, scierie: mesurerLaScierie(etat.scierie, contexte) };
    const prixM3 = prixDeLEpicea(lire);
    if (jour === vagues[0].le) suivant.prixAvantM3 = prixM3;
    if (vagues.some(({ le }) => le === jour)) suivant.mortsM3 = [...etat.mortsM3, mortsCeJourM3(lire, jour)];
    if (suivant.prixAvantM3 !== null && (etat.creux === null || prixM3 < etat.creux.prixM3)) suivant.creux = { prixM3, jour };
    if (jour < finLe) return suivant;
    annoncer(contexte, { unite: null, nom: 'scenario_termine' });
    suivant = { ...suivant, bilan: { ...situation(lire, jour), scierieTenue: saScierie(lire) !== null } };
    return suivant;
  }

  return {
    etatInitial: (): SuiviDesScolytes => ({
      ouverture: null, scierie: { scieM3: 0, possibleM3: 0, joursSansBois: 0, margeCentimes: 0 }, mortsM3: [], prixAvantM3: null,
      ventes: { m3: 0, horsDuBassinM3: 0, prixCentimes: 0, prixSainCentimes: 0 }, creux: null, bilan: null,
    }),
    agir,
    compter(etat: SuiviDesScolytes, { acheteur, composants, prixDuBoisM3 }: ChablisVendus, { lire }: ContexteDePas): SuiviDesScolytes {
      const m3 = composants.filter((c) => c.attaque && c.usage === 'sciage' && c.essence === scenario().fichier.essenceDeReference).reduce((s, c) => s + versM3(c.volume), 0);
      if (m3 === 0 || etat.bilan !== null) return etat;
      const { ventes } = etat;
      const sort = acheteur === EXTERIEUR || monde().negociants.includes(acheteur);
      return { ...etat, ventes: {
        m3: ventes.m3 + m3, horsDuBassinM3: ventes.horsDuBassinM3 + (sort ? m3 : 0),
        prixCentimes: ventes.prixCentimes + Math.round(m3 * prixDuBoisM3), prixSainCentimes: ventes.prixSainCentimes + Math.round(m3 * prixDeLEpicea(lire)),
      } };
    },
  };
}

export function vueDesScolytes({ fichier, vagues, aidesLe, finLe }: DepartDesScolytes, suivi: SuiviDesScolytes): VueDesScolytes | null {
  const { ouverture, scierie, mortsM3, prixAvantM3, ventes, creux, bilan } = suivi;
  if (ouverture === null) return null;
  const { scieM3, possibleM3, joursSansBois, margeCentimes } = scierie;
  return {
    id: 'scolytes',
    ouverture: { ...ouverture, consommationAnnuelleM3: fichier.scierie.consommationAnnuelleM3 },
    finLe,
    scierie: { tauxDeMarche: possibleM3 === 0 ? 0 : scieM3 / possibleM3, joursSansBois, margeCentimes },
    epidemie: mortsM3.length === 0 ? null : {
      depuisLe: vagues[0].le, aidesLe, mortsM3: mortsM3.reduce((s, m3) => s + m3, 0),
      // Des arbres vivants avant chaque vague, il reste 1 moins la part tuée.
      partDeLEpicea: 1 - vagues.slice(0, mortsM3.length).reduce((reste, { part }) => reste * (1 - part), 1),
    },
    bilan: bilan === null || prixAvantM3 === null || creux === null ? null : {
      ...bilan,
      mortsParAnM3: [...new Set(vagues.map(({ annee }) => annee))].map((n) => mortsM3.reduce((s, m3, rang) => (vagues[rang].annee === n ? s + m3 : s), 0)),
      decoteDuBoisMort: ventes.prixSainCentimes === 0 ? null : 1 - ventes.prixCentimes / ventes.prixSainCentimes,
      partSortieDuBassin: ventes.m3 === 0 ? null : ventes.horsDuBassinM3 / ventes.m3,
      baisseDuPrixDeLEpicea: Math.max(0, 1 - creux.prixM3 / prixAvantM3),
      anneesJusquAuCreux: (creux.jour - vagues[0].le) / JOURS_PAR_AN,
    },
  };
}
