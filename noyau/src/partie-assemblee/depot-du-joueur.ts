// Les dépôts de bois du joueur (D-0015, D-0105, D-0330, D-0333) : ce qu'ils sont, ce qu'ils coûtent
// et ce qu'ils tiennent. Un dépôt, c'est un terrain et un peu d'équipement.
//
// - Hors forêt, au bord d'une route publique : le terrain s'achète, les camions y portent le bois, il est gardé.
// - En forêt, dans une parcelle du joueur au bord d'une route empierrée : le terrain sort de la
//   production, le débardeur y pose le bois lui-même, et personne ne le garde.
//
// Dans les deux cas un grumier y accède toute l'année. Le bois est tenu par le module des stocks.

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { dureesDepuis, entretienMensuelDeLaDesserte, prixDOccasion, valeurComptable } from '../economie/actifs';
import { capaciteDUnePlaceSelonSaSurface, coutDUnDepot, prixDuTerrain, type TerrainDeDepot } from '../economie/depot';
import type { Volume } from '../foret/grandeurs';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import type { Consigne } from '../supply/consignes';
import { coutDeManutentionAuDepot, delaiDAutorisationDuDepot } from '../supply/depot';
import type { LireModule } from './commandes-de-foret';
import { distanceDeLaForetM, type Monde } from './monde';
import type { LotDeBois } from './stocks-et-transport';

export type SorteDeDepot = 'sec' | 'arrose';

// Rang d'un terrain à vendre du bassin, ou d'une parcelle du joueur.
export type LieuDuDepot = { site: number } | { unite: number };

// Une surface empierrée, et arrosée si le dépôt l'est.
export interface Amenagement {
  surfaceM2: number;
  achete: { jour: number; prix: Centimes };
  // Ce que l'État en a payé, s'il en a payé une part.
  aide?: Centimes;
  // Un grand dépôt attend son autorisation (D-0330 P2).
  ouvreLe: number;
}

export interface DepotDuJoueur {
  id: number;
  sorte: SorteDeDepot;
  lieu: LieuDuDepot;
  // Terrain acheté, dont une part peut rester en réserve pour agrandir ; en forêt, la surface empierrée.
  terrainM2: number;
  foncier: Centimes;
  amenagements: Amenagement[];
}

// Une piste changée en route empierrée jusqu'à une parcelle du joueur (D-0332 P2).
export interface Renforcement {
  unite: number;
  metres: number;
  achete: { jour: number; prix: Centimes };
}

export interface EtatDesDepots {
  // Numéro du dernier dépôt : un numéro ne sert qu'une fois.
  dernierDepot: number;
  depots: DepotDuJoueur[];
  renforcements: Renforcement[];
}

export const MODULE_DU_DEPOT = 'depot_du_joueur';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier

export const depotsDuJoueur = (lire: LireModule): DepotDuJoueur[] => lire<EtatDesDepots>(MODULE_DU_DEPOT).depots;
export const renforcementsDuJoueur = (lire: LireModule): Renforcement[] => lire<EtatDesDepots>(MODULE_DU_DEPOT).renforcements;

export const parcelleDuDepot = ({ lieu }: DepotDuJoueur): number | null => ('unite' in lieu ? lieu.unite : null);

export const estAuDepot = (lot: LotDeBois): boolean => lot.emplacement.type === 'depot';
export const depotDuLot = ({ emplacement }: LotDeBois): number | null => (emplacement.type === 'depot' ? emplacement.depot : null);
export const volumeAuDepot = (lots: LotDeBois[], id: number): Volume => lots.reduce((s, l) => (depotDuLot(l) === id ? s + l.volume : s), 0);

export const surfaceAmenageeM2 = ({ amenagements }: DepotDuJoueur): number => amenagements.reduce((s, a) => s + a.surfaceM2, 0);
// Ce qu'il tient déjà, sans la partie qui attend son autorisation.
export const capaciteOuverteM3 = ({ amenagements }: DepotDuJoueur, jour: number, stockParM2: number): number =>
  capaciteDUnePlaceSelonSaSurface(amenagements.filter((a) => a.ouvreLe <= jour).reduce((s, a) => s + a.surfaceM2, 0), stockParM2);

// D-0330 P3 : la consigne C4 dit où vont les camions. Éteinte, tout va à la scierie.
export interface Enlevements {
  priorite: string;
  destination: 'scierie' | 'depot';
}

export function enlevementsDeLaConsigne(consignes: Consigne[]): Enlevements {
  const { active, parametres } = consignes.find((c) => c.code === 'C4')!;
  return { priorite: parametres.priorite as string, destination: active && parametres.destination === 'depot' ? 'depot' : 'scierie' };
}

