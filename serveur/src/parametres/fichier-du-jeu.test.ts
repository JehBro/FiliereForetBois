// Le fichier de paramètres public du jeu (parametres/, copié du registre sans les
// valeurs tirées de témoignages) doit toujours être valide et se compléter sans doublon.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { completerFichier, validerFichier, type FichierParametres } from '../../../noyau/src/parametres/fichier';
import { dureeConservationJournalMs, parametresComptes, parametresRetours, type Env } from '../configuration';

const publique = JSON.parse(readFileSync(new URL('../../../parametres/parametres-foretbois.json', import.meta.url), 'utf8')) as FichierParametres;

describe('fichier de paramètres du jeu', () => {
  it('le fichier public est valide', () => {
    expect(validerFichier(publique)).toEqual([]);
  });

  it('les valeurs privées complètent le fichier public de la même version', () => {
    const privee: FichierParametres = { version: publique.version, entrees: [{ nom: 'valeur_privee_de_test', valeur: 1, unite: 'jour', source: 'sans source', version: publique.version }] };
    expect(validerFichier(completerFichier(publique, privee))).toEqual([]);
  });

  it('une partie privée d\'une autre version est refusée', () => {
    expect(() => completerFichier(publique, { version: 'autre', entrees: [] })).toThrow(/version/);
  });

  it('un nom présent des deux côtés est signalé', () => {
    const doublon: FichierParametres = { version: publique.version, entrees: [publique.entrees[0]] };
    expect(validerFichier(completerFichier(publique, doublon)).join(' ')).toMatch(/plusieurs fois/);
  });
});

describe('paramètres du serveur lus dans le fichier public', () => {
  const env = { PARAMETRES_DU_JEU: JSON.stringify(publique) } as unknown as Env;
  const LE_1ER_MARS_2027 = Date.UTC(2027, 2, 1);

  it('les retours : capture en Ko, conservation en mois du calendrier (D-0249)', () => {
    const p = parametresRetours(env, LE_1ER_MARS_2027);
    expect(p.tailleMaxCaptureOctets).toBe(300_000);
    expect(p.retoursMaxParJour).toBe(10);
    expect(p.dureeConservationRetoursMs).toBe(LE_1ER_MARS_2027 - Date.UTC(2026, 2, 1));
  });

  it('le journal technique se garde six mois', () => {
    expect(dureeConservationJournalMs(env, LE_1ER_MARS_2027)).toBe(LE_1ER_MARS_2027 - Date.UTC(2026, 8, 1));
  });

  it('les comptes : lien 15 min, session 30 jours, 5 liens par heure, blocage 1 h, effacement 7 jours (D-0249, D-0250)', () => {
    const p = parametresComptes({ ...env, VERSION_DES_CONDITIONS: 'v1' } as Env);
    expect(p.dureeValiditeLienMs).toBe(15 * 60_000);
    expect(p.dureeSessionMs).toBe(30 * 86_400_000);
    expect(p.limiteLiensParHeure).toBe(5);
    expect(p.dureeBlocageMs).toBe(3_600_000);
    expect(p.delaiEffacementMs).toBe(7 * 86_400_000);
  });
});
