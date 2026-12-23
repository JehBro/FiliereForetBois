// Ce que le joueur peut savoir d'une unité de gestion (V2, D-0265 ; ARCHITECTURE §7).
//
// Personne ne connaît le volume vrai d'un bois sur pied avant de le couper : la vue porte
// une estimation, avec l'erreur de D-0247. L'erreur est tirée une fois par unité et par
// année : redemander la vue ne permet pas de deviner le vrai volume.

import type { Centimes } from '../argent/argent';
import { creerProjection } from '../foret/projection';
import { depuisM3, versM3, versM3ParHa } from '../foret/grandeurs';
import type { EtatDeLaForet, UniteForestiere } from '../foret/module-croissance';
import { creerHasard, deriverGraine, tirerEntier } from '../hasard/hasard';
import { NOMBRE_DE_MOTS_32 } from '../hasard/mots32';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { volumeAnnonce, type Tirage } from '../recolte/estimation';
import type { ClasseQualite } from '../supply/stocks';
import { anneeDe } from '../temps/calendrier';
import type { EtatDeLExploitation } from './chantiers';
import { composer, estimer, volumeTotal } from './coupes';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde } from './monde';

export interface VueDeParcelle {
  unite: number;
  // Peuplement. Les volumes sont estimés, à la marge près.
  marge: number;
  type: string;
  traitement: 'regulier' | 'taillis' | 'irregulier';
  ageAns: number | null; // un irrégulier n'en a pas (R03-09)
  volumeM3: number;
  volumeM3Ha: number;
  essences: { essence: string; part: number }[];
  classesDeDiametre: string[];
  // En m³, par classe, toutes essences ; chaque essence y a la même part (D-0188).
  volumesParClasseM3: number[];
  // Qualité moyenne de ces essences dans la région, pas celle de cette parcelle.
  qualites: Record<ClasseQualite, number>;
  projection: { dansAns: number; volumeM3Ha: number }[];
  valeurDuBoisCentimes: Centimes;
  // Foncier.
  surfaceHa: number;
  publique: boolean;
  desserte: string;
  debardage: 'tracteur' | 'cable';
  documentDeGestion: 'amenagement' | 'psg' | 'aucun';
  // Ce qui se voit ou s'affiche publiquement.
  enVente: { volumeAnnonceM3: number; enSeance: boolean } | null;
  chantier: { resteM3: number } | null;
  ventes: { jour: number }[];
}

const HORIZONS_ANS = [0, 10, 20, 30]; // constante : D-0265 point 3
const M2_PAR_HA = 10_000; // constante : unité de surface
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const TOUT_LE_VOLUME = 10_000; // constante : parts d'essence en dix-millièmes
const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie
const MILIEU_DE_LA_PLAGE = 0.5; // constante : coût d'exploitation moyen, faute de chantier précis
const CLASSES: ClasseQualite[] = ['Q1', 'Q2', 'Q3', 'rebut'];

