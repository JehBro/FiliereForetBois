// Charte visuelle (D-0275) et accessibilité (D-0169 N7) : rien par la seule couleur.

export interface IndicationVisuelle {
  couleur: string;
  libelle: string;
  icone?: string;
}

export type NiveauDAlerte = 'urgent' | 'a_surveiller' | 'information';

// Palette Okabe-Ito (S-0337), icônes Lucide (S-0338).
const ALERTES: Record<NiveauDAlerte, IndicationVisuelle> = {
  urgent: { couleur: '#D55E00', libelle: 'Urgent', icone: 'triangle-alert' },
  a_surveiller: { couleur: '#E69F00', libelle: 'À surveiller', icone: 'eye' },
  information: { couleur: '#0072B2', libelle: 'Information', icone: 'info' },
};

export function indicationDAlerte(niveau: NiveauDAlerte): IndicationVisuelle {
  return ALERTES[niveau];
}

// D-0253 : urgent au bandeau et en pastille, à surveiller en pastille, information au journal.
const AFFICHAGE_DE_L_ALERTE: Record<NiveauDAlerte, ('bandeau' | 'pastille' | 'journal')[]> = {
  urgent: ['bandeau', 'pastille'],
  a_surveiller: ['pastille'],
  information: ['journal'],
};

export function affichageDUneAlerte(niveau: NiveauDAlerte): ('bandeau' | 'pastille' | 'journal')[] {
  return [...AFFICHAGE_DE_L_ALERTE[niveau]];
}

export type ClasseDeQualite = 'Q1' | 'Q2' | 'Q3' | 'rebut';

const QUALITES: Record<ClasseDeQualite, IndicationVisuelle> = {
  Q1: { couleur: '#009E73', libelle: 'Qualité 1' },
  Q2: { couleur: '#56B4E9', libelle: 'Qualité 2' },
  Q3: { couleur: '#E69F00', libelle: 'Qualité 3' },
  rebut: { couleur: '#000000', libelle: 'Bois d’industrie' },
};

export function indicationDeClasseDeQualite(classe: ClasseDeQualite): IndicationVisuelle {
  return QUALITES[classe];
}

// D-0274 : trois tailles de texte, en multiple de la taille normale.
export function taillesDeTexte(): number[] {
  return [1, 1.25, 1.5];
}

// Contraste WCAG 2.2 (S-0335, S-0336) : formules de la norme.
const SEUIL_TEXTE = 4.5;
const SEUIL_GRAND_TEXTE_OU_COMPOSANT = 3;

function luminanceRelative(couleur: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(couleur)) throw new RangeError(`couleur refusée : ${couleur}`);
  const [r, v, b] = [1, 3, 5].map((debut) => {
    const canal = parseInt(couleur.slice(debut, debut + 2), 16) / 255;
    return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
}

export function rapportDeContraste(couleurTexte: string, couleurFond: string): number {
  const [sombre, claire] = [luminanceRelative(couleurTexte), luminanceRelative(couleurFond)].sort((a, b) => a - b);
  return (claire + 0.05) / (sombre + 0.05);
}

export function contrasteSuffisant(couleurTexte: string, couleurFond: string, grandTexteOuComposant: boolean): boolean {
  return rapportDeContraste(couleurTexte, couleurFond) >= (grandTexteOuComposant ? SEUIL_GRAND_TEXTE_OU_COMPOSANT : SEUIL_TEXTE);
}
