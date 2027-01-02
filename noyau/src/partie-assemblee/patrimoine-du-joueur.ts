// Ce que possède et doit le joueur (D-0026, D-0063, D-0308 P7, D-0309), et ce que la banque
// accepte de lui prêter (D-0064, D-0256).

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { creancesDeVentes, scoreCarboneS1, valeurDUneForet, valeurDuBoisCoupeInvendu } from '../economie/patrimoine';
import { laBanque } from '../economie/preteurs';
import { volumeSurPied } from '../foret/croissance';
import { versM3, versM3ParHa } from '../foret/grandeurs';
import type { EtatDeLaForet, UniteForestiere } from '../foret/module-croissance';
import { lireNombre, type Parametres } from '../parametres';
import type { LireModule } from './commandes-de-foret';
import { mentionTransmise } from '../marche/certification';
import { entrepriseCertifiee } from './chaine-de-controle';
import { creerCarnetDeCommandes } from './carnet-de-commandes';
import { creerMarcheDesSciages } from './marche-des-sciages';
import type { EtatDesEmprunts } from './emprunts';
import { uniteExpertisee } from './expertises';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde } from './monde';
import { camionsDuJoueur } from './flotte-du-joueur';
import { creerMateriel, equipesDuJoueur } from './materiel-du-joueur';
import { rangDuCompte, type EtatDeLEconomie, type EtatDesContrats, type Poste } from './ordres';
import type { EtatDesForets } from './proprietes';
import type { EtatDeLExploitation } from './chantiers';
import { creerReglesDuDepot, depotsDuJoueur, renforcementsDuJoueur } from './depot-du-joueur';
import { prixAuBordM3 } from './coupes';
import { scierieActuelle, estSaisie, scieriesDuJoueur } from './exploitants';
import type { EtatDesStocks, LotDeBois } from './stocks-et-transport';
import { creerValeurDuBoisAuParc } from './valeur-du-bois-au-parc';
import type { EtatDesScieries } from './sciage';
import type { QualiteSciable } from './valeurs';
import { creerVentesAuBordDeLaRoute } from './ventes-au-bord-de-la-route';
import { creerValeurDesScieries } from './valeur-des-scieries';
import { creerValeurDesForets } from './valeur-des-forets';

const M2_PAR_HA = 10_000; // constante : unité de surface

const VENTES: Poste[] = ['vente_de_bois', 'commission_de_gestion', 'vente_de_sciages', 'vente_de_connexes'];

export const detteTotale = ({ prets, impayeCentimes }: EtatDesEmprunts): Centimes => prets.reduce((s, pret) => s + pret.restantDu, impayeCentimes);

