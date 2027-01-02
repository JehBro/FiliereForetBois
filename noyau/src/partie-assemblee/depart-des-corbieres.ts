// Le départ de « Feu des Corbières » dans la partie complète (U-0163, D-0217) : les forêts du joueur, sa
// trésorerie, et les forêts que le feu traversera. Tout découle du fichier du scénario et du bassin,
// jamais du hasard de la partie.

import type { Centimes } from '../argent/argent';
import { estUnPin } from '../foret/chablis';
import type { UniteForestiere } from '../foret/module-croissance';
import { lireNombre, type Parametres } from '../parametres';
import { jourDeJeuDe, partDetruite, tresorerieDeDepartSc3, type FichierCorbieres } from '../scenarios/scenarios';
import { creerAssurances } from './assurances-des-forets';
import { creerDebroussaillement } from './debroussaillement-des-forets';
import type { DepartDesCorbieres } from './depart-du-scenario';
import { indicesDeDepart } from './marche-du-bois';
import { chargesDUneForet, type Monde } from './monde';
import { creerTaxeFonciere } from './taxe-fonciere';
import { proprietaireDuJoueur } from './unites-du-monde';
import { creerValeurDesForets } from './valeur-des-forets';

// D-0217 C2 : des pins, avec du taillis de chêne.
const PARCELLES_DE_PIN = 7; // constante : D-0383 P5
const PARCELLES_DE_CHENE = 3; // constante : D-0383 P5
const MOITIE = 0.5; // constante : essence principale d'une forêt, et milieu d'un rang
const TOUT_LE_VOLUME = 10_000; // constante : parts d'essence en dix-millièmes
const M2_PAR_HA = 10_000; // constante : unité de surface
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier
// Répartit régulièrement les forêts détruites parmi celles que le feu traverse.
const RANGS = 10; // constante : sur dix forêts de suite, chaque dixième sert une fois
const SAUT = 7; // constante : premier avec 10, pour ne pas détruire les sept premières de suite

export function creerDepartDesCorbieres(fichier: FichierCorbieres, monde: Monde, unites: UniteForestiere[], p: Parametres): { depart: DepartDesCorbieres; tresorerie: Centimes } {
  const traversees = lesForetsTraversees(monde, lireNombre(p, 'surface_parcourue_feu_sc3'));
  const siennes = choisirLesForets(fichier, traversees, monde, unites);
  // D-0383 P4 : la cotisation suit l'équipement, dès les frais du premier mois.
  if (fichier.joueur.massifEquipe) for (const unite of siennes) monde.massifsEquipesDfci.add(monde.unites[unite].massif);
  const { valeurDeLaForet } = creerValeurDesForets(() => monde, p);
  const indices = indicesDeDepart(p);
  const aLui = new Set(siennes);
  const ouvertureLe = jourDeJeuDe(fichier.ouverture, fichier);
  return {
    depart: {
      nom: 'corbieres',
      fichier,
      foretsDuJoueur: siennes.map((unite) => ({ unite, valeur: valeurDeLaForet(unites[unite], unite, indices, 'joueur') })),
      // Chacune avec sa résistance : le feu détruit les moins résistantes, la même part chez le joueur qu'ailleurs.
      traversees: [siennes, traversees.filter((unite) => !aLui.has(unite))].flatMap((liste) => liste.map((unite, rang) => ({ unite, resistance: (((rang * SAUT) % RANGS) + MOITIE) / RANGS }))),
      feuLe: jourDeJeuDe(fichier.feu, fichier),
      ouvertureLe,
      finLe: jourDeJeuDe(fichier.fin, fichier),
    },
    tresorerie: tresorerieAuDepart(siennes, ouvertureLe, monde, unites, p),
  };
}

// D-0217 C3 : ce que le feu détruit ce jour-là. Une forêt est détruite en entier ou pas du tout, sinon
// il n'y aurait rien à reconstituer ; une préparation complète en sauve la moitié.
export function foretsDetruites({ fichier, traversees }: Pick<DepartDesCorbieres, 'fichier' | 'traversees'>, debroussaillees: ReadonlySet<number>, effetEquipementsDfci: number): number[] {
  return traversees.filter(({ unite, resistance }) => resistance < partDetruite(fichier, debroussaillees.has(unite) ? 1 : 0, effetEquipementsDfci)).map(({ unite }) => unite);
}

