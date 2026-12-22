// Mode test (D-0139) : des surcharges de paramètres, réservées aux administrateurs,
// dans un monde d'essai seulement. Une partie publique lit toujours le fichier.

import type { IdCompte, Role } from '../comptes/comptes';

export interface EntreeParametre {
  nom: string;
  valeur: number;
  unite: string;
  source: string;
  version: string;
}

export interface Surcharge {
  nom: string;
  valeur: number;
  auteur: IdCompte;
}

export interface MondeDeJeu {
  essai: boolean;
  // Gardées avec leur auteur, pour rejouer l'essai.
  surcharges: Surcharge[];
}

export function valeur(fichier: EntreeParametre[], monde: MondeDeJeu, nom: string): number {
  const entree = fichier.find((e) => e.nom === nom);
  if (entree === undefined) throw new Error(`paramètre « ${nom} » absent du fichier de paramètres`);
  if (!monde.essai) return entree.valeur;
  // La dernière surcharge posée l'emporte.
  const surcharge = monde.surcharges.filter((s) => s.nom === nom).at(-1);
  return surcharge?.valeur ?? entree.valeur;
}

export function surcharger(monde: MondeDeJeu, nom: string, nouvelleValeur: number, auteur: IdCompte, role: Role): MondeDeJeu {
  verifierAdministrateur(role);
  if (!monde.essai) throw new Error('surcharge refusée : un monde public ne lit que le fichier de paramètres (D-0139)');
  if (!Number.isFinite(nouvelleValeur)) throw new RangeError(`surcharge refusée : ${nouvelleValeur}`);
  return { ...monde, surcharges: [...monde.surcharges, { nom, valeur: nouvelleValeur, auteur }] };
}

export function creerMondeDEssai(role: Role): MondeDeJeu {
  verifierAdministrateur(role);
  return { essai: true, surcharges: [] };
}

function verifierAdministrateur(role: Role): void {
  if (role !== 'administrateur') throw new Error('mode test réservé aux administrateurs (D-0139)');
}
