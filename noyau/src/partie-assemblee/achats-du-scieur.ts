// Les achats d'une scierie du joueur quand il a réglé sa consigne C2 (D-0037, U-0029) : un
// volume par semaine et un prix maximal, bois par bois. Sans réglage, la scierie achète comme
// le ferait un bot (D-0160 S7 : l'automatique est le réglage par défaut). Une semaine fixée par le joueur
// prend la place de la consigne (U-0147).

import type { Centimes } from '../argent/argent';
import { versM3 } from '../foret/grandeurs';
import { chablisAVendre } from '../foret/chablis';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { Parametres } from '../parametres';
import type { LireModule } from './commandes-de-foret';
import { consignesDeLaScierie, type EtatDesConsignes } from './consignes-du-joueur';
import { sciagesParClasse, volumeTotal } from './coupes';
import { MODULE_DE_LA_SCIERIE, type EtatDeLaScierieDuJoueur } from './exploitants';
import type { LotSurPied } from './marche-du-bois';
import type { Monde, Scierie } from './monde';
import { lignesDeLaSemaine, lundiDe } from './programme';
import type { EtatDesPlans } from './sciage';

export interface LigneDAchat {
  essence: string;
  classe: string;
  volumeM3ParSemaine: number;
  prixMaximalCentimesM3: Centimes;
}

export const cleDuBois = ({ essence, classe }: Pick<LigneDAchat, 'essence' | 'classe'>): string => `${essence}|${classe}`;
export const essenceDuBois = (cle: string): string => cle.split('|')[0];

// U-0147 : ce que le joueur a fixé pour la semaine de ce jour ; null : elle se joue en automatique.
export const achatsFixes = (lire: LireModule, { rang }: Scierie, jour: number, p: Parametres): LigneDAchat[] | null => lignesDeLaSemaine(lire<EtatDesPlans>('plans').achats?.[rang], lundiDe(jour, p));

// null : le joueur laisse sa scierie acheter seule.
export const lignesDAchat = (lire: LireModule, monde: Monde, scierie: Scierie, jour: number, p: Parametres): LigneDAchat[] | null => achatsFixes(lire, scierie, jour, p) ?? achatsDeLaConsigne(lire, monde, scierie, p);

export function achatsDeLaConsigne(lire: LireModule, monde: Monde, scierie: Scierie, p: Parametres): LigneDAchat[] | null {
  const c2 = consignesDeLaScierie(lire<EtatDesConsignes>('consignes'), monde.joueur, scierie, p).find((c) => c.code === 'C2')!;
  return c2.active ? (c2.parametres.lignes as LigneDAchat[]) : null;
}

export function boisDuLot(lot: LotSurPied, monde: Monde, lire: LireModule): Record<string, number> {
  const unite = lire<EtatDeLaForet>('croissance').unites[lot.unite];
  const parClasse = lot.chablis
    ? chablisAVendre(unite).flatMap(({ volumeParClasse, essences }) => sciagesParClasse(volumeParClasse.map((v) => Math.round(v * lot.partDeLaCoupe)), { ...unite, essences }, monde))
    : sciagesParClasse(lot.prelevement, unite, monde);
  const bois: Record<string, number> = {};
  for (const b of parClasse) bois[cleDuBois(b)] = (bois[cleDuBois(b)] ?? 0) + versM3(b.volume);
  return bois;
}

export const resteAAcheter = (lire: LireModule, { id }: Scierie): Record<string, number> => lire<EtatDeLaScierieDuJoueur>(MODULE_DE_LA_SCIERIE).resteAAcheterM3[id] ?? {};

// Le plus que la consigne permette de payer pour ce lot, par m³ ; 0 s'il ne contient rien de ce
// qu'il reste à acheter. Le bois non demandé compte au prix de l'industrie, exploitation déduite.
export function limiteDeLaConsigneM3(lot: LotSurPied, scierie: Scierie, lignes: LigneDAchat[], monde: Monde, lire: LireModule): Centimes {
  const resteAAcheterM3 = resteAAcheter(lire, scierie);
  const bois = boisDuLot(lot, monde, lire);
  const voulues = lignes.filter((l) => (resteAAcheterM3[cleDuBois(l)] ?? 0) > 0 && (bois[cleDuBois(l)] ?? 0) > 0);
  if (voulues.length === 0) return 0;
  const totalM3 = versM3(volumeTotal(lot.composants));
  const vouluM3 = voulues.reduce((s, l) => s + bois[cleDuBois(l)], 0);
  const valeurVoulue = voulues.reduce((s, l) => s + bois[cleDuBois(l)] * l.prixMaximalCentimesM3, 0);
  return Math.round((valeurVoulue + Math.max(0, totalM3 - vouluM3) * auPrixDeLIndustrieM3(lot, monde)) / totalM3);
}

// D-0407 P1 : quand le joueur fixe ses prix, tout ce que sa scierie ne scie pas compte au prix de l'industrie.
export const auPrixDeLIndustrieM3 = (lot: Pick<LotSurPied, 'composants' | 'exploitationM3'>, monde: Pick<Monde, 'essences'>): number =>
  lot.composants.reduce((s, c) => s + versM3(c.volume) * Math.max(0, monde.essences[c.essence].prixIndustrieM3 - lot.exploitationM3), 0) / versM3(volumeTotal(lot.composants));

// L'inverse : le prix maximal à écrire pour ses bois à scier, si elle peut payer `limiteM3` pour tout le lot.
export function prixDesBoisAScierM3(lot: LotSurPied, limiteM3: Centimes, boisM3: number, monde: Monde): number {
  const totalM3 = versM3(volumeTotal(lot.composants));
  return (limiteM3 * totalM3 - Math.max(0, totalM3 - boisM3) * auPrixDeLIndustrieM3(lot, monde)) / boisM3;
}

// Un lot que l'automatique pourrait acheter, et ce qu'il contient à scier.
export interface LotPropose {
  bois: Record<string, number>;
  prixM3: number;
}

// Mode assisté (D-0160 S7) : assez de ces lots pour `manqueM3`, les premiers d'abord, ramenés à ce volume.
// Chaque bois prend le prix moyen des lots où il se trouve.
export function proposerDesAchats(lots: LotPropose[], manqueM3: number): LigneDAchat[] {
  const retenus: LotPropose[] = [];
  let trouveM3 = 0;
  for (const lot of lots) {
    if (trouveM3 >= manqueM3) break;
    retenus.push(lot);
    trouveM3 += Object.values(lot.bois).reduce((s, m3) => s + m3, 0);
  }
  const part = trouveM3 === 0 ? 0 : Math.min(1, manqueM3 / trouveM3);
  const cles = [...new Set(retenus.flatMap((lot) => Object.keys(lot.bois)))].sort();
  return cles.flatMap((cle) => {
    const avec = retenus.filter((lot) => (lot.bois[cle] ?? 0) > 0);
    const m3 = avec.reduce((s, lot) => s + lot.bois[cle], 0);
    const volumeM3ParSemaine = Math.round(m3 * part);
    const prixMaximalCentimesM3 = Math.round(avec.reduce((s, lot) => s + lot.bois[cle] * lot.prixM3, 0) / m3);
    const [essence, classe] = cle.split('|');
    return volumeM3ParSemaine < 1 || prixMaximalCentimesM3 < 1 ? [] : [{ essence, classe, volumeM3ParSemaine, prixMaximalCentimesM3 }];
  });
}