// Les plus proches du milieu du territoire, qui est aussi le lieu du départ de feu.
function lesForetsTraversees({ unites }: Monde, surfaceHa: number): number[] {
  const milieu = { x: moyenne(unites.map((u) => u.centre.x)), y: moyenne(unites.map((u) => u.centre.y)) };
  const ecart = ({ centre: { x, y } }: Monde['unites'][number]) => carre(x - milieu.x) + carre(y - milieu.y);
  const rangees = unites.map((unite, rang) => ({ rang, surfaceM2: unite.surfaceM2, loin: ecart(unite) })).sort((a, b) => a.loin - b.loin || a.rang - b.rang);
  let reste = surfaceHa * M2_PAR_HA;
  return rangees.filter(({ surfaceM2 }) => {
    const brule = reste > 0;
    reste -= surfaceM2;
    return brule;
  }).map(({ rang }) => rang);
}

const carre = (x: number) => x * x;
const moyenne = (valeurs: number[]) => valeurs.reduce((s, x) => s + x, 0) / valeurs.length;

// D-0217 C2 et C3 : des forêts privées, toutes sur le passage du feu, environ de la même surface.
function choisirLesForets({ joueur }: FichierCorbieres, traversees: number[], monde: Monde, unites: UniteForestiere[]): number[] {
  const surfaceViseeM2 = (joueur.surfaceHa * M2_PAR_HA) / (PARCELLES_DE_PIN + PARCELLES_DE_CHENE);
  const part = (rang: number, convient: (essence: string) => boolean) =>
    unites[rang].essences.reduce((s, { essence, dixMilliemes }) => s + (convient(essence) ? dixMilliemes : 0), 0) / TOUT_LE_VOLUME;
  const ecart = (rang: number) => Math.abs(unites[rang].surfaceM2 - surfaceViseeM2);
  const privees = traversees.filter((rang) => monde.unites[rang].proprietaire.archetype !== 'publique').sort((a, b) => ecart(a) - ecart(b) || a - b);
  const prendre = (nombre: number, quoi: string, convient: (rang: number) => boolean) => {
    const choisies = privees.filter(convient).slice(0, nombre);
    if (choisies.length < nombre) throw new Error(`scénario : pas assez de forêts de ${quoi} sur le passage du feu`);
    return choisies;
  };
  return [
    ...prendre(PARCELLES_DE_PIN, 'pin', (rang) => part(rang, estUnPin) >= MOITIE),
    // D-0289 P8 : le chêne vert se lit comme un chêne pubescent.
    ...prendre(PARCELLES_DE_CHENE, 'chêne', (rang) => unites[rang].peuplement.traitement === 'taillis' && part(rang, (essence) => essence === 'chene_pubescent') >= MOITIE),
  ].sort((a, b) => a - b);
}

// D-0217 C2 : un an de frais, et de quoi payer le débroussaillement de toutes ses forêts ou leur
// assurance. S'y ajoutent les frais des mois joués par les bots seuls, avant son arrivée.
function tresorerieAuDepart(siennes: number[], ouvertureLe: number, monde: Monde, unites: UniteForestiere[], p: Parametres): Centimes {
  const surfaceHa = siennes.reduce((s, rang) => s + monde.unites[rang].surfaceM2, 0) / M2_PAR_HA;
  const fraisDUnAn = chargesDUneForet({ ...proprietaireDuJoueur(monde.joueur), unites: siennes, surfaceHa }, monde, p) * MOIS_PAR_AN - creerTaxeFonciere(() => monde, p).exonereParAn(siennes, unites);
  const debroussaillement = creerDebroussaillement(() => monde, p);
  const assurances = creerAssurances(() => monde, p);
  const pourToutes = (cout: (unite: number) => Centimes) => siennes.reduce((s, unite) => s + cout(unite), 0);
  const lesPrimes = assurances.garanties.map((garantie) => pourToutes((unite) => assurances.prime(unite, garantie)));
  return Math.round((fraisDUnAn * ouvertureLe) / JOURS_PAR_AN) + tresorerieDeDepartSc3(fraisDUnAn, pourToutes(debroussaillement.coutDuPremierPassage), Math.max(...lesPrimes));
}
