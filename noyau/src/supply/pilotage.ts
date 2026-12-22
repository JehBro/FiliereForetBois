// Pilotage de la supply à la main, à la maille de la semaine (D-0160, amendant D-0036).
//
// S1 : volume attendu du carnet. S2 : plan borné par la capacité. S3 : stocks par
// étage en jours de sciage couverts. S4 : annulation de camions selon le préavis,
// renforts bornés par la flotte libre avec surcoût d'urgence. S4 bis : les clients
// qui annulent souvent passent en dernier pour les renforts.

import type { Volume } from '../foret/grandeurs';
import type { Centimes } from '../argent/argent';

export interface Commande {
  client: number;
  volume: Volume;
  ferme: boolean;
}

export interface Etage {
  nom: string;
  volume: Volume;
}

export interface ReservationsDeCamions {
  client: number;
  camions: number;
  annulationsPassees: number;
}

export interface LigneDeFraisDAnnulation {
  preavisMinJours: number;
  fraisCentimes: Centimes;
}

export function volumeAttendu(carnet: Commande[], tauxConfirmation: number): Volume {
  if (tauxConfirmation < 0 || tauxConfirmation > 1) {
    throw new RangeError(`taux_confirmation hors de 0 à 1 : ${tauxConfirmation}`);
  }
  const fermes = carnet.filter((c) => c.ferme).reduce((total, c) => total + c.volume, 0);
  const previsionnelles = carnet.filter((c) => !c.ferme).reduce((total, c) => total + c.volume, 0);
  return fermes + Math.round(previsionnelles * tauxConfirmation);
}

export function planDeLaSemaine(volumeVoulu: Volume, capaciteSemaine: Volume): Volume {
  return Math.min(volumeVoulu, capaciteSemaine);
}

// Un plan nul (ligne arrêtée) ne consomme rien : chaque étage couvre alors une durée infinie.
export function joursCouverts(etages: Etage[], planDeLaSemaine: Volume, joursOuvresParSemaine: number): Record<string, number> {
  if (joursOuvresParSemaine <= 0) throw new RangeError(`jours ouvrés par semaine invalides : ${joursOuvresParSemaine}`);
  const resultat: Record<string, number> = {};
  for (const etage of etages) {
    resultat[etage.nom] =
      planDeLaSemaine > 0 ? (etage.volume * joursOuvresParSemaine) / planDeLaSemaine : Number.POSITIVE_INFINITY;
  }
  return resultat;
}

// La ligne qui s'applique est celle du plus long préavis minimal encore atteint.
export function fraisDAnnulation(preavisJours: number, grille: LigneDeFraisDAnnulation[]): Centimes {
  const applicables = grille.filter((ligne) => preavisJours >= ligne.preavisMinJours);
  if (applicables.length === 0) {
    throw new RangeError(`aucune ligne de la grille d'annulation pour un préavis de ${preavisJours} jours`);
  }
  const ligne = applicables.reduce((meilleure, l) => (l.preavisMinJours > meilleure.preavisMinJours ? l : meilleure));
  return ligne.fraisCentimes;
}

export function renfort(
  demandes: number,
  flotteLibre: number,
  coutCamion: Centimes,
  surcoutUrgence: number,
): { camions: number; coutCentimes: Centimes } {
  if (demandes < 0 || flotteLibre < 0 || surcoutUrgence < 0) throw new RangeError('renfort : valeurs négatives refusées');
  const camions = Math.min(demandes, flotteLibre);
  return { camions, coutCentimes: Math.round(camions * coutCamion * (1 + surcoutUrgence)) };
}

// D-0160 S4 bis : moins un client a annulé, plus tôt il est servi ; à égalité, le
// numéro de client départage pour que l'ordre soit le même partout (D-0136).
export function ordreDesRenforts(clients: ReservationsDeCamions[]): number[] {
  return [...clients]
    .sort((a, b) => a.annulationsPassees - b.annulationsPassees || a.client - b.client)
    .map((c) => c.client);
}
