// Le départ d'« Après Klaus » dans la partie complète (U-0161, D-0214) : les forêts du joueur et le
// passage de la tempête. Tout découle du fichier du scénario et du bassin, jamais du hasard de la partie.

import type { Centimes } from '../argent/argent';
import type { UniteForestiere } from '../foret/module-croissance';
import type { Parametres } from '../parametres';
import { jourDeJeuDe, tresorerieDeDepart, type DateCivile, type FichierDeScenario } from '../scenarios/scenarios';
import { creerCouloir, type AxeDeTempete } from './couloir-de-tempete';
import type { DepartApresKlaus } from './depart-du-scenario';
import { indicesDeDepart } from './marche-du-bois';
import { chargesDUneForet, sePeutCouper, type Monde } from './monde';
import { creerTaxeFonciere } from './taxe-fonciere';
import { proprietaireDuJoueur } from './unites-du-monde';
import { creerValeurDesForets } from './valeur-des-forets';

const NOMBRE_DE_PARCELLES = 10; // constante : D-0214 K2, « une dizaine de parcelles »
const MOITIE = 0.5; // constante : D-0214 K4, « environ la moitié lourdement » ; et essence principale d'une forêt
const DIRECTION_MEDIANE = 0.5; // constante : milieu des directions de D-0230 T2, faute de précision dans D-0214
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier
const M2_PAR_HA = 10_000; // constante : unité de surface
const TOUT_LE_VOLUME = 10_000; // constante : parts d'essence en dix-millièmes

// D-0214 K5, D-0370 P5 : au début du 2e mois après la tempête. En 2009, les circulaires sont du 5 mars.
export function ouvertureDesAides({ evenement: { date }, aides }: FichierDeScenario): DateCivile {
  const { ouvertureMoisApres } = aides.find(({ sorte }) => sorte === 'transport_chablis')!;
  const mois = date.mois - 1 + ouvertureMoisApres;
  return { annee: date.annee + Math.floor(mois / MOIS_PAR_AN), mois: (mois % MOIS_PAR_AN) + 1, jour: 1 };
}

export function creerDepartApresKlaus(fichier: FichierDeScenario, monde: Monde, unites: UniteForestiere[], p: Parametres): DepartApresKlaus {
  const couloir = creerCouloir(monde, p);
  const axe = couloir.axeAuMilieuDuBassin(DIRECTION_MEDIANE);
  const { valeurDeLaForet } = creerValeurDesForets(() => monde, p);
  const indices = indicesDeDepart(p);
  return {
    nom: 'klaus',
    fichier,
    foretsDuJoueur: choisirLesForets(fichier, monde, unites, couloir, axe).map((unite) => ({ unite, valeur: valeurDeLaForet(unites[unite], unite, indices, 'joueur') })),
    tempete: { ...axe, le: jourDeJeuDe(fichier.evenement.date, fichier) },
    ouvertureLe: jourDeJeuDe(fichier.ouverture, fichier),
    finLe: jourDeJeuDe(fichier.fin, fichier),
    aidesLe: jourDeJeuDe(ouvertureDesAides(fichier), fichier),
  };
}

// D-0214 K2 et K4 : une dizaine de forêts privées de l'essence du scénario, d'âges étagés, toutes dans
// le couloir, la moitié en dégâts lourds. Les plus vieilles, plus hautes, sont les plus touchées.
function choisirLesForets({ joueur, evenement }: FichierDeScenario, monde: Monde, unites: UniteForestiere[], couloir: ReturnType<typeof creerCouloir>, axe: AxeDeTempete): number[] {
  const [ageMin, ageMax] = joueur.agesMinMax;
  const pasDAge = (ageMax - ageMin) / NOMBRE_DE_PARCELLES;
  const surfaceViseeM2 = (joueur.surfaceHa * M2_PAR_HA) / NOMBRE_DE_PARCELLES;
  const candidates = couloir.unitesTouchees(axe).flatMap(({ unite: rang, auCoeur }) => {
    const { peuplement, essences } = unites[rang];
    if (peuplement.traitement === 'irregulier' || monde.unites[rang].proprietaire.archetype === 'publique' || !sePeutCouper(monde, rang)) return [];
    if ((essences.find(({ essence }) => essence === joueur.essence)?.dixMilliemes ?? 0) < MOITIE * TOUT_LE_VOLUME) return [];
    const lourd = couloir.partsAbattues(unites[rang], rang, auCoeur)[joueur.essence] > evenement.seuilDegatLourd;
    // L'âge à l'ouverture.
    return [{ rang, lourd, age: peuplement.ageJours / JOURS_PAR_AN + 1, ecart: Math.abs(unites[rang].surfaceM2 - surfaceViseeM2) }];
  }).sort((a, b) => a.ecart - b.ecart || a.rang - b.rang);

  const choisies: number[] = [];
  let lourdes = 0;
  for (let k = NOMBRE_DE_PARCELLES - 1; k >= 0; k--) {
    const debut = ageMin + k * pasDAge;
    const duMemeAge = candidates.filter(({ age }) => age >= debut && age < debut + pasDAge);
    const veutLourde = lourdes < NOMBRE_DE_PARCELLES * MOITIE;
    const choisie = duMemeAge.find(({ lourd }) => lourd === veutLourde) ?? duMemeAge[0];
    if (choisie === undefined) throw new Error(`scénario : aucune forêt de « ${joueur.essence} » de ${debut} ans dans ce bassin`);
    if (choisie.lourd) lourdes += 1;
    choisies.push(choisie.rang);
  }
  return choisies;
}

// D-0214 K2 : un an de frais à l'ouverture, moins la taxe foncière dont ses jeunes peuplements sont
// exonérés (D-0403 P3). L'année des bots seuls coûte la même somme avant.
export function tresorerieApresKlaus({ foretsDuJoueur }: DepartApresKlaus, monde: Monde, etats: UniteForestiere[], p: Parametres): Centimes {
  const unites = foretsDuJoueur.map(({ unite }) => unite);
  const surfaceHa = unites.reduce((s, rang) => s + monde.unites[rang].surfaceM2, 0) / M2_PAR_HA;
  const fraisDUnAn = chargesDUneForet({ ...proprietaireDuJoueur(monde.joueur), unites, surfaceHa }, monde, p) * MOIS_PAR_AN - creerTaxeFonciere(() => monde, p).exonereParAn(unites, etats);
  return fraisDUnAn + tresorerieDeDepart(fraisDUnAn);
}
