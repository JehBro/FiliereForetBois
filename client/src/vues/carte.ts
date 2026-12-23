// Contenu de la carte (V1) : niveaux de zoom, calques, arbres affichés.

export type NiveauDeZoom = 'bassin' | 'massif' | 'unite_de_gestion';

// `seuils_zoom` (D-0195) : distances de caméra où l'on change de niveau.
export interface SeuilsZoom {
  bassinAuDelaDe: number;
  massifAuDelaDe: number;
}

export type Calque =
  | 'massifs'
  | 'grandes_routes'
  | 'villes'
  | 'zones_activite'
  | 'usines'
  | 'depots'
  | 'flux_de_bois'
  | 'proprietes'
  | 'unites_de_gestion'
  | 'series'
  | 'routes_forestieres'
  | 'pistes'
  | 'places_de_depot'
  | 'zonage'
  | 'arbres'
  | 'chantiers'
  | 'ornieres';

// D-0036 : aucun camion animé, à aucune échelle ; le calque n'existe donc pas.
const CALQUES: Record<NiveauDeZoom, Calque[]> = {
  bassin: ['massifs', 'grandes_routes', 'villes', 'zones_activite', 'usines', 'depots'],
  massif: ['proprietes', 'unites_de_gestion', 'series', 'routes_forestieres', 'pistes', 'places_de_depot', 'zonage'],
  unite_de_gestion: ['arbres', 'chantiers', 'ornieres'],
};

export function niveauDeZoom(distanceCamera: number, seuils: SeuilsZoom): NiveauDeZoom {
  if (distanceCamera > seuils.bassinAuDelaDe) return 'bassin';
  return distanceCamera > seuils.massifAuDelaDe ? 'massif' : 'unite_de_gestion';
}

// D-0195 : les flux de bois sont une option du bassin.
export function calquesVisibles(niveau: NiveauDeZoom, options: { fluxDeBois?: boolean } = {}): Calque[] {
  const calques = [...CALQUES[niveau]];
  if (niveau === 'bassin' && options.fluxDeBois) calques.push('flux_de_bois');
  return calques;
}

export type ObjetCliquable = 'parcelle' | 'serie' | 'scierie' | 'depot';
export type Panneau = 'panneau_parcelle_ou_serie' | 'panneau_scierie' | 'panneau_depot';

const PANNEAU_DE_L_OBJET: Record<ObjetCliquable, Panneau> = {
  parcelle: 'panneau_parcelle_ou_serie',
  serie: 'panneau_parcelle_ou_serie',
  scierie: 'panneau_scierie',
  depot: 'panneau_depot',
};

// D-0123 : un clic sur un objet ouvre son panneau.
export function panneauOuvertPar(objet: ObjetCliquable): Panneau {
  return PANNEAU_DE_L_OBJET[objet];
}

// D-0276 : hauteur et écartement des arbres en six étapes.
export function stadesVisibles(): string[] {
  return ['semis', 'fourre', 'perchis', 'jeune_futaie', 'futaie_adulte', 'gros_bois'];
}

// D-0276 : un arbre affiché pour un nombre fixe de tiges, avec un plafond par parcelle.
export function arbresAffiches(tiges: number, tigesParArbreAffiche: number, plafondParParcelle: number): number {
  return Math.min(plafondParParcelle, Math.round(tiges / tigesParArbreAffiche));
}

// D-0254 : le repère pulse doucement, jamais plus de 3 fois par seconde (S-0325) ; il
// reste affiché, fixe, si le joueur a coupé l'animation.
const PULSATIONS_PAR_SECONDE = 1;

export function pulsationsParSecondeDuRepere(animationCoupeeDansLeCompte: boolean): number {
  return animationCoupeeDansLeCompte ? 0 : PULSATIONS_PAR_SECONDE;
}
