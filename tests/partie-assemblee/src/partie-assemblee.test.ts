/**
 * Une partie qui tourne en entier (lot T9) : tous les modules réels branchés ensemble.
 *
 * Les règles sont testées une à une dans les autres lots. Ici on vérifie ce que seul
 * l'assemblage peut casser : chaque module à sa place dans la journée, rien ne se perd
 * ni ne se crée, et la même graine redonne la même année.
 */
import { describe, expect, it } from 'vitest';
import { Ordonnanceur, PartieAssemblee } from './branchement';
import type { EtatPartie } from './contrat';

const UN_AN = 365;

function uneAnnee(graine: number): EtatPartie {
  const depart = PartieAssemblee.nouvellePartie(graine);
  return Ordonnanceur.avancer(PartieAssemblee.modules(), depart, [], UN_AN, PartieAssemblee.parametres()).etat;
}

describe('Chaque module à sa place (ARCHITECTURE §5.2, §5.3, D-0215)', () => {
  it('la croissance agit au mois, les plans à la semaine, les aléas à leur étape', () => {
    const rythme = (nom: string) => PartieAssemblee.modules().find((m) => m.nom === nom)?.rythme;
    expect(rythme('croissance')).toBe('mois');
    expect(rythme('plans')).toBe('semaine');
    expect(rythme('aleas')).toBe('alea');
  });

  it('chacune des neuf étapes journalières a au moins un module', () => {
    const etapes = new Set(PartieAssemblee.modules().filter((m) => m.rythme === 'jour').map((m) => m.etape));
    for (const e of ['bots', 'reglementation', 'marche', 'contrats', 'exploitation', 'transport_et_stocks', 'scierie', 'economie', 'journal']) {
      expect(etapes, `étape ${e}`).toContain(e);
    }
  });

  it('tout module journalier déclare son étape', () => {
    for (const m of PartieAssemblee.modules().filter((x) => x.rythme === 'jour')) expect(m.etape, m.nom).toBeDefined();
  });
});

describe('Une année complète', () => {
  it('une partie neuve avance d’un an sans erreur', () => {
    expect(uneAnnee(42).jourCourant).toBe(UN_AN);
  });

  it('même graine : même année, à l’empreinte près (D-0136)', () => {
    expect(Ordonnanceur.empreinte(uneAnnee(42))).toBe(Ordonnanceur.empreinte(uneAnnee(42)));
  });

  it('autre graine : autre année', () => {
    expect(Ordonnanceur.empreinte(uneAnnee(43))).not.toBe(Ordonnanceur.empreinte(uneAnnee(42)));
  });

  it('une année rattrapée en tranches de 30 jours donne le même monde qu’en continu (D-0119)', () => {
    const modules = PartieAssemblee.modules();
    const parametres = PartieAssemblee.parametres();
    let etat = PartieAssemblee.nouvellePartie(42);
    let termine = false;
    while (!termine) ({ etat, termine } = Ordonnanceur.avancerUneTranche(modules, etat, [], UN_AN, parametres, 30));
    expect(Ordonnanceur.empreinte(etat)).toBe(Ordonnanceur.empreinte(uneAnnee(42)));
  });

  it('un état relu depuis du JSON continue exactement comme l’original', () => {
    const modules = PartieAssemblee.modules();
    const parametres = PartieAssemblee.parametres();
    const mi = Ordonnanceur.avancer(modules, PartieAssemblee.nouvellePartie(42), [], 180, parametres).etat;
    const relu = JSON.parse(JSON.stringify(mi)) as EtatPartie;
    const a = Ordonnanceur.avancer(modules, mi, [], UN_AN, parametres).etat;
    const b = Ordonnanceur.avancer(modules, relu, [], UN_AN, parametres).etat;
    expect(Ordonnanceur.empreinte(b)).toBe(Ordonnanceur.empreinte(a));
  });
});

describe('Rien ne se perd, rien ne se crée', () => {
  it('bois : stock initial + abattu + entré = en stock + consommé + sorti + perdu, à l’unité près', () => {
    const b = PartieAssemblee.bilanMatiere(uneAnnee(42));
    expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  });

  it('argent : les trésoreries ne bougent que des flux avec l’extérieur, au centime près (D-0136)', () => {
    const b = PartieAssemblee.bilanArgent(uneAnnee(42));
    const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
    expect(somme(b.tresoreries) - somme(b.tresoreriesInitiales)).toBe(b.fluxExterieurs);
  });

  it('les montants restent des centimes entiers', () => {
    const b = PartieAssemblee.bilanArgent(uneAnnee(42));
    for (const v of [...Object.values(b.tresoreries), b.fluxExterieurs]) expect(Number.isInteger(v)).toBe(true);
    for (const t of PartieAssemblee.transactions(uneAnnee(42))) expect(Number.isInteger(t.prixCentimes)).toBe(true);
  });
});

describe('Le marché vit (D-0182, D-0184)', () => {
  it('en un an, les bots concluent des transactions', () => {
    expect(PartieAssemblee.transactions(uneAnnee(42)).length).toBeGreaterThan(0);
  });
});
