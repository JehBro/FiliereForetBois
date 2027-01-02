// Le joueur a deux scieries (D-0329 P5) : il choisit laquelle reçoit chaque coupe, et les règle
// l'une après l'autre. Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { scierieDestinataire } from '../../../noyau/src/partie-assemblee/exploitants';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import type { EtatDesContrats } from '../../../noyau/src/partie-assemblee/ordres';
import type { EtatDesScieries } from '../../../noyau/src/partie-assemblee/sciage';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const ARRIVEE = 366;
const RICHE = 10_000_000_000;
const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, module: string, commande: object) =>
  avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const enCaisse = (etat: EtatPartie, montant: number): EtatPartie => {
  const economie = etat.modules.economie as { soldes: number[]; fluxExterieurs: number };
  const rang = partie.monde().rangsDesComptes.get('joueur')!;
  return { ...etat, modules: { ...etat.modules, economie: { ...economie, fluxExterieurs: economie.fluxExterieurs + montant - economie.soldes[rang], soldes: economie.soldes.map((x, r) => (r === rang ? montant : x)) } } };
};
function acheter(etat: EtatPartie, scierie: number, { scieurDeDepart = false, aCredit = false } = {}): EtatPartie {
  const { prixDemandeCentimes: prix, pretMaximumCentimes: montant } = partie.scieriesDuBassin(etat)[scierie].aVendre!;
  return demander(etat, 'scierie_du_joueur', { type: 'offrir_pour_une_scierie', scierie, prix, pret: aCredit ? { montant, dureeAnnees: 15 } : null, credit: false, scieurDeDepart });
}
// Une liste d'achats vide : seules les offres du joueur comptent.
const sansAchats = (etat: EtatPartie, scierie?: number) =>
  demander(etat, 'consignes', { type: 'regler_consigne', consigne: { code: 'C2', active: true, parametres: { lignes: [] } }, ...(scierie === undefined ? {} : { scierie }) });
const noms = (etat: EtatPartie) => partie.journalDuJoueur(etat).evenements.map((e) => e.nom);
const rangs = (etat: EtatPartie) => partie.mesScieries(etat).map((s) => s.rang);
const sesAchats = (etat: EtatPartie, pour: number) => (etat.modules.marche as EtatDuMarche).ventes.filter((v) => v.acheteur === 'joueur' && v.pour === pour).length;
function rienNeSePerd(etat: EtatPartie) {
  const b = partie.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  const a = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
}

let deux: EtatPartie;
let arrivee: EtatPartie;
beforeAll(() => {
  arrivee = enCaisse(avancer(partie.modules(), partie.nouvellePartie(2), [], ARRIVEE, P).etat, RICHE);
  deux = acheter(acheter(arrivee, 0), 1);
}, 120_000);

describe('en avoir deux', () => {
  it('elles se suivent dans l\'ordre d\'achat ; on ne rachète pas la sienne', () => {
    expect(rangs(deux)).toEqual([0, 1]);
    expect(partie.situationDuJoueur(deux).scieries).toEqual([0, 1]);
    expect(partie.finances(deux).scieries.map((s) => s.rang)).toEqual([0, 1]);
    expect(partie.refusDeScierie(deux, { type: 'offrir_pour_une_scierie', scierie: 1, prix: 1, pret: null, credit: false, scieurDeDepart: false })).toBe('deja_la_votre');
  });

  it('la trésorerie de départ d\'un scieur ne se touche qu\'une fois', () => {
    const premiere = acheter(arrivee, 0, { scieurDeDepart: true });
    const seconde = acheter(premiere, 1, { scieurDeDepart: true });
    const aides = partie.finances(seconde).mois.flatMap((m) => m.mouvements).filter((m) => m.poste === 'aide_au_depart').map((m) => m.montantCentimes);
    const deLaPremiere = partie.finances(premiere).mois.flatMap((m) => m.mouvements).filter((m) => m.poste === 'aide_au_depart').map((m) => m.montantCentimes);
    expect(deLaPremiere.length).toBe(1);
    expect(aides).toEqual(deLaPremiere);
  });

  it('sans rien régler, les deux achètent, scient et vendent ; aucun bois ni argent ne se perd', () => {
    const plusTard = attendre(deux, 150);
    for (const { mois } of partie.mesScieries(plusTard)) expect(mois.reduce((s, m) => s + m.scieM3, 0)).toBeGreaterThan(0);
    rienNeSePerd(plusTard);
  }, 60_000);
});

