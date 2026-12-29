// Ce que le banc relève chaque mois, par famille (D-0294 P2), et les fautes certaines : de
// l'argent ou du bois apparu ou disparu sans transaction. Les autres dérives ont un
// seuil par repère (D-0305 P9), appliqué dans le rapport.

import { alerteArgent, partDuBoisVenuDeLExterieur, type AlerteDeDerive, type FamilleDeReleve } from '../../../noyau/src/bancs/banc-b6';
import { mediane } from '../../../noyau/src/bancs/rejouer-le-passe';
import { versM3, versM3ParHa, type VolumeParHa } from '../../../noyau/src/foret/grandeurs';
import type { EtatDeLaForet, UniteForestiere } from '../../../noyau/src/foret/module-croissance';
import type { EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { Parametres } from '../../../noyau/src/parametres';
import type { EtatDeLExploitation } from '../../../noyau/src/partie-assemblee/chantiers';
import { volumeTotal } from '../../../noyau/src/partie-assemblee/coupes';
import { MODULE_DU_PARC, type EtatDuParc } from '../../../noyau/src/partie-assemblee/exploitants';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import type { EtatDesScieries } from '../../../noyau/src/partie-assemblee/sciage';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { creerValeurDesForets } from '../../../noyau/src/partie-assemblee/valeur-des-forets';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import type { TailleDeLigne } from '../../../noyau/src/partie-assemblee/valeurs';
import type { PartieAssemblee } from './partie-de-banc';

export interface ReleveDuBanc {
  jour: number;
  familles: Record<FamilleDeReleve, Record<string, number>>;
  // Trésorerie et forêts du joueur, en centimes : ce que rapporte sa façon de jouer.
  valeurNetteDuJoueur: number;
}

export interface FermeturesDeScieries {
  parAn: number;
  parc: number;
}

// Les scieries du bassin face à la réalité (D-0318 P3, D-0319 P4).
export interface MesureDesScieries {
  capaciteM3: number;
  productionRapporteeM3: number;
  // Par ligne, en euros : ce que chaque m³ de sciages a rapporté la dernière année jugée.
  chiffreDAffairesParM3: Partial<Record<TailleDeLigne, number>>;
  importesM3: number;
  exportesM3: number;
  // D-0321 P6.
  partVenueDeLExterieur: number;
  // Depuis le début de la partie, en m³ (D-0359 P4).
  recolteM3: number;
  boisDIndustrieM3: number;
}

const JOURS_PAR_AN = 365;
const M2_PAR_HA = 10_000;
const CENTIMES_PAR_EURO = 100;
const somme = (valeurs: Iterable<number>) => {
  let total = 0;
  for (const v of valeurs) total += v;
  return total;
};

export function creerRelevesDuBanc(partie: PartieAssemblee, graine: number, parametres: Parametres) {
  const monde = partie.monde();
  const valeurs = creerValeurDesForets(partie.monde, parametres);
  const versM3DeLUnite = (v: VolumeParHa, u: UniteForestiere) => (versM3ParHa(v) * u.surfaceM2) / M2_PAR_HA;
  // Le joueur a sa propre valeur nette : son argent ne se mélange pas à celui des bots.
  const acteursPar = (debut: string) => [...monde.rangsDesComptes].filter(([id]) => id !== monde.joueur && id.startsWith(debut)).map(([, rang]) => rang);
  const groupes = { scieries: acteursPar('scierie-'), entreprises_de_travaux: monde.etfs.map((id) => monde.rangsDesComptes.get(id)!), proprietaires: monde.proprietaires.map((pr) => monde.rangsDesComptes.get(pr.id)!) };

  function relever(etat: EtatPartie, precedent: ReleveDuBanc | null): ReleveDuBanc {
    const { unites } = etat.modules.croissance as EtatDeLaForet;
    const exploitation = etat.modules.exploitation as EtatDeLExploitation;
    const stocks = etat.modules.stocks as EtatDesStocks;
    const marche = etat.modules.marche as EtatDuMarche;
    const { consomme } = etat.modules.scierie as EtatDesScieries;
    const soldes = Object.values(partie.bilanArgent(etat).tresoreries);

    const surPied = monde.classesDeDiametre.map((_, classe) => somme(unites.map((u) => versM3DeLUnite(u.peuplement.volumeParClasse[classe], u))));
    const totalM3 = somme(surPied);
    const surChantier = versM3(somme(exploitation.bois.map((b) => volumeTotal(b.composants))));
    const abattuM3 = versM3(exploitation.abattu);
    // Tout ce qui a quitté la forêt depuis le début : abattu, ou vendu et encore debout.
    const preleveM3 = abattuM3 + surChantier;
    const avant = precedent?.familles;
    const parProprietaire = (debut: string) => versM3(somme(stocks.lots.filter((l) => l.proprietaire.startsWith(debut)).map((l) => l.volume)));
    const recentes = marche.ventes.filter((v) => precedent !== null && v.jour >= precedent.jour);

    return {
      jour: etat.jourCourant,
      familles: {
        croissance: { accroissement_net_m3: avant === undefined ? 0 : totalM3 - avant.volume_sur_pied.total_m3 + preleveM3 - avant.recolte.preleve_cumul_m3 },
        mortalite: { depuis_janvier_m3: somme(unites.map((u) => versM3DeLUnite(u.mortaliteDeLAnnee, u))) },
        volume_sur_pied: { total_m3: totalM3, par_ha_m3: totalM3 / monde.surfaceHa },
        repartition_par_diametre: Object.fromEntries(monde.classesDeDiametre.map((classe, rang) => [`part_${classe}`, surPied[rang] / totalM3])),
        recolte: { preleve_cumul_m3: preleveM3, abattu_cumul_m3: abattuM3, abattu_du_mois_m3: abattuM3 - (avant?.recolte.abattu_cumul_m3 ?? 0) },
        part_sciable: { scie_cumul_m3: versM3(consomme), industrie_cumul_m3: versM3(exploitation.consommeParLIndustrie) },
        stocks: { sur_chantier_m3: surChantier, en_stock_m3: versM3(somme(stocks.lots.map((l) => l.volume))), aux_scieries_m3: parProprietaire('scierie-'), perdu_cumul_m3: versM3(stocks.perdu) },
        prix_et_indices: Object.fromEntries(Object.entries(marche.indices).map(([produit, centimes]) => [produit, centimes / 100])),
        tresoreries: Object.fromEntries(Object.entries(groupes).map(([nom, rangs]) => [`mediane_${nom}`, mediane(rangs.map((r) => soldes[r])) / 100])),
        // Un compte à découvert n'est pas une faillite (D-0305 P10). Les vraies attendent le
        // départ des bots et les emprunts du joueur, que la partie n'a pas encore.
        faillites: Object.fromEntries(Object.entries(groupes).map(([nom, rangs]) => [`a_decouvert_${nom}`, rangs.filter((r) => soldes[r] < 0).length])),
        achats_et_ventes_des_bots: { ventes_du_mois: recentes.length, montant_du_mois: somme(recentes.map((v) => v.prix)) / 100, lots_en_vente: marche.lots.length },
        argent_sans_transaction: { ecart: ecartDArgent(etat) },
      },
      valeurNetteDuJoueur: valeurNette(etat, unites, marche.indices),
    };
  }

  function valeurNette(etat: EtatPartie, unites: UniteForestiere[], indices: Record<string, number>): number {
    const { tresorerieCentimes, miennes } = partie.situationDuJoueur(etat);
    return tresorerieCentimes + somme(miennes.map((rang) => valeurs.valeurDeLaForet(unites[rang], rang, indices, 'joueur')));
  }

  function ecartDArgent(etat: EtatPartie): number {
    const { tresoreries, tresoreriesInitiales, fluxExterieurs } = partie.bilanArgent(etat);
    return somme(Object.values(tresoreries)) - somme(Object.values(tresoreriesInitiales)) - fluxExterieurs;
  }

  function controler(etat: EtatPartie): AlerteDeDerive[] {
    const { tresoreries, tresoreriesInitiales, fluxExterieurs } = partie.bilanArgent(etat);
    const jour = etat.jourCourant;
    const argent = alerteArgent(jour, graine, somme(Object.values(tresoreriesInitiales)), somme(Object.values(tresoreries)), fluxExterieurs);
    const b = partie.bilanMatiere(etat);
    const ecart = b.stockInitial + b.abattu + b.entre - (b.enStock + b.consomme + b.sorti + b.perdu);
    const bois: AlerteDeDerive[] = ecart === 0 ? [] : [{ famille: 'stocks', jour, graine, valeurs: { ecart } }];
    return [...(argent === null ? [] : [argent]), ...bois];
  }

  // D-0313 P2 : le prix à l'hectare de chaque forêt vendue pendant la partie.
  function prixDesForetsVenduesHa(etat: EtatPartie): number[] {
    const { ventes } = etat.modules.forets as EtatDesForets;
    return ventes.map(({ prix, unite }) => (prix / CENTIMES_PAR_EURO / partie.monde().unites[unite].surfaceM2) * M2_PAR_HA);
  }

  // D-0316 P4 : les scieries fermées en moyenne par an, sur toute la partie, et le parc de départ.
  function fermeturesDeScieries(etat: EtatPartie): FermeturesDeScieries {
    const { fermees } = etat.modules[MODULE_DU_PARC] as EtatDuParc;
    return { parAn: fermees.length / (etat.jourCourant / JOURS_PAR_AN), parc: monde.scieries.length };
  }

  function mesureDesScieries(etat: EtatPartie): MesureDesScieries {
    const { annees, sciages, consomme, dontVenuDehors } = etat.modules.scierie as EtatDesScieries;
    const { abattu, consommeParLIndustrie } = etat.modules.exploitation as EtatDeLExploitation;
    const lignes = [...new Set(monde.scieries.map((s) => s.ligne))];
    const parM3 = lignes.flatMap((ligne) => {
      const siennes = monde.scieries.filter((s) => s.ligne === ligne).flatMap((s) => (annees[s.rang] ?? []).slice(-1));
      const sciagesM3 = somme(siennes.map((a) => a.sciagesM3));
      return sciagesM3 === 0 ? [] : [[ligne, somme(siennes.map((a) => a.chiffreDAffaires)) / CENTIMES_PAR_EURO / sciagesM3]];
    });
    return {
      capaciteM3: somme(monde.scieries.map((s) => s.sciagesParAnM3)),
      productionRapporteeM3: monde.productionDeSciagesRapporteeM3,
      chiffreDAffairesParM3: Object.fromEntries(parM3),
      importesM3: somme(Object.values(sciages.importes)),
      exportesM3: somme(Object.values(sciages.exportes)),
      partVenueDeLExterieur: partDuBoisVenuDeLExterieur(versM3(dontVenuDehors), versM3(consomme)),
      recolteM3: versM3(abattu),
      boisDIndustrieM3: versM3(consommeParLIndustrie),
    };
  }

  return { relever, controler, prixDesForetsVenduesHa, fermeturesDeScieries, mesureDesScieries };
}
