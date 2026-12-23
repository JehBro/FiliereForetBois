// Ce que dit la fiche d'une parcelle (V2, D-0265) : textes et nombres, sans dessin.

import type { VueDeParcelle as VueDuNoyau } from '../../../noyau/src/partie-assemblee/vue-des-parcelles';
import { dateEnClair, nombreHa, type DateDeJeu } from './bassin';

// Le serveur date les ventes dans le calendrier du joueur.
export type VueDeParcelle = Omit<VueDuNoyau, 'ventes'> & { ventes: DateDeJeu[] };

export type Ligne = [intitule: string, valeur: string];

const ESSENCES: Record<string, string> = {
  epicea: 'Épicéa', sapin: 'Sapin', autres_resineux: 'Autres résineux', douglas: 'Douglas', meleze: 'Mélèze',
  pin_maritime: 'Pin maritime', pin_sylvestre: 'Pin sylvestre', pin_laricio: 'Pin laricio', autres_pins: 'Autres pins',
  chene_rouvre: 'Chêne rouvre', chene_pedoncule: 'Chêne pédonculé', chene_pubescent: 'Chêne pubescent', chataignier: 'Châtaignier',
  frene: 'Frêne', hetre: 'Hêtre', peuplier: 'Peuplier', charme: 'Charme', autres_feuillus: 'Autres feuillus',
};

const DOCUMENTS: Record<VueDuNoyau['documentDeGestion'], string> = {
  amenagement: 'Aménagement de forêt publique',
  psg: 'Plan simple de gestion obligatoire',
  aucun: 'Aucun obligatoire',
};

const nombre = (v: number, decimales = 0) => v.toLocaleString('fr-FR', { maximumFractionDigits: decimales });

export function nomDeLEssence(essence: string): string {
  return ESSENCES[essence] ?? essence;
}

// Deux chiffres significatifs suffisent à une estimation : « 1 234 m³ » ferait croire à
// une mesure exacte.
export function volumeEstime(m3: number): string {
  if (m3 < 1) return 'moins de 1 m³';
  const pas = 10 ** Math.max(0, Math.floor(Math.log10(m3)) - 1);
  return `${nombre(Math.round(m3 / pas) * pas)} m³`;
}

export function montantEstime(centimes: number): string {
  const euros = centimes / 100;
  const pas = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, euros))) - 1);
  return `${nombre(Math.round(euros / pas) * pas)} €`;
}

export const enPourCent = (part: number): string => {
  if (part > 0 && part < 0.01) return 'moins de 1 %';
  return `${nombre(part * 100)} %`;
};

// D-0265 point 2 : l'âge en grand ; le capital sur pied pour une forêt sans âge.
export function chiffreEnGrand(p: VueDeParcelle): Ligne {
  if (p.ageAns === null) return ['Bois sur pied par hectare', volumeEstime(p.volumeM3Ha)];
  return ['Âge du peuplement', p.ageAns < 1 ? 'moins d’un an' : `${p.ageAns} an${p.ageAns > 1 ? 's' : ''}`];
}

export function volumes(p: VueDeParcelle): Ligne[] {
  const total: Ligne = ['Bois sur pied', volumeEstime(p.volumeM3)];
  const parHectare: Ligne[] = p.ageAns === null ? [] : [['Par hectare', volumeEstime(p.volumeM3Ha)]];
  return [total, ...parHectare, ['Valeur du bois sur pied', montantEstime(p.valeurDuBoisCentimes)]];
}

export function phraseDeMarge(p: VueDeParcelle): string {
  return `Volumes estimés à vue, à ${enPourCent(p.marge)} près environ. Le vrai volume ne se connaît qu’à la coupe.`;
}

export function foncier(p: VueDeParcelle, nomDeLaDesserte: string): Ligne[] {
  return [
    ['Surface', nombreHa(p.surfaceHa)],
    ['Propriétaire', p.publique ? 'Forêt publique' : 'Propriétaire privé'],
    ['Desserte', nomDeLaDesserte],
    ['Débardage', p.debardage === 'cable' ? 'Au câble, pente trop forte' : 'Au tracteur ou au porteur'],
    ['Document de gestion', DOCUMENTS[p.documentDeGestion]],
  ];
}

// Ce qui se passe aujourd'hui, puis les coupes vendues depuis un an.
export function historique(p: VueDeParcelle): string[] {
  const enCours: string[] = [];
  if (p.chantier !== null) enCours.push(`Coupe vendue, encore ${volumeEstime(p.chantier.resteM3)} à sortir.`);
  if (p.enVente !== null) {
    enCours.push(`Coupe en vente ${p.enVente.enSeance ? 'à la prochaine séance' : 'de gré à gré'} : ${volumeEstime(p.enVente.volumeAnnonceM3)} annoncés.`);
  }
  const passees = [...p.ventes].reverse().map((date) => `${dateEnClair(date)} : coupe vendue sur pied.`);
  return [...enCours, ...passees];
}

export interface Total {
  volumeM3: number;
  valeurCentimes: number;
  classes: string[];
  volumesParClasseM3: number[];
  essences: { essence: string; part: number }[];
}

// D-0169 : le panneau additionne plusieurs parcelles.
export function additionner(parcelles: VueDeParcelle[]): Total {
  const volumeM3 = parcelles.reduce((s, p) => s + p.volumeM3, 0);
  const parEssence = new Map<string, number>();
  for (const p of parcelles) for (const e of p.essences) parEssence.set(e.essence, (parEssence.get(e.essence) ?? 0) + e.part * p.volumeM3);
  return {
    volumeM3,
    valeurCentimes: parcelles.reduce((s, p) => s + p.valeurDuBoisCentimes, 0),
    classes: parcelles[0].classesDeDiametre,
    volumesParClasseM3: parcelles[0].classesDeDiametre.map((_, classe) => parcelles.reduce((s, p) => s + p.volumesParClasseM3[classe], 0)),
    essences: [...parEssence].map(([essence, v]) => ({ essence, part: volumeM3 === 0 ? 0 : v / volumeM3 })).sort((a, b) => b.part - a.part),
  };
}