describe('choisir la scierie qui reçoit le bois', () => {
  const monde = partie.monde();

  it('avec deux scieries possibles, il faut dire laquelle ; le bois va à celle-là, même plus loin', () => {
    // Réglées avant l'achat, elles n'ont rien acheté d'elles-mêmes.
    const calme = acheter(acheter(sansAchats(arrivee), 0), 1);
    const lot = partie.vueDuMarche(calme).coupes.find((c) => c.essencePrincipale === 'pin_maritime' && c.empechement === null && c.prixDemandeCentimes !== null && c.versMesScieries.length === 2 && c.versMesScieries.every((s) => s.empechement === null))!;
    const [proche, loin] = lot.versMesScieries;
    expect(proche.distanceKm).toBeLessThanOrEqual(loin.distanceKm);
    const offre = { type: 'offrir_pour_une_coupe' as const, lot: lot.lot, prix: lot.prixDemandeCentimes! };
    expect(partie.refusDeCoupe(calme, { ...offre, scierie: null })).toBe('scierie_a_choisir');
    const achats = (e: EtatPartie) => [sesAchats(e, loin.scierie), sesAchats(e, proche.scierie)];
    const [auLoin, auPres] = achats(calme);
    let etat = demander(calme, 'offres_du_joueur', { ...offre, scierie: loin.scierie });
    expect(noms(etat)).toContain('bois_achete');
    expect(achats(etat)).toEqual([auLoin + 1, auPres]);
    // L'autre peut scier aussi : le bois de ses contrats, repris avec elle, lui arrive toujours.
    const scie = (rang: number) => partie.mesScieries(etat).find((s) => s.rang === rang)!.mois.reduce((s, m) => s + m.scieM3, 0);
    const { unite } = (etat.modules.marche as EtatDuMarche).ventes.find((v) => v.lot === lot.lot)!;
    const recuPar = (rang: number) => (etat.modules.stocks as EtatDesStocks).lots.filter((l) => l.unite === unite && l.emplacement.type === 'stock_entree' && l.emplacement.scierie === rang).length;
    for (let semaine = 0; semaine < 52 && recuPar(loin.scierie) === 0; semaine++) etat = attendre(etat, 7);
    expect(recuPar(loin.scierie)).toBeGreaterThan(0);
    expect(recuPar(proche.scierie)).toBe(0);
    etat = attendre(etat, 14);
    expect(scie(loin.scierie)).toBeGreaterThan(0);
    rienNeSePerd(etat);
  }, 60_000);

  it('quand la scierie choisie n\'est plus à lui, la plus proche des autres reprend le bois', () => {
    const { scieries } = monde;
    const siennes = [scieries[0], scieries[1]];
    const proche = siennes[0].distancesM[5] <= siennes[1].distancesM[5] ? siennes[0] : siennes[1];
    expect(scierieDestinataire(siennes, { unite: 5, pour: 1 }, monde)).toBe(scieries[1]);
    expect(scierieDestinataire(siennes, { unite: 5, pour: 3 }, monde)).toBe(proche);
    expect(scierieDestinataire(siennes, { unite: 5 }, monde)).toBe(proche);
    expect(scierieDestinataire([], { unite: 5 }, monde)).toBeNull();
  });

  it('sans scierie choisie, il va à la plus proche qui peut le scier (D-0341 P1)', () => {
    const [a, b] = monde.scieries;
    const deuxLignes = [{ ...a, ligne: 'grande_canter' as const }, { ...b, ligne: 'petite_ruban' as const }];
    const presDuCanter = monde.scieries[0].distancesM.findIndex((m, unite) => m < monde.scieries[1].distancesM[unite]);
    const vers = (essence: string, diametreCm?: number) => scierieDestinataire(deuxLignes, { unite: presDuCanter, essence, ...(diametreCm === undefined ? {} : { diametreCm }) }, monde)!.rang;
    const { minCm, maxCm } = monde.bornesDeSciage('grande_canter', 'pin_maritime');
    const tropGros = [...monde.diametresCm].find((d) => monde.finBoutDesBilles('pin_maritime', d) > maxCm);
    const juste = monde.diametresCm.find((d) => monde.finBoutDesBilles('pin_maritime', d) >= minCm)!;
    expect(vers('pin_maritime', juste)).toBe(0);
    if (tropGros !== undefined) expect(vers('pin_maritime', tropGros)).toBe(1);
    // La grande ligne ne scie pas de feuillus.
    expect(vers('chene_pedoncule', juste)).toBe(1);
  });
});

