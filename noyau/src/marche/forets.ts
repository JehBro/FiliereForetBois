// Marché des forêts et joueur investisseur (D-0061, D-0163 J1 et J5).
//
// Le prix de référence : le sol nu et le peuplement (D-0303) ; le prix payé est majoré de
// `frais_acquisition_foret` ; la revente suit les mêmes règles, sans décote (D-0353 P1).
// Sous 4 ha, trois acteurs bots ont un droit de priorité, l'État en premier
// lorsqu'il en a un (S-0205, code forestier).

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';

export type TitulaireDePriorite = 'etat' | 'commune' | 'voisins';

export interface DroitDePriorite {
  titulaire: TitulaireDePriorite;
  delaiMois: number;
}

// D-0163 J1, S-0205 : seuil et délais fixés par la loi, cités par la décision.
const SURFACE_MAX_AVEC_PRIORITE_HA = 4; // constante : seuil légal (D-0163 J1, S-0205)
const DELAI_ETAT_MOIS = 3; // constante : délai légal de l'État (D-0163 J1, S-0205)
const DELAI_COMMUNE_ET_VOISINS_MOIS = 2; // constante : délai légal (D-0163 J1, S-0205)

// D-0303 P1 : le sol nu, plus le peuplement au plus grand de ce qu'il vaut coupé aujourd'hui
// et de ce que vaudront ses coupes futures. Ces deux valeurs portent sur toute la forêt.
export function prixDeReference(solNuHa: Centimes, surfaceHa: number, valeurDeConsommation: Centimes, valeurDAvenir: Centimes): Centimes {
  return Math.round(solNuHa * surfaceHa) + Math.max(valeurDeConsommation, valeurDAvenir);
}

export interface LotAEstimer {
  volumeM3: number;
  sciable: boolean;
  prixSciageM3: Centimes;
  prixIndustrieOuEnergieM3: Centimes;
}

// D-0303 P2 : le prix du sciage pour ce qui se scie, celui de l'industrie pour le reste.
export function valeurDeConsommation(lots: LotAEstimer[]): Centimes {
  return Math.round(lots.reduce((total, l) => total + l.volumeM3 * (l.sciable ? l.prixSciageM3 : l.prixIndustrieOuEnergieM3), 0));
}

// D-0313 P1 : couper tout oblige à replanter et coûte des frais de vente. `coutPlantationHa` :
// moyenne des essences de la forêt ; `partAide` : part des travaux payée par l'aide.
export function valeurDeConsommationNette(recettes: Centimes, surfaceHa: number, coutPlantationHa: Centimes, partAide: number, fraisVentePct: number): Centimes {
  return recettes - Math.round(coutPlantationHa * surfaceHa * (1 - partAide)) - appliquerTaux(recettes, tauxEnDixMilliemes(fraisVentePct));
}

// D-0304 P7 : à 12 mois pile, elle part.
export function annonceRetiree(moisSansAcheteur: number, delaiMois: number): boolean {
  return moisSansAcheteur >= delaiMois;
}

export function prixDAchat(prixDeReference: Centimes, fraisAcquisition: number): Centimes {
  if (fraisAcquisition < 0) throw new RangeError(`frais_acquisition_foret négatifs : ${fraisAcquisition}`);
  return prixDeReference + appliquerTaux(prixDeReference, tauxEnDixMilliemes(fraisAcquisition));
}

// L'État n'a de droit que si le bien jouxte une forêt domaniale ; il passe alors avant tous.
export function droitsDePriorite(surfaceHa: number, jouxteUneForetDomaniale: boolean): DroitDePriorite[] {
  if (surfaceHa >= SURFACE_MAX_AVEC_PRIORITE_HA) return [];
  const droits: DroitDePriorite[] = [];
  if (jouxteUneForetDomaniale) droits.push({ titulaire: 'etat', delaiMois: DELAI_ETAT_MOIS });
  droits.push({ titulaire: 'commune', delaiMois: DELAI_COMMUNE_ET_VOISINS_MOIS });
  droits.push({ titulaire: 'voisins', delaiMois: DELAI_COMMUNE_ET_VOISINS_MOIS });
  return droits;
}

