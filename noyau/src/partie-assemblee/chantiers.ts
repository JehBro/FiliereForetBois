// Module « exploitation » : les coupes vendues passent par les entreprises de travaux.
//
// D-0154 : file d'attente, puis un rendement journalier par équipe. D-0332 : tout s'arrête quand le
// sol est trop humide ou le danger de feu extrême. Le bois d'industrie se vend au bord de la route.

import { appliquerTaux, type Centimes } from '../argent/argent';
import { avancerUnChantier, equipesDeRenfort, peutEtreAvance, prixAvecRenfort, renfortsPresents, renfortsRepartent } from '../bots/chantiers-etf';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import { creerCoupeNonExploitee } from '../marche/coupe-non-exploitee';
import { estPremierJourDuMois } from '../temps/calendrier';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { affecterMesEquipes, avancerUnJour, type Chantier, type Equipe, type EtatExploitation, type SortieDuJour } from '../recolte/exploitation';
import type { ChaineExploitation, NomDeChaine } from '../recolte/operations';
import type { ClasseQualite } from '../supply/stocks';
import type { ArbresCoupes } from './bois-par-diametre';
import { arretDesChantiers } from './arrets-de-chantier';
import type { LireModule } from './commandes-de-foret';
import { qualitesSurPied, volumeTotal, type Composant } from './coupes';
import { AUCUNE_LIMITE, creerDebouchesDeLIndustrie, type EtatDesDebouches } from './debouches-de-l-industrie';
import { creerMateriel, equipesDuJoueur, peutTravailler } from './materiel-du-joueur';
import { capaciteAnnuelleM3, type Monde } from './monde';
import { annoncer, EXTERIEUR, payer, tirage } from './ordres';
import { lignesDeLaSemaine, lundiDe } from './programme';
import type { EtatDesPlans } from './sciage';
import type { Arrivage } from './stocks-et-transport';

// Le bois d'un chantier : à qui il est, et ce qu'il reste à sortir.
export interface BoisDuChantier {
  id: number;
  unite: number;
  acheteur: string;
  composants: Composant[];
  coutM3: Centimes;
  // Ce que coûte sur pied chaque m³ à scier ; absent quand l'industrie achète.
  prixDuBoisM3?: Centimes;
  entame?: true;
  // Confié aux équipes du joueur, et non aux ETF.
  enPropre?: true;
  // Une équipe d'une autre région vient exprès pour lui (D-0385).
  avance?: true;
  // Rang de la scierie à laquelle son acheteur le destine (D-0329 P5).
  pour?: number;
  // Diamètre moyen des arbres coupés, pesé par leur volume.
  diametreCm?: number;
  // Ces arbres, pour dire au joueur leur répartition par diamètre (U-0022).
  arbres?: ArbresCoupes[];
  // Son bois porte la mention « certifié » (U-0137).
  certifie?: true;
  // La vente qui l'a ouvert : une coupe jamais commencée finit par revenir à son vendeur (D-0293 P7).
  vente: { jour: number; vendeur: string; prix: Centimes };
  // Le délai a été prolongé, pénalité payée.
  prolonge?: true;
  // Remis en vente par son acheteur : le chantier attend de savoir pour qui il travaille.
  enVente?: true;
}

// Une ligne du carnet de chantiers (U-0147, U-0149) : ce chantier peut commencer cette semaine-là.
export interface ChantierDuPlan {
  chantier: number;
  // Celle de ses équipes qui le fera ; null : la première libre, ou les ETF s'il leur est confié.
  equipe: number | null;
}

export type OrdreDExploitation =
  | { type: 'ouvrir_un_chantier'; chantier: BoisDuChantier }
  | { type: 'remettre_en_vente'; id: number }
  | { type: 'reprendre'; id: number }
  | { type: 'proposer_a_l_industrie'; bois: BoisEnAttente[] }
  | { type: 'ceder'; id: number; acheteur: string; pour?: number; composants: Composant[]; prix: Centimes; prixDuBoisM3?: Centimes; certifie: boolean };

// Du bois d'industrie déjà sorti, que personne ne prend encore.
export interface BoisEnAttente {
  proprietaire: string;
  essence: string;
  volume: Volume;
}

// Tant qu'un de ses chantiers n'a pas commencé, le joueur choisit qui le fait (D-0272 point 3), et peut le
// décaler (D-0160, R05-16) ou l'avancer (D-0385).
export type CommandeDeChantier =
  | { type: 'confier_un_chantier'; chantier: number; aMesEquipes: boolean }
  | { type: 'decaler_un_chantier'; chantier: number }
  | { type: 'avancer_un_chantier'; chantier: number };

