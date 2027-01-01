// La chaîne d'approvisionnement d'une scierie du joueur, étage par étage (U-0142, D-0160 S3, D-0159) : ses
// stocks en jours de sciage, face à son plan, à ses commandes et à ses camions, et ce qui la menace.

import { versM3 } from '../foret/grandeurs';
import { lireNombre, type Parametres } from '../parametres';
import type { EtatParc } from '../scierie/reception';
import { joursCouverts } from '../supply/pilotage';
import { jourDeLaSemaine } from '../temps/calendrier';
import { carnetDe, type EtatDuCarnet } from './carnet-de-commandes';
import { creerReglesDeChantier, type EtatDeLExploitation } from './chantiers';
import { chantierDeLigne, estALArret } from './changement-de-ligne';
import type { LireModule } from './commandes-de-foret';
import { contratsDuJoueur, livraisonsPrevues } from './contrats-d-appro';
import { estPourLaScierie } from './exploitants';
import { sciagesParSemaineM3, type Monde, type Scierie } from './monde';
import { creerParcAGrumes } from './parc-a-grumes';
import { creerReglesDeSechage } from './sechage-des-scieries';
import { JOURS_OUVRES, volumeParJour, type EtatDesPlans, type EtatDesScieries } from './sciage';
import { estAuParc, type EtatDesStocks, type LotDeBois } from './stocks-et-transport';
import { creerValeurDesScieries } from './valeur-des-scieries';
import { MODULE_DES_VOYAGES, voyagesDuLot, type EtatDesVoyages } from './voyages-reserves';

export type NomDEtage = 'sur_pied' | 'bord_de_route' | 'depot' | 'parc' | 'sciages_verts' | 'sciages_secs';

export interface EtageDeLaChaine {
  nom: NomDEtage;
  // Du bois rond, puis des sciages une fois la ligne passée.
  volumeM3: number;
  // Ce que la ligne mettrait à le scier, ou a mis à le produire, à pleine cadence.
  joursDeSciage: number;
}

export interface BoxDuParc {
  classe: string;
  volumeM3: number;
  capaciteM3: number;
  // Le bois qui attend un camion et que ce box, plein, empêche de décharger.
  bloqueM3: number;
}

export interface SemaineDeLaChaine<Date = number> {
  // Lundi.
  du: Date;
  // Ce que la ligne peut scier, puis ce qu'elle trouverait au parc.
  besoinM3: number;
  possibleM3: number;
}

export interface ChaineDeLaScierie<Date = number> {
  etages: EtageDeLaChaine[];
  // Le parc (U-0028) : ce que les camions ont déchargé et qui n'a pas de place dans son box, puis un box par diamètre.
  stockEntree: { volumeM3: number; capaciteM3: number };
  boxes: BoxDuParc[];
  // Réparti entre les boxes, faute d'en connaître le diamètre.
  diametreInconnuM3: number;
  plan: { cetteSemaineM3: number; pleineCadenceM3: number };
  commandes: {
    nombre: number;
    // Les sciages qui leur manquent encore, et le temps de les scier.
    aScierM3: number;
    joursDeSciage: number;
    menacees: number;
  };
  camions: {
    // De quoi vider le bord des routes et les dépôts.
    voyagesAFaire: number;
    reserves: { jour: Date; voyages: number }[];
  };
  // Les dernières semaines de transport, celle en cours comprise.
  livraisons: { du: Date; prevuM3: number; recuM3: number }[];
  semaines: SemaineDeLaChaine<Date>[];
  // La première semaine où la ligne manquera de bois, sans nouvel achat.
  ruptureLe: { du: Date; dansSemaines: number } | null;
  // Du bois attend, et aucun lot n'a la place d'entrer.
  parcSature: boolean;
}

const JOURS_PAR_SEMAINE = 7; // constante : calendrier
const SEMAINES_PREVUES = 13; // constante : technique, un trimestre, plus loin les achats à venir comptent trop

