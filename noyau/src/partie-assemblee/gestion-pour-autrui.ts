// Gérer la forêt d'un autre (U-0110, D-0048, D-0226, D-0353 P4).
//
// Un petit propriétaire propose de confier toute sa forêt. Le joueur qui l'accepte y décide des
// coupes et touche une part des ventes ; la forêt, son bois et ses travaux restent au propriétaire.

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { depassementDuJoueur } from '../economie/gestion';
import { versM3, versM3ParHa } from '../foret/grandeurs';
import { volumeSurPied } from '../foret/croissance';
import type { EtatDeLaForet, UniteForestiere } from '../foret/module-croissance';
import { creerProjection } from '../foret/projection';
import { publieUneOffreDeGestion, volumeMaxParAnEnGestionPourAutrui } from '../marche/forets';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { estPremierJourDeLAnnee } from '../temps/calendrier';
import { boisDeLaCoupe, volumeTotal, type Coupe } from './coupes';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde } from './monde';
import { uniformePour } from './ordres';
import { proprietesActuelles, type EtatDesForets, type Nouvelle } from './proprietes';

export interface OffreDeGestion {
  proprietaire: string;
  depuis: number;
  volumeMaxParAnM3: number;
}

export interface ContratDeGestion {
  proprietaire: string;
  debutLe: number;
  // null : personne n'a donné son préavis.
  finLe: number | null;
  volumeMaxParAnM3: number;
  // Vendu depuis le 1er janvier ; rien ne se reporte d'une année sur l'autre (D-0226 G3).
  venduCetteAnneeM3: number;
}

export interface EtatDeLaGestion {
  offres: OffreDeGestion[];
  contrats: ContratDeGestion[];
}

const M2_PAR_HA = 10_000; // constante : unité de surface
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier

type ForetsEtGestion = Pick<EtatDesForets, 'acquises' | 'gestion'>;

const proprietaireDe = (monde: Monde, forets: ForetsEtGestion, unite: number): string => proprietesActuelles(monde, forets).de(unite).id;

export const offreDeGestionSur = (monde: Monde, forets: ForetsEtGestion, unite: number): OffreDeGestion | null =>
  forets.gestion.offres.find((o) => o.proprietaire === proprietaireDe(monde, forets, unite)) ?? null;

// Une forêt vendue sort du contrat : il suit le propriétaire, pas la parcelle.
export const contratDeGestionSur = (monde: Monde, forets: ForetsEtGestion, unite: number): ContratDeGestion | null =>
  forets.gestion.contrats.find((c) => c.proprietaire === proprietaireDe(monde, forets, unite)) ?? null;

// Le joueur vend cette coupe : la sienne, ou celle d'une forêt qu'il gère.
export const leJoueurVend = ({ joueur }: Monde, { gestion }: Pick<EtatDesForets, 'gestion'>, { vendeur }: { vendeur: string }): boolean =>
  vendeur === joueur || estConfiee({ gestion }, vendeur);

export const estConfiee = ({ gestion }: Pick<EtatDesForets, 'gestion'>, proprietaire: string): boolean => gestion.contrats.some((c) => c.proprietaire === proprietaire);

