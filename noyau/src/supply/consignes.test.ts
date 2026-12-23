import { describe, expect, it } from 'vitest';
import { consignesParDefaut, lireConsigne } from './consignes';

const PAR_DEFAUT = consignesParDefaut({ version: 'essai', valeurs: { stock_hiver_defaut_semaines: 4, mois_debut_stock_hiver: 11 } });
const BOIS = { essences: ['chene_rouvre', 'epicea'], classesDeDiametre: ['30', '40'] };
const lire = (code: string, parametres: unknown, active = true) => lireConsigne({ code, active, parametres }, BOIS);

describe('lire une consigne envoyée par le joueur (D-0037)', () => {
  it('accepte toutes les consignes par défaut', () => {
    for (const c of PAR_DEFAUT) expect(lireConsigne(c, BOIS)).toEqual(c);
  });

  it('demande un prix quand la vente suit un prix plancher, et oublie le reste', () => {
    expect(lire('C1', { vente: 'prix_plancher' })).toBeNull();
    expect(lire('C1', { vente: 'prix_plancher', prixPlancherCentimesM3: 5000, dureeMaximaleJours: 3, autre: 1 })?.parametres)
      .toEqual({ vente: 'prix_plancher', prixPlancherCentimesM3: 5000 });
  });

  it('refuse les valeurs hors bornes et les commandes informes', () => {
    expect(lire('C5', { partOffertePourCent: 101, serviceSiManque: 'oui' })).toBeNull();
    expect(lire('C6', { semaines: 4, moisDeDebut: 13 })).toBeNull();
    expect(lire('C9', {})).toBeNull();
    for (const recu of [null, 'C1', [], { code: 'C1', active: 'oui', parametres: {} }]) expect(lireConsigne(recu, BOIS)).toBeNull();
  });

  it('règle les achats bois par bois, sans doublon ni essence absente du bassin', () => {
    const ligne = { essence: 'epicea', classe: '30', volumeM3ParSemaine: 200, prixMaximalCentimesM3: 8000 };
    expect(lire('C2', { lignes: [ligne, { ...ligne, classe: '40' }] })?.parametres.lignes).toHaveLength(2);
    expect(lire('C2', { lignes: [ligne, ligne] })).toBeNull();
    expect(lire('C2', { lignes: [{ ...ligne, essence: 'baobab' }] })).toBeNull();
    expect(lire('C2', {})).toBeNull();
  });

  it('refuse un seuil d’alerte au-dessus du stock visé', () => {
    expect(lire('C3', { lignes: [{ lieu: 'parc', classe: '30', cibleM3: 100, alerteM3: 150 }] })).toBeNull();
  });

  it('une consigne éteinte n’a rien à remplir', () => {
    expect(lire('C6', { semaines: 'n’importe quoi' }, false)).toEqual({ code: 'C6', active: false, parametres: {} });
  });
});
