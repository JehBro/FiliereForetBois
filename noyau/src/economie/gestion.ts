// Gestion déléguée (D-0065) et frais de garderie des forêts communales (D-0101).

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { lireListe, lireNombre, type Parametres } from '../parametres';

export interface ParametresGarderie {
  taux: number;
  tauxMontagne: number;
  parHaCentimes: Centimes;
}

// D-0065 : un pourcentage des ventes de bois de la forêt gérée (taux_remuneration_gestion).
export function remunerationDuGestionnaire(ventesDeBoisCentimes: Centimes, taux: number): Centimes {
  return appliquerTaux(ventesDeBoisCentimes, tauxEnDixMilliemes(taux));
}

// D-0101 : un taux sur les ventes, réduit en montagne, plus un montant par hectare (S-0116).
export function fraisDeGarderie(ventesCentimes: Centimes, surfaceHa: number, montagne: boolean, p: ParametresGarderie): Centimes {
  const taux = montagne ? p.tauxMontagne : p.taux;
  return appliquerTaux(ventesCentimes, tauxEnDixMilliemes(taux)) + Math.round(p.parHaCentimes * surfaceHa);
}

// D-0065 : une coupe du gestionnaire respecte les objectifs du propriétaire si
// elle suit le traitement fixé et ne dépasse pas le volume maximal de la période.
export function respecteLesObjectifs(
  objectifs: { traitement: string; volumeMaxParPeriodeM3: number },
  coupe: { traitement: string; volumeM3: number },
  dejaCoupeSurLaPeriodeM3: number,
): boolean {
  return coupe.traitement === objectifs.traitement && dejaCoupeSurLaPeriodeM3 + coupe.volumeM3 <= objectifs.volumeMaxParPeriodeM3;
}

export interface VenteGeree {
  montant: Centimes;
  signeeLe: number;
  encaisseeLe: number | null;
}

// D-0226 G2 : le pourcentage est prélevé à chaque encaissement.
// D-0226 G4 : une vente signée avant la fin du contrat paie le gestionnaire,
// même encaissée après la fin.
export function remunerationEncaissee(ventes: VenteGeree[], jour: number, finDuContrat: number | null, taux: number): Centimes {
  const tauxEntier = tauxEnDixMilliemes(taux);
  return ventes
    .filter((vente) => vente.encaisseeLe !== null && vente.encaisseeLe <= jour)
    .filter((vente) => finDuContrat === null || vente.signeeLe < finDuContrat)
    .reduce((total, vente) => total + appliquerTaux(vente.montant, tauxEntier), 0);
}

// D-0226 G3 : un gestionnaire bot ne dépasse jamais le volume maximal de
// l'année ; le volume non coupé ne se reporte pas.
export function volumeAutoriseAuBot(volumeMaxAnnuelM3: number, dejaCoupeCetteAnneeM3: number, souhaiteM3: number): number {
  return Math.min(souhaiteM3, Math.max(0, volumeMaxAnnuelM3 - dejaCoupeCetteAnneeM3));
}

export interface ConsequencesDuDepassement {
  avertissementAvant: true;
  resiliationSansPreavisPossible: true;
  ruptureDeContratPourLaReputation: true;
}

// D-0226 G3 : un joueur gestionnaire peut dépasser, après avertissement ; le
// propriétaire peut alors résilier sans préavis, et c'est une rupture de contrat
// pour la réputation.
export function depassementDuJoueur(
  volumeMaxAnnuelM3: number,
  dejaCoupeCetteAnneeM3: number,
  volumeM3: number,
): ConsequencesDuDepassement | null {
  if (dejaCoupeCetteAnneeM3 + volumeM3 <= volumeMaxAnnuelM3) return null;
  return { avertissementAvant: true, resiliationSansPreavisPossible: true, ruptureDeContratPourLaReputation: true };
}

// D-0226 G4 : à la fin du contrat, les lots invendus et les obligations restent au propriétaire.
export function reprisALaFin(proprietaire: number, _gestionnaire: number): { lotsInvendus: number; obligations: number } {
  return { lotsInvendus: proprietaire, obligations: proprietaire };
}

// D-0331 P7 : de jeunes plants que personne ne dégage poussent plus tard. En années.
export const retardDeRegeneration = (degagementAccepte: boolean, retardSansDegagementAns: number): number => (degagementAccepte ? 0 : retardSansDegagementAns);

export interface JeunePeuplement {
  peuplement: 'feuillus' | 'melange' | 'pin_ressemé_apres_feu' | 'taillis';
  // Dans un mélange : la part de la surface qui se régénère seule.
  partFeuillus: number;
  degagementFait: boolean;
  retardNaturelAns: number;
  retardSansDegagementAns: number;
}

// D-0292 P1, D-0407 P1 : une régénération naturelle démarre après une plantation. Les deux retards s'ajoutent : des plants apparus plus tard sont étouffés aussi. L'absence de dégagement
// touche tout le peuplement ; un taillis repart de ses souches.
export function retardDeRegenerationNaturelle({ peuplement, partFeuillus, degagementFait, retardNaturelAns, retardSansDegagementAns }: JeunePeuplement): number {
  if (peuplement === 'taillis') return 0;
  return (peuplement === 'melange' ? partFeuillus : 1) * retardNaturelAns + retardDeRegeneration(degagementFait, retardSansDegagementAns);
}

// D-0302 : l'expertise d'une parcelle, payée à un prestataire et rendue après un délai.
export function creerExpertise(p: Parametres) {
  const fixe = depuisEuros(lireNombre(p, 'cout_expertise_fixe'));
  const cout = (parHa: string) => (surfaceHa: number): Centimes => fixe + Math.round(depuisEuros(lireNombre(p, parHa)) * surfaceHa);
  return {
    coutDExpertise: cout('cout_expertise_ha'),
    coutDeMiseAJourDExpertise: cout('cout_mise_a_jour_expertise_ha'),
    jourDeRemiseDeLExpertise: (jourDeCommande: number): number => jourDeCommande + lireNombre(p, 'delai_expertise_jours'),
    horizonsDeProjection: (): number[] => [...lireListe(p, 'horizons_projection_expertise_ans')],
  };
}
