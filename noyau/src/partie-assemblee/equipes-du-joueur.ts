// Module « materiel_du_joueur » : monter une équipe de chantier (D-0092, D-0247, D-0258, D-0272).
//
// Le joueur paie des machines neuves, aide déduite, puis cherche ses salariés : chaque premier du
// mois, un poste ouvert trouve preneur ou non. Une équipe incomplète ne travaille pas.
//
// Pas encore construits : les machines d'occasion, la revente et le départ d'un salarié (R-41).

import type { CommandeDatee, ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import type { TypeDEquipe } from '../recolte/equipes';
import { estPremierJourDuMois } from '../temps/calendrier';
import type { Centimes } from '../argent/argent';
import type { LireModule } from './commandes-de-foret';
import { creerVerificationDesPrets, lirePretDemande, type RefusDePret } from './emprunts';
import { CHAINES_DU_JOUEUR, creerMateriel, MODULE_DU_MATERIEL, type EquipeDuJoueur, type EtatDuMateriel } from './materiel-du-joueur';
import type { Monde } from './monde';
import { annoncer, EXTERIEUR, payer, uniformePour } from './ordres';
import type { PretDemande } from './proprietes';

export interface CommandeDEquipe {
  type: 'monter_une_equipe';
  chaine: TypeDEquipe;
  // Gagé sur les machines achetées (D-0256).
  pret: PretDemande | null;
}

export type RefusDEquipe = 'tresorerie_insuffisante' | RefusDePret;

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireCommandeDEquipe(recu: unknown): CommandeDEquipe | null {
  const { type, chaine, pret } = (recu ?? {}) as Record<string, unknown>;
  if (type !== 'monter_une_equipe' || !CHAINES_DU_JOUEUR.includes(chaine as TypeDEquipe)) return null;
  const demande = pret === undefined || pret === null ? null : lirePretDemande(pret);
  return demande === null && pret ? null : { type, chaine: chaine as TypeDEquipe, pret: demande };
}

export function creerVerificationDesEquipes(monde: () => Monde, p: Parametres, disponible: (lire: LireModule) => Centimes) {
  const prets = creerVerificationDesPrets(monde, p);
  const { devis } = creerMateriel(p);

  return function refus({ chaine, pret }: CommandeDEquipe, jour: number, lire: LireModule): RefusDEquipe | null {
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

  function monter(etat: EtatDuMateriel, { chaine, pret }: CommandeDEquipe, contexte: ContexteDePas): EtatDuMateriel {
    const { joueur } = monde();
    const { prix, aide } = materiel.devis(chaine);
    if (pret !== null) contexte.ordonner('emprunts', { type: 'signer', pret });
    if (aide > 0) payer(contexte, { de: EXTERIEUR, vers: joueur, montant: aide, motif: { poste: 'aide_aux_machines' } });
    payer(contexte, { de: joueur, vers: EXTERIEUR, montant: prix, motif: { poste: 'achat_de_machines' } });
    const id = etat.equipes.length + 1;
    annoncer(contexte, { unite: null, equipe: id, nom: 'equipe_achetee', montant: prix - aide });
    const achats = materiel.machinesDe(chaine).map((m) => ({ ...m, acheteLe: contexte.jourDeJeu }));
    return { equipes: [...etat.equipes, { id, chaine, materiel: achats, embauches: [] }] };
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
    etatInitial: (): EtatDuMateriel => ({ equipes: [] }),
    agir(recu, contexte) {
      const etat = recu as EtatDuMateriel;
      return estPremierJourDuMois(contexte.jourDeJeu) && etat.equipes.length > 0 ? { equipes: etat.equipes.map((e) => recruter(e, contexte)) } : etat;
    },
    // Le contenu a été lu à la réception (lireCommandeDEquipe).
    appliquerCommande(recu, commande: CommandeDatee, contexte) {
      const demande = commande as unknown as CommandeDEquipe;
      if (refus(demande, contexte.jourDeJeu, contexte.lire) === null) return monter(recu as EtatDuMateriel, demande, contexte);
      annoncer(contexte, { unite: null, nom: 'commande_sans_effet' });
      return recu;
    },
  };
}
