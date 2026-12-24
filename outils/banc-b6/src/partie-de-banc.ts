// Une partie sans interface : elle avance mois par mois, et chaque mois se relève.

import type { AlerteDeDerive } from '../../../noyau/src/bancs/banc-b6';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { Parametres } from '../../../noyau/src/parametres';
import type { CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { assemblerLaPartie, type BassinDeLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { creerRelevesDuBanc, type ReleveDuBanc, type FermeturesDeScieries, type MesureDesScieries } from './releves';
import type { Joueur } from './joueurs';

export type PartieAssemblee = ReturnType<typeof assemblerLaPartie>;

export interface Essai {
  graine: number;
  annees: number;
  parametres: Parametres;
  joueur: Joueur | null;
}

export interface ResultatDeLEssai {
  releves: ReleveDuBanc[];
  alertes: AlerteDeDerive[];
  prixDesForetsVenduesHa: number[];
  fermetures: FermeturesDeScieries;
  scieries: MesureDesScieries;
}

export const JOURS_PAR_AN = 365;
const JOURS_DES_MOIS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function jouer(bassin: BassinDeLaPartie, { graine, annees, parametres, joueur }: Essai): ResultatDeLEssai {
  const partie = assemblerLaPartie(() => bassin, parametres);
  const banc = creerRelevesDuBanc(partie, graine, parametres);
  let etat = partie.nouvellePartie(graine);
  let releve = banc.relever(etat, null);
  const releves = [releve];
  const alertes = banc.controler(etat);
  let commandes = 0;

  for (let mois = 0; mois < annees * JOURS_DES_MOIS.length; mois++) {
    // Comme au serveur : le joueur arrive après une année des bots seuls (D-0290 P4).
    const demandes = joueur === null || etat.jourCourant < JOURS_PAR_AN ? [] : joueur(partie, etat);
    const datees = demandes.map((d) => dater(d, etat, ++commandes));
    etat = avancer(partie.modules(), etat, datees, etat.jourCourant + JOURS_DES_MOIS[mois % JOURS_DES_MOIS.length], parametres).etat;
    releve = banc.relever(etat, releve);
    releves.push(releve);
    alertes.push(...banc.controler(etat));
  }
  return { releves, alertes, prixDesForetsVenduesHa: banc.prixDesForetsVenduesHa(etat), fermetures: banc.fermeturesDeScieries(etat), scieries: banc.mesureDesScieries(etat) };
}

const dater = (commande: CommandeDeForet, etat: EtatPartie, id: number): CommandeDatee => ({ ...commande, module: 'forets', id, jourDeJeu: etat.jourCourant });