export function creerReglesDuDepot(p: Parametres) {
  const arrosage = lireTable(p, 'cout_arrosage');
  const duArrosage = (nom: string) => valeurDeLaTable(arrosage, nom, 'cout_arrosage');
  const delaiMois = lireNombre(p, 'delai_autorisation_depot');
  const seuilM3 = lireNombre(p, 'seuil_autorisation_depot_m3');
  const manutention = lireNombre(p, 'cout_manutention_depot');
  const gardeParAn: Record<SorteDeDepot, number> = { sec: lireNombre(p, 'cout_depot_sec'), arrose: duArrosage('fonctionnement_par_an') };
  const prix = {
    prixFoncierAgricoleHa: depuisEuros(lireNombre(p, 'prix_foncier_agricole_ha')),
    prixFoncierZoneActiviteM2: depuisEuros(lireNombre(p, 'prix_foncier_zone_activite_m2')),
    coutEmpierrementM2: depuisEuros(lireNombre(p, 'cout_empierrement_m2')),
  };
  const stockParM2 = lireNombre(p, 'stock_par_m2_place_depot');
  const capaciteM3 = (surfaceM2: number) => capaciteDUnePlaceSelonSaSurface(surfaceM2, stockParM2);
  const dureeAnnees = dureesDepuis(p).desserte;
  const tauxEntretienDesserte = lireNombre(p, 'entretien_desserte');
  const decoteOccasion = lireNombre(p, 'decote_occasion');
  const age = (jour: number, achete: number) => (jour - achete) / JOURS_PAR_AN;
  const comptableDe = (achete: Renforcement['achete'], jour: number): Centimes => valeurComptable(achete.prix, dureeAnnees, age(jour, achete.jour));
  // D-0376 P1 : l'aide compte comme un gain au rythme de l'usure du dépôt. Voici ce qui n'est pas encore compté.
  const aideACompter = ({ amenagements }: DepotDuJoueur, jour: number): Centimes =>
    amenagements.reduce((s, { aide = 0, achete }) => s + comptableDe({ prix: aide, jour: achete.jour }, jour), 0);
  const equipement = ({ amenagements }: DepotDuJoueur, jour: number): Centimes => amenagements.reduce((s, a) => s + comptableDe(a.achete, jour), 0);

  return {
    capaciteM3,
    capaciteMaxM3: lireNombre(p, 'capacite_depot'),
    seuilM3,
    delaiMois,

    prixDuTerrain: (terrainM2: number, terrain: TerrainDeDepot): Centimes => prixDuTerrain(terrainM2, terrain, prix),

    prixDeLAmenagement: (sorte: SorteDeDepot, surfaceM2: number): Centimes =>
      coutDUnDepot(surfaceM2, 'parcelle_du_joueur', prix).equipement + (sorte === 'arrose' ? depuisEuros(duArrosage('installation') * capaciteM3(surfaceM2)) : 0),

    // Selon ce que tiendra le dépôt entier.
    delaiJours: (surfaceTotaleM2: number): number => Math.round((delaiDAutorisationDuDepot(capaciteM3(surfaceTotaleM2), seuilM3, delaiMois) * JOURS_PAR_AN) / MOIS_PAR_AN),

    // Ce que coûte un m³ : poser, garder un an, reprendre. En forêt, le débardeur le pose, le grumier
    // le reprend, et personne ne le garde ; l'arrosage se paie partout.
    parM3: (sorte: SorteDeDepot, enForet: boolean) => ({
      entree: enForet ? 0 : depuisEuros(coutDeManutentionAuDepot(1, manutention)),
      garde: enForet && sorte === 'sec' ? 0 : depuisEuros(gardeParAn[sorte]),
      sortie: (enForet ? 0 : depuisEuros(coutDeManutentionAuDepot(1, manutention))) + (sorte === 'arrose' ? depuisEuros(duArrosage('destockage')) : 0),
    }),

    // D-0333 P1 : le terrain garde son prix, l'équipement s'use.
    equipementComptable: equipement,
    aideACompter,
    // Ce que donne l'acheteur d'occasion (D-0326 P5).
    reventeDeLEquipement: (depot: DepotDuJoueur, jour: number): Centimes => prixDOccasion(equipement(depot, jour), decoteOccasion),
    // D-0246 P7, D-0247 P6 : une part de ce qu'elle a coûté.
    entretienMensuelDeLaDesserte: (prix: Centimes): Centimes => entretienMensuelDeLaDesserte(prix, tauxEntretienDesserte),
    entretienDeLaDesserteParAn: (prix: Centimes): Centimes => appliquerTaux(prix, tauxEnDixMilliemes(tauxEntretienDesserte)),
    renforcementComptable: ({ achete }: Renforcement, jour: number): Centimes => comptableDe(achete, jour),
  };
}

// Par la route, de ce dépôt à une unité et à une scierie. Une place en forêt est au bord de la même
// route que sa parcelle.
export const distanceVersLaScierieM = (depot: DepotDuJoueur, rang: number, monde: Monde): number => {
  const parcelle = parcelleDuDepot(depot);
  return parcelle === null ? monde.distancesDuSite((depot.lieu as { site: number }).site).scieriesM[rang] : distanceDeLaForetM(monde, monde.scieries[rang], parcelle);
};