describe('les régler l\'une après l\'autre', () => {
  it('une liste d\'achats vide n\'arrête que la scierie réglée', () => {
    const reglee = attendre(sansAchats(deux, 0), 120);
    expect(sesAchats(reglee, 0)).toBe(sesAchats(deux, 0));
    expect(sesAchats(reglee, 1)).toBeGreaterThan(sesAchats(deux, 1));
  }, 60_000);
});

describe('envoyer des grumes d\'un parc à l\'autre (D-0341 P2)', () => {
  const auParc = (etat: EtatPartie, rang: number) => (etat.modules.stocks as EtatDesStocks).lots.filter((l) => l.proprietaire === 'joueur' && l.emplacement.type === 'stock_entree' && l.emplacement.scierie === rang);

  it('elles prennent un camion, payé, et changent de parc ; annuler les garde', () => {
    let etat = deux;
    while (auParc(etat, 0).length === 0) etat = attendre(etat, 7);
    const { essence, classe } = partie.mesScieries(etat).find((s) => s.rang === 0)!.parc.tris[0];
    const commande = { type: 'transferer_des_grumes' as const, de: 0, vers: 1, essence, classe };
    expect(partie.refusDeTransfert(etat, commande)).toBeNull();
    expect(partie.refusDeTransfert(etat, { ...commande, vers: 2 })).toBe('scierie_inconnue');
    expect(partie.refusDeTransfert(etat, { ...commande, essence: 'aucune' })).toBe('rien_a_transferer');

    const concernes = auParc(etat, 0).filter((l) => l.essence === essence).map((l) => l.id);
    const partis = demander(etat, 'stocks', commande);
    const marques = auParc(partis, 0).filter((l) => l.transfertVers === 1);
    const arrives = auParc(partis, 1).filter((l) => concernes.includes(l.id));
    expect(marques.length + arrives.length).toBeGreaterThan(0);
    const annule = demander(partis, 'stocks', { ...commande, vers: 0 });
    expect(auParc(annule, 0).some((l) => l.transfertVers !== undefined && l.essence === essence && concernes.includes(l.id) && marques.some((m) => m.id === l.id))).toBe(false);

    // Un parc plein les fait attendre : il en arrive au moins une partie.
    const arrive = (e: EtatPartie) => auParc(e, 1).some((l) => concernes.includes(l.id));
    let plusTard = partis;
    for (let jour = 0; jour < 21 && !arrive(plusTard); jour++) plusTard = attendre(plusTard, 1);
    expect(arrive(plusTard)).toBe(true);
    rienNeSePerd(plusTard);
  }, 60_000);
});

