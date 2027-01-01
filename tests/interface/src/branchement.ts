/**
 * Branchement des tests de l'interface sur le code du client : le SEUL fichier à modifier.
 */
import type { ModuleInterface } from './contrat';
import * as avertissements from '../../../client/src/vues/avertissements';
import * as boutique from '../../../client/src/vues/boutique';
import * as carte from '../../../client/src/vues/carte';
import * as charte from '../../../client/src/vues/charte';
import * as compte from '../../../client/src/vues/compte';
import * as objectifs from '../../../client/src/vues/objectifs';
import * as parcelle from '../../../client/src/vues/parcelle';
import * as pilotage from '../../../client/src/vues/pilotage';
import * as premierLancement from '../../../client/src/vues/premier-lancement';
import * as scieries from '../../../client/src/vues/scieries';
import * as visite from '../../../client/src/vues/visite';
import { boisDesSemaines, estSature, rangDeLaRupture } from '../../../noyau/src/partie-assemblee/chaine-de-la-scierie';
import { joursCouverts } from '../../../noyau/src/supply/pilotage';
import { consignesParDefaut } from '../../../noyau/src/supply/consignes';
import { PARAMETRES_DU_JEU } from '../../commun/parametres-du-jeu';

// Adaptation de forme : le contrat nomme les classes A à D, le jeu les nomme Q1, Q2, Q3
// et rebut (D-0247).
const CLASSE_DU_JEU: Record<string, charte.ClasseDeQualite> = { A: 'Q1', B: 'Q2', C: 'Q3', D: 'rebut' };

// Le contrat nomme les entrées autrement que l'écran.
const ENTREE_DU_JEU: Record<string, premierLancement.Entree> = { role: 'metier', tutoriel: 'tutoriel', bac_a_sable: 'carte_libre' };

export const Interface: ModuleInterface = {
  ...avertissements,
  ...boutique,
  prixAffiche: (offre, prix) => boutique.prixAffiche(offre, prix)!,
  ...carte,
  ...charte,
  ...objectifs,
  ...parcelle,
  ...pilotage,
  ...visite,
  joursDeSciageCouverts: (stockM3, parJourM3) => joursCouverts([{ nom: 'parc', volume: stockM3 }], parJourM3, 1).parc,
  semaineDeRupture: (acquisM3, besoins, horizon) => {
    const semaines = besoins.slice(0, horizon);
    const rang = rangDeLaRupture(semaines, boisDesSemaines({ auParcM3: acquisM3, attendM3: 0, capaciteM3: acquisM3, livree: 1 }, semaines, semaines.map(() => 0)));
    return rang < 0 ? null : rang + 1;
  },
  parcSature: estSature,
  reglagesDeV20: compte.reglagesDeV20,
  scierieALAchat: scieries.scierieALAchat,
  parametresDuPilotage: (role, reglages) => pilotage.parametresDuPilotage(role, reglages, consignesParDefaut(PARAMETRES_DU_JEU)),
  etapesDuPremierLancement: (entree) => premierLancement.etapesDuParcours(ENTREE_DU_JEU[entree]),
  indicationDeClasseDeQualite: (classe) => charte.indicationDeClasseDeQualite(CLASSE_DU_JEU[classe]),
  indicationDAlerte: (niveau) => charte.indicationDAlerte(niveau as charte.NiveauDAlerte),
};