// D-0304 P5 : celui qui prend la vente est tiré au sort à parts égales, parmi ceux qui le
// peuvent (l'État n'a parfois aucun droit). `tirage` est dans [0, 1[.
const TITULAIRES: TitulaireDePriorite[] = ['voisins', 'commune', 'etat'];

export function titulaireTireAuSort(tirage: number, possibles: TitulaireDePriorite[] = TITULAIRES): TitulaireDePriorite {
  if (!(tirage >= 0 && tirage < 1) || possibles.length === 0) throw new RangeError(`tirage refusé : ${tirage} parmi ${possibles.length} titulaires`);
  return possibles[Math.floor(tirage * possibles.length)];
}

// Les droits sont rangés par ordre de passage : le premier titulaire qui exerce l'emporte.
export function emporteLaVente(
  droits: DroitDePriorite[],
  exercent: TitulaireDePriorite[],
  acheteur: number,
): number | TitulaireDePriorite {
  const premier = droits.find((droit) => exercent.includes(droit.titulaire));
  return premier === undefined ? acheteur : premier.titulaire;
}

// D-0353 P1 : une forêt se revend au prix de référence ; les frais de vente se paient à part.
export const valeurDeRevente = (prixDeReference: Centimes): Centimes => prixDeReference;

// D-0361 P1 : qui gère pour autrui peut couper la pousse de tout le contrat, quand il veut.
export const volumeMaxDuContratDeGestion = (accroissementAnnuelM3: number, dureeContratAns: number): number => accroissementAnnuelM3 * dureeContratAns;

// D-0353 P4 : seuls les petits propriétaires confient leur forêt, et s'il y a une coupe à y faire
// (D-0361 P1). `tirage` est dans [0, 1[.
export const publieUneOffreDeGestion = (archetype: 'A1' | 'A2' | 'A3' | 'A4', gereLuiMeme: boolean, tirage: number, probaOffreGestion: number, coupePossibleDansLeVolume: boolean): boolean =>
  (archetype === 'A1' || archetype === 'A2') && !gereLuiMeme && tirage < probaOffreGestion && coupePossibleDansLeVolume;

// D-0361 P4 : un gestionnaire bot coupe comme un propriétaire bot, dans la limite du joueur.
export const volumeCoupeParLeGestionnaireBot = (volumeDUnProprietaireBotM3: number, limiteDuJoueurM3: number): number => Math.min(volumeDUnProprietaireBotM3, limiteDuJoueurM3);

export const gestionnaireBotAccepte = (partDesVentesOfferte: number, tauxRemuneration: number): boolean => partDesVentesOfferte >= tauxRemuneration;

export interface PeuplementAReunir {
  type: string;
  ageAns: number;
  surfaceHa: number;
}

// D-0353 P5, D-0384 P1 : quel que soit leur âge.
export function reunirDeuxPeuplements(a: PeuplementAReunir, b: PeuplementAReunir): PeuplementAReunir {
  if (a.type !== b.type) throw new RangeError(`peuplements de types différents : ${a.type} et ${b.type}`);
  const surfaceHa = a.surfaceHa + b.surfaceHa;
  return { type: a.type, ageAns: (a.ageAns * a.surfaceHa + b.ageAns * b.surfaceHa) / surfaceHa, surfaceHa };
}

export type OrdreCommun = 'coupe' | 'assurance' | 'debroussaillement';

// D-0384 P2 : un même ordre à toutes les forêts de la série.
export const ordreALaSerie = (forets: number[], ordre: OrdreCommun): { foret: number; ordre: OrdreCommun }[] => forets.map((foret) => ({ foret, ordre }));

// D-0386 : une forêt n'est que dans une série.
export const peutEntrerDansLaSerie = (dejaDansUneAutreSerie: boolean): boolean => !dejaDansUneAutreSerie;

// D-0386 : une coupe de série se vend forêt par forêt, chacune au prix de son expertise.
export const lotsDUneCoupeDeSerie = (forets: { foret: number; prixDExpertise: Centimes }[]): { foret: number; prixDemande: Centimes }[] =>
  forets.map(({ foret, prixDExpertise }) => ({ foret, prixDemande: prixDExpertise }));

