// Module « reglementation » : une coupe qui doit être autorisée attend la réponse.
//
// D-0164 K1, R09-02 bis : au-delà de seuil_psg_ha la forêt a son plan ; en dessous, seule
// une coupe forte se demande. Les bots respectent la règle : ils ne coupent pas sans réponse. Le
// joueur suit le sien s'il en a un (plan-de-gestion.ts), et peut passer outre (U-0152, D-0161) : un contrôle peut venir dans l'année qui suit la vente.

import { depuisEuros, type Centimes } from '../argent/argent';
import { amendeInfligee, surfaceDUnSeulTenant, verifierCoupe, type CoupePrecedente, type Verdict } from '../etat/reglementation';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import type { EtatDuMarche, LotSurPied } from './marche-du-bois';
import type { Monde } from './monde';
import { leJoueurVend } from './gestion-pour-autrui';
import { sorteDeLaCoupe } from './coupes-du-joueur';
import { creerPlanDeGestion } from './plan-de-gestion';
import { annoncer, EXTERIEUR, payer, uniformePour } from './ordres';
import { proprietesActuelles, type EtatDesForets } from './proprietes';
import type { Proprietaire } from './unites-du-monde';

export interface EtatDesAutorisations {
  demandes: { lot: number; reponseLe: number }[];
  infractions: CoupeIllicite[];
}

interface CoupeIllicite {
  unite: number;
  plafond: Centimes;
  // Lots pas encore vendus.
  lots: number[];
  valeurDesBois: Centimes;
  // Fixé à la première vente : une coupe sans acheteur n'a pas eu lieu.
  controleLe: number | null;
}

type CoupeAVerifier = Pick<LotSurPied, 'unite' | 'repartDeZero' | 'chablis'>;

type Lecteur = Pick<ContexteDePas, 'lire' | 'jourDeJeu'>;

const M2_PAR_HA = 10_000; // constante : unité de surface
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier
const PREMIERS_HECTARES = 2; // constante : L362-1 distingue les 2 premiers hectares

