/**
 * Données de test de la carte et du bassin : de petits bassins écrits à la main, aux nombres ronds.
 */
import type { Bassin, Troncon } from './contrat';

/** Vérifie un refus sans le confondre avec un module pas encore construit. */
export function verifierRefus(appel: () => unknown): void {
  let erreur: unknown = null;
  try {
    appel();
  } catch (e) {
    erreur = e;
  }
  if (erreur === null) throw new Error("aucun refus : l'appel a été accepté");
  if (erreur instanceof Error && /pas encore construit/.test(erreur.message)) throw erreur;
}

export const HA = 10_000; // m² par hectare

export interface EtatDeTest {
  volumeM3Ha: number;
  tigesHa: number;
}

/**
 * La propriété 1 (acteur 10) a trois parcelles cadastrales (2 + 3 + 5 ha). Son unité de gestion 1, une
 * futaie de chêne de 200 m³/ha, couvre les deux premières en entier et 1 ha de la troisième ; l'unité 2
 * couvre les 4 ha restants. La propriété 2 (acteur 20) a une parcelle de 4 ha, couverte par l'unité 3.
 * La propriété 3 (acteur 30) n'a encore rien : c'est l'acheteuse.
 */
export function petitBassin(): Bassin<EtatDeTest> {
  return {
    proprietes: [
      { id: 1, proprietaire: 10 },
      { id: 2, proprietaire: 20 },
      { id: 3, proprietaire: 30 },
    ],
    parcelles: [
      { id: 1, propriete: 1, surface: 2 * HA },
      { id: 2, propriete: 1, surface: 3 * HA },
      { id: 3, propriete: 1, surface: 5 * HA },
      { id: 4, propriete: 2, surface: 4 * HA },
    ],
    unites: [
      {
        id: 1,
        propriete: 1,
        typeDePeuplement: 'futaie_reguliere_chene',
        etatParHectare: { volumeM3Ha: 200, tigesHa: 300 },
        couvertures: [
          { parcelle: 1, surface: 2 * HA },
          { parcelle: 2, surface: 3 * HA },
          { parcelle: 3, surface: 1 * HA },
        ],
      },
      { id: 2, propriete: 1, typeDePeuplement: 'taillis', etatParHectare: { volumeM3Ha: 90, tigesHa: 2_000 }, couvertures: [{ parcelle: 3, surface: 4 * HA }] },
      { id: 3, propriete: 2, typeDePeuplement: 'futaie_reguliere_pin', etatParHectare: { volumeM3Ha: 250, tigesHa: 400 }, couvertures: [{ parcelle: 4, surface: 4 * HA }] },
    ],
    prochaineUnite: 4,
  };
}

/** Volume total du bassin, en m³. */
export const volumeTotal = (b: Bassin<EtatDeTest>) =>
  b.unites.reduce((s, u) => s + (u.etatParHectare.volumeM3Ha * u.couvertures.reduce((t, c) => t + c.surface, 0)) / HA, 0);

const t = (id: string, de: string, a: string, longueurKm: number, sorte: Troncon['sorte'], autres: Partial<Troncon> = {}): Troncon => ({
  id, de, a, longueurKm, sorte, relief: 'plaine', ...autres,
});

/**
 * Réseau de test : de la place de dépôt P à l'usine S.
 *   P —route forestière 2— A —route publique 10— S          (12 km)
 *   P —piste 1— B —route publique 4— S                       (5 km, mais par une piste)
 *   A —route forestière 3, 12 t max, fermée en dégel— C —route publique 2— S  (P→S : 7 km)
 */
export const RESEAU: Troncon[] = [
  t('pa', 'P', 'A', 2, 'route_forestiere'),
  t('as', 'A', 'S', 10, 'route_publique'),
  t('pb', 'P', 'B', 1, 'piste'),
  t('bs', 'B', 'S', 4, 'route_publique'),
  t('ac', 'A', 'C', 3, 'route_forestiere', { tonnageMaxT: 12, fermeEnDegel: true }),
  t('cs', 'C', 'S', 2, 'route_publique'),
];

export const GRUMIER_LEGER = { tonnageT: 10, degel: false };
export const GRUMIER_LOURD = { tonnageT: 40, degel: false };
export const EN_DEGEL = { tonnageT: 10, degel: true };
export const troncon = t;
