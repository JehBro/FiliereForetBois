// Les bots qui achètent des forêts (D-0061, D-0224 V2, D-0304 P7).
//
// I-0061 §10 : A4, l'investisseur, achète. Le réinvestissement des bots intégrés (D-0225)
// demande leur résultat annuel et leurs contrats longs, que la partie ne tient pas encore.

import type { Centimes } from '../argent/argent';
import { disponible } from '../bots/comptes';
import { destinataires } from '../bots/gre-a-gre';
import { limiteAcheteur, peutAcheterUneForet, type ArchetypeProprietaire, type ParametresMarcheDesForets } from '../bots/marche-des-forets';
import { espoir, prixDuMoment, repondre, type Position } from '../bots/moule';
import type { Enchere } from '../economie/encheres';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde } from './monde';
import { caractere, erreurDEstimation, tresorerie } from './ordres';
import { proprietesActuelles, type Annonce, type EtatDesForets } from './proprietes';
import type { Proprietaire } from './unites-du-monde';
import type { creerValeurDesForets } from './valeur-des-forets';

export interface AchatDeBot {
  unite: number;
  acheteur: string;
  prix: Centimes;
}

export function creerAchatsDesBots(monde: () => Monde, p: Parametres, valeurs: ReturnType<typeof creerValeurDesForets>) {
  const fraisDAcquisition = lireTable(p, 'frais_acquisition_foret');
  const frais = { droitsMutationForet: fraisDAcquisition.droits, fraisNotairePct: fraisDAcquisition.notaire } as ParametresMarcheDesForets;

  // Ce qu'il peut mettre dans une forêt, frais compris, achats déjà promis déduits.
  function budgetDe({ id }: Proprietaire, etat: EtatDesForets, contexte: ContexteDePas): Centimes {
    const plancher = monde().chargesMensuelles[id] * lireNombre(p, 'plancher_tresorerie_bot_mois');
    const promis = etat.promesses.filter((v) => v.acheteur === id).reduce((s, v) => s + v.prix + v.frais, 0);
    return disponible(tresorerie(contexte, monde(), id), plancher, promis);
  }

  // Rien ne le presse d'acheter : il part de son espoir et ne le quitte que si le vendeur
  // accepte de descendre jusque-là.
  function position(rang: number, acheteur: Proprietaire, budget: Centimes, contexte: ContexteDePas): Position {
    const { unites } = contexte.lire<EtatDeLaForet>('croissance');
    const { indices } = contexte.lire<EtatDuMarche>('marche');
    const valeur = valeurs.valeurDeLaForet(unites[rang], rang, indices, acheteur.archetype, erreurDEstimation(p, false, contexte));
    const limite = Math.min(limiteAcheteur(valeur, frais), limiteAcheteur(budget, frais));
    return { espoir: Math.min(limite, espoir('acheteur', valeur, valeur, lireNombre(p, 'ecart_espoir'))), limite, urgence: 0, caractere: caractere(acheteur.id, contexte.graine, p) };
  }

  function negocier(annonce: Annonce, acheteur: Position, contexte: ContexteDePas): Centimes | null {
    const vendeur = valeurs.position(annonce, contexte.jourDeJeu, caractere(annonce.vendeur, contexte.graine, p));
    const offre = prixDuMoment('acheteur', acheteur);
    if (offre <= 0) return null;
    const reponse = repondre('vendeur', vendeur, offre);
    if (reponse.action === 'accepte') return offre;
    return reponse.action === 'contre_propose' && repondre('acheteur', acheteur, reponse.prix).action === 'accepte' ? reponse.prix : null;
  }

  const investisseurs = (etat: EtatDesForets) => proprietesActuelles(monde(), etat).proprietaires.filter((pr) => peutAcheterUneForet(pr.archetype as ArchetypeProprietaire, false));

  function achatsDuMois(etat: EtatDesForets, contexte: ContexteDePas): AchatDeBot[] {
    const achats: AchatDeBot[] = [];
    let restantes = etat.annonces;
    for (const acheteur of investisseurs(etat)) {
      const budget = budgetDe(acheteur, etat, contexte);
      const abordables = restantes.filter((a) => a.vendeur !== acheteur.id && valeurs.prixDemande(a) <= budget);
      for (const annonce of destinataires(abordables, lireNombre(p, 'propositions_max_par_tour'))) {
        const prix = negocier(annonce, position(annonce.unite, acheteur, budget, contexte), contexte);
        if (prix === null) continue;
        achats.push({ unite: annonce.unite, acheteur: acheteur.id, prix });
        restantes = restantes.filter((a) => a !== annonce);
        // Un achat par mois : le suivant se décidera avec ce qu'il lui restera.
        break;
      }
    }
    return achats;
  }

  // D-0315 P3, D-0316 P2 : aux enchères, chacun va jusqu'à sa propre limite.
  function offresAuxEncheres(unite: number, etat: EtatDesForets, contexte: ContexteDePas): Enchere[] {
    return investisseurs(etat)
      .map((acheteur) => ({ acheteur: acheteur.id, montant: Math.floor(position(unite, acheteur, budgetDe(acheteur, etat, contexte), contexte).limite) }))
      .filter((offre) => offre.montant > 0);
  }

  return { achatsDuMois, offresAuxEncheres };
}
