// Le bois en attente d'un acheteur ou d'un camion ne part pas d'un coup (D-0392 P3) : ce qui en part d'ordinaire
// en un mois se mesure sur les mois passés de la partie, et sert aux prévisions.

import { versM3, type Volume } from '../foret/grandeurs';

export interface MoisDAttente {
  enAttenteAuDebutM3: number;
  partiDansLeMoisM3: number;
  // Ce qui a cessé d'attendre sans être vendu.
  retireDansLeMoisM3?: number;
}

export interface SuiviDeLAttente {
  // Les mois finis, du plus ancien au plus récent.
  passes: MoisDAttente[];
  // Ce qui attendait le premier jour du mois en cours.
  lots: number[];
  volume: Volume;
}

export const MOIS_REGARDES = 6; // constante : D-0392, précision

// Rapport des sommes, moins sensible aux petits mois. Sans aucun mois passé, tout le bois compte.
export const partQuiPartEnUnMois = (passes: MoisDAttente[]): number => partDeLAttente(passes, (m) => m.partiDansLeMoisM3) ?? 1;

// D-0398 P1 : sans aucun mois passé, 1 comme pour ce qui part ; tout est alors déjà parti.
export const partRetireeEnUnMois = (passes: MoisDAttente[]): number => partDeLAttente(passes, (m) => m.retireDansLeMoisM3 ?? 0) ?? 1;

function partDeLAttente(passes: MoisDAttente[], volumeM3: (mois: MoisDAttente) => number): number | null {
  const derniers = passes.slice(-MOIS_REGARDES);
  const enAttente = derniers.reduce((s, m) => s + m.enAttenteAuDebutM3, 0);
  return enAttente === 0 ? null : derniers.reduce((s, m) => s + volumeM3(m), 0) / enAttente;
}

// Le premier jour du mois : le mois d'avant se ferme, sur le seul bois qui attendait à son début.
// `vendus` : à donner quand un bois peut aussi cesser d'attendre sans être vendu ; lui seul compte alors comme parti.
export function commencerLeMois(precedent: SuiviDeLAttente | undefined, enAttente: { id: number; volume: Volume }[], vendus?: { id: number; volume: Volume }[]): SuiviDeLAttente {
  const total = (lots: { volume: Volume }[]) => lots.reduce((s, l) => s + l.volume, 0);
  const suivant = { lots: enAttente.map((l) => l.id), volume: total(enAttente) };
  if (precedent === undefined) return { passes: [], ...suivant };
  const attendaient = new Set(precedent.lots);
  const quiAttendaient = (lots: { id: number; volume: Volume }[]) => total(lots.filter((l) => attendaient.has(l.id)));
  const sorti = Math.max(0, precedent.volume - quiAttendaient(enAttente));
  const parti = vendus === undefined ? sorti : quiAttendaient(vendus);
  const fini = { enAttenteAuDebutM3: versM3(precedent.volume), partiDansLeMoisM3: versM3(parti), ...(vendus === undefined ? {} : { retireDansLeMoisM3: versM3(Math.max(0, sorti - parti)) }) };
  return { passes: [...precedent.passes, fini].slice(-MOIS_REGARDES), ...suivant };
}

// Quand part un bois qui commence à attendre ce mois-là : la même part du reste chaque mois.
// `partDuMoisEnCours` : ce qui reste du mois en cours, en part. `partRetiree` n'attend plus, et ne part pas.
export function departsParMois(entreeAuRang: number, nombreDeMois: number, partParMois: number, partDuMoisEnCours: number, partRetiree = 0): { rang: number; part: number }[] {
  let reste = 1;
  return Array.from({ length: nombreDeMois - entreeAuRang }, (_, i) => {
    const rang = entreeAuRang + i;
    const duree = rang === 0 && partParMois < 1 ? partDuMoisEnCours : 1;
    const part = reste * partParMois * duree;
    // Rien n'attend en dessous de zéro : le premier mois, tout part et les deux parts valent 1.
    reste = Math.max(0, reste - part - reste * partRetiree * duree);
    return { rang, part };
  }).filter(({ part }) => part > 0);
}
