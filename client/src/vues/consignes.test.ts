import { describe, expect, it } from 'vitest';
import { consignesParDefaut, lireConsigne } from '../../../noyau/src/supply/consignes';
import { brouillonDe, champAffiche, consigneSaisie, consignesDuMetier, estModifiee, memeConsigne, ongletsDesConsignes, phraseDuPlafond, protectionsEnPlace } from './consignes';

const PAR_DEFAUT = consignesParDefaut({ version: 'essai', valeurs: { stock_hiver_defaut_semaines: 4, mois_debut_stock_hiver: 11 } });
const BOIS = { essences: ['epicea'], classesDeDiametre: ['30', '70'] };
const [c1] = PAR_DEFAUT;

describe('écran des consignes (V6)', () => {
  it('une consigne par défaut passe par le formulaire sans changer', () => {
    for (const c of PAR_DEFAUT) {
      const relue = lireConsigne(consigneSaisie(c.code, brouillonDe(c, BOIS), BOIS), BOIS)!;
      expect(memeConsigne(relue, c), c.code).toBe(true);
      expect(estModifiee(relue, PAR_DEFAUT)).toBe(false);
    }
  });

  it('les prix se saisissent en euros et partent en centimes', () => {
    const brouillon = { active: true, champs: { vente: 'prix_plancher', prixPlancherCentimesM3: '52,50' }, lignes: [] };
    const consigne = consigneSaisie('C1', brouillon, BOIS);
    expect(consigne.parametres).toEqual({ vente: 'prix_plancher', prixPlancherCentimesM3: 5250 });
    expect(brouillonDe(consigne, BOIS).champs.prixPlancherCentimesM3).toBe('52,5');
    expect(estModifiee(consigne, PAR_DEFAUT)).toBe(true);
  });

  it('un champ oublié ne vaut pas zéro : la consigne est refusée', () => {
    const lignes = [{ essence: 'epicea', classe: '30', volumeM3ParSemaine: '100', prixMaximalCentimesM3: '' }];
    expect(lireConsigne(consigneSaisie('C2', { active: true, champs: {}, lignes }, BOIS), BOIS)).toBeNull();
  });

  it('une consigne éteinte ne compte plus parmi les protections', () => {
    expect(protectionsEnPlace(PAR_DEFAUT, PAR_DEFAUT)).toHaveLength(3);
    expect(protectionsEnPlace([{ ...c1, active: false, parametres: {} }], PAR_DEFAUT)).toEqual([]);
    expect(phraseDuPlafond(0.02)).toContain('2 %');
  });

  it('avec deux scieries, un onglet pour chacune ; avec une seule, un onglet « Scieur »', () => {
    const joueur = (rangs: number[]) => ongletsDesConsignes({ metiers: ['exploitant', 'scieur'], consignes: PAR_DEFAUT, scieries: rangs.map((rang) => ({ rang, consignes: PAR_DEFAUT })) });
    expect(joueur([4]).map((o) => o.scierie)).toEqual([null, 4]);
    expect(joueur([4, 1]).map((o) => [o.nom, o.scierie]).slice(1)).toEqual([['Scierie 5', 4], ['Scierie 2', 1]]);
  });

  it('range les consignes par métier et nomme les choix en français', () => {
    expect(consignesDuMetier('scieur', PAR_DEFAUT).map((c) => c.code)).toEqual(['C2', 'C3', 'C6']);
    expect(champAffiche({ nom: 'classe', sorte: 'choix', valeurs: ['30', '70'] }, BOIS).choix?.map((c) => c.libelle)).toEqual(['30 cm', '70 cm et plus']);
  });
});
