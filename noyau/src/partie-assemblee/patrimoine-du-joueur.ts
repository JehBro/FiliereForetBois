// Ce que possède et doit le joueur (D-0026, D-0063, D-0308 P7, D-0309), et ce que la banque
// accepte de lui prêter (D-0064, D-0256).

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { creancesDeVentes, scoreCarboneS1, valeurDUneForet } from '../economie/patrimoine';
import { volumeSurPied } from '../foret/croissance';
import { versM3ParHa } from '../foret/grandeurs';
import type { EtatDeLaForet, UniteForestiere } from '../foret/module-croissance';
import { lireNombre, type Parametres } from '../parametres';
import type { LireModule } from './commandes-de-foret';
import type { EtatDesEmprunts } from './emprunts';
import { uniteExpertisee } from './expertises';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde } from './monde';
import { rangDuCompte, type EtatDeLEconomie, type EtatDesContrats } from './ordres';
import type { EtatDesForets } from './proprietes';
import { creerValeurDesForets } from './valeur-des-forets';

const M2_PAR_HA = 10_000; // constante : unité de surface

export const detteTotale = ({ prets, impayeCentimes }: EtatDesEmprunts): Centimes => prets.reduce((s, pret) => s + pret.restantDu, impayeCentimes);

export function creerPatrimoineDuJoueur(monde: () => Monde, p: Parametres) {
  const valeurs = creerValeurDesForets(monde, p);
  const plafondEmprunt = tauxEnDixMilliemes(lireNombre(p, 'plafond_emprunt'));
  const co2ParM3 = lireNombre(p, 'co2_par_m3_sur_pied');

  // Dans l'ordre d'achat.
  function foretsDuJoueur({ acquises, achetees }: EtatDesForets): number[] {
    const rangs = Object.keys(acquises).filter((unite) => acquises[unite] === monde().joueur).map(Number);
    return rangs.sort((a, b) => achetees[a].jour - achetees[b].jour || a - b);
  }

  // La forêt telle que le joueur la connaît : sa dernière expertise, sinon ce qu'il en a jugé à
  // l'œil le jour de l'achat. Jamais le bois vrai (D-0302).
  function connueDuJoueur(lire: LireModule, rang: number): UniteForestiere {
    const forets = lire<EtatDesForets>('forets');
    const unite = lire<EtatDeLaForet>('croissance').unites[rang];
    const expertisee = uniteExpertisee(unite, forets, rang);
    if (expertisee !== null) return expertisee;
    const { erreur } = forets.achetees[rang];
    const { peuplement } = unite;
    return { ...unite, peuplement: { ...peuplement, volumeParClasse: peuplement.volumeParClasse.map((v) => Math.round(v * erreur)) } };
  }

  // D-0063 ; sans vente comparable, D-0308 P7 : sa propre estimation.
  function valeurDeMarche(lire: LireModule, rang: number, jour: number): Centimes {
    const categorie = valeurs.categorie(lire<EtatDeLaForet>('croissance').unites[rang], rang);
    const moyenne = valeurs.moyenneDesVentes(rang, categorie, lire<EtatDesForets>('forets').ventes, jour);
    if (moyenne !== null) return moyenne;
    return valeurDUneForet(null, valeurs.valeurDeLaForet(connueDuJoueur(lire, rang), rang, lire<EtatDuMarche>('marche').indices, 'joueur'));
  }

  const valeurDesForets = (lire: LireModule, rangs: number[], jour: number) => rangs.reduce((s, rang) => s + valeurDeMarche(lire, rang, jour), 0);

  function creances(lire: LireModule): Centimes {
    const { echeances } = lire<EtatDesContrats>('contrats');
    const ventes = echeances.filter((e) => e.vers === monde().joueur && e.motif?.poste === 'vente_de_bois');
    return creancesDeVentes(ventes.map(({ montant }) => ({ montant, signee: true, payee: false })));
  }

  return {
    foretsDuJoueur,
    valeurDeMarche,
    creances,

    valeurNette(lire: LireModule, jour: number): Centimes {
      const solde = lire<EtatDeLEconomie>('economie').soldes[rangDuCompte(monde(), monde().joueur)];
      const siennes = foretsDuJoueur(lire<EtatDesForets>('forets'));
      return solde + valeurDesForets(lire, siennes, jour) + creances(lire) - detteTotale(lire<EtatDesEmprunts>('emprunts'));
    },

    // Ce que la banque prêterait encore. Une forêt achetée avec le prêt demandé compte dans le
    // gage (D-0256) ; une forêt saisie n'y compte plus.
    capaciteDEmprunt(lire: LireModule, jour: number, prixDeLAchat: Centimes = 0): Centimes {
      const forets = lire<EtatDesForets>('forets');
      const { joueur } = monde();
      const libres = foretsDuJoueur(forets).filter((rang) => !forets.saisies.includes(rang));
      const plafond = appliquerTaux(valeurDesForets(lire, libres, jour) + prixDeLAchat, plafondEmprunt);
      // Un prêt promis pour un autre achat, au-delà de ce que cet achat garantit lui-même.
      const dejaPromis = forets.promesses
        .filter((v) => v.acheteur === joueur && v.pret !== null)
        .reduce((s, v) => s + Math.max(0, v.pret!.montant - appliquerTaux(v.prix, plafondEmprunt)), 0);
      return Math.max(0, plafond - detteTotale(lire<EtatDesEmprunts>('emprunts')) - dejaPromis);
    },

    // D-0309 P11, en tonnes de CO2.
    scoreCarbone(lire: LireModule): number {
      const volumes = foretsDuJoueur(lire<EtatDesForets>('forets')).map((rang) => (versM3ParHa(volumeSurPied(connueDuJoueur(lire, rang).peuplement)) * monde().unites[rang].surfaceM2) / M2_PAR_HA);
      return Math.round(scoreCarboneS1(volumes.reduce((s, v) => s + v, 0), co2ParM3));
    },
  };
}
