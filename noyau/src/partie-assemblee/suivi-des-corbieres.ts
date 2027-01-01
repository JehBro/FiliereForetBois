// Ce que « Feu des Corbières » mesure pendant la partie, et son bilan (U-0163, D-0217 C7, D-0211 T4) : ce
// que le joueur a perdu une fois indemnisé, et ses forêts reconstituées ou non.

import type { Centimes } from '../argent/argent';
import type { EtatDeLaForet, UniteForestiere } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import { lireNombre } from '../parametres';
import type { LireModule } from './commandes-de-foret';
import { foretsDetruites } from './depart-des-corbieres';
import type { DepartDesCorbieres } from './depart-du-scenario';
import type { Monde } from './monde';
import { annoncer, type EtatDeLEconomie } from './ordres';
import type { EtatDesForets } from './proprietes';

export interface SuiviDesCorbieres {
  // La veille au soir : le joueur arrive le matin de l'ouverture.
  ouverture: { valeurNetteCentimes: Centimes } | null;
  veille: { valeurNetteCentimes: Centimes; indemnitesCentimes: Centimes } | null;
  // Le soir du feu, indemnités comprises.
  feu: {
    traverseesHa: number;
    detruitesHa: number;
    // Celles du joueur, parmi les siennes.
    siennes: number[];
    debroussailleesHa: number;
    perteNetteCentimes: Centimes;
    indemnitesCentimes: Centimes;
  } | null;
  bilan: { valeurNetteCentimes: Centimes; reconstitueesHa: number; gardeesHa: number } | null;
}

export interface VueDesCorbieres<D = number> {
  id: 'corbieres';
  surfaceDuJoueurHa: number;
  ouverture: { valeurNetteCentimes: Centimes };
  // null : rien n'est encore arrivé. Le joueur sait seulement que sa forêt est à risque.
  feu: { le: D; finLe: D; traverseesHa: number; detruitesHa: number; detruitesDuJoueurHa: number; debroussailleesHa: number; perteNetteCentimes: Centimes; indemnitesCentimes: Centimes } | null;
  // `gardeesHa` : les forêts détruites que le joueur n'a pas vendues depuis.
  bilan: NonNullable<SuiviDesCorbieres['bilan']> | null;
}

const M2_PAR_HA = 10_000; // constante : unité de surface

// Un scénario se joue sur les forêts de son premier jour : ce que le joueur redessine après n'y change rien.
const surfaceHa = ({ unites }: Monde, rangs: number[]) => rangs.reduce((s, rang) => s + unites[rang].surfaceDeDepartM2, 0) / M2_PAR_HA;

export function creerSuiviDesCorbieres(monde: () => Monde, scenario: () => DepartDesCorbieres, valeurNette: (lire: LireModule, jour: number) => Centimes, p: Parametres) {
  const indemnites = (lire: LireModule): Centimes =>
    lire<EtatDeLEconomie>('economie').mouvements.parMois.filter(({ poste }) => poste === 'indemnite_d_assurance').reduce((s, { montant }) => s + montant, 0);

  function mesurerLeFeu(veille: NonNullable<SuiviDesCorbieres['veille']>, { lire, jourDeJeu }: ContexteDePas): SuiviDesCorbieres['feu'] {
    const debroussaillees = new Set(lire<EtatDesForets>('forets').debroussaillees.map((d) => d.unite));
    const { foretsDuJoueur, traversees } = scenario();
    const detruites = foretsDetruites(scenario(), debroussaillees, lireNombre(p, 'effet_equipements_dfci'));
    const aLui = new Set(foretsDuJoueur.map(({ unite }) => unite).filter((unite) => lire<EtatDesForets>('forets').acquises[unite] === monde().joueur));
    return {
      traverseesHa: surfaceHa(monde(), traversees.map(({ unite }) => unite)),
      detruitesHa: surfaceHa(monde(), detruites),
      siennes: detruites.filter((unite) => aLui.has(unite)),
      debroussailleesHa: surfaceHa(monde(), [...aLui].filter((unite) => debroussaillees.has(unite))),
      perteNetteCentimes: veille.valeurNetteCentimes - valeurNette(lire, jourDeJeu),
      indemnitesCentimes: indemnites(lire) - veille.indemnitesCentimes,
    };
  }

  // D-0217 C5 : constatée quand de jeunes arbres poussent. Étouffés par la végétation, ils ne comptent pas.
  const estReconstituee = ({ repriseLe }: UniteForestiere, jour: number) => repriseLe === undefined || repriseLe <= jour;

  function agir(etat: SuiviDesCorbieres, contexte: ContexteDePas): SuiviDesCorbieres {
    const { jourDeJeu: jour, lire } = contexte;
    const { ouvertureLe, feuLe, finLe } = scenario();
    if (jour === ouvertureLe - 1) return { ...etat, ouverture: { valeurNetteCentimes: valeurNette(lire, jour) } };
    if (jour === feuLe - 1) return { ...etat, veille: { valeurNetteCentimes: valeurNette(lire, jour), indemnitesCentimes: indemnites(lire) } };
    if (jour === feuLe) return { ...etat, feu: mesurerLeFeu(etat.veille!, contexte) };
    if (jour !== finLe) return etat;
    const gardees = etat.feu!.siennes.filter((unite) => lire<EtatDesForets>('forets').acquises[unite] === monde().joueur);
    const { unites } = lire<EtatDeLaForet>('croissance');
    annoncer(contexte, { unite: null, nom: 'scenario_termine' });
    return { ...etat, bilan: { valeurNetteCentimes: valeurNette(lire, jour), gardeesHa: surfaceHa(monde(), gardees), reconstitueesHa: surfaceHa(monde(), gardees.filter((unite) => estReconstituee(unites[unite], jour))) } };
  }

  return {
    etatInitial: (): SuiviDesCorbieres => ({ ouverture: null, veille: null, feu: null, bilan: null }),
    agir,
    // Le bilan ne compte pas le bois brûlé vendu.
    compter: (etat: SuiviDesCorbieres): SuiviDesCorbieres => etat,
  };
}

// null pendant l'année des bots seuls : rien à montrer.
export function vueDesCorbieres(monde: Monde, { foretsDuJoueur, feuLe, finLe }: DepartDesCorbieres, { ouverture, feu, bilan }: SuiviDesCorbieres): VueDesCorbieres | null {
  if (ouverture === null) return null;
  let duFeu: VueDesCorbieres['feu'] = null;
  if (feu !== null) {
    const { siennes, ...mesures } = feu;
    duFeu = { le: feuLe, finLe, detruitesDuJoueurHa: surfaceHa(monde, siennes), ...mesures };
  }
  return { id: 'corbieres', surfaceDuJoueurHa: surfaceHa(monde, foretsDuJoueur.map(({ unite }) => unite)), ouverture, feu: duFeu, bilan };
}