export function creerPatrimoineDuJoueur(monde: () => Monde, p: Parametres) {
  const valeurs = creerValeurDesForets(monde, p);
  const plafondEmprunt = tauxEnDixMilliemes(laBanque(p).plafond_part_actifs);
  const scieries = creerValeurDesScieries(p);
  const materiel = creerMateriel(p);
  const depots = creerReglesDuDepot(p);
  const auParc = creerValeurDuBoisAuParc(monde, p);
  const auBordDeLaRoute = creerVentesAuBordDeLaRoute(monde, p);
  const sciagesVendus = creerMarcheDesSciages(monde, p);
  const co2ParM3 = lireNombre(p, 'co2_par_m3_sur_pied');

  // Dans l'ordre d'achat.
  function foretsDuJoueur({ acquises, achetees }: EtatDesForets): number[] {
    const rangs = Object.keys(acquises).filter((unite) => acquises[unite] === monde().joueur).map(Number);
    return rangs.sort((a, b) => achetees[a].jour - achetees[b].jour || a - b);
  }

  // La forêt telle que le joueur la connaît : sa dernière expertise, sinon ce qu'il en a jugé à
  // l'œil le jour de l'achat. Jamais le bois vrai (D-0302).
  function connueDuJoueur(lire: LireModule, rang: number): UniteForestiere {
    const forets = lire<EtatDesForets>('forets');
    const unite = lire<EtatDeLaForet>('croissance').unites[rang];
    const expertisee = uniteExpertisee(unite, forets, rang);
    if (expertisee !== null) return expertisee;
    const { erreur } = forets.achetees[rang];
    const { peuplement } = unite;
    return { ...unite, peuplement: { ...peuplement, volumeParClasse: peuplement.volumeParClasse.map((v) => Math.round(v * erreur)) } };
  }

  // D-0063 ; sans vente comparable, D-0308 P7 : sa propre estimation.
  function valeurDeMarche(lire: LireModule, rang: number, jour: number): Centimes {
    const categorie = valeurs.categorie(lire<EtatDeLaForet>('croissance').unites[rang], rang);
    const moyenne = valeurs.moyenneDesVentes(rang, categorie, lire<EtatDesForets>('forets').ventes, jour);
    if (moyenne !== null) return moyenne;
    return valeurDUneForet(null, valeurs.valeurDeLaForet(connueDuJoueur(lire, rang), rang, lire<EtatDuMarche>('marche').indices, 'joueur'));
  }

  const valeurDesForets = (lire: LireModule, rangs: number[], jour: number) => rangs.reduce((s, rang) => s + valeurDeMarche(lire, rang, jour), 0);

  // Les sciages au parc : ceux d'une commande ferme à son prix, les autres au comptant (D-0338, D-0344).
  function sciagesEnAttente(lire: LireModule): Centimes {
    const { carnets, sciages } = lire<EtatDesScieries>('scierie');
    const siens = Object.values(carnets);
    if (siens.length === 0) return 0;
    const regles = creerCarnetDeCommandes(monde, p, ({ essence, qualite, certifie }) => sciagesVendus.debouche(monde().essences[essence].scie!, qualite, certifie, sciages).prixDeVenteM3);
    return siens.reduce((s, carnet) => carnet.acceptees.reduce((t, c) => t + Math.round(c.pretM3 * c.prixM3), s + regles.valeurDuStock(carnet)), 0);
  }

  function creances(lire: LireModule): Centimes {
    const { echeances } = lire<EtatDesContrats>('contrats');
    const ventes = echeances.filter((e) => e.vers === monde().joueur && VENTES.includes(e.motif!.poste));
    return creancesDeVentes(ventes.map(({ montant }) => ({ montant, signee: true, payee: false }))) + sciagesEnAttente(lire);
  }

  const valeurDesScieries = (lire: LireModule, jour: number): Centimes => scieriesDuJoueur(lire, monde()).reduce((s, scierie) => s + scieries.comptable(scierie, jour, lire), 0);

  // Machines et camions.
  const valeurDuMateriel = (lire: LireModule, jour: number): Centimes => camionsDuJoueur(lire).reduce((s, c) => s + materiel.comptable(c, jour), materiel.valeurComptable(equipesDuJoueur(lire), jour));

  // D-0333 P1 : le terrain au prix payé, l'équipement moins son usure.
  const equipementsDesDepots = (lire: LireModule, jour: number): Centimes => depotsDuJoueur(lire).reduce((s, d) => s + depots.equipementComptable(d, jour), 0);
  const aidesACompter = (lire: LireModule, jour: number): Centimes => depotsDuJoueur(lire).reduce((s, d) => s + depots.aideACompter(d, jour), 0);
  const valeurDesDepots = (lire: LireModule, jour: number): Centimes => equipementsDesDepots(lire, jour) + depotsDuJoueur(lire).reduce((s, d) => s + d.foncier, 0);
  const valeurDesRenforcements = (lire: LireModule, jour: number): Centimes => renforcementsDuJoueur(lire).reduce((s, r) => s + depots.renforcementComptable(r, jour), 0);

  // Une scierie saisie ne garantit plus rien.
  const gageDesScieries = (lire: LireModule, jour: number): Centimes =>
    scieriesDuJoueur(lire, monde()).filter((s) => !estSaisie(lire, s.id)).reduce((s, scierie) => s + scieries.comptable(scierie, jour, lire), 0);

  // Ce que rapporterait un lot coupé : une fois scié s'il est à son parc, sinon vendu au bord de la route.
  function valeurDeVente(lot: LotDeBois, lire: LireModule): Centimes {
    const { emplacement, essence, qualite, volume } = lot;
    if (emplacement.type !== 'stock_entree') return auBordDeLaRoute.prixDuJour(lot, lire);
    return Math.round(versM3(volume) * auParc.valeurAuParcM3(essence, qualite as QualiteSciable, scierieActuelle(lire, monde(), emplacement.scierie), mentionTransmise(lot.certifie === true, entrepriseCertifiee(lire)), lire));
  }

  // Au prix qu'il lui a coûté, au parc, au bord des routes et sur les chantiers à venir. Un bois déjà
  // coupé ne compte pas pour plus que ce qu'il peut rapporter (D-0337 P6).
  function valeurDuBoisAchete(lire: LireModule): Centimes {
    const { joueur, essences } = monde();
    const siens = lire<EtatDesStocks>('stocks').lots.filter((l) => l.proprietaire === joueur);
    const stock = siens.reduce((s, l) => s + valeurDuBoisCoupeInvendu(Math.round(versM3(l.volume) * (l.coutM3 ?? 0)), valeurDeVente(l, lire)), 0);
    const surPied = lire<EtatDeLExploitation>('exploitation').bois.filter((b) => b.acheteur === joueur).flatMap((b) =>
      b.composants.map((c) => versM3(c.volume) * (c.usage === 'sciage' ? b.prixDuBoisM3! : prixAuBordM3(c, monde()) - b.coutM3)));
    return Math.round(surPied.reduce((s, v) => s + v, stock));
  }

  // Ce qu'il doit encore à ceux qui lui ont vendu ce bois.
  const boisAPayer = (lire: LireModule): Centimes =>
    lire<EtatDesContrats>('contrats').echeances.reduce((s, e) => (e.de === monde().joueur && e.motif?.poste === 'achat_de_bois' ? s + e.montant : s), 0);

  return {
    foretsDuJoueur,
    valeurDesScieries,
    valeurDuMateriel,
    equipementsDesDepots,
    aidesACompter,
    valeurDesDepots,
    valeurDesRenforcements,
    valeurDuBoisAchete,
    boisAPayer,
    valeurDeMarche,
    creances,
    sciagesEnAttente,

    valeurNette(lire: LireModule, jour: number): Centimes {
      const solde = lire<EtatDeLEconomie>('economie').soldes[rangDuCompte(monde(), monde().joueur)];
      const siennes = foretsDuJoueur(lire<EtatDesForets>('forets'));
      return solde + valeurDesForets(lire, siennes, jour) + creances(lire) + valeurDesScieries(lire, jour) + valeurDuMateriel(lire, jour) + valeurDesDepots(lire, jour) + valeurDesRenforcements(lire, jour) + valeurDuBoisAchete(lire) - boisAPayer(lire) - detteTotale(lire<EtatDesEmprunts>('emprunts'));
    },

    // Ce que la banque prêterait encore. Une forêt achetée avec le prêt demandé compte dans le
    // gage (D-0256) ; une forêt saisie n'y compte plus.
    capaciteDEmprunt(lire: LireModule, jour: number, prixDeLAchat: Centimes = 0): Centimes {
      const forets = lire<EtatDesForets>('forets');
      const { joueur } = monde();
      const libres = foretsDuJoueur(forets).filter((rang) => !forets.saisies.includes(rang));
      const plafond = appliquerTaux(valeurDesForets(lire, libres, jour) + gageDesScieries(lire, jour) + valeurDuMateriel(lire, jour) + valeurDesDepots(lire, jour) + prixDeLAchat, plafondEmprunt);
      // Un prêt promis pour un autre achat, au-delà de ce que cet achat garantit lui-même.
      const dejaPromis = forets.promesses
        .filter((v) => v.acheteur === joueur && v.pret !== null)
        .reduce((s, v) => s + Math.max(0, v.pret!.montant - appliquerTaux(v.prix, plafondEmprunt)), 0);
      return Math.max(0, plafond - detteTotale(lire<EtatDesEmprunts>('emprunts')) - dejaPromis);
    },

    // D-0309 P11, en tonnes de CO2.
    scoreCarbone(lire: LireModule): number {
      const volumes = foretsDuJoueur(lire<EtatDesForets>('forets')).map((rang) => (versM3ParHa(volumeSurPied(connueDuJoueur(lire, rang).peuplement)) * monde().unites[rang].surfaceM2) / M2_PAR_HA);
      return Math.round(scoreCarboneS1(volumes.reduce((s, v) => s + v, 0), co2ParM3));
    },
  };
}
