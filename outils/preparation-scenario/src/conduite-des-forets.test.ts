// Ce que le joueur décide pour sa forêt au-delà des ventes ordinaires : changer de traitement
// (U-0038, D-0233) et couper sans autorisation (U-0152, D-0162 M10). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatDeLaForet, UniteForestiere } from '../../../noyau/src/foret/module-croissance';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { lireNombre, lireTable } from '../../../noyau/src/parametres';
import type { EtatDesAutorisations } from '../../../noyau/src/partie-assemblee/autorisations';
import { lireCommandeDeForet, type CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { coupeDuJoueur } from '../../../noyau/src/partie-assemblee/coupes-du-joueur';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, commande: CommandeDeForet) =>
  avancer(partie.modules(), etat, [{ ...commande, module: 'forets', id: 1, jourDeJeu: etat.jourCourant } as CommandeDatee], etat.jourCourant + 1, P).etat;
const unites = (etat: EtatPartie) => (etat.modules.croissance as EtatDeLaForet).unites;
const infractions = (etat: EtatPartie) => (etat.modules.reglementation as EtatDesAutorisations).infractions;
const noms = (etat: EtatPartie, unite: number) => partie.vueDeLaParcelle(etat, unite).nouvelles.map((n) => n.nom);
const volume = ({ peuplement }: UniteForestiere) => peuplement.volumeParClasse.reduce((s, v) => s + v, 0);
const chezLeJoueur = (etat: EtatPartie, ...rangs: number[]): EtatPartie => {
  const pourChacune = <T>(valeur: T) => Object.fromEntries(rangs.map((rang) => [rang, valeur]));
  return { ...etat, modules: { ...etat.modules, forets: { ...(etat.modules.forets as EtatDesForets), acquises: pourChacune('joueur'), achetees: pourChacune({ jour: etat.jourCourant, prix: 1_000_000, erreur: 1 }) } } };
};
const libre = (etat: EtatPartie, unite: number) => {
  const { lots, retires } = etat.modules.marche as EtatDuMarche;
  const { annonces, promesses } = etat.modules.forets as EtatDesForets;
  return ![...lots, ...retires, ...annonces, ...promesses].some((x) => x.unite === unite) && partie.vueDeLaParcelle(etat, unite).chantier === false;
};
const chercher = (etat: EtatPartie, convient: (u: UniteForestiere, rang: number) => boolean) => {
  const rang = unites(etat).findIndex((u, r) => convient(u, r) && libre(etat, r));
  if (rang < 0) throw new Error('aucune forêt ne convient');
  return { rang, etat: chezLeJoueur(etat, rang) };
};
const changer = (unite: number, vers: 'regulier' | 'irregulier'): CommandeDeForet => ({ type: 'changer_de_traitement', unite, vers });

let depart: EtatPartie;
beforeAll(() => {
  depart = attendre(partie.nouvellePartie(3), 30);
}, 60_000);