// Ce que la ligne trouvera à scier chaque semaine, avec le seul bois déjà acquis (D-0391 P2).
export function boisDesSemaines({ auParcM3, attendM3, capaciteM3, livree }: { auParcM3: number; attendM3: number; capaciteM3: number; livree: number }, besoins: number[], arrivees: number[]): number[] {
  let parcM3 = auParcM3;
  let enAttenteM3 = attendM3;
  return besoins.map((besoinM3, rang) => {
    enAttenteM3 += arrivees[rang];
    const arriveM3 = Math.min(enAttenteM3 * livree, Math.max(0, capaciteM3 - parcM3) + besoinM3);
    const possibleM3 = Math.min(besoinM3, parcM3 + arriveM3);
    enAttenteM3 -= arriveM3;
    parcM3 += arriveM3 - possibleM3;
    return possibleM3;
  });
}

// Le rang de la première semaine où la ligne manque de bois ; -1 : aucune.
export const rangDeLaRupture = (besoins: number[], possibles: number[]): number => besoins.findIndex((besoin, rang) => possibles[rang] < besoin);

export const estSature = (attendM3: number, unLotPeutEntrer: boolean): boolean => attendM3 > 0 && !unLotPeutEntrer;

const totalM3 = (lots: { volumeM3: number }[]): number => lots.reduce((s, l) => s + l.volumeM3, 0);

