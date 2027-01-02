// D-0356 P2, D-0398 P2 : relève chaque lot présenté en séance, sur un bassin du jeu et avec les bots seuls. Une ligne
// JSON par séance, à lire avec resumer-les-seances.ts :
//   npm run relever-les-seances -- <bassin.json.gz> <graine> <années> > resultats/seances-<bassin>-<graine>.jsonl

import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { versM3 } from '../../../noyau/src/foret/grandeurs';
import { avancer, type ContexteDePas } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { creerBoisMenace } from '../../../noyau/src/partie-assemblee/bois-menace';
import { creerBots, peutAcheterLeLot, type ExamenDUneScierie } from '../../../noyau/src/partie-assemblee/bots';
import { aScierM3, essenceDominante, estimer, volumeTotal } from '../../../noyau/src/partie-assemblee/coupes';
import { estJourDeSeance, lotsDeLaSeance, partAttendue, prixDemande, type EtatDuMarche, type LotSurPied } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { coutDuTrajet, distanceDeLaForetM } from '../../../noyau/src/partie-assemblee/monde';
import type { EtatDeLExploitation } from '../../../noyau/src/partie-assemblee/chantiers';
import { creerNegociants } from '../../../noyau/src/partie-assemblee/negociants';
import { assemblerLaPartie, type BassinDeLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { parametresComplets } from '../../preparation-scenario/src/bassin-d-essai';
import type { Cause, LotReleve, RefusDeLIndustrie, SeanceRelevee } from './seances-relevees';

const ARGUMENTS_DE_VITE_NODE = 2;
const [chemin = '', graine, annees] = process.argv.slice(ARGUMENTS_DE_VITE_NODE);
const JOURS_PAR_AN = 365;

const p = parametresComplets(PARAMETRES_DU_JEU);
const bassin = JSON.parse(gunzipSync(readFileSync(chemin)).toString()) as BassinDeLaPartie;
const partie = assemblerLaPartie(() => bassin, p);
const { examinerLaSeance } = creerBots(partie.monde, p, creerNegociants(partie.monde, p));
const boisMenace = creerBoisMenace(partie.monde, p);

const estAReleverLe = (jour: number) => jour >= JOURS_PAR_AN && estJourDeSeance(jour, partie.monde(), p);

function causeDe(lot: LotSurPied, examen: ExamenDUneScierie): Cause | null {
  const { scierie, sansArgent, regardes, choisis, budget, resteM3 } = examen;
  if (choisis.includes(lot.id)) return null;
  const monde = partie.monde();
  if (aScierM3(lot.composants) === 0) return 'rien_a_scier';
  if (!peutAcheterLeLot(scierie, lot, monde)) return 'ne_le_scie_pas';
  if (sansArgent) return 'sans_argent';
  const vu = regardes.find((l) => l.lot === lot.id);
  if (vu === undefined) return 'pas_certifie';
  if (vu.offreDuM3 <= 0) {
    const trajet = coutDuTrajet(monde, distanceDeLaForetM(monde, scierie, lot.unite));
    const transportM3 = lot.composants.reduce((s, c) => s + (c.usage === 'sciage' ? (versM3(c.volume) * trajet) / monde.essences[c.essence].chargeCamionM3 : 0), 0) / versM3(volumeTotal(lot.composants));
    return vu.limiteDuM3 + transportM3 > 0 ? 'trop_loin' : 'limite_nulle';
  }
  if (vu.volumeM3 > resteM3) return 'stock_plein';
  if (vu.offre > budget) return 'budget_trop_petit';
  throw new Error(`lot ${lot.id} : la scierie ${scierie.id} aurait dû offrir`);
}

// La limite d'un bot qui vend : son prix de retrait.
function limiteDuVendeur(lot: LotSurPied, marche: EtatDuMarche, contexte: ContexteDePas): number {
  const estimation = estimer(lot, marche.indices, partie.monde());
  const part = partAttendue(lot.vendeur, marche.lots, contexte.jourDeJeu, p);
  return lot.chablis ? Math.min(Math.round(estimation * part), boisMenace.limite(lot, contexte)) : prixDemande(estimation, part, lot.seancesPassees, p);
}

let examens: ExamenDUneScierie[] | null = null;
const modules = partie.modules().map((module) => {
  if (module.nom === 'bots') return {
    ...module,
    agir(avant: unknown, contexte: ContexteDePas) {
      if (!estAReleverLe(contexte.jourDeJeu)) return module.agir(avant, contexte);
      examens = null;
      // Les scieries décident de la séance après les mises en vente du matin, et avant d'acheter de gré à gré.
      const examiner = () => { examens ??= examinerLaSeance(contexte); };
      const apres = module.agir(avant, { ...contexte, ordonner(vers, ordre) {
        if (vers === 'marche' && ['offrir', 'conclure', 'refuser_une_offre'].includes(ordre.type)) examiner();
        contexte.ordonner(vers, ordre);
      } });
      examiner();
      return apres;
    },
  };
  if (module.nom === 'marche') return {
    ...module,
    agir(avant: unknown, contexte: ContexteDePas) {
      const apres = module.agir(avant, contexte);
      if (estAReleverLe(contexte.jourDeJeu)) relever(avant as EtatDuMarche, apres as EtatDuMarche, contexte);
      return apres;
    },
  };
  return module;
});

function relever(avant: EtatDuMarche, apres: EtatDuMarche, contexte: ContexteDePas): void {
  const ventes = apres.ventes.filter((v) => v.jour === contexte.jourDeJeu);
  const vendus = new Set(ventes.map((v) => v.lot));
  const offertParLesScieries = new Set(examens!.flatMap((e) => e.choisis));
  const lots = lotsDeLaSeance(avant, contexte.jourDeJeu, partie.monde()).map((lot): LotReleve => {
    const offres = avant.offres.filter((o) => o.lot === lot.id).map((o) => o.montantCentimes);
    // L'examen est refait ici : il doit tomber d'accord avec les offres de la partie.
    if (offertParLesScieries.has(lot.id) && offres.length === 0) throw new Error(`lot ${lot.id} : l'examen ne suit pas la partie`);
    return {
      essence: essenceDominante(lot.composants), volumeM3: Math.round(versM3(lot.volumeAnnonce)), premiereFois: lot.seancesPassees === 0, vendu: vendus.has(lot.id), offres: offres.length,
      partDeLaLimite: offres.length === 0 ? null : Math.max(...offres) / limiteDuVendeur(lot, avant, contexte),
      causes: offres.length > 0 ? null : compterLesCauses(lot),
      industrie: offres.length > 0 || aScierM3(lot.composants) > 0 ? null : refusDeLIndustrie(lot, contexte),
    };
  });
  const scieries = examens!.map(({ acheteur, regardes, choisis }) => {
    const offerts = regardes.filter((l) => choisis.includes(l.lot));
    const gagnes = offerts.filter((l) => ventes.some((v) => v.lot === l.lot && v.acheteur === acheteur));
    const volumeM3 = (lus: typeof offerts) => lus.reduce((s, l) => s + l.volumeM3, 0);
    return { offres: offerts.length, gagnees: gagnes.length, demandeM3: volumeM3(offerts), gagneM3: volumeM3(gagnes) };
  });
  console.log(JSON.stringify({ jour: contexte.jourDeJeu, lots, scieries } satisfies SeanceRelevee));
}

function refusDeLIndustrie(lot: LotSurPied, { lire }: ContexteDePas): RefusDeLIndustrie {
  const { essences } = partie.monde();
  const auBordM3 = lot.composants.reduce((s, c) => s + versM3(c.volume) * essences[c.essence].prixIndustrieM3, 0) / versM3(volumeTotal(lot.composants));
  if (auBordM3 <= lot.exploitationM3) return 'trop_cher_a_sortir';
  if (lire<EtatDeLExploitation>('exploitation').enAttente.length === 0) throw new Error(`lot ${lot.id} : l'industrie aurait dû offrir`);
  return 'pleine';
}

function compterLesCauses(lot: LotSurPied): Partial<Record<Cause, number>> {
  const causes: Partial<Record<Cause, number>> = {};
  for (const examen of examens!) {
    const cause = causeDe(lot, examen);
    if (cause !== null) causes[cause] = (causes[cause] ?? 0) + 1;
  }
  return causes;
}

avancer(modules, partie.nouvellePartie(Number(graine)), [], Number(annees) * JOURS_PAR_AN, p);