describe('changer de traitement (U-0038, D-0233)', () => {
  const reguliere = () => chercher(depart, (u) => u.type === '1' && u.peuplement.traitement === 'regulier' && volume(u) > 0);
  const irreguliere = (type: string) => chercher(depart, (u, rang) => u.type === type && u.peuplement.traitement === 'irregulier' && volume(u) > 0 && partie.monde().unites[rang].exploitable);

  it('vers l’irrégulier : tout de suite, sans toucher un arbre', () => {
    const { rang, etat } = reguliere();
    expect(partie.vueDeLaParcelle(etat, rang).traitement).toEqual({ actuel: 'regulier', autre: 'irregulier', conversion: null });
    const sansChangement = attendre(etat, 1);
    const apres = demander(etat, changer(rang, 'irregulier'));
    expect(unites(apres)[rang]).toMatchObject({ type: '3', peuplement: { traitement: 'irregulier' } });
    expect(unites(apres)[rang].peuplement.volumeParClasse).toEqual(unites(sansChangement)[rang].peuplement.volumeParClasse);
    expect(noms(apres, rang)).toContain('passage_en_irregulier');
    // Plus de coupe finale, et la forêt continue de pousser.
    expect(partie.refus(apres, { type: 'vendre_une_coupe', unite: rang, coupe: 'finale', enSeance: true, prixMinimum: 1 })).toBe('rien_a_couper');
    expect(() => attendre(apres, 370)).not.toThrow();
  });

  it.each([['3', ['1', '2']], ['5', ['5']]])('vers le régulier (type %s) : la coupe finale fait repartir la forêt à l’âge zéro', (type, attendus) => {
    const { rang, etat } = irreguliere(type);
    const decide = demander(etat, changer(rang, 'regulier'));
    expect(unites(decide)[rang].peuplement.traitement).toBe('irregulier');
    expect(partie.vueDeLaParcelle(decide, rang).traitement).toMatchObject({ actuel: 'irregulier', conversion: 'regulier' });
    // La coupe elle-même, sans attendre un acheteur.
    const module = partie.modules().find((m) => m.nom === 'croissance')!;
    const { peuplement } = unites(decide)[rang];
    const coupee = module.executerOrdre!(decide.modules.croissance, { type: 'prelever', unite: rang, prelevement: [...peuplement.volumeParClasse], repartDeZero: true } as never, { jourDeJeu: decide.jourCourant, parametres: P } as never) as EtatDeLaForet;
    expect(attendus).toContain(coupee.unites[rang].type);
    expect(coupee.unites[rang]).toMatchObject({ peuplement: { traitement: 'regulier', ageJours: 0 } });
    expect(coupee.unites[rang].conversion).toBeUndefined();
    const suite = attendre({ ...decide, modules: { ...decide.modules, croissance: coupee } }, 370);
    expect(volume(unites(suite)[rang])).toBeGreaterThanOrEqual(0);
  });

  it('refuse le traitement déjà en place, un type sans choix, la forêt d’un autre et une demande illisible', () => {
    const { rang, etat } = reguliere();
    expect(partie.refus(etat, changer(rang, 'regulier'))).toBe('traitement_impossible');
    expect(partie.refus(depart, changer(rang, 'irregulier'))).toBe('pas_a_vous');
    const plantation = chercher(depart, (u) => u.type === '4');
    expect(partie.vueDeLaParcelle(plantation.etat, plantation.rang).traitement!.autre).toBeNull();
    expect(partie.refus(plantation.etat, changer(plantation.rang, 'irregulier'))).toBe('traitement_impossible');
    expect(lireCommandeDeForet({ type: 'changer_de_traitement', unite: 0, vers: 'taillis' })).toBeNull();
    expect(partie.vueDeLaParcelle(depart, rang).traitement).toBeNull();
  });
});

