// Le joueur gère la forêt d'un autre (U-0110, D-0226, D-0353 P4, D-0361). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDesContrats } from '../../../noyau/src/partie-assemblee/ordres';
import { lireCommandeDeForet, type CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { proprietesActuelles, type EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { sePeutCouper } from '../../../noyau/src/partie-assemblee/monde';
import { volumeDeLaCoupePossible } from '../../../noyau/src/partie-assemblee/coupes';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { versM3 } from '../../../noyau/src/foret/grandeurs';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const p = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, p);
const forets = (etat: EtatPartie) => etat.modules.forets as EtatDesForets;
const marche = (etat: EtatPartie) => etat.modules.marche as EtatDuMarche;
const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, p).etat;
const demander = (etat: EtatPartie, commande: CommandeDeForet) =>
  avancer(partie.modules(), etat, [{ ...commande, module: 'forets', id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, p).etat;
const noms = (etat: EtatPartie) => forets(etat).nouvelles.map((n) => n.nom);
const commissions = (etat: EtatPartie) => (etat.modules.contrats as EtatDesContrats).echeances.filter((e) => e.motif?.poste === 'commission_de_gestion');

let depart: EtatPartie; // le 2 janvier de la deuxième année, sans tempête
let unite: number; // une parcelle où une coupe est possible, chez un propriétaire qui propose sa gestion
let gere: EtatPartie;
const vendre = (enPlus: { auDelaDuVolume?: true } = {}) => ({ type: 'vendre_une_coupe', unite, coupe: 'entretien', enSeance: false, prixMinimum: 1, ...enPlus }) as const;
const avecUnVolumeMax = (etat: EtatPartie, volumeMaxM3: number): EtatPartie => {
  const { gestion } = forets(etat);
  return { ...etat, modules: { ...etat.modules, forets: { ...forets(etat), gestion: { ...gestion, contrats: gestion.contrats.map((c) => ({ ...c, volumeMaxM3 })) } } } };
};

beforeAll(() => {
  const neuve = partie.nouvellePartie(3);
  depart = attendre({ ...neuve, modules: { ...neuve.modules, aleas: { ...(neuve.modules.aleas as object), tempeteLe: null } } }, 366);
  const libre = (u: number) => partie.monde().unites[u].terrain === 'mecanisable' && partie.monde().unites[u].exploitable && !marche(depart).lots.some((l) => l.unite === u);
  unite = partie.foretsAGerer(depart).flatMap((f) => f.unites).find((u) => {
    const etat = demander(depart, { type: 'prendre_en_gestion', unite: u });
    return libre(u) && partie.refus(etat, { ...vendre({ auDelaDuVolume: true }), unite: u }) === null;
  })!;
  gere = demander(depart, { type: 'prendre_en_gestion', unite });
}, 120_000);

describe('les offres', () => {
  it('au plus un petit propriétaire sur vingt en publie une dans l’année ; ni l’État ni les grands', () => {
    const { proprietaires } = proprietesActuelles(partie.monde(), forets(depart));
    const petits = proprietaires.filter((pr) => pr.archetype === 'A1' || pr.archetype === 'A2');
    const offres = forets(depart).gestion.offres;
    expect(offres.length).toBeGreaterThan(0);
    expect(offres.length / petits.length).toBeLessThan(0.07);
    const parId = new Map(petits.map((pr) => [pr.id, pr]));
    for (const o of offres) expect(parId.has(o.proprietaire)).toBe(true);
  });

  it('chaque forêt proposée a une coupe qui tient dans les cinq ans de pousse (D-0361 P1)', () => {
    const { unites } = depart.modules.croissance as EtatDeLaForet;
    const parId = new Map(proprietesActuelles(partie.monde(), forets(depart)).proprietaires.map((pr) => [pr.id, pr]));
    for (const { proprietaire, volumeMaxM3, pousseParAnM3 } of forets(depart).gestion.offres) {
      expect(volumeMaxM3).toBeCloseTo(5 * pousseParAnM3, 6);
      const coupes = parId.get(proprietaire)!.unites.filter((u) => sePeutCouper(partie.monde(), u)).map((u) => versM3(volumeDeLaCoupePossible(unites[u], partie.monde(), p)));
      // La forêt a poussé d'un jour depuis l'offre.
      expect(coupes.some((m3) => m3 > 0 && m3 <= volumeMaxM3 * 1.01)).toBe(true);
    }
  });

  it('dit ce que la forêt produit, la part du joueur, la durée et le préavis', () => {
    const vue = partie.vueDeLaParcelle(depart, unite);
    expect(vue.gestion).toMatchObject({ tauxDeRemuneration: 0.08, dureeAns: 5, preavisMois: 6, contrat: null });
    expect(vue.gestion!.volumeMaxM3 / vue.gestion!.surfaceHa).toBeGreaterThan(0);
    expect(vue.gestion!.volumeMaxM3 / vue.gestion!.surfaceHa).toBeLessThan(5 * 25);
    expect(vue.coupes).toEqual([]);
  });

  it('personne ne gère sans offre', () => {
    const sansOffre = [...partie.monde().unites.keys()].find((u) => partie.vueDeLaParcelle(depart, u).gestion === null)!;
    expect(partie.refus(depart, { type: 'prendre_en_gestion', unite: sansOffre })).toBe('pas_a_gerer');
    expect(partie.refus(depart, { type: 'rendre_la_gestion', unite: sansOffre })).toBe('pas_en_gestion');
    expect(partie.refus(depart, vendre())).toBe('pas_a_vous');
    expect(lireCommandeDeForet({ type: 'prendre_en_gestion', unite })).toEqual({ type: 'prendre_en_gestion', unite });
  });
});

describe('le contrat', () => {
  it('le joueur y décide des coupes, pas du reste', () => {
    const vue = partie.vueDeLaParcelle(gere, unite);
    expect(vue.proprietaire).toBe('prive');
    expect(vue.gestion!.contrat).toMatchObject({ finLe: null, venduM3: 0 });
    expect(vue.coupes.length).toBeGreaterThan(0);
    expect(partie.situationDuJoueur(gere).gerees).toContain(unite);
    expect(partie.situationDuJoueur(gere).miennes).toEqual([]);
    expect(partie.refus(gere, { type: 'vendre_la_foret', unite, prixMinimum: 1 })).toBe('pas_a_vous');
    expect(partie.refus(gere, { type: 'changer_de_traitement', unite, vers: 'irregulier' })).toBe('pas_a_vous');
    expect(partie.refus(gere, { ...vendre({ auDelaDuVolume: true }), sansAutorisation: true })).toBe('pas_a_vous');
  });

  it('le propriétaire ne coupe plus lui-même', () => {
    const { proprietaire } = forets(gere).gestion.contrats[0];
    expect(marche(attendre(gere, 200)).lots.filter((l) => l.vendeur === proprietaire)).toEqual([]);
  });

  it('au-delà du volume du contrat, il faut confirmer', () => {
    expect(partie.refus(avecUnVolumeMax(gere, 0.1), vendre())).toBe('volume_de_gestion_depasse');
    expect(partie.refus(avecUnVolumeMax(gere, 0.1), vendre({ auDelaDuVolume: true }))).toBeNull();
    expect(partie.refus(avecUnVolumeMax(gere, 100_000), vendre())).toBeNull();
  });

  it('chaque versement de l’acheteur paie 8 % au joueur, et le propriétaire replante et touche le reste', () => {
    let etat = demander(avecUnVolumeMax(gere, 100_000), vendre());
    for (let mois = 0; mois < 10 && !noms(etat).includes('coupe_vendue'); mois++) etat = attendre(etat, 31);
    expect(noms(etat)).toContain('coupe_vendue');
    const vente = marche(etat).ventes.find((v) => v.unite === unite)!;
    expect(vente.vendeur).toBe(forets(etat).gestion.contrats[0].proprietaire);
    const dues = commissions(etat);
    expect(dues.length).toBeGreaterThan(0);
    expect(dues.every((e) => e.de === vente.vendeur && e.vers === 'joueur')).toBe(true);
    expect(dues.reduce((s, e) => s + e.montant, 0)).toBeLessThanOrEqual(vente.prix * 0.08 + dues.length);
    expect(forets(etat).gestion.contrats[0].venduM3).toBeGreaterThan(0);
    expect(noms(attendre(etat, 200))).toContain('commission_recue');
  });

  it('une vente au-delà du volume rompt le contrat, mais paie encore le joueur', () => {
    let etat = demander(avecUnVolumeMax(gere, 0.1), vendre({ auDelaDuVolume: true }));
    for (let mois = 0; mois < 10 && !noms(etat).includes('gestion_rompue'); mois++) etat = attendre(etat, 31);
    expect(noms(etat)).toContain('gestion_rompue');
    expect(forets(etat).gestion.contrats).toEqual([]);
    expect(commissions(etat).length).toBeGreaterThan(0);
    expect(partie.vueDeLaParcelle(etat, unite).coupes).toEqual([]);
  });

  it('le volume permis ne change qu’au bout des cinq ans, puis chaque année en ajoute une', () => {
    const contrat = (etat: EtatPartie) => forets(etat).gestion.contrats[0];
    const vieilli = (jours: number): EtatPartie => ({ ...gere, modules: { ...gere.modules, forets: { ...forets(gere), gestion: { ...forets(gere).gestion, contrats: [{ ...contrat(gere), debutLe: gere.jourCourant + 1 - jours }] } } } });
    expect(contrat(attendre(vieilli(4 * 365), 1)).volumeMaxM3).toBe(contrat(gere).volumeMaxM3);
    expect(contrat(attendre(vieilli(5 * 365), 3)).volumeMaxM3).toBe(contrat(gere).volumeMaxM3 + contrat(gere).pousseParAnM3);
  });

  it('le joueur s’en va avec un préavis de six mois', () => {
    const quitte = demander(gere, { type: 'rendre_la_gestion', unite });
    expect(partie.refus(quitte, { type: 'rendre_la_gestion', unite })).toBe('preavis_deja_donne');
    expect(partie.vueDeLaParcelle(attendre(quitte, 150), unite).gestion!.contrat).not.toBeNull();
    const parti = attendre(quitte, 200);
    expect(noms(parti)).toContain('gestion_terminee');
    expect(forets(parti).gestion.contrats).toEqual([]);
  });

  it('un propriétaire qui vend sa parcelle la sort du contrat', () => {
    const { proprietaire } = forets(gere).gestion.contrats[0];
    const { unites } = proprietesActuelles(partie.monde(), forets(gere)).proprietaires.find((pr) => pr.id === proprietaire)!;
    const acquises = Object.fromEntries(unites.map((u) => [u, 'joueur']));
    const vendue = attendre({ ...gere, modules: { ...gere.modules, forets: { ...forets(gere), acquises } } }, 1);
    expect(forets(vendue).gestion.contrats).toEqual([]);
  });

  it('les comptes restent justes', () => {
    const b = partie.bilanArgent(attendre(demander(avecUnVolumeMax(gere, 100_000), vendre()), 300));
    const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
    expect(somme(b.tresoreries) - somme(b.tresoreriesInitiales)).toBe(b.fluxExterieurs);
  });
});
