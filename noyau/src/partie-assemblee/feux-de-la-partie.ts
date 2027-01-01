// Les feux de forêt, mois par mois (D-0232 I1 bis et I2, D-0291 P2, D-0293 P5, D-0331, D-0333 P4, D-0335).
//
// Un tirage par massif et par mois dit combien de feux partent. Un feu part là où sa cause est
// possible, sur une partie de la parcelle ; la plupart s'éteignent là. Les autres passent à toutes
// les voisines sous le vent, sauf là où une voie, une lisière ou les secours les arrêtent. Le nombre
// de départs est réglé pour que la forêt brûlée en moyenne soit celle du fichier.

import { creerAleas, parametresAleasDepuis, type CauseDeDepart } from '../foret/aleas';
import { effetAnnee } from '../foret/climat';
import { lireEcartsDeLEffetAnnee, type TypeDePeuplement } from '../foret/lois-du-fichier';
import type { EtatDeLaForet, UniteForestiere } from '../foret/module-croissance';
import { creerRisqueDeFeu, type TypeCombustible } from '../foret/risque-de-feu';
import { creerHasard, deriverGraine, tirerEntier } from '../hasard/hasard';
import { NOMBRE_DE_MOTS_32 } from '../hasard/mots32';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import { sinusEtCosinus } from '../calcul/fonctions';
import { anneeDe, positionDansLAnnee } from '../temps/calendrier';
import type { EtatDeLExploitation } from './chantiers';
import { creerDegatsEnForet, type Coup } from './degats-en-foret';
import type { EtatDesForets } from './proprietes';
import { foretsDetruites } from './depart-des-corbieres';
import type { Monde } from './monde';
import { uniformePour } from './ordres';

const COMBUSTIBLE: Record<TypeDePeuplement, TypeCombustible> = {
  1: 'chenes', 2: 'autres_feuillus', 3: 'autres_feuillus', 4: 'resineux_plantation', 5: 'resineux_montagne', 6: 'taillis', 7: 'peupleraie', // constante : types de peuplement de D-0188
};
const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const QUARTS_DE_TOUR = 4; // constante : dans un tour complet
const DEGRES_PAR_QUART = 90; // constante : unité d'angle
const ANNEE_ORDINAIRE = 2; // constante : 2 − effet de l'année, soit 1 en moyenne, plus une année sèche, moins une année humide
const INTERFACE_M = 200; // constante : D-0232 I5 (S-0099), une construction à moins de 200 m des bois
const FEUX_D_ESSAI = 400; // constante : assez pour une moyenne, sans effet sur le jeu

type Tirer = () => number;

