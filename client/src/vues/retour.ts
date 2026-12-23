// Le retour en jeu : rattrapage, puis résumé de l'absence (V10, D-0268 points 1 et 2, U-0105).

import type { DateDeJeu } from './bassin';
import { dateEnClair } from './bassin';
import { estUnGrandEvenement, niveauDe, nomDeLaParcelle, phraseDeLEvenement, type Evenement } from './evenements';
import { ecart, ecartEnPourCent, montantExact } from './montants';

interface Fortune {
  tresorerieCentimes: number;
  valeurNetteCentimes: number;
}

export interface Retour {
  depuis: DateDeJeu;
  moisRattrapes: number;
  moisTotal: number;
  avant: Fortune;
  maintenant: Fortune;
  // Les plus récents d'abord.
  evenements: Evenement[];
}

const LIGNES_DU_RESUME = 5; // D-0268 point 2

export interface LigneDuResume {
  texte: string;
  evenement: Evenement | null;
}

export const ligneDUnEvenement = (e: Evenement) => `${dateEnClair(e.jour)}, ${nomDeLaParcelle(e.unite).toLowerCase()} : ${phraseDeLEvenement(e.nom, e.montant)}`;

function ligneDArgent(nom: string, avant: number, maintenant: number): LigneDuResume {
  const pourCent = ecartEnPourCent(avant, maintenant);
  const variation = avant === maintenant ? 'inchangée' : `${ecart(maintenant - avant)}${pourCent === null ? '' : `, ${pourCent}`}`;
  return { texte: `${nom} : ${montantExact(maintenant)} (${variation})`, evenement: null };
}

// L'argent d'abord, puis ce qui attend une décision, puis les autres grands événements.
export function resumeDuRetour({ avant, maintenant, evenements }: Retour): LigneDuResume[] {
  const grands = grandsEvenements(evenements);
  const attendus = grands.filter((e) => niveauDe(e.nom) !== 'information');
  const ordonnes = [...attendus, ...grands.filter((e) => !attendus.includes(e))];
  const argent = [
    ligneDArgent('Trésorerie', avant.tresorerieCentimes, maintenant.tresorerieCentimes),
    ligneDArgent('Valeur nette', avant.valeurNetteCentimes, maintenant.valeurNetteCentimes),
  ];
  return [...argent, ...ordonnes.slice(0, LIGNES_DU_RESUME - argent.length).map((evenement) => ({ texte: ligneDUnEvenement(evenement), evenement }))];
}

export const grandsEvenements = (evenements: Evenement[]): Evenement[] => evenements.filter(estUnGrandEvenement);

export const phraseDuRattrapage = ({ moisRattrapes, moisTotal }: Retour) => `Mois rattrapés : ${moisRattrapes} sur ${moisTotal}`;

export function lienVersLeJournal({ evenements }: Retour): string {
  return evenements.length === 0 ? 'Voir le journal' : `Tout voir dans le journal (${evenements.length} événement${evenements.length > 1 ? 's' : ''})`;
}

// D-0253 P4 : après le résumé, la carte va à ce qui presse le plus. null : rien ne presse.
export function parcelleQuiPresse({ evenements }: Retour): number | null {
  return evenements.find((e) => niveauDe(e.nom) !== 'information')?.unite ?? null;
}
