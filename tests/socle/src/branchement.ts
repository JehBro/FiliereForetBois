/**
 * Branchement des tests sur le code du jeu.
 *
 * C'est le SEUL fichier à modifier quand le noyau existe : remplacer chaque
 * module « non construit » par l'import réel, par exemple :
 *
 *   import * as argent from '../../../noyau/src/argent';
 *   export const Argent: ModuleArgent = argent;
 *
 * Tant qu'un module n'est pas branché, chacun de ses tests échoue avec le
 * message « pas encore construit » : c'est l'état rouge voulu au départ (TDD).
 */
import type {
  ModuleArgent,
  ModuleConnaissance,
  ModuleHasard,
  ModuleHorloge,
  ModuleJournal,
  ModuleOrdonnanceur,
  ModuleParametres,
  ModulePartie,
  ModuleProjection,
  ModuleTemps,
} from './contrat';
import * as argent from '../../../noyau/src/argent/argent';
import * as hasard from '../../../noyau/src/hasard/hasard';
import * as temps from '../../../noyau/src/temps';
import * as horloge from '../../../noyau/src/horloge/horloge';
import * as parametres from '../../../noyau/src/parametres';
import * as ordonnanceur from '../../../noyau/src/ordonnanceur/ordonnanceur';
import * as partie from '../../../noyau/src/partie/partie';
import * as journal from '../../../noyau/src/journal/journal';
import { creerProjection, type HypothesesDeProjection, type VuePourProjection } from '../../../noyau/src/foret/projection';
import { uniteExpertisee } from '../../../noyau/src/partie-assemblee/expertises';
import type { UniteForestiere } from '../../../noyau/src/foret/module-croissance';
import { PARAMETRES_DU_JEU } from '../../commun/parametres-du-jeu';

/** Dossier des sources du noyau, pour les tests qui lisent le code (noyau-pur). */
export const CHEMIN_SOURCES_NOYAU: string =
  process.env.FORETBOIS_NOYAU_SRC ?? '../../noyau/src';

// Toute la couche C0 est construite : chaque module est branché sur le noyau.
export const Argent: ModuleArgent = argent;
export const Hasard: ModuleHasard = hasard;
export const Temps: ModuleTemps = temps;
export const Horloge: ModuleHorloge = horloge;
export const Parametres: ModuleParametres = parametres;
export const Ordonnanceur: ModuleOrdonnanceur = ordonnanceur;
// Adaptation de forme seulement : la migration du contrat manipule un état aux
// champs plus lâches (graine absente, hasard « unknown ») que celui du noyau,
// ce que TypeScript refuse pour une fonction passée en argument. Les arguments
// sont transmis tels quels : le comportement est celui du noyau.
export const Partie: ModulePartie = {
  ...partie,
  changerDeVersion: (...argumentsDuContrat) =>
    partie.changerDeVersion(...(argumentsDuContrat as unknown as Parameters<typeof partie.changerDeVersion>)),
};
export const Journal: ModuleJournal = journal;

// Adaptation de forme seulement : le test nomme le type « futaie_reguliere_resineuse »,
// que la typologie du jeu ne connaît pas (type 4 plantation ou 5 montagne, D-0003). Il
// est traduit en type 4 ; la pureté sur la vue elle-même est vérifiée aussi dans noyau/.
const PROJECTION = creerProjection(PARAMETRES_DU_JEU);
interface VueDuTest {
  parcelles: { id: string; age: number; volumeM3ParHa: number }[];
}
export const Projection: ModuleProjection = {
  projeter(vue, objet, horizonAnnees, hypotheses) {
    const parcelles = (vue as VueDuTest).parcelles.map((p) => ({ ...p, type: '4' as const }));
    return PROJECTION.projeter({ parcelles } satisfies VuePourProjection, objet, horizonAnnees, hypotheses as unknown as HypothesesDeProjection);
  },
};

// Adaptation de forme seulement : le test décrit une parcelle par ses volumes en m³. Elle est
// traduite en unité forestière, et ce qui en sort est lu dans l'unité que le jeu montre au
// joueur (uniteExpertisee), d'où viennent tous les nombres de la fiche de parcelle.
export const Connaissance: ModuleConnaissance = {
  vueDeParcelle(etat, derniereExpertise) {
    const vraie = {
      id: etat.id, type: '4', surfaceM2: 10_000, essences: [], mortaliteDeLAnnee: 0,
      peuplement: { traitement: 'regulier', ageJours: 0, volumeParClasse: Object.values(etat.volumesParClasseDeDiametre) },
    } as unknown as UniteForestiere;
    const expertises: Parameters<typeof uniteExpertisee>[1]['expertises'] = derniereExpertise === null ? {} : { 0: { jour: derniereExpertise.jour, ageJours: 0, volumeParClasse: Object.values(derniereExpertise.volumesParClasseDeDiametre) } };
    const connue = uniteExpertisee(vraie, { expertises }, 0);
    if (connue === null) return { id: etat.id, expertise: null, classesDAffichage: {} };
    const volumes = connue.peuplement.volumeParClasse;
    const parClasse = Object.fromEntries(Object.keys(etat.volumesParClasseDeDiametre).map((classe, rang) => [classe, volumes[rang]]));
    return { id: etat.id, expertise: { jour: expertises[0]!.jour, volumeM3: volumes.reduce((s, v) => s + v, 0), volumesParClasseDeDiametre: parClasse }, classesDAffichage: {} };
  },
};
