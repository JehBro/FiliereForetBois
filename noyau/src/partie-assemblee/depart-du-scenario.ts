// D'où part un scénario daté dans la partie complète (U-0088, U-0161, D-0174, D-0214) : ses dates, ses
// prix, les forêts du joueur et le passage de la tempête. Tout découle du fichier du scénario et du
// bassin, jamais du hasard de la partie : la même situation pour tous les joueurs.

import type { Centimes } from '../argent/argent';
import { foretDeDepart, type UniteForestiere } from '../foret/module-croissance';
import { lireNombre, type Parametres } from '../parametres';
import { premiereAnnee, sc1, tresorerieDeDepart, type DateCivile, type FichierDeScenario } from '../scenarios/scenarios';
import { joursParAnnee, longueurDuMois } from '../temps/calendrier';
import { chargesDUneForet, creerMonde, sePeutCouper, type BassinDeLaPartie, type Monde } from './monde';
import { creerCouloir, type AxeDeTempete } from './couloir-de-tempete';
import { indicesDeDepart } from './marche-du-bois';
import { creerValeurDesForets } from './valeur-des-forets';
import { proprietaireDuJoueur } from './unites-du-monde';

export interface DepartDuScenario {
  nom: NomDeScenario;
  fichier: FichierDeScenario;
  // `valeur` : au premier jour, elle tient lieu de prix d'achat.
  foretsDuJoueur: { unite: number; valeur: Centimes }[];
  tempete: AxeDeTempete & { le: number };
  // Le joueur arrive ce jour-là, après l'année des bots seuls (D-0290 P4).
  ouvertureLe: number;
  finLe: number;
  // Les aides au transport et au stockage du bois couché.
  aidesLe: number;
}

const NOMBRE_DE_PARCELLES = 10; // constante : D-0214 K2, « une dizaine de parcelles »
const MOITIE = 0.5; // constante : D-0214 K4, « environ la moitié lourdement » ; et essence principale d'une forêt
const DIRECTION_MEDIANE = 0.5; // constante : milieu des directions de D-0230 T2, faute de précision dans D-0214
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier
const M2_PAR_HA = 10_000; // constante : unité de surface

export function jourDeJeuDe({ annee, mois, jour }: DateCivile, fichier: FichierDeScenario): number {
  let rang = (annee - premiereAnnee(fichier)) * joursParAnnee() + jour - 1;
  for (let m = 1; m < mois; m++) rang += longueurDuMois(m);
  return rang;
}

// D-0214 K5, D-0370 P5 : au début du 2e mois après la tempête. En 2009, les circulaires sont du 5 mars.
export function ouvertureDesAides({ evenement: { date }, aides }: FichierDeScenario): DateCivile {
  const { ouvertureMoisApres } = aides.find(({ sorte }) => sorte === 'transport_chablis')!;
  const mois = date.mois - 1 + ouvertureMoisApres;
  return { annee: date.annee + Math.floor(mois / MOIS_PAR_AN), mois: (mois % MOIS_PAR_AN) + 1, jour: 1 };
}

export function mondeDuScenario(fichier: FichierDeScenario, bassin: BassinDeLaPartie, p: Parametres): Monde {
  const monde = creerMonde(bassin, p);
  monde.scenario = creerDepartDuScenario(fichier, monde, foretDeDepart(bassin.paquet, bassin.region, p).unites, p);
  monde.tresoreriesDeDepart[monde.joueur] = tresorerieDuJoueur(monde.scenario, monde, p);
  return monde;
}

function creerDepartDuScenario(fichier: FichierDeScenario, monde: Monde, unites: UniteForestiere[], p: Parametres): DepartDuScenario {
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

const TOUT_LE_VOLUME = 10_000; // constante : parts d'essence en dix-millièmes

// D-0214 K2 : un an de frais à l'ouverture. L'année des bots seuls coûte la même somme avant.
function tresorerieDuJoueur({ foretsDuJoueur }: DepartDuScenario, { unites, joueur }: Monde, p: Parametres): Centimes {
  const surfaceHa = foretsDuJoueur.reduce((s, { unite }) => s + unites[unite].surfaceM2, 0) / M2_PAR_HA;
  const fraisDUnAn = chargesDUneForet({ ...proprietaireDuJoueur(joueur), surfaceHa }, p) * MOIS_PAR_AN;
  return fraisDUnAn + tresorerieDeDepart(fraisDUnAn);
}

// Les scénarios jouables, la région dont ils suivent les paramètres et le vrai territoire où ils
// se jouent (D-0173, D-0196).
export type NomDeScenario = 'klaus';
export const REGION_DU_SCENARIO: Record<NomDeScenario, string> = { klaus: 'nouvelle_aquitaine' };
export const TERRITOIRE_DU_SCENARIO: Record<NomDeScenario, string> = { klaus: 'landes' };
const SURFACES: Record<NomDeScenario, string> = { klaus: 'surface_joueur_sc1' };

// La surface du joueur est un paramètre du fichier : tant qu'il ne la donne pas, le scénario ne se joue pas.
export const fichierDuScenario = (nom: NomDeScenario, p: Parametres): FichierDeScenario | null =>
  SURFACES[nom] in p.valeurs ? sc1(lireNombre(p, SURFACES[nom])) : null;

export const scenariosJouables = (p: Parametres): NomDeScenario[] =>
  (Object.keys(SURFACES) as NomDeScenario[]).filter((nom) => fichierDuScenario(nom, p) !== null);
