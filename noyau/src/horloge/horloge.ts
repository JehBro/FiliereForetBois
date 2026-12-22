// Horloge réelle d'une partie : quelle date de jeu correspond à un instant réel.
//
// D-0051 : le serveur fait seul foi ; il fournit l'instant réel, l'horloge ne
// lit jamais l'heure elle-même.
// D-0147, D-0148 : le joueur règle une vitesse quand il est connecté et une
// vitesse d'absence, bornées par vitesse_min_absence et vitesse_max.
// D-0149 : la pause (vitesse 0) est permise.
// D-0150 : un changement de vitesse ne fait sauter aucune date ; la partie
// garde ensuite un calendrier décalé du calendrier commun.
// U-0125 : l'absence est constatée à la requête suivante et datée a posteriori.
//
// ARCHITECTURE §5.1 : date de jeu = date au dernier changement
//   + (instant réel - instant du dernier changement) × vitesse courante.

import { lireNombre, type Parametres } from '../parametres/lecture';
import { jourCommunFractionnaire, joursDeJeuPendant } from '../temps/calendrier-commun';

const MILLISECONDES_PAR_MINUTE = 60_000; // constante : unité de temps

export type Vitesse = number;

// Une commande de changement de vitesse, à inscrire au journal (D-0138, U-0125).
export interface CommandeDeVitesse {
  type: 'changement_de_vitesse';
  instantReelMs: number;
  jourDeJeu: number;
  ancienneVitesse: Vitesse;
  nouvelleVitesse: Vitesse;
  motif: 'joueur' | 'absence' | 'retour';
}

// État de l'horloge : données simples, sérialisables en JSON.
export interface Horloge {
  // Point de départ du calcul : un instant réel et la date de jeu exacte
  // (avec sa fraction de jour) à cet instant.
  instantDeReferenceMs: number;
  jourDeReference: number;
  vitesseCourante: Vitesse;
  vitesseConnecte: Vitesse;
  vitesseAbsence: Vitesse;
  // Point de départ du délai d'absence (U-0125).
  derniereRequeteMs: number;
}

interface ResultatHorloge {
  horloge: Horloge;
  commandes: CommandeDeVitesse[];
}

function verifierInstant(instantMs: number): void {
  if (!Number.isSafeInteger(instantMs)) {
    throw new RangeError(`instant réel refusé : ${instantMs}`);
  }
}

// Le cœur du calcul : un instant réel, la date de jeu exacte à cet instant, la vitesse.
export interface Ancrage {
  instantDeReferenceMs: number;
  jourDeReference: number;
  vitesseCourante: Vitesse;
}

// Date de jeu exacte, fraction de jour comprise.
export function jourExact(horloge: Ancrage, instantMs: number): number {
  const ecouleMs = instantMs - horloge.instantDeReferenceMs;
  if (ecouleMs < 0) {
    throw new RangeError(`instant réel antérieur au dernier changement de l'horloge : ${instantMs}`);
  }
  return horloge.jourDeReference + joursDeJeuPendant(ecouleMs, horloge.vitesseCourante);
}

// Nouvelle vitesse à partir d'un instant : on repart de la date atteinte,
// donc aucune date ne saute (D-0150).
export function changerDeVitesse<A extends Ancrage>(horloge: A, instantMs: number, nouvelleVitesse: Vitesse): A {
  return {
    ...horloge,
    instantDeReferenceMs: instantMs,
    jourDeReference: jourExact(horloge, instantMs),
    vitesseCourante: nouvelleVitesse,
  };
}

function commande(
  horloge: Horloge,
  instantMs: number,
  nouvelleVitesse: Vitesse,
  motif: CommandeDeVitesse['motif'],
): CommandeDeVitesse {
  return {
    type: 'changement_de_vitesse',
    instantReelMs: instantMs,
    jourDeJeu: dateCible(horloge, instantMs),
    ancienneVitesse: horloge.vitesseCourante,
    nouvelleVitesse,
    motif,
  };
}

