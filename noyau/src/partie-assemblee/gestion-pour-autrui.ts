// Les contrats de gestion (D-0048, D-0226, D-0353 P4, D-0361) : le joueur gère la forêt d'un autre
// (U-0110), ou confie la sienne (U-0111).
//
// Un petit propriétaire propose de confier toute sa forêt. Le joueur qui l'accepte y décide des
// coupes et touche une part des ventes ; la forêt, son bois et ses travaux restent au propriétaire. Quand le
// joueur confie les siennes, c'est l'inverse, dans la limite du volume qu'il fixe.

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { depassementDuJoueur } from '../economie/gestion';
import { versM3, versM3ParHa } from '../foret/grandeurs';
import { volumeSurPied } from '../foret/croissance';
import type { EtatDeLaForet, UniteForestiere } from '../foret/module-croissance';
import { creerProjection } from '../foret/projection';
import { gestionnaireBotAccepte, publieUneOffreDeGestion, volumeMaxDuContratDeGestion } from '../marche/forets';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { estPremierJourDeLAnnee } from '../temps/calendrier';
import { boisDeLaCoupe, volumeDeLaCoupePossible, volumeTotal, type Coupe } from './coupes';
import type { EtatDuMarche, LotSurPied } from './marche-du-bois';
import { sePeutCouper, type Monde } from './monde';
import { uniformePour } from './ordres';
import { proprietesActuelles, type EtatDesForets, type Nouvelle } from './proprietes';
import type { Proprietaire } from './unites-du-monde';

export interface OffreDeGestion {
  proprietaire: string;
  depuis: number;
  // Ce que la forêt pousse en un an.
  pousseParAnM3: number;
  // Pour tout le contrat, à couper quand le joueur veut (D-0361 P1).
  volumeMaxM3: number;
}

export interface ContratDeGestion {
  proprietaire: string;
  debutLe: number;
  // null : personne n'a donné son préavis.
  finLe: number | null;
  pousseParAnM3: number;
  volumeMaxM3: number;
  // Depuis le début du contrat.
  venduM3: number;
}

// Les forêts du joueur, toutes ensemble, confiées à un gestionnaire.
export interface GestionConfiee extends ContratDeGestion {
  // Part des ventes qui revient au gestionnaire.
  taux: number;
}

export interface EtatDeLaGestion {
  offres: OffreDeGestion[];
  contrats: ContratDeGestion[];
  confiee: GestionConfiee | null;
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
  const tauxOrdinaire = lireNombre(p, 'taux_remuneration_gestion');
  const dureeAns = lireNombre(p, 'duree_contrat_gestion_ans');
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

  // Une coupe entière tient dans le volume du contrat.
  const coupePossibleSous = (volumeMaxM3: number, unites: number[], foret: EtatDeLaForet): boolean =>
    unites.some((rang) => {
      const m3 = sePeutCouper(monde(), rang) ? versM3(volumeDeLaCoupePossible(foret.unites[rang], monde(), p)) : 0;
      return m3 > 0 && m3 <= volumeMaxM3;
    });

  // Une offre tient jusqu'au tirage suivant (D-0361 P2).
  function offresDeLAnnee(etat: EtatDesForets, contexte: ContexteDePas): OffreDeGestion[] {
    const chance = lireNombre(p, 'proba_offre_gestion');
    return proprietesActuelles(monde(), etat).proprietaires.flatMap(({ id, archetype, unites }): OffreDeGestion[] => {
      if (archetype === 'joueur' || archetype === 'publique' || unites.length === 0) return [];
      const publie = (coupePossible: boolean) => publieUneOffreDeGestion(archetype, estConfiee(etat, id), uniformePour(contexte, `gestion:${id}`), chance, coupePossible);
      // Projeter une forêt coûte cher : seulement pour ceux que le tirage a désignés.
      if (!publie(true)) return [];
      const foret = contexte.lire<EtatDeLaForet>('croissance');
      const pousseParAnM3 = accroissementAnnuelM3(unites, foret);
      const volumeMaxM3 = volumeMaxDuContratDeGestion(pousseParAnM3, dureeAns);
      return publie(coupePossibleSous(volumeMaxM3, unites, foret)) ? [{ proprietaire: id, depuis: contexte.jourDeJeu, pousseParAnM3, volumeMaxM3 }] : [];
    });
  }

