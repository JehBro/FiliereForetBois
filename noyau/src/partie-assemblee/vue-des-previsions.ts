// Les trois écrans de prévision (U-0129 à U-0131, D-0156) : ce qui se vendra, ce qui se transportera, et ce
// que chaque scierie du joueur peut en attendre. Rien n'est gardé dans l'état : tout se recalcule.

import type { Centimes } from '../argent/argent';
import { versM3 } from '../foret/grandeurs';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import type { ClasseQualite } from '../supply/stocks';
import { moisPlusTard, premierJourDuMois } from '../temps/calendrier';
import { creerBoisFaconne } from './bois-faconne';
import { creerReglesDeChantier, type EtatDeLExploitation } from './chantiers';
import type { LireModule } from './commandes-de-foret';
import { contratsDuJoueur, finDeLAnnee, finDuContrat, type Contrat } from './contrats-d-appro';
import { disponiblePourUneCoupe } from './coupes-achetees-par-le-joueur';
import { estPourLaScierie, scieCetteEssence, scieriesDuJoueur } from './exploitants';
import type { Monde, Scierie } from './monde';
import { creerPrevisionsDeTransport, MOIS_DE_TRANSPORT, type TransportPrevu } from './previsions-de-transport';
import { creerPrevisionsDeVentes, type ContexteDePrevision, type PrevisionsDeVentes } from './previsions-de-ventes';
import { creerSecteurs, type Secteur } from './secteurs';
import { lotsDuParc, type EtatDesStocks, type LotDeBois } from './stocks-et-transport';
import { creerValeurDesScieries } from './valeur-des-scieries';

export interface BoisAbattu<Date = number> {
  // Le premier jour du mois de sa coupe.
  coupeEn: Date;
  secteur: Secteur;
  essence: string;
  qualite: ClasseQualite;
  volumeM3: number;
  // Sinon, il est à vendre.
  aMoi: boolean;
}

export interface PrevisionsDUneScierie<Date = number> {
  rang: number;
  // À pleine cadence, les jours travaillés répartis sur l'année.
  besoinM3ParMois: number;
  auParcM3: number;
  auBordDeLaRouteM3: number;
  // Mois par mois : mes coupes achetées, quand elles sortiront de forêt, et ce que mes contrats doivent livrer.
  parMois: { chantiersM3: number; contratsM3: number }[];
  // Au bord des routes : le mien pour cette scierie, et celui qu'elle peut acheter.
  abattu: BoisAbattu<Date>[];
  // Les essences qu'elle peut scier.
  essences: string[];
}

export interface VueDesPrevisions<Date = number> {
  ventes: PrevisionsDeVentes<Date>;
  transports: { mois: Date[]; prevus: TransportPrevu[] };
  scieries: PrevisionsDUneScierie<Date>[];
  // Ce qu'il peut dépenser aujourd'hui en coupes, toutes scieries ensemble.
  budgetCentimes: Centimes;
}

const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

// Ce qui reste de l'année du contrat se répartit jusqu'à son terme, puis chaque année à parts égales.
function livraisonsDuContrat(contrat: Contrat, mois: number[], jour: number): number[] {
  const { volumeAnnuelM3, livreM3 } = contrat;
  const finDeCetteAnnee = finDeLAnnee(contrat);
  const resteParJour = Math.max(0, volumeAnnuelM3 - livreM3) / Math.max(1, finDeCetteAnnee - jour);
  const joursEntre = (debut: number, fin: number) => Math.max(0, fin - debut);
  return mois.map((debut) => {
    const [de, a] = [Math.max(debut, jour), Math.min(moisPlusTard(debut, 1), finDuContrat(contrat))];
    return joursEntre(de, Math.min(a, finDeCetteAnnee)) * resteParJour + (joursEntre(Math.max(de, finDeCetteAnnee), a) * volumeAnnuelM3) / JOURS_PAR_AN;
  });
}

