// Module « contrats_d_appro » : vendre ou acheter du bois d'avance, année par année
// (D-0144 P4 et P8, D-0339 P2, D-0184 B11, D-0326 P7, U-0122).
//
// Le vendeur livre du bois coupé au bord de la route. Le prix est l'indice du jour de la signature,
// révisé tous les six mois. La livraison se juge sur l'année : une année mal servie coûte une
// pénalité, et le contrat baisse à ce qui a été livré. Du côté des bots, seules les forêts publiques en vendent : les propriétaires privés
// ne vendent que sur pied (D-0336 P1).

import type { Centimes } from '../argent/argent';
import { doitProposerUnContrat, limiteContrat, rompreLeContrat } from '../bots/gre-a-gre';
import { limiteScierie } from '../bots/limites';
import { versM3 } from '../foret/grandeurs';
import { groupeDeLEssence } from '../foret/lois-du-fichier';
import { boisFaconnePublic, contratLivreSurLAnnee, dureeDeContratAdmise, signerContrat, type ContratAppro } from '../marche/contrats';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import type { ClasseQualite } from '../supply/stocks';
import { estPremierJourDeLAnnee, estPremierJourDuMois } from '../temps/calendrier';
import { creerBoisCertifie, type Lecture } from './bois-certifie';
import { creerBoisFaconne } from './bois-faconne';
import type { EtatDesBots } from './bots';
import type { LireModule } from './commandes-de-foret';
import { creerCoupesDesProprietaires } from './coupes-des-proprietaires';
import { estSaisie, exploitantDe, scieCetteEssence, scieriesDuJoueur, scieriesOuvertes } from './exploitants';
import { scierieRemiseCeSoir } from './depart-des-scolytes';
import { creerExterieurDuBassin } from './exterieur-du-bassin';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde, Scierie } from './monde';
import { annoncer, payer } from './ordres';
import type { EtatDesStocks } from './stocks-et-transport';
import { creerValeurDesScieries } from './valeur-des-scieries';
import { creerValeurDuBoisAuParc } from './valeur-du-bois-au-parc';
import type { QualiteSciable } from './valeurs';

export interface Contrat {
  id: number;
  vendeur: string;
  // Rang de la scierie qui achète. Le contrat suit la scierie si elle change de main.
  scierie: number;
  essence: string;
  volumeAnnuelM3: number;
  dureeAns: number;
  signeLe: number;
  prix: ContratAppro;
  // Années finies depuis la signature.
  annees: number;
  // Livré dans l'année en cours, avance de la précédente comprise.
  livreM3: number;
}

export interface EtatDesContratsDAppro {
  // Numéro du dernier contrat signé : un numéro ne sert qu'une fois.
  dernier: number;
  contrats: Contrat[];
  // Par forêt publique et par essence, ce qu'elle pense mettre au bord de la route en un an, en m³
  // de bois à scier ; null avant le premier calcul de l'année.
  offreAnnuelleM3: Record<string, Record<string, number>> | null;
}

export type CommandeDeContrat =
  | { type: 'signer_un_contrat'; scierie: number; vendeur: string; essence: string; volumeAnnuelM3: number; dureeAns: number }
  | { type: 'rompre_un_contrat'; contrat: number };
export type RefusDeContrat = 'contrat_inconnu' | 'contrat_impossible' | 'contrat_trop_gros';

// Ce qu'un partenaire accepte de signer aujourd'hui.
export interface PropositionDeContrat {
  scierie: number;
  vendeur: string;
  essence: string;
  maxAnnuelM3: number;
}

export const MODULE_DES_CONTRATS = 'contrats_d_appro';
const QUALITES: QualiteSciable[] = ['Q1', 'Q2', 'Q3'];
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier
const TRIMESTRES_PAR_AN = 4; // constante : calendrier

