// Ce que dit la fiche d'une parcelle (V2, D-0265, D-0302) : textes et nombres, sans dessin.

import type { VueDeParcelle as VueDuNoyau, VueDExpertise as ExpertiseDuNoyau } from '../../../noyau/src/partie-assemblee/vue-des-parcelles';
import { fenetreDAvertissement } from './avertissements';
import { nomDeLaScierie, phraseDeLEvenement } from './evenements';
import { montantExact } from './montants';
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
  plan_agree: 'Plan simple de gestion en vigueur',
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

// D-0246 P4, D-0403 P3.
export const impotsEnClair = ({ parAnCentimes, exonereCentimes }: NonNullable<VueDuNoyau['impots']>): string =>
  `${montantExact(parAnCentimes)} par an${exonereCentimes === 0 ? '' : `, après ${montantExact(exonereCentimes)} d’exonération`}`;

export function foncier(p: VueDeParcelle, nomDeLaDesserte: string): Ligne[] {
  return [
    ['Surface', nombreHa(p.surfaceHa)],
    ['Propriétaire', PROPRIETAIRES[p.proprietaire]],
    ...(p.traitement === null ? [] : [['Traitement', nomDuTraitement(p.traitement)] as Ligne]),
    ['Desserte', nomDeLaDesserte],
    ['Exploitation', EXPLOITABILITES[p.exploitabilite]],
    ['Document de gestion', DOCUMENTS[p.documentDeGestion]],
    ...(p.impots === null ? [] : [['Impôt et taxe foncière', impotsEnClair(p.impots)] as Ligne]),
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

export const phraseDuDegagement = (retardAns: number) => `Les herbes et les ronces étouffent les jeunes plants. Sans dégagement, la forêt repart avec ${retardAns} ans de retard.`;

export const PHRASE_DE_L_AIDE = 'Replanter une forêt détruite par le feu, la tempête ou les scolytes donne droit à une aide. Il faut la demander : elle ne vient pas toute seule. Elle est versée quand la plantation est payée.';

type Traitement = NonNullable<VueDeParcelle['traitement']>;

const TRAITEMENTS: Record<Traitement['actuel'], string> = { regulier: 'Futaie régulière', irregulier: 'Futaie irrégulière', taillis: 'Taillis' };

export const nomDuTraitement = ({ actuel, conversion }: Traitement) =>
  `${TRAITEMENTS[actuel]}${conversion === null ? '' : `, en conversion vers ${conversion === 'regulier' ? 'le régulier' : 'l’irrégulier'}`}`;

// D-0233 : rien ne se paie, tout se joue dans les coupes à venir.
export function phraseDuChangement({ autre, conversion }: Traitement): string {
  if (autre === 'irregulier' && conversion === 'regulier') return 'Renoncer au passage en régulier : la forêt reste irrégulière, sans coupe finale.';
  if (autre === 'irregulier') return 'Des arbres de tous les âges sur la même parcelle. Plus de coupe finale ni de replantation, mais des coupes plus petites. Le mélange des diamètres prend des dizaines d’années.';
  return 'Des arbres du même âge, coupés ensemble puis replantés. Le changement commence à la coupe finale, que vous déciderez.';
}

export const nomDuChangement = ({ autre, conversion }: Traitement) =>
  (autre === 'regulier' ? 'Passer en futaie régulière' : conversion === 'regulier' ? 'Garder en futaie irrégulière' : 'Passer en futaie irrégulière');

export const PHRASE_DU_JARDINAGE = 'Chaque passage enlève des arbres dans les grosseurs trop nombreuses, sans dépasser la part choisie. Ce réglage sert à vos prochaines coupes d’entretien et aux programmes que le jeu propose. Vous pouvez toujours couper plus tôt ou plus tard.';

export const SEULEMENT_DU_BOIS_D_INDUSTRIE = 'Cette coupe ne donne que du bois d’industrie. Elle ne passe pas en séance : les usines l’achètent de gré à gré.';

export const ORDRES_DE_JARDINAGE: Record<NonNullable<VueDeParcelle['jardinage']>['reglage']['ordre'], string> = { gros_d_abord: 'Les gros arbres d’abord', petits_d_abord: 'Les petits arbres d’abord' };

export const fenetreDeLaCoupeSansAutorisation = (amendeEncourueCentimes: number) => fenetreDAvertissement({
  motif: 'reglementation',
  regle: 'cette coupe demande une autorisation (code forestier, L362-1).',
  sanction: `En cas de contrôle, l’amende va jusqu’à 4,5 fois la valeur des bois coupés, ${montantExact(amendeEncourueCentimes)} au plus ici.`,
  fiche: 'reglementation',
});

type Garantie = VueDeParcelle['garantiesProposees'][number]['garantie'];

const NOMS_DES_FORMULES: Record<Garantie['formule'], string> = { incendie: 'Incendie', incendie_tempete_neige: 'Incendie, tempête et neige' };

const nomDeLaGarantie = ({ formule, capitalParHa }: Garantie) => `${NOMS_DES_FORMULES[formule]}, ${montantExact(capitalParHa)} par hectare`;

// Le prix d'abord : la liste est étroite.
export const choixDeGarantie = ({ garantie: { formule, capitalParHa }, primeCentimes }: VueDeParcelle['garantiesProposees'][number]) =>
  `${montantExact(primeCentimes)} par an : ${montantExact(capitalParHa)}/ha, ${NOMS_DES_FORMULES[formule].toLowerCase()}`;

export const PHRASE_DE_L_ASSURANCE = 'Si un sinistre couvert détruit vos arbres, l’assureur verse ce capital pour la surface détruite. Aucune formule ne couvre les scolytes ni la sécheresse. Le contrat repart chaque année.';

export function phraseDeLAssurance({ garantie, primeCentimes, echeanceLe, resiliee }: NonNullable<VueDeParcelle['assurance']>): string {
  const fin = dateEnClair(echeanceLe);
  return `${nomDeLaGarantie(garantie)}. ${resiliee ? `Contrat arrêté : la forêt reste couverte jusqu’au ${fin}.` : `Prochaine prime : ${montantExact(primeCentimes)}, le ${fin}.`}`;
}

// ---------------------------------------------------------------- débroussailler (U-0078)

export const PHRASE_DU_DEBROUSSAILLEMENT = 'Sans broussailles, le feu entre moins facilement dans la forêt et y détruit moins d’arbres. Elles repoussent : il faut repasser chaque année.';

export function phraseDeLEntretien(entretienAnnuelCentimes: number, { echeanceLe, arrete }: NonNullable<NonNullable<VueDeParcelle['debroussaillement']>['entretien']>): string {
  const jour = dateEnClair(echeanceLe);
  return arrete ? `Entretien arrêté : la forêt reste propre jusqu’au ${jour}.` : `Forêt débroussaillée. Prochain entretien : ${montantExact(entretienAnnuelCentimes)}, le ${jour}.`;
}

// ---------------------------------------------------------------- vendre la forêt (U-0045)

type VenteDeMaForet = NonNullable<VueDeParcelle['venteDeMaForet']>;

export function phraseDeLaVenteDeForet({ annonce, promesse }: VenteDeMaForet): string | null {
  if (promesse !== null) return `Un acheteur prend votre forêt à ${montantExact(promesse.prixCentimes)}. Signature le ${dateEnClair(promesse.signatureLe)}. D’ici là, elle ne change plus.`;
  return annonce === null ? null : `En vente depuis le ${dateEnClair(annonce.depuis)}, ${montantExact(annonce.prixMinimumCentimes)} au minimum. Aucun acheteur pour l’instant.`;
}

export const phraseDesFraisDeVente = ({ tauxDeFraisDuVendeur, tauxDeFraisDeLAcheteur }: VenteDeMaForet): string =>
  `Vous paierez ${enPourCent(tauxDeFraisDuVendeur)} de frais de vente. L’acheteur paie ${enPourCent(tauxDeFraisDeLAcheteur)} de taxes et de notaire en plus du prix : plus vous demandez, plus vous attendez. Le prêt qui a payé cette forêt est remboursé d’abord.`;

// ---------------------------------------------------------------- la certification (U-0136)

type Certification = NonNullable<VueDeParcelle['certification']>;
export type Referentiel = NonNullable<Certification['engagement']>['referentiel'];

export const REFERENTIELS: Record<Referentiel, string> = { pefc: 'PEFC', fsc: 'FSC' };

export const phraseDeLaCertification = ({ limiteDeCoupeRaseHa, scieries: { ouvertes, exigeantes } }: Certification): string =>
  `Une forêt certifiée reçoit plus d’aide pour replanter après un sinistre, et son bois peut se vendre à toutes les scieries : ${exigeantes} sur ${ouvertes} n’achètent que du bois certifié. En échange, une coupe finale n’y dépasse pas ${nombreHa(limiteDeCoupeRaseHa)}. Rien ne vous empêche d’aller au-delà, mais un audit peut suspendre la certification.`;

export function phraseDeLEngagement({ coutParAnCentimes, engagement }: Certification): string | null {
  if (engagement === null) return null;
  const { referentiel, echeanceLe, arretee, suspendueJusquAu } = engagement;
  const suspension = suspendueJusquAu === null ? '' : ` Un audit l’a suspendue jusqu’au ${dateEnClair(suspendueJusquAu)} : pas de supplément d’aide d’ici là.`;
  return `Forêt certifiée ${REFERENTIELS[referentiel]}.${suspension} ${arretee ? `Elle ne le sera plus après le ${dateEnClair(echeanceLe)}.` : `Prochain paiement : ${montantExact(coutParAnCentimes)}, le ${dateEnClair(echeanceLe)}.`}`;
}

export const avertissementDeCertification = ({ limiteDeCertificationHa: limite }: Pick<VueDeParcelle['coupes'][number], 'limiteDeCertificationHa'>): string | null =>
  (limite === null ? null : `Attention : la certification de cette forêt limite une coupe finale à ${nombreHa(limite)}. Si un audit trouve celle-ci, la certification sera suspendue, et l’aide pour replanter sera plus faible.`);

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

export function phraseDuPretPourLAchat({ pretMaximumCentimes }: NonNullable<VueDeParcelle['aVendre']>): string {
  if (pretMaximumCentimes === 0) return 'La banque ne vous prêterait rien pour cet achat.';
  return `Laissez vide pour payer sans prêt. Au prix demandé, la banque prête jusqu’à ${montantExact(pretMaximumCentimes)}. L’argent arrive le jour de la signature, et la forêt sert de garantie.`;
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
  chablis: { nom: 'Arbres tombés ou morts', effet: 'Le bois au sol ou mort part. Les arbres vivants restent.' },
  entretien: { nom: 'Coupe d’entretien', effet: 'Une partie des arbres part, le reste continue de pousser.' },
  finale: { nom: 'Coupe finale', effet: 'Tous les arbres partent, puis la parcelle est replantée.' },
};

export const nomDeLaCoupe = (sorte: CoupeProposee['sorte']) => COUPES[sorte].nom;
export const effetDeLaCoupe = (sorte: CoupeProposee['sorte']) => COUPES[sorte].effet;

export function lignesDeLaCoupe(c: CoupeProposee): Ligne[] {
  return [
    ...(c.eclaircies.length > 0 ? [] : [
      ['Volume estimé', c.volumeM3 === null ? 'Inconnu sans expertise' : volumeEstime(c.volumeM3)],
      ['Valeur estimée', c.valeurCentimes === null ? 'Inconnue sans expertise' : montantEstime(c.valeurCentimes)],
    ] as Ligne[]),
    ...(c.renouvellementCentimes > 0 ? [['Replantation et dégagement des jeunes plants', montantEstime(c.renouvellementCentimes)] as Ligne] : []),
    ...(c.surfaceDUnSeulTenantHa === null ? [] : [['Surface d’un seul tenant', `${nombreHa(c.surfaceDUnSeulTenantHa)}, avec vos coupes récentes dans les forêts voisines`] as Ligne]),
    ['Autorisation', c.prevueAuPlanPour !== null ? 'Pas nécessaire, prévue à votre plan de gestion' : c.sorte === 'chablis' ? 'Pas nécessaire : des arbres tombés ou morts se signalent seulement' : c.autorisationMois === 0 ? 'Pas nécessaire' : `À demander, réponse en ${c.autorisationMois} mois`],
  ];
}

// ---------------------------------------------------------------- choisir une éclaircie (U-0019)

type EclaircieAuChoix = CoupeProposee['eclaircies'][number];
type Mode = EclaircieAuChoix['mode'];

const ECLAIRCIES: Record<Mode, { nom: string; effet: string }> = {
  par_le_bas: { nom: 'Par le bas', effet: 'Surtout les petits arbres partent ; les plus gros continuent.' },
  mixte: { nom: 'Mixte', effet: 'Des petits et des gros arbres partent, un peu plus de petits.' },
  par_le_haut: { nom: 'Par le haut', effet: 'De gros arbres partent pour faire de la place aux meilleurs.' },
  systematique: { nom: 'Systématique', effet: 'La même part des arbres part dans toutes les grosseurs, sans choisir.' },
};

export const nomDeLEclaircie = (mode: Mode): string => ECLAIRCIES[mode].nom;

export const eclaircieChoisie = (liste: EclaircieAuChoix[], mode: Mode, taux: number): EclaircieAuChoix => liste.find((e) => e.mode === mode && e.taux === taux)!;

const grosseur = (rapportObtenu: number): string => `${rapportObtenu.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} fois l’arbre moyen`;

export function lignesDeLEclaircie({ estimation }: Pick<EclaircieAuChoix, 'estimation'>): Ligne[] {
  return [
    ['Volume estimé', estimation === null ? 'Inconnu sans expertise' : volumeEstime(estimation.volumeM3)],
    ['Valeur estimée', estimation === null ? 'Inconnue sans expertise' : montantEstime(estimation.valeurCentimes)],
    ['Grosseur des arbres enlevés', estimation === null ? 'Inconnue sans expertise' : grosseur(estimation.rapportObtenu)],
  ];
}

export const phraseDeLEclaircie = ({ mode, gainDeQualite }: Pick<EclaircieAuChoix, 'mode' | 'gainDeQualite'>): string =>
  `${ECLAIRCIES[mode].effet} ${gainDeQualite === 0 ? 'Elle ne change pas la qualité du bois qui reste.' : `À la coupe suivante, ${enPourCent(gainDeQualite)} du bois qui reste gagne une classe de qualité.`}`;

// D-0203 F4.
export const avertissementDEclaircie = (obtenue: { cibleManquee: boolean } | null): string | null =>
  (obtenue?.cibleManquee ? 'Les arbres de cette forêt sont de grosseurs trop proches pour bien faire ce type d’éclaircie : le tri sera moins net.' : null);

export function phraseDeLaVente({ enVente, proprietaire }: VueDeParcelle): string | null {
  if (enVente === null) return null;
  const marquee = enVente.eclaircie === null ? '' : ` Éclaircie ${nomDeLEclaircie(enVente.eclaircie.mode).toLowerCase()} : arbres enlevés de ${grosseur(enVente.eclaircie.rapportObtenu)}.`;
  const ou = enVente.enSeance ? 'à la prochaine séance' : 'de gré à gré';
  if (enVente.livreeA !== null) return `Coupe préparée pour votre ${nomDeLaScierie(enVente.livreeA).toLowerCase()} : elle attend l’autorisation de couper.${marquee}`;
  if (!enVente.autorisee) return `Coupe préparée : vous attendez l’autorisation de couper.${marquee}`;
  const annonce = `Coupe en vente ${ou} : ${volumeEstime(enVente.volumeAnnonceM3)} annoncés`;
  return proprietaire === 'moi' ? `${annonce} après le martelage.${marquee}` : `${annonce}.`;
}

// ---------------------------------------------------------------- servir sa propre scierie (U-0155)

export const PHRASE_DE_LA_LIVRAISON = 'Sans vente ni attente d’acheteur. Le bois est compté au prix du marché dans les coûts de la scierie, mais rien ne sort de votre caisse, sauf les contributions. Votre scierie paie la coupe et le transport.';

export const PHRASE_DU_RATTACHEMENT = 'La scierie que cette forêt sert. Elle vous sera proposée d’abord pour ses coupes.';

// Celle que sert la forêt d'abord, si elle peut scier ce bois.
export const scierieProposee = ({ rattacheeA }: Pick<VueDeParcelle, 'rattacheeA'>, possibles: number[]): number =>
  (rattacheeA !== null && possibles.includes(rattacheeA) ? rattacheeA : possibles[0]);

// ---------------------------------------------------------------- l'historique

// Ce qui se passe aujourd'hui, puis le passé, du plus récent au plus ancien.
export function historique(p: VueDeParcelle): string[] {
  const vente = phraseDeLaVente(p);
  const enCours = [...(p.chantier ? ['Coupe vendue : le bois n’est pas encore entièrement sorti.'] : []), ...(vente === null ? [] : [vente])];
  // Les ventes du joueur sont déjà dans ses nouvelles, avec leur prix.
  const ventes = p.proprietaire === 'moi' ? [] : p.ventes.map(({ jour }) => `${dateEnClair(jour)} : coupe vendue sur pied.`);
  const nouvelles = p.nouvelles.map(({ jour, nom, montant }) => `${dateEnClair(jour)} : ${phraseDeLEvenement(nom, montant)}`);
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
