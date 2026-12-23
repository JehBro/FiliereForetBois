// Module « consignes » : les consignes de chaque joueur (D-0037), telles qu'il les a réglées.
// Tant qu'il n'a rien touché, ce sont celles qui le protègent en son absence (D-0122).

import type { ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import { consignesParDefaut, type Consigne } from '../supply/consignes';

export type EtatDesConsignes = Record<string, Consigne[]>;

export const COMMANDE_DE_CONSIGNE = { type: 'regler_consigne', module: 'consignes' } as const;

export function consignesDuJoueur(etat: EtatDesConsignes, joueur: string, p: Parametres): Consigne[] {
  return etat[joueur] ?? consignesParDefaut(p);
}

export function regler(consignes: Consigne[], reglee: Consigne): Consigne[] {
  return consignes.map((c) => (c.code === reglee.code ? reglee : c));
}

export function creerConsignes(p: Parametres): ModuleDuNoyau {
  return {
    nom: 'consignes',
    rythme: 'jour',
    // Les consignes décident pour le joueur au même moment que les bots pour eux-mêmes.
    etape: 'bots',
    etatInitial: (): EtatDesConsignes => ({}),
    agir: (etat) => etat,
    // Le contenu a été vérifié à la réception (lireConsigne).
    appliquerCommande(etat, commande) {
      const consignes = etat as EtatDesConsignes;
      const joueur = commande.acteur as string;
      return { ...consignes, [joueur]: regler(consignesDuJoueur(consignes, joueur, p), commande.consigne as Consigne) };
    },
  };
}
