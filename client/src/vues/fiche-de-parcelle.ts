// Ce que dit la fiche d'une parcelle (V2, D-0265, D-0302) : textes et nombres, sans dessin.

import type { VueDeParcelle as VueDuNoyau, VueDExpertise as ExpertiseDuNoyau } from '../../../noyau/src/partie-assemblee/vue-des-parcelles';
import { dateEnClair, nombreHa, type DateDeJeu } from './bassin';

// Le serveur date tout dans le calendrier du joueur.
export type VueDExpertise = ExpertiseDuNoyau<DateDeJeu>;
export type VueDeParcelle = VueDuNoyau<DateDeJeu> & { demandeEnAttente: string | null };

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
  a_faire: 'Plan simple de gestion à établir',
  aucun: 'Aucun obligatoire',
};

const EXPLOITABILITES: Record<VueDuNoyau['exploitabilite'], string> = {
  facile: 'Facile', moyenne: 'Moyenne', difficile: 'Difficile', tres_difficile: 'Très difficile',
};

const PROPRIETAIRES: Record<VueDuNoyau['proprietaire'], string> = { moi: 'Vous', public: 'Forêt publique', prive: 'Propriétaire privé' };

const JOURS_PAR_MOIS = 30;
const JOURS_PAR_AN = 365;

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

// Un prix ou une somme due : à l'euro près.
export function montantExact(centimes: number): string {
  return `${nombre(Math.round(centimes / 100))} €`;
}

export const enPourCent = (part: number, decimales = 0): string => {
  if (part > 0 && part < 0.01) return 'moins de 1 %';
  return `${nombre(part * 100, decimales)} %`;
};

// « 12 500 », « 12500 € » ou « 12 500,50 » ; null si ce n'est pas un montant.
export function lireMontant(saisie: string): number | null {
  const texte = saisie.replace(/[\s€]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(texte)) return null;
  const centimes = Math.round(Number(texte) * 100);
  return centimes > 0 ? centimes : null;
}

// ---------------------------------------------------------------- ce qui se voit du chemin

export function classeEnClair({ sorte, min, max }: VueDuNoyau['classe']): Ligne {
  const unite = sorte === 'age' ? 'ans' : 'm³ par hectare';
  const intitule = sorte === 'age' ? 'Âge' : 'Bois sur pied';
  if (max === null) return [intitule, `Plus de ${min} ${unite}`];
  return [intitule, min === 0 ? `Moins de ${max} ${unite}` : `De ${min} à ${max} ${unite}`];
}

export function apercu(p: VueDeParcelle): Ligne[] {
  return [['Essence principale', nomDeLEssence(p.essencePrincipale)], classeEnClair(p.classe), ['Exploitation', EXPLOITABILITES[p.exploitabilite]]];
}

export function foncier(p: VueDeParcelle, nomDeLaDesserte: string): Ligne[] {
  return [
    ['Surface', nombreHa(p.surfaceHa)],
    ['Propriétaire', PROPRIETAIRES[p.proprietaire]],
    ['Desserte', nomDeLaDesserte],
    ['Exploitation', EXPLOITABILITES[p.exploitabilite]],
    ['Document de gestion', DOCUMENTS[p.documentDeGestion]],
  ];
}

// ---------------------------------------------------------------- l'expertise

// D-0265 point 2 : l'âge en grand ; le capital sur pied pour une forêt sans âge.
export function chiffreEnGrand(e: VueDExpertise): Ligne {
  if (e.ageAns === null) return ['Bois sur pied par hectare', volumeEstime(e.volumeM3Ha)];
  return ['Âge du peuplement', e.ageAns < 1 ? 'moins d’un an' : `${e.ageAns} an${e.ageAns > 1 ? 's' : ''}`];
}

export function volumes(e: VueDExpertise): Ligne[] {
  const parHectare: Ligne[] = e.ageAns === null ? [] : [['Par hectare', volumeEstime(e.volumeM3Ha)]];
  return [['Bois sur pied', volumeEstime(e.volumeM3)], ...parHectare, ['Valeur du bois sur pied', montantEstime(e.valeurDuBoisCentimes)]];
}

