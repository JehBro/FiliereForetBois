// Le bois rond qui entre dans le bassin et celui qui en sort (D-0321, D-0322). Un seul extérieur,
// au prix du premier jour. Q-0334 réexamine ces règles : elles tiennent toutes à des paramètres.

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { distanceAuPortDExport } from '../bots/departs';
import { versM3 } from '../foret/grandeurs';
import { lotsAchetesDehors, prixDAchatALExterieur, rachatParLaGrandeLigneExterieure, volumeAchetableALExterieur } from '../marche/exterieur';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import { qualiteDuComposant, type Composant } from './coupes';
import { creerAidesAuxChablis } from './aides-aux-chablis';
import { prixDeLaSerie } from './prix-du-dehors';
import { coutDuTrajet, type Monde, type Scierie } from './monde';
import type { ClasseQualite } from '../supply/stocks';
import type { QualiteSciable } from './valeurs';
import { MILIEU_DE_LA_PLAGE } from './valeur-des-forets';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const METRES_PAR_KM = 1000; // constante : unité de longueur
const enSorte = (sorte: string) => {
  const [essence, qualite] = sorte.split('/') as [string, QualiteSciable];
  return { essence, qualite };
};
const QUALITES: QualiteSciable[] = ['Q1', 'Q2', 'Q3'];

// Un lot mélangé, en camions pleins, rendu à la scierie.
export interface LotDuDehors {
  volumeM3: number;
  montant: Centimes;
  bois: { essence: string; qualite: QualiteSciable; volumeM3: number; prixM3: Centimes }[];
}

