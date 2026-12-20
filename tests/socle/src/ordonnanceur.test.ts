/**
 * Ordonnanceur : avancer jour par jour, deux pas, rattrapage exact en tranches.
 * D-0038, U-0054, D-0119, U-0053, D-0136 ; métriques M01-1 et M01-2. Banc B1.
 *
 * Les modules branchés ici sont des « témoins » (voir fixtures.ts) : ils ne
 * simulent rien de la filière, ils laissent une trace et consomment de l'aléa.
 */
import { describe, expect, it } from 'vitest';
import { Ordonnanceur, Temps } from './branchement';
import type { EtatPartie } from './contrat';
import { commandeVider, GRAINE_DE_TEST, modulesAvecEstimateur, modulesTemoins, parametresDeTest } from './fixtures';

const parametres = parametresDeTest();
const modules = modulesTemoins();

function partieNeuve(graine = GRAINE_DE_TEST): EtatPartie {
  return Ordonnanceur.etatInitial(modules, graine, 0);
}

/** Copie profonde dont chaque objet a ses clés dans l'ordre inverse. */
function inverserLesCles(valeur: unknown): unknown {
  if (Array.isArray(valeur)) return valeur.map(inverserLesCles);
  if (valeur !== null && typeof valeur === 'object') {
    const entrees = Object.entries(valeur).reverse();
    return Object.fromEntries(entrees.map(([cle, v]) => [cle, inverserLesCles(v)]));
  }
  return valeur;
}

function passages(etat: EtatPartie, nomDuModule: string): number {
  return (etat.modules[nomDuModule] as { passages: number }).passages;
}

describe('deux pas : la forêt au mois, la supply au jour [D-0038, U-0054]', () => {
  it('sur une année, 365 pas journaliers, 12 pas mensuels, 1 pas annuel', () => {
    const { etat } = Ordonnanceur.avancer(modules, partieNeuve(), [], 365, parametres);
    expect(etat.jourCourant).toBe(365);
    expect(passages(etat, 'temoin_journalier')).toBe(365);
    expect(passages(etat, 'temoin_mensuel')).toBe(12);
    expect(passages(etat, 'temoin_annuel')).toBe(1);
  });

  it('une semaine réelle d\'absence = 2 555 pas journaliers et 84 pas mensuels [R01-09]', () => {
    const { etat } = Ordonnanceur.avancer(modules, partieNeuve(), [], 2555, parametres);
    expect(passages(etat, 'temoin_journalier')).toBe(2555);
    expect(passages(etat, 'temoin_mensuel')).toBe(84);
  });

  it('le pas mensuel tombe le premier jour de chaque mois', () => {
    const { evenements } = Ordonnanceur.avancer(modules, partieNeuve(), [], 365, parametres);
    const joursMensuels = evenements.filter((e) => e.module === 'temoin_mensuel').map((e) => e.jourDeJeu);
    for (const jour of joursMensuels) expect(Temps.estPremierJourDuMois(jour)).toBe(true);
  });

  // U-0054, 3e critère : « une coupe décidée en cours de mois prélève le volume
  // de l'état du dernier pas mensuel ». Donc, un premier du mois, le pas
  // mensuel passe avant les commandes du jour et avant le pas journalier.
  it('un premier du mois : pas annuel, puis mensuel, puis commandes du jour, puis pas journalier', () => {
    const { evenements } = Ordonnanceur.avancer(modules, partieNeuve(), [commandeVider(1, 0)], 1, parametres);
    const ordre = evenements.filter((e) => e.jourDeJeu === 0).map((e) => (e.type === 'passage' ? String(e.module) : e.type));
    expect(ordre).toEqual(['temoin_annuel', 'temoin_mensuel', 'commande_appliquee', 'temoin_journalier']);
  });
});

describe('commandes datées [ARCHITECTURE §5.3, PROPOSITION]', () => {
  it('une commande s\'applique le jour de sa date, pas avant', () => {
    const commande = commandeVider(1, 40);
    const { evenements } = Ordonnanceur.avancer(modules, partieNeuve(), [commande], 100, parametres);
    const appliquees = evenements.filter((e) => e.type === 'commande_appliquee');
    expect(appliquees).toHaveLength(1);
    expect(appliquees[0].jourDeJeu).toBe(40);
  });

  it('deux commandes du même jour s\'appliquent dans l\'ordre de leur identifiant', () => {
    const { evenements } = Ordonnanceur.avancer(modules, partieNeuve(), [commandeVider(8, 10), commandeVider(3, 10)], 20, parametres);
    const ordre = evenements.filter((e) => e.type === 'commande_appliquee').map((e) => e.commande);
    expect(ordre).toEqual([3, 8]);
  });
});