describe('régler les coupes d’une futaie irrégulière (U-0020, D-0227 F3)', () => {
  const chezMoi = () => chercher(depart, (u, rang) => {
    const { peuplement } = u;
    return peuplement.traitement === 'irregulier' && volume(u) > 1_500_000 && partie.monde().unites[rang].exploitable && partie.vueDeLaParcelle(chezLeJoueur(depart, rang), rang).coupes.some((c) => c.sorte === 'entretien');
  });
  const regler = (unite: number, rotationAnnees: number, prelevementMax: number, ordre: 'gros_d_abord' | 'petits_d_abord' = 'gros_d_abord'): CommandeDeForet =>
    ({ type: 'regler_le_jardinage', unite, reglage: { rotationAnnees, prelevementMax, ordre } });
  const entretien = (etat: EtatPartie, rang: number) => coupeDuJoueur('entretien', unites(etat)[rang], partie.monde(), P)!.prelevement;
  const total = (volumes: number[]) => volumes.reduce((s, v) => s + v, 0);

  it('sans réglage : tous les 10 ans, 25 % au plus, les gros d’abord', () => {
    const { rang, etat } = chezMoi();
    expect(partie.vueDeLaParcelle(etat, rang).jardinage).toEqual({
      reglage: { rotationAnnees: 10, prelevementMax: 0.25, ordre: 'gros_d_abord' }, rotation: { min: 8, max: 15 }, prelevementMax: 0.25, prochainPassageLe: 10 * 365,
    });
    expect(partie.vueDeLaParcelle(depart, rang).jardinage).toBeNull();
  });

  it('la part choisie plafonne la coupe, et l’ordre change les arbres pris', () => {
    const { rang, etat } = chezMoi();
    const gros = demander(etat, regler(rang, 10, 0.02));
    const petits = demander(etat, regler(rang, 10, 0.02, 'petits_d_abord'));
    for (const choisi of [gros, petits]) expect(total(entretien(choisi, rang))).toBeLessThanOrEqual(Math.ceil(volume(unites(choisi)[rang]) * 0.02));
    expect(total(entretien(gros, rang))).toBeLessThan(total(entretien(etat, rang)));
    const grosseur = (volumes: number[]) => volumes.reduce((s, v, classe) => s + v * classe, 0) / total(volumes);
    expect(grosseur(entretien(petits, rang))).toBeLessThan(grosseur(entretien(gros, rang)));
  });

  it('la rotation compte depuis la dernière coupe, et le programme proposé la suit', () => {
    const { rang, etat } = chezMoi();
    const coupeIci = (le: number): EtatPartie => {
      const foret = etat.modules.croissance as EtatDeLaForet;
      return { ...etat, modules: { ...etat.modules, croissance: { ...foret, unites: foret.unites.map((u, r) => (r === rang ? { ...u, eclaircieLe: le } : u)) } } };
    };
    const premiere = (apres: EtatPartie) => partie.vueDeLaParcelle(apres, rang).plan!.nouveau!.programme.filter((c) => c.unite === rang).map((c) => c.annee)[0];
    const courte = demander(coupeIci(0), regler(rang, 8, 0.2));
    const longue = demander(coupeIci(0), regler(rang, 15, 0.2));
    expect(partie.vueDeLaParcelle(courte, rang).jardinage!.prochainPassageLe).toBe(8 * 365);
    expect(partie.vueDeLaParcelle(longue, rang).jardinage!.prochainPassageLe).toBe(15 * 365);
    expect(premiere(longue) - premiere(courte)).toBe(7);
    // Un repère, pas une interdiction (D-0406) : coupée ce matin, la forêt peut l'être encore.
    const vendre: CommandeDeForet = { type: 'vendre_une_coupe', unite: rang, coupe: 'entretien', enSeance: false, prixMinimum: 1 };
    expect(partie.refus(coupeIci(etat.jourCourant), vendre)).toBe(partie.refus(coupeIci(-20 * 365), vendre));
    expect(partie.refus(coupeIci(etat.jourCourant), vendre)).toBeNull();
  });

  it('refuse hors des bornes, en futaie régulière, chez un autre, et une demande illisible', () => {
    const { rang, etat } = chezMoi();
    for (const [rotation, taux] of [[7, 0.2], [16, 0.2], [10, 0], [10, 0.26]]) expect(partie.refus(etat, regler(rang, rotation, taux))).toBe('rythme_impossible');
    expect(partie.refus(depart, regler(rang, 10, 0.2))).toBe('pas_a_vous');
    const reguliere = chercher(depart, (u) => u.peuplement.traitement === 'regulier');
    expect(partie.refus(reguliere.etat, regler(reguliere.rang, 10, 0.2))).toBe('traitement_impossible');
    expect(lireCommandeDeForet({ type: 'regler_le_jardinage', unite: 0, reglage: { rotationAnnees: 9.5, prelevementMax: 0.2, ordre: 'gros_d_abord' } })).toBeNull();
    expect(lireCommandeDeForet({ type: 'regler_le_jardinage', unite: 0 })).toBeNull();
  });
});

