// Adhésion des bots à la plateforme de données (D-0223, remplace I-0061 §14 ;
// D-0171 F3, F4, F6).

import { joursParAnnee } from '../temps/calendrier';
import { auCentime } from './moule';

export type SorteDImprevu = 'rupture_ou_arret' | 'surstock_degrade' | 'renfort_urgent' | 'achat_au_dessus_de_la_limite';

export interface Imprevu {
  sorte: SorteDImprevu;
  jour: number;
  cout: number;
}

export interface PlanVerse {
  acteur: number;
  zone: string;
  essence: string;
  mois: string;
  volumeM3: number;
  prixM3?: number;
}

export interface LigneDeVuePlateforme {
  zone: string;
  essence: string;
  mois: string;
  volumeM3: number;
}

const ANNEES_SOUS_LA_COTISATION_POUR_PARTIR = 2; // constante : D-0223 A3, deux ans de suite

// A1 : cout_imprevus, la somme des imprévus des 12 derniers mois.
export function coutImprevus(imprevus: Imprevu[], jour: number): number {
  const debut = jour - joursParAnnee();
  return imprevus.filter((i) => i.jour > debut && i.jour <= jour).reduce((total, i) => total + i.cout, 0);
}

// A2, F6 : la part du bassin couverte s'il adhère compte sa propre part.
export function partCouverteSiAdhere(volumeDesMembresM3: number, volumeDuBassinM3: number, volumeDuBotM3: number, dejaMembre: boolean): number {
  if (!(volumeDuBassinM3 > 0)) throw new RangeError(`volume du bassin refusé : ${volumeDuBassinM3}`);
  const couvert = dejaMembre ? volumeDesMembresM3 : volumeDesMembresM3 + volumeDuBotM3;
  return couvert / volumeDuBassinM3;
}

// A2 : gain attendu = coût des imprévus × part couverte.
export function gainAttendu(coutDesImprevus: number, partCouverte: number): number {
  return auCentime(coutDesImprevus * partCouverte);
}

// A3 : il adhère si le gain attendu dépasse la cotisation et si sa trésorerie le permet.
export function adhere(gain: number, cotisation: number, tresorerieLePermet: boolean): boolean {
  return tresorerieLePermet && gain > cotisation;
}

// A3 : il part si le gain mesuré reste sous la cotisation deux ans de suite.
export function quitte(gainsMesuresParAn: number[], cotisation: number): boolean {
  const dernieres = gainsMesuresParAn.slice(-ANNEES_SOUS_LA_COTISATION_POUR_PARTIR);
  return dernieres.length === ANNEES_SOUS_LA_COTISATION_POUR_PARTIR && dernieres.every((gain) => gain < cotisation);
}

// F4 (D-0171) : un membre voit les plans des membres additionnés par zone, essence
// et mois, sans noms ni prix ; un non-membre ne voit rien.
export function vueDuMembre(plans: PlanVerse[], membres: number[], demandeur: number): LigneDeVuePlateforme[] {
  if (!membres.includes(demandeur)) return [];
  const lignes = new Map<string, LigneDeVuePlateforme>();
  for (const plan of plans) {
    if (!membres.includes(plan.acteur)) continue;
    const cle = JSON.stringify([plan.zone, plan.essence, plan.mois]);
    const ligne = lignes.get(cle) ?? { zone: plan.zone, essence: plan.essence, mois: plan.mois, volumeM3: 0 };
    ligne.volumeM3 += plan.volumeM3;
    lignes.set(cle, ligne);
  }
  return [...lignes.values()];
}
