// Partie : sauvegarde par photos de l'état et journal des commandes,
// restauration, passage à une nouvelle version des règles.
//
// D-0138 : photos régulières de l'état (tous les intervalle_photo jours de
// jeu) et journal de toutes les commandes ; on retrouve n'importe quelle date
// en rechargeant la photo précédente et en rejouant les commandes.
// D-0119 : l'état est aussi sauvegardé à la date atteinte, à la fin de chaque tranche.
// D-0140 : une nouvelle version s'applique à partir de la date du jour, sans
// recalcul du passé.

import { lireEntier, type Parametres } from '../parametres/lecture';
import {
  avancer,
  empreinte,
  type CommandeDatee,
  type EtatPartie,
  type ModuleDuNoyau,
} from '../ordonnanceur/ordonnanceur';

export interface Photo {
  jourDeJeu: number;
  etat: EtatPartie;
  empreinte: string;
  versionParametres: string;
  versionRegles: string;
}

export interface Sauvegarde {
  photos: Photo[];
  journalDesCommandes: CommandeDatee[];
}

export interface NouvelleVersion {
  versionRegles: string;
  parametres: Parametres;
  modules: ModuleDuNoyau[];
  // Conversion de l'état si sa forme change (facultative).
  migration?(etat: EtatPartie): EtatPartie;
}

function photographier(etat: EtatPartie, versionParametres: string, versionRegles: string): Photo {
  return { jourDeJeu: etat.jourCourant, etat, empreinte: empreinte(etat), versionParametres, versionRegles };
}

// Dernière photo prise au plus tard à cette date. À date égale, la plus
// récemment prise l'emporte : après un changement de version, c'est celle de
// la nouvelle version.
function photoDeDepart(sauvegarde: Sauvegarde, dateLimite: number): Photo {
  let retenue: Photo | undefined;
  for (const photo of sauvegarde.photos) {
    if (photo.jourDeJeu <= dateLimite && (retenue === undefined || photo.jourDeJeu >= retenue.jourDeJeu)) {
      retenue = photo;
    }
  }
  if (retenue === undefined) {
    throw new Error(`aucune photo au jour ${dateLimite} ou avant : la sauvegarde ne permet pas de revenir à cette date`);
  }
  return retenue;
}

function dernierePhoto(sauvegarde: Sauvegarde): Photo {
  return photoDeDepart(sauvegarde, Number.MAX_SAFE_INTEGER);
}

// Sauvegarde d'une nouvelle partie : une première photo de l'état de départ, journal vide.
export function nouvelleSauvegarde(etatDeDepart: EtatPartie, parametres: Parametres, versionRegles: string): Sauvegarde {
  return { photos: [photographier(etatDeDepart, parametres.version, versionRegles)], journalDesCommandes: [] };
}

// Jour atteint par la partie : celui de sa dernière photo (D-0119).
export function jourAtteint(sauvegarde: Sauvegarde): number {
  return dernierePhoto(sauvegarde).jourDeJeu;
}

// Prochain jour de photo régulière strictement après ce jour.
function prochainJourDePhoto(jour: number, intervallePhoto: number): number {
  return (Math.floor(jour / intervallePhoto) + 1) * intervallePhoto;
}

// Fait avancer la partie jusqu'à dateCible, avec une photo tous les
// intervalle_photo jours et une à la date atteinte.
export function jouer(
  modules: ModuleDuNoyau[],
  sauvegarde: Sauvegarde,
  nouvellesCommandes: CommandeDatee[],
  dateCible: number,
  parametres: Parametres,
): Sauvegarde {
  const intervallePhoto = lireEntier(parametres, 'intervalle_photo');
  if (intervallePhoto < 1) {
    throw new RangeError(`paramètre « intervalle_photo » : au moins un jour attendu, reçu ${intervallePhoto}`);
  }
  const depart = dernierePhoto(sauvegarde);
  // D-0228 S2 : une commande datée d'un jour déjà calculé est refusée ; elle n'entre
  // pas au journal et l'état n'en tient pas compte. Son motif se lit avec recevoir.
  const acceptees = nouvellesCommandes.filter((commande) => recevoir(sauvegarde, commande, false).acceptee);
  const journalDesCommandes = [...sauvegarde.journalDesCommandes, ...acceptees];
  const photos = [...sauvegarde.photos];
  let etat = depart.etat;
  while (etat.jourCourant < dateCible) {
    const etape = Math.min(prochainJourDePhoto(etat.jourCourant, intervallePhoto), dateCible);
    etat = avancer(modules, etat, journalDesCommandes, etape, parametres).etat;
    photos.push(photographier(etat, parametres.version, depart.versionRegles));
  }
  return { photos, journalDesCommandes };
}

// D-0228 S2 : une commande datée d'avant le dernier jour calculé ne pourrait plus
// s'appliquer sans recalculer le passé : elle est refusée avec son motif. Au rejeu d'un
// journal (mode test, recalcul d'un feedback), elle s'exécute à sa date d'origine.
export function recevoir(
  sauvegarde: Sauvegarde,
  commande: CommandeDatee,
  rejeu: boolean,
): { acceptee: true } | { acceptee: false; motif: string } {
  const dernierJourCalcule = jourAtteint(sauvegarde);
  if (!rejeu && commande.jourDeJeu < dernierJourCalcule) {
    return { acceptee: false, motif: `commande ${commande.id} datée du jour ${commande.jourDeJeu}, déjà calculé (partie au jour ${dernierJourCalcule})` };
  }
  return { acceptee: true };
}

// Recharge la dernière photo au plus tard à cette date et rejoue les commandes.
export function restaurer(
  modules: ModuleDuNoyau[],
  sauvegarde: Sauvegarde,
  dateCible: number,
  parametres: Parametres,
): EtatPartie {
  const depart = photoDeDepart(sauvegarde, dateCible);
  return avancer(modules, depart.etat, sauvegarde.journalDesCommandes, dateCible, parametres).etat;
}

// D-0140 : on amène la partie au jour du changement avec l'ancienne version
// (photo comprise), on migre l'état si sa forme change, puis on prend une
// photo avec la nouvelle version. Les photos antérieures ne sont pas touchées.
export function changerDeVersion(
  anciensModules: ModuleDuNoyau[],
  sauvegarde: Sauvegarde,
  jourDuChangement: number,
  ancienneVersionParametres: Parametres,
  nouvelleVersion: NouvelleVersion,
): Sauvegarde {
  if (dernierePhoto(sauvegarde).jourDeJeu > jourDuChangement) {
    throw new Error(`changement de version refusé au jour ${jourDuChangement} : la partie est déjà plus loin`);
  }
  const avecAncienneVersion = jouer(anciensModules, sauvegarde, [], jourDuChangement, ancienneVersionParametres);
  const etatAuChangement = dernierePhoto(avecAncienneVersion).etat;
  const etatMigre = nouvelleVersion.migration ? nouvelleVersion.migration(etatAuChangement) : etatAuChangement;
  const photoNouvelleVersion = photographier(
    etatMigre,
    nouvelleVersion.parametres.version,
    nouvelleVersion.versionRegles,
  );
  return {
    photos: [...avecAncienneVersion.photos, photoNouvelleVersion],
    journalDesCommandes: avecAncienneVersion.journalDesCommandes,
  };
}
