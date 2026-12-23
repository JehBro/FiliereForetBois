// Panneau de parcelle (V2) : D-0169 N1, D-0265, U-0097.

export interface ParcelleVue {
  id: string;
  type: string;
  essences: Record<string, number>; // essence → volume en m³
  volumeM3: number;
  volumesParClasseDeDiametre: Record<string, number>; // classe → m³
  qualite: string;
  ageOuCapital: number;
  station: string;
  surfaceHa: number;
  sectionCadastrale: string;
  proprietaire: string;
  fonds: string;
  desserte: string;
  servitudesEtProtections: string[];
  documentDeGestion: string;
  certification: string;
  assurance: string;
  obligations: string[];
  activitePrincipale: string;
  valeurCentimes: number;
  horsMarche?: boolean;
}

export function panneauParcelle(p: ParcelleVue) {
  return {
    forestier: {
      type: p.type,
      essences: Object.keys(p.essences),
      volumeM3: p.volumeM3,
      diametres: { ...p.volumesParClasseDeDiametre },
      qualite: p.qualite,
      ageOuCapital: p.ageOuCapital,
      station: p.station,
    },
    foncier: {
      surfaceHa: p.surfaceHa,
      sectionCadastrale: p.sectionCadastrale,
      proprietaire: p.proprietaire,
      fonds: p.fonds,
      desserte: p.desserte,
      servitudesEtProtections: [...p.servitudesEtProtections],
      documentDeGestion: p.documentDeGestion,
    },
    certification: p.certification,
    assurance: p.assurance,
    obligations: [...p.obligations],
    activitePrincipale: p.activitePrincipale,
    horsMarche: p.horsMarche ?? false, // D-0083 : une forêt de protection ne se vend pas
  };
}

export interface FicheSuccincte {
  surfaceHa: number;
  type: string;
  essencePrincipale: string;
  classeDAgeOuDeCapital: string;
  classeDExploitabilite: string;
}

// D-0302 : sans expertise, ni volume ni diamètres, même pour ses propres parcelles.
export function ficheSansExpertise(etat: FicheSuccincte): FicheSuccincte {
  const { surfaceHa, type, essencePrincipale, classeDAgeOuDeCapital, classeDExploitabilite } = etat;
  return { surfaceHa, type, essencePrincipale, classeDAgeOuDeCapital, classeDExploitabilite };
}

export function ageDeLExpertise(jourDeLExpertise: number, aujourdhui: number): number {
  return aujourdhui - jourDeLExpertise;
}

function somme(valeurs: number[]): number {
  return valeurs.reduce((total, v) => total + v, 0);
}

// Additionne des tables clé par clé.
function sommeParCle(tables: Record<string, number>[]): Record<string, number> {
  const total: Record<string, number> = {};
  for (const table of tables) {
    for (const [cle, valeur] of Object.entries(table)) total[cle] = (total[cle] ?? 0) + valeur;
  }
  return total;
}

// D-0169 N1 : plusieurs parcelles sélectionnées, le panneau agrège.
export function agregerParcelles(parcelles: ParcelleVue[]) {
  const volumesParEssence = sommeParCle(parcelles.map((p) => p.essences));
  const volumeDesEssences = somme(Object.values(volumesParEssence));
  const partsParEssence = Object.fromEntries(
    Object.entries(volumesParEssence).map(([essence, volume]) => [essence, volumeDesEssences === 0 ? 0 : volume / volumeDesEssences]),
  );
  return {
    nombre: parcelles.length,
    surfaceHa: somme(parcelles.map((p) => p.surfaceHa)),
    volumeM3: somme(parcelles.map((p) => p.volumeM3)),
    valeurCentimes: somme(parcelles.map((p) => p.valeurCentimes)),
    partsParEssence,
    volumesParClasseDeDiametre: sommeParCle(parcelles.map((p) => p.volumesParClasseDeDiametre)),
    obligations: [...new Set(parcelles.flatMap((p) => p.obligations))],
  };
}

export interface DecisionProposee {
  nom: string;
  coutCentimes?: number;
  effetAttendu?: string;
}

export type DecisionAffichee = Required<DecisionProposee>;

// U-0097 : une décision sans coût ou sans effet attendu n'est pas proposée à la validation.
export function decisionsAffichables(decisions: DecisionProposee[]): DecisionAffichee[] {
  return decisions.filter((d): d is DecisionAffichee => d.coutCentimes !== undefined && d.effetAttendu !== undefined);
}
