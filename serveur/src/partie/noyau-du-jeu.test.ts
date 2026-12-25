import { describe, expect, it } from 'vitest';
import { etatInitial, type ModuleDuNoyau } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { consignesDuJoueur, creerConsignes, type EtatDesConsignes } from '../../../noyau/src/partie-assemblee/consignes-du-joueur';
import { JOUEUR } from '../../../noyau/src/partie-assemblee/monde';
import type { Consigne } from '../../../noyau/src/supply/consignes';
import { noyauDuJeu } from './noyau-du-jeu';
import { rattraper, recevoirCommande, reponseAuNavigateur, type Partie } from './serveur-de-partie';
import type { EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';

// Un module de test qui compte les jours et additionne les commandes reçues.
const compteur: ModuleDuNoyau = {
  nom: 'compteur',
  rythme: 'jour',
  etatInitial: () => ({ jours: 0, recu: 0 }),
  agir: (etat) => ({ ...(etat as { jours: number; recu: number }), jours: (etat as { jours: number }).jours + 1 }),
  appliquerCommande: (etat, commande) => ({ ...(etat as { jours: number; recu: number }), recu: (etat as { recu: number }).recu + (commande.quantite as number) }),
};
const parametres = { version: 'test', valeurs: {} };
const AVEC_CONSIGNES = { version: 'test', valeurs: { stock_hiver_defaut_semaines: 4, mois_debut_stock_hiver: 11 } };

function partie(): Partie<EtatPartie> {
  const etat = etatInitial([compteur], 42, 100);
  return { etat, jourCalcule: 100, journal: [], photos: [{ jour: 100, etat }], essai: false };
}

describe('le serveur de partie sur le vrai ordonnanceur', () => {
  it('chaque jour rattrapé fait avancer le jeu d\'un jour', () => {
    const p = rattraper(partie(), 110, 1_000, noyauDuJeu([compteur], parametres), 30);
    expect(p.etat.jourCourant).toBe(110);
    expect((p.etat.modules.compteur as { jours: number }).jours).toBe(10);
  });

  it('une commande du jour N se voit dans l\'état du jour N, pas avant', () => {
    const noyau = noyauDuJeu([compteur], parametres);
    const avecCommande = recevoirCommande(partie(), { id: 1, acteur: 'compte-1', jour: 105, contenu: { type: 'ajouter', module: 'compteur', quantite: 7 } });
    const avant = rattraper(avecCommande, 104, 1_000, noyau, 30);
    expect((avant.etat.modules.compteur as { recu: number }).recu).toBe(0);
    const apres = rattraper(avant, 105, 1_000, noyau, 30);
    expect((apres.etat.modules.compteur as { recu: number }).recu).toBe(7);
  });

  it('quel que soit le compte, le noyau lit les consignes du joueur', () => {
    const consignes = creerConsignes(AVEC_CONSIGNES);
    const etat = etatInitial([consignes], 42, 100);
    const reglee: Consigne = { code: 'C4', active: true, parametres: { priorite: 'plus_proches' } };
    const depart: Partie<EtatPartie> = { etat, jourCalcule: 100, journal: [], photos: [{ jour: 100, etat }], essai: false };
    const recue = recevoirCommande(depart, { id: 1, acteur: 'compte-1', jour: 101, contenu: { type: 'regler_consigne', module: 'consignes', consigne: reglee } });
    const apres = rattraper(recue, 101, 1_000, noyauDuJeu([consignes], AVEC_CONSIGNES), 30);
    expect(consignesDuJoueur(apres.etat.modules.consignes as EtatDesConsignes, JOUEUR, AVEC_CONSIGNES)).toContainEqual(reglee);
  });

  it('le navigateur ne reçoit que le jour atteint', () => {
    const noyau = noyauDuJeu([compteur], parametres);
    expect(reponseAuNavigateur(partie(), 'compte-1', noyau)).toEqual({ jour: 100, vue: { jour: 100 } });
  });
});