export function creerVueDesParcelles(monde: () => Monde, p: Parametres) {
  const projection = creerProjection(p);

  // Le rapport entre l'estimation et le vrai volume, le même pour toute l'année.
  function rapportDEstimation(etat: EtatPartie, rang: number, marge: number): number {
    let hasard = creerHasard(deriverGraine(etat.graine, `estimation:${monde().joueur}:${rang}`, anneeDe(etat.jourCourant)));
    const tirage: Tirage = {
      uniforme() {
        const { valeur, etat: suivant } = tirerEntier(hasard, 0, NOMBRE_DE_MOTS_32 - 1);
        hasard = suivant;
        return valeur / NOMBRE_DE_MOTS_32;
      },
    };
    return versM3(volumeAnnonce(depuisM3(1), marge, tirage));
  }

  function projeter(unite: UniteForestiere, volumeM3ParHa: number): VueDeParcelle['projection'] {
    const { peuplement, type } = unite;
    const age = peuplement.traitement === 'irregulier' ? undefined : peuplement.ageJours / JOURS_PAR_AN;
    const annees = projection.projeter({ parcelles: [{ id: unite.id, type, age, volumeM3ParHa }] }, unite.id, Math.max(...HORIZONS_ANS), { eclaircie: 'aucune' });
    return HORIZONS_ANS.map((dansAns) => ({ dansAns, volumeM3Ha: annees[dansAns] }));
  }

  function documentDeGestion(rang: number): VueDeParcelle['documentDeGestion'] {
    const { proprietaire } = monde().unites[rang];
    if (proprietaire.archetype === 'publique') return 'amenagement';
    return proprietaire.surfaceHa >= lireNombre(p, 'seuil_psg_ha') ? 'psg' : 'aucun';
  }

  return function vueDeLaParcelle(etat: EtatPartie, rang: number): VueDeParcelle {
    const unite = (etat.modules.croissance as EtatDeLaForet).unites[rang];
    if (unite === undefined) throw new RangeError(`parcelle inconnue : ${rang}`);
    const { peuplement, essences } = unite;
    const { terrain, desserte, proprietaire } = monde().unites[rang];
    const marge = valeurDeLaTable(lireTable(p, 'erreur_estimation'), 'defaut', 'erreur_estimation');
    const rapport = rapportDEstimation(etat, rang, marge);
    const surfaceHa = unite.surfaceM2 / M2_PAR_HA;
    const estimes = peuplement.volumeParClasse.map((v) => Math.round(v * rapport));
    const volumeM3Ha = versM3ParHa(estimes.reduce((somme, v) => somme + v, 0));

    const marche = etat.modules.marche as EtatDuMarche;
    const exploitationM3 = Math.round(monde().recolte.coutAbattageDebardageM3(terrain, MILIEU_DE_LA_PLAGE, desserte) * CENTIMES_PAR_EURO);
    // Une grosse coupe se vend en plusieurs lots, tous par le même canal (D-0295 P1).
    const lots = marche.lots.filter((l) => l.unite === rang && l.enVenteDepuis !== null);
    const chantiers = (etat.modules.exploitation as EtatDeLExploitation).bois.filter((b) => b.unite === rang);
    const qualite = (classe: ClasseQualite) =>
      essences.reduce((somme, e) => somme + (monde().essences[e.essence].qualites[classe] * e.dixMilliemes) / TOUT_LE_VOLUME, 0);

    return {
      unite: rang,
      marge,
      type: unite.type,
      traitement: peuplement.traitement,
      ageAns: peuplement.traitement === 'irregulier' ? null : Math.floor(peuplement.ageJours / JOURS_PAR_AN),
      volumeM3: volumeM3Ha * surfaceHa,
      volumeM3Ha,
      essences: essences.map((e) => ({ essence: e.essence, part: e.dixMilliemes / TOUT_LE_VOLUME })).sort((a, b) => b.part - a.part),
      classesDeDiametre: monde().classesDeDiametre,
      volumesParClasseM3: estimes.map((v) => versM3ParHa(v) * surfaceHa),
      qualites: Object.fromEntries(CLASSES.map((classe) => [classe, qualite(classe)])) as Record<ClasseQualite, number>,
      projection: projeter(unite, volumeM3Ha),
      valeurDuBoisCentimes: estimer({ composants: composer(estimes, unite, monde()), exploitationM3 }, marche.indices, monde()),
      surfaceHa,
      publique: proprietaire.archetype === 'publique',
      desserte,
      debardage: terrain === 'cable' ? 'cable' : 'tracteur',
      documentDeGestion: documentDeGestion(rang),
      enVente: lots.length === 0 ? null : { volumeAnnonceM3: versM3(lots.reduce((somme, l) => somme + l.volumeAnnonce, 0)), enSeance: lots[0].enSeance },
      chantier: chantiers.length === 0 ? null : { resteM3: versM3(volumeTotal(chantiers.flatMap((c) => c.composants))) },
      ventes: [...new Set(marche.ventes.filter((v) => v.unite === rang).map((v) => v.jour))].map((jour) => ({ jour })),
    };
  };
}
