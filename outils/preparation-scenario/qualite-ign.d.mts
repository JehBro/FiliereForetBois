export type QualiteIgn = 'S+' | 'S1' | 'S2' | 'BI';
export type ClasseDuJeu = 'Q1' | 'Q2' | 'Q3' | 'bois_industrie';
export const CLASSES_DU_JEU: ClasseDuJeu[];
export function classeDuJeu(qualite: QualiteIgn): ClasseDuJeu;
export function repartitionRetenue<R>(placettesDansLaRegion: number, repartitionRegion: R, repartitionFrance: R, seuilPlacettes: number): R;
export function qualiteJugee(circonferenceM: number): boolean;