describe('couper sans autorisation (U-0152, D-0162 M10)', () => {
  // Une grande coupe finale de chêne pubescent, facile d'accès : elle trouve preneur.
  const coupe = () => chercher(depart, (u, rang) => {
    const { surfaceM2, exploitable, terrain } = partie.monde().unites[rang];
    return u.essences[0].essence === 'chene_pubescent' && surfaceM2 > lireNombre(P, 'seuil_coupe_forte_ha') * 10_000 && exploitable && terrain !== 'cable' && versHa(u) > 150;
  });
  const versHa = (u: UniteForestiere) => volume(u) / 10_000;
  const vente = (unite: number, enPlus: object = {}): CommandeDeForet => ({ type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: false, prixMinimum: 100_000, ...enPlus });

  it('la fiche dit l’amende encourue ; la coupe se vend sans attendre, et le contrôle reste à venir', () => {
    const { rang, etat } = coupe();
    const finale = partie.vueDeLaParcelle(etat, rang).coupes.find((c) => c.sorte === 'finale')!;
    expect(finale.autorisationMois).toBe(4);
    expect(finale.amendeEncourueCentimes).toBeGreaterThan(0);
    const dansLesRegles = attendre(demander(etat, vente(rang)), 60);
    expect(noms(dansLesRegles, rang)).not.toContain('coupe_vendue');
    const passeOutre = attendre(demander(etat, vente(rang, { sansAutorisation: true })), 60);
    expect(noms(passeOutre, rang)).toEqual(expect.arrayContaining(['coupe_vendue', 'coupe_sans_autorisation']));
    const [infraction] = infractions(passeOutre);
    expect(infraction).toMatchObject({ unite: rang, plafond: finale.amendeEncourueCentimes });
    expect(infraction.valeurDesBois).toBe((passeOutre.modules.marche as EtatDuMarche).ventes.filter((v) => v.unite === rang).reduce((s, v) => s + v.prix, 0));
    expect(infraction.controleLe! - passeOutre.jourCourant).toBeLessThanOrEqual(365);
  });

  it('retirée avant d’être vendue, elle ne laisse aucune trace', () => {
    const { rang, etat } = coupe();
    const enVente = attendre(demander(etat, vente(rang, { sansAutorisation: true, prixMinimum: 10_000_000_000 })), 2);
    expect(infractions(enVente)).toHaveLength(1);
    const retiree = attendre(demander(enVente, { type: 'retirer_la_coupe', unite: rang }), 2);
    expect(infractions(retiree)).toEqual([]);
  });

  it('le contrôle tombe avec la probabilité du fichier ; l’amende vaut 4,5 fois les bois, plafonnée', () => {
    const n = 2_000;
    const illicites = Array.from({ length: n }, (_, unite) => ({ unite, plafond: unite % 2 === 0 ? 100_000 : 1_000, lots: [], valeurDesBois: 1_000, controleLe: depart.jourCourant }));
    const apres = attendre({ ...depart, modules: { ...depart.modules, reglementation: { ...(depart.modules.reglementation as EtatDesAutorisations), infractions: illicites } } }, 1);
    expect(infractions(apres)).toEqual([]);
    const amendes = partie.journalDuJoueur(apres).evenements.filter((e) => e.nom === 'amende_payee');
    expect(new Set(amendes.map((e) => e.montant))).toEqual(new Set([4_500, 1_000]));
    expect(Math.abs(amendes.length / n - lireTable(P, 'probabilite_controle').coupe_illicite)).toBeLessThan(0.05);
    const payees = (apres.modules.economie as EtatDeLEconomie).mouvements.parMois.filter((m) => m.poste === 'amende').reduce((s, m) => s + m.montant, 0);
    expect(payees).toBe(-amendes.reduce((s, e) => s + e.montant!, 0));
  });
});

