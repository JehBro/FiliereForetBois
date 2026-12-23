import { describe, expect, it } from 'vitest';
import { consignesParDefaut, lireConsigne } from '../../../noyau/src/supply/consignes';
import { brouillonDe, champAffiche, consigneSaisie, consignesDuMetier, estModifiee, memeConsigne, phraseDuPlafond, protectionsEnPlace } from './consignes';

const BOIS = { essences: ['epicea'], classesDeDiametre: ['30', '70'] };
const [c1] = consignesParDefaut();

describe('écran des consignes (V6)', () => {
  it('une consigne par défaut passe par le formulaire sans changer', () => {
    for (const c of consignesParDefaut()) {
      const relue = lireConsigne(consigneSaisie(c.code, brouillonDe(c, BOIS), BOIS), BOIS)!;
      expect(memeConsigne(relue, c), c.code).toBe(true);
      expect(estModifiee(relue)).toBe(false);
    }
  });

  it('les prix se saisissent en euros et partent en centimes', () => {
    const brouillon = { active: true, champs: { vente: 'prix_plancher', prixPlancherCentimesM3: '52,50' }, lignes: [] };
    const consigne = consigneSaisie('C1', brouillon, BOIS);
    expect(consigne.parametres).toEqual({ vente: 'prix_plancher', prixPlancherCentimesM3: 5250 });
    expect(brouillonDe(consigne, BOIS).champs.prixPlancherCentimesM3).toBe('52,5');
    expect(estModifiee(consigne)).toBe(true);
  });

  it('un champ oublié ne vaut pas zéro : la consigne est refusée', () => {
    const lignes = [{ essence: 'epicea', classe: '30', volumeM3ParSemaine: '100', prixMaximalCentimesM3: '' }];
    expect(lireConsigne(consigneSaisie('C2', { active: true, champs: {}, lignes }, BOIS), BOIS)).toBeNull();
  });

  it('une consigne éteinte ne compte plus parmi les protections', () => {
    expect(protectionsEnPlace(consignesParDefaut())).toHaveLength(3);
    expect(protectionsEnPlace([{ ...c1, active: false, parametres: {} }])).toEqual([]);
    expect(phraseDuPlafond(0.02)).toContain('2 %');
  });

  it('range les consignes par métier et nomme les choix en français', () => {
    expect(consignesDuMetier('scieur', consignesParDefaut()).map((c) => c.code)).toEqual(['C2', 'C3', 'C6']);
    expect(champAffiche({ nom: 'classe', sorte: 'choix', valeurs: ['30', '70'] }, BOIS).choix?.map((c) => c.libelle)).toEqual(['30 cm', '70 cm et plus']);
  });
});
