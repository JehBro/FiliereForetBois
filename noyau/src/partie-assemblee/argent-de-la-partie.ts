// Modules « economie » et « contrats » : qui a combien, et qui doit combien à qui.
//
// L'économie est la seule à écrire dans les trésoreries ; les contrats gardent les
// paiements promis (delai_paiement_jours).

import { additionner, centimes, soustraire, type Centimes } from '../argent/argent';
import type { ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { estPremierJourDuMois } from '../temps/calendrier';
import type { Parametres } from '../parametres';
import { chargesDUneForet, type Monde } from './monde';
import { AUCUN_MOUVEMENT, inscrire } from './mouvements-du-joueur';
import { annoncer, EXTERIEUR, payer, rangDuCompte, type Echeance, type EtatDeLEconomie, type EtatDesContrats, type Virement } from './ordres';
import { exploitantDe, MODULE_DU_PARC, scieriesDuJoueur, scieriesOuvertes, type EtatDuParc } from './exploitants';
import { camionsDuJoueur } from './flotte-du-joueur';
import { creerMateriel, equipesDuJoueur } from './materiel-du-joueur';
import { creerValeurDesScieries } from './valeur-des-scieries';
import { proprietesActuelles, type EtatDesForets } from './proprietes';
import { creerTaxeFonciere } from './taxe-fonciere';

const MOIS_PAR_AN = 12; // constante : calendrier

export function creerEconomie(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const scieries = creerValeurDesScieries(p);
  const materiel = creerMateriel(p);
  const taxeFonciere = creerTaxeFonciere(monde, p);

  // Les acheteurs d'industrie sont la porte du marché national (D-0131 point 28) : leur
  // argent vient de l'extérieur, leur trésorerie ne bouge pas.
  const compteDe = (acteur: string) => (monde().industriels.includes(acteur) ? EXTERIEUR : acteur);

  const rang = (acteur: string) => rangDuCompte(monde(), acteur);

  function virer(etat: EtatDeLEconomie, virements: Virement[], jour: number): EtatDeLEconomie {
    const soldes = [...etat.soldes];
    let { fluxExterieurs, mouvements } = etat;
    const { joueur } = monde();
    for (const virement of virements) {
      const montant = centimes(virement.montant);
      if (montant < 0) throw new RangeError(`virement négatif de ${virement.de} vers ${virement.vers}`);
      const [de, vers] = [compteDe(virement.de), compteDe(virement.vers)];
      if (de === EXTERIEUR) fluxExterieurs = additionner(fluxExterieurs, montant);
      else soldes[rang(de)] = soustraire(soldes[rang(de)], montant);
      if (vers === EXTERIEUR) fluxExterieurs = soustraire(fluxExterieurs, montant);
      else soldes[rang(vers)] = additionner(soldes[rang(vers)], montant);
      if (de !== joueur && vers !== joueur) continue;
      if (virement.motif === undefined) throw new Error(`virement du joueur sans motif, de ${de} vers ${vers}`);
      if (de === joueur) mouvements = inscrire(mouvements, jour, virement.motif.poste, -montant);
      if (vers === joueur) mouvements = inscrire(mouvements, jour, virement.motif.poste, montant);
    }
    return { soldes, fluxExterieurs, mouvements };
  }

  // Ce que le joueur encaisse ou paie longtemps après l'avoir décidé entre dans son journal.
  function prevenirLeJoueur({ de, vers, montant, motif }: Virement, contexte: ContexteDePas): void {
    if (motif?.unite === undefined) return;
    if (vers === monde().joueur && motif.poste === 'vente_de_bois') annoncer(contexte, { unite: motif.unite, nom: 'versement_recu', montant });
    if (vers === monde().joueur && motif.poste === 'commission_de_gestion') annoncer(contexte, { unite: motif.unite, nom: 'commission_recue', montant });
    if (de === monde().joueur && motif.poste === 'replantation') annoncer(contexte, { unite: motif.unite, nom: 'replantation_payee', montant });
  }

  // Une forêt vendue change aussi l'impôt de celui qui vend et de celui qui achète.
  function chargesDuMois(contexte: ContexteDePas): Record<string, Centimes> {
    const forets = contexte.lire<EtatDesForets>('forets');
    const charges = { ...monde().chargesMensuelles };
    // Les salariés permanents se paient chaque mois ; l'entretien suit l'âge de la ligne ; un bot rembourse aussi celle qu'il a remplacée. Les
    // scieries du joueur se paient à part, une scierie fermée ne coûte plus rien.
    const { lire, jourDeJeu: jour } = contexte;
    const { lignes } = lire<EtatDuParc>(MODULE_DU_PARC);
    const auxBots = scieriesOuvertes(lire, monde()).filter((s) => exploitantDe(lire, monde(), s) === s.id);
    for (const { id } of monde().scieries) charges[id] = 0;
    for (const s of auxBots) {
      const { rachat } = lignes[s.rang];
      charges[s.id] = scieries.chargesFixesDuMois(s, jour, lire) + (rachat !== null && jour < rachat.jusquAu ? rachat.mensualite : 0);
    }
    if (Object.keys(forets.acquises).length > 0) for (const proprietaire of proprietesActuelles(monde(), forets).proprietaires) charges[proprietaire.id] = chargesDUneForet(proprietaire, monde(), p);
    for (const [id, parAn] of taxeFonciere.exonerations(lire)) charges[id] -= Math.round(parAn / MOIS_PAR_AN);
    return charges;
  }

  // Une équipe coûte autant quand elle n'a pas de chantier.
  function chargesDuJoueur({ lire, jourDeJeu: jour }: ContexteDePas): Virement[] {
    const charge = (poste: 'entretien' | 'salaires', montant: Centimes): Virement => ({ de: monde().joueur, vers: EXTERIEUR, montant, motif: { poste } });
    return [
      ...scieriesDuJoueur(lire, monde()).flatMap((s) => [charge('entretien', scieries.entretienDuMois(s, jour, lire)), charge('salaires', s.salairesMensuels)]),
      ...equipesDuJoueur(lire).flatMap((e) => [charge('entretien', materiel.entretienDuMois(e, jour)), charge('salaires', materiel.salairesDuMois(e, jour))]),
      ...camionsDuJoueur(lire).map((c) => charge('entretien', materiel.entretienDuBien(c, jour))),
    ].filter(({ montant }) => montant !== 0);
  }

  return {
    nom: 'economie',
    rythme: 'jour',
    etape: 'economie',
    etatInitial: (): EtatDeLEconomie => ({ soldes: Object.values(monde().tresoreriesDeDepart), fluxExterieurs: 0, mouvements: AUCUN_MOUVEMENT }),
    // Chaque premier du mois, les charges fixes.
    agir(etat, contexte) {
      if (!estPremierJourDuMois(contexte.jourDeJeu)) return etat;
      const charges = Object.entries(chargesDuMois(contexte)).filter(([, montant]) => montant !== 0).map(([de, montant]): Virement => ({ de, vers: EXTERIEUR, montant, motif: { poste: 'impots' } }));
      return virer(etat as EtatDeLEconomie, [...charges, ...chargesDuJoueur(contexte)], contexte.jourDeJeu);
    },
    executerOrdre(etat, ordre: Ordre, contexte) {
      const virement = ordre as unknown as Virement;
      prevenirLeJoueur(virement, contexte);
      return virer(etat as EtatDeLEconomie, [virement], contexte.jourDeJeu);
    },
  };
}

export function creerContrats(): ModuleDuNoyau {
  return {
    nom: 'contrats',
    rythme: 'jour',
    etape: 'contrats',
    etatInitial: (): EtatDesContrats => ({ echeances: [] }),
    agir(etat, contexte: ContexteDePas) {
      const { echeances } = etat as EtatDesContrats;
      for (const { jour, ...virement } of echeances) if (jour <= contexte.jourDeJeu) payer(contexte, virement);
      return { echeances: echeances.filter((e) => e.jour > contexte.jourDeJeu) };
    },
    executerOrdre(etat, ordre: Ordre) {
      const { jour, de, vers, montant, motif } = ordre as unknown as Echeance;
      return { echeances: [...(etat as EtatDesContrats).echeances, { jour, de, vers, montant, ...(motif === undefined ? {} : { motif }) }] };
    },
  };
}