export type RefusDeChantier = 'chantier_inconnu' | 'chantier_commence' | 'chantier_en_vente' | 'chantier_deja_avance' | 'pas_d_equipe';

type Jour = number;

export interface EtatDeLExploitation {
  chantiers: EtatExploitation;
  bois: BoisDuChantier[];
  // D-0297 P1 : jour où la file a dépassé le seuil ; null quand elle est en dessous.
  fileLongueDepuis: Jour | null;
  // Cumuls depuis le début de la partie.
  abattu: Volume;
  consommeParLIndustrie: Volume;
  debouches: EtatDesDebouches;
  // Au bord des routes, du plus ancien au plus récent.
  enAttente: BoisEnAttente[];
}

const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
// Chaque demande décale d'un mois ; le joueur la répète autant qu'il veut.
const DECALAGE_JOURS = Math.round(JOURS_PAR_AN / MOIS_PAR_AN);
// Les ETF sont numérotées à partir de 1, les équipes du joueur en dessous de 0.
const EQUIPE_VENUE_EXPRES = 0;
const CHAINES: NomDeChaine[] = ['mecanisee', 'cable', 'manuelle', 'cheval'];

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireCommandeDeChantier(recu: unknown): CommandeDeChantier | null {
  const { type, chantier, aMesEquipes } = (recu ?? {}) as Record<string, unknown>;
  if (!Number.isSafeInteger(chantier)) return null;
  if (type === 'decaler_un_chantier' || type === 'avancer_un_chantier') return { type, chantier: chantier as number };
  return type === 'confier_un_chantier' && typeof aMesEquipes === 'boolean' ? { type, chantier: chantier as number, aMesEquipes } : null;
}

// Combien de mois de travail attendent les équipes mécanisées des ETF.
export function fileDesETF({ bois, chantiers: { equipes, chantiers } }: EtatDeLExploitation, p: Parametres): { mecanisees: number; mois: number } {
  const mecanisees = equipes.filter((e) => e.chaine === 'mecanisee').length;
  const horsDeLaFile = new Set(bois.filter((b) => b.enPropre || b.avance).map((b) => b.id));
  const enFileM3 = versM3(chantiers.filter((c) => c.chaine === 'mecanisee' && !horsDeLaFile.has(c.id)).reduce((s, c) => s + c.volumeRestant, 0));
  return { mecanisees, mois: enFileM3 / ((mecanisees * capaciteAnnuelleM3('mecanisee', p)) / MOIS_PAR_AN) };
}

// Une coupe vendue aujourd'hui attend son tour derrière les autres.
export const joursDeFile = (lire: LireModule, p: Parametres): number => Math.round((fileDesETF(lire<EtatDeLExploitation>('exploitation'), p).mois * JOURS_PAR_AN) / MOIS_PAR_AN);