// La partie démarre à la date commune du moment, à la vitesse par défaut
// (D-0125) : jour et mois communs, numéro d'année propre à la partie.
// La création compte comme une requête du joueur.
export function creerHorloge(instantCreationMs: number, parametres: Parametres): Horloge {
  verifierInstant(instantCreationMs);
  const vitesseParDefaut = lireNombre(parametres, 'annees_de_jeu_par_jour_reel');
  return {
    instantDeReferenceMs: instantCreationMs,
    jourDeReference: jourCommunFractionnaire(instantCreationMs, parametres),
    vitesseCourante: vitesseParDefaut,
    vitesseConnecte: vitesseParDefaut,
    vitesseAbsence: vitesseParDefaut,
    derniereRequeteMs: instantCreationMs,
  };
}

// Date de jeu atteinte : seuls les jours complets comptent.
// Le serveur appelle noterRequete avant, pour tenir compte d'une absence.
export function dateCible(horloge: Horloge, maintenantServeurMs: number): number {
  verifierInstant(maintenantServeurMs);
  return Math.floor(jourExact(horloge, maintenantServeurMs));
}

export function verifierVitesse(nom: string, vitesse: Vitesse, minimum: number, maximum: number): void {
  if (!Number.isFinite(vitesse) || vitesse < minimum || vitesse > maximum) {
    throw new RangeError(`${nom} refusée : ${vitesse} (attendue entre ${minimum} et ${maximum})`);
  }
}

// D-0148 : vitesse connectée dans [0, vitesse_max] (0 = pause, D-0149),
// vitesse d'absence dans [vitesse_min_absence, vitesse_max].
// Le joueur est connecté quand il règle : la vitesse connectée s'applique tout de suite.
export function reglerVitesses(
  horloge: Horloge,
  maintenantServeurMs: number,
  reglage: { vitesseConnecte: Vitesse; vitesseAbsence: Vitesse },
  parametres: Parametres,
): ResultatHorloge {
  verifierInstant(maintenantServeurMs);
  const vitesseMax = lireNombre(parametres, 'vitesse_max');
  const vitesseMinAbsence = lireNombre(parametres, 'vitesse_min_absence');
  verifierVitesse('vitesse connectée', reglage.vitesseConnecte, 0, vitesseMax);
  verifierVitesse('vitesse d\'absence', reglage.vitesseAbsence, vitesseMinAbsence, vitesseMax);

  const changement = commande(horloge, maintenantServeurMs, reglage.vitesseConnecte, 'joueur');
  const nouvelle: Horloge = {
    ...changerDeVitesse(horloge, maintenantServeurMs, reglage.vitesseConnecte),
    vitesseConnecte: reglage.vitesseConnecte,
    vitesseAbsence: reglage.vitesseAbsence,
    derniereRequeteMs: maintenantServeurMs,
  };
  return { horloge: nouvelle, commandes: [changement] };
}

// U-0125 : si la requête précédente date de plus de delai_absence, le joueur
// était absent. Le passage à la vitesse d'absence est daté « dernière requête
// + delai_absence », puis la vitesse connectée reprend maintenant. Les deux
// changements sont des commandes du journal (D-0138).
export function noterRequete(
  horloge: Horloge,
  maintenantServeurMs: number,
  parametres: Parametres,
): ResultatHorloge {
  verifierInstant(maintenantServeurMs);
  const delaiAbsenceMs = lireNombre(parametres, 'delai_absence') * MILLISECONDES_PAR_MINUTE;
  const debutAbsenceMs = horloge.derniereRequeteMs + delaiAbsenceMs;

  if (maintenantServeurMs <= debutAbsenceMs) {
    return { horloge: { ...horloge, derniereRequeteMs: maintenantServeurMs }, commandes: [] };
  }

  const passageEnAbsence = commande(horloge, debutAbsenceMs, horloge.vitesseAbsence, 'absence');
  const pendantAbsence = changerDeVitesse(horloge, debutAbsenceMs, horloge.vitesseAbsence);
  const retour = commande(pendantAbsence, maintenantServeurMs, horloge.vitesseConnecte, 'retour');
  const apresRetour = changerDeVitesse(pendantAbsence, maintenantServeurMs, horloge.vitesseConnecte);
  return {
    horloge: { ...apresRetour, derniereRequeteMs: maintenantServeurMs },
    commandes: [passageEnAbsence, retour],
  };
}
