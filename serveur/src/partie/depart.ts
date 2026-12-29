// Le départ d'une partie, choisi au premier lancement (V16 : D-0252, D-0263, D-0278, D-0286).
//
// Le métier ne règle que les objectifs affichés : le joueur reste investisseur libre
// (D-0024). La région désigne le bassin de la partie.

import { depuisEuros, type Centimes } from '../../../noyau/src/argent/argent';
import { valeurDeLaTable, lireNombre, lireTable, lireTexte, lireValeur, type Parametres } from '../../../noyau/src/parametres/lecture';
import { REGION_DU_SCENARIO, scenariosJouables, TERRITOIRE_DU_SCENARIO, type NomDeScenario } from '../../../noyau/src/partie-assemblee/depart-du-scenario';

const ENTREES = ['metier', 'tutoriel', 'carte_libre', 'scenario'] as const;
const METIERS = ['proprietaire', 'exploitant', 'transporteur', 'scieur', 'negociant'] as const;
const RELIEFS = ['plaine', 'colline', 'montagne'] as const;

export type Entree = (typeof ENTREES)[number];
export type Metier = (typeof METIERS)[number];

// Les objectifs suivis (V17, D-0266) : ceux d'un métier, ceux de la carte libre, ou les étapes du
// tutoriel guidé (D-0252).
export type Piste = Metier | 'commune' | 'tutoriel';

export function lirePiste(recu: unknown): Piste | null {
  if (typeof recu !== 'object' || recu === null) return null;
  const { piste } = recu as Record<string, unknown>;
  return [...METIERS, 'commune' as const, 'tutoriel' as const].find((p) => p === piste) ?? null;
}

export interface Depart {
  entree: Entree;
  // Seulement pour l'entrée « metier ».
  metier: Metier | null;
  region: string;
  // Seulement pour l'entrée « scenario » (U-0088).
  scenario?: NomDeScenario;
}

// Le bassin d'une partie : celui de sa région, ou le vrai territoire de son scénario (D-0196).
export const bassinDuDepart = ({ region, scenario }: Pick<Depart, 'region' | 'scenario'>): string =>
  scenario === undefined ? region : TERRITOIRE_DU_SCENARIO[scenario];

// Un achat par emprunt au plafond autorisé (D-0256, D-0261).
export interface AchatDeDepart {
  prix: Centimes;
  apport: Centimes;
  emprunt: Centimes;
  reste: Centimes;
}

export interface RegionProposee {
  id: string;
  partBoisee: number;
  relief: Record<(typeof RELIEFS)[number], number>;
  scieries: number;
}

// Ce que l'écran affiche : des chiffres publics du fichier de paramètres, rien de la partie.
export interface PropositionDeDepart {
  creditInitial: Centimes;
  camion: AchatDeDepart;
  petiteScierie: AchatDeDepart;
  regions: RegionProposee[];
  scenarios: NomDeScenario[];
}

export function propositionDeDepart(p: Parametres): PropositionDeDepart {
  const prix = lireTable(p, 'prix_achat_neuf');
  return {
    creditInitial: depuisEuros(lireNombre(p, 'credit_initial')),
    camion: achatAvecEmprunt(p, valeurDeLaTable(prix, 'camion', 'prix_achat_neuf')),
    petiteScierie: achatAvecEmprunt(p, valeurDeLaTable(prix, 'petite_ruban', 'prix_achat_neuf')),
    regions: regionsJouables(p).map((id) => regionProposee(p, id)),
    scenarios: scenariosJouables(p),
  };
}

// Le contenu vient du navigateur : rien n'est cru sur parole. Rend null si le choix ne tient pas.
export function lireDepart(recu: unknown, p: Parametres): Depart | null {
  if (typeof recu !== 'object' || recu === null) return null;
  const { entree, metier, region, scenario } = recu as Record<string, unknown>;
  const entreeChoisie = ENTREES.find((e) => e === entree);
  const metierChoisi = METIERS.find((m) => m === metier) ?? null;
  if (entreeChoisie === undefined) return null;
  // La même pour tous (D-0286, D-0288 P10).
  if (entreeChoisie === 'tutoriel') return { entree: entreeChoisie, metier: null, region: lireTexte(p, 'region_tutoriel') };
  if (entreeChoisie === 'scenario') {
    const choisi = scenariosJouables(p).find((nom) => nom === scenario);
    return choisi === undefined ? null : { entree: entreeChoisie, metier: null, region: REGION_DU_SCENARIO[choisi], scenario: choisi };
  }
  const regionChoisie = regionsJouables(p).find((r) => r === region);
  if (regionChoisie === undefined) return null;
  if (entreeChoisie !== 'metier') return { entree: entreeChoisie, metier: null, region: regionChoisie };
  return metierChoisi === null ? null : { entree: entreeChoisie, metier: metierChoisi, region: regionChoisie };
}

export function pisteDeDepart({ entree, metier }: Depart): Piste {
  return entree === 'tutoriel' ? 'tutoriel' : (metier ?? 'commune');
}

// D-0256 : le plafond d'emprunt compte l'actif acheté avec ce prêt.
function achatAvecEmprunt(p: Parametres, prixEnEuros: number): AchatDeDepart {
  const prix = depuisEuros(prixEnEuros);
  const emprunt = Math.floor(prix * lireNombre(p, 'plafond_emprunt'));
  const apport = prix - emprunt;
  return { prix, apport, emprunt, reste: depuisEuros(lireNombre(p, 'credit_initial')) - apport };
}

function regionsJouables(p: Parametres): string[] {
  const liste = lireValeur(p, 'regions_jouables');
  if (!Array.isArray(liste) || !liste.every((r) => typeof r === 'string')) {
    throw new Error('paramètre « regions_jouables » : une liste d\'identifiants est attendue');
  }
  return liste;
}

function regionProposee(p: Parametres, id: string): RegionProposee {
  const relief = (lireValeur(p, 'relief_region') as Record<string, Record<string, number>>)[id];
  if (relief === undefined) throw new Error(`paramètre « relief_region » : pas de valeur pour « ${id} »`);
  const part = (nom: (typeof RELIEFS)[number]) => valeurDeLaTable(relief, nom, 'relief_region');
  return {
    id,
    partBoisee: valeurDeLaTable(lireTable(p, 'taux_boisement_region'), id, 'taux_boisement_region'),
    relief: { plaine: part('plaine'), colline: part('colline'), montagne: part('montagne') },
    scieries: valeurDeLaTable(lireTable(p, 'scieries_bots_par_bassin'), id, 'scieries_bots_par_bassin'),
  };
}
