// Chantiers qu'un ETF bot prend (D-0235). Il n'y a pas de file commune arbitrée par
// le jeu : chaque ETF ordonne ses demandes avec son moule (D-0184).

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { lireNombre, lireValeur, type Parametres } from '../parametres';
import { selonLaMemoireDeRelation } from './limites';

export interface ChantierDemande {
  id: string;
  client: number;
  sousContratAnnuel: boolean;
  prixParJourEquipe: number;
  coutParJourEquipe: number;
  jourDeDemande: number;
  annulationsRetenues: number;
}

// E1 : d'abord les clients sous contrat annuel ; puis le gain par jour d'équipe
// (prix − coût, déplacement compris) ; à égalité, le plus ancien demandé.
// E3 : un client qui annule souvent voit son gain réduit comme l'urgence du transporteur (D-0222).
// Le client n'entre pas dans l'ordre : le joueur et les bots sont traités de la même façon.
export function ordreDesChantiers(chantiers: ChantierDemande[], effetAnnulation: number): string[] {
  const gain = (c: ChantierDemande) =>
    selonLaMemoireDeRelation(c.prixParJourEquipe - c.coutParJourEquipe, c.annulationsRetenues, effetAnnulation);
  return [...chantiers]
    .sort((a, b) => {
      if (a.sousContratAnnuel !== b.sousContratAnnuel) return a.sousContratAnnuel ? -1 : 1;
      if (gain(a) !== gain(b)) return gain(b) - gain(a);
      return a.jourDeDemande - b.jourDeDemande;
    })
    .map((c) => c.id);
}

// E4 : un joueur exploitant qui possède ses machines n'est limité que par ses équipes.
export function passeParLaFile(possedeSesMachines: boolean): boolean {
  return !possedeSesMachines;
}

// E5 (proposition non sourcée retenue) : des ETF d'autres régions arrivent
// delai_renfort_etf jours après que la file a dépassé seuil_file_renfort_mois.
export function renfortsPresents(fileEnMois: number, seuilMois: number, joursDepuisLeDepassement: number, delaiJours: number): boolean {
  return fileEnMois > seuilMois && joursDepuisLeDepassement >= delaiJours;
}

// D-0288 P8 : une équipe par ETF, puis une de plus à tour de rôle jusqu'à couvrir la récolte
// de référence et sa marge.
export function equipesDeDepart(nombreDETF: number, capaciteParEquipeM3: number, recolteDeReferenceM3: number, marge: number): number[] {
  if (!(nombreDETF > 0) || !(capaciteParEquipeM3 > 0)) throw new RangeError('il faut au moins un ETF et une capacité positive');
  const voulues = Math.max(nombreDETF, Math.ceil((recolteDeReferenceM3 * (1 + marge)) / capaciteParEquipeM3));
  return Array.from({ length: nombreDETF }, (_, rang) => Math.floor(voulues / nombreDETF) + (rang < voulues % nombreDETF ? 1 : 0));
}

// D-0297 P1 : juste assez d'équipes pour que la file ne dépasse plus le seuil. La file se
// compte en mois de travail des équipes présentes.
export function equipesDeRenfort(fileEnMois: number, equipesDuBassin: number, seuilMois: number): number {
  return Math.max(0, Math.ceil((fileEnMois * equipesDuBassin) / seuilMois) - equipesDuBassin);
}

export function renfortsRepartent(fileEnMois: number, seuilDepartMois: number): boolean {
  return fileEnMois < seuilDepartMois;
}

export function prixAvecRenfort(prixDuChantier: Centimes, surcout: number): Centimes {
  return prixDuChantier + appliquerTaux(prixDuChantier, tauxEnDixMilliemes(surcout));
}

// D-0385 : l'équipe vient d'une autre région exprès pour ce chantier, donc les autres gardent leur tour.
export function avancerUnChantier(prix: Centimes, surcout: number, jourDeLaDemande: number, delaiJours: number): { prix: Centimes; debut: number; autresChantiersRetardes: boolean } {
  return { prix: prixAvecRenfort(prix, surcout), debut: jourDeLaDemande + delaiJours, autresChantiersRetardes: false };
}

// D-0386 : un chantier ne s'avance qu'une fois.
export const peutEtreAvance = (dejaAvance: boolean): boolean => !dejaAvance;

// D-0300 P2 et P3 : une équipe au câble au plus par bassin, dans quelques régions seulement.
export function creerCable(p: Parametres) {
  const regions = lireValeur(p, 'regions_avec_cable') as string[];
  const maximum = lireNombre(p, 'nb_max_equipes_cable_bassin');
  return { equipesAuCable: (region: string): number => (regions.includes(region) ? maximum : 0) };
}

export function volumeAuCableMisEnVente(volumeProposeM3: number, capaciteAnnuelleM3: number, equipesAuCable: number): number {
  return Math.min(volumeProposeM3, capaciteAnnuelleM3 * equipesAuCable);
}
