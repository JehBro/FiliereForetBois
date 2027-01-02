// Ce que le joueur peut savoir d'une unité de gestion (V2, D-0265 ; ARCHITECTURE §7).
//
// D-0302 : sans expertise, même chez soi, on ne connaît que ce qui se voit du chemin. Une
// expertise donne l'état complet, figé et daté.

import type { Redessin } from '../bassin/redessins';
import type { Centimes } from '../argent/argent';
import { laBanque } from '../economie/preteurs';
import { versM3, versM3ParHa } from '../foret/grandeurs';
import { BORNES_DE_LA_ROTATION, jardinageParDefaut, prochainPassageLe, type ReglageDuJardinage } from '../foret/jardinage';
import { autreTraitement, conversionEnCours, type TraitementChoisi } from '../foret/changement-de-traitement';
import { lectureEnMemoire, type EtatDeLaForet, type UniteForestiere } from '../foret/module-croissance';
import { creerProjection } from '../foret/projection';
import { volumeSurPied } from '../foret/croissance';
import type { ClasseDExploitabilite } from '../geographie/station';
import { droitsDePriorite, valeurDeRevente } from '../marche/forets';
import { prixMinimumParDefaut } from '../marche/invendus';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import { lireListe, lireNombre, lireTable, type Parametres } from '../parametres';
import { debutDeLAnnee } from '../temps/calendrier';
import { avecLeGain } from '../foret/gain-de-qualite';
import type { ClasseQualite } from '../supply/stocks';
import { arbresDeLaCoupe, boisParDiametre, type BoisParDiametre } from './bois-par-diametre';
import { creerAssurances, type Garantie } from './assurances-des-forets';
import { creerDebroussaillement } from './debroussaillement-des-forets';
import type { creerReglementation } from './autorisations';
import { creerBoisCertifie } from './bois-certifie';
import { creerCertifications, type Referentiel } from './certifications-des-forets';
import type { EtatDeLExploitation } from './chantiers';
import { peutToutScier } from './bots';
import { classeDuPeuplement, type ClasseDuPeuplement } from './classe-de-foret';
import { creerVerification, promisParLeJoueur, type LireModule, type RefusDeForet } from './commandes-de-foret';
import { boisDeLaCoupe, coutDeRenouvellement, coutDuDegagement, peutPasserEnSeance, volumeTotal, type Eclaircie } from './coupes';
import { coupeDuJoueur, SORTES_DE_COUPE, type SorteDeCoupe } from './coupes-du-joueur';
import { creerEclairciesAuChoix, type EclaircieAuChoix } from './eclaircies-au-choix';
import type { EtatDesEmprunts } from './emprunts';
import { creerExpertises, margeDUneExpertise, uniteExpertisee } from './expertises';
import { contratDeGestionSur, creerGestionPourAutrui, estConfiee, offreDeGestionSur } from './gestion-pour-autrui';
import type { EtatDuMarche } from './marche-du-bois';
import type { EssenceDuMonde, Monde, Scierie } from './monde';
import { creerParcAGrumes } from './parc-a-grumes';
import { planDuJoueur, type CoupePrevue } from './plan-de-gestion';
import { creerPatrimoineDuJoueur } from './patrimoine-du-joueur';
import { estSaisie, exploitantDe, scieriesDuJoueur, scieriesOuvertes } from './exploitants';
import { lotsDuParc, type EtatDesStocks } from './stocks-et-transport';
import { OBJECTIFS_ATTEINTS_PAR, proprietesActuelles, type EtatDesForets, type NomDeNouvelle } from './proprietes';
import { serieDe, type VueDeLaSerie } from './series-de-forets';
import { creerTaxeFonciere } from './taxe-fonciere';
import { creerValeurDesForets } from './valeur-des-forets';

// Les vues sont datées en jours de jeu ; le serveur les rend dans le calendrier du joueur.
export interface VueDExpertise<Date = number> {
  jour: Date;
  ageJours: number; // depuis la visite
  marge: number;
  ageAns: number | null; // un irrégulier n'en a pas (R03-09)
  volumeM3: number;
  volumeM3Ha: number;
  essences: { essence: string; part: number }[];
  classesDeDiametre: string[];
  // En m³, par classe, toutes essences ; chaque essence y a la même part (D-0188).
  volumesParClasseM3: number[];
  // Qualité moyenne de ces essences dans la région, pas celle de cette parcelle.
  qualites: Record<ClasseQualite, number>;
  projection: { dansAns: number; volumeM3Ha: number }[];
  valeurDuBoisCentimes: Centimes;
  valeurDeLaForetCentimes: Centimes;
}

export interface VueDeVente {
  prixDemandeCentimes: Centimes;
  tauxDeFrais: number;
  delaiMois: [number, number];
  // Un voisin, la commune ou l'État peut prendre la vente (D-0163 J1).
  droitDePriorite: boolean;
  // Le plus que la banque prêterait pour l'acheter au prix demandé (D-0256).
  pretMaximumCentimes: Centimes;
  dureeDuPretAnnees: [min: number, max: number];
}

