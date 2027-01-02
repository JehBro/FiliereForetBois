import { describe, expect, it } from 'vitest';
import { choixDeVente, demandeDeCoupe, ligneDuCalendrier, lignesDesMois, phraseDeLaFile, venteChoisie, type Calendrier, type CoupeAuCalendrier } from './calendrier-de-coupes';
import type { Previsions } from './previsions';

const espaces = (texte: string) => texte.replace(/\s/g, ' ');
const le = (mois: number) => ({ annee: 2, mois, jourDuMois: 1 });
const COUPE: CoupeAuCalendrier = { unite: 11, sorte: 'finale', eclaircie: null, mois: { numero: 425, le: le(3) }, vente: { enSeance: true, prixMinimumCentimes: 2_500_000 }, auPlan: true, volumeM3: 310 };
const CALENDRIER: Calendrier = { parMois: [{ enFileM3: 800, aLivrerM3: 0, aRecevoirM3: 0 }, { enFileM3: 0, aLivrerM3: 40, aRecevoirM3: 25 }], attenteMois: 3.4, coupes: [COUPE], proposees: [], forets: [], scieries: [0], moisPossibles: [], automatique: { actif: false, unite: null } };
const bois = { secteur: 'nord_est', essence: 'epicea', auCatalogue: true, aScierM3: 800, industrieM3: 200, parClasseM3: {} };

describe('le calendrier de coupes (U-0150)', () => {
  it('chaque mois met ses coupes face à la file, aux contrats et aux ventes', () => {
    const previsions = { calendrier: CALENDRIER, ventes: { mois: [le(2), le(3)], bois: [{ ...bois, mois: 1 }] } } as unknown as Previsions;
    const [fevrier, mars] = lignesDesMois(previsions).map((l) => l.map(espaces));
    expect(fevrier).toEqual(['Février, année 2', '', '800 m³', '', '', '']);
    expect(mars.slice(1, 5)).toEqual(['Parcelle 12', '', '40 m³', '25 m³']);
    expect(mars[5]).toContain('1 000');
  });

  it('une coupe dit son mois, sa vente et sa démarche', () => {
    expect(ligneDuCalendrier(COUPE).map(espaces)).toEqual(['Parcelle 12', expect.any(String), 'Mars, année 2', 'En séance, 25 000 € au minimum', 'Au plan de gestion', '310 m³']);
    expect(ligneDuCalendrier({ ...COUPE, auPlan: false, volumeM3: null, vente: { scierie: 0 } }).slice(3)).toEqual(['Pour la scierie 1', expect.stringContaining('autorisation'), 'Inconnu sans expertise']);
    expect(ligneDuCalendrier({ ...COUPE, sorte: 'entretien', eclaircie: { mode: 'par_le_haut', taux: 0.2 } }).map(espaces)[1]).toBe('Éclaircie par le haut, 20 %');
    expect(phraseDeLaFile(CALENDRIER)).toContain('environ 3 mois');
  });

  it('la demande suit la vente choisie ; un prix illisible se refuse', () => {
    expect(demandeDeCoupe(11, 'finale', 425, 'gre', '12 000')).toEqual({ type: 'programmer_une_coupe', unite: 11, mois: 425, demande: { type: 'vendre_une_coupe', unite: 11, coupe: 'finale', enSeance: false, prixMinimum: 1_200_000 } });
    expect(demandeDeCoupe(11, 'entretien', 425, '0', '')).toMatchObject({ demande: { type: 'livrer_une_coupe', scierie: 0 } });
    expect(demandeDeCoupe(11, 'entretien', 425, 'seance', '9 000', { eclaircie: { mode: 'par_le_haut', taux: 0.2 } })).toMatchObject({ demande: { eclaircie: { mode: 'par_le_haut', taux: 0.2 } } });
    expect(demandeDeCoupe(11, 'finale', 425, 'seance', '')).toBeNull();
    // Chez un autre, le bois ne va pas à sa scierie.
    expect(choixDeVente([0], false, true).map(([v]) => v)).toEqual(['seance', 'gre']);
    expect(choixDeVente([0], true, false).map(([v]) => v)).toEqual(['gre', '0']);
    expect(venteChoisie({ scierie: 0 })).toBe('0');
  });
});
