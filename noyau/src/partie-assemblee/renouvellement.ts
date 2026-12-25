// Replanter une forêt coupée ou détruite (D-0066, D-0314 P5, D-0331 P5), et dégager les jeunes
// plants, ou pas (D-0292 P1, D-0293 P11, D-0331 P7).
//
// Un bot décide selon son archétype. Le joueur, lui, est interrogé : tant qu'il n'a pas répondu
// oui, ses jeunes arbres prennent le retard d'une plantation que personne ne dégage.

import { appliquerTaux, tauxEnDixMilliemes } from '../argent/argent';
import { payeLeDegagement } from '../bots/coupes';
import { retardDeRegeneration } from '../economie/gestion';
import type { UniteForestiere } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import { coutDeRenouvellement, coutDuDegagement } from './coupes';
import type { Monde } from './monde';
import type { Proprietaire } from './unites-du-monde';
import { annoncer, EXTERIEUR, payerPlusTard } from './ordres';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier

export function creerRenouvellement(monde: () => Monde, p: Parametres) {
  const partDeLAide = tauxEnDixMilliemes(lireNombre(p, 'taux_aide_renouvellement'));
  const retardAns = lireNombre(p, 'retard_sans_degagement_ans');

  const degageLuiMeme = ({ archetype }: Proprietaire): boolean => archetype !== 'joueur' && payeLeDegagement(archetype);

  // Le propriétaire paie sa plantation quand il a touché le prix de la coupe ; après un
  // sinistre, dans le même délai.
  function delaiDePaiementJours(): number {
    const { nombre, intervalle_mois: intervalleMois } = lireTable(p, 'echeances_paiement_sur_pied');
    return Math.round((nombre * intervalleMois * JOURS_PAR_AN) / MOIS_PAR_AN);
  }

  return {
    // Le jour où les jeunes arbres se mettront à pousser ; absent quand ils n'ont pas de retard.
    reprise(proprietaire: Proprietaire, unite: UniteForestiere, jour: number): { repriseLe?: number } {
      // Un taillis repart de ses souches.
      const retard = unite.peuplement.traitement === 'taillis' ? 0 : retardDeRegeneration(degageLuiMeme(proprietaire), retardAns);
      return retard === 0 ? {} : { repriseLe: jour + retard * JOURS_PAR_AN };
    },

    // D-0314 P5 : l'aide arrive avec la facture, sans dossier pour l'instant (U-0154).
    // `unite` : la forêt avant la coupe ou le sinistre.
    replanter(proprietaire: Proprietaire, rang: number, unite: UniteForestiere, contexte: ContexteDePas): void {
      const dansJours = delaiDePaiementJours();
      const { id } = proprietaire;
      const plantation = coutDeRenouvellement(unite, monde());
      payerPlusTard(contexte, dansJours, { de: id, vers: EXTERIEUR, montant: plantation, motif: { poste: 'replantation', unite: rang } });
      payerPlusTard(contexte, dansJours, { de: EXTERIEUR, vers: id, montant: appliquerTaux(plantation, partDeLAide), motif: { poste: 'aide_a_la_replantation', unite: rang } });
      const degagement = coutDuDegagement(unite, monde());
      if (degageLuiMeme(proprietaire)) payerPlusTard(contexte, dansJours, { de: id, vers: EXTERIEUR, montant: degagement, motif: { poste: 'degagement', unite: rang } });
      if (id !== monde().joueur || degagement === 0) return;
      contexte.ordonner('forets', { type: 'demander_le_degagement', degagement: { unite: rang, cout: degagement, jusquAu: contexte.jourDeJeu + dansJours } });
      annoncer(contexte, { unite: rang, nom: 'degagement_a_decider', montant: degagement });
    },
  };
}
