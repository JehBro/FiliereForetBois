// Le bois rond qui entre dans le bassin et celui qui en sort (D-0321). Un seul extérieur, au prix
// du premier jour, à la distance de D-0244 P8.

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { creerDebouchesExterieurs } from '../bots/debouches-exterieurs';
import { versM3 } from '../foret/grandeurs';
import { prixDAchatALExterieur, rachatParLaGrandeLigneExterieure, volumeAchetableALExterieur } from '../marche/exterieur';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import type { Composant } from './coupes';
import { coutDuTrajet, type Monde, type Scierie } from './monde';
import type { ClasseQualite } from '../supply/stocks';
import type { QualiteSciable } from './valeurs';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const METRES_PAR_KM = 1000; // constante : unité de longueur
const QUALITES: QualiteSciable[] = ['Q1', 'Q2', 'Q3'];

export interface BoisDuDehors {
  essence: string;
  qualite: QualiteSciable;
  camions: number;
  volumeM3: number;
  // Rendu à la scierie.
  prixM3: Centimes;
}

export function creerExterieurDuBassin(monde: () => Monde, p: Parametres) {
  const prixSurPied = lireTable(p, 'prix_reference_sur_pied');
  const partMax = lireNombre(p, 'part_max_appro_exterieur');
  const { prixExterieur } = creerDebouchesExterieurs(p);
  const transportM3 = (essence: string): Centimes => Math.round(coutDuTrajet(monde(), lireNombre(p, 'distance_exterieur_km') * METRES_PAR_KM) / monde().essences[essence].chargeCamionM3);

  function prixDe(essence: string, qualite: ClasseQualite): Centimes {
    const { scie, groupe } = monde().essences[essence];
    return prixExterieur(Math.round(monde().recolte.prixDeReferenceDeLaClasse(depuisEuros(prixSurPied[scie!.prixSurPied]), qualite, groupe)), scie!.prixSurPied);
  }

  return {
    // Le bois qui laisse le plus à la scierie sous sa limite, en camions pleins ; null si aucun ne va.
    meilleurAchat(scierie: Scierie, manqueM3: number, limiteM3: (essence: string, qualite: QualiteSciable) => Centimes): BoisDuDehors | null {
      let meilleur: BoisDuDehors | null = null;
      let meilleurGain = 0;
      for (const [essence, { scie, groupe, chargeCamionM3 }] of Object.entries(monde().essences)) {
        const camions = Math.floor(manqueM3 / chargeCamionM3);
        // D-0243 P1 : la grande ligne ne scie que des résineux.
        if (scie === undefined || camions === 0 || (scierie.ligne === 'grande_canter' && groupe !== 'resineux')) continue;
        for (const qualite of QUALITES) {
          const prixM3 = prixDAchatALExterieur(prixDe(essence, qualite), transportM3(essence));
          const gain = limiteM3(essence, qualite) - prixM3;
          if (gain <= meilleurGain) continue;
          meilleurGain = gain;
          meilleur = { essence, qualite, camions, volumeM3: camions * chargeCamionM3, prixM3 };
        }
      }
      return meilleur;
    },

    maximumParAnM3: (consommationJourM3: number): number => volumeAchetableALExterieur(consommationJourM3 * JOURS_PAR_AN, 0, partMax),

    resteAchetableM3: (consommationJourM3: number, dejaAcheteM3: number): number => volumeAchetableALExterieur(consommationJourM3 * JOURS_PAR_AN, dejaAcheteM3, partMax),

    // D-0321 P4 : ce que la grande ligne extérieure paie un lot dont personne n'a voulu ; null si elle
    // n'en veut pas non plus.
    offreDeLaGrandeLigne({ composants, exploitationM3 }: { composants: Composant[]; exploitationM3: Centimes }): Centimes | null {
      const aScier = composants.filter((c) => c.usage === 'sciage');
      const lot = { resineux: aScier.every((c) => monde().essences[c.essence].groupe === 'resineux'), sciable: aScier.length > 0, invendu: true };
      let total = 0;
      for (const { essence, usage, volume } of composants) {
        const { prixIndustrieM3, scie, facteurDeQualite } = monde().essences[essence];
        if (usage === 'industrie') {
          total += versM3(volume) * Math.max(0, prixIndustrieM3 - exploitationM3);
          continue;
        }
        const prixMoyen = prixExterieur(appliquerTaux(depuisEuros(prixSurPied[scie!.prixSurPied]), tauxEnDixMilliemes(facteurDeQualite)), scie!.prixSurPied);
        const prixM3 = rachatParLaGrandeLigneExterieure(lot, prixMoyen, transportM3(essence));
        if (prixM3 === null) return null;
        total += versM3(volume) * Math.max(0, prixM3);
      }
      return lot.sciable ? Math.round(total) : null;
    },
  };
}
