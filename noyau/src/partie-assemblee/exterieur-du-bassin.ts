// Le bois rond qui entre dans le bassin et celui qui en sort (D-0321, D-0322). Un seul extérieur,
// au prix du premier jour. Q-0334 réexamine ces règles : elles tiennent toutes à des paramètres.

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { creerDebouchesExterieurs, meilleureRevente, type QualiteDeGrume } from '../bots/debouches-exterieurs';
import { distanceAuPortDExport } from '../bots/departs';
import { versM3 } from '../foret/grandeurs';
import { lotsAchetesDehors, offreDuDehorsSurPied, prixDAchatALExterieur, volumeAchetableALExterieur } from '../marche/exterieur';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import { qualiteDuComposant, qualitesSurPied, type Composant } from './coupes';
import { creerAidesAuxChablis, type BoisDeLaCrise } from './aides-aux-chablis';
import { scieCetteEssence } from './exploitants';
import { creerPrixSurPiedDuDehors, suitLaSerie } from './prix-du-dehors';
import { coutDuTrajet, type Monde, type Scierie } from './monde';
import type { ClasseQualite } from '../supply/stocks';
import type { LotDeBois } from './stocks-et-transport';
import type { QualiteSciable } from './valeurs';
import { MILIEU_DE_LA_PLAGE } from './valeur-des-forets';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const METRES_PAR_KM = 1000; // constante : unité de longueur
const enSorte = (sorte: string) => {
  const [essence, qualite] = sorte.split('/') as [string, QualiteSciable];
  return { essence, qualite };
};
const QUALITES: QualiteSciable[] = ['Q1', 'Q2', 'Q3'];
// D-0340 P2.
export const LETTRES: Record<ClasseQualite, QualiteDeGrume> = { Q1: 'A', Q2: 'B', Q3: 'C', rebut: 'D' };

// Un lot mélangé, en camions pleins, rendu à la scierie.
export interface LotDuDehors {
  volumeM3: number;
  montant: Centimes;
  bois: { essence: string; qualite: QualiteSciable; volumeM3: number; prixM3: Centimes }[];
}

// Le bois d'un arbre mort compte son âge depuis sa mort.
export const boisDeLaCrise = ({ essence, jourAbattage, attaque }: LotDeBois): BoisDeLaCrise => ({ essence, mortLe: jourAbattage, attaque });

