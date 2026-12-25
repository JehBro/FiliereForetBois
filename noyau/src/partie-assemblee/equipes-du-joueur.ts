// Module « materiel_du_joueur » : monter une équipe de chantier (D-0092, D-0247, D-0258, D-0272).
//
// Le joueur paie des machines neuves, aide déduite, puis cherche ses salariés : chaque premier du
// mois, un poste ouvert trouve preneur ou non. Une équipe incomplète ne travaille pas.
//
// Revendre une équipe, c'est vendre ses machines à l'acheteur d'occasion et licencier ses salariés
// (D-0326 P5). La banque saisit de même.

import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import type { TypeDEquipe } from '../recolte/equipes';
import { estPremierJourDuMois } from '../temps/calendrier';
import type { Centimes } from '../argent/argent';
import type { EtatDeLExploitation } from './chantiers';
import type { LireModule } from './commandes-de-foret';
import { creerVerificationDesPrets, lirePretDemande, type RefusDePret } from './emprunts';
import { CHAINES_DU_JOUEUR, creerMateriel, equipesDuJoueur, MODULE_DU_MATERIEL, type EquipeDuJoueur, type EtatDuMateriel } from './materiel-du-joueur';
import type { Monde } from './monde';
import { annoncer, EXTERIEUR, payer, uniformePour } from './ordres';
import type { NomDeNouvelle, PretDemande } from './proprietes';

export interface MontageDEquipe {
  type: 'monter_une_equipe';
  chaine: TypeDEquipe;
  // Gagé sur les machines achetées (D-0256).
  pret: PretDemande | null;
}

export type CommandeDEquipe = MontageDEquipe | { type: 'revendre_une_equipe'; equipe: number };

export type RefusDEquipe = 'tresorerie_insuffisante' | 'equipe_inconnue' | 'equipe_au_travail' | RefusDePret;

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireCommandeDEquipe(recu: unknown): CommandeDEquipe | null {
  const { type, chaine, pret, equipe } = (recu ?? {}) as Record<string, unknown>;
  if (type === 'revendre_une_equipe') return Number.isSafeInteger(equipe) ? { type, equipe: equipe as number } : null;
  if (type !== 'monter_une_equipe' || !CHAINES_DU_JOUEUR.includes(chaine as TypeDEquipe)) return null;
  const demande = pret === undefined || pret === null ? null : lirePretDemande(pret);
  return demande === null && pret ? null : { type, chaine: chaine as TypeDEquipe, pret: demande };
}

export function creerVerificationDesEquipes(monde: () => Monde, p: Parametres, disponible: (lire: LireModule) => Centimes) {
  const prets = creerVerificationDesPrets(monde, p);
  const { devis, prixDesMachines, coutDesLicenciements } = creerMateriel(p);

  function refusDeLaRevente(id: number, jour: number, lire: LireModule): RefusDEquipe | null {
    const equipe = equipesDuJoueur(lire).find((e) => e.id === id);
    if (equipe === undefined) return 'equipe_inconnue';
    if (lire<EtatDeLExploitation>('exploitation').chantiers.chantiers.some((c) => c.equipe === -id)) return 'equipe_au_travail';
    return coutDesLicenciements(equipe, jour) > disponible(lire) + prixDesMachines(equipe, jour) ? 'tresorerie_insuffisante' : null;
  }

  return function refus(commande: CommandeDEquipe, jour: number, lire: LireModule): RefusDEquipe | null {
    if (commande.type === 'revendre_une_equipe') return refusDeLaRevente(commande.equipe, jour, lire);
    const { chaine, pret } = commande;
    const { prix, aide } = devis(chaine);
    const emprunte = pret?.montant ?? 0;
    if (emprunte > prix - aide) return 'plafond_emprunt_depasse';
    if (prix - aide > disponible(lire) + emprunte) return 'tresorerie_insuffisante';
    return pret === null ? null : prets.refusDuPret(pret, prix, jour, lire);
  };
}

