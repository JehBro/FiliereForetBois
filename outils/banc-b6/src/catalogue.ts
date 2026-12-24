// Le catalogue des paramètres du registre (D-0295) dit lesquels régler au banc B6. Il est
// privé : son chemin se donne au lancement.

import { parametresAVarier, type LigneDuCatalogue } from '../../../noyau/src/bancs/banc-b6';
import type { Parametres } from '../../../noyau/src/parametres';
import { estUneTable, type ParametreAVarier } from './serie';

// D-0320 P3 : gardée à sa valeur, ce n'est plus un réglage. Le catalogue la liste encore.
const HORS_DES_REGLAGES = new Set(['marge_cible']);

const nombreOuNull = (texte: string) => (texte === '' || Number.isNaN(Number(texte)) ? null : Number(texte));

// Séparé par des points-virgules ; un champ entre guillemets peut en contenir.
export function lireLeCatalogue(csv: string): LigneDuCatalogue[] {
  const [titres, ...lignes] = csv.split(/\r?\n/).filter((l) => l !== '').map((l) => [...l.matchAll(/(?:^|;)(?:"((?:[^"]|"")*)"|([^;]*))/g)].map((m) => m[1]?.replaceAll('""', '"') ?? m[2] ?? ''));
  const colonne = (ligne: string[], titre: string) => ligne[titres.indexOf(titre)] ?? '';
  return lignes.map((l) => ({
    nom: colonne(l, 'nom'),
    fiabilite: colonne(l, 'fiabilite') as LigneDuCatalogue['fiabilite'],
    verification: colonne(l, 'verification') as LigneDuCatalogue['verification'],
    min: nombreOuNull(colonne(l, 'min')),
    max: nombreOuNull(colonne(l, 'max')),
  }));
}

export function parametresNumeriques(catalogue: LigneDuCatalogue[], { valeurs }: Parametres, lus: ReadonlySet<string>) {
  const aRegler = parametresAVarier(catalogue).filter((nom) => nom in valeurs && !HORS_DES_REGLAGES.has(nom));
  const jamaisLus = aRegler.filter((nom) => !lus.has(nom));
  const essayes = aRegler.flatMap((nom): ParametreAVarier[] => {
    const valeur = valeurs[nom];
    if (!lus.has(nom)) return [];
    if (estUneTable(valeur)) return [{ nom, valeur: null, bornes: null }];
    if (typeof valeur !== 'number') return [];
    const { min, max } = catalogue.find((l) => l.nom === nom)!;
    // Une seule valeur au catalogue : min et max la répètent, ce ne sont pas des bornes.
    return [{ nom, valeur, bornes: min === null || max === null || min === max ? null : { min, max } }];
  });
  const nonScalaires = aRegler.filter((nom) => lus.has(nom) && typeof valeurs[nom] !== 'number' && !estUneTable(valeurs[nom]));
  return { essayes, jamaisLus, nonScalaires };
}