export function creerReglementation(monde: () => Monde, p: Parametres): ModuleDuNoyau & { verifier(lot: CoupeAVerifier, contexte: Lecteur): Verdict; surfaceDUnSeulTenantHa(unite: number, contexte: Lecteur): number } {
  const plan = creerPlanDeGestion(monde, p);
  const proprietaireDe = (unite: number, { lire }: Lecteur): Proprietaire => proprietesActuelles(monde(), lire<EtatDesForets>('forets')).de(unite);

  // Chez ce propriétaire : ses coupes rases déjà faites, et celles qu'il a mises en vente ou demandées. Sans
  // elles, deux coupes voisines demandées la même semaine passeraient chacune sous le seuil.
  function autresCoupesRases(unite: number, { lire }: Lecteur, { id, unites }: Proprietaire): CoupePrecedente[] {
    const { unites: forets } = lire<EtatDeLaForet>('croissance');
    const aVenir = new Map(lire<EtatDuMarche>('marche').lots.filter((l) => l.repartDeZero).map((l) => [l.unite, l.enVenteDepuis ?? l.creeLe]));
    return unites.filter((foret) => foret !== unite).flatMap((foret) => [
      ...(forets[foret].coupesRases ?? []).filter((c) => c.par === id).map(({ le, surfaceM2 }) => ({ foret, surfaceHa: surfaceM2 / M2_PAR_HA, le, finale: true })),
      ...(aVenir.has(foret) ? [{ foret, surfaceHa: monde().unites[foret].surfaceM2 / M2_PAR_HA, le: aVenir.get(foret)!, finale: true }] : []),
    ]);
  }

  // D-0387 P4. Une coupe rase prend toute la forêt, donc aussi ce qui y avait déjà été coupé.
  function surfaceDUnSeulTenantHa(unite: number, contexte: Lecteur): number {
    const coupe = { foret: unite, surfaceHa: monde().unites[unite].surfaceM2 / M2_PAR_HA, le: contexte.jourDeJeu };
    return surfaceDUnSeulTenant(coupe, autresCoupesRases(unite, contexte, proprietaireDe(unite, contexte)), (foret) => monde().unites[foret].voisines, lireNombre(p, 'fenetre_seul_tenant_mois'));
  }

  function verifier(lot: CoupeAVerifier, contexte: Lecteur): Verdict {
    const { surfaceM2 } = monde().unites[lot.unite];
    const proprietaire = proprietaireDe(lot.unite, contexte);
    const seuilPsgHa = lireNombre(p, 'seuil_psg_ha');
    const estAuJoueur = proprietaire.archetype === 'joueur';
    const forets = contexte.lire<EtatDesForets>('forets');
    // Forêt publique : son aménagement joue le rôle du plan.
    const aUnPSG = estAuJoueur ? plan.enVigueur(forets, contexte.jourDeJeu) !== null : proprietaire.archetype === 'publique' || proprietaire.surfaceHa >= seuilPsgHa;
    const prevueAuPSG = estAuJoueur ? plan.coupePrevue(forets, lot.unite, sorteDeLaCoupe(lot), contexte.jourDeJeu) !== null : aUnPSG;
    const amende = lireTable(p, 'amende_coupe_illicite');
    // Au-delà de seuil_psg_ha, la surface de la coupe ne compte pas.
    const seulTenant = lot.repartDeZero && proprietaire.surfaceHa < seuilPsgHa ? { surfaceDUnSeulTenantHa: surfaceDUnSeulTenantHa(lot.unite, contexte) } : {};
    return verifierCoupe(
      { surfaceForetHa: proprietaire.surfaceHa, surfaceCoupeHa: surfaceM2 / M2_PAR_HA, ...seulTenant, coupeRase: lot.repartDeZero, aUnPSG, prevueAuPSG, autorisee: false, boisMenace: lot.chablis === true },
      { seuilPsgHa, seuilCoupeForteHa: lireNombre(p, 'seuil_coupe_forte_ha') },
      {
        parHaPremiersHectaresCentimes: depuisEuros(valeurDeLaTable(amende, 'par_ha_2_premiers', 'amende_coupe_illicite')),
        nombrePremiersHectares: PREMIERS_HECTARES,
        parHaAuDelaCentimes: depuisEuros(valeurDeLaTable(amende, 'par_ha_ensuite', 'amende_coupe_illicite')),
      },
    );
  }

  // Ce qui s'est vendu depuis hier, puis le contrôle s'il vient aujourd'hui.
  function suivre(coupe: CoupeIllicite, contexte: ContexteDePas): CoupeIllicite[] {
    const { jourDeJeu } = contexte;
    const { ventes, lots } = contexte.lire<EtatDuMarche>('marche');
    const vendus = ventes.filter((v) => coupe.lots.includes(v.lot));
    let { controleLe } = coupe;
    if (vendus.length > 0 && controleLe === null) {
      controleLe = jourDeJeu + contexte.tirerEntierPourObjet(`jour_du_controle:${coupe.unite}`, 1, JOURS_PAR_AN);
      annoncer(contexte, { unite: coupe.unite, nom: 'coupe_sans_autorisation' });
    }
    const suivie = {
      ...coupe,
      controleLe,
      valeurDesBois: coupe.valeurDesBois + vendus.reduce((s, v) => s + v.prix, 0),
      lots: coupe.lots.filter((id) => lots.some((l) => l.id === id)),
    };
    if (controleLe === null) return suivie.lots.length > 0 ? [suivie] : [];
    if (jourDeJeu < controleLe) return [suivie];
    const probabilite = valeurDeLaTable(lireTable(p, 'probabilite_controle'), 'coupe_illicite', 'probabilite_controle');
    if (uniformePour(contexte, `controle:${coupe.unite}`) < probabilite) {
      const montant = amendeInfligee(suivie.valeurDesBois, coupe.plafond);
      payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant, motif: { poste: 'amende', unite: coupe.unite } });
      annoncer(contexte, { unite: coupe.unite, nom: 'amende_payee', montant });
    }
    return [];
  }

  function agir(etat: EtatDesAutorisations, contexte: ContexteDePas): EtatDesAutorisations {
    const { jourDeJeu } = contexte;
    const demandes = [...etat.demandes];
    const infractions = etat.infractions.flatMap((coupe) => suivre(coupe, contexte));
    const lotsEnAttente = new Set(demandes.map((d) => d.lot));
    for (const lot of contexte.lire<EtatDuMarche>('marche').lots) {
      if (lot.enVenteDepuis !== null || lotsEnAttente.has(lot.id)) continue;
      const verdict = verifier(lot, contexte);
      if (verdict.statut === 'permise' || lot.sansAutorisation) contexte.ordonner('marche', { type: 'ouvrir_a_la_vente', lot: lot.id });
      if (verdict.statut === 'permise') continue;
      if (lot.sansAutorisation) {
        const deLaCoupe = infractions.find((c) => c.unite === lot.unite && c.controleLe === null);
        if (deLaCoupe === undefined) infractions.push({ unite: lot.unite, plafond: verdict.amendeEncourueCentimes, lots: [lot.id], valeurDesBois: 0, controleLe: null });
        else deLaCoupe.lots.push(lot.id);
      } else demandes.push({ lot: lot.id, reponseLe: jourDeJeu + Math.round((lireNombre(p, 'delai_autorisation_coupe_mois') * JOURS_PAR_AN) / MOIS_PAR_AN) });
    }
    const { lots } = contexte.lire<EtatDuMarche>('marche');
    for (const { lot, reponseLe } of demandes) {
      // Le joueur a pu retirer sa coupe avant la réponse.
      if (reponseLe > jourDeJeu || !lots.some((l) => l.id === lot)) continue;
      // La réponse vaut pour la coupe, donc pour tous ses lots (D-0295 P1).
      const { unite, vendeur } = lots.find((l) => l.id === lot)!;
      const refusee = uniformePour(contexte, `autorisation:${unite}`) < lireNombre(p, 'taux_refus');
      if (refusee && leJoueurVend(monde(), contexte.lire<EtatDesForets>('forets'), { vendeur })) annoncer(contexte, { unite, nom: 'coupe_autorisation_refusee' });
      contexte.ordonner('marche', { type: refusee ? 'retirer' : 'ouvrir_a_la_vente', lot });
    }
    return { demandes: demandes.filter((d) => d.reponseLe > jourDeJeu), infractions };
  }

  return {
    verifier,
    surfaceDUnSeulTenantHa,
    nom: 'reglementation',
    rythme: 'jour',
    etape: 'reglementation',
    etatInitial: (): EtatDesAutorisations => ({ demandes: [], infractions: [] }),
    agir: (etat, contexte) => agir(etat as EtatDesAutorisations, contexte),
  };
}
