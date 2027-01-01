// Les séries de forêts du joueur (U-0167, D-0384 P2). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { lireCommandeDeForet, type CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);
const COMPLETE = { formule: 'incendie_tempete_neige', capitalParHa: 200_000 } as const; // 2 000 €/ha

const forets = (etat: EtatPartie) => etat.modules.forets as EtatDesForets;
const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, ...commandes: CommandeDeForet[]) =>
  avancer(partie.modules(), etat, commandes.map((c, i) => ({ ...c, module: 'forets', id: i + 1, acteur: 'joueur', jourDeJeu: etat.jourCourant }) as unknown as CommandeDatee), etat.jourCourant + 1, P).etat;
const paye = (etat: EtatPartie, poste: string) => -(etat.modules.economie as EtatDeLEconomie).mouvements.parMois.filter((m) => m.poste === poste).reduce((s, m) => s + m.montant, 0);
const enCaisse = (etat: EtatPartie, montant: number): EtatPartie => {
  const economie = etat.modules.economie as EtatDeLEconomie;
  const rang = partie.monde().rangsDesComptes.get('joueur')!;
  return { ...etat, modules: { ...etat.modules, economie: { ...economie, fluxExterieurs: economie.fluxExterieurs + montant - economie.soldes[rang], soldes: economie.soldes.map((x, r) => (r === rang ? montant : x)) } } };
};
const serie = (etat: EtatPartie, unite: number) => partie.vueDeLaParcelle(etat, unite).serie!;
const assurerLaSerie = (unite: number): CommandeDeForet => ({ type: 'ordonner_a_la_serie', unite, ordre: 'assurance', garantie: COMPLETE });
const debroussaillerLaSerie = (unite: number): CommandeDeForet => ({ type: 'ordonner_a_la_serie', unite, ordre: 'debroussaillement' });

// Trois forêts éloignées bonnes à couper, dont la dernière n'est pas expertisée, et une quatrième sans série.
let miennes: number[];
let libres: EtatPartie;
let enSerie: EtatPartie;
beforeAll(() => {
  const neuve = enCaisse(attendre(partie.nouvellePartie(3), 30), 10_000_000_000);
  const avec = (unites: number[]): EtatPartie => ({ ...neuve, modules: { ...neuve.modules, forets: { ...forets(neuve), acquises: Object.fromEntries(unites.map((u) => [u, 'joueur'])), achetees: Object.fromEntries(unites.map((u) => [u, { jour: 30, prix: 1_000_000, erreur: 1 }])) } } });
  const aCouper = (unite: number) => {
    const { coupes, empechement } = partie.vueDeLaParcelle(avec([unite]), unite);
    return empechement === null && coupes.some((c) => c.sorte === 'finale');
  };
  miennes = partie.monde().unites.map((_, rang) => rang).filter((rang) => rang % 7 === 0 && aCouper(rang)).slice(0, 4);
  libres = attendre(demander(avec(miennes), ...miennes.slice(0, 2).map((unite) => ({ type: 'commander_une_expertise', unite }) as const)), P.valeurs.delai_expertise_jours as number + 1);
  enSerie = demander(libres, { type: 'former_une_serie', unite: miennes[0], avec: [miennes[1], miennes[2]] });
}, 100_000);