export function lireCommandeDeContrat(recu: unknown): CommandeDeContrat | null {
  const { type, contrat, scierie, vendeur, essence, volumeAnnuelM3, dureeAns } = (recu ?? {}) as Record<string, unknown>;
  const entier = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0;
  if (type === 'rompre_un_contrat') return entier(contrat) ? { type, contrat: contrat as number } : null;
  if (type !== 'signer_un_contrat' || typeof vendeur !== 'string' || typeof essence !== 'string') return null;
  if (!entier(scierie) || !entier(volumeAnnuelM3) || volumeAnnuelM3 === 0 || !entier(dureeAns)) return null;
  return { type, scierie: scierie as number, vendeur, essence, volumeAnnuelM3: volumeAnnuelM3 as number, dureeAns: dureeAns as number };
}

const contratsEnCours = (lire: LireModule): Contrat[] => lire<EtatDesContratsDAppro>(MODULE_DES_CONTRATS).contrats;
const resteDeLAnneeM3 = ({ volumeAnnuelM3, livreM3 }: Contrat): number => Math.max(0, volumeAnnuelM3 - livreM3);

export const finDeLAnnee = ({ signeLe, annees }: Contrat): number => signeLe + (annees + 1) * JOURS_PAR_AN;

// Ce qu'une scierie attend de ses contrats dans les trois mois qui viennent (D-0184 B2) : ce qui
// reste à livrer, réparti jusqu'à la fin de l'année du contrat.
export const attenduParContratM3 = (lire: LireModule, { rang }: Scierie, jour: number): number =>
  contratsEnCours(lire).filter((c) => c.scierie === rang).reduce((s, c) => s + resteDeLAnneeM3(c) * Math.min(1, JOURS_PAR_AN / TRIMESTRES_PAR_AN / Math.max(1, finDeLAnnee(c) - jour)), 0);

export const finDuContrat = ({ signeLe, dureeAns }: Contrat): number => signeLe + dureeAns * JOURS_PAR_AN;

// Ce qui devrait arriver entre deux dates qui se suivent, à partir d'aujourd'hui : ce qui reste de l'année du
// contrat se répartit jusqu'à son terme, puis chaque année à parts égales.
export function livraisonsPrevues(contrat: Contrat, dates: number[], jour: number): number[] {
  const finDeCetteAnnee = finDeLAnnee(contrat);
  const parJourCetteAnnee = resteDeLAnneeM3(contrat) / Math.max(1, finDeCetteAnnee - jour);
  const joursEntre = (debut: number, fin: number) => Math.max(0, fin - debut);
  return dates.slice(1).map((jusquAu, rang) => {
    const [de, a] = [Math.max(dates[rang], jour), Math.min(jusquAu, finDuContrat(contrat))];
    return joursEntre(de, Math.min(a, finDeCetteAnnee)) * parJourCetteAnnee + (joursEntre(Math.max(de, finDeCetteAnnee), a) * contrat.volumeAnnuelM3) / JOURS_PAR_AN;
  });
}

// D-0339 P3, en années.
export const dureesDesContrats = (p: Parametres): { min: number; max: number } => {
  const { min, max } = lireTable(p, 'duree_contrat_appro');
  return { min, max };
};