describe('le seuil de coupe d’un seul tenant (D-0387 P4)', () => {
  const SEUIL_M2 = lireNombre(P, 'seuil_coupe_forte_ha') * 10_000;
  const coupable = (rang: number) => unites(depart)[rang].peuplement.traitement !== 'irregulier' && volume(unites(depart)[rang]) > 1_500_000 && libre(depart, rang);
  const finale = (etat: EtatPartie, rang: number) => partie.vueDeLaParcelle(etat, rang).coupes.find((c) => c.sorte === 'finale')!;
  const vendre = (unite: number): CommandeDeForet => ({ type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: false, prixMinimum: 1 });
  // Deux voisines sous le seuil, qui le passent ensemble.
  const deuxVoisines = (): [number, number] => {
    const { unites: duMonde } = partie.monde();
    const petite = (rang: number) => duMonde[rang].surfaceM2 < SEUIL_M2 && duMonde[rang].exploitable && coupable(rang);
    for (const [rang, { voisines, surfaceM2 }] of duMonde.entries()) {
      if (!petite(rang)) continue;
      const voisine = voisines.find((v) => petite(v) && surfaceM2 + duMonde[v].surfaceM2 > SEUIL_M2);
      if (voisine !== undefined) return [rang, voisine];
    }
    throw new Error('aucune paire ne convient');
  };
  const ensembleHa = ([a, b]: [number, number]) => (partie.monde().unites[a].surfaceM2 + partie.monde().unites[b].surfaceM2) / 10_000;
  const coupeeLe = (etat: EtatPartie, rang: number, le: number, par: string): EtatPartie => {
    const foret = etat.modules.croissance as EtatDeLaForet;
    const coupesRases = [{ le, par, surfaceM2: partie.monde().unites[rang].surfaceM2 }];
    return { ...etat, modules: { ...etat.modules, croissance: { ...foret, unites: foret.unites.map((u, r) => (r === rang ? { ...u, coupesRases } : u)) } } };
  };

  it('la première coupe est libre ; mise en vente, elle fait passer le seuil à sa voisine', () => {
    const [a, b] = deuxVoisines();
    const etat = chezLeJoueur(depart, a, b);
    expect(finale(etat, a)).toMatchObject({ autorisationMois: 0, surfaceDUnSeulTenantHa: null });
    const enVente = demander(etat, vendre(a));
    expect(finale(enVente, b).autorisationMois).toBe(4);
    expect(finale(enVente, b).surfaceDUnSeulTenantHa).toBeCloseTo(ensembleHa([a, b]), 9);
  });

  it('une coupe faite compte douze mois, chez le même propriétaire seulement', () => {
    const [a, b] = deuxVoisines();
    const etat = chezLeJoueur({ ...depart, jourCourant: 400 }, a, b);
    expect(finale(coupeeLe(etat, a, 36, 'joueur'), b).autorisationMois).toBe(4);
    expect(finale(coupeeLe(etat, a, 35, 'joueur'), b).autorisationMois).toBe(0);
    expect(finale(coupeeLe(etat, a, 36, 'un_autre'), b).autorisationMois).toBe(0);
  });

  it('en vente depuis plus de douze mois, une coupe ne compte plus : sa mise en vente fait foi (D-0389)', () => {
    const [a, b] = deuxVoisines();
    const enVente = demander(chezLeJoueur({ ...depart, jourCourant: 400 }, a, b), vendre(a));
    const marche = enVente.modules.marche as EtatDuMarche;
    const depuis = (jour: number): EtatPartie => ({ ...enVente, modules: { ...enVente.modules, marche: { ...marche, lots: marche.lots.map((l) => (l.unite === a ? { ...l, creeLe: jour, enVenteDepuis: jour } : l)) } } });
    expect(finale(depuis(37), b).autorisationMois).toBe(4);
    expect(finale(depuis(35), b).autorisationMois).toBe(0);
  });

  it('des arbres tombés ou morts se vendent sans autorisation, quelle que soit la surface (D-0388)', () => {
    const grande = chercher(depart, (_, rang) => partie.monde().unites[rang].surfaceM2 > lireNombre(P, 'seuil_coupe_forte_ha') * 10_000 && partie.monde().unites[rang].exploitable).rang;
    const etat = chezLeJoueur(depart, grande, grande);
    const foret = etat.modules.croissance as EtatDeLaForet;
    const tombe = { ...etat, modules: { ...etat.modules, croissance: { ...foret, unites: foret.unites.map((u, r) => (r === grande ? { ...u, chablis: [{ depuis: depart.jourCourant, cause: 'tempete' as const, volumeParClasse: u.peuplement.volumeParClasse }] } : u)) } } };
    expect(partie.vueDeLaParcelle(tombe as EtatPartie, grande).coupes.find((c) => c.sorte === 'chablis')).toMatchObject({ autorisationMois: 0 });
  });

  it('les coupes finales vendues depuis le départ sont retenues, au nom du vendeur', () => {
    const { ventes } = depart.modules.marche as EtatDuMarche;
    const coupees = unites(depart).flatMap((u, unite) => (u.coupesRases ?? []).map((c) => ({ ...c, unite })));
    expect(coupees.length).toBeGreaterThan(0);
    for (const { unite, le, par, surfaceM2 } of coupees) {
      expect(surfaceM2).toBe(partie.monde().unites[unite].surfaceM2);
      const vente = ventes.find((v) => v.unite === unite && v.jour === le);
      if (vente !== undefined) expect(vente.vendeur).toBe(par);
    }
  });
});
