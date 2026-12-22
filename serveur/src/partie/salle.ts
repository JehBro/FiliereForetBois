// Logique du Durable Object d'une partie (D-0057), sans dépendre de Cloudflare.
//
// D-0051 : le serveur fait seul foi ; il fournit l'heure, le noyau calcule.
// D-0119 : au retour du joueur, la partie rattrape exactement chaque jour manqué ;
// si le calcul dépasse le budget d'une requête, elle s'arrête entre deux jours,
// sauvegarde, et continue à la requête suivante.
// D-0138 : l'état se garde en photos et journal des commandes ; les changements
// de vitesse (U-0125) entrent au journal.

import { creerHorloge, dateCible, noterRequete, type CommandeDeVitesse, type Horloge } from '../../../noyau/src/horloge/horloge';
import { etatInitial, type CommandeDatee, type ModuleDuNoyau } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { jouer, jourAtteint, nouvelleSauvegarde, type Sauvegarde } from '../../../noyau/src/partie/partie';
import type { Parametres } from '../../../noyau/src/parametres/lecture';

export interface EtatDeLaSalle {
  sauvegarde: Sauvegarde;
  horloge: Horloge;
  // Changements de vitesse (U-0125) : ils règlent l'horloge, aucun module du noyau ne les applique.
  journalDesVitesses: CommandeDeVitesse[];
  prochainIdDeCommande: number;
  versionRegles: string;
}

export interface Progression {
  jourAtteint: number;
  dateCible: number;
  termine: boolean;
}

export interface ReglesDuJeu {
  modules: ModuleDuNoyau[];
  parametres: Parametres;
  versionRegles: string;
}

export function ouvrirLaSalle(graine: number, maintenantMs: number, regles: ReglesDuJeu): EtatDeLaSalle {
  const horloge = creerHorloge(maintenantMs, regles.parametres);
  const etat = etatInitial(regles.modules, graine, dateCible(horloge, maintenantMs));
  return {
    sauvegarde: nouvelleSauvegarde(etat, regles.parametres, regles.versionRegles),
    horloge,
    journalDesVitesses: [],
    prochainIdDeCommande: 1,
    versionRegles: regles.versionRegles,
  };
}

// Une requête du joueur : constate une absence éventuelle, puis rattrape au plus
// budgetEnJours jours. Le client relance tant que termine vaut false (écran de rattrapage).
export function traiterUneRequete(
  salle: EtatDeLaSalle,
  maintenantMs: number,
  regles: ReglesDuJeu,
  budgetEnJours: number,
): { salle: EtatDeLaSalle; progression: Progression } {
  if (!Number.isSafeInteger(budgetEnJours) || budgetEnJours < 1) throw new RangeError(`budget refusé : ${budgetEnJours}`);
  const { horloge, commandes: changementsDeVitesse } = noterRequete(salle.horloge, maintenantMs, regles.parametres);
  const cible = dateCible(horloge, maintenantMs);
  const depart = jourAtteint(salle.sauvegarde);
  const finDeTranche = Math.min(cible, depart + budgetEnJours);
  const sauvegarde = jouer(regles.modules, salle.sauvegarde, [], finDeTranche, regles.parametres);
  return {
    salle: { ...salle, horloge, sauvegarde, journalDesVitesses: [...salle.journalDesVitesses, ...changementsDeVitesse] },
    progression: { jourAtteint: finDeTranche, dateCible: cible, termine: finDeTranche === cible },
  };
}

// Une commande du joueur prend effet au jour atteint par la partie : le passé déjà
// calculé ne se réécrit pas (D-0140, partie.jouer).
export function recevoirUneCommande(
  salle: EtatDeLaSalle,
  commande: { type: string; module: string; [champ: string]: unknown },
): EtatDeLaSalle {
  return inscrire(salle, [commande]);
}

function inscrire(salle: EtatDeLaSalle, commandes: { type: string; module: string; [champ: string]: unknown }[]): EtatDeLaSalle {
  const jour = jourAtteint(salle.sauvegarde);
  let id = salle.prochainIdDeCommande;
  const datees: CommandeDatee[] = commandes.map((commande) => ({ ...commande, id: id++, jourDeJeu: jour }));
  return {
    ...salle,
    sauvegarde: { ...salle.sauvegarde, journalDesCommandes: [...salle.sauvegarde.journalDesCommandes, ...datees] },
    prochainIdDeCommande: id,
  };
}
