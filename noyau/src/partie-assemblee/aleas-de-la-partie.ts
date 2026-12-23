// Module « aleas » : les accidents de l'année. Seul l'hiver est branché ; tempête, scolytes,
// incendie et vol ont leurs règles (foret/aleas.ts, etat/vol.ts), pas encore leur place ici.

import type { ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { periodeDeRalentissement, type PeriodeDeRalentissement } from '../recolte/hiver';
import { anneeDe, estPremierJourDeLAnnee, longueurDuMois } from '../temps/calendrier';
import { periodeDHiver } from './monde';
import { tirage } from './ordres';

export interface EtatDesAleas {
  hiver: PeriodeDeRalentissement | null;
}

export function creerAleasDeLaPartie(p: Parametres): ModuleDuNoyau {
  return {
    nom: 'aleas',
    rythme: 'alea',
    etatInitial: (): EtatDesAleas => ({ hiver: null }),
    agir(etat, contexte) {
      if (!estPremierJourDeLAnnee(contexte.jourDeJeu)) return etat;
      const { moisDeDebut, dureeMin, dureeMax } = periodeDHiver(p);
      let premierJourDansLAnnee = 0;
      for (let mois = 1; mois < moisDeDebut; mois++) premierJourDansLAnnee += longueurDuMois(mois);
      const reglages = { tauxReduction: 1 - lireNombre(p, 'taux_reduction_hiver'), premierJourDansLAnnee, dureeMinJours: dureeMin, dureeMaxJours: dureeMax };
      return { hiver: periodeDeRalentissement(anneeDe(contexte.jourDeJeu) - 1, reglages, tirage(contexte)) };
    },
  };
}
