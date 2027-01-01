// Réunir des forêts voisines en une seule, ou en découper une le long du cadastre (U-0167, D-0198 K3 et
// K4, D-0353 P5, D-0384 P1). Ici, ce qui l'empêche et ce que deviennent les contrats, l'expertise et le
// prix payé ; les arbres sont à module-croissance.ts, la géographie à monde-redessine.ts.

import type { Decoupe } from '../bassin/redessins';
import type { EtatDeLaForet } from '../foret/module-croissance';
import { creerMelange, etaler, peuventSeReunir } from '../foret/redessin-des-peuplements';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import type { LireModule, RefusDeForet } from './commandes-de-foret';
import type { EtatDeLExploitation } from './chantiers';
import { depotsDuJoueur, parcelleDuDepot, renforcementsDuJoueur } from './depot-du-joueur';
import type { EtatDesEmprunts } from './emprunts';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde } from './monde';
import { planDuJoueur, programmeDecoupe, programmeReuni, type EtatDuPlan } from './plan-de-gestion';
import type { EtatDesForets, Expertise } from './proprietes';

// `apres` : nombre de redessins quand la découpe a été préparée. Un autre depuis a pu changer les
// limites de la forêt ou de ses voisines.
export type CommandeDeDecoupe = { type: 'decouper_la_foret'; unite: number; apres: number } & Decoupe;

// Le programme de coupes suit les nouvelles limites.
function avecSonProgramme(etat: EtatDesForets, changer: (coupes: NonNullable<EtatDuPlan['enVigueur']>['coupes']) => NonNullable<EtatDuPlan['enVigueur']>['coupes']): Pick<EtatDesForets, 'plan'> {
  const { enVigueur, enInstruction } = planDuJoueur(etat);
  return enVigueur === null ? {} : { plan: { enInstruction, enVigueur: { ...enVigueur, coupes: changer(enVigueur.coupes) } } };
}

const sans = <T extends { unite: number }>(liste: T[], unite: number): T[] => liste.filter((x) => x.unite !== unite);