describe('le carnet de commandes (D-0338, U-0140)', () => {
  const carnet = (etat: EtatPartie, rang = 0) => partie.mesScieries(etat).find((s) => s.rang === rang)!.carnet;
  const repondre = (commande: number, accepter = true) => ({ type: 'repondre_a_une_commande' as const, scierie: 0, commande, accepter });
  let proposees: EtatPartie;
  beforeAll(() => {
    proposees = deux;
    while (carnet(proposees).propositions.length === 0) proposees = attendre(proposees, 1);
  }, 60_000);

  it('des clients commandent, chaque semaine, ce que la scierie scie déjà', () => {
    const [premiere] = carnet(proposees).propositions;
    const production = (proposees.modules.scierie as EtatDesScieries).carnets[0].semainePassee;
    expect(production.map((t) => t.essence)).toContain(premiere.essence);
    expect(premiere.volumeM3).toBe(30);
    expect(premiere.prixM3Centimes).toBeGreaterThan(0);
    expect(partie.refusDeReponse(proposees, repondre(premiere.id))).toBeNull();
    expect(partie.refusDeReponse(proposees, repondre(999))).toBe('commande_inconnue');
    expect(carnet(demander(proposees, 'scierie', repondre(premiere.id, false))).propositions.map((c) => c.id)).not.toContain(premiere.id);
  });

  it('une commande acceptée reçoit les sciages du jour, part complète, et se paie au prix promis', () => {
    // Toutes ne se tiennent pas : le bois peut manquer dans une essence.
    const tenue = (depart: EtatPartie, commande: { id: number; prixM3Centimes: number; volumeM3: number }): EtatPartie | null => {
      const attendu = Math.round(commande.volumeM3 * commande.prixM3Centimes);
      let etat = demander(depart, 'scierie', repondre(commande.id));
      for (let jour = 0; jour < 28; jour++) {
        if ((etat.modules.contrats as EtatDesContrats).echeances.some((x) => x.vers === 'joueur' && x.montant === attendu)) return etat;
        etat = attendre(etat, 1);
      }
      return null;
    };
    let semaine = proposees;
    let trouvee: EtatPartie | null = null;
    for (let n = 0; n < 20 && trouvee === null; n++) {
      trouvee = carnet(semaine).propositions.map((c) => tenue(semaine, c)).find((e) => e !== null) ?? null;
      semaine = attendre(semaine, 7);
    }
    expect(trouvee).not.toBeNull();
    const etat = trouvee!;
    expect(carnet(etat).acceptees).toEqual([]);
    expect(noms(etat)).not.toContain('commande_en_retard');
    rienNeSePerd(etat);
  }, 60_000);

  it('en retard, elle coûte un dixième de ce qui manque et réduit les propositions pendant six mois', () => {
    const { id, prixM3Centimes, volumeM3 } = carnet(proposees).propositions[0];
    const acceptee = demander(proposees, 'scierie', repondre(id));
    // Bien trop grosse pour la ligne.
    const scierie = acceptee.modules.scierie as EtatDesScieries;
    const enorme = scierie.carnets[0].acceptees.map((c) => ({ ...c, volumeM3: 100 * volumeM3 }));
    const debordee: EtatPartie = { ...acceptee, modules: { ...acceptee.modules, scierie: { ...scierie, carnets: { ...scierie.carnets, 0: { ...scierie.carnets[0], acceptees: enorme } } } } };
    expect(carnet(debordee).acceptees[0].retardPossible).toBe(true);
    // La veille de la livraison promise, puis le lendemain.
    let etat = debordee;
    let pretM3 = 0;
    for (let jour = 0; jour < 35 && carnet(etat).acceptees.length > 0; jour++) {
      pretM3 = carnet(etat).acceptees[0].pretM3;
      etat = attendre(etat, 1);
    }
    const penalite = partie.journalDuJoueur(etat).evenements.find((e) => e.nom === 'commande_en_retard')!.montant!;
    const toutManque = 100 * volumeM3 * prixM3Centimes * 0.1;
    expect(Math.abs(penalite - (toutManque - pretM3 * prixM3Centimes * 0.1))).toBeLessThan(0.02 * toutManque);
    expect(carnet(etat)).toMatchObject({ acceptees: [], retardsRecents: 1 });
    expect(carnet(attendre(etat, 200)).retardsRecents).toBe(0);
    rienNeSePerd(etat);
  }, 60_000);

  it('un négociant fournit ce qui manque, au prix du marché plus sa marge (U-0146)', () => {
    const { id } = carnet(proposees).propositions[0];
    const acheter = { type: 'acheter_des_sciages' as const, scierie: 0, commande: id };
    expect(partie.refusDeReponse(proposees, acheter)).toBe('commande_inconnue');
    const acceptee = demander(proposees, 'scierie', repondre(id));
    const [commande] = carnet(acceptee).acceptees;
    // La commande se paie au prix du marché, sans prime ; le négociant demande un dixième de plus.
    const manque = commande.volumeM3 - commande.pretM3;
    expect(commande.achatCentimes! / (manque * commande.prixM3Centimes * 1.1)).toBeCloseTo(1, 1);
    expect(partie.refusDeReponse(enCaisse(acceptee, 0), acheter)).toBe('tresorerie_insuffisante');
    expect(partie.refusDeReponse(acceptee, acheter)).toBeNull();

    const achetee = demander(acceptee, 'scierie', acheter);
    expect(noms(achetee)).toContain('sciages_achetes');
    expect((achetee.modules.contrats as EtatDesContrats).echeances).toContainEqual(expect.objectContaining({ de: 'joueur', montant: commande.achatCentimes, motif: { poste: 'achat_de_sciages' } }));
    // Complète, elle part à la prochaine journée de la scierie, et se paie entière.
    const livree = attendre(achetee, 3);
    expect(carnet(livree).acceptees).toEqual([]);
    expect(noms(livree)).not.toContain('commande_en_retard');
    rienNeSePerd(livree);
  }, 60_000);

  describe('le stock de sciages (D-0344, D-0354)', () => {
    const regler = (etat: EtatPartie, accepterCeQuiTient: boolean, garderEnStock: boolean) => demander(etat, 'scierie', { type: 'regler_le_carnet', scierie: 0, accepterCeQuiTient, garderEnStock, secherALAir: false });

    it('sans réglage, rien n\'attend ; gardés, les sciages s\'accumulent sans dépasser la place', () => {
      expect(carnet(attendre(proposees, 14))).toMatchObject({ stock: [], reglages: { accepterCeQuiTient: false, garderEnStock: false, secherALAir: false } });
      const garde = attendre(regler(proposees, false, true), 14);
      expect(carnet(garde).enStockM3).toBeGreaterThan(0);
      const plein = attendre(garde, 120);
      expect(carnet(plein).enStockM3).toBeLessThanOrEqual(carnet(plein).capaciteM3 + 1e-6);
      rienNeSePerd(plein);
    }, 60_000);

    it('le stock que le joueur ne garde plus part au comptant', () => {
      const garde = attendre(regler(proposees, false, true), 14);
      expect(carnet(attendre(regler(garde, false, false), 1)).stock).toEqual([]);
    }, 60_000);

    it('la consigne prend seule les commandes que la scierie peut tenir', () => {
      // Une commande déjà couverte par le stock est prise et livrée le même jour : elle se voit au stock.
      const sansConsigne = attendre(regler(proposees, false, true), 45);
      const avecConsigne = attendre(regler(proposees, true, true), 45);
      expect(carnet(avecConsigne).enStockM3).toBeLessThan(carnet(sansConsigne).enStockM3);
      rienNeSePerd(avecConsigne);
    }, 60_000);
  });
});

describe('la saisie', () => {
  it('la première achetée part la première, et ne revient pas au joueur', () => {
    let etat = enCaisse(acheter(acheter(arrivee, 1, { aCredit: true }), 0), -20_000_000);
    for (let jour = 0; jour < 60 && !noms(etat).includes('scierie_saisie'); jour++) etat = attendre(etat, 1);
    const [premiere, seconde] = partie.mesScieries(etat);
    expect(premiere.saisieVendueLe).not.toBeNull();
    expect(seconde.saisieVendueLe).toBeNull();
    const vendue = attendre(etat, 28);
    expect(rangs(vendue)).toEqual([0]);
    const b = partie.bilanMatiere(vendue);
    expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  }, 60_000);
});
