// Les scieries se préparent à la période humide (D-0332 point 5) : leur cible de stock monte avant la
// saison d'hiver, et le bois bloqué en forêt ne compte plus comme disponible.

import { cibleDeStockAvantLHiver, stockDisponible } from '../bots/vie-des-scieries';
import { versM3 } from '../foret/grandeurs';
import type { Parametres } from '../parametres';
import { joursParAnnee, longueurDuMois, moduloPositif } from '../temps/calendrier';
import { enPeriodeHumide } from './arrets-de-chantier';
import { joursDeFile, type EtatDeLExploitation } from './chantiers';
import type { LireModule } from './commandes-de-foret';
import { volumeTotal } from './coupes';
import { periodeDHiver, type Monde } from './monde';
import type { EtatDesStocks } from './stocks-et-transport';

export function creerPreparationDeLHiver(monde: () => Monde, p: Parametres, joursDeStockCible: number) {
  function joursAvantLaSaison(jour: number): number {
    const { moisDeDebut } = periodeDHiver(p);
    let debut = 0;
    for (let mois = 1; mois < moisDeDebut; mois++) debut += longueurDuMois(mois);
    return moduloPositif(debut - jour, joursParAnnee());
  }

  // Acheter, attendre une équipe, faire un stock : il faut s'y prendre d'avance.
  const ilEstTemps = (lire: LireModule, jour: number): boolean => !enPeriodeHumide(lire, monde(), jour) && joursAvantLaSaison(jour) <= joursDeStockCible + joursDeFile(lire, p);

  const enForet = (acheteur: string, lire: LireModule) =>
    lire<EtatDeLExploitation>('exploitation').bois.filter((b) => b.acheteur === acheteur).reduce((s, b) => s + volumeTotal(b.composants.filter((c) => c.usage === 'sciage')), 0);
  const auBordDesRoutes = (acheteur: string, lire: LireModule) => lire<EtatDesStocks>('stocks').lots.filter((l) => l.proprietaire === acheteur && l.emplacement.type !== 'stock_entree');

  // Part de ses achats pas encore livrés qui resterait en forêt : le bois sur une piste, et tout ce qui
  // n'est pas coupé, puisqu'aucun chantier ne travaille alors. Sans achat en cours, tout serait à couper.
  function partBloquable(acheteur: string, lire: LireModule): number {
    const coupes = auBordDesRoutes(acheteur, lire);
    const somme = (lots: typeof coupes) => lots.reduce((s, l) => s + l.volume, 0);
    const bloquable = somme(coupes.filter((l) => l.surPiste)) + enForet(acheteur, lire);
    const total = somme(coupes.filter((l) => !l.surPiste)) + bloquable;
    return total === 0 ? 1 : bloquable / total;
  }

  return {
    cibleM3(acheteur: string, consommationJourM3: number, lire: LireModule, jour: number): number {
      const deBase = consommationJourM3 * joursDeStockCible;
      if (!ilEstTemps(lire, jour)) return deBase;
      const { dureeMin, dureeMax } = periodeDHiver(p);
      return cibleDeStockAvantLHiver(deBase, consommationJourM3, [dureeMin, dureeMax], partBloquable(acheteur, lire));
    },

    // Son bois coupé, moins ce qu'aucun camion ne peut aller chercher aujourd'hui.
    stockDisponibleM3(acheteur: string, lire: LireModule, jour: number): number {
      const siens = lire<EtatDesStocks>('stocks').lots.filter((l) => l.proprietaire === acheteur);
      const somme = (lots: typeof siens) => versM3(lots.reduce((s, l) => s + l.volume, 0));
      return stockDisponible(somme(siens), enPeriodeHumide(lire, monde(), jour) ? somme(siens.filter((l) => l.surPiste)) : 0);
    },
  };
}