export function creerGestionPourAutrui(monde: () => Monde, p: Parametres) {
  const projection = creerProjection(p);
  const taux = tauxEnDixMilliemes(lireNombre(p, 'taux_remuneration_gestion'));
  const preavisJours = Math.round((lireNombre(p, 'preavis_resiliation_mois') * JOURS_PAR_AN) / MOIS_PAR_AN);

  // Ce que la forêt gagnera en un an si personne n'y coupe.
  function accroissementAnnuelM3(unites: number[], foret: EtatDeLaForet): number {
    return unites.reduce((somme, rang) => {
      const { id, type, peuplement, surfaceM2 }: UniteForestiere = foret.unites[rang];
      const age = peuplement.traitement === 'irregulier' ? undefined : peuplement.ageJours / JOURS_PAR_AN;
      const [avant, apres] = projection.projeter({ parcelles: [{ id, type, age, volumeM3ParHa: versM3ParHa(volumeSurPied(peuplement)) }] }, id, 1, { eclaircie: 'aucune' });
      return somme + (Math.max(0, apres - avant) * surfaceM2) / M2_PAR_HA;
    }, 0);
  }

  // Le registre ne dit pas combien de temps une offre attend : elle tient jusqu'au tirage suivant (R-75).
  function offresDeLAnnee(etat: EtatDesForets, contexte: ContexteDePas): OffreDeGestion[] {
    const chance = lireNombre(p, 'proba_offre_gestion');
    return proprietesActuelles(monde(), etat).proprietaires.flatMap(({ id, archetype, unites }): OffreDeGestion[] => {
      if (archetype === 'joueur' || archetype === 'publique' || unites.length === 0) return [];
      if (!publieUneOffreDeGestion(archetype, estConfiee(etat, id), uniformePour(contexte, `gestion:${id}`), chance)) return [];
      const volumeMaxParAnM3 = volumeMaxParAnEnGestionPourAutrui(accroissementAnnuelM3(unites, contexte.lire<EtatDeLaForet>('croissance')));
      return [{ proprietaire: id, depuis: contexte.jourDeJeu, volumeMaxParAnM3 }];
    });
  }

  function enVenteM3(contrat: ContratDeGestion, { lire }: Pick<ContexteDePas, 'lire'>): number {
    return lire<EtatDuMarche>('marche').lots.filter((l) => l.vendeur === contrat.proprietaire && l.revente === undefined).reduce((s, l) => s + versM3(l.volumeAnnonce), 0);
  }

  // D-0226 G3 : le joueur peut dépasser, une fois averti. Ce qui est déjà en vente compte.
  function depasserait(contrat: ContratDeGestion, volumeM3: number, contexte: Pick<ContexteDePas, 'lire'>): boolean {
    return depassementDuJoueur(contrat.volumeMaxParAnM3, contrat.venduCetteAnneeM3 + enVenteM3(contrat, contexte), volumeM3) !== null;
  }

  // null : il a tout vendu depuis.
  const premiereUnite = (etat: EtatDesForets, proprietaire: string): number | null => proprietesActuelles(monde(), etat).proprietaires.find((pr) => pr.id === proprietaire)?.unites[0] ?? null;

  function terminer(etat: EtatDesForets, contrat: ContratDeGestion): EtatDesForets {
    return { ...etat, gestion: { ...etat.gestion, contrats: etat.gestion.contrats.filter((c) => c !== contrat) } };
  }

  return {
    enVenteM3,
    depasserait,

    volumeDeLaCoupeM3: (coupe: Coupe, unite: UniteForestiere): number => versM3(volumeTotal(boisDeLaCoupe(coupe, unite, monde()))),

    // D-0226 G2 : à chaque versement de l'acheteur.
    commission: (versement: Centimes): Centimes => appliquerTaux(versement, taux),

    // Chaque matin : les préavis échus, puis le 1er janvier de nouvelles offres et un volume remis à zéro.
    renouveler(etat: EtatDesForets, contexte: ContexteDePas): { etat: EtatDesForets; nouvelles: Nouvelle[] } {
      const { jourDeJeu: jour } = contexte;
      const finis = etat.gestion.contrats.filter((c) => (c.finLe !== null && c.finLe <= jour) || premiereUnite(etat, c.proprietaire) === null);
      const nouvelles = finis.map((c): Nouvelle => ({ jour, unite: premiereUnite(etat, c.proprietaire), nom: 'gestion_terminee' }));
      const suivant = finis.reduce(terminer, etat);
      if (!estPremierJourDeLAnnee(jour)) return { etat: suivant, nouvelles };
      const contrats = suivant.gestion.contrats.map((c) => ({ ...c, venduCetteAnneeM3: 0 }));
      return { etat: { ...suivant, gestion: { offres: offresDeLAnnee(suivant, contexte), contrats } }, nouvelles };
    },

    accepter(etat: EtatDesForets, { proprietaire, volumeMaxParAnM3 }: OffreDeGestion, jour: number): EtatDesForets {
      const contrat: ContratDeGestion = { proprietaire, debutLe: jour, finLe: null, volumeMaxParAnM3, venduCetteAnneeM3: 0 };
      return { ...etat, gestion: { offres: etat.gestion.offres.filter((o) => o.proprietaire !== proprietaire), contrats: [...etat.gestion.contrats, contrat] } };
    },

    donnerSonPreavis(etat: EtatDesForets, contrat: ContratDeGestion, jour: number): EtatDesForets {
      const contrats = etat.gestion.contrats.map((c) => (c === contrat ? { ...c, finLe: jour + preavisJours } : c));
      return { ...etat, gestion: { ...etat.gestion, contrats } };
    },

    // D-0226 G3 : au-delà du volume de l'année, le propriétaire rompt sans préavis. Cette vente-là, déjà
    // signée, paie encore le joueur (G4).
    compterLaVente(etat: EtatDesForets, unite: number, volumeM3: number): { etat: EtatDesForets; rompu: boolean } {
      const contrat = contratDeGestionSur(monde(), etat, unite);
      if (contrat === null) return { etat, rompu: false };
      if (depassementDuJoueur(contrat.volumeMaxParAnM3, contrat.venduCetteAnneeM3, volumeM3) !== null) return { etat: terminer(etat, contrat), rompu: true };
      const contrats = etat.gestion.contrats.map((c) => (c === contrat ? { ...c, venduCetteAnneeM3: c.venduCetteAnneeM3 + volumeM3 } : c));
      return { etat: { ...etat, gestion: { ...etat.gestion, contrats } }, rompu: false };
    },
  };
}
