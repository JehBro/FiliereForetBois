// Module « aleas » : les accidents de l'année. Il décide de ce qui arrive, puis chaque
// module concerné change son propre état (foret/aleas.ts et etat/valeurs.ts donnent les règles).

import type { ModuleDuNoyau, ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { periodeDeRalentissement, type PeriodeDeRalentissement } from '../recolte/hiver';
import { anneeDe, estPremierJourDeLAnnee, estPremierJourDuMois, longueurDuMois, positionDansLAnnee } from '../temps/calendrier';
import { creerFeux } from './feux-de-la-partie';
import { periodeDHiver, type Monde } from './monde';
import { tirage } from './ordres';
import { creerScolytes, type EtatDesScolytes } from './scolytes-de-la-partie';
import { creerTempetes } from './tempetes-de-la-partie';
import { creerVols, type VolCache } from './vols-de-la-partie';

export interface EtatDesAleas {
  hiver: PeriodeDeRalentissement | null;
  // Tirée au début de l'hiver ; null quand il n'y en a pas.
  tempeteLe: number | null;
  scolytes: EtatDesScolytes;
  // Vols chez le joueur, qu'il n'a pas encore vus (D-0238 V4).
  volsCaches: VolCache[];
}

const JOURS_PAR_SEMAINE = 7; // constante : calendrier

export function creerAleasDeLaPartie(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const tempetes = creerTempetes(monde, p);
  const scolytes = creerScolytes(monde, p);
  const feux = creerFeux(monde, p);
  const vols = creerVols(monde, p);

  function hiverDeLAnnee(contexte: ContexteDePas): PeriodeDeRalentissement {
    const { moisDeDebut, dureeMin, dureeMax } = periodeDHiver(p);
    let premierJourDansLAnnee = 0;
    for (let mois = 1; mois < moisDeDebut; mois++) premierJourDansLAnnee += longueurDuMois(mois);
    const reglages = { tauxReduction: 1 - lireNombre(p, 'taux_reduction_hiver'), premierJourDansLAnnee, dureeMinJours: dureeMin, dureeMaxJours: dureeMax };
    return periodeDeRalentissement(anneeDe(contexte.jourDeJeu) - 1, reglages, tirage(contexte));
  }

  function agir(etat: EtatDesAleas, contexte: ContexteDePas): EtatDesAleas {
    const { jourDeJeu } = contexte;
    let { hiver, tempeteLe, volsCaches } = etat;
    if (estPremierJourDeLAnnee(jourDeJeu)) hiver = hiverDeLAnnee(contexte);
    const debutDeMois = estPremierJourDuMois(jourDeJeu);
    if (debutDeMois && tempetes.debutDeLHiver(positionDansLAnnee(jourDeJeu).mois)) tempeteLe = tempetes.jourDeLaTempete(contexte);
    if (tempeteLe === jourDeJeu) {
      tempetes.frapper(contexte);
      tempeteLe = null;
    }
    if (debutDeMois) {
      feux.bruler(contexte);
      volsCaches = [...volsCaches, ...vols.volerSurPied(contexte)];
    }
    if (jourDeJeu % JOURS_PAR_SEMAINE === 0) vols.volerAuBordDesRoutes(contexte);
    return { hiver, tempeteLe, scolytes: scolytes.suivre(etat.scolytes, contexte), volsCaches: vols.decouvrir(volsCaches, contexte) };
  }

  return {
    nom: 'aleas',
    rythme: 'alea',
    etatInitial: (): EtatDesAleas => ({ hiver: null, tempeteLe: null, scolytes: { epidemies: {}, sources: [], massifsCharges: [] }, volsCaches: [] }),
    agir: (etat, contexte) => agir(etat as EtatDesAleas, contexte),
  };
}
