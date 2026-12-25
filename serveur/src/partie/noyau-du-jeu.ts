// Le noyau du jeu, vu par le serveur de partie : les trois fonctions de `Noyau`.
//
// Convention de jour : pour le serveur, le jour N est l'état une fois le jour N
// atteint, et une commande « du jour N » doit s'y voir. L'ordonnanceur calcule un
// jour J en partant de l'état au jour J ; une commande du jour N s'applique donc
// pendant le calcul du jour N − 1.

import { avancer, type CommandeDatee, type EtatPartie, type ModuleDuNoyau } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { empreinte } from '../../../noyau/src/ordonnanceur/empreinte';
import { JOUEUR } from '../../../noyau/src/partie-assemblee/monde';
import type { Parametres } from '../../../noyau/src/parametres/lecture';
import type { Commande, Noyau } from './serveur-de-partie';

// Ce que voit le joueur. Aucun module ne publie encore de vue par acteur : seul le
// jour atteint est envoyé, rien de l'état brut (D-0134 R1).
export interface VueDuJoueur {
  jour: number;
}

export function noyauDuJeu(modules: ModuleDuNoyau[], parametres: Parametres): Noyau<EtatPartie, VueDuJoueur> {
  return {
    avancerUnJour(etat, jour, commandesDuJour) {
      return avancer(modules, etat, commandesDuJour.map((c) => versOrdonnanceur(c, jour - 1)), jour, parametres).etat;
    },
    vue: (_acteur, etat) => ({ jour: etat.jourCourant }),
    empreinte,
  };
}

// Le contenu d'une commande du navigateur porte son type et le module qui l'applique. Le journal
// garde le compte qui l'a envoyée ; pour le noyau, c'est le joueur, sinon ses consignes resteraient
// au nom d'un compte que personne n'y lit.
function versOrdonnanceur(commande: Commande, jourDeCalcul: number): CommandeDatee {
  const contenu = (commande.contenu ?? {}) as { type?: unknown; [champ: string]: unknown };
  return { ...contenu, type: String(contenu.type), acteur: JOUEUR, id: commande.id, jourDeJeu: jourDeCalcul };
}
