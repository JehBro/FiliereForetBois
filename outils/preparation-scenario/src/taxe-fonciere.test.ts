// La taxe foncière d'un jeune peuplement (D-0246 P4, D-0403 P3). Tests du développeur, sur un petit bassin.

import { describe, expect, it } from 'vitest';
import type { EtatDeLaForet, UniteForestiere } from '../../../noyau/src/foret/module-croissance';
import { avancer, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { creerTaxeFonciere } from '../../../noyau/src/partie-assemblee/taxe-fonciere';
import { lireNombre, lireTable } from '../../../noyau/src/parametres';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);
const DEBUT = 31;
const depart = avancer(partie.modules(), partie.nouvellePartie(2), [], DEBUT, P).etat;
const { unites } = depart.modules.croissance as EtatDeLaForet;
const rang = unites.findIndex((u) => u.peuplement.traitement === 'regulier' && !partie.monde().massifsEquipesDfci.has(partie.monde().unites[unites.indexOf(u)].massif));
const surfaceHa = partie.monde().unites[rang].surfaceM2 / 10_000;
const impotParHa = lireNombre(P, 'impot_forfaitaire_ha') * 100;
const taxeParHa = impotParHa * lireNombre(P, 'part_taxe_fonciere_impot_forfaitaire');
const durees = lireTable(P, 'exoneration_taxe_fonciere_ans');

const agee = (ageAns: number, essences: UniteForestiere['essences']): UniteForestiere => ({ ...unites[rang], essences, peuplement: { ...unites[rang].peuplement, ageJours: ageAns * 365 } as UniteForestiere['peuplement'] });
const taxe = creerTaxeFonciere(partie.monde, P);
const exonere = (unite: UniteForestiere) => taxe.parAn(rang, unite).exonereCentimes;
const pure = (essence: string) => [{ essence, dixMilliemes: 10_000 }];

describe('l’exonération de taxe foncière', () => {
  it('dure selon l’essence, et ne touche que la taxe foncière', () => {
    for (const [essence, groupe] of [['peuplier', 'peuplier'], ['douglas', 'resineux'], ['hetre', 'feuillus']]) {
      expect(exonere(agee(durees[groupe] - 1, pure(essence)))).toBe(Math.round(surfaceHa * taxeParHa));
      expect(exonere(agee(durees[groupe], pure(essence)))).toBe(0);
    }
    expect(taxe.parAn(rang, agee(0, pure('hetre'))).impotCentimes).toBe(Math.round(surfaceHa * impotParHa));
  });

  it('compte chaque essence pour sa part', () => {
    const melange = [{ essence: 'douglas', dixMilliemes: 4000 }, { essence: 'hetre', dixMilliemes: 6000 }];
    expect(exonere(agee(durees.resineux + 1, melange))).toBe(Math.round(surfaceHa * 0.6 * taxeParHa));
  });

  it('un quart en futaie irrégulière, rien dans un taillis (D-0405 P3)', () => {
    const conduite = (traitement: string) => exonere({ ...unites[rang], peuplement: { ...unites[rang].peuplement, traitement, ageJours: 0 } as UniteForestiere['peuplement'] });
    expect(conduite('irregulier')).toBe(Math.round(surfaceHa * 0.25 * taxeParHa));
    expect(conduite('taillis')).toBe(0);
  });

  it('allège ce que le joueur paie le premier du mois, et sa fiche le dit', () => {
    const chezMoi = (ageAns: number): EtatPartie => {
      const croissance = depart.modules.croissance as EtatDeLaForet;
      const acquises = { acquises: { [rang]: 'joueur' }, achetees: { [rang]: { jour: 0, prix: 1_000_000, erreur: 1 } } };
      return { ...depart, modules: { ...depart.modules, forets: { ...(depart.modules.forets as EtatDesForets), ...acquises }, croissance: { ...croissance, unites: croissance.unites.map((u, r) => (r === rang ? agee(ageAns, pure('douglas')) : u)) } } };
    };
    const paye = (etat: EtatPartie) => {
      const apres = avancer(partie.modules(), etat, [], etat.jourCourant + 1, P).etat;
      return -partie.finances(apres).mois.flatMap((m) => m.mouvements).filter((m) => m.poste === 'impots').reduce((s, m) => s + m.montantCentimes, 0);
    };
    const [jeune, vieux] = [chezMoi(5), chezMoi(durees.resineux + 20)];
    expect(Math.abs(paye(vieux) - (surfaceHa * impotParHa) / 12)).toBeLessThanOrEqual(1);
    expect(Math.abs(paye(jeune) - (surfaceHa * (impotParHa - taxeParHa)) / 12)).toBeLessThanOrEqual(1);
    expect(partie.vueDeLaParcelle(jeune, rang).impots).toEqual({ parAnCentimes: Math.round(surfaceHa * impotParHa) - Math.round(surfaceHa * taxeParHa), exonereCentimes: Math.round(surfaceHa * taxeParHa) });
    expect(partie.vueDeLaParcelle(depart, rang).impots).toBeNull();
  });
});