export function creerExterieurDuBassin(monde: () => Monde, p: Parametres) {
  const prixSurPied = creerPrixSurPiedDuDehors(monde, p);
  const partMax = lireNombre(p, 'part_max_appro_exterieur');
  const distanceKm = lireNombre(p, 'distance_exterieur_km');
  const distancesDesPorts = lireTable(p, 'distance_port_km');
  const distanceDeLaGrandeLigneKm = lireNombre(p, 'distance_grande_ligne_exterieure_km');
  const aides = creerAidesAuxChablis(monde, p);
  const debouches = creerDebouchesExterieurs(p);
  const rapportDuChene = lireNombre(p, 'rapport_export_interieur_chene');
  const distanceAuPortKm = () => distanceAuPortDExport(monde().region, distancesDesPorts);
  const transportM3 = (essence: string, km: number): Centimes => Math.round(coutDuTrajet(monde(), km * METRES_PAR_KM) / monde().essences[essence].chargeCamionM3);

  const prixSurPiedDehors = (essence: string, jour: number): Centimes => prixSurPied(monde().essences[essence].scie!.prixSurPied, jour);

  // Ce que vaut dehors le bois qu'une scierie fait venir. Le prix du chêne au port (D-0336 P2) ne vaut que pour l'export.
  function prixDe(essence: string, qualite: ClasseQualite, jour: number): Centimes {
    return Math.round(monde().recolte.prixDeReferenceDeLaClasse(prixSurPiedDehors(essence, jour), qualite, monde().essences[essence].groupe));
  }

  // D-0127 : un bois au bord de la route vaut son prix sur pied et ses travaux, dehors comme ici.
  const prixAuPortM3 = (essence: string, qualite: ClasseQualite, jour: number): Centimes =>
    debouches.prixExterieur(prixDe(essence, qualite, jour) + travauxM3(), essence, LETTRES[qualite], rapportDuChene);
  // D-0351 P1.
  const transportAuPortM3 = (essence: string): Centimes => transportM3(essence, distanceAuPortKm());
  const aideJusquAuPortM3 = (bois: BoisDeLaCrise, jour: number): Centimes => aides.jusquAuPortM3(bois, distanceAuPortKm(), jour);

  // Abattre et débarder coûte dehors ce que cela coûte en moyenne ici.
  let travaux: Centimes | undefined;
  function travauxM3(): Centimes {
    // Celles du premier jour : le prix de dehors ne dépend pas de ce que le joueur redessine.
    const { recolte } = monde();
    const unites = monde().unites.filter(({ acces }, rang) => acces === rang);
    return (travaux ??= depuisEuros(unites.reduce((s, { terrain, desserte }) => s + recolte.coutAbattageDebardageM3(terrain, MILIEU_DE_LA_PLAGE, desserte), 0) / unites.length));
  }

  // La part de chaque essence et qualité dans ce qu'une scierie peut scier.
  const melanges = new Map<string, Record<string, number>>();
  function melangeDe(scierie: Scierie): Record<string, number> {
    const sorteDeScierie = `${scierie.ligne}:${scierie.resineuse === true}`;
    const connu = melanges.get(sorteDeScierie);
    if (connu !== undefined) return connu;
    const { essences, partsDesEssences } = monde();
    const sciees = Object.entries(partsDesEssences).filter(([e]) => scieCetteEssence(scierie, e, monde()));
    const sortes = sciees.flatMap(([e, part]) => QUALITES.map((q) => ({ sorte: `${e}/${q}`, part: part * essences[e].qualites[q] }))).filter(({ part }) => part > 0);
    const total = sortes.reduce((s, { part }) => s + part, 0);
    const melange = Object.fromEntries(sortes.map(({ sorte, part }) => [sorte, part / total]));
    melanges.set(sorteDeScierie, melange);
    return melange;
  }

  function recetteM3(bois: BoisDeLaCrise, qualite: ClasseQualite, jour: number): number {
    const aide = aideJusquAuPortM3(bois, jour);
    return debouches.recetteDeVenteHorsDuBassin(prixAuPortM3(bois.essence, qualite, jour), transportAuPortM3(bois.essence), aide > 0, aide);
  }

  // Chaque qualité au meilleur des deux prix (D-0407 P4). Son rebut part avec le bois d'industrie.
  function reventeM3(c: Composant, jour: number): Centimes {
    const qualites = c.qualites ?? qualitesSurPied(c, monde());
    const { prixIndustrieM3 } = monde().essences[c.essence];
    return Math.round(QUALITES.reduce((s, q) => s + qualites[q] * meilleureRevente(recetteM3(c, q, jour), prixIndustrieM3), 0) + qualites.rebut * prixIndustrieM3);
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

    prixAuPortM3,
    transportAuPortM3,
    aideJusquAuPortM3,
    partLeJourMeme: debouches.partLeJourMeme,
    // D-0382 P3.
    recetteM3: (lot: LotDeBois, jour: number): number => recetteM3(boisDeLaCrise(lot), lot.qualite, jour),

    // D-0404 P2 : ce que cette scierie fera de ce bois. Elle revend les essences qu'elle ne scie pas.
    boisPour: (scierie: Scierie, composants: Composant[], jour: number): Composant[] =>
      composants.map((c) => (c.usage !== 'sciage' || scieCetteEssence(scierie, c.essence, monde()) ? c : { ...c, usage: 'revente', reventeM3: reventeM3(c, jour) })),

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
        const prixM3 = offreDuDehorsSurPied({
          scenarioHistorique: monde().scenario !== undefined,
          essenceDeLaSerie: suitLaSerie(monde(), monde().essences[essence].scie!.prixSurPied),
          valeurDeLaSerie: prixMoyen,
          prixExterieur: prixMoyen,
          transportExterieur: transportM3(essence, distanceDeLaGrandeLigneKm),
        });
        total += versM3(volume) * Math.max(0, prixM3);
      }
      return composants.some((c) => c.usage === 'sciage') ? Math.round(total) : null;
    },
  };
}
