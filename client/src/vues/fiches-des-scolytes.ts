// Les fiches de « Scolytes dans l'Est » (U-0162, D-0174 G1 et G3, D-0216 P6 et P7).

import type { VueDesScolytes } from '../../../noyau/src/partie-assemblee/suivi-des-scolytes';
import { dateEnClair, type DateDeJeu } from './bassin';
import { delaiDuCreux, IGN, m3, nombre, pourCent, prixAuM3, type ContenuDeFiche } from './fiche-de-scenario';
import { ecart, montantExact } from './montants';

type Scenario = VueDesScolytes<DateDeJeu>;

const RFF = 'Revue forestière française, « Situation et gestion de la crise liée aux scolytes de l’Épicéa commun fin 2021 », 2021.';
const FBF = 'France Bois Forêt, prix de vente des bois sur pied en forêt privée, indicateurs 2019 et 2021.';

export function ficheDesScolytes(s: Scenario): ContenuDeFiche {
  if (s.bilan !== null) return bilan(s, s.bilan);
  return s.epidemie === null ? ouverture(s) : alerte(s, s.epidemie);
}

function ouverture({ ouverture: { valeurNetteCentimes, prixDeLEpiceaM3, consommationAnnuelleM3 }, finLe }: Scenario): ContenuDeFiche {
  return {
    titre: 'Avril 2018',
    chapeau: 'Vous reprenez une scierie de résineux, avec son bois, ses contrats et ses commandes.',
    chiffres: [
      { nom: 'Ce que votre ligne scie, toujours approvisionnée', valeur: `${m3(consommationAnnuelleM3)} de grumes par an` },
      { nom: 'Votre valeur nette', valeur: montantExact(valeurNetteCentimes) },
      { nom: 'Prix de l’épicéa, sur pied', valeur: prixAuM3(prixDeLEpiceaM3) },
    ],
    phrases: [
      `Votre objectif, d’ici au ${dateEnClair(finLe)} : tenir la scierie et l’approvisionner.`,
      'Votre parc contient deux mois de bois. Des contrats d’un an avec les forêts publiques couvrent une partie de vos besoins. Le reste est à acheter.',
      'Trois mois de commandes fermes de sciages sont à livrer. Vous n’avez ni dette, ni forêt.',
      // Écart au réel E17 (U-0165).
      'La carte est celle des vraies Vosges, autour de Saulcy-sur-Meurthe : relief, forêts, routes et limites des parcelles. Elle date d’aujourd’hui, pas de 2018. Les propriétaires et les scieries sont inventés.',
    ],
    sources: [FBF, IGN],
  };
}

function alerte({ finLe, scierie }: Scenario, { depuisLe, aidesLe, mortsM3, partDeLEpicea }: NonNullable<Scenario['epidemie']>): ContenuDeFiche {
  return {
    titre: 'Les scolytes attaquent l’épicéa',
    chapeau: `Les premiers foyers ont été trouvés le ${dateEnClair(depuisLe)}.`,
    chiffres: [
      { nom: 'Épicéa mort dans le bassin', valeur: `${m3(mortsM3)}, soit ${pourCent(partDeLEpicea)} de l’épicéa` },
      { nom: 'Marche de votre ligne depuis l’ouverture', valeur: pourCent(scierie.tauxDeMarche) },
      { nom: 'Jours sans bois à scier', valeur: nombre(scierie.joursSansBois) },
    ],
    phrases: [
      'Les scolytes sont des insectes qui creusent sous l’écorce et tuent l’arbre. D’une année à l’autre, les foyers s’étendent aux épicéas voisins.',
      'Le bois des arbres morts bleuit et se vend moins cher. Plus vous attendez, plus il perd de sa valeur.',
      `À partir du ${dateEnClair(aidesLe)}, l’État paie une part du transport de ce bois hors du bassin : les négociants peuvent alors en offrir un peu plus, et vous le disputer. Vous y avez droit aussi, pour le bois coupé que vous vendez hors du bassin, depuis le marché.`,
      `Votre objectif ne change pas : tenir la scierie jusqu’au ${dateEnClair(finLe)}.`,
    ],
    sources: [RFF],
  };
}

const siVendu = (part: number | null) => (part === null ? 'aucune vente' : pourCent(part));

function bilan({ ouverture: depart, scierie }: Scenario, b: NonNullable<Scenario['bilan']>): ContenuDeFiche {
  return {
    titre: 'Trois ans après',
    chapeau: `${b.scierieTenue ? 'Vous avez tenu votre scierie.' : 'Vous avez perdu votre scierie.'} Le scénario est terminé. Vous pouvez continuer cette partie librement.`,
    chiffres: [
      { nom: 'Marche de votre ligne', valeur: pourCent(scierie.tauxDeMarche) },
      { nom: 'Jours sans bois à scier', valeur: nombre(scierie.joursSansBois) },
      { nom: 'Marge de la scierie sur trois ans', valeur: ecart(scierie.margeCentimes) },
      { nom: 'Votre valeur nette', valeur: `${montantExact(b.valeurNetteCentimes)}, soit ${ecart(b.valeurNetteCentimes - depart.valeurNetteCentimes)} depuis avril 2018` },
      { nom: 'Épicéa mort chaque année', valeur: b.mortsParAnM3.map(m3).join(', puis '), reel: '1, 4, puis 5 millions de m³ dans le Grand Est et en Bourgogne-Franche-Comté' },
      { nom: 'Prix de l’épicéa mort, sous celui de l’épicéa sain', valeur: siVendu(b.decoteDuBoisMort) },
      { nom: 'Part de l’épicéa mort partie hors du bassin', valeur: siVendu(b.partSortieDuBassin), reel: 'une partie, vers l’Ouest' },
      { nom: 'Plus forte baisse du prix de l’épicéa sain', valeur: pourCent(b.baisseDuPrixDeLEpicea), reel: 'de 46 à 36 € le m³, soit 22 %' },
      { nom: 'Prix au plus bas', valeur: delaiDuCreux(b.anneesJusquAuCreux), reel: 'en 2019 et 2020' },
    ],
    phrases: [],
    sources: [RFF, FBF],
  };
}
