// Le joueur change la taille de la ligne de sa scierie (U-0070, D-0364).
//
// L'ancienne ligne tourne pendant le délai du dossier ICPE, puis la scierie s'arrête le temps de monter
// la nouvelle au même endroit. Ses séchoirs restent.

import { depuisEuros, type Centimes } from '../argent/argent';
import type { PartsDUneScierie } from '../economie/actifs';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';
import { delaiICPEMois, dossierICPEPourLeChangement, etatPendantLeChangementDeLigne, prixDuChangementDeLigne, puissancePourLeDossier, regimeICPE } from '../scierie/transformation';
import type { LireModule } from './commandes-de-foret';
import { MODULE_DU_PARC, type ChantierDeLigne, type EtatDuParc } from './exploitants';
import type { Scierie } from './monde';
import { uniformePour } from './ordres';
import type { TailleDeLigne } from './valeurs';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_SEMAINE = 7; // constante : calendrier

const enJours = (mois: number) => Math.round((mois * JOURS_PAR_AN) / MOIS_PAR_AN);

export const chantierDeLigne = (lire: LireModule, { rang }: Scierie): ChantierDeLigne | null => lire<EtatDuParc>(MODULE_DU_PARC).lignes[rang].chantier ?? null;

// Le montage de la nouvelle ligne occupe la place de l'ancienne.
export function estALArret(lire: LireModule, scierie: Scierie, jour: number): boolean {
  const chantier = chantierDeLigne(lire, scierie);
  return chantier !== null && jour > chantier.finDuDelaiLe && jour < chantier.enServiceLe;
}

export function creerChangementDeLigne(p: Parametres) {
  // Lu à l'usage : cette valeur privée peut manquer quand la partie s'assemble.
  const puissanceKw = (ligne: TailleDeLigne) => (lireValeur(p, 'catalogue_lignes') as Record<TailleDeLigne, { puissance_kw: number }>)[ligne].puissance_kw;
  const parts = lireTable(p, 'part_prix_scierie') as unknown as PartsDUneScierie;
  const prix = lireTable(p, 'prix_achat_neuf');
  const prixNeuf = (ligne: TailleDeLigne): Centimes => depuisEuros(valeurDeLaTable(prix, ligne, 'prix_achat_neuf'));
  const puissanceDUnSechoirKw = valeurDeLaTable(lireTable(p, 'puissance_equipements_kw'), 'sechoir', 'puissance_equipements_kw');
  const seuils = lireTable(p, 'seuils_icpe_kw') as { declaration: number; enregistrement: number };
  const { declaration, enregistrement, enregistrement_coderst: enregistrementCoderst } = lireTable(p, 'delai_mise_en_service_icpe_mois');
  const chanceCoderst = lireNombre(p, 'chance_coderst');
  const arretSemaines = lireNombre(p, 'duree_arret_changement_ligne_semaines');

  function delaiMois(scierie: Scierie, ligne: TailleDeLigne, tirage: number): number {
    if (!dossierICPEPourLeChangement(puissanceKw(scierie.ligne), puissanceKw(ligne))) return 0;
    const sechoirsKw = Array.from({ length: scierie.cellulesDeSechoir }, () => puissanceDUnSechoirKw);
    const regime = regimeICPE(puissancePourLeDossier(puissanceKw(ligne), sechoirsKw), seuils);
    return delaiICPEMois(regime, tirage, chanceCoderst, { declaration, enregistrement, enregistrementCoderst });
  }

  return {
    arretSemaines,

    prix(scierie: Scierie, ligne: TailleDeLigne): Centimes {
      const difference = prixNeuf(ligne) - prixNeuf(scierie.ligne);
      // Le fichier donne le bâtiment et le parc en une seule part.
      return prixDuChangementDeLigne(Math.round(prixNeuf(ligne) * parts.lignes), ligne === scierie.ligne, {
        batiment: Math.round(difference * parts.batiments_parc), parc: 0, terrain: Math.round(difference * parts.terrain),
      });
    },

    // Le plus court et le plus long, selon que le dossier passe ou non par la commission.
    delaisPossiblesMois: (scierie: Scierie, ligne: TailleDeLigne): [min: number, max: number] => [delaiMois(scierie, ligne, 1), delaiMois(scierie, ligne, 0)],

    ouvrirLeChantier(scierie: Scierie, ligne: TailleDeLigne, contexte: ContexteDePas): ChantierDeLigne {
      const dossierLe = contexte.jourDeJeu;
      const delaiJours = enJours(delaiMois(scierie, ligne, uniformePour(contexte, `icpe:${scierie.id}`)));
      const finDuDelaiLe = dossierLe + delaiJours;
      let enServiceLe = finDuDelaiLe + arretSemaines * JOURS_PAR_SEMAINE;
      while (etatPendantLeChangementDeLigne(false, dossierLe, delaiJours, arretSemaines, enServiceLe) !== 'nouvelle_ligne') enServiceLe += 1;
      return { ligne, finDuDelaiLe, enServiceLe };
    },
  };
}
