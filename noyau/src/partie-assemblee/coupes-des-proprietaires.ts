// Quand un propriétaire coupe, et comment il met son bois en vente.
//
// D-0184 (I-0061 §8) : A1 et A2 décident, puis l'unité est tirée au sort ; A3, A4 et les
// forêts publiques suivent un plan. D-0289 P5 : les taux du fichier donnent l'écart entre
// propriétaires ; le niveau est calé sur la récolte de référence du bassin.

import { depuisEuros } from '../argent/argent';
import { volumeAuCableMisEnVente } from '../bots/chantiers-etf';
import { coupeDeLUniteReportee, partDesNouvellesCoupesReportee, probabiliteMensuelleDeBase } from '../bots/coupes';
import { creerDebouchesExterieurs } from '../bots/debouches-exterieurs';
import { chablisAVendre } from '../foret/chablis';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import type { EtatDeLaForet } from '../foret/module-croissance';
import { offreDeCoupesApresPrix } from '../marche/prix-des-produits';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { composer, composerLesChablis, COUPE_DES_CHABLIS, coupePossible, volumeDeLaCoupePossible, volumeTotal } from './coupes';
import type { EtatDuMarche, LotSurPied, UniteRetiree } from './marche-du-bois';
import { estConfiee } from './gestion-pour-autrui';
import { capaciteAnnuelleM3, type Monde } from './monde';
import { creerMiseEnVente } from './mise-en-vente';
import { uniformePour } from './ordres';
import { proprietesActuelles, type EtatDesForets } from './proprietes';
import type { Proprietaire } from './unites-du-monde';

const MOIS_PAR_AN = 12; // constante : calendrier
const TOUTE_LA_SURFACE = 10_000; // constante : parts d'essence en dix-millièmes

// D'un mois à l'autre.
export interface SuiviDesCoupes {
  vendueAuCable: Volume;
  // Unités dont la coupe attend que les lots précédents partent (D-0337 P5, D-0343 P3).
  coupesReportees: number[];
}