export interface CoupeProposee<Date = number> {
  sorte: SorteDeCoupe;
  // null sans expertise : le joueur vend alors sans connaître son bois.
  volumeM3: number | null;
  valeurCentimes: Centimes | null;
  // null aussi sans expertise (U-0022).
  parDiametre: BoisParDiametre | null;
  // Faux quand elle ne donne que du bois d'industrie, vendu de gré à gré (D-0407 P2) ; vrai tant que le joueur ne sait pas.
  seanceOuverte: boolean;
  // Attente d'une autorisation avant la mise en vente ; 0 si elle est permise d'office.
  autorisationMois: number;
  // Le plus que coûterait un contrôle à qui coupe sans l'attendre (D-0161) ; null si elle est permise.
  amendeEncourueCentimes: Centimes | null;
  // Inscrite au plan du joueur pour cette année-là : elle se fait sans demander (U-0128) ; null sinon.
  prevueAuPlanPour: Date | null;
  // La coupe et celles d'à côté, quand ce sont elles qui la font passer le seuil (D-0387 P4) ; null sinon.
  surfaceDUnSeulTenantHa: number | null;
  // Surface permise par la certification quand cette coupe rase la dépasse (U-0136) ; null sinon.
  limiteDeCertificationHa: number | null;
  // U-0019 : les éclaircies au choix, celle par défaut comprise ; vide pour une autre coupe.
  eclaircies: EclaircieAuChoix[];
  // Plantation, sans aide après une coupe (D-0348 P1), et dégagement des jeunes plants (D-0292 P1).
  renouvellementCentimes: Centimes;
  // Proposé au joueur, qui le change s'il veut (D-0308 P9) ; null sans expertise.
  prixMinimumCentimes: Centimes | null;
  // Rangs des scieries du joueur qui peuvent scier tout son bois d'œuvre (U-0155).
  scieriesPossibles: number[];
}

export interface VueDeParcelle<Date = number> {
  unite: number;
  surfaceHa: number;
  type: string;
  essencePrincipale: string;
  classe: ClasseDuPeuplement;
  exploitabilite: ClasseDExploitabilite;
  proprietaire: 'moi' | 'public' | 'prive';
  desserte: string;
  // Impôt forfaitaire et taxe foncière d'une année, et ce qu'un jeune peuplement en est dispensé (D-0246 P4). Seulement chez le joueur.
  impots: { parAnCentimes: Centimes; exonereCentimes: Centimes } | null;
  documentDeGestion: 'amenagement' | 'psg' | 'aucun' | 'a_faire' | 'plan_agree';
  // Le plan simple de gestion de toutes ses forêts (U-0128). Seulement chez le joueur.
  plan: VueDuPlan<Date> | null;
  expertise: VueDExpertise<Date> | null;
  expertiseRendueLe: Date | null;
  prixDUneExpertiseCentimes: Centimes;
  delaiDUneExpertiseJours: number;
  aVendre: VueDeVente | null;
  // Dernière réponse du vendeur au joueur.
  negociation: { offreCentimes: Centimes; contrePropositionCentimes: Centimes | null; relancePossibleLe: Date | null } | null;
  achat: { prixCentimes: Centimes; fraisCentimes: Centimes; pretCentimes: Centimes; signatureLe: Date } | null;
  // Seulement chez le joueur.
  coupes: CoupeProposee<Date>[];
  empechement: RefusDeForet | null;
  // Sa jeune plantation attend sa réponse (D-0331 P7).
  degagement: { coutCentimes: Centimes; jusquAu: Date; retardAns: number } | null;
  // Replanter après un sinistre donne droit à une aide, qu'il doit demander (U-0154).
  aide: { montantCentimes: Centimes; jusquAu: Date; travauxFinisLe: Date } | null;
  // Seulement chez le joueur : ce qu'il peut choisir à la place, et la conversion en cours (U-0038).
  traitement: { actuel: UniteForestiere['peuplement']['traitement']; autre: TraitementChoisi | null; conversion: TraitementChoisi | null } | null;
  // Seulement chez le joueur, en futaie irrégulière : ce qu'il a réglé, et entre quelles bornes (U-0020). `prelevementMax` :
  // le plus que le joueur puisse choisir.
  jardinage: { reglage: ReglageDuJardinage; rotation: { min: number; max: number }; prelevementMax: number; prochainPassageLe: Date } | null;
  // Son contrat, et ce qu'il peut choisir s'il n'en a pas (U-0153).
  assurance: { garantie: Garantie; primeCentimes: Centimes; echeanceLe: Date; resiliee: boolean } | null;
  garantiesProposees: { garantie: Garantie; primeCentimes: Centimes }[];
  // Contre le feu (U-0078). `entretien` : null tant que la forêt n'est pas débroussaillée. Seulement chez le joueur.
  debroussaillement: { premierPassageCentimes: Centimes; entretienAnnuelCentimes: Centimes; entretien: { echeanceLe: Date; arrete: boolean } | null } | null;
  // Ce qu'elle coûte par an, et la plus grande coupe rase permise (U-0136). `engagement` : null tant
  // que la forêt n'est pas certifiée. Seulement chez le joueur. `scieries` : celles du bassin qui tournent
  // sans lui, et parmi elles celles qui n'achètent que du bois certifié (U-0138).
  certification: { coutParAnCentimes: Centimes; limiteDeCoupeRaseHa: number; scieries: { ouvertes: number; exigeantes: number }; engagement: { referentiel: Referentiel; echeanceLe: Date; arretee: boolean; suspendueJusquAu: Date | null } | null } | null;
  // Le joueur vend sa forêt : rien, à vendre, ou promise (U-0045, D-0353 P1). `valeurCentimes` : null
  // sans expertise.
  venteDeMaForet: { valeurCentimes: Centimes | null; annonce: { prixMinimumCentimes: Centimes; depuis: Date } | null; promesse: { prixCentimes: Centimes; signatureLe: Date } | null; tauxDeFraisDuVendeur: number; tauxDeFraisDeLAcheteur: number; empechement: RefusDeForet | null } | null;
  // La gestion proposée par le propriétaire de cette forêt, ou confiée au joueur (U-0110). Elle porte sur
  // toutes ses parcelles.
  gestion: VueDeGestion<Date> | null;
  // Pour une forêt du joueur : le gestionnaire de toutes ses forêts, ou de quoi en trouver un (U-0111).
  gestionnaire: VueDuGestionnaire<Date> | null;
  // La banque vend cette forêt du joueur (D-0309 P10).
  saisie: boolean;
  // Sa série, et celles de ses autres forêts qui n'en ont pas (U-0167) ; null si elle n'est pas au joueur.
  serie: { actuelle: VueDeLaSerie | null; libres: { unite: number; surfaceHa: number; essencePrincipale: string }[] } | null;
  // Ses autres forêts qui touchent celle-ci et pourraient la rejoindre, et ce qui l'interdit ; ce qui interdit
  // de la découper (U-0167). `avenant` : ce que demande un changement quand un plan est en vigueur. null si elle n'est pas au joueur.
  redessin: { voisines: { unite: number; surfaceHa: number; essencePrincipale: string; empechement: RefusDeForet | null }[]; empechementDeDecouper: RefusDeForet | null; avenant: { coutCentimes: Centimes; mois: number } | null } | null;
  // Les scieries du joueur, par rang, et celle que sert cette forêt (U-0155). Seulement chez lui.
  mesScieries: number[];
  rattacheeA: number | null;
  // Ce qui se voit ou s'affiche publiquement.
  // `eclaircie` : ce que le marquage a donné, dans ses forêts seulement (D-0203 F5).
  enVente: { volumeAnnonceM3: number; enSeance: boolean; autorisee: boolean; livreeA: number | null; eclaircie: Eclaircie | null } | null;
  chantier: boolean;
  ventes: { jour: Date }[];
  nouvelles: { jour: Date; nom: NomDeNouvelle; montant?: Centimes }[];
}

