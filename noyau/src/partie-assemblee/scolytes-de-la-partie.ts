// Les scolytes, massif par massif (D-0231, D-0291 P1). L'épicéa est leur premier hôte ; le sapin
// n'est attaqué que les années sèches ; un pin, seulement quand il est déjà au sol.
//
// Pendant « Scolytes dans l'Est », l'épidémie est imposée : les mêmes parts et les mêmes dates pour tous
// (D-0174 G1, D-0216 P3 et P4).
//
// Le 1er mai, on relève les épicéas au sol ou morts que personne n'a sortis avant l'envol. À la
// fin de l'été, une épidémie commence, dure ou retombe, et tue sa part des arbres hôtes du massif.

import { creerAleas, parametresAleasDepuis } from '../foret/aleas';
import { chablisAVendre, estUnPin, type Chablis } from '../foret/chablis';
import { effetAnnee } from '../foret/climat';
import { volumeSurPied } from '../foret/croissance';
import { versM3ParHa } from '../foret/grandeurs';
import type { EtatDeLaForet, UniteForestiere } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { anneeDe, estPremierJourDuMois, positionDansLAnnee } from '../temps/calendrier';
import { creerDegatsEnForet, type Coup } from './degats-en-foret';
import type { DepartDesScolytes } from './depart-du-scenario';
import type { Monde } from './monde';
import { uniformePour } from './ordres';

export interface EtatDesScolytes {
  // Par massif en épidémie : l'année où elle en est, et les étés calmes de suite.
  epidemies: Record<string, { annee: number; etesCalmes: number }>;
  // Unités d'où les insectes se sont envolés au dernier printemps.
  sources: number[];
  // Massifs où une tempête a laissé trop d'épicéas au sol jusqu'au deuxième printemps.
  massifsCharges: number[];
}

const MAI = 5; // constante : D-0231 S4, après l'envol de fin avril
const SEPTEMBRE = 9; // constante : l'été est fini
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const M2_PAR_HA = 10_000; // constante : unité de surface
const TOUT_LE_VOLUME = 10_000; // constante : parts d'essence en dix-millièmes
const PART_PRES_DES_ANCIENS = 0.8; // constante : D-0231 S3 (S-0297), 80 % des nouveaux foyers…
const DISTANCE_D_ENVOL_M = 500; // constante : …à moins de 500 m
const PINS_AU_SOL_ATTAQUES = { min: 0.05, max: 0.1 }; // constante : D-0231 S1 (S-0295), 5 à 10 % des chablis de pin en 1999
const EPICEA = ['epicea'];
const EPICEA_ET_SAPIN = ['epicea', 'sapin'];