export function creerFeux(monde: () => Monde, p: Parametres) {
  const risque = creerRisqueDeFeu(p);
  const regles = creerAleas(parametresAleasDepuis(p));
  const abattreDesArbres = creerDegatsEnForet(monde, p);
  const partDesCauses = lireTable(p, 'repartition_causes_feu') as Record<CauseDeDepart, number>;
  const poidsDeLAnnee = Array.from({ length: MOIS_PAR_AN }, (_, i) => risque.poidsMensuelDuFeu(i + 1)).reduce((s, x) => s + x, 0);
  // D-0232 I4, D-0241 R3 : une forêt débroussaillée brûle plus souvent en faible intensité. Elle compte
  // comme une préparation complète, les autres comme aucune.
  const partDetruite = (debroussaillee: boolean) => 1 - regles.partFaibleIntensite(debroussaillee ? 1 : 0, lireNombre(p, 'effet_equipements_dfci'));
  const lutte = { chanceArretSecours: lireNombre(p, 'chance_arret_secours'), facteurMassifEquipe: lireNombre(p, 'facteur_massif_equipe_dfci'), chanceArretSansCoupure: lireNombre(p, 'chance_arret_sans_coupure') };
  const [extinctionOrdinaire, extinctionEnDangerExtreme] = [lireNombre(p, 'chance_extinction_au_depart'), lireNombre(p, 'chance_extinction_danger_extreme')];
  const partNaissante = lireNombre(p, 'part_parcelle_feu_naissant');
  // Dans un massif équipé, les pistes sont au gabarit des engins de secours (D-0333, D-0334 P5).
  const chancesDePasser = (equipe: boolean) => ({
    route: 1 - regles.chanceDArretAvecSecours('route', equipe, lutte),
    piste: 1 - regles.chanceDArretAvecSecours(equipe ? 'piste_dfci' : 'autre_piste', equipe, lutte),
    aucune: 1 - regles.chanceDArretAvecSecours(null, equipe, lutte),
  });
  const [ordinaires, equipes] = [chancesDePasser(false), chancesDePasser(true)];
  const combustibiliteDe = ({ type, eclaircieLe }: UniteForestiere, debroussaillee: boolean, jour: number) =>
    risque.combustibilite(COMBUSTIBLE[type], { sousBoisDeLande: false, debroussaillee, anneesDepuisEclaircie: eclaircieLe === undefined ? null : (jour - eclaircieLe) / JOURS_PAR_AN });

  // Où chaque cause peut allumer un feu. La foudre tombe partout.
  function lieuxDesCauses({ lire }: ContexteDePas): Record<CauseDeDepart, (rang: number) => boolean> {
    const enChantier = new Set(lire<EtatDeLExploitation>('exploitation').bois.filter((b) => b.entame === true).map((b) => b.unite));
    const pretDUneRoute = (rang: number) => monde().unites[rang].bordeUneRoute;
    return {
      travaux: (rang) => enChantier.has(rang),
      interface_habitat_foret: (rang) => monde().unites[rang].distanceAuBatiM <= INTERFACE_M,
      infrastructures: pretDUneRoute,
      malveillance: pretDUneRoute,
      foudre: () => true,
    };
  }

  // Les voisines sous le vent, et la chance que le feu passe jusqu'à chacune.
  function lesSuivantes(rang: number, vent: { sinus: number; cosinus: number }): { rang: number; passage: number }[] {
    const { centre, voisines, separations, massif } = monde().unites[rang];
    const chances = monde().massifsEquipesDfci.has(massif) ? equipes : ordinaires;
    const sousLeVent = (voisine: number) => {
      const autre = monde().unites[voisine].centre;
      return (autre.x - centre.x) * vent.sinus + (autre.y - centre.y) * vent.cosinus > 0;
    };
    const atteintes = regles.voisinesAtteintesParLeFeu(voisines.map((voisine, k) => ({ id: k, sousLeVent: sousLeVent(voisine) })));
    return atteintes.map((k) => ({ rang: voisines[k], passage: chances[separations[k] ?? 'aucune'] }));
  }

  // Les unités que brûle un feu que personne n'a éteint à son départ, dans l'ordre. Une végétation peu combustible peut aussi l'éteindre.
  function etendre(depart: number, combustibilite: (rang: number) => number, tirer: Tirer): number[] {
    const vent = directionDuVent(tirer());
    const brulees = new Set([depart]);
    // L'ensemble grandit pendant qu'on le parcourt : chaque unité brûlée menace à son tour ses voisines.
    for (const brulee of brulees) {
      for (const { rang, passage } of lesSuivantes(brulee, vent)) {
        if (!brulees.has(rang) && tirer() < passage * Math.min(1, combustibilite(rang))) brulees.add(rang);
      }
    }
    return [...brulees];
  }

  const surfaceDe = (rangs: number[]) => rangs.reduce((s, rang) => s + monde().unites[rang].surfaceM2, 0);

  const surfaceNaissante = (rang: number) => regles.surfaceDuFeuNaissant(surfaceDe([rang]), partNaissante);

  // Ce que brûle un feu en moyenne, selon le danger du mois, sur des feux d'essai dont les tirages ne servent qu'à cela.
  function tailleMoyenneM2(combustibilite: (rang: number) => number, extreme: boolean): number {
    const chanceExtinction = extreme ? extinctionEnDangerExtreme : extinctionOrdinaire;
    let hasard = creerHasard(deriverGraine(0, 'feux_d_essai', 0));
    const tirer = () => {
      const tirage = tirerEntier(hasard, 0, NOMBRE_DE_MOTS_32 - 1);
      hasard = tirage.etat;
      return tirage.valeur / NOMBRE_DE_MOTS_32;
    };
    const choisir = creerChoix(monde().unites.map((_, rang) => rang), (rang) => surfaceDe([rang]) * combustibilite(rang));
    let total = 0;
    for (let feu = 0; feu < FEUX_D_ESSAI; feu++) {
      const depart = choisir(tirer());
      total += chanceExtinction * surfaceNaissante(depart) + (1 - chanceExtinction) * surfaceDe(etendre(depart, combustibilite, tirer));
    }
    return total / FEUX_D_ESSAI;
  }

  // D-0332 P4. L'effet de l'année est mesuré en écarts-types : le même tirage que pour la forêt.
  function dangerExtreme({ graine, jourDeJeu }: ContexteDePas): boolean {
    const ecart = effetAnnee(graine, monde().region, anneeDe(jourDeJeu), 1) - 1;
    return regles.dangerDeFeuExtreme(risque.poidsMensuelDuFeu(positionDansLAnnee(jourDeJeu).mois), ecart, 1, lireNombre(p, 'seuil_danger_feu_extreme'));
  }

  return {
    dangerExtreme,

    // D-0217 C3 : le feu d'un scénario, à la même date et au même endroit pour tous. Les autres feux continuent.
    brulerPourLeScenario(contexte: ContexteDePas): void {
      const { scenario } = monde();
      if (scenario?.nom !== 'corbieres' || scenario.feuLe !== contexte.jourDeJeu) return;
      const { unites } = contexte.lire<EtatDeLaForet>('croissance');
      const debroussaillees = new Set(contexte.lire<EtatDesForets>('forets').debroussaillees.map((d) => d.unite));
      const detruites = foretsDetruites(scenario, debroussaillees, lireNombre(p, 'effet_equipements_dfci')).sort((a, b) => a - b);
      abattreDesArbres('feu', detruites.map((unite): Coup => ({ unite, parts: Object.fromEntries(unites[unite].essences.map((e) => [e.essence, 1])) })), contexte);
    },

    bruler(contexte: ContexteDePas): void {
      const { unites } = contexte.lire<EtatDeLaForet>('croissance');
      const { mois } = positionDansLAnnee(contexte.jourDeJeu);
      const { region } = monde();
      const debroussaillees = new Set(contexte.lire<EtatDesForets>('forets').debroussaillees.map((d) => d.unite));
      const combustibilite = (rang: number) => combustibiliteDe(unites[rang], debroussaillees.has(rang), contexte.jourDeJeu);
      const danger = Math.max(0, ANNEE_ORDINAIRE - effetAnnee(contexte.graine, region, anneeDe(contexte.jourDeJeu), lireEcartsDeLEffetAnnee(p, region).resineux));
      const partDuMois = (danger * risque.partDeForetBruleeParAn(region) * risque.poidsMensuelDuFeu(mois)) / poidsDeLAnnee;
      if (partDuMois === 0) return;
      const extreme = dangerExtreme(contexte);
      const tailleMoyenne = tailleMoyenneM2(combustibilite, extreme);
      const possible = lieuxDesCauses(contexte);
      const poids = (rang: number) => surfaceDe([rang]) * combustibilite(rang);

      // Part brûlée de chaque unité : petite si le feu s'est éteint à son départ (D-0334 P1).
      const brulees = new Map<number, number>();
      for (const [massif, rangs] of monde().massifs) {
        const attendueM2 = partDuMois * rangs.reduce((s, rang) => s + poids(rang), 0);
        const departs = nombreDeDeparts(attendueM2 / tailleMoyenne, uniformePour(contexte, `feu:${massif}`));
        if (departs === 0) continue;
        let numero = 0;
        const tirer = () => uniformePour(contexte, `feu:${massif}:${numero++}`);
        // Les causes que rien ne permet dans ce massif laissent leur part aux autres.
        const causes = regles.causesDeDepart().filter((cause) => rangs.some(possible[cause]));
        for (let feu = 0; feu < departs; feu++) {
          const cause = creerChoix(causes, (c) => partDesCauses[c])(tirer());
          const depart = creerChoix(rangs.filter(possible[cause]), poids)(tirer());
          if (regles.eteintAuDepart(tirer(), extinctionOrdinaire, extinctionEnDangerExtreme, extreme)) brulees.set(depart, Math.max(partNaissante, brulees.get(depart) ?? 0));
          else for (const rang of etendre(depart, combustibilite, tirer)) brulees.set(rang, 1);
        }
      }
      const coups = [...brulees].sort(([a], [b]) => a - b).map(([unite, part]): Coup => ({ unite, parts: Object.fromEntries(unites[unite].essences.map((e) => [e.essence, partDetruite(debroussaillees.has(unite)) * part])) }));
      abattreDesArbres('feu', coups, contexte);
    },
  };
}

