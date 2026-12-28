// Les achats d'une scierie du joueur quand il a réglé sa consigne C2 (D-0037, U-0029) : un
// volume par semaine et un prix maximal, bois par bois. Sans réglage, la scierie achète comme
// le ferait un bot (D-0160 S7 : l'automatique est le réglage par défaut).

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

export interface LigneDAchat {
  essence: string;
  classe: string;
  volumeM3ParSemaine: number;
  prixMaximalCentimesM3: Centimes;
}

export const cleDuBois = ({ essence, classe }: Pick<LigneDAchat, 'essence' | 'classe'>): string => `${essence}|${classe}`;

// null : le joueur laisse sa scierie acheter seule.
export function lignesDAchat(lire: LireModule, monde: Monde, scierie: Scierie, p: Parametres): LigneDAchat[] | null {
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
  const industrieM3 = lot.composants.reduce((s, c) => s + versM3(c.volume) * Math.max(0, monde.essences[c.essence].prixIndustrieM3 - lot.exploitationM3), 0) / totalM3;
  return Math.round((valeurVoulue + Math.max(0, totalM3 - vouluM3) * industrieM3) / totalM3);
}
