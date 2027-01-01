// Le bois en attente d'un acheteur ou d'un camion ne part pas d'un coup (D-0392 P3) : ce qui en part d'ordinaire
// en un mois se mesure sur les mois passés de la partie, et sert aux prévisions.

import { versM3, type Volume } from '../foret/grandeurs';

export interface MoisDAttente {
  enAttenteAuDebutM3: number;
  partiDansLeMoisM3: number;
}

export interface SuiviDeLAttente {
  // Les mois finis, du plus ancien au plus récent.
  passes: MoisDAttente[];
  // Ce qui attendait le premier jour du mois en cours.
  lots: number[];
  volume: Volume;
}

const MOIS_REGARDES = 6; // constante : D-0392, précision

// Rapport des sommes, moins sensible aux petits mois. Sans aucun mois passé, tout le bois compte.
export function partQuiPartEnUnMois(passes: MoisDAttente[]): number {
  const derniers = passes.slice(-MOIS_REGARDES);
  const enAttente = derniers.reduce((s, m) => s + m.enAttenteAuDebutM3, 0);
  return enAttente === 0 ? 1 : derniers.reduce((s, m) => s + m.partiDansLeMoisM3, 0) / enAttente;
}

// Le premier jour du mois : le mois d'avant se ferme, sur le seul bois qui attendait à son début.
export function commencerLeMois(precedent: SuiviDeLAttente | undefined, enAttente: { id: number; volume: Volume }[]): SuiviDeLAttente {
  const total = (lots: { volume: Volume }[]) => lots.reduce((s, l) => s + l.volume, 0);
  const suivant = { lots: enAttente.map((l) => l.id), volume: total(enAttente) };
  if (precedent === undefined) return { passes: [], ...suivant };
  const attendaient = new Set(precedent.lots);
  const parti = precedent.volume - total(enAttente.filter((l) => attendaient.has(l.id)));
  const fini = { enAttenteAuDebutM3: versM3(precedent.volume), partiDansLeMoisM3: versM3(Math.max(0, parti)) };
  return { passes: [...precedent.passes, fini].slice(-MOIS_REGARDES), ...suivant };
}

// Quand part un bois qui commence à attendre ce mois-là : la même part du reste chaque mois.
// `partDuMoisEnCours` : ce qui reste du mois en cours, en part.
export function departsParMois(entreeAuRang: number, nombreDeMois: number, partParMois: number, partDuMoisEnCours: number): { rang: number; part: number }[] {
  let reste = 1;
  return Array.from({ length: nombreDeMois - entreeAuRang }, (_, i) => {
    const rang = entreeAuRang + i;
    const part = reste * partParMois * (rang === 0 && partParMois < 1 ? partDuMoisEnCours : 1);
    reste -= part;
    return { rang, part };
  }).filter(({ part }) => part > 0);
}