describe('déterminisme [D-0136, M01-1]', () => {
  it('même graine et mêmes commandes : état identique et même empreinte', () => {
    const commandes = [commandeVider(1, 33), commandeVider(2, 400)];
    const premier = Ordonnanceur.avancer(modules, partieNeuve(), commandes, 1000, parametres);
    const second = Ordonnanceur.avancer(modules, partieNeuve(), commandes, 1000, parametres);
    expect(second.etat).toEqual(premier.etat);
    expect(second.evenements).toEqual(premier.evenements);
    expect(Ordonnanceur.empreinte(second.etat)).toBe(Ordonnanceur.empreinte(premier.etat));
  });

  it('une autre graine donne un autre monde', () => {
    const a = Ordonnanceur.avancer(modules, partieNeuve(1), [], 100, parametres).etat;
    const b = Ordonnanceur.avancer(modules, partieNeuve(2), [], 100, parametres).etat;
    expect(Ordonnanceur.empreinte(b)).not.toBe(Ordonnanceur.empreinte(a));
  });

  it('l\'empreinte ne dépend pas de l\'ordre des clés', () => {
    const etat = Ordonnanceur.avancer(modules, partieNeuve(), [], 10, parametres).etat;
    const memeEtatClesInversees = inverserLesCles(etat) as EtatPartie;
    expect(Ordonnanceur.empreinte(memeEtatClesInversees)).toBe(Ordonnanceur.empreinte(etat));
  });

  // [CONTRAT PROPOSÉ] Le noyau ne modifie pas l'état reçu : une photo reste valable.
  it('avancer ne modifie pas l\'état reçu', () => {
    const depart = partieNeuve();
    const copie = JSON.parse(JSON.stringify(depart));
    Ordonnanceur.avancer(modules, depart, [commandeVider(1, 5)], 50, parametres);
    expect(depart).toEqual(copie);
  });

  // D-0138 : l'état est sauvegardé ; il doit survivre au passage par du JSON.
  it('un état rechargé depuis du JSON continue exactement comme l\'original', () => {
    const milieu = Ordonnanceur.avancer(modules, partieNeuve(), [], 200, parametres).etat;
    const recharge = JSON.parse(JSON.stringify(milieu)) as EtatPartie;
    const suiteOriginale = Ordonnanceur.avancer(modules, milieu, [], 500, parametres).etat;
    const suiteRechargee = Ordonnanceur.avancer(modules, recharge, [], 500, parametres).etat;
    expect(Ordonnanceur.empreinte(suiteRechargee)).toBe(Ordonnanceur.empreinte(suiteOriginale));
  });
});

describe('rattrapage exact [D-0119, U-0053, M01-2]', () => {
  const commandes = [commandeVider(1, 15), commandeVider(2, 137), commandeVider(3, 1999)];

  it('avancer en plusieurs fois donne le même monde qu\'en une seule', () => {
    const enUnBloc = Ordonnanceur.avancer(modules, partieNeuve(), commandes, 2555, parametres);

    let etat = partieNeuve();
    const evenements = [];
    for (const etape of [1, 137, 138, 512, 2554, 2555]) {
      const resultat = Ordonnanceur.avancer(modules, etat, commandes, etape, parametres);
      etat = resultat.etat;
      evenements.push(...resultat.evenements);
    }
    expect(Ordonnanceur.empreinte(etat)).toBe(Ordonnanceur.empreinte(enUnBloc.etat));
    expect(evenements).toEqual(enUnBloc.evenements);
  });

  it('une tranche s\'arrête entre deux jours, sans dépasser son budget', () => {
    const tranche = Ordonnanceur.avancerUneTranche(modules, partieNeuve(), commandes, 2555, parametres, 100);
    expect(tranche.termine).toBe(false);
    expect(tranche.etat.jourCourant).toBe(100);
  });

  it('une semaine d\'absence rattrapée en tranches de 100 jours = calcul continu', () => {
    const enUnBloc = Ordonnanceur.avancer(modules, partieNeuve(), commandes, 2555, parametres);

    let etat = partieNeuve();
    let requetes = 0;
    let termine = false;
    while (!termine) {
      const tranche = Ordonnanceur.avancerUneTranche(modules, etat, commandes, 2555, parametres, 100);
      etat = tranche.etat;
      termine = tranche.termine;
      requetes++;
      expect(requetes).toBeLessThanOrEqual(26); // garde-fou contre une boucle sans fin
    }
    expect(requetes).toBe(26); // 2 555 jours / 100 par tranche, arrondi au-dessus
    expect(etat.jourCourant).toBe(2555);
    expect(Ordonnanceur.empreinte(etat)).toBe(Ordonnanceur.empreinte(enUnBloc.etat));
  });
});

describe('tirages liés à un objet [ARCHITECTURE §3 règle 3, §7]', () => {
  function estimations(avecGourmand: boolean): unknown[] {
    const mods = modulesAvecEstimateur(avecGourmand);
    const depart = Ordonnanceur.etatInitial(mods, GRAINE_DE_TEST, 0);
    return Ordonnanceur.avancer(mods, depart, [], 365, parametres)
      .evenements.filter((e) => e.type === 'estimation')
      .map((e) => [e.jourDeJeu, e.valeur]);
  }

  it('une estimation ne dépend pas de ce que les autres modules ont tiré avant', () => {
    expect(estimations(true)).toEqual(estimations(false));
  });

  it('elle change d\'un mois à l\'autre (la date entre dans la graine)', () => {
    const valeurs = estimations(false).map((paire) => (paire as number[])[1]);
    expect(new Set(valeurs).size).toBeGreaterThan(1);
  });
});
