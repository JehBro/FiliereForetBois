// Module « depot_du_joueur » : un endroit à soi pour garder du bois rond entre la forêt et la
// scierie (D-0015, D-0105, D-0330). Au bord d'une route revêtue, les camions y accèdent toute
// l'année ; il est gardé, rien ne s'y vole.
//
// Le bois lui-même est tenu par le module des stocks ; ici, le dépôt et ce qu'il coûte.

import { depuisEuros, type Centimes } from '../argent/argent';
import { creerCatalogue } from '../economie/catalogue';
import { versM3, type Volume } from '../foret/grandeurs';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import type { Consigne } from '../supply/consignes';
import { coutDeManutentionAuDepot, delaiDAutorisationDuDepot } from '../supply/depot';
import { estPremierJourDuMois } from '../temps/calendrier';
import type { LireModule } from './commandes-de-foret';
import type { Monde } from './monde';
import { annoncer, EXTERIEUR, payer } from './ordres';
import type { EtatDesStocks, LotDeBois } from './stocks-et-transport';

export type SorteDeDepot = 'sec' | 'arrose';

export interface DepotDuJoueur {
  sorte: SorteDeDepot;
  capaciteM3: number;
  // Rang de son emplacement parmi ceux du bassin.
  site: number;
  achete: { jour: number; prix: Centimes };
  // Un grand dépôt attend son autorisation (D-0330 P2).
  ouvreLe: number;
}

export interface EtatDuDepot {
  depot: DepotDuJoueur | null;
}

export interface CommandeDeDepot {
  type: 'construire_un_depot';
  sorte: SorteDeDepot;
  capaciteM3: number;
  site: number;
}

export type RefusDeDepot = 'depot_existant' | 'capacite_hors_bornes' | 'emplacement_impossible' | 'tresorerie_insuffisante';

export const MODULE_DU_DEPOT = 'depot_du_joueur';
// Un joueur n'a qu'un dépôt : les lots qui y sont portent toujours ce numéro.
export const NUMERO_DU_DEPOT = 1;

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier

export const depotDuJoueur = (lire: LireModule): DepotDuJoueur | null => lire<EtatDuDepot>(MODULE_DU_DEPOT).depot;

export const estAuDepot = (lot: LotDeBois): boolean => lot.emplacement.type === 'depot';

// D-0330 P3 : la consigne C4 dit où vont les camions. Éteinte, tout va à la scierie.
export interface Enlevements {
  priorite: string;
  destination: 'scierie' | 'depot';
}

export function enlevementsDeLaConsigne(consignes: Consigne[]): Enlevements {
  const { active, parametres } = consignes.find((c) => c.code === 'C4')!;
  return { priorite: parametres.priorite as string, destination: active && parametres.destination === 'depot' ? 'depot' : 'scierie' };
}

export function lireCommandeDeDepot(recu: unknown): CommandeDeDepot | null {
  const { type, sorte, capaciteM3, site } = (recu ?? {}) as Record<string, unknown>;
  if (type !== 'construire_un_depot' || (sorte !== 'sec' && sorte !== 'arrose')) return null;
  return Number.isSafeInteger(capaciteM3) && Number.isSafeInteger(site) ? { type, sorte, capaciteM3: capaciteM3 as number, site: site as number } : null;
}

