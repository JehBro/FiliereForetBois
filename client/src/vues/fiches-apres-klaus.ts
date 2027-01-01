// Les fiches d'« Après Klaus » (U-0161, D-0174 G1 et G3, D-0214 K6 et K7).

import type { VueApresKlaus } from '../../../noyau/src/partie-assemblee/suivi-apres-klaus';
import { dateEnClair, type DateDeJeu } from './bassin';
import { annees, delaiDuCreux, IGN, m3, nombre, pourCent, prixAuM3, type ContenuDeFiche } from './fiche-de-scenario';
import { ecart, montantExact } from './montants';

type Scenario = VueApresKlaus<DateDeJeu>;

const SENAT = 'Sénat, « La tempête Klaus, la page est-elle vraiment tournée ? », 2017.';
const INRAE = 'M. Brunette et K. Baué (INRAE), The Conversation, 2026.';

export function ficheApresKlaus(s: Scenario): ContenuDeFiche {
  if (s.bilan !== null) return bilan(s, s.bilan, s.tempete!);
  return s.tempete === null ? ouverture(s) : apresLaTempete(s.tempete);
}

function ouverture({ surfaceDuJoueurHa, ouverture: { valeurNetteCentimes, prixDuPinM3 } }: Scenario): ContenuDeFiche {
  return {
    titre: 'Octobre 2008',
    chapeau: 'Vous possédez une forêt de pins maritimes, avec des parcelles de tous les âges.',
    chiffres: [
      { nom: 'Votre forêt', valeur: `${nombre(surfaceDuJoueurHa)} ha` },
      { nom: 'Votre valeur nette', valeur: montantExact(valeurNetteCentimes) },
      { nom: 'Prix du pin maritime, sur pied', valeur: prixAuM3(prixDuPinM3) },
    ],
    phrases: [
      'Votre caisse couvre une année de frais. Vous n’avez ni dette, ni assurance, ni certification.',
      // Écart au réel E17 (U-0165).
      'La carte est celle des vraies Landes, autour de Sabres : relief, forêts, routes et limites des parcelles. Elle date d’aujourd’hui, pas de 2008. Les propriétaires et les scieries sont inventés.',
      'L’hiver est à risque de tempête. Une assurance prise maintenant ne couvrirait pas celle de cet hiver.',
    ],
    sources: [INRAE, IGN],
  };
}

function apresLaTempete(t: NonNullable<Scenario['tempete']>): ContenuDeFiche {
  return {
    titre: 'La tempête est passée',
    chapeau: `Elle a traversé le bassin le ${dateEnClair(t.le)}. Toutes vos parcelles sont touchées.`,
    chiffres: [
      { nom: 'Bois couché chez vous', valeur: m3(t.abattusDuJoueurM3) },
      { nom: 'Bois couché dans le bassin', valeur: `${m3(t.abattusDuBassinM3)}, soit ${annees(t.anneesDeRecolte)} de récolte`, reel: 'près de 3 ans de récolte' },
      { nom: 'Bois déjà sauvé chez vous', valeur: `${m3(t.valorisesM3)}, soit ${pourCent(partSauvee(t))}` },
    ],
    phrases: [
      `Votre objectif, d’ici au ${dateEnClair(t.finLe)} : vendre ou scier le plus possible de ce bois, puis replanter.`,
      'Le bois au sol perd de sa valeur chaque mois, et tout le bassin vend en même temps. Vendez-le depuis la fiche de chaque parcelle.',
      `À partir du ${dateEnClair(t.aidesLe)}, et pour un temps, l’État paie une part de tout dépôt arrosé, où le bois s’abîme moins en attendant de meilleurs prix. Il paie aussi une part du trajet vers le port : un négociant peut alors vous offrir un peu plus, et vous y avez droit pour le bois coupé que vous vendez vous-même hors du bassin.`,
      'L’État aide à replanter les parcelles détruites : la demande se fait aussi sur la fiche de la parcelle.',
    ],
    sources: [SENAT],
  };
}

const partSauvee = ({ valorisesM3, abattusDuJoueurM3 }: NonNullable<Scenario['tempete']>) => (abattusDuJoueurM3 === 0 ? 0 : valorisesM3 / abattusDuJoueurM3);

function bilan({ ouverture: depart }: Scenario, b: NonNullable<Scenario['bilan']>, t: NonNullable<Scenario['tempete']>): ContenuDeFiche {
  return {
    titre: 'Cinq ans après',
    chapeau: 'Le scénario est terminé. Vous pouvez continuer cette partie librement.',
    chiffres: [
      { nom: 'Part du bois couché que vous avez sauvée', valeur: `${pourCent(b.partValorisee)} de ${m3(t.abattusDuJoueurM3)}`, reel: '26 millions de tonnes sur 38 en Aquitaine' },
      { nom: 'Votre valeur nette', valeur: `${montantExact(b.valeurNetteCentimes)}, soit ${ecart(b.valeurNetteCentimes - depart.valeurNetteCentimes)} depuis octobre 2008` },
      { nom: 'Plus forte baisse du prix du pin', valeur: pourCent(b.baisseDuPrixDuPin), reel: 'près de 60 %' },
      { nom: 'Prix au plus bas', valeur: delaiDuCreux(b.anneesJusquAuCreux), reel: 'en 2009 et 2010' },
    ],
    phrases: [],
    sources: [SENAT, INRAE],
  };
}