export function creerVueDesPrevisions(monde: () => Monde, p: Parametres) {
  const ventes = creerPrevisionsDeVentes(monde, p);
  const transports = creerPrevisionsDeTransport(monde, p);
  const chantiers = creerReglesDeChantier(monde, p);
  const valeurs = creerValeurDesScieries(p);
  const faconne = creerBoisFaconne(monde, p);

  // Ce que les chantiers du joueur amèneront au bord des routes, pour chaque scierie et chaque mois.
  function sortiesDeForet(siennes: Scierie[], mois: number[], { lire, jourDeJeu: jour }: ContexteDePrevision): Map<number, number[]> {
    const pour = siennes.map((s) => ({ rang: s.rang, estPourElle: estPourLaScierie(lire, monde(), s) }));
    const bois = new Map(lire<EtatDeLExploitation>('exploitation').bois.filter((b) => b.acheteur === monde().joueur).map((b) => [b.id, b]));
    const parScierie = new Map(siennes.map((s) => [s.rang, mois.map(() => 0)]));
    if (bois.size === 0) return parScierie;
    for (const { jour: le, sorties } of chantiers.journeesAVenir(lire, jour, moisPlusTard(mois[0], mois.length) - 1 - jour)) {
      for (const { chantier, volume } of sorties) {
        const b = bois.get(chantier);
        const scierie = b && pour.find(({ estPourElle }) => estPourElle(b.acheteur, b));
        if (b === undefined || scierie === undefined) continue;
        const aScier = b.composants.reduce((s, c) => s + (c.usage === 'sciage' ? c.volume : 0), 0) / b.composants.reduce((s, c) => s + c.volume, 0);
        parScierie.get(scierie.rang)![mois.filter((debut) => debut <= le).length - 1] += versM3(volume) * aScier;
      }
    }
    return parScierie;
  }

  function regrouper(lots: LotDeBois[], aMoi: boolean, secteurDe: (unite: number) => Secteur): BoisAbattu[] {
    const groupes = new Map<string, BoisAbattu>();
    for (const { unite, essence, qualite, volume, jourAbattage } of lots.filter((l) => l.unite >= 0)) {
      const [coupeEn, secteur] = [premierJourDuMois(jourAbattage), secteurDe(unite)];
      const cle = `${coupeEn}|${secteur}|${essence}|${qualite}`;
      groupes.set(cle, { coupeEn, secteur, essence, qualite, aMoi, volumeM3: (groupes.get(cle)?.volumeM3 ?? 0) + versM3(volume) });
    }
    return [...groupes.values()];
  }

  function uneScierie(scierie: Scierie, sorties: number[], mois: number[], { lire, jourDeJeu: jour }: ContexteDePrevision, secteurDe: (unite: number) => Secteur): PrevisionsDUneScierie {
    const stocks = lire<EtatDesStocks>('stocks');
    const estPourElle = estPourLaScierie(lire, monde(), scierie);
    const auBord = stocks.lots.filter((l) => l.emplacement.type === 'bord_de_route' && estPourElle(l.proprietaire, l));
    const total = (lots: LotDeBois[]) => versM3(lots.reduce((s, l) => s + l.volume, 0));
    const livraisons = contratsDuJoueur(lire, monde()).filter((c) => c.scierie === scierie.rang && c.vendeur !== monde().joueur).map((c) => livraisonsDuContrat(c, mois, jour));
    const essences = Object.keys(monde().essences).filter((e) => scieCetteEssence(scierie, e, monde()));
    return {
      rang: scierie.rang,
      besoinM3ParMois: (versM3(valeurs.capaciteJour(scierie, jour, lire)) * lireNombre(p, 'jours_travailles_an')) / MOIS_PAR_AN,
      auParcM3: total(lotsDuParc(stocks, scierie)),
      auBordDeLaRouteM3: total(auBord),
      parMois: sorties.map((chantiersM3, rang) => ({ chantiersM3, contratsM3: livraisons.reduce((s, l) => s + l[rang], 0) })),
      abattu: [...regrouper(auBord, true, secteurDe), ...regrouper(faconne.aVendre({ lire }).filter((l) => essences.includes(l.essence)), false, secteurDe)].sort((a, b) => a.coupeEn - b.coupeEn || b.volumeM3 - a.volumeM3),
      essences,
    };
  }

  return function vueDesPrevisions(etat: EtatPartie): VueDesPrevisions {
    const lire: LireModule = <T>(module: string) => etat.modules[module] as T;
    const contexte = { lire, jourDeJeu: etat.jourCourant, graine: etat.graine };
    const siennes = scieriesDuJoueur(lire, monde());
    const desVentes = ventes(contexte);
    const sorties = sortiesDeForet(siennes, desVentes.mois, contexte);
    const secteurDe = creerSecteurs(monde());
    return {
      ventes: desVentes,
      transports: { mois: desVentes.mois.slice(0, MOIS_DE_TRANSPORT), prevus: transports(contexte, desVentes.bois) },
      scieries: siennes.map((s) => uneScierie(s, sorties.get(s.rang)!, desVentes.mois, contexte, secteurDe)),
      budgetCentimes: disponiblePourUneCoupe(lire, etat.jourCourant, monde()),
    };
  };
}
