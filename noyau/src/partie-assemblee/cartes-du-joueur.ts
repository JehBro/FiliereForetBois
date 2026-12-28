// Module « cartes » : une carte par fiche de l'encyclopédie (SP-10, D-0117, D-0237, D-0329 P3).
//
// On gagne une carte en lisant sa fiche jusqu'au bout, en faisant pour la première fois l'action dont
// elle parle, au hasard une fois par jour réel, ou en l'achetant.

import { depuisEuros, type Centimes } from '../argent/argent';
import { carteGagnee, collectionDUneCarte, creerCartes, gainALaConnexion, rareteDUneCarte, type PrixDesCartes, type Rarete } from '../cartes/cartes';
import { domaines, niveauxProposes, visiblesDesJoueurs, type Notion } from '../encyclopedie/encyclopedie';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import type { LireModule } from './commandes-de-foret';
import type { Monde } from './monde';
import { annoncer, EXTERIEUR, payer, uniformePour } from './ordres';
import { OBJECTIFS_ATTEINTS_PAR, type EtatDesForets } from './proprietes';

export type CommandeDeCarte =
  | { type: 'fiche_lue'; fiche: string }
  | { type: 'acheter_une_carte'; fiche: string }
  // Donnée par le serveur seul, à la première connexion d'un jour réel.
  | { type: 'carte_du_jour'; jourReel: number };
export type RefusDeCarte = 'carte_inconnue' | 'carte_deja_gagnee' | 'tresorerie_insuffisante';

export interface CarteACollectionner {
  fiche: string;
  titre: string;
  collection: string;
  rarete: Rarete;
  // Objectif du jeu dont parle la fiche.
  action?: string;
}

export interface EtatDesCartes {
  // Numéros des fiches, dans l'ordre où leurs cartes ont été gagnées.
  gagnees: string[];
  dernierJourDeGain: number | null;
  // Collections complètes déjà payées.
  payees: string[];
}

export interface VueDesCartes {
  collections: { nom: string; cartes: { fiche: string; titre: string; rarete: Rarete; gagnee: boolean; prixCentimes: Centimes }[]; creditCentimes: Centimes }[];
  cartesParJour: number;
  disponibleCentimes: Centimes;
}

export const MODULE_DES_CARTES = 'cartes';
const RARETES: Rarete[] = ['commune', 'rare', 'tres_rare'];

// La commande du jour ne vient jamais du navigateur : il en demanderait autant qu'il veut.
export function lireCommandeDeCarte(recu: unknown): CommandeDeCarte | null {
  const { type, fiche } = (recu ?? {}) as Record<string, unknown>;
  return (type === 'fiche_lue' || type === 'acheter_une_carte') && typeof fiche === 'string' ? { type, fiche } : null;
}

export function cartesDesFiches(notions: Notion[]): CarteACollectionner[] {
  return visiblesDesJoueurs(notions).filter((n) => niveauxProposes(n).length > 0).map((n) => ({
    fiche: n.id,
    titre: n.titre,
    collection: collectionDUneCarte({ theme: domaines()[n.domaine - 1] }),
    rarete: rareteDUneCarte({ notionDuLexique: n.domaine === domaines().length, niveaux: niveauxProposes(n) }),
    action: n.action,
  }));
}

export function creerReglesDesCartes(notions: () => Notion[], p: Parametres, disponible: (lire: LireModule) => Centimes) {
  const euros = lireTable(p, 'prix_carte');
  const prix: PrixDesCartes = { commune: depuisEuros(euros.commune), rare: depuisEuros(euros.rare), tres_rare: depuisEuros(euros['très rare']) };
  const { prixCarte, creditDeCollection } = creerCartes(prix);
  let lues: CarteACollectionner[] | undefined;
  const cartes = () => (lues ??= cartesDesFiches(notions()));
  const collections = () => [...new Set(cartes().map((c) => c.collection))].map((nom) => ({ nom, cartes: cartes().filter((c) => c.collection === nom) }));

  return {
    cartes,
    collections,
    prixCarte,
    creditDeCollection,

    refus({ type, ...commande }: CommandeDeCarte, lire: LireModule): RefusDeCarte | null {
      if (type === 'carte_du_jour') return null;
      const { fiche } = commande as { fiche: string };
      const carte = cartes().find((c) => c.fiche === fiche);
      if (carte === undefined) return 'carte_inconnue';
      if (lire<EtatDesCartes>(MODULE_DES_CARTES).gagnees.includes(fiche)) return 'carte_deja_gagnee';
      return type === 'acheter_une_carte' && prixCarte(carte.rarete) > disponible(lire) ? 'tresorerie_insuffisante' : null;
    },

    vue(lire: LireModule): VueDesCartes {
      const { gagnees } = lire<EtatDesCartes>(MODULE_DES_CARTES);
      return {
        collections: collections().map(({ nom, cartes: siennes }) => ({
          nom,
          cartes: siennes.map(({ fiche, titre, rarete }) => ({ fiche, titre, rarete, gagnee: gagnees.includes(fiche), prixCentimes: prixCarte(rarete) })),
          creditCentimes: creditDeCollection(siennes.map((c) => c.rarete)),
        })),
        cartesParJour: lireNombre(p, 'cartes_par_jour'),
        disponibleCentimes: disponible(lire),
      };
    },
  };
}

