// La vitesse du temps, en jeu et pendant l'absence (U-0125, D-0147 à D-0149), sans dessin.

export interface VitessesDuTemps {
  // En années de jeu par jour réel ; zéro, c'est la pause.
  connecte: number;
  absence: number;
  minimumAbsence: number;
  maximum: number;
}

// Choix d'affichage : les bornes viennent du serveur.
const PAS_PROPOSES = [0, 0.25, 0.5, 1, 2, 5, 10];
const MOIS_PAR_AN = 12;
const MINUTES_PAR_JOUR = 1440;
const JOURS_PAR_AN = 365;

export function vitessesProposees(actuelle: number, minimum: number, maximum: number): number[] {
  const permises = PAS_PROPOSES.filter((v) => v >= minimum && v <= maximum);
  return [...new Set([...permises, actuelle])].sort((a, b) => a - b);
}

export function vitesseEnClair(vitesse: number): string {
  if (vitesse === 0) return 'En pause';
  if (vitesse < 1) return `${(vitesse * MOIS_PAR_AN).toLocaleString('fr-FR')} mois par jour réel`;
  return `${vitesse.toLocaleString('fr-FR')} ${vitesse < 2 ? 'an' : 'ans'} par jour réel`;
}

export function phraseDuTemps(vitesse: number): string {
  if (vitesse === 0) return 'Le temps est arrêté. Vos demandes attendront que vous le relanciez.';
  const minutes = MINUTES_PAR_JOUR / JOURS_PAR_AN / vitesse;
  const duree = minutes < 1 ? `${Math.round(minutes * 60)} secondes` : `${Math.round(minutes)} minutes`;
  return `Un jour de jeu dure environ ${duree}.`;
}

export function phraseDeLAbsence(vitesse: number): string {
  if (vitesse === 0) return 'Rien ne bouge tant que vous n’êtes pas revenu : aucune perte, mais aucune vente non plus.';
  return 'Le bassin continue sans vous à cette vitesse, et vos consignes décident à votre place.';
}
