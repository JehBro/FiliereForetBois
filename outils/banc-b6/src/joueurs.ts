// Joueurs scriptés du banc (D-0213, D-0294 P3), limités à ce que le jeu permet déjà : faire
// expertiser, acheter une forêt, y vendre une coupe. Les autres profils attendent la revente,
// la scierie et le négoce.

import type { ProfilDuBanc } from '../../../noyau/src/bancs/banc-b6';
import type { EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import type { PartieAssemblee } from './partie-de-banc';

// Appelé une fois par mois, sans mémoire : tout se lit dans la partie.
export type Joueur = (partie: PartieAssemblee, etat: EtatPartie) => CommandeDeForet[];

const ANNONCES_EXAMINEES = 5;
const UN_EURO = 100;

const permises = (partie: PartieAssemblee, etat: EtatPartie, commandes: CommandeDeForet[]) => commandes.filter((c) => partie.refus(etat, c) === null);

// D-0213 V3 : n'achète jamais au-dessus de l'estimation, suit les coupes d'entretien permises
// et ne vend pas sous l'estimation.
const prudent: Joueur = (partie, etat) => {
  const { miennes, achats } = partie.situationDuJoueur(etat);
  const ventes = miennes.flatMap((unite): CommandeDeForet[] => {
    const { coupes, expertise } = partie.vueDeLaParcelle(etat, unite);
    const coupe = coupes.find((c) => c.sorte === 'entretien' && c.autorisationMois === 0);
    if (coupe === undefined) return [];
    if (expertise === null) return [{ type: 'commander_une_expertise', unite }];
    return coupe.valeurCentimes! <= 0 ? [] : [{ type: 'vendre_une_coupe', unite, coupe: 'entretien', enSeance: true, prixMinimum: coupe.prixMinimumCentimes! }];
  });
  if (achats.length > 0) return permises(partie, etat, ventes);
  const abordables = plusCheresDAbord(partie, etat).filter((f) => f.prixDemandeCentimes < partie.situationDuJoueur(etat).disponibleCentimes / 2).slice(0, ANNONCES_EXAMINEES);
  const vues = abordables.map((f) => partie.vueDeLaParcelle(etat, f.unite));
  const expertisee = vues.find((v) => v.expertise !== null);
  const achat: CommandeDeForet[] = expertisee === undefined
    ? vues.slice(0, 1).map((v) => ({ type: 'commander_une_expertise', unite: v.unite }))
    : [{ type: 'faire_une_offre', unite: expertisee.unite, prix: Math.min(expertisee.expertise!.valeurDeLaForetCentimes, expertisee.aVendre!.prixDemandeCentimes), pret: null }];
  return permises(partie, etat, [...ventes, ...achat]);
};

// D-0294 P3 : coupe tout, au premier prix venu, et recommence ailleurs.
const destructeurDeForet: Joueur = (partie, etat) => {
  const { miennes, disponibleCentimes } = partie.situationDuJoueur(etat);
  const ventes = miennes.map((unite): CommandeDeForet => ({ type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: false, prixMinimum: UN_EURO }));
  const achat = plusCheresDAbord(partie, etat)
    .map((f): CommandeDeForet => ({ type: 'faire_une_offre', unite: f.unite, prix: f.prixDemandeCentimes, pret: null }))
    .find((c) => partie.refus(etat, c) === null);
  return [...permises(partie, etat, ventes), ...(disponibleCentimes > 0 && achat !== undefined ? [achat] : [])];
};

// D-0294 P3 : des demandes lisibles mais absurdes, en rafale, sans demander si elles sont
// permises. La partie doit continuer, et les comptes rester justes.
const testeurDeLimites: Joueur = (partie, etat) => {
  const derniere = partie.monde().unites.length - 1;
  const cibles = [0, derniere, derniere + 1, ...partie.foretsAVendre(etat).slice(0, ANNONCES_EXAMINEES).map((f) => f.unite), ...partie.situationDuJoueur(etat).miennes];
  return cibles.flatMap((unite): CommandeDeForet[] => [
    { type: 'commander_une_expertise', unite },
    { type: 'commander_une_expertise', unite },
    { type: 'faire_une_offre', unite, prix: Number.MAX_SAFE_INTEGER, pret: null },
    { type: 'faire_une_offre', unite, prix: 1, pret: null },
    { type: 'faire_une_offre', unite, prix: partie.situationDuJoueur(etat).disponibleCentimes, pret: null },
    { type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: false, prixMinimum: 1 },
    { type: 'vendre_une_coupe', unite, coupe: 'entretien', enSeance: true, prixMinimum: Number.MAX_SAFE_INTEGER },
    { type: 'retirer_la_coupe', unite },
  ]);
};

function plusCheresDAbord(partie: PartieAssemblee, etat: EtatPartie) {
  return partie.foretsAVendre(etat).sort((a, b) => b.prixDemandeCentimes - a.prixDemandeCentimes || a.unite - b.unite);
}

export const JOUEURS: Partial<Record<ProfilDuBanc, Joueur>> = { prudent, destructeur_de_foret: destructeurDeForet, testeur_de_limites: testeurDeLimites };