export function creerCartesDuJoueur(monde: () => Monde, p: Parametres, regles: ReturnType<typeof creerReglesDesCartes>): ModuleDuNoyau {
  const parts = lireTable(p, 'rarete') as Record<Rarete, number>;

  function gagner(etat: EtatDesCartes, { fiche }: CarteACollectionner, contexte: ContexteDePas): EtatDesCartes {
    annoncer(contexte, { unite: null, nom: 'carte_gagnee' });
    return payerLesCollections({ ...etat, gagnees: [...etat.gagnees, fiche] }, contexte);
  }

  // D-0237 K3.
  function payerLesCollections(etat: EtatDesCartes, contexte: ContexteDePas): EtatDesCartes {
    const completes = regles.collections().filter(({ nom, cartes }) => !etat.payees.includes(nom) && cartes.every((c) => etat.gagnees.includes(c.fiche)));
    for (const { cartes } of completes) {
      const montant = regles.creditDeCollection(cartes.map((c) => c.rarete));
      payer(contexte, { de: EXTERIEUR, vers: monde().joueur, montant, motif: { poste: 'collection_complete' } });
      annoncer(contexte, { unite: null, nom: 'collection_complete', montant });
    }
    return { ...etat, payees: [...etat.payees, ...completes.map((c) => c.nom)] };
  }

  // Une carte qui manque encore : sa rareté d'abord, parmi celles qui restent, puis la carte.
  function tirer({ gagnees }: EtatDesCartes, contexte: ContexteDePas): CarteACollectionner | null {
    const manquantes = regles.cartes().filter((c) => !gagnees.includes(c.fiche));
    const possibles = RARETES.filter((r) => manquantes.some((c) => c.rarete === r));
    if (possibles.length === 0) return null;
    let reste = uniformePour(contexte, `rarete:${gagnees.length}`) * possibles.reduce((s, r) => s + parts[r], 0);
    const rarete = possibles.find((r) => (reste -= parts[r]) < 0) ?? possibles[possibles.length - 1];
    const choix = manquantes.filter((c) => c.rarete === rarete);
    return choix[Math.floor(uniformePour(contexte, `carte:${gagnees.length}`) * choix.length)];
  }

  function donnerCelleDuJour(etat: EtatDesCartes, jourReel: number, contexte: ContexteDePas): EtatDesCartes {
    let suivant: EtatDesCartes = { ...etat, dernierJourDeGain: jourReel };
    for (let reste = gainALaConnexion(etat.dernierJourDeGain, jourReel, lireNombre(p, 'cartes_par_jour')); reste > 0; reste--) {
      const carte = tirer(suivant, contexte);
      if (carte !== null) suivant = gagner(suivant, carte, contexte);
    }
    return suivant;
  }

  return {
    nom: MODULE_DES_CARTES,
    rythme: 'jour',
    etape: 'bots',
    etatInitial: (): EtatDesCartes => ({ gagnees: [], dernierJourDeGain: null, payees: [] }),
    // La première fois que le joueur fait ce dont parle une fiche.
    agir(recu, contexte) {
      const faites = new Set(contexte.lire<EtatDesForets>('forets').reussites.flatMap((nom) => OBJECTIFS_ATTEINTS_PAR[nom]!));
      return regles.cartes().reduce((etat, carte) => {
        const deja = etat.gagnees.includes(carte.fiche);
        return carte.action !== undefined && faites.has(carte.action) && carteGagnee('action_de_la_fiche', deja) ? gagner(etat, carte, contexte) : etat;
      }, recu as EtatDesCartes);
    },
    // Le contenu a été lu à la réception (lireCommandeDeCarte).
    appliquerCommande(recu, commandeRecue: CommandeDatee, contexte) {
      const etat = recu as EtatDesCartes;
      const commande = commandeRecue as unknown as CommandeDeCarte;
      if (regles.refus(commande, contexte.lire) !== null) return etat;
      if (commande.type === 'carte_du_jour') return donnerCelleDuJour(etat, commande.jourReel, contexte);
      const carte = regles.cartes().find((c) => c.fiche === commande.fiche)!;
      if (commande.type === 'acheter_une_carte') payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant: regles.prixCarte(carte.rarete), motif: { poste: 'achat_de_carte' } });
      return gagner(etat, carte, contexte);
    },
  };
}