// Le vent souffle de partout avec la même chance (aucune rose des vents dans le registre).
function directionDuVent(tirage: number): { sinus: number; cosinus: number } {
  const quart = Math.floor(tirage * QUARTS_DE_TOUR);
  let { sinus, cosinus } = sinusEtCosinus((tirage * QUARTS_DE_TOUR - quart) * DEGRES_PAR_QUART);
  for (let k = 0; k < quart; k++) [sinus, cosinus] = [cosinus, -sinus];
  return { sinus, cosinus };
}

// Un grand massif peut brûler en plusieurs endroits le même mois ; le reste de la division se tire au sort.
const nombreDeDeparts = (attendus: number, tirage: number): number => Math.floor(attendus) + (tirage < attendus - Math.floor(attendus) ? 1 : 0);

// Prépare un tirage parmi des objets, chacun selon son poids ; le tirage est entre 0 et 1.
function creerChoix<T>(objets: T[], poids: (objet: T) => number): (tirage: number) => T {
  const cumuls: number[] = [];
  for (const objet of objets) cumuls.push((cumuls[cumuls.length - 1] ?? 0) + poids(objet));
  const total = cumuls[cumuls.length - 1];
  return (tirage) => {
    const rang = cumuls.findIndex((cumul) => tirage * total < cumul);
    return objets[rang < 0 ? objets.length - 1 : rang];
  };
}
