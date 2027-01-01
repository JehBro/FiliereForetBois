// Les fiches de « Feu des Corbières » (U-0163, D-0174 G1 et G3, D-0217 C7).

import type { VueDesCorbieres } from '../../../noyau/src/partie-assemblee/suivi-des-corbieres';
import { dateEnClair, type DateDeJeu } from './bassin';
import { IGN, nombre, pourCent, type ContenuDeFiche } from './fiche-de-scenario';
import { ecart, montantExact } from './montants';

type Scenario = VueDesCorbieres<DateDeJeu>;
type Feu = NonNullable<Scenario['feu']>;

const REUSSIR = 'Réussir, « Aude : après le gigantesque incendie de 2025, que propose le plan d’action territoriale Corbières 2032 ? », 2026.';
const BANQUE_DES_TERRITOIRES = 'Banque des Territoires, « Été 2025 : plus de forêt brûlée et plus de départs de feu maîtrisés, selon un bilan de l’ONF », 2025.';

const ha = (surface: number) => `${nombre(surface)} ha`;

export function ficheDesCorbieres(s: Scenario): ContenuDeFiche {
  if (s.bilan !== null) return bilan(s, s.bilan, s.feu!);
  return s.feu === null ? ouverture(s) : apresLeFeu(s, s.feu);
}

function ouverture({ surfaceDuJoueurHa, ouverture: { valeurNetteCentimes } }: Scenario): ContenuDeFiche {
  return {
    titre: 'Septembre 2024',
    chapeau: 'Vous possédez des forêts de pins et de chênes des Corbières, exposées au feu.',
    chiffres: [
      { nom: 'Vos forêts', valeur: ha(surfaceDuJoueurHa) },
      { nom: 'Votre valeur nette', valeur: montantExact(valeurNetteCentimes) },
    ],
    phrases: [
      'Votre caisse couvre une année de frais, et de quoi débroussailler toutes vos forêts ou les assurer, mais pas les deux. Vous n’avez ni dette, ni assurance.',
      'Une forêt débroussaillée a moins de chances d’être détruite par un feu. Une forêt assurée vous rapporte une indemnité si elle brûle. Les deux se décident sur la fiche de chaque parcelle.',
      'Votre massif est déjà équipé contre le feu, avec ses pistes et ses points d’eau. Vous en payez votre part chaque mois.',
      // Limites de D-0383 P3 et P6.
      'Le jeu simplifie : les voisins ne préparent pas leurs forêts, l’obligation de débroussailler autour des maisons n’existe pas, et le pin d’Alep y pousse deux à trois fois moins vite que dans les relevés de l’IGN.',
      // Écart au réel E17 (U-0165).
      'La carte est celle des vraies Corbières, autour de Ribaute : relief, forêts, routes et limites des parcelles. Elle date d’aujourd’hui. Les propriétaires et les scieries sont inventés.',
    ],
    sources: [IGN],
  };
}

function apresLeFeu({ surfaceDuJoueurHa }: Scenario, f: Feu): ContenuDeFiche {
  return {
    titre: 'Le feu est passé',
    chapeau: `Il a traversé toutes vos forêts le ${dateEnClair(f.le)}.`,
    chiffres: [
      { nom: 'Forêt détruite chez vous', valeur: `${ha(f.detruitesDuJoueurHa)} sur ${ha(surfaceDuJoueurHa)}` },
      { nom: 'Forêt débroussaillée chez vous', valeur: ha(f.debroussailleesHa) },
      { nom: 'Indemnités d’assurance', valeur: montantExact(f.indemnitesCentimes) },
      { nom: 'Votre perte, une fois indemnisé', valeur: montantExact(f.perteNetteCentimes) },
      { nom: 'Forêt traversée par le feu', valeur: ha(f.traverseesHa), reel: 'environ 16 000 ha, avec les garrigues et les landes' },
      { nom: 'Forêt détruite dans le bassin', valeur: ha(f.detruitesHa), reel: 'plus de 11 000 ha, avec les garrigues et les landes' },
    ],
    phrases: [
      `Votre objectif, d’ici au ${dateEnClair(f.finLe)} : reconstituer vos forêts détruites.`,
      'Les chênes repartent de leurs souches, et le pin se ressème souvent seul. Là où il ne le fait pas, il faut replanter : l’État paie une part des travaux, à demander sur la fiche de la parcelle.',
      'Faites aussi dégager les jeunes arbres, sur la même fiche. Sinon la végétation les étouffe, et la forêt n’est pas reconstituée à temps.',
      'Le bois brûlé perd de sa valeur chaque mois. Il se vend depuis la fiche de chaque parcelle.',
    ],
    sources: [REUSSIR],
  };
}

function bilan({ ouverture: depart }: Scenario, b: NonNullable<Scenario['bilan']>, f: Feu): ContenuDeFiche {
  return {
    titre: 'Cinq ans après votre arrivée',
    chapeau: `${jugement(b)} Le scénario est terminé. Vous pouvez continuer cette partie librement.`,
    chiffres: [
      { nom: 'Votre perte le jour du feu, une fois indemnisé', valeur: montantExact(f.perteNetteCentimes) },
      { nom: 'Forêt détruite chez vous', valeur: ha(f.detruitesDuJoueurHa) },
      { nom: 'Dont reconstituée', valeur: b.gardeesHa === 0 ? ha(0) : `${ha(b.reconstitueesHa)}, soit ${pourCent(b.reconstitueesHa / b.gardeesHa)}` },
      { nom: 'Votre valeur nette', valeur: `${montantExact(b.valeurNetteCentimes)}, soit ${ecart(b.valeurNetteCentimes - depart.valeurNetteCentimes)} depuis septembre 2024` },
      { nom: 'Forêt détruite dans le bassin', valeur: ha(f.detruitesHa), reel: 'plus de 11 000 ha, avec les garrigues et les landes' },
    ],
    phrases: ['À l’été 2025, près de 20 000 ha de forêt ont brûlé en France, environ le double de la moyenne des années 2006 à 2021.'],
    sources: [REUSSIR, BANQUE_DES_TERRITOIRES],
  };
}

function jugement({ gardeesHa, reconstitueesHa }: NonNullable<Scenario['bilan']>): string {
  if (gardeesHa === 0) return 'Vous n’avez aucune forêt détruite à reconstituer.';
  return reconstitueesHa === gardeesHa ? 'Vos forêts détruites sont reconstituées.' : 'Vos forêts détruites ne sont pas toutes reconstituées.';
}