// D-0386 : tout ou rien, car le joueur a vu le prix de la série entière.
export function executerLOrdreDeSerie(coutsParForet: Centimes[], tresorerie: Centimes): { fait: boolean; paye: Centimes } {
  const total = coutsParForet.reduce((s, cout) => s + cout, 0);
  return total > tresorerie ? { fait: false, paye: 0 } : { fait: true, paye: total };
}

export interface BoisAReunir {
  surfaceHa: number;
  volumeM3Ha: number;
  // Part de chaque essence dans le volume.
  essences: Record<string, number>;
}

// D-0361 P5 : les volumes s'additionnent ; chaque essence compte donc pour sa part du volume.
export function reunirEssencesEtVolumes(a: BoisAReunir, b: BoisAReunir): { volumeM3Ha: number; essences: Record<string, number> } {
  const volumeM3 = (bois: BoisAReunir) => bois.surfaceHa * bois.volumeM3Ha;
  const totalM3 = volumeM3(a) + volumeM3(b);
  const noms = [...new Set([...Object.keys(a.essences), ...Object.keys(b.essences)])];
  const essences = noms.map((e) => [e, ((a.essences[e] ?? 0) * volumeM3(a) + (b.essences[e] ?? 0) * volumeM3(b)) / totalM3]);
  return { volumeM3Ha: totalM3 / (a.surfaceHa + b.surfaceHa), essences: Object.fromEntries(essences) };
}

// D-0366 P1 : passé sa durée, le contrat se renouvelle d'année en année, avec chaque fois la pousse d'un an.
export const volumeCumuleDuContratDeGestion = (accroissementAnnuelM3: number, dureeContratAns: number, anneesEcoulees: number): number =>
  volumeMaxDuContratDeGestion(accroissementAnnuelM3, Math.max(dureeContratAns, anneesEcoulees));

export const volumeEncorePermis = (volumeCumuleM3: number, dejaCoupeM3: number): number => volumeCumuleM3 - dejaCoupeM3;

export const foretCouverteParLeContrat = (_acheteeApresLaSignature: boolean): boolean => true;

export const venteAdmiseParLeGestionnaire = (partDeLaCoupeVendue: number): boolean => partDeLaCoupeVendue === 1;

// D-0366 P1 : une coupe encore en vente à la reprise ne lui rapporte plus rien.
export const partDuGestionnaire = (recette: Centimes, tauxRemunerationGestion: number, venteMiseAvantLaReprise: boolean, repriseAvantLaVente: boolean): Centimes =>
  (venteMiseAvantLaReprise && !repriseAvantLaVente ? appliquerTaux(recette, tauxEnDixMilliemes(tauxRemunerationGestion)) : 0);

// D-0366 P1 : la surface la plus proche ; la première de la liste à égalité.
export function proprietaireBotDeMemeTaille(surfaceDuJoueurHa: number, proprietairesPrives: { surfaceHa: number }[]): number {
  const ecart = (rang: number) => Math.abs(proprietairesPrives[rang].surfaceHa - surfaceDuJoueurHa);
  return proprietairesPrives.reduce((proche, _, rang) => (ecart(rang) < ecart(proche) ? rang : proche), 0);
}

// D-0366 P2 : le mandat de gestion est exclusif.
export const joueurPeutVendreLuiMeme = (foretConfiee: boolean): boolean => !foretConfiee;

// D-0368 P6 : il tient jusqu'à la fin du préavis.
export const joueurPeutLivrerSaScierie = (foretConfiee: boolean, _enPreavis: boolean): boolean => !foretConfiee;

// D-0366 P3 et P4 : une seule scierie, qui sait scier tout le bois d'œuvre de la coupe.
export const livraisonASaScierieAdmise = (essencesDuBoisDOeuvre: string[], essencesSciees: string[], autorisation: boolean): boolean =>
  autorisation && essencesDuBoisDOeuvre.every((e) => essencesSciees.includes(e));

export const partageDeLaCoupeLivree = ({ boisDOeuvreM3, industrieEtEnergieM3 }: { boisDOeuvreM3: number; industrieEtEnergieM3: number }): { versLaScierieM3: number; auBordDeLaRouteM3: number } =>
  ({ versLaScierieM3: boisDOeuvreM3, auBordDeLaRouteM3: industrieEtEnergieM3 });