export function creerScolytes(monde: () => Monde, p: Parametres) {
  const regles = creerAleas(parametresAleasDepuis(p));
  const abattreDesArbres = creerDegatsEnForet(monde, p);
  const seuilDeChablis = lireNombre(p, 'seuil_chablis_scolytes_m3_ha');
  const seuilDeSecheresse = lireNombre(p, 'seuil_annee_seche_z');

  const partDesHotes = (essences: UniteForestiere['essences'], hotes = EPICEA) => essences.filter((e) => hotes.includes(e.essence)).reduce((s, e) => s + e.dixMilliemes, 0) / TOUT_LE_VOLUME;
  const m3De = ({ volumeParClasse, essences }: Pick<Chablis, 'volumeParClasse' | 'essences'>, rang: number, hotes = EPICEA) =>
    versM3ParHa(volumeSurPied({ volumeParClasse })) * partDesHotes(essences, hotes) * (monde().unites[rang].surfaceM2 / M2_PAR_HA);

  function releverLePrintemps(etat: EtatDesScolytes, contexte: ContexteDePas): EtatDesScolytes {
    attaquerLesPinsAuSol(contexte);
    const { unites } = contexte.lire<EtatDeLaForet>('croissance');
    const ilYAUnAn = contexte.jourDeJeu - JOURS_PAR_AN;
    const auSol = (rang: number, choisir: (c: Chablis) => boolean) => chablisAVendre(unites[rang]).filter(choisir).reduce((s, c) => s + m3De(c, rang), 0);
    const sources = unites.flatMap((_, rang) => (auSol(rang, () => true) > 0 ? [rang] : []));
    // Deuxième printemps : la tempête date d'avant le 1er mai de l'an dernier.
    const massifsCharges = [...monde().massifs].filter(([, rangs]) => {
      const m3 = rangs.reduce((s, rang) => s + auSol(rang, (c) => c.cause === 'tempete' && c.depuis <= ilYAUnAn), 0);
      return m3 > seuilDeChablis * surfaceHa(rangs);
    }).map(([massif]) => massif);
    return { ...etat, sources, massifsCharges };
  }

  // Les pins tombés l'hiver dernier : leur bois se dégrade plus vite (D-0231 S1 et S6).
  function attaquerLesPinsAuSol(contexte: ContexteDePas): void {
    const { unites } = contexte.lire<EtatDeLaForet>('croissance');
    const { min, max } = PINS_AU_SOL_ATTAQUES;
    const part = min + (max - min) * uniformePour(contexte, 'pins_attaques');
    const auSol = unites.flatMap((unite, rang) => (chablisAVendre(unite).some((c) => c.cause === 'tempete' && contexte.jourDeJeu - c.depuis < JOURS_PAR_AN && c.essences.some((e) => estUnPin(e.essence))) ? [rang] : []));
    const attaquees = auSol.filter((rang) => uniformePour(contexte, `pins_attaques:${rang}`) < part);
    if (attaquees.length > 0) contexte.ordonner('croissance', { type: 'attaquer_les_pins_au_sol', unites: attaquees });
  }

  const surfaceHa = (rangs: number[]) => rangs.reduce((s, rang) => s + monde().unites[rang].surfaceM2, 0) / M2_PAR_HA;

  // Dit si une unité est à portée d'une des sources ; les sources sont rangées par carré.
  function voisinageDes(sources: number[]): (rang: number) => boolean {
    const carre = (rang: number, dx = 0, dy = 0) => {
      const { x, y } = monde().unites[rang].lieu;
      return `${Math.floor(x / DISTANCE_D_ENVOL_M) + dx}:${Math.floor(y / DISTANCE_D_ENVOL_M) + dy}`;
    };
    const parCarre = new Map<string, number[]>();
    for (const rang of sources) parCarre.set(carre(rang), [...(parCarre.get(carre(rang)) ?? []), rang]);
    const aPortee = (a: number, b: number) => {
      const [u, v] = [monde().unites[a].lieu, monde().unites[b].lieu];
      return (u.x - v.x) * (u.x - v.x) + (u.y - v.y) * (u.y - v.y) < DISTANCE_D_ENVOL_M * DISTANCE_D_ENVOL_M;
    };
    const VOISINS = [-1, 0, 1];
    return (rang) => VOISINS.some((dx) => VOISINS.some((dy) => (parCarre.get(carre(rang, dx, dy)) ?? []).some((source) => aPortee(rang, source))));
  }

  // Les foyers d'un massif, jusqu'à la part que l'épidémie tue cette année. Un foyer prend tous les
  // arbres hôtes de son unité ; le dernier, ce qu'il en reste à tuer.
  function foyers(rangs: number[], hotes: string[], part: number, pres: (rang: number) => boolean, contexte: ContexteDePas): Coup[] {
    const { unites } = contexte.lire<EtatDeLaForet>('croissance');
    const candidats = rangs
      .map((rang) => ({ rang, m3: m3De({ volumeParClasse: unites[rang].peuplement.volumeParClasse, essences: unites[rang].essences }, rang, hotes) }))
      .filter((c) => c.m3 > 0)
      .map((c) => ({ ...c, ordre: uniformePour(contexte, `foyer:${c.rang}`) }))
      .sort((a, b) => a.ordre - b.ordre || a.rang - b.rang);
    const proches = candidats.filter((c) => pres(c.rang));
    const lointains = candidats.filter((c) => !pres(c.rang));
    let resteM3 = candidats.reduce((s, c) => s + c.m3, 0) * part;
    const coups: Coup[] = [];
    while (resteM3 > 0) {
      const prefere = uniformePour(contexte, `envol:${rangs[0]}:${coups.length}`) < PART_PRES_DES_ANCIENS ? [proches, lointains] : [lointains, proches];
      const foyer = prefere[0].shift() ?? prefere[1].shift();
      if (foyer === undefined) break;
      coups.push({ unite: foyer.rang, parts: Object.fromEntries(hotes.map((hote) => [hote, Math.min(1, resteM3 / foyer.m3)])) });
      resteM3 -= foyer.m3;
    }
    return coups;
  }

  function finirLEte(etat: EtatDesScolytes, contexte: ContexteDePas): EtatDesScolytes {
    const { graine, jourDeJeu } = contexte;
    const { unites } = contexte.lire<EtatDeLaForet>('croissance');
    // D-0291 P1 : année sèche et été chaud ne font qu'un, l'effet année de la région.
    const anneeSeche = effetAnnee(graine, monde().region, anneeDe(jourDeJeu), 1) - 1 < seuilDeSecheresse;
    const charges = new Set(etat.massifsCharges);
    const chablisFrais = (rang: number) => chablisAVendre(unites[rang]).some((c) => c.cause === 'tempete' && jourDeJeu - c.depuis < JOURS_PAR_AN && partDesHotes(c.essences) > 0);
    const pres = voisinageDes(etat.sources);
    const epidemies: EtatDesScolytes['epidemies'] = {};
    const coups: Coup[] = [];
    for (const [massif, rangs] of monde().massifs) {
      const enCours = etat.epidemies[massif];
      if (enCours === undefined && !anneeSeche && !charges.has(massif)) continue;
      const calme = !anneeSeche && !charges.has(massif) && !rangs.some(chablisFrais);
      const { annee, etesCalmes } = { annee: (enCours?.annee ?? 0) + 1, etesCalmes: calme ? enCours!.etesCalmes + 1 : 0 };
      if (regles.epidemieRetombe(etesCalmes)) continue;
      const siens = foyers(rangs, anneeSeche ? EPICEA_ET_SAPIN : EPICEA, regles.partEpiceaTuee(annee, anneeSeche, regles.parametres()), pres, contexte);
      // Un massif sans épicéa n'a pas d'épidémie.
      if (siens.length === 0) continue;
      epidemies[massif] = { annee, etesCalmes };
      coups.push(...siens);
    }
    abattreDesArbres('scolytes', coups, contexte);
    return { ...etat, epidemies };
  }

  // D-0381 P2 : chaque mois de la saison, une part de tout l'épicéa du bassin, près des foyers déjà
  // ouverts : ceux de l'an dernier, puis ceux de l'année. Après le scénario, le jeu libre reprend
  // l'épidémie où elle en est.
  function imposer(etat: EtatDesScolytes, { vagues }: DepartDesScolytes, contexte: ContexteDePas): EtatDesScolytes {
    const rang = vagues.findIndex(({ le }) => le === contexte.jourDeJeu);
    if (rang === -1) return etat;
    const { annee, part } = vagues[rang];
    const nouvelleAnnee = annee !== vagues[rang - 1]?.annee;
    const coups = foyers([...monde().unites.keys()], EPICEA, part, voisinageDes(etat.sources), contexte);
    abattreDesArbres('scolytes', coups, contexte);
    const touches = new Set(coups.map(({ unite }) => monde().unites[unite].massif));
    return { epidemies: { ...etat.epidemies, ...Object.fromEntries([...touches].map((massif) => [massif, { annee, etesCalmes: 0 }])) }, sources: [...(nouvelleAnnee ? [] : etat.sources), ...coups.map(({ unite }) => unite)], massifsCharges: [] };
  }

  return {
    suivre(etat: EtatDesScolytes, contexte: ContexteDePas): EtatDesScolytes {
      const { scenario } = monde();
      if (scenario?.nom === 'scolytes' && contexte.jourDeJeu <= scenario.finLe) return imposer(etat, scenario, contexte);
      if (!estPremierJourDuMois(contexte.jourDeJeu)) return etat;
      const { mois } = positionDansLAnnee(contexte.jourDeJeu);
      if (mois === MAI) return releverLePrintemps(etat, contexte);
      return mois === SEPTEMBRE ? finirLEte(etat, contexte) : etat;
    },
  };
}