// Les règles d'une journée de chantier, pour le module et pour les prévisions de l'écran.
export function creerReglesDeChantier(monde: () => Monde, p: Parametres) {
  const { estComplete } = creerMateriel(p);
  const capacites = lireTable(p, 'capacite_chantiers_mois');
  const chaines: ChaineExploitation[] = CHAINES.map((nom) => ({ nom, postes: [], rendementM3ParJour: (valeurDeLaTable(capacites, nom, 'capacite_chantiers_mois') * MOIS_PAR_AN) / JOURS_PAR_AN }));

  const mesEquipes = (lire: LireModule) => equipesDuJoueur(lire).filter(estComplete).map(({ id, chaine }) => ({ id: -id, chaine }));

  const jeSaisFaire = (lire: LireModule, unite: number): boolean => mesEquipes(lire).some((e) => peutTravailler(e.chaine, monde().unites[unite].terrain));

  const chaineDesETF = (unite: number): NomDeChaine => (monde().unites[unite].terrain === 'cable' ? 'cable' : 'mecanisee');

  // D-0293 P2 : gazole, assurance et transferts de machines.
  const annexes = (montant: Centimes): Centimes => Math.round(monde().recolte.chargesAnnexesETF(montant));

  const rendementDe = (chaine: NomDeChaine): number => chaines.find((c) => c.nom === chaine)!.rendementM3ParJour;

  // Ses équipes au complet qui savent travailler sur cette parcelle, et le temps qu'il leur faut (D-0154).
  const equipesPour = ({ unite }: Pick<BoisDuChantier, 'unite'>, volume: Volume, lire: LireModule): { equipe: number; jours: number }[] =>
    equipesDuJoueur(lire)
      .filter((e) => estComplete(e) && peutTravailler(e.chaine, monde().unites[unite].terrain))
      .map(({ id, chaine }) => ({ equipe: id, jours: Math.ceil(versM3(volume) / rendementDe(chaine)) }));

  // U-0147 : une semaine que le joueur a fixée, seuls ses chantiers du plan commencent. Celui d'une équipe venue exprès est déjà payé.
  function horsDuPlan(bois: Map<number, BoisDuChantier>, lignes: ChantierDuPlan[] | null): (c: Chantier) => boolean {
    return (c) => {
      const { acheteur, entame, avance } = bois.get(c.id)!;
      return lignes !== null && acheteur === monde().joueur && !entame && !avance && c.equipe === undefined && !lignes.some((l) => l.chantier === c.id);
    };
  }

  function journee({ equipes, chantiers: tous }: EtatExploitation, bois: Map<number, BoisDuChantier>, lire: LireModule, jour: Jour, jourDuPlan: Jour = jour): { etat: EtatExploitation; sorties: SortieDuJour[] } {
    const lignes = lignesDeLaSemaine(lire<EtatDesPlans>('plans').chantiers, lundiDe(jourDuPlan, p));
    const retenu = horsDuPlan(bois, lignes);
    const reserves = new Map((lignes ?? []).flatMap((l) => (l.equipe === null ? [] : [[l.chantier, -l.equipe]])));
    const { etat, sorties } = journeeDesEquipes({ equipes, chantiers: tous.filter((c) => !retenu(c)) }, bois, lire, jour, reserves);
    return { etat: { ...etat, chantiers: [...etat.chantiers, ...tous.filter(retenu)] }, sorties };
  }

  // Les ETF d'un côté, les équipes du joueur de l'autre, et à part chaque équipe venue pour un seul chantier.
  function journeeDesEquipes({ equipes, chantiers: tous }: EtatExploitation, bois: Map<number, BoisDuChantier>, lire: LireModule, jour: Jour, reserves: ReadonlyMap<number, number>): { etat: EtatExploitation; sorties: SortieDuJour[] } {
    const avances = tous
      .filter((c) => bois.get(c.id)!.avance)
      .map((c) => avancerUnJour({ equipes: [{ id: EQUIPE_VENUE_EXPRES, chaine: c.chaine, region: c.region }], chantiers: [c] }, jour, chaines, 1));
    const avecLesAvances = (etat: EtatExploitation, sorties: SortieDuJour[]) => ({
      etat: { ...etat, chantiers: [...etat.chantiers, ...avances.flatMap((a) => a.etat.chantiers)] },
      sorties: [...sorties, ...avances.flatMap((a) => a.sorties)],
    });
    const chantiers = tous.filter((c) => !bois.get(c.id)!.avance);
    const enPropre = (c: Chantier) => bois.get(c.id)!.enPropre === true;
    // Rendu par une équipe du joueur disparue, un chantier attend une ETF.
    const pourLesETF = chantiers.filter((c) => !enPropre(c)).map((chantier): Chantier => {
      const { equipe, ...c } = chantier;
      return equipe === undefined || equipe > 0 ? chantier : { ...c, chaine: chaineDesETF(bois.get(c.id)!.unite) };
    });
    const etf = avancerUnJour({ equipes, chantiers: pourLesETF }, jour, chaines, 1);
    const siens = chantiers.filter((c) => enPropre(c) && c.entreEnFile <= jour);
    const decales = chantiers.filter((c) => enPropre(c) && c.entreEnFile > jour);
    if (siens.length === 0) return avecLesAvances({ equipes, chantiers: [...etf.etat.chantiers, ...decales] }, etf.sorties);
    const equipesPresentes = mesEquipes(lire);
    // Une équipe revendue ou saisie laisse son chantier à la suivante.
    const attribues = siens.map(({ equipe, ...c }): Chantier => (equipesPresentes.some((e) => e.id === equipe) ? { ...c, equipe } : c));
    const affectes = affecterMesEquipes(attribues, equipesPresentes, (chaine, c) => peutTravailler(chaine, monde().unites[bois.get(c.id)!.unite].terrain), reserves);
    const joueur = avancerUnJour({ equipes: [], chantiers: affectes }, jour, chaines, 1);
    return avecLesAvances({ equipes, chantiers: [...etf.etat.chantiers, ...joueur.etat.chantiers, ...decales] }, [...etf.sorties, ...joueur.sorties]);
  }

  // Fait avancer la file telle qu'elle est aujourd'hui, sans nouveau chantier ni nouvel arrêt. Le travail d'un jour se
  // voit le lendemain matin : `jour` est la date où le joueur le découvre, le plan suivi est celui de la veille.
  function* journeesAVenir(lire: LireModule, aujourdhui: Jour, nombre: number): Generator<{ jour: Jour; sorties: SortieDuJour[]; finis: Set<number> }> {
    const exploitation = lire<EtatDeLExploitation>('exploitation');
    const bois = new Map(exploitation.bois.map((b) => [b.id, b]));
    let etat = { ...exploitation.chantiers, chantiers: exploitation.chantiers.chantiers.filter((c) => !bois.get(c.id)!.enVente) };
    for (let jour = aujourdhui + 1; jour <= aujourdhui + nombre; jour++) {
      const { etat: suivant, sorties } = journee(etat, bois, lire, jour, jour - 1);
      const restants = new Set(suivant.chantiers.map((c) => c.id));
      yield { jour, sorties, finis: new Set(sorties.map((s) => s.chantier).filter((id) => !restants.has(id))) };
      etat = suivant;
    }
  }

  function refus(commande: CommandeDeChantier, lire: LireModule): RefusDeChantier | null {
    const { chantier } = commande;
    const { bois, chantiers } = lire<EtatDeLExploitation>('exploitation');
    const vise = bois.find((b) => b.id === chantier && b.acheteur === monde().joueur);
    if (vise === undefined) return 'chantier_inconnu';
    if (vise.enVente) return 'chantier_en_vente';
    if (vise.entame || chantiers.chantiers.some((c) => c.id === chantier && c.equipe !== undefined)) return 'chantier_commence';
    if (!peutEtreAvance(vise.avance === true)) return 'chantier_deja_avance';
    return commande.type === 'confier_un_chantier' && commande.aMesEquipes && !jeSaisFaire(lire, vise.unite) ? 'pas_d_equipe' : null;
  }

  return {
    jeSaisFaire,
    equipesPour,
    chaineDesETF,
    annexes,
    journeesAVenir,

    // Ce que coûtent les travaux qui restent, aujourd'hui et si une équipe vient d'une autre région.
    devisPourAvancer({ coutM3, enPropre }: BoisDuChantier, volumeRestant: Volume, jour: Jour): { debut: Jour; prix: Centimes; auLieuDe: Centimes } {
      const travaux = Math.round(versM3(volumeRestant) * coutM3);
      const { debut, prix } = avancerUnChantier(travaux, lireNombre(p, 'surcout_renfort_etf'), jour, lireNombre(p, 'delai_renfort_etf_jours'));
      return { debut, prix, auLieuDe: enPropre ? annexes(travaux) : travaux };
    },

    // Sans aucune équipe pour ce terrain, même à compléter, le chantier passe aux ETF.
    rendreAuxETF(bois: BoisDuChantier[], lire: LireModule): BoisDuChantier[] {
      if (!bois.some((b) => b.enPropre)) return bois;
      const equipes = equipesDuJoueur(lire);
      return bois.map(({ enPropre, ...b }) => (enPropre && equipes.some((e) => peutTravailler(e.chaine, monde().unites[b.unite].terrain)) ? { ...b, enPropre } : b));
    },

    journee,

    refus,

    // Un chantier qui a commencé continue, quel que soit le plan ; seule une équipe qui sait le faire peut le recevoir.
    refusDAffecter({ chantier, equipe }: ChantierDuPlan, lire: LireModule): RefusDeChantier | null {
      const refuse = refus({ type: 'decaler_un_chantier', chantier }, lire);
      if (refuse !== null || equipe === null) return refuse;
      const bois = lire<EtatDeLExploitation>('exploitation').bois.find((b) => b.id === chantier)!;
      return bois.enPropre && equipesPour(bois, 0, lire).some((e) => e.equipe === equipe) ? null : 'pas_d_equipe';
    },
  };
}

