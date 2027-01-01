// Contrats d'approvisionnement et bois façonné des forêts publiques (D-0336 P1, D-0144 P4 et P8,
// D-0292 P3, U-0122). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { versM3 } from '../../../noyau/src/foret/grandeurs';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { finDeLAnnee, lireCommandeDeContrat, type Contrat, type EtatDesContratsDAppro } from '../../../noyau/src/partie-assemblee/contrats-d-appro';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const ARRIVEE = 366;
const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);
const publiques = new Set(partie.monde().proprietaires.filter((x) => x.archetype === 'publique').map((x) => x.id));

const contrats = (etat: EtatPartie) => (etat.modules.contrats_d_appro as EtatDesContratsDAppro).contrats;
const lots = (etat: EtatPartie) => (etat.modules.stocks as EtatDesStocks).lots;
const solde = (etat: EtatPartie, acteur: string) => (etat.modules.economie as EtatDeLEconomie).soldes[partie.monde().rangsDesComptes.get(acteur)!];
const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, commande: object) =>
  avancer(partie.modules(), etat, [{ ...commande, module: 'contrats_d_appro', id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const noms = (etat: EtatPartie) => partie.journalDuJoueur(etat).evenements.map((e) => e.nom);
const avec = (etat: EtatPartie, change: (c: Contrat) => Partial<Contrat>): EtatPartie => {
  const module = etat.modules.contrats_d_appro as EtatDesContratsDAppro;
  return { ...etat, modules: { ...etat.modules, contrats_d_appro: { ...module, contrats: module.contrats.map((c) => ({ ...c, ...change(c) })) } } };
};
function rienNeSePerd(etat: EtatPartie) {
  const b = partie.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  const a = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
}

let arrivee: EtatPartie;
let signes: Contrat[];
let vendu = 0;
beforeAll(() => {
  let etat = partie.nouvellePartie(3);
  const vus = new Map<number, Contrat>();
  while (etat.jourCourant < ARRIVEE) {
    const avant = lots(etat).filter((l) => publiques.has(l.proprietaire));
    etat = attendre(etat, 1);
    const parId = new Map(lots(etat).map((l) => [l.id, l.proprietaire]));
    vendu += avant.filter((l) => parId.has(l.id) && !publiques.has(parId.get(l.id)!)).length;
    for (const c of contrats(etat)) if (!vus.has(c.id)) vus.set(c.id, c);
  }
  arrivee = etat;
  signes = [...vus.values()];
}, 120_000);

describe('le bois que les forêts publiques font couper (D-0336 P1)', () => {
  it('se vend au bord de la route à des scieries', () => {
    expect(vendu).toBeGreaterThan(0);
    rienNeSePerd(arrivee);
  });
});

describe('les contrats des scieries du bassin (D-0144 P8)', () => {
  it('chacune en signe avec des forêts publiques, jamais au-delà d’un tiers de son besoin', () => {
    expect(signes.length).toBeGreaterThan(0);
    expect(signes.every((c) => publiques.has(c.vendeur) && c.dureeAns === 1)).toBe(true);
    for (const { rang, consommationJour } of partie.monde().scieries) {
      const parAn = contrats(arrivee).filter((c) => c.scierie === rang).reduce((s, c) => s + c.volumeAnnuelM3, 0);
      expect(parAn).toBeLessThanOrEqual((versM3(consommationJour) * 365) / 3 + 1);
    }
  });
});

describe('le joueur sans scierie vend par contrat (U-0122)', () => {
  // Aucune scierie n'a encore de contrat : toutes en cherchent.
  let libres: EtatPartie;
  beforeAll(() => {
    libres = { ...arrivee, modules: { ...arrivee.modules, contrats_d_appro: { ...(arrivee.modules.contrats_d_appro as EtatDesContratsDAppro), contrats: [] } } };
  });
  const possibles = () => partie.vueDuMarche(libres).contratsPossibles;
  const demande = (change: object = {}) => {
    const { scierie, vendeur, essence, maxAnnuelM3 } = possibles()[0];
    return { type: 'signer_un_contrat' as const, scierie, vendeur, essence, volumeAnnuelM3: maxAnnuelM3, dureeAns: 1, ...change };
  };

  it('seules les scieries sous leur tiers en veulent, dans la limite de ce qui leur manque', () => {
    expect(possibles().length).toBeGreaterThan(0);
    expect(possibles().every((c) => c.jeVends)).toBe(true);
    expect(partie.refusDeContrat(libres, demande())).toBeNull();
    expect(partie.refusDeContrat(libres, demande({ volumeAnnuelM3: possibles()[0].maxAnnuelM3 + 1 }))).toBe('contrat_trop_gros');
    expect(partie.refusDeContrat(libres, demande({ dureeAns: 4 }))).toBe('contrat_impossible');
    expect(partie.refusDeContrat(libres, demande({ vendeur: [...publiques][0] }))).toBe('contrat_impossible');
    expect(partie.refusDeContrat(libres, { type: 'rompre_un_contrat', contrat: 99_999 })).toBe('contrat_inconnu');
  });

  it('sans bois, il paie un dixième de la valeur de l’année, et le contrat s’arrête', () => {
    const signe = demander(libres, demande());
    const [contrat] = partie.vueDuMarche(signe).contrats;
    expect(contrat).toMatchObject({ jeVends: true, livreM3: 0, volumeAnnuelM3: demande().volumeAnnuelM3 });
    const [veille] = contrats(signe).filter((c) => c.vendeur === 'joueur').map((c) => finDeLAnnee(c));
    const avant = attendre(signe, veille - signe.jourCourant);
    const apres = attendre(avant, 1);
    // La pénalité suit le prix du contrat ; un contrat à six mois n'a pas encore été révisé.
    expect(solde(avant, 'joueur') - solde(apres, 'joueur')).toBe(partie.vueDuMarche(avant).contrats[0].penaliteDeRetardCentimes);
    expect(partie.vueDuMarche(apres).contrats).toEqual([]);
    expect(noms(apres)).toEqual(expect.arrayContaining(['contrat_signe', 'contrat_mal_livre', 'contrat_termine']));
    rienNeSePerd(apres);
  }, 60_000);

  it('ses lots partent chez son client, payés plus tard au prix du contrat', () => {
    const signe = demander(libres, demande());
    const [contrat] = contrats(signe).filter((c) => c.vendeur === 'joueur');
    const bois = { ...lots(signe)[0], id: 9_999_999, proprietaire: 'joueur', essence: contrat.essence, volume: 100_000, qualite: 'Q2' as const, emplacement: { type: 'bord_de_route' as const } };
    const stocks = signe.modules.stocks as EtatDesStocks;
    const livre = attendre({ ...signe, modules: { ...signe.modules, stocks: { ...stocks, lots: [...stocks.lots, bois] } } }, 1);
    expect(contrats(livre).find((c) => c.id === contrat.id)!.livreM3).toBeCloseTo(10, 6);
    expect(lots(livre).find((l) => l.id === bois.id)?.proprietaire).not.toBe('joueur');
    const echeances = (livre.modules.contrats as { echeances: { vers: string; montant: number; motif?: { poste: string } }[] }).echeances;
    expect(echeances.filter((e) => e.vers === 'joueur' && e.motif?.poste === 'vente_de_bois_abattu').map((e) => e.montant)).toEqual([10 * contrat.prix.prixParQualite.Q2]);
  });

  it('rompre coûte un dixième de ce qui restait à livrer (D-0292 P3)', () => {
    const signe = demander(libres, demande());
    const [{ id, penaliteDeRuptureCentimes }] = partie.vueDuMarche(signe).contrats;
    const rompu = demander(signe, { type: 'rompre_un_contrat', contrat: id });
    const sansRompre = attendre(signe, 1);
    expect(solde(sansRompre, 'joueur') - solde(rompu, 'joueur')).toBe(penaliteDeRuptureCentimes);
    expect(partie.vueDuMarche(rompu).contrats).toEqual([]);
    rienNeSePerd(rompu);
  });

  it('le prix ne change qu’à la révision, tous les six mois (I-0043 P4)', () => {
    // Une scierie qui ferme rompt ses contrats : il faut un client encore ouvert à la révision.
    const ouvertes = new Set(contrats(attendre(arrivee, 200)).map((c) => c.scierie));
    const { scierie, vendeur, essence, maxAnnuelM3 } = possibles().find((c) => ouvertes.has(c.scierie))!;
    const signe = avec(demander(libres, demande({ scierie, vendeur, essence, volumeAnnuelM3: maxAnnuelM3 })), (c) => (c.vendeur === 'joueur' ? { livreM3: 1e9 } : {}));
    const prix = (etat: EtatPartie) => partie.vueDuMarche(etat).contrats[0].prixParQualite;
    expect(prix(attendre(signe, 170))).toEqual(prix(signe));
    const revise = attendre(signe, 200);
    expect(contrats(revise).find((c) => c.vendeur === 'joueur')!.prix.signeLe).toBeGreaterThan(ARRIVEE + 170);
  }, 60_000);

  it('une demande illisible est refusée', () => {
    expect(lireCommandeDeContrat({ ...demande(), prix: 1 })).toEqual(demande());
    for (const change of [{ volumeAnnuelM3: 0 }, { volumeAnnuelM3: 1.5 }, { dureeAns: 1.5 }, { scierie: -1 }, { essence: 3 }]) expect(lireCommandeDeContrat(demande(change))).toBeNull();
  });
});