export function creerReglesDesContrats(monde: () => Monde, p: Parametres) {
  const periodeDeRevision = Math.round((lireNombre(p, 'periode_revision_contrat_mois') * JOURS_PAR_AN) / MOIS_PAR_AN);
  const tauxDePenalite = lireNombre(p, 'penalite_rupture_contrat');
  const partVisee = lireNombre(p, 'part_contrat_cible');
  const primeDeSecurite = lireNombre(p, 'prime_securite');
  const margeCible = lireNombre(p, 'marge_cible');
  const exterieur = creerExterieurDuBassin(monde, p);
  const valeurs = creerValeurDesScieries(p);
  const { valeurAuParcM3, transportM3 } = creerValeurDuBoisAuParc(monde, p);
  const { exigeDuCertifie } = creerBoisCertifie(monde, p);

  // D-0127 : au bord de la route, l'indice sur pied plus la coupe et le débardage, au coût moyen du bassin.
  function indiceAuBordDeLaRoute(essence: string, lire: LireModule): Record<QualiteSciable, Centimes> {
    const surPied = lire<EtatDuMarche>('marche').indices[monde().essences[essence].scie!.prixSurPied];
    const prix = (q: QualiteSciable) => Math.round(monde().recolte.prixDeReferenceDeLaClasse(surPied, q as ClasseQualite, groupeDeLEssence(essence))) + exterieur.travauxMoyensM3();
    return { Q1: prix('Q1'), Q2: prix('Q2'), Q3: prix('Q3') };
  }

  // Prix moyen d'une essence, selon les qualités que ses arbres donnent dans la région.
  function moyenM3(essence: string, prixDe: (q: QualiteSciable) => number): number {
    const { qualites } = monde().essences[essence];
    const total = QUALITES.reduce((s, q) => s + qualites[q], 0);
    return QUALITES.reduce((s, q) => s + (qualites[q] * prixDe(q)) / total, 0);
  }

  const prixMoyen = ({ essence, prix }: Contrat) => moyenM3(essence, (q) => prix.prixParQualite[q]);

  // D-0292 P3 : une part de ce qui restait à livrer.
  const penaliteDeRupture = (contrat: Contrat): Centimes => {
    const resteM3 = resteDeLAnneeM3(contrat) + (contrat.dureeAns - contrat.annees - 1) * contrat.volumeAnnuelM3;
    return Math.round(resteM3 * prixMoyen(contrat) * tauxDePenalite);
  };
  const penaliteDeRetard = (contrat: Contrat): Centimes => Math.round(resteDeLAnneeM3(contrat) * prixMoyen(contrat) * tauxDePenalite);

  const sousContratM3 = (contrats: Contrat[]): number => contrats.reduce((s, c) => s + c.volumeAnnuelM3, 0);

  // Ce qu'une forêt publique peut encore promettre par an : sa récolte moyenne.
  function offreAnnuelleRestanteM3(vendeur: string, essence: string, { offreAnnuelleM3, contrats }: EtatDesContratsDAppro): number {
    const parAn = offreAnnuelleM3?.[vendeur]?.[essence] ?? 0;
    return Math.max(0, Math.floor(parAn - sousContratM3(contrats.filter((c) => c.vendeur === vendeur && c.essence === essence))));
  }

  // D-0144 P8 : une scierie bot couvre ainsi un tiers de son besoin.
  function besoinAnnuelM3(scierie: Scierie, contrats: Contrat[], jour: number, lire: LireModule): number {
    const parAn = versM3(valeurs.consommationJour(scierie, jour, lire)) * JOURS_PAR_AN;
    const dejaM3 = sousContratM3(contrats.filter((c) => c.scierie === scierie.rang));
    return doitProposerUnContrat(dejaM3, parAn, partVisee) ? Math.floor(parAn * partVisee - dejaM3) : 0;
  }

  // Ce que ce bois laisse à la scierie par m³, au-dessus de son prix ; négatif, elle n'en veut pas.
  function interetM3(scierie: Scierie, essence: string, distanceM: number, lire: LireModule): number {
    const valeur = Math.round(moyenM3(essence, (q) => valeurAuParcM3(essence, q, scierie, false, lire)) - transportM3(essence, distanceM));
    const prix = indiceAuBordDeLaRoute(essence, lire);
    return limiteScierie(valeur, Math.max(0, valeur) * margeCible, 0, 0) - moyenM3(essence, (q) => prix[q]);
  }

  // Le bois d'une forêt vient de toutes ses parcelles.
  const distancesMoyennes = new Map<string, number>();
  function distanceMoyenneM(scierie: Scierie, vendeur: string): number {
    const cle = `${scierie.id}:${vendeur}`;
    const connue = distancesMoyennes.get(cle);
    if (connue !== undefined) return connue;
    const unites = monde().proprietaires.find((pr) => pr.id === vendeur)?.unites ?? [];
    const toutes = unites.length === 0 ? scierie.distancesM : unites.map((u) => scierie.distancesM[u]);
    const moyenne = toutes.reduce((s, d) => s + d, 0) / toutes.length;
    distancesMoyennes.set(cle, moyenne);
    return moyenne;
  }

  const foretsPubliques = () => monde().proprietaires.filter((pr) => pr.archetype === 'publique').map((pr) => pr.id);
  const essencesDe = (scierie: Scierie) => Object.keys(monde().essences).filter((e) => scieCetteEssence(scierie, e, monde()));

  // Un partenaire ne signe pas pour moins d'un camion par trimestre.
  const assez = (essence: string, m3: number) => m3 / TRIMESTRES_PAR_AN >= monde().essences[essence].chargeCamionM3;

  return {
    indiceAuBordDeLaRoute,
    penaliteDeRupture,
    penaliteDeRetard,
    prixMoyen,
    distanceMoyenneM,

    signer: (essence: string, jour: number, lire: LireModule): ContratAppro => signerContrat(jour, () => indiceAuBordDeLaRoute(essence, lire), periodeDeRevision),
    revisionDue: ({ prix }: Contrat, jour: number): boolean => jour >= prix.signeLe + periodeDeRevision,

    // Ce que les forêts publiques peuvent encore promettre à cette scierie : `dAbord`, puis le plus gros volume.
    contratsPublics: (scierie: Scierie, dAbord: string, etat: EtatDesContratsDAppro): PropositionDeContrat[] =>
      essencesDe(scierie)
        .flatMap((essence) => foretsPubliques().map((vendeur) => ({ scierie: scierie.rang, vendeur, essence, maxAnnuelM3: offreAnnuelleRestanteM3(vendeur, essence, etat) })))
        .filter((c) => assez(c.essence, c.maxAnnuelM3))
        .sort((a, b) => Number(b.essence === dAbord) - Number(a.essence === dAbord) || b.maxAnnuelM3 - a.maxAnnuelM3),

    // Du plus intéressant au moins intéressant pour cette scierie bot.
    achatsPossibles(scierie: Scierie, etat: EtatDesContratsDAppro, { lire, jourDeJeu }: ContexteDePas): PropositionDeContrat[] {
      const besoin = besoinAnnuelM3(scierie, etat.contrats, jourDeJeu, lire);
      if (besoin === 0) return [];
      const vendeurs = foretsPubliques();
      return essencesDe(scierie)
        .flatMap((essence) => vendeurs.map((vendeur) => ({ scierie: scierie.rang, vendeur, essence, maxAnnuelM3: Math.min(besoin, offreAnnuelleRestanteM3(vendeur, essence, etat)) })))
        .filter((c) => assez(c.essence, c.maxAnnuelM3))
        .map((c) => ({ ...c, interet: interetM3(scierie, c.essence, distanceMoyenneM(scierie, c.vendeur), lire) }))
        .filter((c) => c.interet >= 0)
        .sort((a, b) => b.interet - a.interet)
        .map(({ interet: _, ...c }) => c);
    },

    // Le joueur achète pour ses scieries, ou, s'il n'en a pas, vend son bois coupé à une scierie bot. Le
    // prix est l'indice pour tous. Sans chaîne de contrôle, le bois qu'il revend n'a plus sa mention :
    // une scierie qui exige du certifié ne signe pas avec lui (U-0138).
    propositionsAuJoueur(contexte: Lecture): PropositionDeContrat[] {
      const { jourDeJeu: jour, lire } = contexte;
      const etat = lire<EtatDesContratsDAppro>(MODULE_DES_CONTRATS);
      const { joueur } = monde();
      const vendSonBois = scieriesDuJoueur(lire, monde()).length === 0;
      return scieriesOuvertes(lire, monde()).filter((s) => !estSaisie(lire, s.id)).flatMap((scierie) => {
        const siennes = exploitantDe(lire, monde(), scierie) === joueur;
        if (!siennes && (!vendSonBois || exigeDuCertifie(scierie, contexte))) return [];
        const besoin = siennes ? 0 : besoinAnnuelM3(scierie, etat.contrats, jour, lire);
        return essencesDe(scierie).flatMap((essence): PropositionDeContrat[] => {
          if (siennes) return foretsPubliques().map((vendeur) => ({ scierie: scierie.rang, vendeur, essence, maxAnnuelM3: offreAnnuelleRestanteM3(vendeur, essence, etat) }));
          return interetM3(scierie, essence, distanceMoyenneM(scierie, joueur), lire) < 0 ? [] : [{ scierie: scierie.rang, vendeur: joueur, essence, maxAnnuelM3: besoin }];
        }).filter((c) => assez(c.essence, c.maxAnnuelM3));
      });
    },

    // D-0184 B11 : un bot rompt quand il gagne plus ailleurs, d'ici la prochaine révision, que ne coûte la pénalité.
    // Le vendeur se contente d'un peu moins qu'ailleurs, contre un débouché sûr.
    veutRompre(contrat: Contrat, jour: number, lire: LireModule): 'vendeur' | 'acheteur' | null {
      const indice = indiceAuBordDeLaRoute(contrat.essence, lire);
      const ailleurs = moyenM3(contrat.essence, (q) => indice[q]);
      const partAvantRevision = Math.max(0, contrat.prix.signeLe + periodeDeRevision - jour) / JOURS_PAR_AN;
      const m3 = contrat.volumeAnnuelM3 * partAvantRevision;
      const penalite = penaliteDeRupture(contrat);
      const joueurVend = contrat.vendeur === monde().joueur;
      if (!joueurVend && rompreLeContrat((limiteContrat(Math.round(ailleurs), primeDeSecurite) - prixMoyen(contrat)) * m3, penalite)) return 'vendeur';
      const acheteur = exploitantDe(lire, monde(), monde().scieries[contrat.scierie]);
      return acheteur !== monde().joueur && rompreLeContrat((prixMoyen(contrat) - ailleurs) * m3, penalite) ? 'acheteur' : null;
    },
  };
}

