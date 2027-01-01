// Ce qu'« Après Klaus » mesure pendant la partie, et son bilan (U-0161, D-0214 K6 et K7).

import type { Centimes } from '../argent/argent';
import { volumeSurPied } from '../foret/croissance';
import { versM3, versM3ParHa } from '../foret/grandeurs';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import type { LireModule } from './commandes-de-foret';
import type { DepartApresKlaus } from './depart-du-scenario';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde } from './monde';
import { annoncer } from './ordres';
import { proprietesActuelles, type EtatDesForets } from './proprietes';
import type { ChablisVendus } from './suivi-du-scenario';

export interface SuiviApresKlaus {
  // La veille au soir : le joueur arrive le matin de l'ouverture.
  ouverture: { valeurNetteCentimes: Centimes; prixDuPinM3: Centimes } | null;
  // Le soir de la tempête.
  tempete: { abattusDuJoueurM3: number; abattusDuBassinM3: number; prixDuPinAvantM3: Centimes } | null;
  valorisesM3: number;
  // Le prix du pin le plus bas depuis la tempête, à chaque premier du mois.
  creux: { prixM3: Centimes; jour: number } | null;
  bilan: { valeurNetteCentimes: Centimes; prixDuPinM3: Centimes } | null;
}

const M2_PAR_HA = 10_000; // constante : unité de surface

export interface VueApresKlaus<D = number> {
  id: 'klaus';
  surfaceDuJoueurHa: number;
  ouverture: { valeurNetteCentimes: Centimes; prixDuPinM3: Centimes };
  // null : rien n'est encore arrivé. Le joueur sait seulement que l'hiver est à risque (D-0214 K3).
  tempete: { le: D; aidesLe: D; finLe: D; abattusDuJoueurM3: number; abattusDuBassinM3: number; anneesDeRecolte: number; valorisesM3: number } | null;
  bilan: { partValorisee: number; valeurNetteCentimes: Centimes; baisseDuPrixDuPin: number; anneesJusquAuCreux: number } | null;
}

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

export function creerSuiviApresKlaus(monde: () => Monde, scenario: () => DepartApresKlaus, valeurNette: (lire: LireModule, jour: number) => Centimes) {
  const prixDuPin = (lire: LireModule): Centimes => lire<EtatDuMarche>('marche').indices[scenario().fichier.essenceDeReference];

  function chablisDeLaTempeteM3(lire: LireModule, rangs: number[], jour: number): number {
    const { unites } = lire<EtatDeLaForet>('croissance');
    return rangs.reduce((s, rang) => {
      const parHa = (unites[rang].chablis ?? []).filter((c) => c.cause === 'tempete' && c.depuis === jour).reduce((t, c) => t + volumeSurPied(c), 0);
      return s + versM3ParHa(parHa) * (unites[rang].surfaceM2 / M2_PAR_HA);
    }, 0);
  }

  function mesurerLaTempete({ lire, jourDeJeu }: ContexteDePas): SuiviApresKlaus['tempete'] {
    const siennes = proprietesActuelles(monde(), lire<EtatDesForets>('forets')).proprietaires.find(({ id }) => id === monde().joueur)?.unites ?? [];
    return {
      abattusDuJoueurM3: chablisDeLaTempeteM3(lire, siennes, jourDeJeu),
      abattusDuBassinM3: chablisDeLaTempeteM3(lire, monde().unites.map((_, rang) => rang), jourDeJeu),
      prixDuPinAvantM3: prixDuPin(lire),
    };
  }

  function agir(etat: SuiviApresKlaus, contexte: ContexteDePas): SuiviApresKlaus {
    const { jourDeJeu: jour, lire } = contexte;
    const { ouvertureLe, tempete, finLe } = scenario();
    if (jour === ouvertureLe - 1) return { ...etat, ouverture: { valeurNetteCentimes: valeurNette(lire, jour), prixDuPinM3: prixDuPin(lire) } };
    if (jour === tempete.le) return { ...etat, tempete: mesurerLaTempete(contexte) };
    if (jour < tempete.le || jour > finLe) return etat;
    const prixM3 = prixDuPin(lire);
    const creux = etat.creux === null || prixM3 < etat.creux.prixM3 ? { prixM3, jour } : etat.creux;
    if (jour < finLe) return creux === etat.creux ? etat : { ...etat, creux };
    annoncer(contexte, { unite: null, nom: 'scenario_termine' });
    return { ...etat, creux, bilan: { valeurNetteCentimes: valeurNette(lire, jour), prixDuPinM3: prixM3 } };
  }

  return {
    etatInitial: (): SuiviApresKlaus => ({ ouverture: null, tempete: null, valorisesM3: 0, creux: null, bilan: null }),
    agir,
    // Vendu ou livré à sa propre scierie, le bois a servi ; ce qui reste en forêt finit par se perdre.
    compter(etat: SuiviApresKlaus, { vendeur, composants }: ChablisVendus): SuiviApresKlaus {
      if (vendeur !== monde().joueur) return etat;
      const m3 = composants.filter((c) => c.mortLe === scenario().tempete.le).reduce((s, c) => s + versM3(c.volume), 0);
      return { ...etat, valorisesM3: etat.valorisesM3 + m3 };
    },
  };
}

// null pendant l'année des bots seuls : rien à montrer.
export function vueApresKlaus(monde: Monde, { tempete: { le }, aidesLe, finLe, foretsDuJoueur }: DepartApresKlaus, { ouverture, tempete, valorisesM3, creux, bilan }: SuiviApresKlaus): VueApresKlaus | null {
  if (ouverture === null) return null;
  return {
    id: 'klaus',
    surfaceDuJoueurHa: foretsDuJoueur.reduce((s, { unite }) => s + monde.unites[unite].surfaceDeDepartM2, 0) / M2_PAR_HA,
    // Le prix du jour : il a bougé pendant l'année des bots seuls (D-0369 P1).
    ouverture,
    tempete: tempete === null ? null : {
      le, aidesLe, finLe, valorisesM3,
      abattusDuJoueurM3: tempete.abattusDuJoueurM3,
      abattusDuBassinM3: tempete.abattusDuBassinM3,
      anneesDeRecolte: tempete.abattusDuBassinM3 / monde.recolteDeReferenceM3,
    },
    bilan: bilan === null || tempete === null || creux === null ? null : {
      partValorisee: tempete.abattusDuJoueurM3 === 0 ? 0 : valorisesM3 / tempete.abattusDuJoueurM3,
      valeurNetteCentimes: bilan.valeurNetteCentimes,
      baisseDuPrixDuPin: Math.max(0, 1 - creux.prixM3 / tempete.prixDuPinAvantM3),
      anneesJusquAuCreux: (creux.jour - le) / JOURS_PAR_AN,
    },
  };
}
