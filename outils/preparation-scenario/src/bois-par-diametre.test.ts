// U-0022 : le bois d'une coupe par classe de diamètre, et ce qui dépasse la limite de la scierie (D-0005). Tests du
// développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { BoisParDiametre } from '../../../noyau/src/partie-assemblee/bois-par-diametre';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

// Une limite d'essai, assez basse pour que le petit bassin ait du bois qui la dépasse.
const LIMITE_CM = 50;
const complets = parametresComplets(PARAMETRES_DU_JEU);
const lignes = complets.valeurs.catalogue_lignes as unknown as Record<string, object>;
const P = { ...complets, valeurs: { ...complets.valeurs, catalogue_lignes: { ...lignes, moyenne: { ...lignes.moyenne, seuil_diametre_scierie_cm: LIMITE_CM } } } } as unknown as typeof complets;
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);
const LARGEUR_D_UNE_CLASSE_CM = 10;
const RICHE = 10_000_000_000;

const total = ({ volumesM3 }: BoisParDiametre) => volumesM3.reduce((s, v) => s + v, 0);
const coupes = (etat: EtatPartie) => partie.vueDuMarche(etat).coupes;

let sansScierie: EtatPartie;
let scieur: EtatPartie;
beforeAll(() => {
  const arrivee = avancer(partie.modules(), partie.nouvellePartie(2), [], 120, P).etat;
  const economie = arrivee.modules.economie as { soldes: number[]; fluxExterieurs: number };
  const joueur = partie.monde().rangsDesComptes.get('joueur')!;
  sansScierie = { ...arrivee, modules: { ...arrivee.modules, economie: { ...economie, fluxExterieurs: economie.fluxExterieurs + RICHE - economie.soldes[joueur], soldes: economie.soldes.map((x, r) => (r === joueur ? RICHE : x)) } } };
  // Ce petit bassin n'a que de petites lignes, qui prennent presque tout.
  const [scierie] = partie.monde().scieries;
  scierie.ligne = 'moyenne';
  scieur = { ...sansScierie, modules: { ...sansScierie.modules, scierie_du_joueur: { ...(sansScierie.modules.scierie_du_joueur as object), possedees: [{ scierie: scierie.id, acheteeLe: 0, prix: 1 }] } } };
}, 100_000);

describe('une coupe à vendre', () => {
  it('ses classes de diamètre font son volume annoncé', () => {
    const vues = coupes(sansScierie);
    expect(vues.length).toBeGreaterThan(0);
    for (const c of vues) expect(total(c.parDiametre!)).toBeCloseTo(c.volumeM3, 6);
  });

  it('sans scierie, rien n’est trop gros ; avec la sienne, ce qui dépasse sa limite au petit bout est signalé', () => {
    expect(coupes(sansScierie).flatMap((c) => c.parDiametre!.tropGros)).toEqual([]);
    const { classesDeDiametre } = partie.monde();
    const vues = coupes(scieur).filter((c) => c.parDiametre!.tropGros.length > 0);
    expect(vues.length).toBeGreaterThan(0);
    expect(vues.length).toBeLessThan(coupes(scieur).length);
    for (const { parDiametre } of vues) {
      const [{ limiteCm, classes, volumeM3 }] = parDiametre!.tropGros;
      expect(limiteCm).toBe(LIMITE_CM);
      // Un arbre est plus gros à 1,30 m qu'au petit bout de sa bille : sa classe dépasse la limite elle aussi.
      for (const classe of classes) expect(Number(classe) + LARGEUR_D_UNE_CLASSE_CM).toBeGreaterThan(limiteCm);
      const desClasses = classes.reduce((s, classe) => s + parDiametre!.volumesM3[classesDeDiametre.indexOf(classe)], 0);
      expect(volumeM3).toBeGreaterThan(0);
      expect(volumeM3).toBeLessThanOrEqual(desClasses + 1e-6);
    }
  });

  it('achetée, son chantier garde la répartition de ce qu’il reste à couper', () => {
    const lot = coupes(sansScierie).find((c) => c.prixDemandeCentimes !== null && c.empechement === null)!;
    const offre = { type: 'offrir_pour_une_coupe', lot: lot.lot, prix: lot.prixDemandeCentimes, scierie: null, module: 'offres_du_joueur', id: 1, acteur: 'joueur', jourDeJeu: sansScierie.jourCourant };
    const achetee = avancer(partie.modules(), sansScierie, [offre as unknown as CommandeDatee], sansScierie.jourCourant + 1, P).etat;
    const chantier = partie.vueDesEquipes(achetee).chantiers.find((c) => c.unite === lot.unite)!;
    expect(total(chantier.parDiametre!)).toBeCloseTo(chantier.volumeM3, 6);
    const part = (bois: BoisParDiametre) => bois.volumesM3.map((v) => v / total(bois));
    part(chantier.parDiametre!).forEach((p, rang) => expect(p).toBeCloseTo(part(lot.parDiametre!)[rang], 6));
  });
});

describe('une coupe de ses forêts', () => {
  it('se connaît par l’expertise, éclaircie par éclaircie', () => {
    const occupees = new Set((sansScierie.modules.marche as EtatDuMarche).lots.map((l) => l.unite));
    const { unites } = sansScierie.modules.croissance as EtatDeLaForet;
    const chezMoi = (unite: number, expertisee: boolean): EtatPartie => {
      const { peuplement } = unites[unite];
      const releve = { jour: 120, ageJours: peuplement.traitement === 'irregulier' ? null : peuplement.ageJours, volumeParClasse: peuplement.volumeParClasse };
      return { ...sansScierie, modules: { ...sansScierie.modules, forets: { ...(sansScierie.modules.forets as EtatDesForets), expertises: expertisee ? { [unite]: releve } : {}, acquises: { [unite]: 'joueur' }, achetees: { [unite]: { jour: 30, prix: 1_000_000, erreur: 1 } } } } };
    };
    const entretien = (unite: number, expertisee: boolean) => partie.vueDeLaParcelle(chezMoi(unite, expertisee), unite).coupes.find((c) => c.sorte === 'entretien');
    const unite = partie.monde().unites.findIndex((u, rang) => u.exploitable && !occupees.has(rang) && (entretien(rang, true)?.eclaircies.length ?? 0) > 0);
    const coupe = entretien(unite, true)!;
    expect(total(coupe.parDiametre!)).toBeCloseTo(coupe.volumeM3!, 6);
    for (const { estimation } of coupe.eclaircies) expect(total(estimation!.parDiametre!)).toBeCloseTo(estimation!.volumeM3, 6);
    const gros = (mode: string) => {
      const { parDiametre } = coupe.eclaircies.find((e) => e.mode === mode)!.estimation!;
      return parDiametre!.volumesM3.reduce((s, v, rang) => s + v * rang, 0) / total(parDiametre!);
    };
    expect(gros('par_le_haut')).toBeGreaterThan(gros('par_le_bas'));
    expect(entretien(unite, false)!.parDiametre).toBeNull();
  }, 60_000);
});