export function creerVerificationDesContrats(monde: () => Monde, p: Parametres) {
  const regles = creerReglesDesContrats(monde, p);
  const durees = dureesDesContrats(p);
  return function refus(commande: CommandeDeContrat, contexte: Lecture): RefusDeContrat | null {
    if (commande.type === 'rompre_un_contrat') return contratsDuJoueur(contexte.lire, monde()).some((c) => c.id === commande.contrat) ? null : 'contrat_inconnu';
    const offerte = regles.propositionsAuJoueur(contexte).find((o) => o.scierie === commande.scierie && o.vendeur === commande.vendeur && o.essence === commande.essence);
    if (offerte === undefined || !dureeDeContratAdmise(commande.dureeAns, durees)) return 'contrat_impossible';
    return commande.volumeAnnuelM3 > offerte.maxAnnuelM3 ? 'contrat_trop_gros' : null;
  };
}

export function contratsDuJoueur(lire: LireModule, monde: Monde): Contrat[] {
  return contratsEnCours(lire).filter((c) => c.vendeur === monde.joueur || exploitantDe(lire, monde, monde.scieries[c.scierie]) === monde.joueur);
}

export function creerContratsDAppro(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const regles = creerReglesDesContrats(monde, p);
  const refus = creerVerificationDesContrats(monde, p);
  const boisFaconne = creerBoisFaconne(monde, p);
  const proprietaires = creerCoupesDesProprietaires(monde, p);
  const partFaconnee = valeurDeLaTable(lireTable(p, 'part_vente_faconnee'), 'publique', 'part_vente_faconnee');

  const acheteurDe = ({ scierie }: Contrat, { lire }: ContexteDePas) => exploitantDe(lire, monde(), monde().scieries[scierie]);
  const concerneLeJoueur = (contrat: Contrat, contexte: ContexteDePas) => contrat.vendeur === monde().joueur || acheteurDe(contrat, contexte) === monde().joueur;

  // D-0181 : ceux qui ont un contrat sont servis avant tous les autres. Un lot ne se partage pas : ce
  // qu'il livre en trop compte pour l'année suivante. Une forêt publique ne met en vente que le reste
  // (D-0339 P2).
  function livrer(contrats: Contrat[], contexte: ContexteDePas): Contrat[] {
    const vendus = new Set<number>();
    const lots = contexte.lire<EtatDesStocks>('stocks').lots.filter((l) => l.emplacement.type === 'bord_de_route').sort((a, b) => a.jourAbattage - b.jourAbattage || a.id - b.id);
    return contrats.map((contrat) => {
      let { livreM3 } = contrat;
      const preneuse = { acheteur: acheteurDe(contrat, contexte), pour: contrat.scierie };
      for (const lot of lots) {
        if (vendus.has(lot.id) || lot.proprietaire !== contrat.vendeur || lot.essence !== contrat.essence) continue;
        const m3 = versM3(lot.volume);
        if (boisFaconnePublic(m3, resteDeLAnneeM3({ ...contrat, livreM3 })).auxContrats === 0) break;
        vendus.add(lot.id);
        livreM3 += m3;
        boisFaconne.vendre(lot, preneuse, Math.round(m3 * contrat.prix.prixParQualite[lot.qualite]), contexte);
      }
      return { ...contrat, livreM3 };
    });
  }

  function payerLaPenalite(contrat: Contrat, montant: Centimes, fautif: 'vendeur' | 'acheteur', contexte: ContexteDePas): void {
    const acheteur = acheteurDe(contrat, contexte);
    const [de, vers] = fautif === 'vendeur' ? [contrat.vendeur, acheteur] : [acheteur, contrat.vendeur];
    payer(contexte, { de, vers, montant, motif: { poste: 'penalite_de_contrat' } });
  }

  // Rend le contrat de l'année suivante, ou null s'il est fini.
  function finirLAnnee(contrat: Contrat, contexte: ContexteDePas): Contrat | null {
    if (contexte.jourDeJeu < finDeLAnnee(contrat)) return contrat;
    const { livreM3, volumeAnnuelM3 } = contrat;
    const complet = contratLivreSurLAnnee([livreM3], volumeAnnuelM3);
    if (!complet) {
      const montant = regles.penaliteDeRetard(contrat);
      payerLaPenalite(contrat, montant, 'vendeur', contexte);
      if (concerneLeJoueur(contrat, contexte)) annoncer(contexte, { unite: null, nom: 'contrat_mal_livre', montant });
    }
    const suivant = { ...contrat, annees: contrat.annees + 1, volumeAnnuelM3: complet ? volumeAnnuelM3 : Math.floor(livreM3), livreM3: complet ? livreM3 - volumeAnnuelM3 : 0 };
    if (suivant.volumeAnnuelM3 > 0 && contexte.jourDeJeu < finDuContrat(suivant)) return suivant;
    if (concerneLeJoueur(contrat, contexte)) annoncer(contexte, { unite: null, nom: 'contrat_termine' });
    return null;
  }

  function reviser(contrat: Contrat, { jourDeJeu, lire }: ContexteDePas): Contrat {
    return regles.revisionDue(contrat, jourDeJeu) ? { ...contrat, prix: regles.signer(contrat.essence, jourDeJeu, lire) } : contrat;
  }

  function rompre(contrat: Contrat, fautif: 'vendeur' | 'acheteur', contexte: ContexteDePas): void {
    const montant = regles.penaliteDeRupture(contrat);
    payerLaPenalite(contrat, montant, fautif, contexte);
    if (concerneLeJoueur(contrat, contexte)) annoncer(contexte, { unite: null, nom: 'contrat_rompu', montant });
  }

  function ajouter(etat: EtatDesContratsDAppro, { scierie, vendeur, essence }: PropositionDeContrat, volumeAnnuelM3: number, dureeAns: number, { jourDeJeu, lire }: ContexteDePas): EtatDesContratsDAppro {
    const contrat: Contrat = { id: etat.dernier + 1, vendeur, scierie, essence, volumeAnnuelM3, dureeAns, signeLe: jourDeJeu, prix: regles.signer(essence, jourDeJeu, lire), annees: 0, livreM3: 0 };
    return { ...etat, dernier: contrat.id, contrats: [...etat.contrats, contrat] };
  }

  // Une scierie bot signe au plus court : rien ne dit quand elle préférerait trois ans.
  function signerDesBots(etat: EtatDesContratsDAppro, contexte: ContexteDePas): EtatDesContratsDAppro {
    const { lire } = contexte;
    let suivant = etat;
    for (const scierie of scieriesOuvertes(lire, monde())) {
      if (estSaisie(lire, scierie.id) || exploitantDe(lire, monde(), scierie) === monde().joueur) continue;
      for (let choix = regles.achatsPossibles(scierie, suivant, contexte)[0]; choix !== undefined; choix = regles.achatsPossibles(scierie, suivant, contexte)[0]) {
        suivant = ajouter(suivant, choix, choix.maxAnnuelM3, dureesDesContrats(p).min, contexte);
      }
    }
    return suivant;
  }

  // D-0216 P2 : la scierie d'un scénario a la moitié de son bois sous contrats d'un an, dans son essence
  // d'abord, puis dans les autres résineux. Ils remplacent ceux de son ancien exploitant.
  function signerCeuxDuScenario(avant: EtatDesContratsDAppro, contexte: ContexteDePas): EtatDesContratsDAppro {
    const remise = scierieRemiseCeSoir(monde(), contexte.jourDeJeu);
    if (remise === null) return avant;
    const { scieries } = monde();
    let suivant = { ...avant, contrats: avant.contrats.filter((c) => c.scierie !== remise.rang) };
    let resteM3 = Math.floor(remise.volumeSousContratParAnM3);
    for (const choix of regles.contratsPublics(scieries[remise.rang], remise.essence, suivant)) {
      const volumeM3 = Math.min(resteM3, choix.maxAnnuelM3);
      if (volumeM3 === 0) break;
      suivant = ajouter(suivant, choix, volumeM3, 1, contexte);
      resteM3 -= volumeM3;
    }
    return suivant;
  }

  function agir(etat: EtatDesContratsDAppro, contexte: ContexteDePas): EtatDesContratsDAppro {
    const { jourDeJeu, lire } = contexte;
    const ouvertes = new Set(scieriesOuvertes(lire, monde()).map((s) => s.rang));
    let contrats = etat.contrats.filter((c) => ouvertes.has(c.scierie)).flatMap((c) => finirLAnnee(c, contexte) ?? []).map((c) => reviser(c, contexte));
    if (estPremierJourDuMois(jourDeJeu)) {
      contrats = contrats.filter((contrat) => {
        const fautif = regles.veutRompre(contrat, jourDeJeu, lire);
        if (fautif !== null) rompre(contrat, fautif, contexte);
        return fautif === null;
      });
    }
    contrats = livrer(contrats, contexte);
    let suivant = { ...etat, contrats };
    const { rythmeDesCoupes } = lire<EtatDesBots>('bots');
    if (rythmeDesCoupes !== null && (etat.offreAnnuelleM3 === null || estPremierJourDeLAnnee(jourDeJeu))) {
      suivant = { ...suivant, offreAnnuelleM3: proprietaires.boisAScierAttenduM3('publique', rythmeDesCoupes, partFaconnee, contexte) };
    }
    suivant = signerCeuxDuScenario(suivant, contexte);
    return estPremierJourDuMois(jourDeJeu) ? signerDesBots(suivant, contexte) : suivant;
  }

  return {
    nom: MODULE_DES_CONTRATS,
    rythme: 'jour',
    etape: 'bots',
    etatInitial: (): EtatDesContratsDAppro => ({ dernier: 0, contrats: [], offreAnnuelleM3: null }),
    agir: (etat, contexte) => agir(etat as EtatDesContratsDAppro, contexte),
    // Le contenu a été lu à la réception (lireCommandeDeContrat).
    appliquerCommande(recu, commandeRecue: CommandeDatee, contexte) {
      const etat = recu as EtatDesContratsDAppro;
      const commande = commandeRecue as unknown as CommandeDeContrat;
      if (refus(commande, contexte) !== null) {
        annoncer(contexte, { unite: null, nom: 'commande_sans_effet' });
        return etat;
      }
      if (commande.type === 'signer_un_contrat') {
        annoncer(contexte, { unite: null, nom: 'contrat_signe' });
        return ajouter(etat, { ...commande, maxAnnuelM3: commande.volumeAnnuelM3 }, commande.volumeAnnuelM3, commande.dureeAns, contexte);
      }
      const contrat = etat.contrats.find((c) => c.id === commande.contrat)!;
      rompre(contrat, contrat.vendeur === monde().joueur ? 'vendeur' : 'acheteur', contexte);
      return { ...etat, contrats: etat.contrats.filter((c) => c !== contrat) };
    },
  };
}