// Une année du programme, et son premier jour dans le calendrier du joueur.
export interface AnneeDuPlan<Date = number> {
  annee: number;
  debutLe: Date;
}

// Ce qu'on peut déposer aujourd'hui, et le programme que propose le professionnel.
export interface DepotDePlan<Date = number> {
  coutCentimes: Centimes;
  mois: number;
  annees: AnneeDuPlan<Date>[];
  programme: CoupePrevue[];
}

export interface VueDuPlan<Date = number> {
  obligatoire: boolean;
  seuilHa: number;
  surfaceHa: number;
  dureeAnnees: number;
  toleranceAnnees: number;
  forets: { unite: number; surfaceHa: number; essencePrincipale: string }[];
  enVigueur: { agreeLe: Date; finLe: Date } | null;
  enInstruction: { type: 'plan' | 'avenant' | 'redessin'; reponseLe: Date } | null;
  // null pendant une instruction. `avenant` garde le programme actuel, à modifier.
  nouveau: DepotDePlan<Date> | null;
  avenant: DepotDePlan<Date> | null;
}

export interface VueDeGestion<Date = number> {
  unites: number[];
  surfaceHa: number;
  volumeMaxM3: number;
  tauxDeRemuneration: number;
  dureeAns: number;
  preavisMois: number;
  // null : une offre, que le joueur peut accepter.
  contrat: { debutLe: Date; finLe: Date | null; venduM3: number; enVenteM3: number } | null;
}

export interface VueDuGestionnaire<Date = number> {
  nombreDeParcelles: number;
  surfaceHa: number;
  // Aucun gestionnaire n'accepte moins.
  tauxMinimum: number;
  dureeAns: number;
  preavisMois: number;
  contrat: { taux: number; volumeMaxM3: number; venduM3: number; enVenteM3: number; debutLe: Date; finLe: Date | null } | null;
}

export interface ForetAGerer<Date = number> {
  // La plus grande des parcelles.
  unite: number;
  unites: number[];
  surfaceHa: number;
  type: string;
  essencePrincipale: string;
  volumeMaxM3: number;
  depuis: Date;
}

export interface ForetAVendre<Date = number> {
  unite: number;
  surfaceHa: number;
  type: string;
  essencePrincipale: string;
  classe: ClasseDuPeuplement;
  exploitabilite: ClasseDExploitabilite;
  prixDemandeCentimes: Centimes;
  depuis: Date;
}

export interface SituationDuJoueur<Date = number> {
  tresorerieCentimes: Centimes;
  disponibleCentimes: Centimes;
  miennes: number[];
  // Parcelles que d'autres lui confient (U-0110).
  gerees: number[];
  achats: { unite: number; signatureLe: Date }[];
  // Rangs de ses scieries, et de celles dont le parc est plein : elles ne reçoivent plus de bois.
  scieries: number[];
  parcsSatures: number[];
  objectifsAtteints: string[];
  // Ses forêts réunies ou découpées, pour la carte (U-0167).
  redessins: Redessin[];
  // Alerte urgente (D-0253 P3) ; `saisieLe` : jour où la banque se servira.
  retardDePret: { impayeCentimes: Centimes; saisieLe: Date | null } | null;
}

const M2_PAR_HA = 10_000; // constante : unité de surface
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const TOUT_LE_VOLUME = 10_000; // constante : parts d'essence en dix-millièmes
const CLASSES: ClasseQualite[] = ['Q1', 'Q2', 'Q3', 'rebut'];

