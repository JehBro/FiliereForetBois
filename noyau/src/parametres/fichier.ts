// Fichier de paramètres : validation et paramètres effectifs d'une partie.
//
// D-0139 : les paramètres vivent dans un fichier versionné, chacun avec sa
// source. Un réglage fait en mode test ne s'applique qu'à un monde d'essai ;
// il ne touche jamais les mondes des joueurs.
// D-0183 et ARCHITECTURE §8.4 : un scénario ne fixe que les paramètres de
// portée « scenario » (jour_semaine_depart, annee_affichee_depart).
// D-0134 (R11) : les paramètres effectifs portent la version du fichier, que
// la partie enregistre.

import type { Parametres } from './lecture';

export interface EntreeParametre {
  nom: string;
  valeur: unknown;
  unite: string;
  // « S-xxxx », « à dire d'expert », « provisoire » ou « sans source » ; jamais vide.
  source: string;
  version: string;
  decision?: string;
  statut?: 'provisoire' | 'calé';
  portee?: 'global' | 'scenario' | 'partie';
}

export interface FichierParametres {
  version: string;
  entrees: EntreeParametre[];
}

export interface Surcharge {
  nom: string;
  valeur: unknown;
}

const SOURCES_SANS_REFERENCE = ['à dire d\'expert', 'provisoire', 'sans source'];
const FORME_D_UNE_SOURCE_CITEE = /^S-\d{4}$/; // constante : forme des identifiants de source du registre (S-xxxx)

function estTexteRempli(valeur: unknown): boolean {
  return typeof valeur === 'string' && valeur.trim() !== '';
}

function erreursDUneEntree(entree: EntreeParametre, position: number): string[] {
  const designation = estTexteRempli(entree.nom) ? `« ${entree.nom} »` : `n° ${position + 1}`;
  const erreurs: string[] = [];
  if (!estTexteRempli(entree.nom)) erreurs.push(`paramètre ${designation} : nom manquant`);
  if (!estTexteRempli(entree.unite)) erreurs.push(`paramètre ${designation} : unité manquante`);
  if (!estTexteRempli(entree.version)) erreurs.push(`paramètre ${designation} : version manquante`);
  if (entree.valeur === undefined) erreurs.push(`paramètre ${designation} : valeur manquante`);
  const sourceValide =
    typeof entree.source === 'string' &&
    (FORME_D_UNE_SOURCE_CITEE.test(entree.source) || SOURCES_SANS_REFERENCE.includes(entree.source));
  if (!sourceValide) {
    erreurs.push(
      `paramètre ${designation} : source manquante ou invalide (S-xxxx, « à dire d'expert », « provisoire » ou « sans source »)`,
    );
  }
  return erreurs;
}

// Rend la liste des erreurs ; vide si le fichier est valide.
export function validerFichier(fichier: FichierParametres): string[] {
  const erreurs: string[] = [];
  if (!estTexteRempli(fichier.version)) erreurs.push('fichier de paramètres : version manquante');
  const nomsVus = new Set<string>();
  fichier.entrees.forEach((entree, position) => {
    erreurs.push(...erreursDUneEntree(entree, position));
    // Un nom ne doit exister qu'une fois, sinon on ne sait pas quelle valeur fait foi.
    if (nomsVus.has(entree.nom)) erreurs.push(`paramètre « ${entree.nom} » : défini plusieurs fois`);
    nomsVus.add(entree.nom);
  });
  return erreurs;
}

function trouverEntree(fichier: FichierParametres, nom: string, usage: string): EntreeParametre {
  const entree = fichier.entrees.find((candidate) => candidate.nom === nom);
  if (entree === undefined) {
    throw new Error(`${usage} refusée : le paramètre « ${nom} » n'existe pas dans le fichier`);
  }
  return entree;
}

// Paramètres effectifs d'une partie.
// - Les valeurs du scénario s'appliquent dans tous les mondes, mais seulement
//   aux paramètres de portée « scenario ».
// - Les surcharges du mode test ne s'appliquent qu'à un monde d'essai (D-0139).
export function parametresEffectifs(
  fichier: FichierParametres,
  mode: 'publique' | 'essai',
  surcharges: Surcharge[],
  valeursDuScenario: Surcharge[] = [],
): Parametres {
  const erreurs = validerFichier(fichier);
  if (erreurs.length > 0) {
    throw new Error(`fichier de paramètres invalide : ${erreurs.join(' ; ')}`);
  }

  const valeurs: Record<string, unknown> = {};
  for (const entree of fichier.entrees) valeurs[entree.nom] = entree.valeur;

  for (const valeurDuScenario of valeursDuScenario) {
    const entree = trouverEntree(fichier, valeurDuScenario.nom, 'valeur de scénario');
    if (entree.portee !== 'scenario') {
      throw new Error(`valeur de scénario refusée : « ${entree.nom} » n'est pas un paramètre de portée scénario`);
    }
    valeurs[entree.nom] = valeurDuScenario.valeur;
  }

  // Une surcharge inconnue est refusée même en essai : elle trahit une faute
  // de frappe qui, sinon, passerait inaperçue.
  for (const surcharge of surcharges) trouverEntree(fichier, surcharge.nom, 'surcharge');
  if (mode === 'essai') {
    for (const surcharge of surcharges) valeurs[surcharge.nom] = surcharge.valeur;
  }

  return { version: fichier.version, valeurs };
}

// Choix du fondateur (2026-12-23) : les valeurs tirées de témoignages d'usage interne
// ne sont pas dans le dépôt public ; le serveur les reçoit à part, au déploiement.
// Les deux parties doivent venir de la même version du fichier ; un nom présent des
// deux côtés est refusé par la validation.
export function completerFichier(publique: FichierParametres, privee: FichierParametres | null): FichierParametres {
  if (privee === null) return publique;
  if (privee.version !== publique.version) {
    throw new Error(`paramètres privés de la version ${privee.version}, fichier public de la version ${publique.version}`);
  }
  return { version: publique.version, entrees: [...publique.entrees, ...privee.entrees] };
}
