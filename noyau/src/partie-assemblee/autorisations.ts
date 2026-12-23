// Module « reglementation » : une coupe qui doit être autorisée attend la réponse.
//
// D-0164 K1, R09-02 bis : au-delà de seuil_psg_ha la forêt a son plan ; en dessous, seule
// une coupe forte se demande. Les bots respectent la règle : ils ne coupent pas sans réponse.

import { depuisEuros } from '../argent/argent';
import { verifierCoupe } from '../etat/reglementation';
import type { ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import type { EtatDuMarche, LotSurPied } from './marche-du-bois';
import type { Monde } from './monde';
import { uniformePour } from './ordres';

export interface EtatDesAutorisations {
  demandes: { lot: number; reponseLe: number }[];
}

const M2_PAR_HA = 10_000; // constante : unité de surface
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier
const PREMIERS_HECTARES = 2; // constante : L362-1 distingue les 2 premiers hectares

export function creerReglementation(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  function permise(lot: LotSurPied): boolean {
    const { proprietaire, surfaceM2 } = monde().unites[lot.unite];
    const seuilPsgHa = lireNombre(p, 'seuil_psg_ha');
    // Forêt publique : son aménagement joue le rôle du plan.
    const aUnPSG = proprietaire.archetype === 'publique' || proprietaire.surfaceHa >= seuilPsgHa;
    const amende = lireTable(p, 'amende_coupe_illicite');
    const verdict = verifierCoupe(
      { surfaceForetHa: proprietaire.surfaceHa, surfaceCoupeHa: surfaceM2 / M2_PAR_HA, coupeRase: lot.repartDeZero, aUnPSG, prevueAuPSG: aUnPSG, autorisee: false },
      { seuilPsgHa, seuilCoupeForteHa: lireNombre(p, 'seuil_coupe_forte_ha') },
      {
        parHaPremiersHectaresCentimes: depuisEuros(valeurDeLaTable(amende, 'par_ha_2_premiers', 'amende_coupe_illicite')),
        nombrePremiersHectares: PREMIERS_HECTARES,
        parHaAuDelaCentimes: depuisEuros(valeurDeLaTable(amende, 'par_ha_ensuite', 'amende_coupe_illicite')),
      },
    );
    return verdict.statut === 'permise';
  }

  function agir(etat: EtatDesAutorisations, contexte: ContexteDePas): EtatDesAutorisations {
    const { jourDeJeu } = contexte;
    const demandes = [...etat.demandes];
    const lotsEnAttente = new Set(demandes.map((d) => d.lot));
    for (const lot of contexte.lire<EtatDuMarche>('marche').lots) {
      if (lot.enVenteDepuis !== null || lotsEnAttente.has(lot.id)) continue;
      if (permise(lot)) contexte.ordonner('marche', { type: 'ouvrir_a_la_vente', lot: lot.id });
      else demandes.push({ lot: lot.id, reponseLe: jourDeJeu + Math.round((lireNombre(p, 'delai_autorisation_coupe_mois') * JOURS_PAR_AN) / MOIS_PAR_AN) });
    }
    const { lots } = contexte.lire<EtatDuMarche>('marche');
    for (const { lot, reponseLe } of demandes) {
      if (reponseLe > jourDeJeu) continue;
      // La réponse vaut pour la coupe, donc pour tous ses lots (D-0295 P1).
      const refusee = uniformePour(contexte, `autorisation:${lots.find((l) => l.id === lot)!.unite}`) < lireNombre(p, 'taux_refus');
      contexte.ordonner('marche', { type: refusee ? 'retirer' : 'ouvrir_a_la_vente', lot });
    }
    return { demandes: demandes.filter((d) => d.reponseLe > jourDeJeu) };
  }

  return {
    nom: 'reglementation',
    rythme: 'jour',
    etape: 'reglementation',
    etatInitial: (): EtatDesAutorisations => ({ demandes: [] }),
    agir: (etat, contexte) => agir(etat as EtatDesAutorisations, contexte),
  };
}
