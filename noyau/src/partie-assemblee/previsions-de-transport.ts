// Le bois rond à transporter dans les 6 prochains mois (U-0130, D-0155, D-0156, D-0171 F1).
//
// Il part du bord des routes : ce qui y attend déjà, ce que les chantiers ouverts vont y amener, puis les
// coupes qui se vendront d'ici là, une fois passée la file des entreprises de travaux. Le mien est exact ;
// le reste est flou, et ne dit jamais chez qui il va : une vente entre deux autres reste leur affaire (D-0144).

import { versM3 } from '../foret/grandeurs';
import type { Parametres } from '../parametres';
import { moisPlusTard } from '../temps/calendrier';
import { creerReglesDeChantier, joursDeFile, type EtatDeLExploitation } from './chantiers';
import { scierieDestinataire, scieriesDuJoueur, type BoisEnChemin } from './exploitants';
import type { LireModule } from './commandes-de-foret';
import { distanceDeLaForetM, type Monde, type Scierie } from './monde';
import { creerDeparts, facteurDeFlou, moisAVenir, type BoisPrevu, type ContexteDePrevision } from './previsions-de-ventes';
import { creerSecteurs, type Secteur } from './secteurs';
import type { EtatDesStocks } from './stocks-et-transport';

export interface TransportPrevu {
  // Rang du mois ; 0 pour le mois en cours.
  mois: number;
  de: Secteur;
  // null : son acheteur n'est pas encore connu.
  vers: Secteur | 'hors_du_bassin' | null;
  // Exact ; sinon, c'est une estimation.
  aMoi: boolean;
  volumeM3: number;
  voyages: number;
}

export const MOIS_DE_TRANSPORT = 6; // constante : D-0156, horizon du transporteur

export function creerPrevisionsDeTransport(monde: () => Monde, p: Parametres) {
  const chantiers = creerReglesDeChantier(monde, p);

  // Une scierie n'a pas de place sur la carte du noyau : elle est du côté des forêts les plus proches d'elle.
  function secteurDeLaScierie(scierie: Scierie, secteurDe: (unite: number) => Secteur): Secteur {
    const { unites } = monde();
    const proche = unites.reduce((plus, _, rang) => (distanceDeLaForetM(monde(), scierie, rang) < distanceDeLaForetM(monde(), scierie, plus) ? rang : plus), 0);
    return secteurDe(proche);
  }

  function destination(lire: LireModule, secteurDe: (unite: number) => Secteur): (acheteur: string, bois: BoisEnChemin) => TransportPrevu['vers'] {
    const { joueur, scieries, negociants } = monde();
    const siennes = scieriesDuJoueur(lire, monde());
    const secteurs = new Map(scieries.map((s) => [s.rang, secteurDeLaScierie(s, secteurDe)]));
    return (acheteur, bois) => {
      if (negociants.includes(acheteur)) return 'hors_du_bassin';
      const scierie = acheteur === joueur ? scierieDestinataire(siennes, bois, monde()) : scieries.find((s) => s.id === acheteur);
      return scierie === undefined || scierie === null ? null : secteurs.get(scierie.rang)!;
    };
  }

  return function previsionsDeTransport(contexte: ContexteDePrevision, ventes: BoisPrevu[]): TransportPrevu[] {
    const { lire, jourDeJeu: jour } = contexte;
    const mois = moisAVenir(jour, MOIS_DE_TRANSPORT);
    const secteurDe = creerSecteurs(monde());
    const versOu = destination(lire, secteurDe);
    const prevus = new Map<string, TransportPrevu>();
    const ajouter = (bois: Omit<TransportPrevu, 'voyages'>, essence: string) => {
      const cle = `${bois.mois}|${bois.de}|${bois.vers}|${bois.aMoi}`;
      const connu = prevus.get(cle) ?? { ...bois, volumeM3: 0, voyages: 0 };
      connu.volumeM3 += bois.volumeM3;
      connu.voyages += bois.volumeM3 / monde().essences[essence].chargeCamionM3;
      prevus.set(cle, connu);
    };
    const aMoi = (acheteur: string) => acheteur === monde().joueur;
    const { lots, attente } = lire<EtatDesStocks>('stocks');
    const departs = creerDeparts(attente, jour, MOIS_DE_TRANSPORT);
    // Le mien est montré dès qu'il est au bord de la route ; celui des autres attend son camion comme d'ordinaire.
    const mettreAuBordDeLaRoute = (bois: Omit<TransportPrevu, 'voyages'>, essence: string) => {
      if (bois.aMoi) ajouter(bois, essence);
      else for (const { rang, part } of departs(bois.mois)) ajouter({ ...bois, mois: rang, volumeM3: bois.volumeM3 * part }, essence);
    };

    for (const lot of lots) {
      if (lot.emplacement.type !== 'bord_de_route' || lot.unite < 0) continue;
      mettreAuBordDeLaRoute({ mois: 0, de: secteurDe(lot.unite), vers: versOu(lot.proprietaire, lot), aMoi: aMoi(lot.proprietaire), volumeM3: versM3(lot.volume) }, lot.essence);
    }

    const bois = new Map(lire<EtatDeLExploitation>('exploitation').bois.map((b) => [b.id, b]));
    const fin = moisPlusTard(mois[0], MOIS_DE_TRANSPORT);
    for (const { jour: le, sorties } of chantiers.journeesAVenir(lire, jour, fin - 1 - jour)) {
      const rang = mois.filter((debut) => debut <= le).length - 1;
      for (const { chantier, volume } of sorties) {
        const b = bois.get(chantier)!;
        const total = b.composants.reduce((s, c) => s + c.volume, 0);
        // Le bois d'industrie se vend au bord de la route : son acheteur vient le prendre.
        for (const c of b.composants.filter(({ usage }) => usage === 'sciage')) {
          mettreAuBordDeLaRoute({ mois: rang, de: secteurDe(b.unite), vers: versOu(b.acheteur, b), aMoi: aMoi(b.acheteur), volumeM3: versM3((volume * c.volume) / total) }, c.essence);
        }
      }
    }

    const file = joursDeFile(lire, p);
    for (const { mois: vendu, secteur, essence, aScierM3 } of ventes) {
      const coupeLe = Math.max(moisPlusTard(mois[0], vendu), jour) + file;
      if (coupeLe < fin) mettreAuBordDeLaRoute({ mois: mois.filter((debut) => debut <= coupeLe).length - 1, de: secteur, vers: null, aMoi: false, volumeM3: aScierM3 }, essence);
    }

    return [...prevus.values()].map((t) => {
      if (t.aMoi) return t;
      const flou = facteurDeFlou(`transport:${t.de}:${t.vers}`, mois[t.mois], contexte, monde(), p);
      return { ...t, volumeM3: t.volumeM3 * flou, voyages: t.voyages * flou };
    });
  };
}
