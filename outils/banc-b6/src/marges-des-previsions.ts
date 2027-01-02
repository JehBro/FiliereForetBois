// D-0390 : mesure l'écart entre les prévisions affichées au joueur et ce qui arrive vraiment, sur les bassins
// du jeu et avec les bots seuls. Une ligne JSON par prévision, à lire avec resumer-les-marges.ts :
//   npm run mesurer-les-previsions -- <bassin.json.gz> <graine> <années> > resultats/marges-<bassin>-<graine>.jsonl

import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { versM3 } from '../../../noyau/src/foret/grandeurs';
import { avancer, type ContexteDePas, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { assemblerLaPartie, type BassinDeLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import type { VueDesPrevisions } from '../../../noyau/src/partie-assemblee/vue-des-previsions';
import { premierJourDuMois } from '../../../noyau/src/temps/calendrier';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { parametresComplets } from '../../preparation-scenario/src/bassin-d-essai';
import type { PrevisionComparee } from './ecarts-des-previsions';

const ARGUMENTS_DE_VITE_NODE = 2;
const [chemin = '', graine, annees] = process.argv.slice(ARGUMENTS_DE_VITE_NODE);
const JOURS_PAR_AN = 365;
// Le joueur arrive après une année des bots seuls (D-0290 P4).
const PREMIERE_PREVISION = JOURS_PAR_AN;
const MOIS_ENTRE_PREVISIONS = 3;

const parametres = parametresComplets(PARAMETRES_DU_JEU);
const bassin = JSON.parse(gunzipSync(readFileSync(chemin)).toString()) as BassinDeLaPartie;
const partie = assemblerLaPartie(() => bassin, parametres);

const vendus = new Map<number, number>();
const transportes = new Map<number, number>();
const noter = (mois: Map<number, number>, jour: number, m3: number) => mois.set(premierJourDuMois(jour), (mois.get(premierJourDuMois(jour)) ?? 0) + m3);

// Un lot se compte le jour où il se vend : la prévision ne compte que la part qui trouve preneur (D-0393 P2).
const catalogue = (etat: EtatPartie) => new Map((etat.modules.marche as EtatDuMarche).lots.filter((l) => l.enVenteDepuis !== null).map((l) => [l.id, versM3(l.volumeAnnonce)]));
// Un lot coupé le matin peut partir le jour même : on compare le bord des routes juste avant et juste après les camions.
const auBord = (stocks: unknown) => (stocks as EtatDesStocks).lots.reduce((s, l) => s + (l.emplacement.type === 'bord_de_route' && l.unite >= 0 ? versM3(l.volume) : 0), 0);
const modules = partie.modules().map((module) => (module.nom !== 'stocks' ? module : {
  ...module,
  agir(avant: unknown, contexte: ContexteDePas) {
    const apres = module.agir(avant, contexte);
    noter(transportes, contexte.jourDeJeu, auBord(avant) - auBord(apres));
    return apres;
  },
}));

const faites: { jour: number; vue: VueDesPrevisions }[] = [];
let etat = partie.nouvellePartie(Number(graine));
let lots = catalogue(etat);
let moisVus = 0;
const fin = Number(annees) * JOURS_PAR_AN;
while (etat.jourCourant < fin) {
  const jour = etat.jourCourant;
  if (jour >= PREMIERE_PREVISION && jour === premierJourDuMois(jour) && moisVus++ % MOIS_ENTRE_PREVISIONS === 0) faites.push({ jour, vue: partie.vueDesPrevisions(etat) });
  etat = avancer(modules, etat, [], jour + 1, parametres).etat;
  const lotsDuSoir = catalogue(etat);
  const vendusCeJour = new Set((etat.modules.marche as EtatDuMarche).ventes.filter((v) => v.jour === jour).map((v) => v.lot));
  for (const [id, m3] of lots) if (!lotsDuSoir.has(id) && vendusCeJour.has(id)) noter(vendus, jour, m3);
  lots = lotsDuSoir;
}

const parMois = <T extends { mois: number }>(mois: number[], bois: T[], m3: (b: T) => number) => mois.map((_, rang) => bois.filter((b) => b.mois === rang).reduce((s, b) => s + m3(b), 0));
for (const { jour, vue: { ventes, transports } } of faites) {
  const comparer = (quoi: PrevisionComparee['quoi'], mois: number[], prevuM3: number[], reel: Map<number, number>) => {
    // Seuls les mois finis se comparent.
    if (mois.at(-1)! + 31 > fin) return;
    console.log(JSON.stringify({ bassin: chemin.split('/').at(-1)!, graine: Number(graine), jour, quoi, prevuM3: prevuM3.map(Math.round), reelM3: mois.map((m) => Math.round(reel.get(m) ?? 0)) } satisfies PrevisionComparee));
  };
  comparer('ventes', ventes.mois, parMois(ventes.mois, ventes.bois, (b) => b.aScierM3 + b.industrieM3), vendus);
  comparer('transports', transports.mois, parMois(transports.mois, transports.prevus, (t) => t.volumeM3), transportes);
}
