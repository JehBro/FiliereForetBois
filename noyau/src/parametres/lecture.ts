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

export function lireTexte(parametres: Parametres, nom: string): string {
  const valeur = lireValeur(parametres, nom);
  if (typeof valeur !== 'string') throw new TypeError(`paramètre « ${nom} » : un texte est attendu`);
  return valeur;
}

export function lireBooleen(parametres: Parametres, nom: string): boolean {
  const valeur = parametres.valeurs[nom];
  if (typeof valeur !== 'boolean') {
    throw new Error(`paramètre « ${nom} » absent ou qui n'est pas un booléen`);
  }
  return valeur;
}

// Une table du fichier : clé → nombre (par exemple un coefficient par essence).
export function lireTable(parametres: Parametres, nom: string): Record<string, number> {
  const valeur = parametres.valeurs[nom];
  if (typeof valeur !== 'object' || valeur === null || Array.isArray(valeur)) {
    throw new Error(`paramètre « ${nom} » absent ou qui n'est pas une table`);
  }
  const table: Record<string, number> = {};
  for (const [cle, nombre] of Object.entries(valeur)) {
    if (typeof nombre !== 'number' || !Number.isFinite(nombre)) {
      throw new Error(`paramètre « ${nom} » : la clé « ${cle} » n'a pas un nombre fini`);
    }
    table[cle] = nombre;
  }
  return table;
}

// Une liste de nombres du fichier (par exemple des bornes [min, max]).
export function lireListe(parametres: Parametres, nom: string): number[] {
  const valeur = parametres.valeurs[nom];
  if (!Array.isArray(valeur) || !valeur.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    throw new Error(`paramètre « ${nom} » absent ou qui n'est pas une liste de nombres`);
  }
  return [...valeur];
}

// Une valeur de forme libre ; le module qui la lit en vérifie la forme.
export function lireValeur(parametres: Parametres, nom: string): unknown {
  if (!(nom in parametres.valeurs)) throw new Error(`paramètre « ${nom} » absent`);
  return parametres.valeurs[nom];
}

// Une valeur d'une table, refusée si la clé manque.
export function valeurDeLaTable(table: Record<string, number>, cle: string, nom: string): number {
  const valeur = table[cle];
  if (valeur === undefined) throw new Error(`paramètre « ${nom} » : pas de valeur pour « ${cle} »`);
  return valeur;
}

// Le fichier nomme les clés comme le registre (« pin maritime », « piste DFCI ») ;
// le jeu les écrit sans accent ni espace (pin_maritime, piste_dfci).
export function cleDuJeu(libelle: string): string {
  return libelle
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

// Table dont une clé peut regrouper plusieurs essences (« feuillus et sapin »,
// « chênes, frêne, charme, autres feuillus ») : chaque essence reçoit la valeur.
export function lireTableParEssence(parametres: Parametres, nom: string): Record<string, number> {
  const table: Record<string, number> = {};
  for (const [libelle, valeur] of Object.entries(lireTable(parametres, nom))) {
    for (const essence of libelle.split(/,\s*|\s+et\s+/)) table[cleDuJeu(essence)] = valeur;
  }
  return table;
}