export function creerVueDesParcelles(monde: () => Monde, p: Parametres, reglementation: ReturnType<typeof creerReglementation>) {
  const lois = lectureEnMemoire(p);
  const projection = creerProjection(p);
  const valeurs = creerValeurDesForets(monde, p);
  const expertises = creerExpertises(p);
  const assurances = creerAssurances(monde, p);
  const debroussaillement = creerDebroussaillement(monde, p);
  const certifications = creerCertifications(monde, p);
  const { exigeDuCertifie } = creerBoisCertifie(monde, p);
  const patrimoine = creerPatrimoineDuJoueur(monde, p);
  const verification = creerVerification(monde, p, expertises, valeurs);
  const gestions = creerGestionPourAutrui(monde, p);
  const { plan } = verification;
  const lecteur = (etat: EtatPartie): LireModule => <T>(module: string) => etat.modules[module] as T;
  const tauxDeFrais = Object.values(lireTable(p, 'frais_acquisition_foret')).reduce((s, taux) => s + taux, 0);
  const surfaceHa = (rang: number) => monde().unites[rang].surfaceM2 / M2_PAR_HA;

  function uniteDe(etat: EtatPartie, rang: number): UniteForestiere {
    const unite = (etat.modules.croissance as EtatDeLaForet).unites[rang];
    if (unite === undefined) throw new RangeError(`parcelle inconnue : ${rang}`);
    return unite;
  }

  const essencePrincipale = ({ essences }: UniteForestiere) => essences.reduce((plus, e) => (e.dixMilliemes > plus.dixMilliemes ? e : plus)).essence;

  function projeter({ id, type, peuplement }: UniteForestiere, volumeM3ParHa: number): VueDExpertise['projection'] {
    const age = peuplement.traitement === 'irregulier' ? undefined : peuplement.ageJours / JOURS_PAR_AN;
    const horizons = [0, ...expertises.horizonsDeProjection()];
    const annees = projection.projeter({ parcelles: [{ id, type, age, volumeM3ParHa }] }, id, Math.max(...horizons), { eclaircie: 'aucune' });
    return horizons.map((dansAns) => ({ dansAns, volumeM3Ha: annees[dansAns] }));
  }

  function vueDExpertise(etat: EtatPartie, rang: number, connue: UniteForestiere): VueDExpertise {
    const forets = etat.modules.forets as EtatDesForets;
    const { jour, ageJours } = forets.expertises[rang];
    const { peuplement, essences } = connue;
    const volumeM3Ha = versM3ParHa(volumeSurPied(peuplement));
    const { indices } = etat.modules.marche as EtatDuMarche;
    const valeurDuBoisCentimes = valeurs.valeurDuBois(connue, rang, indices);
    // Tout le bois sur pied : ce qui part à l'industrie y est, sous le nom de rebut.
    const partDe = ({ qualites, partEnIndustrie }: EssenceDuMonde, classe: ClasseQualite) => (classe === 'rebut' ? partEnIndustrie : qualites[classe] * (1 - partEnIndustrie));
    const parEssence = new Map(essences.map(({ essence }) => [essence, { ...monde().essences[essence], qualites: avecLeGain(monde().essences[essence].qualites, connue.classesGagnees) }]));
    const qualite = (classe: ClasseQualite) => essences.reduce((somme, e) => somme + (partDe(parEssence.get(e.essence)!, classe) * e.dixMilliemes) / TOUT_LE_VOLUME, 0);
    return {
      jour,
      ageJours: etat.jourCourant - jour,
      marge: margeDUneExpertise(p),
      ageAns: ageJours === null || peuplement.traitement === 'irregulier' ? null : Math.floor(ageJours / JOURS_PAR_AN),
      volumeM3: volumeM3Ha * surfaceHa(rang),
      volumeM3Ha,
      essences: essences.map((e) => ({ essence: e.essence, part: e.dixMilliemes / TOUT_LE_VOLUME })).sort((a, b) => b.part - a.part),
      classesDeDiametre: monde().classesDeDiametre,
      volumesParClasseM3: peuplement.volumeParClasse.map((v) => versM3ParHa(v) * surfaceHa(rang)),
      qualites: Object.fromEntries(CLASSES.map((classe) => [classe, qualite(classe)])) as Record<ClasseQualite, number>,
      projection: projeter(connue, volumeM3Ha),
      valeurDuBoisCentimes,
      valeurDeLaForetCentimes: valeurs.valeurDeLaForet(connue, rang, indices, 'joueur'),
    };
  }

  const eclairciesDe = creerEclairciesAuChoix(monde, p, valeurs);
  const taxeFonciere = creerTaxeFonciere(monde, p);
  const prixMinimum = (valeurCentimes: Centimes): Centimes => prixMinimumParDefaut(Math.max(0, valeurCentimes), lireNombre(p, 'prix_minimum_defaut'));

  // Les volumes et les montants viennent de l'expertise, jamais du peuplement vrai.
  function coupesProposees(etat: EtatPartie, rang: number, connue: UniteForestiere | null): CoupeProposee[] {
    const vraie = uniteDe(etat, rang);
    const { indices } = etat.modules.marche as EtatDuMarche;
    const forets = etat.modules.forets as EtatDesForets;
    const estAuJoueur = forets.acquises[rang] === monde().joueur;
    const estCertifiee = forets.certifications.some((c) => c.unite === rang);
    const siennes = scieriesDuJoueur(lecteur(etat), monde()).filter((s) => !estSaisie(lecteur(etat), s.id));
    return SORTES_DE_COUPE.flatMap((sorte): CoupeProposee[] => {
      const possible = coupeDuJoueur(sorte, vraie, monde(), p);
      if (possible === null) return [];
      const estimee = connue === null ? null : coupeDuJoueur(sorte, connue, monde(), p);
      const { repartDeZero } = possible;
      const contexte = { lire: lecteur(etat), jourDeJeu: etat.jourCourant };
      const verdict = reglementation.verifier({ unite: rang, repartDeZero, ...(sorte === 'chablis' ? { chablis: true } : {}) }, contexte);
      const prevue = estAuJoueur ? plan.coupePrevue(forets, rang, sorte, etat.jourCourant) : null;
      const seulTenantHa = verdict.statut === 'permise' || !repartDeZero ? null : reglementation.surfaceDUnSeulTenantHa(rang, contexte);
      const bois = estimee === null || connue === null ? null : boisDeLaCoupe(estimee, connue, monde());
      const valeurCentimes = bois === null ? null : valeurs.valeurDesComposants(bois, rang, indices);
      return [{
        sorte,
        volumeM3: bois === null ? null : versM3(volumeTotal(bois)),
        valeurCentimes,
        parDiametre: bois === null ? null : boisParDiametre(arbresDeLaCoupe(estimee!, connue!), bois, siennes, monde()),
        seanceOuverte: bois === null || peutPasserEnSeance(bois),
        autorisationMois: verdict.statut === 'permise' ? 0 : lireNombre(p, 'delai_autorisation_coupe_mois'),
        amendeEncourueCentimes: verdict.statut === 'permise' ? null : verdict.amendeEncourueCentimes,
        prevueAuPlanPour: prevue === null ? null : debutDeLAnnee(prevue.annee),
        surfaceDUnSeulTenantHa: seulTenantHa === null || seulTenantHa === surfaceHa(rang) ? null : seulTenantHa,
        limiteDeCertificationHa: repartDeZero && estCertifiee && certifications.depasseLaLimite(rang, vraie) ? certifications.limiteDeCoupeRaseHa(rang, vraie) : null,
        eclaircies: possible.eclaircie === undefined ? [] : eclairciesDe(rang, connue, indices, siennes),
        renouvellementCentimes: repartDeZero ? coutDeRenouvellement(vraie, monde()) + coutDuDegagement(vraie, monde()) : 0,
        prixMinimumCentimes: valeurCentimes === null ? null : prixMinimum(valeurCentimes),
        scieriesPossibles: siennes.filter((s) => peutToutScier(s, { composants: boisDeLaCoupe(possible, vraie, monde()) }, monde())).map((s) => s.rang),
      }];
    });
  }

  function impotsDe(rang: number, unite: UniteForestiere): NonNullable<VueDeParcelle['impots']> {
    const { impotCentimes, exonereCentimes } = taxeFonciere.parAn(rang, unite);
    return { parAnCentimes: impotCentimes - exonereCentimes, exonereCentimes };
  }

  function debroussaillementDe({ debroussaillees }: EtatDesForets, rang: number): NonNullable<VueDeParcelle['debroussaillement']> {
    const faite = debroussaillees.find((d) => d.unite === rang);
    return {
      premierPassageCentimes: debroussaillement.coutDuPremierPassage(rang),
      entretienAnnuelCentimes: debroussaillement.coutDeLEntretien(rang),
      entretien: faite === undefined ? null : { echeanceLe: faite.echeanceLe, arrete: faite.arretee },
    };
  }

  function jardinageDe({ jardinage, eclaircieLe }: UniteForestiere, jour: number): VueDeParcelle['jardinage'] {
    const parDefaut = jardinageParDefaut(p);
    const reglage = jardinage ?? parDefaut;
    return { reglage, rotation: BORNES_DE_LA_ROTATION, prelevementMax: parDefaut.prelevementMax, prochainPassageLe: Math.max(jour, prochainPassageLe(eclaircieLe, reglage.rotationAnnees)) };
  }

  function vueDeVente(etat: EtatPartie, rang: number): VueDeVente | null {
    const annonce = (etat.modules.forets as EtatDesForets).annonces.find((a) => a.unite === rang);
    if (annonce === undefined) return null;
    const prixDemandeCentimes = valeurs.prixDemande(annonce);
    const [min, max] = lireListe(p, 'delai_vente_foret_mois');
    const [dureeMin, dureeMax] = laBanque(p).duree_ans;
    const cout = prixDemandeCentimes + valeurs.fraisDeLAcheteur(prixDemandeCentimes);
    const enRetard = (etat.modules.emprunts as EtatDesEmprunts).impayeCentimes > 0;
    return {
      prixDemandeCentimes,
      tauxDeFrais,
      delaiMois: [min, max],
      droitDePriorite: droitsDePriorite(surfaceHa(rang), false).length > 0,
      pretMaximumCentimes: enRetard ? 0 : Math.min(cout, patrimoine.capaciteDEmprunt(lecteur(etat), etat.jourCourant, prixDemandeCentimes)),
      dureeDuPretAnnees: [dureeMin, dureeMax],
    };
  }

  function certificationDe(etat: EtatPartie, rang: number): VueDeParcelle['certification'] {
    const sienne = (etat.modules.forets as EtatDesForets).certifications.find((c) => c.unite === rang);
    const lire = lecteur(etat);
    const desBots = scieriesOuvertes(lire, monde()).filter((s) => exploitantDe(lire, monde(), s) === s.id);
    return {
      coutParAnCentimes: certifications.coutParAn(rang),
      limiteDeCoupeRaseHa: certifications.limiteDeCoupeRaseHa(rang, uniteDe(etat, rang)),
      scieries: { ouvertes: desBots.length, exigeantes: desBots.filter((s) => exigeDuCertifie(s, { lire, jourDeJeu: etat.jourCourant, graine: etat.graine })).length },
      engagement: sienne === undefined ? null : {
        referentiel: sienne.referentiel, echeanceLe: sienne.echeanceLe, arretee: sienne.arretee,
        suspendueJusquAu: certifications.estSuspendue(sienne, etat.jourCourant) ? certifications.finDeSuspension(sienne) : null,
      },
    };
  }

  function venteParLeJoueur(etat: EtatPartie, rang: number, connue: UniteForestiere | null): VueDeParcelle['venteDeMaForet'] {
    const { annonces, promesses } = etat.modules.forets as EtatDesForets;
    const annonce = annonces.find((a) => a.unite === rang && a.prixMinimum !== undefined);
    const promesse = promesses.find((v) => v.unite === rang);
    const { indices } = etat.modules.marche as EtatDuMarche;
    return {
      valeurCentimes: connue === null ? null : valeurDeRevente(valeurs.valeurDeLaForet(connue, rang, indices, 'joueur')),
      annonce: annonce === undefined ? null : { prixMinimumCentimes: annonce.prixMinimum!, depuis: annonce.depuis },
      promesse: promesse === undefined ? null : { prixCentimes: promesse.prix, signatureLe: promesse.signatureLe },
      tauxDeFraisDuVendeur: lireNombre(p, 'frais_vente_pct'),
      tauxDeFraisDeLAcheteur: tauxDeFrais,
      empechement: verification.refus({ type: 'vendre_la_foret', unite: rang, prixMinimum: 1 }, etat.jourCourant, lecteur(etat)),
    };
  }

  function documentDeGestion(etat: EtatPartie, rang: number): VueDeParcelle['documentDeGestion'] {
    const forets = etat.modules.forets as EtatDesForets;
    const { archetype, surfaceHa: totale } = proprietesActuelles(monde(), forets).de(rang);
    if (archetype === 'publique') return 'amenagement';
    if (archetype === 'joueur' && plan.enVigueur(forets, etat.jourCourant) !== null) return 'plan_agree';
    if (totale < lireNombre(p, 'seuil_psg_ha')) return 'aucun';
    return archetype === 'joueur' ? 'a_faire' : 'psg';
  }

  function planDesForets(etat: EtatPartie, rang: number): VueDuPlan {
    const lire = lecteur(etat);
    const jour = etat.jourCourant;
    const forets = etat.modules.forets as EtatDesForets;
    const { unites, surfaceHa: totale } = proprietesActuelles(monde(), forets).de(rang);
    const actuel = plan.enVigueur(forets, jour);
    const { enInstruction } = planDuJoueur(forets);
    const deposer = (type: 'plan' | 'avenant', coutCentimes: Centimes, programme: CoupePrevue[]): DepotDePlan => {
      const [premiere, derniere] = plan.anneesDuProgramme(type, forets, jour);
      const annees = Array.from({ length: derniere - premiere + 1 }, (_, i) => ({ annee: premiere + i, debutLe: debutDeLAnnee(premiere + i) }));
      return { coutCentimes, mois: plan.mois[type], annees, programme };
    };
    return {
      obligatoire: totale >= lireNombre(p, 'seuil_psg_ha'),
      seuilHa: lireNombre(p, 'seuil_psg_ha'),
      surfaceHa: totale,
      dureeAnnees: plan.dureeAnnees,
      toleranceAnnees: plan.toleranceAnnees,
      forets: unites.map((unite) => ({ unite, surfaceHa: surfaceHa(unite), essencePrincipale: essencePrincipale(uniteDe(etat, unite)) })),
      enVigueur: actuel === null ? null : { agreeLe: actuel.agreeLe, finLe: actuel.finLe },
      enInstruction: enInstruction === null ? null : { type: enInstruction.type, reponseLe: enInstruction.reponseLe },
      nouveau: enInstruction === null ? deposer('plan', plan.cout(forets), plan.programmePropose(jour, lire)) : null,
      avenant: enInstruction === null && actuel !== null ? deposer('avenant', plan.coutDUnAvenant, plan.programmeActuel(forets, jour)) : null,
    };
  }

  function gestionDe(etat: EtatPartie, rang: number): VueDeGestion | null {
    const forets = etat.modules.forets as EtatDesForets;
    const contrat = contratDeGestionSur(monde(), forets, rang);
    const accord = contrat ?? offreDeGestionSur(monde(), forets, rang);
    if (accord === null) return null;
    const { unites, surfaceHa: totale } = proprietesActuelles(monde(), forets).de(rang);
    return {
      unites,
      surfaceHa: totale,
      volumeMaxM3: accord.volumeMaxM3,
      tauxDeRemuneration: lireNombre(p, 'taux_remuneration_gestion'),
      dureeAns: lireNombre(p, 'duree_contrat_gestion_ans'),
      preavisMois: lireNombre(p, 'preavis_resiliation_mois'),
      contrat: contrat === null ? null : { debutLe: contrat.debutLe, finLe: contrat.finLe, venduM3: contrat.venduM3, enVenteM3: gestions.enVenteM3(contrat, { lire: lecteur(etat) }) },
    };
  }

  function gestionnaireDuJoueur(etat: EtatPartie, rang: number): VueDuGestionnaire {
    const forets = etat.modules.forets as EtatDesForets;
    const { unites, surfaceHa: totale } = proprietesActuelles(monde(), forets).de(rang);
    const { confiee } = forets.gestion;
    return {
      nombreDeParcelles: unites.length,
      surfaceHa: totale,
      tauxMinimum: lireNombre(p, 'taux_remuneration_gestion'),
      dureeAns: lireNombre(p, 'duree_contrat_gestion_ans'),
      preavisMois: lireNombre(p, 'preavis_resiliation_mois'),
      contrat: confiee === null ? null : { taux: confiee.taux, volumeMaxM3: confiee.volumeMaxM3, venduM3: confiee.venduM3, enVenteM3: gestions.enVenteM3(confiee, { lire: lecteur(etat) }), debutLe: confiee.debutLe, finLe: confiee.finLe },
    };
  }

  function serieDeLaParcelle(etat: EtatPartie, rang: number): NonNullable<VueDeParcelle['serie']> {
    const forets = etat.modules.forets as EtatDesForets;
    const actuelle = serieDe(forets, rang);
    const libres = proprietesActuelles(monde(), forets).de(rang).unites.filter((unite) => unite !== rang && serieDe(forets, unite) === null);
    return {
      actuelle: actuelle === null ? null : verification.series.vue(actuelle, etat.jourCourant, lecteur(etat)),
      libres: libres.map((unite) => ({ unite, surfaceHa: surfaceHa(unite), essencePrincipale: essencePrincipale(uniteDe(etat, unite)) })),
    };
  }

  function redessinDeLaParcelle(etat: EtatPartie, rang: number): NonNullable<VueDeParcelle['redessin']> {
    const { redessin } = verification;
    const forets = etat.modules.forets as EtatDesForets;
    const { acquises } = forets;
    const planOccupe = plan.refusDUnAvenant(verification.disponible(lecteur(etat)), etat.jourCourant, forets);
    const siennes = monde().unites[rang].voisines.filter((unite) => acquises[unite] === monde().joueur);
    return {
      voisines: siennes.map((unite) => ({
        unite, surfaceHa: surfaceHa(unite), essencePrincipale: essencePrincipale(uniteDe(etat, unite)),
        empechement: redessin.refusDeReunir([rang, unite], etat.jourCourant, lecteur(etat)) ?? planOccupe,
      })),
      empechementDeDecouper: redessin.refusDeCouperEnDeux(rang, etat.jourCourant, lecteur(etat)) ?? planOccupe,
      avenant: plan.enVigueur(forets, etat.jourCourant) === null ? null : { coutCentimes: plan.coutDUnAvenant, mois: plan.mois.avenant },
    };
  }

  function vueDeLaParcelle(etat: EtatPartie, rang: number): VueDeParcelle {
    const unite = uniteDe(etat, rang);
    const forets = etat.modules.forets as EtatDesForets;
    const { classe: exploitabilite, desserte } = monde().unites[rang];
    const { archetype } = proprietesActuelles(monde(), forets).de(rang);
    const aMoi = archetype === 'joueur';
    const gestion = aMoi ? null : gestionDe(etat, rang);
    const jyVends = aMoi || (gestion !== null && gestion.contrat !== null);
    const connue = uniteExpertisee(unite, forets, rang);
    const marche = etat.modules.marche as EtatDuMarche;
    // Une grosse coupe se vend en plusieurs lots, tous par le même canal (D-0295 P1).
    const lots = marche.lots.filter((l) => l.unite === rang && (jyVends ? l.revente === undefined : l.enVenteDepuis !== null));
    const negociation = forets.negociations.find((n) => n.unite === rang);
    const achat = forets.promesses.find((v) => v.unite === rang && v.acheteur === monde().joueur);
    const retirable = { type: 'vendre_une_coupe', unite: rang, coupe: 'finale', enSeance: true, prixMinimum: 1, auDelaDuVolume: true } as const;
    const proposees = jyVends ? coupesProposees(etat, rang, connue) : [];
    // Dans une forêt qu'il gère, c'est le propriétaire qui replante.
    const coupes = aMoi ? proposees : proposees.map((c) => ({ ...c, renouvellementCentimes: 0, scieriesPossibles: [] }));
    const contrat = aMoi ? forets.assurances.find((a) => a.unite === rang) : undefined;
    const degagement = aMoi ? forets.degagements.find((d) => d.unite === rang) : undefined;

    const dossier = aMoi ? forets.dossiersDAide.find((d) => d.unite === rang) : undefined;

    return {
      unite: rang,
      surfaceHa: surfaceHa(rang),
      type: unite.type,
      essencePrincipale: essencePrincipale(unite),
      classe: classeDuPeuplement(unite, p),
      exploitabilite,
      proprietaire: aMoi ? 'moi' : archetype === 'publique' ? 'public' : 'prive',
      desserte,
      impots: aMoi ? impotsDe(rang, unite) : null,
      documentDeGestion: documentDeGestion(etat, rang),
      plan: aMoi && !forets.saisies.includes(rang) ? planDesForets(etat, rang) : null,
      expertise: connue === null ? null : vueDExpertise(etat, rang, connue),
      expertiseRendueLe: forets.expertisesCommandees.find((e) => e.unite === rang)?.rendueLe ?? null,
      prixDUneExpertiseCentimes: expertises.prix(monde().unites[rang], connue !== null),
      delaiDUneExpertiseJours: lireNombre(p, 'delai_expertise_jours'),
      aVendre: aMoi ? null : vueDeVente(etat, rang),
      negociation: negociation === undefined ? null : {
        offreCentimes: negociation.offre,
        contrePropositionCentimes: negociation.contreProposition,
        relancePossibleLe: negociation.echanges === null ? negociation.jour + lireNombre(p, 'delai_relance_jours') : null,
      },
      achat: achat === undefined ? null : { prixCentimes: achat.prix, fraisCentimes: achat.frais, pretCentimes: achat.pret?.montant ?? 0, signatureLe: achat.signatureLe },
      coupes,
      empechement: jyVends && coupes.length > 0 ? verification.refus({ ...retirable, coupe: coupes[0].sorte }, etat.jourCourant, lecteur(etat)) : null,
      degagement: degagement === undefined ? null : { coutCentimes: degagement.cout, jusquAu: degagement.jusquAu, retardAns: lireNombre(p, 'retard_sans_degagement_ans') },
      aide: dossier === undefined ? null : { montantCentimes: dossier.montant, jusquAu: dossier.jusquAu, travauxFinisLe: dossier.travauxFinisLe },
      traitement: aMoi ? { actuel: unite.peuplement.traitement, autre: autreTraitement(unite), conversion: conversionEnCours(unite, lois, lireNombre(p, 'tolerance_structure_irreguliere')) } : null,
      jardinage: aMoi && unite.peuplement.traitement === 'irregulier' ? jardinageDe(unite, etat.jourCourant) : null,
      assurance: contrat === undefined ? null : { garantie: { formule: contrat.formule, capitalParHa: contrat.capitalParHa }, primeCentimes: assurances.prime(rang, contrat), echeanceLe: contrat.echeanceLe, resiliee: contrat.resiliee },
      garantiesProposees: aMoi && contrat === undefined && !forets.saisies.includes(rang) ? assurances.garanties.map((garantie) => ({ garantie, primeCentimes: assurances.prime(rang, garantie) })) : [],
      debroussaillement: aMoi && !forets.saisies.includes(rang) ? debroussaillementDe(forets, rang) : null,
      certification: aMoi && !forets.saisies.includes(rang) ? certificationDe(etat, rang) : null,
      venteDeMaForet: aMoi && !forets.saisies.includes(rang) ? venteParLeJoueur(etat, rang, connue) : null,
      gestion,
      gestionnaire: aMoi ? gestionnaireDuJoueur(etat, rang) : null,
      saisie: forets.saisies.includes(rang),
      serie: aMoi ? serieDeLaParcelle(etat, rang) : null,
      redessin: aMoi && !forets.saisies.includes(rang) ? redessinDeLaParcelle(etat, rang) : null,
      mesScieries: aMoi ? scieriesDuJoueur(lecteur(etat), monde()).map((s) => s.rang) : [],
      rattacheeA: aMoi ? forets.rattachements[rang] ?? null : null,
      enVente: lots.length === 0 ? null : {
        volumeAnnonceM3: versM3(lots.reduce((somme, l) => somme + l.volumeAnnonce, 0)),
        enSeance: lots[0].enSeance,
        autorisee: lots[0].enVenteDepuis !== null,
        livreeA: lots[0].livreeA ?? null,
        eclaircie: aMoi ? lots[0].eclaircie ?? null : null,
      },
      chantier: (etat.modules.exploitation as EtatDeLExploitation).bois.some((b) => b.unite === rang),
      ventes: [...new Set(marche.ventes.filter((v) => v.unite === rang).map((v) => v.jour))].map((jour) => ({ jour })),
      nouvelles: forets.nouvelles.filter((n) => n.unite === rang).map(({ jour, nom, montant }) => ({ jour, nom, montant })),
    };
  }

  // D-0273 point 1 : la liste des forêts à vendre.
  function foretsAVendre(etat: EtatPartie): ForetAVendre[] {
    return (etat.modules.forets as EtatDesForets).annonces.filter((a) => a.prixMinimum === undefined).map((annonce) => {
      const unite = uniteDe(etat, annonce.unite);
      return {
        unite: annonce.unite,
        surfaceHa: surfaceHa(annonce.unite),
        type: unite.type,
        essencePrincipale: essencePrincipale(unite),
        classe: classeDuPeuplement(unite, p),
        exploitabilite: monde().unites[annonce.unite].classe,
        prixDemandeCentimes: valeurs.prixDemande(annonce),
        depuis: annonce.depuis,
      };
    });
  }

  // U-0110 : les forêts dont le propriétaire cherche un gestionnaire.
  function foretsAGerer(etat: EtatPartie): ForetAGerer[] {
    const forets = etat.modules.forets as EtatDesForets;
    const parId = new Map(proprietesActuelles(monde(), forets).proprietaires.map((pr) => [pr.id, pr]));
    return forets.gestion.offres.flatMap(({ proprietaire, depuis, volumeMaxM3 }): ForetAGerer[] => {
      const { unites, surfaceHa: totale } = parId.get(proprietaire)!;
      if (unites.length === 0) return [];
      const unite = unites.reduce((plus, u) => (surfaceHa(u) > surfaceHa(plus) ? u : plus));
      const { type } = uniteDe(etat, unite);
      return [{ unite, unites, surfaceHa: totale, type, essencePrincipale: essencePrincipale(uniteDe(etat, unite)), volumeMaxM3, depuis }];
    });
  }

  // Plein, le stock d'entrée n'a plus la place d'un camion.
  const parcs = creerParcAGrumes(monde, p);
  const placeAuParcM3 = (etat: EtatPartie, scierie: Scierie) =>
    versM3(parcs.placeALEntree(parcs.trier(scierie, lotsDuParc(etat.modules.stocks as EtatDesStocks, scierie))));

  function situationDuJoueur(etat: EtatPartie): SituationDuJoueur {
    const forets = etat.modules.forets as EtatDesForets;
    const { joueur } = monde();
    const miennes = Object.keys(forets.acquises).filter((unite) => forets.acquises[unite] === joueur).map(Number);
    const promesses = forets.promesses.filter((v) => v.acheteur === joueur);
    const { impayeCentimes, saisieLe } = etat.modules.emprunts as EtatDesEmprunts;
    const disponibleCentimes = verification.disponible(lecteur(etat));
    const scieries = scieriesDuJoueur(lecteur(etat), monde());
    const unCamionM3 = Math.min(...Object.values(monde().essences).map((e) => e.chargeCamionM3));
    return {
      tresorerieCentimes: disponibleCentimes + promisParLeJoueur(lecteur(etat), monde()),
      disponibleCentimes,
      miennes,
      gerees: proprietesActuelles(monde(), forets).proprietaires.filter((pr) => estConfiee(forets, pr.id)).flatMap((pr) => pr.unites),
      achats: promesses.map(({ unite, signatureLe }) => ({ unite, signatureLe })),
      scieries: scieries.map((s) => s.rang),
      parcsSatures: scieries.filter((s) => placeAuParcM3(etat, s) < unCamionM3).map((s) => s.rang),
      objectifsAtteints: forets.reussites.flatMap((nom) => OBJECTIFS_ATTEINTS_PAR[nom]!),
      redessins: (etat.modules.croissance as EtatDeLaForet).redessins ?? [],
      retardDePret: impayeCentimes === 0 ? null : { impayeCentimes, saisieLe },
    };
  }

  const refus = (etat: EtatPartie, commande: Parameters<typeof verification.refus>[0]) => verification.refus(commande, etat.jourCourant, lecteur(etat));

  return { vueDeLaParcelle, foretsAVendre, foretsAGerer, situationDuJoueur, refus };
}
