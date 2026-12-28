// Emprunt, saisie et filet de relance (D-0064, U-0041).
//
// L'emprunt est plafonné par la valeur des actifs (plafond_emprunt). En cas de
// défaut, les actifs sont saisis dans l'ordre donné, avec une décote, jusqu'à
// couvrir l'impayé. La relance n'est possible ni sous dette, ni s'il reste de quoi vendre.

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { puissance } from '../calcul/fonctions';
import { lireEntier, lireNombre, lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';

export interface ActifSaisissable {
  id: number;
  valeurCentimes: number;
}

export interface SituationPourRelance {
  tresorerieCentimes: number;
  detteCentimes: number;
  actifsVendables: number;
  relancesDejaRecues: number;
}

export interface ParametresRelance {
  seuilRelanceCentimes: number;
  nbRelancesMax: number;
}

export function emprunter(detteCentimes: number, montantCentimes: number, valeurActifsCentimes: number, plafondEmprunt: number): number {
  if (!Number.isSafeInteger(montantCentimes) || montantCentimes <= 0) throw new RangeError(`emprunt refusé : ${montantCentimes}`);
  const plafond = appliquerTaux(valeurActifsCentimes, tauxEnDixMilliemes(plafondEmprunt));
  const nouvelleDette = detteCentimes + montantCentimes;
  if (nouvelleDette > plafond) {
    throw new RangeError(`emprunt refusé : la dette passerait à ${nouvelleDette} centimes, au-delà du plafond de ${plafond}`);
  }
  return nouvelleDette;
}

// D-0331 P8 : la vente d'un bien gagé rembourse d'abord le prêt ; ce qu'elle ne couvre pas reste dû.
export function reventeDUnCamionGage(prixDeVente: Centimes, resteDuPret: Centimes): { remboursementDuPret: Centimes; auVendeur: Centimes; pretEncoreDu: Centimes } {
  const remboursementDuPret = Math.min(prixDeVente, resteDuPret);
  return { remboursementDuPret, auVendeur: prixDeVente - remboursementDuPret, pretEncoreDu: resteDuPret - remboursementDuPret };
}

// D-0256 : l'emprunt qui sert à acheter un actif est gagé sur lui : le plafond compte
// l'actif acheté en plus de ceux déjà détenus.
export function emprunterPourAcheter(
  detteCentimes: Centimes,
  montantCentimes: Centimes,
  valeurActifsCentimes: Centimes,
  prixDeLActifCentimes: Centimes,
  plafondEmprunt: number,
): Centimes {
  if (!Number.isSafeInteger(prixDeLActifCentimes) || prixDeLActifCentimes <= 0) {
    throw new RangeError(`prix de l'actif refusé : ${prixDeLActifCentimes}`);
  }
  return emprunter(detteCentimes, montantCentimes, valeurActifsCentimes + prixDeLActifCentimes, plafondEmprunt);
}

const MOIS_PAR_AN = 12; // constante : calendrier

// U-0049 : échéances constantes, une par mois ; le taux du mois est le douzième du taux annuel.
export function mensualite(montantCentimes: Centimes, tauxAnnuel: number, dureeAnnees: number): Centimes {
  const nombre = dureeAnnees * MOIS_PAR_AN;
  const taux = tauxAnnuel / MOIS_PAR_AN;
  if (taux === 0) return Math.round(montantCentimes / nombre);
  return Math.round((montantCentimes * taux) / (1 - puissance(1 + taux, -nombre)));
}

// L'ordre et la décote de saisie sont des PARAMÈTRES « à proposer » (D-0064).
export function saisir(
  actifs: ActifSaisissable[],
  impayeCentimes: number,
  decoteSaisie: number,
  ordre: number[],
): { saisis: number[]; produitCentimes: number } {
  const decote = tauxEnDixMilliemes(decoteSaisie);
  const saisis: number[] = [];
  let produitCentimes = 0;
  for (const id of ordre) {
    if (produitCentimes >= impayeCentimes) break;
    const actif = actifs.find((a) => a.id === id);
    if (actif === undefined) throw new RangeError(`actif à saisir inconnu : ${id}`);
    saisis.push(id);
    produitCentimes += actif.valeurCentimes - appliquerTaux(actif.valeurCentimes, decote);
  }
  return { saisis, produitCentimes };
}

export function relancePossible(situation: SituationPourRelance, parametres: ParametresRelance): boolean {
  return (
    situation.tresorerieCentimes < parametres.seuilRelanceCentimes &&
    situation.detteCentimes === 0 &&
    situation.actifsVendables === 0 &&
    situation.relancesDejaRecues < parametres.nbRelancesMax
  );
}

// D-0091 : l'argent d'une vente arrive avec un délai propre au type de vente.
export function jourDePaiement(jourDeVente: number, typeDeVente: string, delaisJours: Record<string, number>): number {
  const delai = delaisJours[typeDeVente];
  if (delai === undefined) throw new RangeError(`type de vente sans délai de paiement : ${typeDeVente}`);
  return jourDeVente + delai;
}

// ------------------------------------------------------------ valeurs de D-0246 P8

export type CategorieSaisissable = 'stock' | 'camion' | 'machines' | 'depot' | 'ligne_scierie' | 'foret';

// Le fichier écrit « stocks » ce que le jeu appelle « stock ».
const CATEGORIE_DU_FICHIER: Record<string, CategorieSaisissable> = {
  stocks: 'stock',
  camion: 'camion',
  machines: 'machines',
  depot: 'depot',
  ligne_scierie: 'ligne_scierie',
  foret: 'foret',
};

const MOITIE = 0.5; // constante : la marche du taux monte ou baisse à pile ou face (D-0246 P8)

export function creerFinances(parametres: Parametres) {
  const seuilRelance = lireNombre(parametres, 'seuil_relance');
  const montantRelance = lireNombre(parametres, 'montant_relance');
  const nbRelancesMax = lireEntier(parametres, 'nb_relances_max');
  const ordre = (lireValeur(parametres, 'ordre_saisie') as string[]).map((nom) => {
    const categorie = CATEGORIE_DU_FICHIER[nom];
    if (categorie === undefined) throw new Error(`paramètre « ordre_saisie » : catégorie inconnue « ${nom} »`);
    return categorie;
  });
  const marche = lireTable(parametres, 'scenario_taux');
  const pas = valeurDeLaTable(marche, 'pas_par_an', 'scenario_taux');
  const minimum = valeurDeLaTable(marche, 'minimum', 'scenario_taux');
  const maximum = valeurDeLaTable(marche, 'maximum', 'scenario_taux');

  return {
    // Seuil et montant en part du crédit initial ; nombre de relances au plus.
    parametresDeRelance(creditInitialCentimes: Centimes): ParametresRelance & { montantCentimes: Centimes } {
      return {
        seuilRelanceCentimes: appliquerTaux(creditInitialCentimes, tauxEnDixMilliemes(seuilRelance)),
        nbRelancesMax,
        montantCentimes: appliquerTaux(creditInitialCentimes, tauxEnDixMilliemes(montantRelance)),
      };
    },

    // Rend les ids dans l'ordre de saisie ; à catégorie égale, l'ordre reçu (A-0003 : tri stable).
    ordreDeSaisie(actifs: { id: number; categorie: CategorieSaisissable }[]): number[] {
      const rang = (c: CategorieSaisissable) => {
        const r = ordre.indexOf(c);
        if (r < 0) throw new Error(`catégorie absente de ordre_saisie : ${c}`);
        return r;
      };
      return [...actifs].sort((a, b) => rang(a.categorie) - rang(b.categorie)).map((a) => a.id);
    },

    // Marche aléatoire du taux, bornée par scenario_taux.
    tauxDeLAnneeSuivante(taux: number, tirage: number): number {
      const suivant = tirage < MOITIE ? taux - pas : taux + pas;
      return Math.min(maximum, Math.max(minimum, suivant));
    },
  };
}
