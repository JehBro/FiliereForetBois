// Le bois que les forêts publiques font couper elles-mêmes et vendent au bord de la route (D-0336 P1).
//
// Il se vend de gré à gré au prix du jour, comme celui d'un exploitant (D-0326 P4), une fois par
// semaine. Un lot dont personne ne veut part à l'industrie avant de perdre sa première classe de
// qualité, au même délai que la consigne de vente automatique (D-0299 P5).

import { appliquerTaux, type Centimes } from '../argent/argent';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { delaiAvantPerte } from '../supply/delai-avant-perte';
import { estLeJourDuPlan } from '../supply/pilotage';
import { positionDansLAnnee } from '../temps/calendrier';
import { versM3 } from '../foret/grandeurs';
import { creerBoisCertifie } from './bois-certifie';
import type { Monde } from './monde';
import { EXTERIEUR, payerPlusTard } from './ordres';
import { degradationDuMonde, type EtatDesStocks, type LotDeBois } from './stocks-et-transport';
import { creerVentesAuBordDeLaRoute } from './ventes-au-bord-de-la-route';

// Qui prend ce lot à ce prix, ou null.
export interface Preneuse {
  acheteur: string;
  // Le rang de sa scierie ; absent pour un négociant.
  pour?: number;
}
export type ChoisirUnePreneuse = (lot: LotDeBois, prix: Centimes) => Preneuse | null;

export function creerBoisFaconne(monde: () => Monde, p: Parametres) {
  const { prixDuJour } = creerVentesAuBordDeLaRoute(monde, p);
  const boisCertifie = creerBoisCertifie(monde, p);
  let lois: ReturnType<typeof degradationDuMonde> | undefined;

  let publics: Set<string> | undefined;
  const estPublic = (acteur: string) => (publics ??= new Set(monde().proprietaires.filter((pr) => pr.archetype === 'publique').map((pr) => pr.id))).has(acteur);

  // Un propriétaire verse ses contributions sur chaque encaissement, comme pour une coupe sur pied
  // (D-0290 P6). Le joueur qui vend le bois d'une coupe achetée n'en doit pas.
  function vendre(lot: LotDeBois, { acheteur, pour }: Preneuse, prix: Centimes, contexte: ContexteDePas): void {
    contexte.ordonner('stocks', { type: 'vendre', lot: lot.id, vers: acheteur, ...(pour === undefined ? {} : { pour }), coutM3: Math.round(prix / versM3(lot.volume)), certifie: boisCertifie.porteLaMention(lot, contexte) });
    const delai = valeurDeLaTable(lireTable(p, 'delai_paiement_jours'), 'bois_rond', 'delai_paiement_jours');
    const parLeJoueur = lot.proprietaire === monde().joueur;
    payerPlusTard(contexte, delai, { de: acheteur, vers: lot.proprietaire, montant: prix, motif: { poste: parLeJoueur ? 'vente_de_bois_abattu' : 'achat_de_bois', unite: lot.unite } });
    if (!parLeJoueur) payerPlusTard(contexte, delai, { de: lot.proprietaire, vers: EXTERIEUR, montant: appliquerTaux(prix, monde().unites[lot.unite].prelevementsSurLaVente) });
  }

  function attendTropLongtemps({ essence, jourAbattage }: LotDeBois, jour: number): boolean {
    lois ??= degradationDuMonde(monde(), p);
    return jour - jourAbattage >= delaiAvantPerte(essence, positionDansLAnnee(jourAbattage).mois, lois);
  }

  return {
    vendre,

    aVendre: ({ lire }: Pick<ContexteDePas, 'lire'>): LotDeBois[] =>
      lire<EtatDesStocks>('stocks').lots.filter((l) => l.emplacement.type === 'bord_de_route' && estPublic(l.proprietaire)).sort((a, b) => a.jourAbattage - b.jourAbattage || a.id - b.id),

    estJourDeVente: (jour: number): boolean => estLeJourDuPlan(jour, lireNombre(p, 'jour_semaine_depart'), lireNombre(p, 'jour_plan_hebdo')),

    vendreLaSemaine(choisir: ChoisirUnePreneuse, contexte: ContexteDePas): void {
      const pourLIndustrie: LotDeBois[] = [];
      for (const lot of this.aVendre(contexte)) {
        const prix = prixDuJour(lot, contexte.lire);
        const preneuse = choisir(lot, prix);
        if (preneuse !== null) vendre(lot, preneuse, prix, contexte);
        else if (attendTropLongtemps(lot, contexte.jourDeJeu)) pourLIndustrie.push(lot);
      }
      if (pourLIndustrie.length === 0) return;
      contexte.ordonner('stocks', { type: 'retirer', lots: pourLIndustrie.map((l) => l.id) });
      contexte.ordonner('exploitation', { type: 'proposer_a_l_industrie', bois: pourLIndustrie.map(({ proprietaire, essence, volume }) => ({ proprietaire, essence, volume })) });
    },
  };
}
