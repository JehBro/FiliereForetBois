// Ce que le joueur voit pour planifier une de ses scieries (U-0141) : le bois dont il dispose, les
// commandes à servir, les semaines à remplir, et ce que les dernières semaines ont donné.

import { versM3 } from '../foret/grandeurs';
import type { FamilleDeSciage } from '../marche/prix-des-produits';
import type { Parametres } from '../parametres';
import { carnetDe } from './carnet-de-commandes';
import type { LireModule } from './commandes-de-foret';
import type { Monde, Scierie } from './monde';
import { AUTOMATIQUE, cleDeLaSorte, lignesDeLaSemaine, proposerLesSemaines, SEMAINES_A_PLANIFIER, sorteDuLot, type LigneDuPlan, type NiveauDuPlan, type SorteDeGrumes } from './plan-de-production';
import { capaciteDeLaSemaine, prochainLundi, type EtatDesPlans, type EtatDesScieries } from './sciage';
import { estAuParc, lotsDeLaScierie } from './stocks-et-transport';
import { creerValeurDesScieries } from './valeur-des-scieries';

export interface BoisAPlanifier extends SorteDeGrumes {
  auParcM3: number;
  // Au bord des routes et aux dépôts.
  enRouteM3: number;
}

export interface SemaineAPlanifier<Date = number> {
  // Son lundi, pour le joueur et pour le serveur.
  du: Date;
  lundi: number;
  capaciteM3: number;
  // Ce que le joueur a fixé ; null : elle se sciera en automatique.
  lignes: LigneDuPlan[] | null;
  // Mode assisté : ce que l'automatique scierait.
  proposition: LigneDuPlan[];
}

export interface PlanDeMaScierie<Date = number> {
  niveau: NiveauDuPlan;
  bois: BoisAPlanifier[];
  // Le bois rond qu'il faut encore scier pour les commandes acceptées, avant la première échéance.
  commandes: { essence: string; famille: FamilleDeSciage; boisM3: number; echeanceLe: Date }[];
  semaines: SemaineAPlanifier<Date>[];
  // Les semaines que le joueur avait fixées, de la plus récente à la plus ancienne.
  realise: { du: Date; lignes: (LigneDuPlan & { scieM3: number })[] }[];
}

const JOURS_PAR_SEMAINE = 7; // constante : calendrier

export function creerVueDuPlanDeProduction(monde: () => Monde, p: Parametres) {
  const valeurs = creerValeurDesScieries(p);

  return function planDeMaScierie(scierie: Scierie, jour: number, lire: LireModule): PlanDeMaScierie {
    const { programmes } = lire<EtatDesPlans>('plans');
    const { carnets, semainesPlanifiees } = lire<EtatDesScieries>('scierie');
    const auParcDAbord = (lot: Parameters<typeof estAuParc>[0]) => (estAuParc(lot, scierie) ? 0 : 1);
    const lots = lotsDeLaScierie(lire, monde(), scierie).filter((l) => l.transfertVers === undefined && monde().essences[l.essence].scie !== undefined)
      .sort((a, b) => auParcDAbord(a) - auParcDAbord(b) || a.jourAbattage - b.jourAbattage || a.id - b.id);

    const bois = new Map<string, BoisAPlanifier>();
    for (const lot of lots) {
      const sorte = sorteDuLot(lot, monde());
      const cle = cleDeLaSorte(sorte);
      const connu = bois.get(cle) ?? { ...sorte, auParcM3: 0, enRouteM3: 0 };
      connu[estAuParc(lot, scierie) ? 'auParcM3' : 'enRouteM3'] += versM3(lot.volume);
      bois.set(cle, connu);
    }

    const commandes = new Map<string, PlanDeMaScierie['commandes'][number]>();
    for (const { essence, famille, volumeM3, pretM3, echeance } of carnetDe({ carnets }, scierie.rang).acceptees) {
      const cle = `${essence}|${famille}`;
      const connue = commandes.get(cle) ?? { essence, famille, boisM3: 0, echeanceLe: echeance };
      commandes.set(cle, { ...connue, boisM3: connue.boisM3 + (volumeM3 - pretM3) / monde().essences[essence].scie!.partSciee, echeanceLe: Math.min(connue.echeanceLe, echeance) });
    }

    const lundis = Array.from({ length: SEMAINES_A_PLANIFIER }, (_, rang) => prochainLundi(jour, p) + rang * JOURS_PAR_SEMAINE);
    const aRemplir = lundis.map((lundi) => ({ lundi, capacite: capaciteDeLaSemaine(scierie, lundi + JOURS_PAR_SEMAINE - 1, monde(), valeurs, { jourDeJeu: jour, lire }), lignes: lignesDeLaSemaine(programmes, scierie.rang, lundi) }));
    const propositions = proposerLesSemaines(lots, aRemplir, monde());
    const ordre = (sorte: SorteDeGrumes) => [...bois.keys()].indexOf(cleDeLaSorte(sorte));
    const gardees = (semainesPlanifiees?.[scierie.rang] ?? []).filter((s) => s.lundi + SEMAINES_A_PLANIFIER * JOURS_PAR_SEMAINE > jour);
    return {
      niveau: (programmes?.[scierie.rang] ?? AUTOMATIQUE).niveau,
      bois: [...bois.values()],
      commandes: [...commandes.values()].filter((c) => c.boisM3 > 0).sort((a, b) => a.echeanceLe - b.echeanceLe),
      semaines: aRemplir.map(({ lundi, capacite, lignes }, rang) => ({ du: lundi, lundi, capaciteM3: versM3(capacite), lignes, proposition: propositions[rang].sort((a, b) => ordre(a) - ordre(b)) })),
      realise: gardees.map(({ lundi, lignes, scie }) => ({ du: lundi, lignes: lignes.map((l) => ({ ...l, scieM3: versM3(scie[cleDeLaSorte(l)] ?? 0) })) })).reverse(),
    };
  };
}
