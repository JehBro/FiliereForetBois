// Modules « economie » et « contrats » : qui a combien, et qui doit combien à qui.
//
// L'économie est la seule à écrire dans les trésoreries ; les contrats gardent les
// paiements promis (delai_paiement_jours).

import { additionner, centimes, soustraire, type Centimes } from '../argent/argent';
import type { ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { estPremierJourDuMois } from '../temps/calendrier';
import type { Parametres } from '../parametres';
import { chargesDUneForet, type Monde } from './monde';
import { EXTERIEUR, payer, rangDuCompte, type Echeance, type EtatDeLEconomie, type EtatDesContrats, type Virement } from './ordres';
import { proprietesActuelles, type EtatDesForets } from './proprietes';

export function creerEconomie(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  // Les acheteurs d'industrie sont la porte du marché national (D-0131 point 28) : leur
  // argent vient de l'extérieur, leur trésorerie ne bouge pas.
  const compteDe = (acteur: string) => (monde().industriels.includes(acteur) ? EXTERIEUR : acteur);

  const rang = (acteur: string) => rangDuCompte(monde(), acteur);

  function virer(etat: EtatDeLEconomie, virements: Virement[]): EtatDeLEconomie {
    const soldes = [...etat.soldes];
    let { fluxExterieurs } = etat;
    for (const virement of virements) {
      const montant = centimes(virement.montant);
      if (montant < 0) throw new RangeError(`virement négatif de ${virement.de} vers ${virement.vers}`);
      const [de, vers] = [compteDe(virement.de), compteDe(virement.vers)];
      if (de === EXTERIEUR) fluxExterieurs = additionner(fluxExterieurs, montant);
      else soldes[rang(de)] = soustraire(soldes[rang(de)], montant);
      if (vers === EXTERIEUR) fluxExterieurs = soustraire(fluxExterieurs, montant);
      else soldes[rang(vers)] = additionner(soldes[rang(vers)], montant);
    }
    return { soldes, fluxExterieurs };
  }

  // Une forêt vendue change aussi l'impôt de celui qui vend et de celui qui achète.
  function chargesDuMois(contexte: ContexteDePas): Record<string, Centimes> {
    const forets = contexte.lire<EtatDesForets>('forets');
    const charges = { ...monde().chargesMensuelles };
    if (Object.keys(forets.acquises).length === 0) return charges;
    for (const proprietaire of proprietesActuelles(monde(), forets).proprietaires) charges[proprietaire.id] = chargesDUneForet(proprietaire, p);
    return charges;
  }

  return {
    nom: 'economie',
    rythme: 'jour',
    etape: 'economie',
    etatInitial: (): EtatDeLEconomie => ({ soldes: Object.values(monde().tresoreriesDeDepart), fluxExterieurs: 0 }),
    // Chaque premier du mois, les charges fixes.
    agir(etat, contexte) {
      if (!estPremierJourDuMois(contexte.jourDeJeu)) return etat;
      const charges = Object.entries(chargesDuMois(contexte)).map(([de, montant]) => ({ de, vers: EXTERIEUR, montant }));
      return virer(etat as EtatDeLEconomie, charges);
    },
    executerOrdre: (etat, ordre: Ordre) => virer(etat as EtatDeLEconomie, [ordre as unknown as Virement]),
  };
}

export function creerContrats(): ModuleDuNoyau {
  return {
    nom: 'contrats',
    rythme: 'jour',
    etape: 'contrats',
    etatInitial: (): EtatDesContrats => ({ echeances: [] }),
    agir(etat, contexte: ContexteDePas) {
      const { echeances } = etat as EtatDesContrats;
      for (const { jour, de, vers, montant } of echeances) if (jour <= contexte.jourDeJeu) payer(contexte, { de, vers, montant });
      return { echeances: echeances.filter((e) => e.jour > contexte.jourDeJeu) };
    },
    executerOrdre(etat, ordre: Ordre) {
      const { jour, de, vers, montant } = ordre as unknown as Echeance;
      return { echeances: [...(etat as EtatDesContrats).echeances, { jour, de, vers, montant }] };
    },
  };
}