export function creerCoupesDesProprietaires(monde: () => Monde, p: Parametres) {
  const prixDeDepart = lireTable(p, 'prix_reference_sur_pied');
  const elasticite = lireNombre(p, 'elasticite_offre_coupes');
  const { partVenteFaconnee } = creerDebouchesExterieurs(p);
  const partsFaconnees = { publique: valeurDeLaTable(lireTable(p, 'part_vente_faconnee'), 'publique', 'part_vente_faconnee') };

  // D-0301 P5 : ce qui est trop escarpé n'est jamais mis en vente ; D-0300 P3 : au câble,
  // rien ne se vend sans équipe.
  const equipesAuCable = () => monde().equipes.filter((e) => e.chaine === 'cable').length;
  const mettreEnVente = creerMiseEnVente(monde, p);
  const vendable = (rang: number) => {
    const { exploitable, terrain } = monde().unites[rang];
    return exploitable && (terrain !== 'cable' || equipesAuCable() > 0);
  };

  const decideLuiMeme = ({ archetype }: Proprietaire) => archetype === 'A1' || archetype === 'A2';

  // Chance de base, chaque mois, qu'il coupe : pour toute la forêt s'il décide lui-même,
  // pour chaque unité s'il suit un plan.
  function chanceDuMois(proprietaire: Proprietaire): number {
    const { archetype } = proprietaire;
    return decideLuiMeme(proprietaire)
      ? probabiliteMensuelleDeBase(valeurDeLaTable(lireTable(p, 'taux_5_ans'), archetype, 'taux_5_ans'))
      : probabiliteMensuelleDeBase(valeurDeLaTable(monde().valeurs.rythmeCoupeUnites, archetype, 'rythme_coupe_unites_5_ans'));
  }

  const proprietes = (contexte: ContexteDePas) => proprietesActuelles(monde(), contexte.lire<EtatDesForets>('forets'));
  const bots = (contexte: ContexteDePas) => proprietes(contexte).proprietaires.filter((pr) => pr.archetype !== 'joueur');

  // Multiplicateur des chances de base, recalculé chaque année : l'offre attendue vaut
  // alors la récolte de référence et sa marge.
  function rythmeDeLAnnee(contexte: ContexteDePas): number {
    const { unites } = contexte.lire<EtatDeLaForet>('croissance');
    let offreAttendueM3 = 0;
    for (const proprietaire of bots(contexte)) {
      const rangs = proprietaire.unites.filter(vendable);
      if (rangs.length === 0) continue;
      const chanceParUnite = chanceDuMois(proprietaire) / (decideLuiMeme(proprietaire) ? rangs.length : 1);
      for (const rang of rangs) {
        offreAttendueM3 += versM3(volumeDeLaCoupePossible(unites[rang], monde(), p)) * chanceParUnite * MOIS_PAR_AN;
      }
    }
    if (offreAttendueM3 === 0) return 1;
    return (monde().recolteDeReferenceM3 * (1 + lireNombre(p, 'marge_offre_coupes'))) / offreAttendueM3;
  }

  // D-0313 P4 : plus l'essence est chère par rapport au départ, plus on la met en vente. Le
  // rythme de l'année n'en tient pas compte : c'est lui qui fixe la récolte aux prix de départ.
  function attraitDuPrix(rang: number, contexte: ContexteDePas): number {
    const { indices } = contexte.lire<EtatDuMarche>('marche');
    return contexte.lire<EtatDeLaForet>('croissance').unites[rang].essences.reduce((total, { essence, dixMilliemes }) => {
      const produit = monde().essences[essence].scie?.prixSurPied;
      const part = dixMilliemes / TOUTE_LA_SURFACE;
      return total + (produit === undefined ? part : offreDeCoupesApresPrix(part, indices[produit], depuisEuros(prixDeDepart[produit]), elasticite));
    }, 0);
  }

  function unitesACouper(proprietaire: Proprietaire, rythme: number, contexte: ContexteDePas): number[] {
    const { id } = proprietaire;
    const unites = proprietaire.unites.filter(vendable);
    if (unites.length === 0) return [];
    const chance = chanceDuMois(proprietaire) * rythme;
    if (decideLuiMeme(proprietaire)) {
      const unite = unites[contexte.tirerEntierPourObjet(`unite:${id}`, 0, unites.length - 1)];
      return uniformePour(contexte, `coupe:${id}`) < chance * attraitDuPrix(unite, contexte) ? [unite] : [];
    }
    return unites.filter((u) => uniformePour(contexte, `coupe:${id}:${u}`) < chance * attraitDuPrix(u, contexte));
  }

  // partRestante : pour une coupe dont une partie des lots a déjà été vendue.
  function vendre(rang: number, partRestante: number, contexte: ContexteDePas): void {
    const unite = contexte.lire<EtatDeLaForet>('croissance').unites[rang];
    const coupe = chablisAVendre(unite).length > 0 ? COUPE_DES_CHABLIS : coupePossible(unite, monde(), p);
    if (coupe === null) return;
    const { id, archetype } = proprietes(contexte).de(rang);
    // Le joueur vend lui-même ses coupes, et celles des forêts qu'il gère ; la suite d'un lot retiré avant s'arrête là.
    if (archetype === 'joueur' || estConfiee(contexte.lire<EtatDesForets>('forets'), id)) return;
    const enSeance = uniformePour(contexte, `canal:${rang}`) < monde().ventes.partVendueEnSeance(archetype);
    const partFaconnee = partVenteFaconnee(archetype === 'publique' ? 'publique' : 'prive', partsFaconnees);
    mettreEnVente({ unite: rang, vendeur: id, coupe, partRestante, enSeance, partFaconnee }, contexte);
  }

  // Chaque premier du mois : les lots retirés dont le délai est passé reviennent, puis
  // chacun décide de ses nouvelles coupes.
  // Rend la suite : ce qui a été mis en vente au câble depuis le début de l'année, et les coupes reportées.
  function deciderLesCoupes(rythme: number, { vendueAuCable, coupesReportees }: SuiviDesCoupes, contexte: ContexteDePas): SuiviDesCoupes {
    let auCable = vendueAuCable;
    const { unites } = contexte.lire<EtatDeLaForet>('croissance');
    const resteDuCable = (): Volume => depuisM3(volumeAuCableMisEnVente(Infinity, capaciteAnnuelleM3('cable', p), equipesAuCable())) - auCable;
    const { lots, retires } = contexte.lire<EtatDuMarche>('marche');
    for (const { unite, partDeLaCoupe, retourLe } of retires) if (retourLe <= contexte.jourDeJeu) vendre(unite, partDeLaCoupe, contexte);
    // Une forêt à vendre se garde en l'état jusqu'à la signature.
    const { annonces, promesses } = contexte.lire<EtatDesForets>('forets');
    const occupees = new Set([...lots, ...retires, ...annonces, ...promesses].map((l) => l.unite));
    const invendus = lotsInvendus(contexte);
    const reportees = new Set<number>();
    const vendreSiPossible = (rang: number, boisMenace: boolean, volumeDeLaCoupe: () => Volume) => {
      const proprietaire = proprietes(contexte).de(rang);
      if (proprietaire.archetype === 'joueur' || estConfiee(contexte.lire<EtatDesForets>('forets'), proprietaire.id)) return;
      const petit = decideLuiMeme(proprietaire);
      // Une grande forêt n'attend que là où un lot est resté ; son plan y reviendra.
      if (occupees.has(rang) || (!petit && coupeDeLUniteReportee(invendus.unites.has(rang), boisMenace))) return;
      if (petit && uniformePour(contexte, `report:${rang}`) < partDesNouvellesCoupesReportee(invendus.part(proprietaire.id), boisMenace)) {
        reportees.add(rang);
        return;
      }
      if (monde().unites[rang].terrain === 'cable') {
        const volume = volumeDeLaCoupe();
        if (volume > resteDuCable()) return;
        auCable += volume;
      }
      occupees.add(rang);
      vendre(rang, 1, contexte);
    };
    // Un bois menacé presse son propriétaire (I-0061 B1) : il n'attend ni son plan ni un bon prix.
    unites.forEach((unite, rang) => {
      if (chablisAVendre(unite).length > 0 && vendable(rang)) vendreSiPossible(rang, true, () => volumeTotal(composerLesChablis(unite, monde())));
    });
    const couper = (rang: number) => vendreSiPossible(rang, false, () => volumeDeLaCoupePossible(unites[rang], monde(), p));
    // Celles qui attendaient passent avant les nouvelles.
    coupesReportees.forEach(couper);
    for (const proprietaire of bots(contexte)) unitesACouper(proprietaire, rythme, contexte).forEach(couper);
    return { vendueAuCable: auCable, coupesReportees: [...reportees] };
  }

  // Un lot est invendu quand il a été présenté sans trouver d'acheteur, retiré de la vente ou non. La
  // part se compte sur tous les lots récents du propriétaire, vendus compris.
  function lotsInvendus(contexte: ContexteDePas): { unites: Set<number>; part(proprietaire: string): number } {
    const { lots, retires, ventes } = contexte.lire<EtatDuMarche>('marche');
    const presentes = lots.filter((l) => l.seancesPassees > 0 && l.revente === undefined);
    const restants = [...presentes.map((l) => l.vendeur), ...retires.map((r) => proprietes(contexte).de(r.unite).id)];
    const compter = (vendeurs: string[]) => vendeurs.reduce((nombres, v) => nombres.set(v, (nombres.get(v) ?? 0) + 1), new Map<string, number>());
    const invendus = compter(restants);
    const vendus = compter(ventes.map((v) => v.vendeur));
    return {
      unites: new Set([...presentes, ...retires].map((l) => l.unite)),
      part(proprietaire) {
        const nombre = invendus.get(proprietaire) ?? 0;
        return nombre === 0 ? 0 : nombre / (nombre + (vendus.get(proprietaire) ?? 0));
      },
    };
  }

  // D-0290 P5 : chaque année, quelques petits propriétaires ont un besoin d'argent personnel. Rend
  // le jour où leur besoin commence.
  function besoinsDArgent(contexte: ContexteDePas): Record<string, number> {
    const chance = lireNombre(p, 'probabilite_besoin_argent_an');
    return Object.fromEntries(bots(contexte).filter((pr) => decideLuiMeme(pr) && uniformePour(contexte, `besoin:${pr.id}`) < chance).map((pr) => [pr.id, contexte.jourDeJeu]));
  }

  // Par propriétaire et par essence, le bois à scier qu'il pense couper dans l'année, en m³, pour la
  // part de ses lots qu'on demande.
  function boisAScierAttenduM3(archetype: Proprietaire['archetype'], rythme: number, part: number, contexte: ContexteDePas): Record<string, Record<string, number>> {
    const { unites } = contexte.lire<EtatDeLaForet>('croissance');
    return Object.fromEntries(proprietes(contexte).proprietaires.filter((pr) => pr.archetype === archetype).map((proprietaire) => {
      const parEssence: Record<string, number> = {};
      const parAn = chanceDuMois(proprietaire) * rythme * MOIS_PAR_AN * part;
      for (const rang of proprietaire.unites.filter(vendable)) {
        const coupe = coupePossible(unites[rang], monde(), p);
        if (coupe === null) continue;
        for (const { essence, usage, volume } of composer(coupe.prelevement, unites[rang], monde())) if (usage === 'sciage') parEssence[essence] = (parEssence[essence] ?? 0) + versM3(volume) * parAn;
      }
      return [proprietaire.id, parEssence];
    }));
  }

  return { rythmeDeLAnnee, deciderLesCoupes, besoinsDArgent, boisAScierAttenduM3 };
}