describe('une série de forêts', () => {
  it('réunit des forêts du joueur, chacune dans une série au plus', () => {
    expect(serie(libres, miennes[0]).libres.map((f) => f.unite)).toEqual(miennes.slice(1));
    expect(serie(enSerie, miennes[1]).actuelle!.unites).toEqual(miennes.slice(0, 3));
    expect(partie.refus(enSerie, { type: 'former_une_serie', unite: miennes[3], avec: [miennes[0]] })).toBe('deja_en_serie');
    expect(partie.refus(libres, { type: 'former_une_serie', unite: miennes[3], avec: [miennes[3] + 1] })).toBe('pas_a_vous');
    expect(partie.refus(libres, assurerLaSerie(miennes[0]))).toBe('pas_en_serie');
    expect(serie(demander(enSerie, { type: 'defaire_la_serie', unite: miennes[2] }), miennes[0]).actuelle).toBeNull();
  });

  it('s\'assure et se débroussaille en un seul ordre, au prix annoncé', () => {
    const { garanties, debroussaillement } = serie(enSerie, miennes[0]).actuelle!;
    const { primeCentimes, forets: nombre } = garanties.find((g) => g.garantie.formule === COMPLETE.formule && g.garantie.capitalParHa === COMPLETE.capitalParHa)!;
    expect(nombre).toBe(3);
    const assuree = demander(enSerie, assurerLaSerie(miennes[1]));
    expect(forets(assuree).assurances.map((a) => a.unite)).toEqual(miennes.slice(0, 3));
    expect(paye(assuree, 'prime_d_assurance')).toBe(primeCentimes);
    expect(partie.refus(assuree, assurerLaSerie(miennes[0]))).toBe('serie_sans_foret_a_servir');
    const propre = demander(enSerie, debroussaillerLaSerie(miennes[0]));
    expect(forets(propre).debroussaillees).toHaveLength(3);
    expect(paye(propre, 'debroussaillement')).toBe(debroussaillement!.premierPassageCentimes);
  });

  it('ne sert que les forêts qui peuvent suivre l\'ordre', () => {
    const uneAssuree = demander(enSerie, { type: 'assurer_une_foret', unite: miennes[0], garantie: COMPLETE });
    const toutes = demander(uneAssuree, assurerLaSerie(miennes[0]));
    expect(forets(toutes).assurances).toHaveLength(3);
    // Sans expertise, la troisième ne se vend pas : le joueur n'en connaît pas le bois.
    expect(serie(enSerie, miennes[0]).actuelle!.coupes.find((c) => c.sorte === 'finale')!.forets).toBe(2);
    const enVente = demander(enSerie, { type: 'ordonner_a_la_serie', unite: miennes[0], ordre: 'coupe', coupe: 'finale', enSeance: true });
    expect([...new Set((enVente.modules.marche as EtatDuMarche).lots.filter((l) => miennes.includes(l.unite)).map((l) => l.unite))]).toEqual(miennes.slice(0, 2));
  });

  it('se refuse en entier si l\'argent manque pour toutes', () => {
    const { premierPassageCentimes } = serie(enSerie, miennes[0]).actuelle!.debroussaillement!;
    expect(partie.refus(enCaisse(enSerie, premierPassageCentimes - 1), debroussaillerLaSerie(miennes[0]))).toBe('tresorerie_insuffisante');
    expect(partie.refus(enCaisse(enSerie, premierPassageCentimes), debroussaillerLaSerie(miennes[0]))).toBeNull();
  });

  it('perd une forêt vendue, et disparaît quand il n\'en reste qu\'une', () => {
    const sans = (etat: EtatPartie, ...parties: number[]): EtatPartie => ({ ...etat, modules: { ...etat.modules, forets: { ...forets(etat), acquises: Object.fromEntries(Object.entries(forets(etat).acquises).filter(([u]) => !parties.includes(Number(u)))) } } });
    expect(forets(attendre(sans(enSerie, miennes[1]), 1)).series).toEqual([[miennes[0], miennes[2]]]);
    expect(forets(attendre(sans(enSerie, miennes[1], miennes[2]), 1)).series).toEqual([]);
  });

  it('une demande illisible est refusée', () => {
    expect(lireCommandeDeForet({ type: 'former_une_serie', unite: 3, avec: [] })).toBeNull();
    expect(lireCommandeDeForet({ type: 'former_une_serie', unite: 3, avec: [3] })).toBeNull();
    expect(lireCommandeDeForet({ type: 'former_une_serie', unite: 3, avec: [4, 4, 'x'] })).toBeNull();
    expect(lireCommandeDeForet({ type: 'former_une_serie', unite: 3, avec: [4, 4] })).toEqual({ type: 'former_une_serie', unite: 3, avec: [4] });
    expect(lireCommandeDeForet({ type: 'ordonner_a_la_serie', unite: 3, ordre: 'vente' })).toBeNull();
    expect(lireCommandeDeForet({ ...assurerLaSerie(3), prix: 2 })).toEqual(assurerLaSerie(3));
  });
});
