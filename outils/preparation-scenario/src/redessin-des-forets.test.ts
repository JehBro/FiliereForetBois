// Réunir et découper des forêts du joueur (U-0167, D-0198 K3 et K4, D-0384 P1). Tests du développeur, sur
// un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { preparerLaDecoupe, parcellesDeLaForet, type ParcelleCadastrale } from '../../../noyau/src/bassin/redessins';
import type { EtatDeLaForet, UniteForestiere } from '../../../noyau/src/foret/module-croissance';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import type { EtatDesEmprunts } from '../../../noyau/src/partie-assemblee/emprunts';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { proprietesActuelles, type EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinEtSonDessin, parametresComplets } from './bassin-d-essai';
import { cadastreDuBassin } from './cadastre';

const P = parametresComplets(PARAMETRES_DU_JEU);
const { bassin, pourLaPartie } = bassinEtSonDessin(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const cadastre = cadastreDuBassin(bassin);
const assembler = () => assemblerLaPartie(() => pourLaPartie, P);
const partie = assembler();
const M2_PAR_HA = 10_000;
const COMPLETE = { formule: 'incendie_tempete_neige', capitalParHa: 200_000 } as const;

const forets = (etat: EtatPartie) => etat.modules.forets as EtatDesForets;
const foret = (etat: EtatPartie) => etat.modules.croissance as EtatDeLaForet;
const avancerDe = (etat: EtatPartie, jours: number, jeu = partie) => avancer(jeu.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, ...commandes: CommandeDeForet[]) =>
  avancer(partie.modules(), etat, commandes.map((c, i) => ({ ...c, module: 'forets', id: i + 1, acteur: 'joueur', jourDeJeu: etat.jourCourant }) as unknown as CommandeDatee), etat.jourCourant + 1, P).etat;
const changer = <M extends object>(etat: EtatPartie, module: string, nouveau: Partial<M>): EtatPartie => ({ ...etat, modules: { ...etat.modules, [module]: { ...(etat.modules[module] as M), ...nouveau } } });
const mondeDe = (etat: EtatPartie) => {
  partie.situationDuJoueur(etat);
  return partie.monde();
};
const surface = (etat: EtatPartie, unite: number) => mondeDe(etat).unites[unite].surfaceM2;
const volume = ({ peuplement, surfaceM2 }: UniteForestiere) => peuplement.volumeParClasse.reduce((s, v) => s + v, 0) * surfaceM2;
const proprietaire = (etat: EtatPartie, id: string) => proprietesActuelles(mondeDe(etat), forets(etat)).proprietaires.find((pr) => pr.id === id)!;
const decouper = (etat: EtatPartie, unite: number, parcelles: ParcelleCadastrale[]): CommandeDeForet | null => {
  const redessins = foret(etat).redessins ?? [];
  const piece = preparerLaDecoupe((f) => cadastre[f], redessins, unite, parcelles);
  return piece === null ? null : { type: 'decouper_la_foret', unite, apres: redessins.length, ...piece };
};

// Deux voisines qui peuvent se réunir, la plus grande d'abord, et une forêt isolée du même propriétaire.
let [grande, petite, ailleurs]: number[] = [];
let aMoi: EtatPartie;
let reunie: EtatPartie;
beforeAll(() => {
  const neuve = avancerDe(partie.nouvellePartie(3), 30);
  const economie = neuve.modules.economie as EtatDeLEconomie;
  const joueur = partie.monde().rangsDesComptes.get('joueur')!;
  const riche = changer<EtatDeLEconomie>(neuve, 'economie', { fluxExterieurs: economie.fluxExterieurs + 10_000_000_000 - economie.soldes[joueur], soldes: economie.soldes.map((s, r) => (r === joueur ? 10_000_000_000 : s)) });
  const avec = (unites: number[]) => changer<EtatDesForets>(riche, 'forets', { acquises: Object.fromEntries(unites.map((u) => [u, 'joueur'])), achetees: Object.fromEntries(unites.map((u, k) => [u, { jour: 30, prix: 1_000_000 * (k + 1), erreur: 1 }])) });
  const { unites } = partie.monde();
  const nues = foret(neuve).unites;
  for (const [unite, { voisines, surfaceM2 }] of unites.entries()) {
    const voisine = voisines.find((v) => unites[v].surfaceM2 < surfaceM2 && cadastre[unite].length > 3 && nues[v].peuplement.traitement === 'regulier' && volume(nues[v]) > 0
      && partie.refus(avec([unite, v]), { type: 'reunir_des_forets', unite: v, avec: [unite] }) === null);
    if (voisine === undefined) continue;
    [grande, petite] = [unite, voisine];
    ailleurs = unites.findIndex((u, rang) => rang !== unite && rang !== voisine && !u.voisines.includes(unite) && !u.voisines.includes(voisine) && nues[rang].type === nues[unite].type);
    break;
  }
  aMoi = avec([grande, petite, ailleurs]);
  reunie = demander(aMoi, { type: 'reunir_des_forets', unite: petite, avec: [grande] });
}, 100_000);

describe('réunir deux forêts voisines (D-0384 P1)', () => {
  it('la plus grande garde son numéro ; surfaces, bois et prix payé s\'additionnent', () => {
    const [a, b, r] = [foret(aMoi).unites[grande], foret(aMoi).unites[petite], foret(reunie).unites[grande]];
    expect(foret(reunie).redessins).toEqual([{ type: 'reunir', unite: grande, avec: petite }]);
    expect(surface(reunie, grande)).toBe(surface(aMoi, grande) + surface(aMoi, petite));
    expect([surface(reunie, petite), partie.situationDuJoueur(reunie).miennes]).toEqual([0, [grande, ailleurs].sort((x, y) => x - y)]);
    expect(volume(r) / (volume(a) + volume(b))).toBeCloseTo(1, 4);
    expect(r.essences.reduce((s, e) => s + e.dixMilliemes, 0)).toBe(10_000);
    expect(forets(reunie).achetees[grande].prix).toBe(3_000_000);
    if (a.peuplement.traitement === 'irregulier' || b.peuplement.traitement === 'irregulier' || r.peuplement.traitement === 'irregulier') return;
    expect(r.peuplement.ageJours).toBe(Math.round((a.peuplement.ageJours * a.surfaceM2 + b.peuplement.ageJours * b.surfaceM2) / (a.surfaceM2 + b.surfaceM2)));
  });

  it('les anciens propriétaires ne perdent que leur surface du premier jour', () => {
    for (const unite of [grande, petite]) {
      const { id } = partie.monde().unites[unite].proprietaire;
      expect(proprietaire(reunie, id).surfaceHa).toBeCloseTo(proprietaire(aMoi, id).surfaceHa, 6);
    }
    expect(proprietaire(reunie, 'joueur').surfaceHa).toBeCloseTo(proprietaire(aMoi, 'joueur').surfaceHa, 6);
  });

  it('ses voisines la connaissent à la place de la petite', () => {
    const { unites, massifs } = mondeDe(reunie);
    expect(unites.some(({ voisines }) => voisines.includes(petite))).toBe(false);
    for (const voisine of unites[grande].voisines) expect(unites[voisine].voisines).toContain(grande);
    expect([...massifs.values()].flat()).not.toContain(petite);
  });

  it('refuse ce qui n\'est pas voisin, pas au joueur, pas du même contrat ou en vente', () => {
    const avecLaPetite: CommandeDeForet = { type: 'reunir_des_forets', unite: grande, avec: [petite] };
    expect(partie.refus(aMoi, { type: 'reunir_des_forets', unite: grande, avec: [ailleurs] })).toBe('forets_pas_voisines');
    expect(partie.refus(aMoi, { type: 'reunir_des_forets', unite: grande, avec: [mondeDe(aMoi).unites[grande].voisines.find((v) => v !== petite) ?? ailleurs + 1] })).toBe('pas_a_vous');
    expect(partie.refus(reunie, avecLaPetite)).toBe('pas_a_vous');
    expect(partie.refus(reunie, { type: 'vendre_la_foret', unite: petite, prixMinimum: 1 })).toBe('parcelle_inconnue');
    const assuree = demander(aMoi, { type: 'assurer_une_foret', unite: petite, garantie: COMPLETE });
    expect(partie.refus(assuree, avecLaPetite)).toBe('contrats_differents');
    expect(partie.refus(demander(aMoi, { type: 'vendre_la_foret', unite: petite, prixMinimum: 1_000_000_000 }), avecLaPetite)).toBe('foret_en_vente');
    const toutesAssurees = demander(assuree, { type: 'assurer_une_foret', unite: grande, garantie: COMPLETE });
    expect(forets(demander(toutesAssurees, avecLaPetite)).assurances).toEqual([{ ...forets(assuree).assurances[0], unite: grande }]);
  });

  it('un prêt gagé sur la petite suit la forêt réunie', () => {
    const pret = { signeLe: 1, nature: 'pret', montant: 1000, tauxAnnuel: 0.03, dureeAnnees: 5, mensualite: 20, restantDu: 1000, echeancesRestantes: 60, gage: { bien: 'foret', numero: petite } } as const;
    const suivie = demander(changer<EtatDesEmprunts>(aMoi, 'emprunts', { prets: [pret] }), { type: 'reunir_des_forets', unite: grande, avec: [petite] });
    expect((suivie.modules.emprunts as EtatDesEmprunts).prets[0].gage).toEqual({ bien: 'foret', numero: grande });
    expect(partie.vueDeLaParcelle(suivie, grande).redessin!.empechementDeDecouper).toBe('foret_gagee');
  });
});

describe('découper une forêt le long du cadastre (U-0167)', () => {
  // Une parcelle du bord, dont le départ laisse le reste d'un seul tenant.
  const uneParcelle = (etat: EtatPartie): CommandeDeForet =>
    parcellesDeLaForet((f) => cadastre[f], foret(etat).redessins ?? [], grande).map((pa) => decouper(etat, grande, [pa])).find((c) => c !== null)!;

  it('la part détachée est une nouvelle forêt, au même état à l\'hectare', () => {
    const avant = aMoi;
    const commande = uneParcelle(avant) as Extract<CommandeDeForet, { type: 'decouper_la_foret' }>;
    const apres = demander(avant, commande);
    const nouvelle = foret(avant).unites.length;
    const [origine, reste, detachee] = [foret(avant).unites[grande], foret(apres).unites[grande], foret(apres).unites[nouvelle]];
    expect([reste.surfaceM2 + detachee.surfaceM2, detachee.surfaceM2]).toEqual([origine.surfaceM2, commande.surfaceM2]);
    expect([detachee.peuplement, detachee.essences]).toEqual([origine.peuplement, origine.essences]);
    expect(forets(apres).achetees[grande].prix + forets(apres).achetees[nouvelle].prix).toBe(forets(avant).achetees[grande].prix);
    expect(partie.situationDuJoueur(apres).miennes).toContain(nouvelle);
    const { unites } = mondeDe(apres);
    expect(unites[nouvelle].voisines).toContain(grande);
    for (const voisine of unites[nouvelle].voisines) expect(unites[voisine].voisines).toContain(nouvelle);
    expect(partie.refus(apres, commande)).toBe('foret_redessinee_depuis');
  });

  it('refuse des parcelles d\'une autre forêt, toutes les parcelles, ou des morceaux épars', () => {
    const toutes = parcellesDeLaForet((f) => cadastre[f], [], grande);
    expect([decouper(aMoi, grande, toutes), decouper(aMoi, grande, []), decouper(aMoi, grande, [[ailleurs, 0]])]).toEqual([null, null, null]);
  });

  it('une forêt réunie se redécoupe comme avant', () => {
    const parcelles = parcellesDeLaForet((f) => cadastre[f], foret(reunie).redessins!, grande);
    expect(parcelles).toHaveLength(cadastre[grande].length + cadastre[petite].length);
    const separee = demander(reunie, decouper(reunie, grande, cadastre[petite].map((_, rang) => [petite, rang]))!);
    const nouvelle = foret(reunie).unites.length;
    expect([surface(separee, grande), surface(separee, nouvelle)]).toEqual([surface(aMoi, grande), surface(aMoi, petite)]);
    const entiere = demander(separee, { type: 'reunir_des_forets', unite: nouvelle, avec: [grande] });
    expect(surface(entiere, grande)).toBe(surface(reunie, grande));
  });
});

describe('la partie continue', () => {
  it('à l\'identique après une reprise, sans rien perdre, ventes comprises', () => {
    const decoupee = demander(reunie, decouper(reunie, grande, cadastre[petite].map((_, rang) => [petite, rang]))!);
    const nouvelle = foret(decoupee).unites.length - 1;
    const enVente = demander(decoupee, { type: 'vendre_la_foret', unite: nouvelle, prixMinimum: 100 }, { type: 'vendre_la_foret', unite: grande, prixMinimum: 100 });
    const continu = avancerDe(enVente, 400);
    // Repris d'une sauvegarde, par une partie qui n'a jamais vu l'autre monde.
    const repris = avancerDe(JSON.parse(JSON.stringify(avancerDe(enVente, 150))) as EtatPartie, 250, assembler());
    expect(repris).toEqual(continu);
    const { stockInitial, abattu, entre, enStock, consomme, sorti, perdu } = partie.bilanMatiere(continu);
    expect(stockInitial + abattu + entre).toBe(enStock + consomme + sorti + perdu);
    expect(forets(continu).ventes.filter((v) => v.vendeur === 'joueur').map((v) => v.surfaceM2)).not.toContain(0);
    const total = proprietesActuelles(mondeDe(continu), forets(continu)).proprietaires.reduce((s, pr) => s + pr.surfaceHa, 0);
    expect(total).toBeCloseTo(mondeDe(continu).unites.reduce((s, u) => s + u.surfaceM2, 0) / M2_PAR_HA, 3);
  }, 100_000);

  it('un nouveau départ repart du monde du premier jour', () => {
    partie.situationDuJoueur(reunie);
    expect(partie.nouvellePartie(3)).toEqual(assembler().nouvellePartie(3));
    expect(partie.monde().videes).toEqual([]);
  });
});
