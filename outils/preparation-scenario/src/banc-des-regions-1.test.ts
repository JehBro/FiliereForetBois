// Banc B5 sur un petit bassin : les premières régions de la liste.
import { expect, it } from 'vitest';
import { regionsJouables } from '../../../noyau/src/preparation/calage';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { defautsDUnPetitBassin } from './region-d-essai';

it.each(regionsJouables(PARAMETRES_DU_JEU).slice(0, 3))('%s : un petit bassin passe le banc B5, cadastre à part', (region) => {
  expect(defautsDUnPetitBassin(region)).toEqual([]);
}, 90_000);
