// Replanter une forêt coupée ou détruite (D-0066, D-0331 P5), demander l'aide après un sinistre
// (U-0154, D-0348 P1), et dégager les jeunes plants, ou pas (D-0292 P1, D-0293 P11, D-0331 P7).
//
// Un bot décide selon son archétype. Le joueur, lui, est interrogé : tant qu'il n'a pas répondu
// oui, ses jeunes arbres prennent le retard d'une plantation que personne ne dégage.

import { payeLeDegagement } from '../bots/coupes';
import { retardDeLaRegenerationNaturelle, retardDeRegeneration } from '../economie/gestion';
import { aideAuRenouvellement, reconstitutionApres } from '../etat/aides-et-cotisations';
import { estUnPin, type CauseDeChablis } from '../foret/chablis';
import type { UniteForestiere } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import { creerCertifications } from './certifications-des-forets';
import { coutDeRenouvellement, coutDuDegagement, partNaturelle } from './coupes';
import type { Monde } from './monde';
import type { Proprietaire } from './unites-du-monde';
import { annoncer, EXTERIEUR, payerPlusTard, uniformePour } from './ordres';
import type { DossierDAide } from './proprietes';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier
const DELAI_DE_L_AIDE_ANS = 3; // constante : D-0164 K2, des travaux finis en 3 ans

export function creerRenouvellement(monde: () => Monde, p: Parametres) {
  const aide = { tauxAide: lireNombre(p, 'taux_aide_renouvellement'), bonusCertification: lireNombre(p, 'bonus_certification'), delaiAnnees: DELAI_DE_L_AIDE_ANS };
  const certifications = creerCertifications(monde, p);
  const retardAns = lireNombre(p, 'retard_sans_degagement_ans');
  const retardNaturelAns = lireNombre(p, 'retard_regeneration_naturelle_ans');

  const degageLuiMeme = ({ archetype }: Proprietaire): boolean => archetype !== 'joueur' && payeLeDegagement(archetype);

  // Le propriétaire paie sa plantation quand il a touché le prix de la coupe ; après un
  // sinistre, dans le même délai.
  function delaiDePaiementJours(): number {
    const { nombre, intervalle_mois: intervalleMois } = lireTable(p, 'echeances_paiement_sur_pied');
    return Math.round((nombre * intervalleMois * JOURS_PAR_AN) / MOIS_PAR_AN);
  }

  // D-0217 C5, D-0289 P8 : après un feu, le pin se ressème souvent seul. Le tirage est le même toute la journée.
  const pinRessemeSeul = (cause: 'coupe_finale' | CauseDeChablis, rang: number, { essences }: UniteForestiere, contexte: ContexteDePas): boolean =>
    cause === 'feu' && essences.some(({ essence }) => estUnPin(essence)) && uniformePour(contexte, `ressemis:${rang}`) < lireNombre(p, 'probabilite_regeneration_apres_feu');

  function ouvrirUnDossier(dossier: DossierDAide, contexte: ContexteDePas): void {
    contexte.ordonner('forets', { type: 'ouvrir_un_dossier_d_aide', dossier });
    annoncer(contexte, { unite: dossier.unite, nom: 'aide_a_demander', montant: dossier.montant });
  }

  return {
    // Le jour où les jeunes arbres se mettront à pousser ; absent quand ils n'ont pas de retard.
    // Les deux retards s'ajoutent : des plants apparus plus tard sont étouffés aussi.
    reprise(proprietaire: Proprietaire, unite: UniteForestiere, jour: number, pinRessemeSeul = false): { repriseLe?: number } {
      // Un taillis repart de ses souches.
      if (unite.peuplement.traitement === 'taillis') return {};
      const retard = retardDeRegeneration(degageLuiMeme(proprietaire), retardAns) + retardDeLaRegenerationNaturelle(partNaturelle(unite, monde(), pinRessemeSeul), retardNaturelAns);
      return retard === 0 ? {} : { repriseLe: jour + Math.round(retard * JOURS_PAR_AN) };
    },

    pinRessemeSeul,

    // `unite` : la forêt avant la coupe ou le sinistre.
    replanter(cause: 'coupe_finale' | CauseDeChablis, proprietaire: Proprietaire, rang: number, unite: UniteForestiere, contexte: ContexteDePas): void {
      const dansJours = delaiDePaiementJours();
      const { id } = proprietaire;
      const plantation = coutDeRenouvellement(pinRessemeSeul(cause, rang, unite, contexte) ? { ...unite, essences: unite.essences.filter(({ essence }) => !estUnPin(essence)) } : unite, monde());
      payerPlusTard(contexte, dansJours, { de: id, vers: EXTERIEUR, montant: plantation, motif: { poste: 'replantation', unite: rang } });
      // Une forêt qui se ressème seule ne coûte rien à replanter : il n'y a rien à aider.
      if (plantation > 0 && reconstitutionApres(cause).dossierDAideOuvert) {
        const montant = aideAuRenouvellement(plantation, certifications.estCertifiee(rang, proprietaire, contexte), dansJours / JOURS_PAR_AN, aide);
        // Un bot dépose toujours son dossier ; le joueur a le sien à déposer.
        if (id === monde().joueur) ouvrirUnDossier({ unite: rang, montant, travauxFinisLe: contexte.jourDeJeu + dansJours, jusquAu: contexte.jourDeJeu + DELAI_DE_L_AIDE_ANS * JOURS_PAR_AN }, contexte);
        else payerPlusTard(contexte, dansJours, { de: EXTERIEUR, vers: id, montant, motif: { poste: 'aide_a_la_replantation', unite: rang } });
      }
      const degagement = coutDuDegagement(unite, monde());
      if (degageLuiMeme(proprietaire)) payerPlusTard(contexte, dansJours, { de: id, vers: EXTERIEUR, montant: degagement, motif: { poste: 'degagement', unite: rang } });
      if (id !== monde().joueur || degagement === 0) return;
      contexte.ordonner('forets', { type: 'demander_le_degagement', degagement: { unite: rang, cout: degagement, jusquAu: contexte.jourDeJeu + dansJours } });
      annoncer(contexte, { unite: rang, nom: 'degagement_a_decider', montant: degagement });
    },
  };
}
