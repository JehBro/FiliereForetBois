// Assurance forêt, optionnelle (D-0163 J2, S-0206).
//
// Deux formules : incendie seul, ou incendie, tempête et neige. Les scolytes et la
// sécheresse ne sont couverts par aucune. Indemnité = capital par hectare choisi ×
// surface sinistrée, sans dépasser la valeur des arbres détruits (D-0347 P1) : un sinistre n'enrichit pas.

import type { Centimes } from '../argent/argent';
import { lireValeur, type Parametres } from '../parametres';

export type FormuleAssurance = 'incendie' | 'incendie_tempete_neige';
export type NatureDeSinistre = 'incendie' | 'tempete' | 'neige' | 'scolytes' | 'secheresse';

const SINISTRES_COUVERTS: Record<FormuleAssurance, NatureDeSinistre[]> = {
  incendie: ['incendie'],
  incendie_tempete_neige: ['incendie', 'tempete', 'neige'],
};

export function indemnite(
  formule: FormuleAssurance,
  capitalParHaCentimes: Centimes,
  nature: NatureDeSinistre,
  surfaceSinistreeHa: number,
  valeurDuPeuplementDetruit: Centimes,
): Centimes {
  if (capitalParHaCentimes < 0 || surfaceSinistreeHa < 0) throw new RangeError('indemnité : capital ou surface négatifs');
  if (!SINISTRES_COUVERTS[formule].includes(nature)) return 0;
  return Math.min(Math.round(capitalParHaCentimes * surfaceSinistreeHa), valeurDuPeuplementDetruit);
}

// D-0354 P6 : le sol reste, seuls les arbres tombés sont perdus.
export const valeurDuPeuplementDetruit = (valeurDeLaForet: Centimes, valeurDuSolNu: Centimes, partDuBoisTombe: number): Centimes =>
  Math.round((valeurDeLaForet - valeurDuSolNu) * partDuBoisTombe);

const CENTIMES_PAR_EURO = 100; // constante : D-0136, l'argent compte en centimes

// D-0246 P4 : prime annuelle par hectare, lue dans grille_prime_assurance (S-0206)
// selon la formule et le capital garanti par hectare. Un capital hors de la grille
// est refusé : le registre ne dit pas comment interpoler.
export function creerPrimes(parametres: Parametres) {
  const grille = lireValeur(parametres, 'grille_prime_assurance') as Record<string, Record<string, number>>;
  return {
    primeParHa(formule: FormuleAssurance, capitalParHaCentimes: Centimes): Centimes {
      const ligne = grille[formule];
      if (ligne === undefined) throw new Error(`grille_prime_assurance : formule inconnue « ${formule} »`);
      const prime = ligne[String(capitalParHaCentimes / CENTIMES_PAR_EURO)];
      if (prime === undefined) throw new RangeError(`grille_prime_assurance : pas de prime pour un capital de ${capitalParHaCentimes} centimes par hectare`);
      return Math.round(prime * CENTIMES_PAR_EURO);
    },
  };
}