  // Un gestionnaire bot connaît le volume vrai de ses coupes : il ne dépasse jamais (D-0226 G3).
  const volumeCompte = (l: LotSurPied) => (l.parLeGestionnaire ? volumeTotal(l.composants) : l.volumeAnnonce);

  // Chez lui, le joueur peut vendre aussi sans son gestionnaire.
  function enVenteM3(contrat: ContratDeGestion, { lire }: Pick<ContexteDePas, 'lire'>): number {
    const compte = (l: LotSurPied) => l.vendeur === contrat.proprietaire && l.revente === undefined && (l.vendeur !== monde().joueur || l.parLeGestionnaire === true);
    return lire<EtatDuMarche>('marche').lots.filter(compte).reduce((s, l) => s + versM3(volumeCompte(l)), 0);
  }

  // D-0226 G3 : le joueur peut dépasser, une fois averti. Ce qui est déjà en vente compte.
  function depasserait(contrat: ContratDeGestion, volumeM3: number, contexte: Pick<ContexteDePas, 'lire'>): boolean {
    return depassementDuJoueur(contrat.volumeMaxM3, contrat.venduM3 + enVenteM3(contrat, contexte), volumeM3) !== null;
  }

  // null : il a tout vendu depuis.
  const premiereUnite = (etat: EtatDesForets, proprietaire: string): number | null => proprietesActuelles(monde(), etat).proprietaires.find((pr) => pr.id === proprietaire)?.unites[0] ?? null;

  function terminer(etat: EtatDesForets, contrat: ContratDeGestion): EtatDesForets {
    return { ...etat, gestion: { ...etat.gestion, contrats: etat.gestion.contrats.filter((c) => c !== contrat) } };
  }

  // D-0226 G1 : au bout de sa durée, le contrat repart d'année en année ; chacune permet de couper sa pousse.
  function reconduire<C extends ContratDeGestion>(contrat: C, jour: number): C {
    const ans = (jour - contrat.debutLe) / JOURS_PAR_AN;
    return Number.isInteger(ans) && ans >= dureeAns ? { ...contrat, volumeMaxM3: contrat.volumeMaxM3 + contrat.pousseParAnM3 } : contrat;
  }