export function creerRedessin(monde: () => Monde) {
  const surfaceM2 = (unite: number): number => monde().unites[unite].surfaceM2;

  // La plus grande garde son rang ; à surface égale, la première.
  const laPlusGrande = (unites: number[]): number => unites.reduce((garde, unite) => (surfaceM2(unite) > surfaceM2(garde) || (surfaceM2(unite) === surfaceM2(garde) && unite < garde) ? unite : garde));

  // Ce qui attend d'être fini avant de changer les limites d'une forêt.
  function occupation(unite: number, jour: number, lire: LireModule): RefusDeForet | null {
    const { scenario, joueur } = monde();
    const forets = lire<EtatDesForets>('forets');
    const { lots, retires } = lire<EtatDuMarche>('marche');
    if (forets.acquises[unite] !== joueur) return 'pas_a_vous';
    // Un scénario compare les joueurs sur les mêmes forêts.
    if (scenario !== undefined && jour < scenario.finLe) return 'scenario_en_cours';
    if (forets.saisies.includes(unite)) return 'foret_saisie';
    if ([...forets.annonces, ...forets.promesses].some((v) => v.unite === unite)) return 'foret_en_vente';
    if ([...lots, ...retires].some((l) => l.unite === unite)) return 'deja_en_vente';
    if (lire<EtatDeLExploitation>('exploitation').bois.some((b) => b.unite === unite)) return 'chantier_en_cours';
    if (forets.expertisesCommandees.some((e) => e.unite === unite)) return 'expertise_en_cours';
    return [...forets.degagements, ...forets.dossiersDAide].some((d) => d.unite === unite) ? 'replantation_a_decider' : null;
  }

  // Une forêt n'est pas assurée, certifiée ou débroussaillée à moitié.
  function memesContrats(a: number, b: number, forets: EtatDesForets): boolean {
    const conditions = (unite: number): string => {
      const assurance = forets.assurances.find((x) => x.unite === unite);
      const certification = forets.certifications.find((x) => x.unite === unite);
      const debroussaillee = forets.debroussaillees.find((x) => x.unite === unite);
      return [assurance?.formule, assurance?.capitalParHa, assurance?.resiliee, certification?.referentiel, certification?.arretee, debroussaillee?.arretee].join();
    };
    return conditions(a) === conditions(b);
  }

  // Le terrain ne change pas en réunissant : du bois hors d'atteinte ne le devient pas par sa voisine.
  function memeTerrain(a: number, b: number): boolean {
    const [premiere, seconde] = [monde().unites[a], monde().unites[b]];
    return premiere.exploitable === seconde.exploitable && premiere.terrain === seconde.terrain;
  }

  const estAmenagee = (unite: number, lire: LireModule): boolean =>
    depotsDuJoueur(lire).some((d) => parcelleDuDepot(d) === unite) || renforcementsDuJoueur(lire).some((r) => r.unite === unite);

  // Toutes ne se touchent pas deux à deux : il suffit qu'on passe de l'une à l'autre sans en sortir.
  function dansLOrdreDeReunion(unites: number[]): number[] | null {
    const garde = laPlusGrande(unites);
    const reunies = [garde];
    for (const reunie of reunies) reunies.push(...unites.filter((unite) => !reunies.includes(unite) && monde().unites[reunie].voisines.includes(unite)));
    return reunies.length === unites.length ? reunies : null;
  }

  function refusDeReunir(unites: number[], jour: number, lire: LireModule): RefusDeForet | null {
    if (unites.some((unite) => monde().unites[unite] === undefined)) return 'parcelle_inconnue';
    for (const unite of unites) {
      const occupee = occupation(unite, jour, lire);
      if (occupee !== null) return occupee;
    }
    const ordre = dansLOrdreDeReunion(unites);
    if (ordre === null) return 'forets_pas_voisines';
    const [garde, ...autres] = ordre;
    const { unites: forets } = lire<EtatDeLaForet>('croissance');
    if (autres.some((unite) => forets[unite].type !== forets[garde].type)) return 'types_differents';
    if (!autres.every((unite) => peuventSeReunir(forets[garde], forets[unite]))) return 'traitements_differents';
    if (!autres.every((unite) => memeTerrain(garde, unite))) return 'terrains_differents';
    if (!autres.every((unite) => memesContrats(garde, unite, lire<EtatDesForets>('forets')))) return 'contrats_differents';
    return autres.some((unite) => estAmenagee(unite, lire)) ? 'depot_sur_la_plus_petite' : null;
  }

  // Sans les parcelles à détacher, que le joueur n'a pas encore choisies.
  function refusDeCouperEnDeux(unite: number, jour: number, lire: LireModule): RefusDeForet | null {
    const occupee = occupation(unite, jour, lire);
    if (occupee !== null) return occupee;
    // Vendue seule, la part détachée échapperait à la banque.
    return lire<EtatDesEmprunts>('emprunts').prets.some(({ gage }) => gage?.bien === 'foret' && gage.numero === unite) ? 'foret_gagee' : null;
  }

  function refusDeDecouper({ unite, apres, surfaceM2: detacheeM2 }: CommandeDeDecoupe, jour: number, lire: LireModule): RefusDeForet | null {
    const refus = refusDeCouperEnDeux(unite, jour, lire);
    if (refus !== null) return refus;
    const { unites, redessins = [] } = lire<EtatDeLaForet>('croissance');
    if (apres !== redessins.length) return 'foret_redessinee_depuis';
    // La place de dépôt reste avec la forêt d'origine, qui doit garder des arbres.
    return detacheeM2 < unites[unite].surfaceM2 ? null : 'decoupe_impossible';
  }

  function expertiseReunie(a: Expertise, b: Expertise, [surfaceA, surfaceB]: [number, number]): Expertise {
    const melanger = creerMelange(surfaceA, surfaceB);
    const total = surfaceA + surfaceB;
    const chablis = [...etaler(a.chablis, surfaceA / total), ...etaler(b.chablis, surfaceB / total)];
    return {
      // Aussi vieille que la plus ancienne des deux visites.
      jour: Math.min(a.jour, b.jour),
      ageJours: a.ageJours === null || b.ageJours === null ? null : Math.round(melanger(a.ageJours, b.ageJours)),
      volumeParClasse: a.volumeParClasse.map((v, classe) => Math.round(melanger(v, b.volumeParClasse[classe]))),
      ...(chablis.length === 0 ? {} : { chablis }),
    };
  }

  // Un même contrat des deux côtés : il court jusqu'à la première des deux échéances.
  function reunirLesContrats<T extends { unite: number; echeanceLe: number }>(contrats: T[], unite: number, avec: number): T[] {
    const autre = contrats.find((c) => c.unite === avec);
    return sans(contrats, avec).map((c) => (c.unite === unite && autre !== undefined ? { ...c, echeanceLe: Math.min(c.echeanceLe, autre.echeanceLe) } : c));
  }

  function reunirDeux(etat: EtatDesForets, unite: number, avec: number, contexte: ContexteDePas): EtatDesForets {
    const surfaces: [number, number] = [surfaceM2(unite), surfaceM2(avec)];
    contexte.ordonner('croissance', { type: 'reunir', unite, avec });
    contexte.ordonner('emprunts', { type: 'foret_reunie', unite, avec });
    const { [avec]: _proprietaire, ...acquises } = etat.acquises;
    const { [avec]: _scierie, ...rattachements } = etat.rattachements;
    const { [unite]: premier, [avec]: second, ...achetees } = etat.achetees;
    const { [unite]: visiteA, [avec]: visiteB, ...expertises } = etat.expertises;
    const autre = etat.certifications.find((c) => c.unite === avec);
    const prix = premier.prix + second.prix;
    return {
      ...etat,
      acquises,
      rattachements,
      achetees: {
        ...achetees,
        [unite]: { jour: Math.min(premier.jour, second.jour), prix, erreur: prix === 0 ? premier.erreur : (premier.erreur * premier.prix + second.erreur * second.prix) / prix },
      },
      // Une moitié expertisée ne dit rien de l'autre.
      expertises: visiteA === undefined || visiteB === undefined ? expertises : { ...expertises, [unite]: expertiseReunie(visiteA, visiteB, surfaces) },
      assurances: reunirLesContrats(etat.assurances, unite, avec),
      debroussaillees: reunirLesContrats(etat.debroussaillees, unite, avec),
      certifications: reunirLesContrats(etat.certifications, unite, avec).map((c) => {
        if (c.unite !== unite || autre === undefined) return c;
        const suspensions = [c.suspendueLe, autre.suspendueLe].filter((jour) => jour !== null);
        return { ...c, enInfraction: c.enInfraction || autre.enInfraction, suspendueLe: suspensions.length === 0 ? null : Math.max(...suspensions) };
      }),
      ...avecSonProgramme(etat, (coupes) => programmeReuni(coupes, unite, avec)),
      negociations: sans(etat.negociations, avec),
      series: etat.series.map((serie) => serie.filter((foret) => foret !== avec)).filter((serie) => serie.length > 1),
    };
  }

  return {
    refusDeReunir,
    refusDeDecouper,
    refusDeCouperEnDeux,

    reunir(etat: EtatDesForets, unites: number[], contexte: ContexteDePas): { etat: EtatDesForets; garde: number } {
      const [garde, ...autres] = dansLOrdreDeReunion(unites)!;
      return { garde, etat: autres.reduce((suivant, avec) => reunirDeux(suivant, garde, avec, contexte), etat) };
    },

    // D-0198 K3 : la part détachée a le même état à l'hectare, les mêmes contrats et la même expertise.
    decouper(etat: EtatDesForets, { unite, parcelles, surfaceM2: detacheeM2, detachee, reste, separation }: CommandeDeDecoupe, contexte: ContexteDePas): { etat: EtatDesForets; nouvelle: number } {
      const nouvelle = monde().unites.length;
      const achat = etat.achetees[unite];
      const prix = Math.round((achat.prix * detacheeM2) / surfaceM2(unite));
      contexte.ordonner('croissance', { type: 'detacher', unite, parcelles, surfaceM2: detacheeM2, detachee, reste, separation });
      const recopier = <T extends { unite: number }>(liste: T[]): T[] => liste.flatMap((x) => (x.unite === unite ? [x, { ...x, unite: nouvelle }] : [x]));
      const copie = <T>(table: Record<string, T>): Record<string, T> => (table[unite] === undefined ? table : { ...table, [nouvelle]: table[unite] });
      return {
        nouvelle,
        etat: {
          ...etat,
          acquises: copie(etat.acquises),
          rattachements: copie(etat.rattachements),
          expertises: copie(etat.expertises),
          achetees: { ...etat.achetees, [unite]: { ...achat, prix: achat.prix - prix }, [nouvelle]: { ...achat, prix } },
          ...avecSonProgramme(etat, (coupes) => programmeDecoupe(coupes, unite, nouvelle)),
          assurances: recopier(etat.assurances),
          debroussaillees: recopier(etat.debroussaillees),
          certifications: recopier(etat.certifications),
          series: etat.series.map((serie) => (serie.includes(unite) ? [...serie, nouvelle] : serie)),
        },
      };
    },
  };
}
