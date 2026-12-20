// Lecture des paramètres par le noyau.
//
// D-0139 : toute valeur nommée PARAMÈTRE vient du fichier de paramètres,
// jamais du code. Le noyau reçoit les valeurs déjà résolues (nom → valeur) ;
// ces fonctions refusent un paramètre absent ou mal typé, pour qu'une erreur
// de fichier se voie tout de suite au lieu de fausser la simulation.

/** Paramètres prêts à l'emploi pour le noyau : nom → valeur, plus la version du fichier. */
export interface Parametres {
  version: string;
  valeurs: Record<string, unknown>;
}

export function lireNombre(parametres: Parametres, nom: string): number {
  const valeur = parametres.valeurs[nom];
  if (typeof valeur !== 'number' || !Number.isFinite(valeur)) {
    throw new Error(`paramètre « ${nom} » absent ou qui n'est pas un nombre fini`);
  }
  return valeur;
}

export function lireEntier(parametres: Parametres, nom: string): number {
  const valeur = lireNombre(parametres, nom);
  if (!Number.isSafeInteger(valeur)) {
    throw new Error(`paramètre « ${nom} » : un nombre entier est attendu, reçu ${valeur}`);
  }
  return valeur;
}

export function lireBooleen(parametres: Parametres, nom: string): boolean {
  const valeur = parametres.valeurs[nom];
  if (typeof valeur !== 'boolean') {
    throw new Error(`paramètre « ${nom} » absent ou qui n'est pas un booléen`);
  }
  return valeur;
}