export function creerExploitation(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const regles = creerReglesDeChantier(monde, p);
  const nonExploitee = creerCoupeNonExploitee(p);
  const industrie = creerDebouchesDeLIndustrie(monde, p);

  // Un chantier du joueur va d'abord à ses équipes, si l'une d'elles sait le faire.
  function confier({ enPropre: _, ...bois }: BoisDuChantier, lire: LireModule): BoisDuChantier {
    return bois.acheteur === monde().joueur && regles.jeSaisFaire(lire, bois.unite) ? { ...bois, enPropre: true } : bois;
  }

  function qualiteTiree(bois: Composant, contexte: ContexteDePas): ClasseQualite {
    const qualites = qualitesSurPied(bois, monde());
    let reste = tirage(contexte).uniforme();
    for (const classe of ['Q1', 'Q2', 'Q3'] as const) {
      if (reste < qualites[classe]) return classe;
      reste -= qualites[classe];
    }
    return 'rebut';
  }

  // Le bois sorti aujourd'hui, composant par composant dans l'ordre du chantier.
  function sortir(bois: BoisDuChantier, volume: Volume): { sorti: Composant[]; reste: Composant[] } {
    let aSortir = volume;
    const sorti: Composant[] = [];
    const reste: Composant[] = [];
    for (const c of bois.composants) {
      const pris = Math.min(aSortir, c.volume);
      aSortir -= pris;
      if (pris > 0) sorti.push({ ...c, volume: pris });
      if (c.volume > pris) reste.push({ ...c, volume: c.volume - pris });
    }
    return { sorti, reste };
  }

  const estUnRenfort = (equipe: number) => equipe === EQUIPE_VENUE_EXPRES || equipe > monde().equipes.length;

  // D-0297 P1 : des équipes d'autres régions viennent quand la file dure, et repartent
  // quand elle est résorbée, chacune une fois son chantier fini.
  function ajusterLesRenforts(etat: EtatDeLExploitation, jour: Jour): EtatDeLExploitation {
    const { equipes, chantiers } = etat.chantiers;
    const { mecanisees, mois: fileEnMois } = fileDesETF(etat, p);
    const seuil = lireNombre(p, 'seuil_file_renfort_mois');
    const depuis = fileEnMois > seuil ? (etat.fileLongueDepuis ?? jour) : null;
    let presentes = equipes;
    if (depuis !== null && renfortsPresents(fileEnMois, seuil, jour - depuis, lireNombre(p, 'delai_renfort_etf_jours'))) {
      const premier = equipes.reduce((max, e) => Math.max(max, e.id), 0) + 1;
      const renforts = Array.from({ length: equipesDeRenfort(fileEnMois, mecanisees, seuil) }, (_, i): Equipe => ({ id: premier + i, chaine: 'mecanisee', region: monde().region }));
      presentes = [...equipes, ...renforts];
    } else if (renfortsRepartent(fileEnMois, lireNombre(p, 'seuil_depart_renfort_mois'))) {
      presentes = equipes.filter((e) => !estUnRenfort(e.id) || chantiers.some((c) => c.equipe === e.id));
    }
    return { ...etat, fileLongueDepuis: depuis, chantiers: { equipes: presentes, chantiers } };
  }

  const { annexes } = regles;

  function payerLesTravaux(contexte: ContexteDePas, { acheteur, enPropre }: BoisDuChantier, equipe: number, montant: Centimes): void {
    // Les salaires et l'entretien de ses équipes se paient au mois.
    if (enPropre) {
      payer(contexte, { de: acheteur, vers: EXTERIEUR, montant: annexes(montant), motif: { poste: 'travaux_en_foret' } });
      return;
    }
    if (estUnRenfort(equipe)) {
      payer(contexte, { de: acheteur, vers: EXTERIEUR, montant: prixAvecRenfort(montant, lireNombre(p, 'surcout_renfort_etf')), motif: { poste: 'travaux_en_foret' } });
      return;
    }
    const { etf } = monde().equipes[equipe - 1];
    payer(contexte, { de: acheteur, vers: etf, montant, motif: { poste: 'travaux_en_foret' } });
    payer(contexte, { de: etf, vers: EXTERIEUR, montant: appliquerTaux(montant, monde().tauxCvo.etf) });
    payer(contexte, { de: etf, vers: EXTERIEUR, montant: annexes(montant) });
  }

  // Rend ce qui a trouvé un acheteur, et ce qui attend encore.
  function vendreALIndustrie(aVendre: (BoisEnAttente & { prefere: number })[], debouches: EtatDesDebouches, contexte: ContexteDePas): { pris: Volume; debouches: EtatDesDebouches; enAttente: BoisEnAttente[] } {
    let suivants = debouches;
    let pris = 0;
    const enAttente: BoisEnAttente[] = [];
    for (const { prefere, ...bois } of aVendre) {
      const rang = industrie.acheteur(suivants, prefere);
      if (rang === null) {
        enAttente.push(bois);
        continue;
      }
      suivants = industrie.livrer(suivants, rang, bois.volume);
      pris += bois.volume;
      const industriel = monde().industriels[rang];
      const prix = Math.round(versM3(bois.volume) * monde().essences[bois.essence].prixIndustrieM3);
      if (!monde().industriels.includes(bois.proprietaire)) payer(contexte, { de: industriel, vers: bois.proprietaire, montant: prix, motif: { poste: 'vente_de_bois_d_industrie' } });
    }
    return { pris, debouches: suivants, enAttente };
  }

  function debouchesDuJour({ debouches, consommeParLIndustrie, abattu }: EtatDeLExploitation, jour: Jour): EtatDesDebouches {
    if (!estPremierJourDuMois(jour)) return debouches;
    const partDeLIndustrie = jour < JOURS_PAR_AN ? null : (debouches.partDeLIndustrie ?? industrie.mesurer(consommeParLIndustrie, abattu));
    return industrie.debutDuMois({ ...debouches, partDeLIndustrie }, jour);
  }

  // D-0293 P7 : dix-huit mois pour commencer ; ensuite une pénalité et six mois de plus, puis la
  // coupe revient à son vendeur, qui la remet en vente. L'argent versé est perdu.
  function reprendreLesCoupesOubliees(etat: EtatDeLExploitation, contexte: ContexteDePas): EtatDeLExploitation {
    const { jourDeJeu: jour } = contexte;
    if (!estPremierJourDuMois(jour)) return etat;
    const enCours = new Set(etat.chantiers.chantiers.filter((c) => c.equipe !== undefined).map((c) => c.id));
    const bois = etat.bois.map((b): BoisDuChantier => {
      const { vendeur, prix } = b.vente;
      // Qui fait couper son propre bois n'a de délai envers personne.
      if (b.entame || b.enVente || enCours.has(b.id) || b.acheteur === vendeur) return b;
      const sort = nonExploitee.sortDUneCoupeNonExploitee(((jour - b.vente.jour) * MOIS_PAR_AN) / JOURS_PAR_AN);
      if (sort === 'dans_les_delais' || (sort === 'prolongee_avec_penalite' && b.prolonge)) return b;
      const { joueur } = monde();
      if (sort === 'prolongee_avec_penalite') {
        const montant = nonExploitee.penaliteDeProlongation(prix);
        payer(contexte, { de: b.acheteur, vers: vendeur, montant, motif: { poste: 'penalite_de_retard', unite: b.unite } });
        if (b.acheteur === joueur) annoncer(contexte, { unite: b.unite, nom: 'coupe_en_retard', montant });
        return { ...b, prolonge: true };
      }
      if (b.acheteur === joueur) annoncer(contexte, { unite: b.unite, nom: 'coupe_perdue' });
      if (vendeur === joueur) annoncer(contexte, { unite: b.unite, nom: 'coupe_rendue' });
      const { enPropre: _, prolonge: __, prixDuBoisM3: ___, avance: ____, ...reste } = b;
      const rendu: BoisDuChantier = { ...reste, acheteur: vendeur, enVente: true };
      contexte.ordonner('marche', { type: 'remettre_en_vente', bois: rendu, rendu: true });
      return rendu;
    });
    return { ...etat, bois };
  }

  // Un chantier remis en vente attend, et son équipe en prend un autre. Les jours où aucun engin
  // n'entre en forêt, chacune garde le sien.
  function journeeDeChantier({ bois, chantiers }: EtatDeLExploitation, { lire, jourDeJeu }: ContexteDePas): { chantiers: EtatExploitation; sorties: SortieDuJour[] } {
    if (arretDesChantiers(lire, monde(), jourDeJeu) !== null) return { chantiers, sorties: [] };
    const enVente = new Set(bois.filter((b) => b.enVente).map((b) => b.id));
    const ouverts = chantiers.chantiers.filter((c) => !enVente.has(c.id));
    const { etat, sorties } = regles.journee({ ...chantiers, chantiers: ouverts }, new Map(bois.map((b) => [b.id, b])), lire, jourDeJeu);
    const arretes = chantiers.chantiers.filter((c) => enVente.has(c.id)).map(({ equipe: _, ...chantier }) => chantier);
    return { chantiers: { ...etat, chantiers: [...etat.chantiers, ...arretes] }, sorties };
  }

  function agir(recu: EtatDeLExploitation, contexte: ContexteDePas): EtatDeLExploitation {
    const precedent = reprendreLesCoupesOubliees(recu, contexte);
    const ajuste = ajusterLesRenforts(precedent, contexte.jourDeJeu);
    const etat = { ...ajuste, bois: regles.rendreAuxETF(ajuste.bois, contexte.lire) };
    const parId = new Map(etat.bois.map((b) => [b.id, b]));
    const { chantiers, sorties } = journeeDeChantier(etat, contexte);
    const arrivages: Arrivage[] = [];
    const aRevendre: Arrivage[] = [];
    let { abattu } = etat;
    const { industriels } = monde();
    const pourLIndustrie: (BoisEnAttente & { prefere: number })[] = etat.enAttente.map((b) => ({ ...b, prefere: 0 }));
    for (const { chantier, volume, equipe } of sorties) {
      const bois = parId.get(chantier)!;
      const { sorti, reste } = sortir(bois, volume);
      parId.set(chantier, { ...bois, composants: reste, entame: true });
      abattu += volume;
      if (reste.length === 0 && bois.acheteur === monde().joueur && !bois.enPropre) annoncer(contexte, { unite: bois.unite, nom: 'coupe_exploitee' });
      // Les travaux d'un bot sont payés à leur coût (D-0131 point 4).
      payerLesTravaux(contexte, bois, equipe, Math.round(versM3(volume) * bois.coutM3));
      for (const c of sorti) {
        const qualite = c.usage === 'industrie' ? 'rebut' : qualiteTiree(c, contexte);
        // Un rebut ne se scie pas : il part avec le bois d'industrie.
        if (qualite !== 'rebut') {
          (c.usage === 'revente' ? aRevendre : arrivages).push({ proprietaire: bois.acheteur, unite: bois.unite, essence: c.essence, volume: c.volume, qualite, mortLe: c.mortLe, attaque: c.attaque, ...(bois.pour === undefined ? {} : { pour: bois.pour }), ...(bois.diametreCm === undefined ? {} : { diametreCm: bois.diametreCm }), ...(bois.certifie ? { certifie: true } : {}), ...(bois.prixDuBoisM3 === undefined ? {} : { coutM3: bois.prixDuBoisM3 + (bois.enPropre ? annexes(bois.coutM3) : bois.coutM3) }) });
          continue;
        }
        const sien = industriels.indexOf(bois.acheteur);
        pourLIndustrie.push({ proprietaire: bois.acheteur, essence: c.essence, volume: c.volume, prefere: sien >= 0 ? sien : chantier % industriels.length });
      }
    }
    if (arrivages.length > 0) contexte.ordonner('stocks', { type: 'deposer_au_bord_de_route', arrivages });
    if (aRevendre.length > 0) contexte.ordonner('stocks', { type: 'revendre', arrivages: aRevendre });
    const { pris, debouches, enAttente } = vendreALIndustrie(pourLIndustrie, debouchesDuJour(etat, contexte.jourDeJeu), contexte);
    return { ...etat, chantiers, bois: [...parId.values()].filter((b) => b.composants.length > 0), abattu, consommeParLIndustrie: etat.consommeParLIndustrie + pris, debouches, enAttente };
  }

  function ouvrir(etat: EtatDeLExploitation, bois: BoisDuChantier, contexte: ContexteDePas): EtatDeLExploitation {
    const volumeRestant = volumeTotal(bois.composants);
    // Tout est mort avant la coupe : pas de chantier.
    if (volumeRestant === 0) return etat;
    const chantier = { id: bois.id, chaine: regles.chaineDesETF(bois.unite), region: monde().region, entreEnFile: contexte.jourDeJeu, volumeRestant };
    return { ...etat, chantiers: { ...etat.chantiers, chantiers: [...etat.chantiers.chantiers, chantier] }, bois: [...etat.bois, confier(bois, contexte.lire)] };
  }

  function executer(etat: EtatDeLExploitation, ordre: OrdreDExploitation, contexte: ContexteDePas): EtatDeLExploitation {
    if (ordre.type === 'ouvrir_un_chantier') return ouvrir(etat, ordre.chantier, contexte);
    if (ordre.type === 'proposer_a_l_industrie') return { ...etat, enAttente: [...etat.enAttente, ...ordre.bois] };
    const changer = (bois: BoisDuChantier): BoisDuChantier => {
      if (bois.id !== ordre.id) return bois;
      if (ordre.type === 'remettre_en_vente') return { ...bois, enVente: true };
      const { enVente: _, ...repris } = bois;
      if (ordre.type === 'reprendre') return repris;
      const { prixDuBoisM3: __, pour: ___, certifie: ____, avance: _____, ...cede } = confier({ ...repris, composants: ordre.composants, acheteur: ordre.acheteur, vente: { jour: contexte.jourDeJeu, vendeur: bois.acheteur, prix: ordre.prix } }, contexte.lire);
      if (ordre.prixDuBoisM3 === undefined) return cede;
      return { ...cede, prixDuBoisM3: ordre.prixDuBoisM3, ...(ordre.certifie ? { certifie: true } : {}), ...(ordre.pour === undefined ? {} : { pour: ordre.pour }) };
    };
    return { ...etat, bois: etat.bois.map(changer) };
  }

  // Rendu aux ETF, il garde sa place dans leur file : il y est entré le jour de l'achat.
  function changerDeMains(etat: EtatDeLExploitation, { chantier, aMesEquipes }: Extract<CommandeDeChantier, { type: 'confier_un_chantier' }>): EtatDeLExploitation {
    return { ...etat, bois: etat.bois.map(({ enPropre, ...b }) => ((b.id === chantier ? aMesEquipes : enPropre) ? { ...b, enPropre: true } : b)) };
  }

  // Il rentre dans la file à sa nouvelle date, derrière ceux qui y seront arrivés avant.
  function decaler(etat: EtatDeLExploitation, chantier: number, jour: Jour): EtatDeLExploitation {
    const chantiers = etat.chantiers.chantiers.map((c) => (c.id === chantier ? { ...c, entreEnFile: Math.max(c.entreEnFile, jour) + DECALAGE_JOURS } : c));
    return { ...etat, chantiers: { ...etat.chantiers, chantiers } };
  }

  function avancer(etat: EtatDeLExploitation, chantier: number, jour: Jour): EtatDeLExploitation {
    const bois = etat.bois.map((b): BoisDuChantier => {
      if (b.id !== chantier) return b;
      const { enPropre: _, ...confie } = b;
      return { ...confie, avance: true };
    });
    const vise = bois.find((b) => b.id === chantier)!;
    const chantiers = etat.chantiers.chantiers.map((c) => (c.id === chantier ? { ...c, chaine: regles.chaineDesETF(vise.unite), entreEnFile: regles.devisPourAvancer(vise, c.volumeRestant, jour).debut } : c));
    return { ...etat, bois, chantiers: { ...etat.chantiers, chantiers } };
  }

  return {
    nom: 'exploitation',
    rythme: 'jour',
    etape: 'exploitation',
    etatInitial: (): EtatDeLExploitation => ({
      chantiers: { equipes: monde().equipes.map(({ id, chaine }) => ({ id, chaine, region: monde().region })), chantiers: [] },
      bois: [],
      fileLongueDepuis: null,
      abattu: depuisM3(0),
      consommeParLIndustrie: depuisM3(0),
      debouches: AUCUNE_LIMITE,
      enAttente: [],
    }),
    agir: (etat, contexte) => agir(etat as EtatDeLExploitation, contexte),
    // Le contenu a été lu à la réception (lireCommandeDeChantier).
    appliquerCommande(recu, commande: CommandeDatee, contexte) {
      const demande = commande as unknown as CommandeDeChantier;
      if (regles.refus(demande, contexte.lire) !== null) {
        annoncer(contexte, { unite: null, nom: 'commande_sans_effet' });
        return recu;
      }
      const etat = recu as EtatDeLExploitation;
      switch (demande.type) {
        case 'confier_un_chantier': return changerDeMains(etat, demande);
        case 'decaler_un_chantier': return decaler(etat, demande.chantier, contexte.jourDeJeu);
        case 'avancer_un_chantier': return avancer(etat, demande.chantier, contexte.jourDeJeu);
      }
    },
    executerOrdre: (etat, ordre: Ordre, contexte) => executer(etat as EtatDeLExploitation, ordre as unknown as OrdreDExploitation, contexte),
  };
}