function depuis(jours: number): string {
  if (jours < 1) return 'aujourd’hui';
  if (jours < JOURS_PAR_MOIS) return `il y a ${jours} jour${jours > 1 ? 's' : ''}`;
  if (jours < JOURS_PAR_AN) return `il y a ${Math.floor(jours / JOURS_PAR_MOIS)} mois`;
  const ans = Math.floor(jours / JOURS_PAR_AN);
  return `il y a ${ans} an${ans > 1 ? 's' : ''}`;
}

export function phraseDeLExpertise(e: VueDExpertise): string {
  return `Expertise du ${dateEnClair(e.jour)}, ${depuis(e.ageJours)}. Volumes à ${enPourCent(e.marge)} près environ. Les chiffres ne bougent plus jusqu’à la prochaine expertise.`;
}

export function phraseDuPrixDUneExpertise(p: VueDeParcelle): string {
  return `Un expert visite la parcelle et rend son rapport en ${p.delaiDUneExpertiseJours} jours de jeu : volumes, diamètres, qualité, valeur et évolution sur 25 ans.`;
}

// ---------------------------------------------------------------- l'achat

export function coutDeLAchat(p: VueDeParcelle, offreCentimes: number): Ligne[] {
  if (p.aVendre === null) return [];
  const { tauxDeFrais, delaiMois: [min, max] } = p.aVendre;
  const frais = Math.round(offreCentimes * tauxDeFrais);
  return [
    [`Taxes et notaire (${enPourCent(tauxDeFrais, 1)})`, montantExact(frais)],
    ['À payer à la signature', montantExact(offreCentimes + frais)],
    ['Signature', `${min} à ${max} mois après l’accord`],
  ];
}

export function phraseDeNegociation({ negociation }: VueDeParcelle): string | null {
  if (negociation === null) return null;
  const { offreCentimes, contrePropositionCentimes, relancePossibleLe } = negociation;
  const offre = `Vous avez proposé ${montantExact(offreCentimes)}.`;
  if (contrePropositionCentimes !== null) return `${offre} Le vendeur demande ${montantExact(contrePropositionCentimes)}.`;
  return relancePossibleLe === null ? `${offre} Le vendeur a refusé.` : `${offre} Le vendeur a refusé. Nouvelle offre possible à partir du ${dateEnClair(relancePossibleLe)}.`;
}

// ---------------------------------------------------------------- la vente d'une coupe

type CoupeProposee = VueDeParcelle['coupes'][number];

const COUPES: Record<CoupeProposee['sorte'], { nom: string; effet: string }> = {
  entretien: { nom: 'Coupe d’entretien', effet: 'Une partie des arbres part, le reste continue de pousser.' },
  finale: { nom: 'Coupe finale', effet: 'Tous les arbres partent, puis la parcelle est replantée.' },
};

export const nomDeLaCoupe = (sorte: CoupeProposee['sorte']) => COUPES[sorte].nom;
export const effetDeLaCoupe = (sorte: CoupeProposee['sorte']) => COUPES[sorte].effet;

export function lignesDeLaCoupe(c: CoupeProposee): Ligne[] {
  return [
    ['Volume estimé', c.volumeM3 === null ? 'Inconnu sans expertise' : volumeEstime(c.volumeM3)],
    ['Valeur estimée', c.valeurCentimes === null ? 'Inconnue sans expertise' : montantEstime(c.valeurCentimes)],
    ...(c.renouvellementCentimes > 0 ? [['Replantation à votre charge', montantEstime(c.renouvellementCentimes)] as Ligne] : []),
    ['Autorisation', c.autorisationMois === 0 ? 'Pas nécessaire' : `À demander, réponse en ${c.autorisationMois} mois`],
  ];
}

