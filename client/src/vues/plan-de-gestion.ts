// Le plan simple de gestion des forêts du joueur (U-0128) : textes et programme de coupes, sans dessin.

import type { AnneeDuPlan as AnneeDuNoyau, DepotDePlan as DepotDuNoyau, VueDuPlan as PlanDuNoyau } from '../../../noyau/src/partie-assemblee/vue-des-parcelles';
import { dateEnClair, nombreHa, type DateDeJeu } from './bassin';
import { nomDeLaParcelle } from './evenements';
import { nomDeLEssence, type Ligne } from './fiche-de-parcelle';
import { montantExact } from './montants';

export type VueDuPlan = PlanDuNoyau<DateDeJeu>;
export type DepotDePlan = DepotDuNoyau<DateDeJeu>;
export type CoupeDuProgramme = DepotDePlan['programme'][number];

export const A_QUOI_SERT_UN_PLAN = 'Un plan simple de gestion dit quelles coupes vous ferez, et quand. Une fois le plan accepté par l’administration, ces coupes se font sans demander d’autorisation.';
export const PROGRAMME_VIDE = 'Aucune coupe au programme : toutes demanderont une autorisation.';
export const PROGRAMME_PROPOSE = 'Le professionnel qui rédige le plan propose ces coupes. Changez ce que vous voulez avant d’envoyer.';
export const PROGRAMME_ACTUEL = 'Voici les coupes qui restent à faire. Changez ce que vous voulez avant d’envoyer.';

const ans = (nombre: number) => `${nombre} an${nombre > 1 ? 's' : ''}`;
// Une même année se lit « année 3 », ou « 2029 » dans un scénario daté.
export const anneeEnClair = (date: DateDeJeu): string => dateEnClair(date).replace(/^\S+ \S+ /, '');

export function phraseDeLObligation({ obligatoire, seuilHa, surfaceHa }: VueDuPlan): string {
  const seuil = nombreHa(seuilHa);
  return obligatoire
    ? `Vous avez ${nombreHa(surfaceHa)} de forêt. À partir de ${seuil}, le plan est obligatoire : sans lui, chaque coupe demande une autorisation.`
    : `Vous avez ${nombreHa(surfaceHa)} de forêt. Le plan n’est obligatoire qu’à partir de ${seuil}, mais vous pouvez en avoir un.`;
}

export function lignesDuPlan({ enVigueur, enInstruction }: VueDuPlan): Ligne[] {
  const demandes = { plan: 'Plan envoyé', avenant: 'Changement du programme envoyé', redessin: 'Nouvelles limites de forêts envoyées' };
  return [
    ...(enVigueur === null ? [] : [['Plan en vigueur', `du ${dateEnClair(enVigueur.agreeLe)} au ${dateEnClair(enVigueur.finLe)}`] as Ligne]),
    ...(enInstruction === null ? [] : [[demandes[enInstruction.type], `réponse le ${dateEnClair(enInstruction.reponseLe)}`] as Ligne]),
  ];
}

export const phraseDuDelai = ({ mois }: DepotDePlan, { dureeAnnees, toleranceAnnees }: VueDuPlan, estNouveau: boolean): string =>
  `Réponse en ${mois} mois. ${estNouveau ? `Le plan vaut ensuite ${ans(dureeAnnees)}. ` : ''}Une coupe peut se faire jusqu’à ${ans(toleranceAnnees)} avant ou après l’année prévue.`;

export const boutonDuDepot = ({ coutCentimes }: DepotDePlan, estNouveau: boolean): string => `${estNouveau ? 'Envoyer ce plan' : 'Envoyer ce changement'} pour ${montantExact(coutCentimes)}`;

export const nomDeLaForet = ({ unite, surfaceHa, essencePrincipale }: VueDuPlan['forets'][number]): string => `${nomDeLaParcelle(unite)}, ${nomDeLEssence(essencePrincipale).toLowerCase()}, ${nombreHa(surfaceHa)}`;

export const nomDeLAnnee = (annees: AnneeDuNoyau<DateDeJeu>[], annee: number): string => anneeEnClair(annees.find((a) => a.annee === annee)!.debutLe);

export const parAnnee = (programme: CoupeDuProgramme[]): CoupeDuProgramme[] => [...programme].sort((a, b) => a.annee - b.annee || a.unite - b.unite);

const memeCoupe = (a: CoupeDuProgramme, b: CoupeDuProgramme) => a.unite === b.unite && a.sorte === b.sorte && a.annee === b.annee;
export const avecLaCoupe = (programme: CoupeDuProgramme[], coupe: CoupeDuProgramme): CoupeDuProgramme[] => (programme.some((c) => memeCoupe(c, coupe)) ? programme : parAnnee([...programme, coupe]));
export const sansLaCoupe = (programme: CoupeDuProgramme[], coupe: CoupeDuProgramme): CoupeDuProgramme[] => programme.filter((c) => !memeCoupe(c, coupe));

export const phraseDeLAvenant = ({ coutCentimes, mois }: { coutCentimes: number; mois: number }): string =>
  `Vos forêts ont un plan de gestion : ce changement demande l’accord de l’administration. Il coûte ${montantExact(coutCentimes)} et se fait dans ${mois} mois.`;