export function creerExterieurDuBassin(monde: () => Monde, p: Parametres) {
  const prixSurPied = lireTable(p, 'prix_reference_sur_pied');
  const partMax = lireNombre(p, 'part_max_appro_exterieur');
  const distanceKm = lireNombre(p, 'distance_exterieur_km');
  const distancesDesPorts = lireTable(p, 'distance_port_km');
  const distanceDeLaGrandeLigneKm = lireNombre(p, 'distance_grande_ligne_exterieure_km');
  const aides = creerAidesAuxChablis(monde, p);
  const distanceAuPortKm = () => distanceAuPortDExport(monde().region, distancesDesPorts);
  const transportM3 = (essence: string, km: number): Centimes => Math.round(coutDuTrajet(monde(), km * METRES_PAR_KM) / monde().essences[essence].chargeCamionM3);

  // Sur pied. Dans un scénario daté, l'essence de référence suit les prix réels de ses années (D-0370 P1).
  function prixSurPiedDehors(essence: string, jour: number): Centimes {
    const { scenario, essences } = monde();
    const produit = essences[essence].scie!.prixSurPied;
    return depuisEuros(scenario !== undefined && produit === scenario.fichier.essenceDeReference ? prixDeLaSerie(scenario, jour, p) : prixSurPied[produit]);
  }

  // Ce que vaut dehors le bois qu'une scierie fait venir. Le prix du chêne au port (D-0336 P2) ne vaut que pour l'export.
  function prixDe(essence: string, qualite: ClasseQualite, jour: number): Centimes {
    return Math.round(monde().recolte.prixDeReferenceDeLaClasse(prixSurPiedDehors(essence, jour), qualite, monde().essences[essence].groupe));
  }

  // Abattre et débarder coûte dehors ce que cela coûte en moyenne ici.
  let travaux: Centimes | undefined;
  function travauxM3(): Centimes {
    const { recolte, unites } = monde();
    return (travaux ??= depuisEuros(unites.reduce((s, { terrain, desserte }) => s + recolte.coutAbattageDebardageM3(terrain, MILIEU_DE_LA_PLAGE, desserte), 0) / unites.length));
  }

  // Par type de ligne, la part de chaque essence et qualité dans ce qu'elle peut scier.
  const melanges = new Map<string, Record<string, number>>();
  function melangeDe({ ligne }: Scierie): Record<string, number> {
    const connu = melanges.get(ligne);
    if (connu !== undefined) return connu;
    const { essences, partsDesEssences } = monde();
    // D-0243 P1 : la grande ligne ne scie que des résineux.
    const sciees = Object.entries(partsDesEssences).filter(([e]) => essences[e].scie !== undefined && (ligne !== 'grande_canter' || essences[e].groupe === 'resineux'));
    const sortes = sciees.flatMap(([e, part]) => QUALITES.map((q) => ({ sorte: `${e}/${q}`, part: part * essences[e].qualites[q] }))).filter(({ part }) => part > 0);
    const total = sortes.reduce((s, { part }) => s + part, 0);
    const melange = Object.fromEntries(sortes.map(({ sorte, part }) => [sorte, part / total]));
    melanges.set(ligne, melange);
    return melange;
  }

  return {
    // D-0322 P1 : le mélange des forêts du bassin, sans tri. null si le lot entier ne vaut pas son
    // prix, ou si aucun camion ne se remplit.
    lotDuDehors(scierie: Scierie, manqueM3: number, jour: number, limiteM3: (essence: string, qualite: QualiteSciable) => Centimes): LotDuDehors | null {
      const melange = melangeDe(scierie);
      const chargeM3 = Object.entries(melange).reduce((s, [sorte, part]) => s + part * monde().essences[enSorte(sorte).essence].chargeCamionM3, 0);
      const volumeM3 = Math.floor(manqueM3 / chargeM3) * chargeM3;
      if (!(volumeM3 > 0)) return null;
      let [montant, limite] = [0, 0];
      const bois = Object.entries(lotsAchetesDehors(volumeM3, melange)).map(([sorte, m3]) => {
        const { essence, qualite } = enSorte(sorte);
        const prixM3 = prixDAchatALExterieur(prixDe(essence, qualite, jour), travauxM3(), transportM3(essence, distanceKm));
        montant += m3 * prixM3;
        limite += m3 * limiteM3(essence, qualite);
        return { essence, qualite, volumeM3: m3, prixM3 };
      });
      return limite < montant ? null : { volumeM3, montant: Math.round(montant), bois };
    },

    travauxMoyensM3: travauxM3,

    // D-0127 : un bois au bord de la route vaut son prix sur pied et ses travaux, dehors comme ici.
    prixAuPortM3: (essence: string, qualite: ClasseQualite, jour: number): Centimes => prixDe(essence, qualite, jour) + travauxM3(),
    // D-0351 P1.
    transportAuPortM3: (essence: string): Centimes => transportM3(essence, distanceAuPortKm()),
    aideJusquAuPortM3: (essence: string, mortLe: number | undefined, jour: number): Centimes => aides.jusquAuPortM3(essence, mortLe, distanceAuPortKm(), jour),

    maximumParAnM3: (consommationJourM3: number): number => volumeAchetableALExterieur(consommationJourM3 * JOURS_PAR_AN, 0, partMax),

    resteAchetableM3: (consommationJourM3: number, dejaAcheteM3: number): number => volumeAchetableALExterieur(consommationJourM3 * JOURS_PAR_AN, dejaAcheteM3, partMax),

    // D-0321 P4, D-0360 P2 : ce que la grande ligne extérieure paie un lot dont personne n'a voulu, toutes
    // essences. Le bois d'industrie du lot reste ici, au bord de la route ; null s'il n'y a que cela.
    offreDeLaGrandeLigne({ composants, exploitationM3 }: { composants: Composant[]; exploitationM3: Centimes }, jour: number): Centimes | null {
      let total = 0;
      for (const composant of composants) {
        const { essence, usage, volume } = composant;
        const { prixIndustrieM3 } = monde().essences[essence];
        if (usage === 'industrie') {
          total += versM3(volume) * Math.max(0, prixIndustrieM3 - exploitationM3);
          continue;
        }
        const prixMoyen = appliquerTaux(prixSurPiedDehors(essence, jour), tauxEnDixMilliemes(qualiteDuComposant(composant, monde())));
        const prixM3 = rachatParLaGrandeLigneExterieure({ invendu: true, sciable: true }, prixMoyen, transportM3(essence, distanceDeLaGrandeLigneKm));
        total += versM3(volume) * Math.max(0, prixM3 ?? 0);
      }
      return composants.some((c) => c.usage === 'sciage') ? Math.round(total) : null;
    },
  };
}
