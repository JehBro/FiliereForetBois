// Ce que vaut une scierie d'occasion, ce que son âge lui coûte, et comment son bot la négocie
// (D-0234, D-0256, D-0257, D-0315, D-0316 P1, D-0317).

import { depuisEuros, type Centimes } from '../argent/argent';
import { limiteProprietaire } from '../bots/limites';
import type { Position } from '../bots/moule';
import { creerAmortissement, dureesDepuis, entretienAvecLAge, partDeCadenceAvecLAge, valeurComptable, prixDemandePourUneScierie, type PartsDUneScierie } from '../economie/actifs';
import type { Volume } from '../foret/grandeurs';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import type { LireModule } from './commandes-de-foret';
import { MODULE_DU_PARC, type EtatDuParc } from './exploitants';
import type { Scierie } from './monde';
import { creerReglesDeSechage } from './sechage-des-scieries';
import type { EtatDesScieries } from './sciage';
import { moduloPositif } from '../temps/calendrier';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

export function creerValeurDesScieries(p: Parametres) {
  const durees = dureesDepuis(p);
  const duree = durees.ligne_scierie;
  const { valeurComptableDUneScierie } = creerAmortissement(durees);
  const { prixNeuf: prixDUneCellule, dureeAns: dureeDUneCellule } = creerReglesDeSechage(p);
  const parts = lireTable(p, 'part_prix_scierie') as unknown as PartsDUneScierie;
  const anneesValeurRendement = lireNombre(p, 'annees_valeur_rendement');
  const anneesDePassage = lireNombre(p, 'annees_passage_valeur_rendement');
  const decoteOccasion = lireNombre(p, 'decote_occasion');
  const prix = lireTable(p, 'prix_achat_neuf');
  const ecartEspoir = lireNombre(p, 'ecart_espoir');
  const remiseMax = lireNombre(p, 'remise_max_scierie');
  const hausse = lireNombre(p, 'hausse_entretien_vieillesse');
  const plafondHausse = lireNombre(p, 'plafond_hausse_entretien');
  const baisse = lireNombre(p, 'baisse_cadence_vieillesse');
  const plafondBaisse = lireNombre(p, 'plafond_baisse_cadence');

  const age = ({ rang }: Scierie, jour: number, lire: LireModule): number => (jour - lire<EtatDuParc>(MODULE_DU_PARC).lignes[rang].enServiceLe) / JOURS_PAR_AN;
  const prixNeuf = ({ ligne }: Scierie): Centimes => depuisEuros(valeurDeLaTable(prix, ligne, 'prix_achat_neuf'));
  // Les séchoirs du premier jour ont l'âge de la ligne qu'ils servent. Une ligne ne se rachète qu'une
  // fois amortie : ses séchoirs, que ce rachat ne remplace pas, ne valent alors plus rien dans les comptes.
  const sechoirs = (scierie: Scierie, jour: number, lire: LireModule): Centimes =>
    (lire<EtatDuParc>(MODULE_DU_PARC).lignes[scierie.rang].rachat !== null ? 0 : valeurComptable(scierie.cellulesDeSechoir * prixDUneCellule, dureeDUneCellule, age(scierie, jour, lire)));
  const comptable = (scierie: Scierie, jour: number, lire: LireModule): Centimes =>
    sechoirs(scierie, jour, lire) + valeurComptableDUneScierie(prixNeuf(scierie), age(scierie, jour, lire), (jour - lire<EtatDuParc>(MODULE_DU_PARC).sitesBatisLe[scierie.rang]) / JOURS_PAR_AN, parts);
  // Années de comptes connues : la première s'est fermée au premier anniversaire de la ligne après
  // l'année des bots seuls (D-0326 P2, précision).
  function anneesReelles({ rang }: Scierie, jour: number, lire: LireModule): number {
    const premiereCloture = JOURS_PAR_AN + moduloPositif(lire<EtatDuParc>(MODULE_DU_PARC).lignes[rang].enServiceLe, JOURS_PAR_AN);
    return 1 + (jour - premiereCloture) / JOURS_PAR_AN;
  }

  // D-0317 P5 : la négociation part de là.
  const prixDemande = (scierie: Scierie, jour: number, lire: LireModule): Centimes => {
    const marges = (lire<EtatDesScieries>('scierie').annees[scierie.rang] ?? []).map((a) => a.marge);
    return prixDemandePourUneScierie(comptable(scierie, jour, lire), marges, anneesReelles(scierie, jour, lire), anneesValeurRendement, anneesDePassage, decoteOccasion);
  };
  const partDeCadence = (scierie: Scierie, jour: number, lire: LireModule): number => partDeCadenceAvecLAge(duree, age(scierie, jour, lire), baisse, plafondBaisse);

  // Ce qu'une scierie scie, au regard d'une ligne neuve au prix de départ.
  const cadence = (scierie: Scierie, jour: number, lire: LireModule): number => partDeCadence(scierie, jour, lire) * (1 + (lire<EtatDesScieries>('scierie').hausses[scierie.rang] ?? 0));
  const entretienDuMois = (scierie: Scierie, jour: number, lire: LireModule): Centimes => entretienAvecLAge(scierie.entretienMensuel, duree, age(scierie, jour, lire), hausse, plafondHausse) + scierie.entretienMensuelDesSechoirs;

  return {
    age,
    prixDesLignesNeuves: (scierie: Scierie): Centimes => Math.round(prixNeuf(scierie) * parts.lignes),
    comptable,
    partDeCadence,
    dureeDAmortissement: duree,
    prixDemande,
    entretienDuMois,
    // Ce qu'elle paie même sans bois à scier.
    chargesFixesDuMois: (scierie: Scierie, jour: number, lire: LireModule): Centimes => entretienDuMois(scierie, jour, lire) + scierie.salairesMensuels,
    capaciteJour: (scierie: Scierie, jour: number, lire: LireModule): Volume => Math.round(scierie.capaciteJour * cadence(scierie, jour, lire)),
    consommationJour: (scierie: Scierie, jour: number, lire: LireModule): Volume => Math.round(scierie.consommationJour * cadence(scierie, jour, lire)),
    // Rien ne presse son vendeur : toutes sont à vendre à tout moment (D-0314 P2).
    position(scierie: Scierie, jour: number, caractere: number, lire: LireModule): Position {
      const demande = prixDemande(scierie, jour, lire);
      // I-0061 §2 : le vendeur demande un peu plus que son estimation, qui est sa limite.
      const estimation = Math.round(demande / (1 + ecartEspoir));
      return { espoir: demande, limite: limiteProprietaire(estimation, remiseMax, 0), urgence: 0, caractere };
    },
  };
}
