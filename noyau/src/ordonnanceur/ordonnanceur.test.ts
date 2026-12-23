// Tests du développeur pour l'ordonnanceur, en plus des tests du registre (tests/socle).
import { describe, expect, it } from 'vitest';
import { avancer, avancerUneTranche, empreinte, etatInitial, type ModuleDuNoyau } from './ordonnanceur';

const parametres = { version: 'essai', valeurs: {} };

function compteur(rythme: string): ModuleDuNoyau {
  return {
    nom: `compteur_${rythme}`,
    rythme,
    etatInitial: () => ({ total: 0 }),
    agir: (etat, contexte) => ({ total: (etat as { total: number }).total + contexte.tirerEntier(0, 9) }),
  };
}

describe('ordonnanceur : refus', () => {
  it('refuse un rythme inconnu et une étape donnée à un module non journalier (D-0215 J1)', () => {
    expect(() => etatInitial([compteur('quinzaine')], 1, 0)).toThrow(/inconnu/);
    expect(() => etatInitial([{ ...compteur('mois'), etape: 'marche' }], 1, 0)).toThrow(/étape/);
  });

  it('refuse deux modules de même nom', () => {
    expect(() => etatInitial([compteur('jour'), compteur('jour')], 1, 0)).toThrow(/deux fois/);
  });

  it('refuse de revenir en arrière', () => {
    const modules = [compteur('jour')];
    const etat = avancer(modules, etatInitial(modules, 1, 0), [], 10, parametres).etat;
    expect(() => avancer(modules, etat, [], 5, parametres)).toThrow(RangeError);
  });

  it('refuse une commande qu\'aucun module ne sait appliquer', () => {
    const modules = [compteur('jour')];
    const commande = { id: 1, jourDeJeu: 2, type: 'inconnue', module: 'compteur_jour' };
    expect(() => avancer(modules, etatInitial(modules, 1, 0), [commande], 5, parametres)).toThrow(/commande 1/);
  });

  it('refuse un budget de tranche nul', () => {
    const modules = [compteur('jour')];
    expect(() => avancerUneTranche(modules, etatInitial(modules, 1, 0), [], 5, parametres, 0)).toThrow(RangeError);
  });
});

describe('ordonnanceur : un module lit les autres et leur donne des ordres', () => {
  const caisse: ModuleDuNoyau = {
    nom: 'caisse',
    rythme: 'jour',
    etape: 'economie',
    etatInitial: () => ({ total: 0 }),
    agir: (etat) => etat,
    executerOrdre: (etat, ordre) => ({ total: (etat as { total: number }).total + (ordre.montant as number) }),
  };
  const client = (agir: ModuleDuNoyau['agir']): ModuleDuNoyau => ({ nom: 'client', rythme: 'jour', etape: 'bots', etatInitial: () => ({ vu: [] }), agir });
  const jouer = (agir: ModuleDuNoyau['agir'], jours: number) => {
    const modules = [caisse, client(agir)];
    return avancer(modules, etatInitial(modules, 1, 0), [], jours, parametres).etat.modules;
  };

  it('un ordre a un effet immédiat, visible à la lecture suivante', () => {
    const { caisse: fin, client: lecteur } = jouer((etat, contexte) => {
      contexte.ordonner('caisse', { type: 'verser', montant: 5 });
      return { vu: [...(etat as { vu: number[] }).vu, contexte.lire<{ total: number }>('caisse').total] };
    }, 2);
    expect(fin).toEqual({ total: 10 });
    expect(lecteur).toEqual({ vu: [5, 10] });
  });

  it('refuse un module absent, et un ordre à un module qui n\'en reçoit pas ou qui agit', () => {
    expect(() => jouer((_, contexte) => contexte.lire('forge'), 1)).toThrow(/absent/);
    expect(() => jouer((_, contexte) => contexte.ordonner('forge', { type: 'forger' }), 1)).toThrow(/n'en reçoit pas/);
    const modules = [{ ...caisse, agir: (_: unknown, contexte: Parameters<ModuleDuNoyau['agir']>[1]) => contexte.ordonner('caisse', { type: 'verser', montant: 1 }) }];
    expect(() => avancer(modules, etatInitial(modules, 1, 0), [], 1, parametres)).toThrow(/pendant qu'il agit/);
  });
});

describe('ordonnanceur : empreinte de référence', () => {
  // D-0136 : chaque moteur JavaScript doit retrouver cette empreinte. Si elle
  // change, les parties existantes changent : c'est une nouvelle version des règles (D-0140).
  it('trois rythmes, graine 2026, 730 jours', () => {
    const modules = [compteur('annee'), compteur('mois'), compteur('jour')];
    const etat = avancer(modules, etatInitial(modules, 2026, 0), [], 730, parametres).etat;
    expect(empreinte(etat)).toBe(EMPREINTE_DE_REFERENCE);
  });
});

// Calculée sous Node 22 ; à retrouver dans les navigateurs visés quand leur liste sera fixée.
const EMPREINTE_DE_REFERENCE = '6ce811c1b53407d7';