export function phraseDeLaVente({ enVente, proprietaire }: VueDeParcelle): string | null {
  if (enVente === null) return null;
  const ou = enVente.enSeance ? 'à la prochaine séance' : 'de gré à gré';
  if (!enVente.autorisee) return 'Coupe préparée : vous attendez l’autorisation de couper.';
  const annonce = `Coupe en vente ${ou} : ${volumeEstime(enVente.volumeAnnonceM3)} annoncés`;
  return proprietaire === 'moi' ? `${annonce} après le martelage.` : `${annonce}.`;
}

// ---------------------------------------------------------------- l'historique

const NOUVELLES: Record<VueDuNoyau['nouvelles'][number]['nom'], (montant: string) => string> = {
  expertise_rendue: () => 'expertise rendue.',
  offre_acceptee: (m) => `offre de ${m} acceptée.`,
  offre_refusee: (m) => `offre de ${m} refusée.`,
  contre_proposition: (m) => `le vendeur demande ${m}.`,
  foret_achetee: (m) => `forêt achetée pour ${m}.`,
  priorite_exercee: () => 'un voisin ou une collectivité prioritaire a pris votre place. Vous n’avez rien payé.',
  signature_impossible: () => 'achat annulé, votre trésorerie ne suffisait plus.',
  coupe_mise_en_vente: (m) => `coupe mise en vente, ${m} au minimum.`,
  coupe_autorisation_refusee: () => 'autorisation de couper refusée.',
  coupe_vendue: (m) => `coupe vendue pour ${m}.`,
  coupe_invendue: () => 'coupe invendue, aucun acheteur ne l’a prise.',
  foret_vendue_a_un_autre: () => 'forêt vendue à un autre acheteur.',
  annonce_retiree: () => 'forêt retirée de la vente par son propriétaire.',
  commande_sans_effet: () => 'votre demande est arrivée trop tard, la situation avait changé.',
};

// Ce qui se passe aujourd'hui, puis le passé, du plus récent au plus ancien.
export function historique(p: VueDeParcelle): string[] {
  const vente = phraseDeLaVente(p);
  const enCours = [...(p.chantier ? ['Coupe vendue : le bois n’est pas encore entièrement sorti.'] : []), ...(vente === null ? [] : [vente])];
  // Les ventes du joueur sont déjà dans ses nouvelles, avec leur prix.
  const ventes = p.proprietaire === 'moi' ? [] : p.ventes.map(({ jour }) => `${dateEnClair(jour)} : coupe vendue sur pied.`);
  const nouvelles = p.nouvelles.map(({ jour, nom, montant }) => `${dateEnClair(jour)} : ${NOUVELLES[nom](montantExact(montant ?? 0))}`);
  return [...enCours, ...nouvelles.reverse(), ...ventes.reverse()];
}

// ---------------------------------------------------------------- plusieurs parcelles

export interface Total {
  expertisees: number;
  volumeM3: number;
  valeurCentimes: number;
  classes: string[];
  volumesParClasseM3: number[];
  essences: { essence: string; part: number }[];
}

// D-0169 : le panneau additionne plusieurs parcelles ; seules les expertises ont des volumes.
export function additionner(parcelles: VueDeParcelle[]): Total | null {
  const expertises = parcelles.flatMap((p) => (p.expertise === null ? [] : [p.expertise]));
  if (expertises.length === 0) return null;
  const volumeM3 = expertises.reduce((s, e) => s + e.volumeM3, 0);
  const parEssence = new Map<string, number>();
  for (const x of expertises) for (const e of x.essences) parEssence.set(e.essence, (parEssence.get(e.essence) ?? 0) + e.part * x.volumeM3);
  const classes = expertises[0].classesDeDiametre;
  return {
    expertisees: expertises.length,
    volumeM3,
    valeurCentimes: expertises.reduce((s, e) => s + e.valeurDuBoisCentimes, 0),
    classes,
    volumesParClasseM3: classes.map((_, classe) => expertises.reduce((s, e) => s + e.volumesParClasseM3[classe], 0)),
    essences: [...parEssence].map(([essence, v]) => ({ essence, part: volumeM3 === 0 ? 0 : v / volumeM3 })).sort((a, b) => b.part - a.part),
  };
}
