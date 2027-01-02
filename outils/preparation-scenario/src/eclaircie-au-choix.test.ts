// Choisir son éclaircie (U-0019, D-0202, D-0203, D-0249). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { lireCommandeDeForet, type CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);
const EFFET = P.valeurs.effet_qualite_eclaircie as unknown as Record<string, number>;
const TAUX = P.valeurs.taux_prelevement as unknown as Record<'minimum' | 'defaut' | 'maximum', number>;

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, commande: CommandeDeForet) =>
  avancer(partie.modules(), etat, [{ ...commande, module: 'forets', id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const lots = (etat: EtatPartie, unite: number) => (etat.modules.marche as EtatDuMarche).lots.filter((l) => l.unite === unite);
const foret = (etat: EtatPartie, unite: number) => (etat.modules.croissance as EtatDeLaForet).unites[unite];
const entretien = (etat: EtatPartie, unite: number) => partie.vueDeLaParcelle(etat, unite).coupes.find((c) => c.sorte === 'entretien')!;

// Une futaie régulière expertisée, bonne à éclaircir et pleine de bois à scier, et une forêt sans éclaircie.
let unite: number;
let sansEclaircie: number;
let etat: EtatPartie;
beforeAll(() => {
  const neuve = attendre(partie.nouvellePartie(3), 30);
  const avec = (unites: number[]): EtatPartie => ({ ...neuve, modules: { ...neuve.modules, forets: { ...(neuve.modules.forets as EtatDesForets), acquises: Object.fromEntries(unites.map((u) => [u, 'joueur'])), achetees: Object.fromEntries(unites.map((u) => [u, { jour: 30, prix: 1_000_000, erreur: 1 }])) } } });
  const rangs = partie.monde().unites.map((_, rang) => rang);
  const coupes = (rang: number) => {
    const { coupes: liste, empechement } = partie.vueDeLaParcelle(avec([rang]), rang);
    return empechement === null ? liste : [];
  };
  unite = rangs.find((rang) => coupes(rang).some((c) => c.eclaircies.length > 0) && foret(neuve, rang).peuplement.volumeParClasse.slice(-4).some((v) => v > 0))!;
  sansEclaircie = rangs.find((rang) => coupes(rang).length > 0 && coupes(rang).every((c) => c.eclaircies.length === 0))!;
  etat = attendre(demander(avec([unite, sansEclaircie]), { type: 'commander_une_expertise', unite }), P.valeurs.delai_expertise_jours as number + 1);
}, 100_000);

const vendre = (enPlus: Partial<Extract<CommandeDeForet, { type: 'vendre_une_coupe' }>> = {}): CommandeDeForet =>
  ({ type: 'vendre_une_coupe', unite, coupe: 'entretien', enSeance: true, prixMinimum: 1, ...enPlus });

describe('choisir son éclaircie', () => {
  it('la fiche compare quatre types et trois intensités', () => {
    const { eclaircies, volumeM3, valeurCentimes } = entretien(etat, unite);
    expect(eclaircies).toHaveLength(12);
    const defaut = eclaircies.filter((e) => e.parDefaut);
    expect(defaut).toMatchObject([{ mode: 'par_le_bas', taux: TAUX.defaut, estimation: { volumeM3, valeurCentimes } }]);
    const de = (mode: string, taux: number) => eclaircies.find((e) => e.mode === mode && e.taux === taux)!;
    expect(de('par_le_haut', TAUX.maximum).estimation!.volumeM3).toBeGreaterThan(de('par_le_haut', TAUX.minimum).estimation!.volumeM3);
    expect(de('par_le_haut', TAUX.defaut).estimation!.rapportObtenu).toBeGreaterThan(de('par_le_bas', TAUX.defaut).estimation!.rapportObtenu);
    for (const e of eclaircies) expect(e.gainDeQualite).toBe(EFFET[e.mode]);
  });

  it('sans expertise, le choix reste ouvert mais rien n\'est chiffré', () => {
    const { expertises: _, ...forets } = etat.modules.forets as EtatDesForets;
    const inconnue = { ...etat, modules: { ...etat.modules, forets: { ...forets, expertises: {} } } };
    expect(entretien(inconnue, unite).eclaircies.map((e) => e.estimation)).toEqual(Array(12).fill(null));
  });

  it('une intensité hors des bornes ou une coupe sans éclaircie est refusée', () => {
    const avec = (taux: number) => partie.refus(etat, vendre({ eclaircie: { mode: 'mixte', taux } }));
    expect([TAUX.minimum, TAUX.maximum].map(avec)).toEqual([null, null]);
    expect([TAUX.minimum / 2, TAUX.maximum * 2].map(avec)).toEqual(['eclaircie_impossible', 'eclaircie_impossible']);
    const { sorte } = partie.vueDeLaParcelle(etat, sansEclaircie).coupes[0];
    expect(partie.refus(etat, vendre({ unite: sansEclaircie, coupe: sorte, eclaircie: { mode: 'mixte', taux: TAUX.defaut } }))).toBe('eclaircie_impossible');
  });

  it('une demande mal formée n\'est pas lue', () => {
    expect(lireCommandeDeForet(vendre({ eclaircie: { mode: 'mixte', taux: 0.1 } }))).toMatchObject({ eclaircie: { mode: 'mixte', taux: 0.1 } });
    for (const eclaircie of [{ mode: 'au_hasard', taux: 0.1 }, { mode: 'mixte' }, 'mixte', null]) expect(lireCommandeDeForet({ ...vendre(), eclaircie })).toBeNull();
    // D-0403 P2 : une coupe du calendrier choisit aussi la sienne.
    const programmer = (eclaircie: unknown) => lireCommandeDeForet({ type: 'programmer_une_coupe', unite, mois: 20, demande: { ...vendre(), eclaircie } });
    expect(programmer({ mode: 'mixte', taux: 0.1 })).toMatchObject({ demande: { eclaircie: { mode: 'mixte', taux: 0.1 } } });
    expect(programmer({ mode: 'mixte' })).toBeNull();
  });

  it('le lot suit le type choisi, et la qualité monte une fois la coupe vendue', () => {
    const mise = demander(etat, vendre({ eclaircie: { mode: 'par_le_haut', taux: TAUX.maximum } }));
    expect(lots(mise, unite)[0].eclaircie).toMatchObject({ mode: 'par_le_haut', taux: TAUX.maximum });
    expect(partie.vueDeLaParcelle(mise, unite).enVente!.eclaircie).toMatchObject({ mode: 'par_le_haut' });
    expect(foret(mise, unite).classesGagnees).toBeUndefined();

    let vendue = mise;
    for (let semaine = 0; semaine < 60 && lots(vendue, unite).length > 0; semaine++) vendue = attendre(vendue, 7);
    expect(lots(vendue, unite)).toHaveLength(0);
    const [, gagnante] = foret(vendue, unite).classesGagnees!;
    expect(gagnante).toBeGreaterThan(EFFET.par_le_haut * 0.9);
    expect(gagnante).toBeLessThanOrEqual(EFFET.par_le_haut + 1e-9);
    const qualites = (e: EtatPartie) => partie.vueDeLaParcelle(e, unite).expertise!.qualites;
    expect(qualites(vendue).Q1).toBeGreaterThan(qualites(mise).Q1);
  }, 200_000);
});
