// Ce qu'une partie lit d'un bassin : ni les contours du cadastre, ni le relief dessiné, ni
// les pistes. Le paquet complet pèse dix fois plus et ne sert qu'à dessiner la carte.

import type { PaquetDeBassin } from './format';

export function paquetDePartie(complet: PaquetDeBassin): PaquetDeBassin {
  const { manifeste, reseau, unites, acteurs } = complet;
  return {
    manifeste,
    relief: { pasM: complet.relief.pasM, altitudesM: [] },
    zonage: [],
    reseau: { ...reseau, troncons: reseau.troncons.filter((t) => t.type !== 'piste') },
    cadastre: [],
    unites: unites.map((u) => ({ ...u, parcelles: [{ parcelle: '', surfaceM2: u.parcelles.reduce((somme, p) => somme + p.surfaceM2, 0) }] })),
    acteurs,
  };
}