export function creerChaineDeLaScierie(monde: () => Monde, p: Parametres) {
  const chantiers = creerReglesDeChantier(monde, p);
  const parcs = creerParcAGrumes(monde, p);
  const valeurs = creerValeurDesScieries(p);
  const { seDemandeSeche } = creerReglesDeSechage(p);

  const enM3 = (lots: LotDeBois[]) => versM3(lots.reduce((s, l) => s + l.volume, 0));

  function boxesDuParc(parc: EtatParc, attendent: LotDeBois[]): BoxDuParc[] {
    const bloques = attendent.filter((l) => parcs.refus(l, parc) === 'box_plein');
    return parc.boxes
      .map(({ classe, capacite, occupe }) => ({ classe: monde().classesDeDiametre[classe], volumeM3: versM3(occupe), capaciteM3: versM3(capacite), bloqueM3: enM3(bloques.filter((l) => parcs.rangDuBox(l) === classe)) }))
      .filter(({ volumeM3, capaciteM3, bloqueM3 }) => volumeM3 > 0 || bloqueM3 > 0 || Math.round(capaciteM3) > 0);
  }

  // D-0354 : le stock a sa part verte et sa part sèche ; ce qui est au séchoir est encore vert.
  function sciages({ stock, enSechage, acceptees }: EtatDuCarnet): { vertsM3: number; secsM3: number } {
    const seche = ({ essence, qualite }: EtatDuCarnet['stock'][number]) => monde().essences[essence].scie!.seVendSec[qualite];
    const prets = (secs: boolean) => acceptees.filter((c) => seDemandeSeche(c.famille) === secs).reduce((s, c) => s + c.pretM3, 0);
    return { vertsM3: totalM3(enSechage) + totalM3(stock.filter((t) => !seche(t))) + prets(false), secsM3: totalM3(stock.filter(seche)) + prets(true) };
  }

  // Ce que la ligne peut scier ce jour-là : rien le week-end ni pendant le montage d'une nouvelle ligne.
  function capaciteLe(scierie: Scierie, jour: number, aujourdhui: number, lire: LireModule): number {
    if (jourDeLaSemaine(jour, p) >= JOURS_OUVRES || estALArret(lire, scierie, jour)) return 0;
    const neuve = chantierDeLigne(lire, scierie);
    return versM3(neuve !== null && jour >= neuve.enServiceLe ? monde().avecLaLigne(scierie, neuve.ligne).capaciteJour : valeurs.capaciteJour(scierie, aujourdhui, lire));
  }

  // Le bois des coupes déjà achetées, semaine par semaine, à sa sortie de forêt.
  function sortiesDeForet(scierie: Scierie, lundis: number[], aujourdhui: number, lire: LireModule): number[] {
    const estPourElle = estPourLaScierie(lire, monde(), scierie);
    const siens = new Map(lire<EtatDeLExploitation>('exploitation').bois.filter((b) => estPourElle(b.acheteur, b)).map((b) => [b.id, b]));
    const parSemaine = lundis.map(() => 0);
    if (siens.size === 0) return parSemaine;
    const fin = lundis.at(-1)! + JOURS_PAR_SEMAINE;
    for (const { jour, sorties } of chantiers.journeesAVenir(lire, aujourdhui, fin - 1 - aujourdhui)) {
      for (const { chantier, volume } of sorties) {
        const bois = siens.get(chantier);
        if (bois === undefined) continue;
        const total = bois.composants.reduce((s, c) => s + c.volume, 0);
        const aScier = bois.composants.reduce((s, c) => s + (c.usage === 'sciage' ? c.volume : 0), 0);
        parSemaine[Math.floor((jour - lundis[0]) / JOURS_PAR_SEMAINE)] += (versM3(volume) * aScier) / total;
      }
    }
    return parSemaine;
  }

  // Ce que les camions livrent d'ordinaire de ce que le parc attendait ; tout, tant qu'on n'en sait rien.
  function partLivree(livraisons: ChaineDeLaScierie['livraisons']): number {
    const finies = livraisons.slice(0, -1);
    const prevuM3 = finies.reduce((s, l) => s + l.prevuM3, 0);
    return prevuM3 === 0 ? 1 : Math.min(1, finies.reduce((s, l) => s + l.recuM3, 0) / prevuM3);
  }

  // Sans nouvel achat : le bois déjà acheté sort de forêt, les contrats se livrent, les camions suivent leur rythme.
  function semainesAVenir(scierie: Scierie, auParcM3: number, attendM3: number, livree: number, jour: number, lire: LireModule): SemaineDeLaChaine[] {
    const lundi = jour - jourDeLaSemaine(jour, p);
    const lundis = Array.from({ length: SEMAINES_PREVUES }, (_, rang) => lundi + rang * JOURS_PAR_SEMAINE);
    const sorties = sortiesDeForet(scierie, lundis, jour, lire);
    const contrats = contratsDuJoueur(lire, monde()).filter((c) => c.scierie === scierie.rang && c.vendeur !== monde().joueur)
      .map((c) => livraisonsPrevues(c, [...lundis, lundis.at(-1)! + JOURS_PAR_SEMAINE], jour));
    const besoins = lundis.map((du) => Array.from({ length: JOURS_PAR_SEMAINE }, (_, j) => du + j).filter((j) => j > jour).reduce((s, j) => s + capaciteLe(scierie, j, jour, lire), 0));
    const arrivees = lundis.map((_, rang) => sorties[rang] + contrats.reduce((s, c) => s + c[rang], 0));
    return boisDesSemaines({ auParcM3, attendM3, capaciteM3: versM3(scierie.capaciteParc), livree }, besoins, arrivees).map((possibleM3, rang) => ({ du: lundis[rang], besoinM3: besoins[rang], possibleM3 }));
  }

  return function chaineDeLaScierie(scierie: Scierie, commandesMenacees: number, jour: number, lire: LireModule): ChaineDeLaScierie {
    const stocks = lire<EtatDesStocks>('stocks');
    const estPourElle = estPourLaScierie(lire, monde(), scierie);
    const ailleurs = stocks.lots.filter((l) => !estAuParc(l, scierie) && (l.emplacement.type === 'stock_entree' ? l.transfertVers === scierie.rang : estPourElle(l.proprietaire, l)));
    const [auBord, auDepot] = (['bord_de_route', 'depot'] as const).map((lieu) => ailleurs.filter((l) => l.emplacement.type === lieu));
    const auParc = stocks.lots.filter((l) => estAuParc(l, scierie));
    const surPied = lire<EtatDeLExploitation>('exploitation').bois.filter((b) => estPourElle(b.acheteur, b)).flatMap((b) => b.composants.filter((c) => c.usage === 'sciage'));
    const carnet = carnetDe(lire<EtatDesScieries>('scierie'), scierie.rang);

    const capaciteJour = valeurs.capaciteJour(scierie, jour, lire);
    const pleineCadence = capaciteJour * JOURS_OUVRES;
    const sciagesParJourM3 = sciagesParSemaineM3(monde(), { ...scierie, capaciteJour }) / JOURS_OUVRES;
    const boisRond = [
      { nom: 'sur_pied', volume: surPied.reduce((s, c) => s + c.volume, 0) },
      ...([['bord_de_route', auBord], ['depot', auDepot], ['parc', auParc]] as const).map(([nom, lots]) => ({ nom, volume: lots.reduce((s, l) => s + l.volume, 0) })),
    ] as { nom: NomDEtage; volume: number }[];
    const jours = joursCouverts(boisRond, pleineCadence, JOURS_OUVRES);
    const { vertsM3, secsM3 } = sciages(carnet);
    const deSciages = (nom: NomDEtage, volumeM3: number): EtageDeLaChaine => ({ nom, volumeM3, joursDeSciage: volumeM3 / sciagesParJourM3 });

    const parc = parcs.trier(scierie, auParc);
    const aScierM3 = carnet.acceptees.reduce((s, c) => s + c.volumeM3 - c.pretM3, 0);
    const parcelles = new Set(auBord.map((l) => l.unite));
    const livraisons = (stocks.livraisons?.[scierie.rang] ?? []).map(({ lundi, prevu, recu }) => ({ du: lundi, prevuM3: versM3(prevu), recuM3: versM3(recu) }));
    const semaines = semainesAVenir(scierie, enM3(auParc.filter((l) => l.transfertVers === undefined)), enM3(ailleurs), partLivree(livraisons), jour, lire);
    const manque = rangDeLaRupture(semaines.map((s) => s.besoinM3), semaines.map((s) => s.possibleM3));
    return {
      etages: [...boisRond.map(({ nom, volume }) => ({ nom, volumeM3: versM3(volume), joursDeSciage: jours[nom] })), deSciages('sciages_verts', vertsM3), deSciages('sciages_secs', secsM3)],
      stockEntree: { volumeM3: versM3(parc.stockEntree.occupe), capaciteM3: versM3(parc.stockEntree.capacite) },
      boxes: boxesDuParc(parc, ailleurs),
      diametreInconnuM3: enM3(auParc.filter((l) => parcs.rangDuBox(l) === null)),
      plan: { cetteSemaineM3: versM3(volumeParJour(lire<EtatDesPlans>('plans'), scierie, jour) ?? 0) * JOURS_OUVRES, pleineCadenceM3: versM3(pleineCadence) },
      commandes: { nombre: carnet.acceptees.length, aScierM3, joursDeSciage: aScierM3 / sciagesParJourM3, menacees: commandesMenacees },
      camions: {
        voyagesAFaire: ailleurs.reduce((s, l) => s + voyagesDuLot(l, monde()), 0),
        reserves: lire<EtatDesVoyages>(MODULE_DES_VOYAGES).reservations.filter((r) => r.jour > jour && parcelles.has(r.unite)).sort((a, b) => a.jour - b.jour).map(({ jour: le, voyages }) => ({ jour: le, voyages })),
      },
      livraisons,
      semaines,
      ruptureLe: manque < 0 ? null : { du: semaines[manque].du, dansSemaines: manque },
      parcSature: estSature(enM3(ailleurs), ailleurs.some((l) => parcs.refus(l, parc) === null)),
    };
  };
}
