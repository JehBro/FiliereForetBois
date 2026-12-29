// Module « chaine_de_controle » : le certificat de l'entreprise du joueur (U-0137, D-0365).
//
// Il garde la mention « certifié » du bois que le joueur achète, qu'il le scie ou le revende. Un seul
// certificat couvre toute son entreprise. Il se paie chaque année : une cotisation selon le chiffre
// d'affaires bois des douze derniers mois, et l'audit à part.

import { depuisEuros, type Centimes } from '../argent/argent';
import { chiffreDAffairesCompte, cotisationChaineDeControle, coutAnnuelDeLaChaineDeControle, type TrancheDeCotisation } from '../marche/certification';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireValeur, type Parametres } from '../parametres';
import type { LireModule } from './commandes-de-foret';
import type { Monde } from './monde';
import { rangDuMois } from './mouvements-du-joueur';
import { annoncer, EXTERIEUR, payer, tresorerie, type EtatDeLEconomie, type Poste } from './ordres';

export const MODULE_DU_CERTIFICAT = 'chaine_de_controle';

export interface EtatDuCertificat {
  // null : l'entreprise n'est pas certifiée.
  certificat: { echeanceLe: number; arrete: boolean } | null;
}

export interface CommandeDeCertificat {
  type: 'certifier_l_entreprise' | 'arreter_le_certificat';
}

export type RefusDeCertificat = 'entreprise_deja_certifiee' | 'entreprise_pas_certifiee' | 'tresorerie_insuffisante';

export interface VueDuCertificat<D = number> {
  // La mention du bois acheté se garde jusque-là ; null sans certificat.
  jusquAu: D | null;
  arrete: boolean;
  chiffreDAffairesBoisCentimes: Centimes;
  cotisationCentimes: Centimes;
  auditCentimes: Centimes;
}

const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
// Ce que l'entreprise vend de bois : sur pied, rond ou scié.
const VENTES_DE_BOIS: Poste[] = ['vente_de_bois', 'vente_de_sciages', 'vente_de_connexes', 'vente_de_bois_abattu', 'vente_de_bois_d_industrie'];

export function lireCommandeDeCertificat(recu: unknown): CommandeDeCertificat | null {
  const { type } = (recu ?? {}) as { type?: unknown };
  return type === 'certifier_l_entreprise' || type === 'arreter_le_certificat' ? { type } : null;
}

export const entrepriseCertifiee = (lire: LireModule): boolean => lire<EtatDuCertificat>(MODULE_DU_CERTIFICAT).certificat !== null;

export function creerReglesDuCertificat(p: Parametres) {
  const bareme = lireValeur(p, 'bareme_contribution_chaine_controle') as TrancheDeCotisation[];
  const audit = depuisEuros(lireNombre(p, 'cout_audit_chaine_controle'));

  function chiffreDAffairesBois(lire: LireModule): Centimes {
    const { parMois } = lire<EtatDeLEconomie>('economie').mouvements;
    const dernierMois = parMois.reduce((dernier, { mois }) => Math.max(dernier, rangDuMois(mois)), 0);
    return chiffreDAffairesCompte(parMois.filter(({ poste }) => VENTES_DE_BOIS.includes(poste)).map(({ mois, poste, montant }) =>
      ({ montant, coupeSurPied: poste === 'vente_de_bois', ilYAMois: dernierMois - rangDuMois(mois) })));
  }
  const cotisation = (lire: LireModule): Centimes => cotisationChaineDeControle(chiffreDAffairesBois(lire) / CENTIMES_PAR_EURO, bareme);
  const coutDeLAnnee = (lire: LireModule): Centimes => coutAnnuelDeLaChaineDeControle(cotisation(lire), audit);

  return {
    coutDeLAnnee,

    refus({ type }: CommandeDeCertificat, disponible: Centimes, lire: LireModule): RefusDeCertificat | null {
      const { certificat } = lire<EtatDuCertificat>(MODULE_DU_CERTIFICAT);
      if (type === 'arreter_le_certificat') return certificat === null || certificat.arrete ? 'entreprise_pas_certifiee' : null;
      if (certificat !== null) return 'entreprise_deja_certifiee';
      return coutDeLAnnee(lire) > disponible ? 'tresorerie_insuffisante' : null;
    },

    vue(lire: LireModule): VueDuCertificat {
      const { certificat } = lire<EtatDuCertificat>(MODULE_DU_CERTIFICAT);
      return { jusquAu: certificat?.echeanceLe ?? null, arrete: certificat?.arrete ?? false, chiffreDAffairesBoisCentimes: chiffreDAffairesBois(lire), cotisationCentimes: cotisation(lire), auditCentimes: audit };
    },
  };
}

export function creerChaineDeControle(monde: () => Monde, p: Parametres, disponible: (lire: LireModule) => Centimes): ModuleDuNoyau {
  const regles = creerReglesDuCertificat(p);

  function payerLAnnee(contexte: ContexteDePas): EtatDuCertificat {
    payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant: regles.coutDeLAnnee(contexte.lire), motif: { poste: 'chaine_de_controle' } });
    return { certificat: { echeanceLe: contexte.jourDeJeu + JOURS_PAR_AN, arrete: false } };
  }

  // Comme pour une forêt : il repart pour un an, sauf si le joueur l'arrête ou ne peut plus payer.
  function renouveler(etat: EtatDuCertificat, contexte: ContexteDePas): EtatDuCertificat {
    const { certificat } = etat;
    if (certificat === null || certificat.echeanceLe > contexte.jourDeJeu) return etat;
    if (!certificat.arrete && regles.coutDeLAnnee(contexte.lire) <= tresorerie(contexte, monde(), monde().joueur)) return payerLAnnee(contexte);
    annoncer(contexte, { unite: null, nom: certificat.arrete ? 'certificat_termine' : 'certificat_impaye' });
    return { certificat: null };
  }

  return {
    nom: MODULE_DU_CERTIFICAT,
    rythme: 'jour',
    // Avant les achats et les ventes du jour.
    etape: 'bots',
    etatInitial: (): EtatDuCertificat => ({ certificat: null }),
    agir: (etat, contexte) => renouveler(etat as EtatDuCertificat, contexte),
    // Le contenu a été lu à la réception (lireCommandeDeCertificat).
    appliquerCommande(recu, commande: CommandeDatee, contexte) {
      const etat = recu as EtatDuCertificat;
      const demande = commande as unknown as CommandeDeCertificat;
      if (regles.refus(demande, disponible(contexte.lire), contexte.lire) !== null) {
        annoncer(contexte, { unite: null, nom: 'commande_sans_effet' });
        return etat;
      }
      if (demande.type === 'arreter_le_certificat') return { certificat: { ...etat.certificat!, arrete: true } };
      annoncer(contexte, { unite: null, nom: 'entreprise_certifiee' });
      return payerLAnnee(contexte);
    },
  };
}
