// L'impôt forfaitaire d'une forêt, et la part de taxe foncière que ne paie pas un jeune peuplement ou une futaie
// irrégulière (D-0246 P4, D-0403 P3, D-0405 P2 et P3).

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { partExonereeDeLaTaxeFonciere, type GroupePlante, type PeuplementImpose } from '../etat/taxes';
import type { EtatDeLaForet, UniteForestiere } from '../foret/module-croissance';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import type { LireModule } from './commandes-de-foret';
import type { Monde } from './monde';
import { proprietesActuelles, type EtatDesForets } from './proprietes';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const M2_PAR_HA = 10_000; // constante : unité de surface
const TOUT_LE_VOLUME = 10_000; // constante : parts d'essence en dix-millièmes

export function creerTaxeFonciere(monde: () => Monde, p: Parametres) {
  const impotParHa = depuisEuros(lireNombre(p, 'impot_forfaitaire_ha'));
  const taxeParHa = appliquerTaux(impotParHa, tauxEnDixMilliemes(lireNombre(p, 'part_taxe_fonciere_impot_forfaitaire')));
  const durees = lireTable(p, 'exoneration_taxe_fonciere_ans');
  const dureeDe = (groupe: GroupePlante) => valeurDeLaTable(durees, groupe, 'exoneration_taxe_fonciere_ans');
  const dureesAns: Record<GroupePlante, number> = { peuplier: dureeDe('peuplier'), resineux: dureeDe('resineux'), feuillus: dureeDe('feuillus') };

  const irreguliere = { part: valeurDeLaTable(lireTable(p, 'exoneration_futaie_irreguliere'), 'part', 'exoneration_futaie_irreguliere') };

  const groupeDe = (essence: string): GroupePlante => (essence === 'peuplier' ? essence : monde().essences[essence].groupe);

  // Chaque essence pour sa part de la surface, comme le coût de plantation (D-0288 P3).
  function imposer({ peuplement, essences }: UniteForestiere): PeuplementImpose {
    if (peuplement.traitement === 'taillis') return { traitement: 'taillis' };
    if (peuplement.traitement === 'irregulier') return { traitement: 'futaie_irreguliere' };
    const ageAns = peuplement.ageJours / JOURS_PAR_AN;
    return { traitement: 'futaie_reguliere', essences: essences.map(({ essence, dixMilliemes }) => ({ groupe: groupeDe(essence), partSurface: dixMilliemes / TOUT_LE_VOLUME, ageAns })) };
  }
  const partExoneree = (unite: UniteForestiere): number => partExonereeDeLaTaxeFonciere(imposer(unite), dureesAns, irreguliere);

  const surfaceHa = (rang: number): number => monde().unites[rang].surfaceM2 / M2_PAR_HA;

  return {
    parAn: (rang: number, unite: UniteForestiere): { impotCentimes: Centimes; exonereCentimes: Centimes } =>
      ({ impotCentimes: Math.round(surfaceHa(rang) * impotParHa), exonereCentimes: Math.round(surfaceHa(rang) * partExoneree(unite) * taxeParHa) }),

    // Ce que ces forêts ne paient pas, par an, tant qu'aucun peuplement ne change d'âge d'exonération.
    exonereParAn: (rangs: number[], unites: UniteForestiere[]): Centimes =>
      Math.round(rangs.reduce((s, rang) => s + surfaceHa(rang) * partExoneree(unites[rang]), 0) * taxeParHa),

    // Ce que chaque propriétaire ne paie pas, par an.
    exonerations(lire: LireModule): Map<string, number> {
      const { de } = proprietesActuelles(monde(), lire<EtatDesForets>('forets'));
      const parProprietaire = new Map<string, number>();
      lire<EtatDeLaForet>('croissance').unites.forEach((unite, rang) => {
        const part = monde().videes.includes(rang) ? 0 : partExoneree(unite);
        if (part === 0) return;
        const { id } = de(rang);
        parProprietaire.set(id, (parProprietaire.get(id) ?? 0) + surfaceHa(rang) * part * taxeParHa);
      });
      return parProprietaire;
    },
  };
}