export function creerReglesDuDepot(p: Parametres) {
  const catalogue = creerCatalogue(p);
  const arrosage = lireTable(p, 'cout_arrosage');
  const duArrosage = (nom: string) => valeurDeLaTable(arrosage, nom, 'cout_arrosage');
  const delaiMois = lireNombre(p, 'delai_autorisation_depot');
  const seuilM3 = lireNombre(p, 'seuil_autorisation_depot_m3');
  const manutention = lireNombre(p, 'cout_manutention_depot');
  const gardeParAn: Record<SorteDeDepot, number> = { sec: lireNombre(p, 'cout_depot_sec'), arrose: duArrosage('fonctionnement_par_an') };

  return {
    capaciteMaxM3: lireNombre(p, 'capacite_depot'),
    seuilM3,
    delaiMois,

    prix: (sorte: SorteDeDepot, capaciteM3: number): Centimes => catalogue.prixDuDepot(capaciteM3) + (sorte === 'arrose' ? depuisEuros(duArrosage('installation') * capaciteM3) : 0),

    delaiJours: (capaciteM3: number): number => Math.round((delaiDAutorisationDuDepot(capaciteM3, seuilM3, delaiMois) * JOURS_PAR_AN) / MOIS_PAR_AN),

    // Ce que coûte un m³ : poser, garder un an, reprendre.
    parM3: (sorte: SorteDeDepot) => ({
      entree: depuisEuros(coutDeManutentionAuDepot(1, manutention)),
      garde: depuisEuros(gardeParAn[sorte]),
      sortie: depuisEuros(coutDeManutentionAuDepot(1, manutention) + (sorte === 'arrose' ? duArrosage('destockage') : 0)),
    }),
  };
}

export const volumeAuDepot = (lots: LotDeBois[]): Volume => lots.filter(estAuDepot).reduce((s, l) => s + l.volume, 0);

export function creerVerificationDuDepot(monde: () => Monde, p: Parametres, disponible: (lire: LireModule) => Centimes) {
  const regles = creerReglesDuDepot(p);
  return function refus({ sorte, capaciteM3, site }: CommandeDeDepot, lire: LireModule): RefusDeDepot | null {
    if (depotDuJoueur(lire) !== null) return 'depot_existant';
    if (capaciteM3 < 1 || capaciteM3 > regles.capaciteMaxM3) return 'capacite_hors_bornes';
    if (monde().sitesDeDepot[site] === undefined) return 'emplacement_impossible';
    return regles.prix(sorte, capaciteM3) > disponible(lire) ? 'tresorerie_insuffisante' : null;
  };
}

export function creerDepotDuJoueur(monde: () => Monde, p: Parametres, refus: ReturnType<typeof creerVerificationDuDepot>): ModuleDuNoyau {
  const regles = creerReglesDuDepot(p);

  function construire({ sorte, capaciteM3, site }: CommandeDeDepot, contexte: ContexteDePas): EtatDuDepot {
    const { jourDeJeu } = contexte;
    const prix = regles.prix(sorte, capaciteM3);
    payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant: prix, motif: { poste: 'achat_de_depot' } });
    const depot: DepotDuJoueur = { sorte, capaciteM3, site, achete: { jour: jourDeJeu, prix }, ouvreLe: jourDeJeu + regles.delaiJours(capaciteM3) };
    annoncer(contexte, { unite: null, nom: depot.ouvreLe === jourDeJeu ? 'depot_ouvert' : 'depot_a_autoriser', montant: prix });
    return { depot };
  }

  // Le premier du mois, ce que coûte le bois gardé.
  function payerLaGarde({ sorte }: DepotDuJoueur, contexte: ContexteDePas): void {
    const m3 = versM3(volumeAuDepot(contexte.lire<EtatDesStocks>('stocks').lots));
    const montant = Math.round((m3 * regles.parM3(sorte).garde) / MOIS_PAR_AN);
    if (montant > 0) payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant, motif: { poste: 'depot' } });
  }

  return {
    nom: MODULE_DU_DEPOT,
    rythme: 'jour',
    etape: 'reglementation',
    etatInitial: (): EtatDuDepot => ({ depot: null }),
    agir(etat, contexte) {
      const { depot } = etat as EtatDuDepot;
      if (depot === null) return etat;
      if (depot.ouvreLe === contexte.jourDeJeu) annoncer(contexte, { unite: null, nom: 'depot_ouvert' });
      if (estPremierJourDuMois(contexte.jourDeJeu)) payerLaGarde(depot, contexte);
      return etat;
    },
    // Le contenu a été lu à la réception (lireCommandeDeDepot).
    appliquerCommande(etat, commande: CommandeDatee, contexte) {
      const demande = commande as unknown as CommandeDeDepot;
      if (refus(demande, contexte.lire) === null) return construire(demande, contexte);
      annoncer(contexte, { unite: null, nom: 'commande_sans_effet' });
      return etat;
    },
  };
}