  return {
    enVenteM3,
    depasserait,

    volumeDeLaCoupeM3: (coupe: Coupe, unite: UniteForestiere): number => versM3(volumeTotal(boisDeLaCoupe(coupe, unite, monde()))),

    // D-0226 G2 : à chaque versement de l'acheteur.
    commission: (versement: Centimes, taux = tauxOrdinaire): Centimes => appliquerTaux(versement, tauxEnDixMilliemes(taux)),

    // D-0361 P4.
    trouveUnGestionnaire: (taux: number): boolean => gestionnaireBotAccepte(taux, tauxOrdinaire),

    // `volumeMaxM3` : pour toute la durée du contrat ; chaque année de plus en ajoute sa part.
    confier(etat: EtatDesForets, { volumeMaxM3, taux }: { volumeMaxM3: number; taux: number }, jour: number): EtatDesForets {
      const confiee: GestionConfiee = { proprietaire: monde().joueur, debutLe: jour, finLe: null, pousseParAnM3: volumeMaxM3 / dureeAns, volumeMaxM3, venduM3: 0, taux };
      return { ...etat, gestion: { ...etat.gestion, confiee } };
    },

    reprendre(etat: EtatDesForets, jour: number): EtatDesForets {
      return { ...etat, gestion: { ...etat.gestion, confiee: { ...etat.gestion.confiee!, finLe: jour + preavisJours } } };
    },

    compterLaVenteDuGestionnaire(etat: EtatDesForets, volumeM3: number): EtatDesForets {
      const { confiee } = etat.gestion;
      return confiee === null ? etat : { ...etat, gestion: { ...etat.gestion, confiee: { ...confiee, venduM3: confiee.venduM3 + volumeM3 } } };
    },

    // Chaque matin : les préavis échus, les contrats reconduits, puis le 1er janvier de nouvelles offres.
    renouveler(etat: EtatDesForets, contexte: ContexteDePas): { etat: EtatDesForets; nouvelles: Nouvelle[] } {
      const { jourDeJeu: jour } = contexte;
      const estFini = (c: ContratDeGestion) => (c.finLe !== null && c.finLe <= jour) || premiereUnite(etat, c.proprietaire) === null;
      const finis = etat.gestion.contrats.filter(estFini);
      const nouvelles = finis.map((c): Nouvelle => ({ jour, unite: premiereUnite(etat, c.proprietaire), nom: 'gestion_terminee' }));
      const { confiee: avant } = etat.gestion;
      if (avant !== null && estFini(avant)) nouvelles.push({ jour, unite: null, nom: 'gestion_reprise' });
      const confiee = avant === null || estFini(avant) ? null : reconduire(avant, jour);
      const reste = finis.reduce(terminer, etat);
      const contrats = reste.gestion.contrats.map((c) => reconduire(c, jour));
      const suivant = { ...reste, gestion: { ...reste.gestion, contrats, confiee } };
      return { etat: estPremierJourDeLAnnee(jour) ? { ...suivant, gestion: { ...suivant.gestion, offres: offresDeLAnnee(suivant, contexte) } } : suivant, nouvelles };
    },

    accepter(etat: EtatDesForets, { proprietaire, pousseParAnM3, volumeMaxM3 }: OffreDeGestion, jour: number): EtatDesForets {
      const contrat: ContratDeGestion = { proprietaire, debutLe: jour, finLe: null, pousseParAnM3, volumeMaxM3, venduM3: 0 };
      return { ...etat, gestion: { ...etat.gestion, offres: etat.gestion.offres.filter((o) => o.proprietaire !== proprietaire), contrats: [...etat.gestion.contrats, contrat] } };
    },

    donnerSonPreavis(etat: EtatDesForets, contrat: ContratDeGestion, jour: number): EtatDesForets {
      const contrats = etat.gestion.contrats.map((c) => (c === contrat ? { ...c, finLe: jour + preavisJours } : c));
      return { ...etat, gestion: { ...etat.gestion, contrats } };
    },

    // D-0226 G3 : au-delà du volume du contrat, le propriétaire rompt sans préavis. Cette vente-là, déjà
    // signée, paie encore le joueur (G4).
    compterLaVente(etat: EtatDesForets, unite: number, volumeM3: number): { etat: EtatDesForets; rompu: boolean } {
      const contrat = contratDeGestionSur(monde(), etat, unite);
      if (contrat === null) return { etat, rompu: false };
      if (depassementDuJoueur(contrat.volumeMaxM3, contrat.venduM3, volumeM3) !== null) return { etat: terminer(etat, contrat), rompu: true };
      const contrats = etat.gestion.contrats.map((c) => (c === contrat ? { ...c, venduM3: c.venduM3 + volumeM3 } : c));
      return { etat: { ...etat, gestion: { ...etat.gestion, contrats } }, rompu: false };
    },
  };
}

// U-0111, D-0361 P4 : le gestionnaire du joueur coupe comme le propriétaire privé du bassin dont la
// forêt a la surface la plus proche. null : le joueur s'en occupe lui-même.
export function gerantDuJoueur(monde: Monde, forets: ForetsEtGestion): Proprietaire | null {
  if (forets.gestion.confiee === null) return null;
  const joueur = proprietesActuelles(monde, forets).proprietaires.find((pr) => pr.id === monde.joueur)!;
  const prives = monde.proprietaires.filter((pr) => pr.archetype !== 'publique');
  if (prives.length === 0) return null;
  const ecart = (pr: Proprietaire) => Math.abs(pr.surfaceHa - joueur.surfaceHa);
  return { ...joueur, archetype: prives.reduce((plus, pr) => (ecart(pr) < ecart(plus) ? pr : plus)).archetype };
}
