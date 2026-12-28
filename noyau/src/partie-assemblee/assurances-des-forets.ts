// L'assurance des forêts du joueur (U-0153, D-0163 J2, D-0246 P4) : une prime par an, forêt par
// forêt, et une indemnité versée le jour du sinistre.

import { depuisEuros, type Centimes } from '../argent/argent';
import { creerPrimes, indemnite, valeurDuPeuplementDetruit, type FormuleAssurance, type NatureDeSinistre } from '../economie/assurance';
import type { CauseDeChablis } from '../foret/chablis';
import type { UniteForestiere } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireValeur, type Parametres } from '../parametres';
import type { Monde } from './monde';
import { annoncer, EXTERIEUR, payer, tresorerie } from './ordres';
import type { EtatDesForets, Nouvelle } from './proprietes';
import type { EtatDuMarche } from './marche-du-bois';
import { creerValeurDesForets } from './valeur-des-forets';

export interface Garantie {
  formule: FormuleAssurance;
  capitalParHa: Centimes;
}

export interface AssuranceDeForet extends Garantie {
  unite: number;
  // Jour où l'année payée se termine.
  echeanceLe: number;
  // Le joueur a demandé l'arrêt : la forêt reste couverte jusqu'à l'échéance.
  resiliee: boolean;
}

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const M2_PAR_HA = 10_000; // constante : unité de surface
const TOUT_LE_VOLUME = 10_000; // constante : parts d'essence en dix-millièmes
const NATURE: Record<CauseDeChablis, NatureDeSinistre> = { feu: 'incendie', tempete: 'tempete', scolytes: 'scolytes' };

export function creerAssurances(monde: () => Monde, p: Parametres) {
  const grille = lireValeur(p, 'grille_prime_assurance') as Record<FormuleAssurance, Record<string, number>>;
  const { primeParHa } = creerPrimes(p);
  const valeurs = creerValeurDesForets(monde, p);
  const surfaceHa = (unite: number) => monde().unites[unite].surfaceM2 / M2_PAR_HA;

  // Tout ce que la grille permet de choisir.
  const garanties: Garantie[] = (Object.keys(grille) as FormuleAssurance[]).flatMap((formule) =>
    Object.keys(grille[formule]).map((capital) => ({ formule, capitalParHa: depuisEuros(Number(capital)) })));

  const estProposee = ({ formule, capitalParHa }: Garantie): boolean => garanties.some((g) => g.formule === formule && g.capitalParHa === capitalParHa);
  const prime = (unite: number, { formule, capitalParHa }: Garantie): Centimes => Math.round(primeParHa(formule, capitalParHa) * surfaceHa(unite));

  function payerLaPrime(unite: number, garantie: Garantie, contexte: ContexteDePas): void {
    payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant: prime(unite, garantie), motif: { poste: 'prime_d_assurance', unite } });
  }

  function souscrire(unite: number, garantie: Garantie, contexte: ContexteDePas): AssuranceDeForet {
    payerLaPrime(unite, garantie, contexte);
    return { unite, ...garantie, echeanceLe: contexte.jourDeJeu + JOURS_PAR_AN, resiliee: false };
  }

  // Chaque contrat repart pour un an, sauf si le joueur l'arrête, ne peut plus payer ou n'a plus la forêt.
  function renouveler({ assurances, acquises }: EtatDesForets, contexte: ContexteDePas): { assurances: AssuranceDeForet[]; nouvelles: Nouvelle[] } {
    const { jourDeJeu: jour } = contexte;
    const nouvelles: Nouvelle[] = [];
    let reste = tresorerie(contexte, monde(), monde().joueur);
    const gardees = assurances.flatMap((contrat): AssuranceDeForet[] => {
      const { unite, echeanceLe, resiliee } = contrat;
      if (acquises[unite] !== monde().joueur) return [];
      if (echeanceLe > jour) return [contrat];
      const montant = prime(unite, contrat);
      if (resiliee || montant > reste) {
        nouvelles.push({ jour, unite, nom: resiliee ? 'assurance_terminee' : 'assurance_impayee', montant });
        return [];
      }
      reste -= montant;
      payerLaPrime(unite, contrat, contexte);
      return [{ ...contrat, echeanceLe: jour + JOURS_PAR_AN }];
    });
    return { assurances: gardees, nouvelles };
  }

  // Un sinistre n'emporte souvent qu'une partie des arbres : la surface sinistrée est la même part
  // de la parcelle, et la valeur détruite aussi (D-0347).
  function indemniser(cause: CauseDeChablis, rang: number, avant: UniteForestiere, parts: Record<string, number>, contexte: ContexteDePas): void {
    const contrat = contexte.lire<EtatDesForets>('forets').assurances.find((a) => a.unite === rang);
    if (contrat === undefined) return;
    const partDetruite = avant.essences.reduce((s, { essence, dixMilliemes }) => s + (dixMilliemes / TOUT_LE_VOLUME) * (parts[essence] ?? 0), 0);
    // D-0303 : une forêt vaut son sol nu et ses arbres.
    const { indices } = contexte.lire<EtatDuMarche>('marche');
    const valeurDetruite = Math.max(0, valeurDuPeuplementDetruit(valeurs.valeurDeLaForet(avant, rang, indices, 'joueur'), valeurs.valeurDuSolNu(rang), partDetruite));
    const montant = indemnite(contrat.formule, contrat.capitalParHa, NATURE[cause], surfaceHa(rang) * partDetruite, valeurDetruite);
    if (montant === 0) return;
    payer(contexte, { de: EXTERIEUR, vers: monde().joueur, montant, motif: { poste: 'indemnite_d_assurance', unite: rang } });
    annoncer(contexte, { unite: rang, nom: 'indemnite_recue', montant });
  }

  return { garanties, estProposee, prime, souscrire, renouveler, indemniser };
}
