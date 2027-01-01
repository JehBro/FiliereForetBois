// Les négociants exportateurs du bassin (D-0145, D-0220, D-0336, D-0340, D-0345). Ils achètent du bois
// au bord de la route quand les scieries n'en veulent pas, enchérissent en séance, et envoient leur bois
// en conteneurs vers un port hors du bassin.
//
// Un négoce à marge mince : aux prix de départ, le trajet mange la marge et ils n'achètent presque rien.
// On les attend quand le prix local s'effondre (D-0345 P4).

import type { Centimes } from '../argent/argent';
import { disponible } from '../bots/comptes';
import { creerDebouchesExterieurs, type QualiteDeGrume } from '../bots/debouches-exterieurs';
import { capaciteConteneurM3, empotageAuM3, parametresDesDeparts, partir, peutReserverUnDepart, repartirAchat, reserver, urgence, valeurAuM3, type DepartDeConteneurs } from '../bots/departs';
import { limiteNegociant } from '../bots/limites';
import { choisirLots, offreSousPli } from '../bots/seance';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import type { ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import type { ClasseQualite } from '../supply/stocks';
import { enPeriodeHumide } from './arrets-de-chantier';
import type { ChoisirUnePreneuse } from './bois-faconne';
import type { EtatDeLExploitation } from './chantiers';
import type { LireModule } from './commandes-de-foret';
import { volumeTotal, type Composant } from './coupes';
import { creerExterieurDuBassin } from './exterieur-du-bassin';
import { acheteurs, estPublic, type LotSurPied } from './marche-du-bois';
import type { Monde } from './monde';
import { EXTERIEUR, payer, tresorerieLibre } from './ordres';
import type { EtatDesStocks, LotDeBois } from './stocks-et-transport';
import type { QualiteSciable } from './valeurs';

const MODULE_DES_NEGOCIANTS = 'negociants';
const PORT = 'exterieur';
const QUALITES: QualiteSciable[] = ['Q1', 'Q2', 'Q3'];
// D-0340 P2.
const LETTRES: Record<ClasseQualite, QualiteDeGrume> = { Q1: 'A', Q2: 'B', Q3: 'C', rebut: 'D' };

export interface EtatDesNegociants {
  // Le départ réservé de chacun, et sa date ; absent tant qu'il n'a pas de quoi remplir un conteneur.
  dates: Record<string, number>;
}

export function creerNegociants(monde: () => Monde, p: Parametres) {
  const reglage = parametresDesDeparts(p);
  const exterieur = creerExterieurDuBassin(monde, p);
  const debouches = creerDebouchesExterieurs(p);
  const rapportDuChene = lireNombre(p, 'rapport_export_interieur_chene');
  const margeCible = lireNombre(p, 'marge_cible_negociant');

  const capaciteM3 = (essence: string): number => capaciteConteneurM3(monde().essences[essence].densiteKgM3, reglage);

  // Un conteneur porte plus de m³ d'un bois léger : la place se compte en conteneurs, pas en m³.
  const enConteneurs = (bois: { essence: string; volume: Volume }[]): number => bois.reduce((s, b) => s + versM3(b.volume) / capaciteM3(b.essence), 0);

  const prixAuPortM3 = (essence: string, qualite: ClasseQualite, jour: number): Centimes => debouches.prixExterieur(exterieur.prixAuPortM3(essence, qualite, jour), essence, LETTRES[qualite], rapportDuChene);

  const sonBoisCoupe = (negociant: string, lire: LireModule): LotDeBois[] =>
    lire<EtatDesStocks>('stocks').lots.filter((l) => l.proprietaire === negociant && l.emplacement.type === 'bord_de_route').sort((a, b) => a.jourAbattage - b.jourAbattage || a.id - b.id);

  const enForet = (negociant: string, lire: LireModule): Composant[] =>
    lire<EtatDeLExploitation>('exploitation').bois.filter((b) => b.acheteur === negociant).flatMap((b) => b.composants.filter((c) => c.usage === 'sciage'));

  // Ce que chacun peut encore acheter : son argent, et deux départs de stock au plus (D-0221).
  function situations(contexte: ContexteDePas) {
    const { lire, jourDeJeu } = contexte;
    return monde().negociants.map((id) => {
      const auBord = enConteneurs(sonBoisCoupe(id, lire));
      const dateDepart = lire<EtatDesNegociants>(MODULE_DES_NEGOCIANTS).dates[id];
      const depart = dateDepart === undefined ? null : { ...departCharge(auBord, jourDeJeu), dateDepart };
      return {
        id,
        presse: depart === null ? 0 : urgence(depart, jourDeJeu, reglage),
        resteConteneurs: reglage.stockMaxNegociantDeparts * reglage.nbConteneursDepart - auBord - enConteneurs(enForet(id, lire)),
        caisse: disponible(tresorerieLibre(contexte, monde(), id, Infinity), 0, 0),
      };
    });
  }

  // Un départ se compte ici en conteneurs pleins : la capacité de chacun vaut 1.
  const departCharge = (conteneurs: number, jour: number): DepartDeConteneurs => repartirAchat(reserver(PORT, jour, 1, reglage), conteneurs).depart;

  // Le bois d'un arbre mort compte son âge depuis sa mort.
  const boisDeLaCrise = ({ essence, jourAbattage, attaque }: LotDeBois) => ({ essence, mortLe: jourAbattage, attaque });

  // `aideM3` : ce que l'État paie du trajet, pour le bois d'une crise (D-0369 P3, D-0216 P5).
  function limiteM3(essence: string, qualite: QualiteSciable, presse: number, aideM3: Centimes, jour: number): Centimes {
    const prix = prixAuPortM3(essence, qualite, jour);
    return limiteNegociant(prix, exterieur.transportAuPortM3(essence) - aideM3, empotageAuM3(capaciteM3(essence), reglage), prix * margeCible, presse);
  }

  function limiteDuLotM3(lot: LotSurPied, presse: number, jour: number): Centimes {
    const total = lot.composants.reduce((s, c) => {
      const { prixIndustrieM3, qualites: moyennes } = monde().essences[c.essence];
      if (c.usage === 'industrie') return s + versM3(c.volume) * prixIndustrieM3;
      const qualites = c.qualites ?? moyennes;
      const aideM3 = exterieur.aideJusquAuPortM3(c, jour);
      return s + versM3(c.volume) * (QUALITES.reduce((m, q) => m + qualites[q] * limiteM3(c.essence, q, presse, aideM3, jour), 0) + qualites.rebut * prixIndustrieM3);
    }, 0);
    return Math.round(total / versM3(volumeTotal(lot.composants))) - lot.exploitationM3;
  }

  const aExporter = (lot: LotSurPied) => lot.composants.filter((c) => c.usage === 'sciage');

  // D-0336 P3 : un lot public sur pied mêle toutes les qualités, donc du chêne réservé aux scieries.
  function interesse(lot: LotSurPied): boolean {
    const vendeur = estPublic(lot, monde()) ? 'publique' : 'prive';
    const bois = aExporter(lot);
    return bois.length > 0 && bois.every((c) => monde().essences[c.essence].scie !== undefined && QUALITES.every((q) => debouches.negociantPeutAcheter(c.essence, LETTRES[q], vendeur)));
  }

  return {
    // Ce que le port lui paierait de ce bois, une fois rendu et empoté.
    valeurAuDepart: (lot: LotDeBois, jour: number): Centimes =>
      Math.round(versM3(lot.volume) * valeurAuM3(prixAuPortM3(lot.essence, lot.qualite, jour), exterieur.transportAuPortM3(lot.essence), capaciteM3(lot.essence), reglage)),

    // Le bois coupé dont aucune scierie ne veut, au prix du jour.
    preneurs(contexte: ContexteDePas): ChoisirUnePreneuse {
      const candidats = situations(contexte);
      return (lot, prix) => {
        const estAuJoueur = lot.proprietaire === monde().joueur;
        if (!debouches.negociantPeutAcheter(lot.essence, LETTRES[lot.qualite], estAuJoueur ? 'joueur' : 'publique')) return null;
        const conteneurs = enConteneurs([lot]);
        const aideM3 = exterieur.aideJusquAuPortM3(boisDeLaCrise(lot), contexte.jourDeJeu);
        const preneur = candidats.find((c) => c.resteConteneurs >= conteneurs && c.caisse >= prix && limiteM3(lot.essence, lot.qualite as QualiteSciable, c.presse, aideM3, contexte.jourDeJeu) * versM3(lot.volume) >= prix);
        if (preneur === undefined) return null;
        preneur.resteConteneurs -= conteneurs;
        preneur.caisse -= prix;
        return { acheteur: preneur.id };
      };
    },

    offrirEnSeance(catalogue: LotSurPied[], { plancherObserveM3, affiches }: { plancherObserveM3: (lot: LotSurPied) => number; affiches: Map<number, number> }, contexte: ContexteDePas): void {
      const interessants = catalogue.filter(interesse);
      for (const { id, presse, resteConteneurs, caisse } of situations(contexte)) {
        const auLot = (prixM3: number, lot: LotSurPied): Centimes => Math.round(prixM3 * versM3(lot.volumeAnnonce));
        const candidats = interessants.flatMap((lot) => {
          const limite = limiteDuLotM3(lot, presse, contexte.jourDeJeu);
          const offre = offreSousPli(limite, plancherObserveM3(lot), lireNombre(p, 'concurrents_depart'));
          return offre <= 0 ? [] : [{ lot: lot.id, limite: auLot(limite, lot), offre: auLot(offre, lot), offreBasse: offre < affiches.get(lot.id)!, volumeM3: enConteneurs(aExporter(lot)) }];
        });
        // Sa place se compte en conteneurs.
        for (const choisi of choisirLots(candidats, caisse, resteConteneurs)) {
          contexte.ordonner('marche', { type: 'offrir', offre: { acheteur: acheteurs(monde()).indexOf(id), lot: choisi, montantCentimes: candidats.find((c) => c.lot === choisi)!.offre } });
        }
      }
    },

    module: {
      nom: MODULE_DES_NEGOCIANTS,
      rythme: 'jour',
      etape: 'bots',
      etatInitial: (): EtatDesNegociants => ({ dates: {} }),
      agir(etat, contexte): EtatDesNegociants {
        const { lire, jourDeJeu } = contexte;
        const dates: Record<string, number> = {};
        for (const id of monde().negociants) {
          // Un camion ne va pas chercher le bois resté sur une piste en période humide.
          const lots = sonBoisCoupe(id, lire).filter((l) => l.surPiste === undefined || !enPeriodeHumide(lire, monde(), jourDeJeu));
          const conteneurs = enConteneurs(lots);
          const date = (etat as EtatDesNegociants).dates[id];
          if (date === undefined) {
            if (peutReserverUnDepart(conteneurs, 1)) dates[id] = reserver(PORT, jourDeJeu, 1, reglage).dateDepart;
            continue;
          }
          if (jourDeJeu < date) {
            dates[id] = date;
            continue;
          }
          const depart = { ...departCharge(conteneurs, jourDeJeu), dateDepart: date };
          const { coutConteneursVides, conteneursVides, suivant } = partir(depart, jourDeJeu, reglage, Math.max(0, conteneurs - depart.chargeM3));
          expedier(id, lots, (depart.conteneurs - conteneursVides) * reglage.coutEmpotage + coutConteneursVides, contexte);
          if (suivant !== null) dates[id] = suivant.dateDepart;
        }
        return { dates };
      },
    } satisfies ModuleDuNoyau,
  };

  // Les plus anciens d'abord, jusqu'au dernier conteneur ; le reste attend le départ suivant.
  function expedier(negociant: string, lots: LotDeBois[], frais: Centimes, contexte: ContexteDePas): void {
    let place = reglage.nbConteneursDepart;
    let recette = 0;
    let transport = 0;
    let aide = 0;
    const prises: { lot: number; volume: Volume }[] = [];
    for (const lot of lots) {
      const volume = Math.min(lot.volume, depuisM3(place * capaciteM3(lot.essence)));
      if (volume <= 0) continue;
      place = Math.max(0, place - enConteneurs([{ essence: lot.essence, volume }]));
      prises.push({ lot: lot.id, volume });
      recette += versM3(volume) * prixAuPortM3(lot.essence, lot.qualite, contexte.jourDeJeu);
      transport += versM3(volume) * exterieur.transportAuPortM3(lot.essence);
      aide += versM3(volume) * exterieur.aideJusquAuPortM3(boisDeLaCrise(lot), contexte.jourDeJeu);
    }
    if (prises.length > 0) contexte.ordonner('stocks', { type: 'expedier', prises });
    payer(contexte, { de: EXTERIEUR, vers: negociant, montant: Math.round(recette) + Math.round(aide) });
    payer(contexte, { de: negociant, vers: EXTERIEUR, montant: Math.round(transport) + frais });
  }
}