export function creerEquipesDuJoueur(monde: () => Monde, p: Parametres, refus: ReturnType<typeof creerVerificationDesEquipes>): ModuleDuNoyau {
  const materiel = creerMateriel(p);
  const chanceParMois = lireNombre(p, 'difficulte_recrutement');

  function monter(etat: EtatDuMateriel, { chaine, pret }: MontageDEquipe, contexte: ContexteDePas): EtatDuMateriel {
    const { joueur } = monde();
    const { prix, aide } = materiel.devis(chaine);
    if (pret !== null) contexte.ordonner('emprunts', { type: 'signer', pret });
    if (aide > 0) payer(contexte, { de: EXTERIEUR, vers: joueur, montant: aide, motif: { poste: 'aide_aux_machines' } });
    payer(contexte, { de: joueur, vers: EXTERIEUR, montant: prix, motif: { poste: 'achat_de_machines' } });
    const id = etat.derniereEquipe + 1;
    annoncer(contexte, { unite: null, equipe: id, nom: 'equipe_achetee', montant: prix - aide });
    const achats = materiel.machinesDe(chaine).map((m) => ({ ...m, acheteLe: contexte.jourDeJeu }));
    return { derniereEquipe: id, equipes: [...etat.equipes, { id, chaine, materiel: achats, embauches: [] }] };
  }

  // Ses chantiers en cours retournent dans la file (chantiers.ts).
  function dissoudre(etat: EtatDuMateriel, ids: number[], nom: NomDeNouvelle, contexte: ContexteDePas): EtatDuMateriel {
    const { joueur } = monde();
    for (const equipe of etat.equipes.filter((e) => ids.includes(e.id))) {
      const montant = materiel.prixDesMachines(equipe, contexte.jourDeJeu);
      payer(contexte, { de: EXTERIEUR, vers: joueur, montant, motif: { poste: 'vente_de_machines' } });
      payer(contexte, { de: joueur, vers: EXTERIEUR, montant: materiel.coutDesLicenciements(equipe, contexte.jourDeJeu), motif: { poste: 'licenciements' } });
      annoncer(contexte, { unite: null, equipe: equipe.id, nom, montant });
    }
    return { ...etat, equipes: etat.equipes.filter((e) => !ids.includes(e.id)) };
  }

  // D-0247 : chaque poste ouvert a sa chance, une fois par mois.
  function recruter(equipe: EquipeDuJoueur, contexte: ContexteDePas): EquipeDuJoueur {
    const postes = materiel.salariesVoulus(equipe.chaine) - equipe.embauches.length;
    const arrivees = Array.from({ length: postes }, (_, poste) => uniformePour(contexte, `recrutement:${equipe.id}:${poste}`)).filter((tirage) => tirage < chanceParMois).length;
    if (arrivees === 0) return equipe;
    const suivante = { ...equipe, embauches: [...equipe.embauches, ...Array<number>(arrivees).fill(contexte.jourDeJeu)] };
    annoncer(contexte, { unite: null, equipe: equipe.id, nom: materiel.estComplete(suivante) ? 'equipe_complete' : 'salarie_embauche' });
    return suivante;
  }

  return {
    nom: MODULE_DU_MATERIEL,
    rythme: 'jour',
    etape: 'bots',
    etatInitial: (): EtatDuMateriel => ({ derniereEquipe: 0, equipes: [] }),
    agir(recu, contexte) {
      const etat = recu as EtatDuMateriel;
      return estPremierJourDuMois(contexte.jourDeJeu) && etat.equipes.length > 0 ? { ...etat, equipes: etat.equipes.map((e) => recruter(e, contexte)) } : etat;
    },
    // Le contenu a été lu à la réception (lireCommandeDEquipe).
    appliquerCommande(recu, commande: CommandeDatee, contexte) {
      const demande = commande as unknown as CommandeDEquipe;
      if (refus(demande, contexte.jourDeJeu, contexte.lire) === null) {
        const etat = recu as EtatDuMateriel;
        return demande.type === 'monter_une_equipe' ? monter(etat, demande, contexte) : dissoudre(etat, [demande.equipe], 'equipe_revendue', contexte);
      }
      annoncer(contexte, { unite: null, nom: 'commande_sans_effet' });
      return recu;
    },
    // Reçu de la banque.
    executerOrdre: (recu, ordre: Ordre, contexte) => dissoudre(recu as EtatDuMateriel, ordre.equipes as number[], 'equipe_saisie', contexte),
  };
}
