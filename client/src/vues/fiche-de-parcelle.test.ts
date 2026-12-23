// Tests du développeur : ce que dit la fiche d'une parcelle (V2, D-0265).

import { describe, expect, it } from 'vitest';
import { additionner, chiffreEnGrand, enPourCent, historique, montantEstime, volumeEstime, volumes, type VueDeParcelle } from './fiche-de-parcelle';

const PARCELLE: VueDeParcelle = {
  unite: 1, marge: 0.1, type: '4', traitement: 'regulier', ageAns: 42, volumeM3: 1234, volumeM3Ha: 246.8,
  essences: [{ essence: 'douglas', part: 1 }], classesDeDiametre: ['10', '20'], volumesParClasseM3: [234, 1000],
  qualites: { Q1: 0.1, Q2: 0.4, Q3: 0.4, rebut: 0.1 }, projection: [{ dansAns: 0, volumeM3Ha: 246.8 }],
  valeurDuBoisCentimes: 5_678_900, surfaceHa: 5, publique: false, desserte: 'piste', debardage: 'tracteur',
  documentDeGestion: 'aucun', enVente: null, chantier: null, ventes: [],
};
const espacesSimples = (texte: string) => texte.replace(/\s/g, ' ');

describe('la fiche d\'une parcelle', () => {
  it('une estimation s\'écrit avec deux chiffres significatifs', () => {
    expect([0.4, 7.2, 1234, 98_765].map((v) => espacesSimples(volumeEstime(v)))).toEqual(['moins de 1 m³', '7 m³', '1 200 m³', '99 000 m³']);
    expect(espacesSimples(montantEstime(5_678_900))).toBe('57 000 €');
    expect([0, 0.004, 0.35].map(enPourCent).map(espacesSimples)).toEqual(['0 %', 'moins de 1 %', '35 %']);
  });

  it('l\'âge vient en grand ; sans âge, le bois par hectare le remplace et n\'est pas répété', () => {
    expect(chiffreEnGrand(PARCELLE)[1]).toBe('42 ans');
    const irregulier: VueDeParcelle = { ...PARCELLE, traitement: 'irregulier', ageAns: null };
    expect(chiffreEnGrand(irregulier)[1]).toBe('250 m³');
    expect(volumes(irregulier).map(([intitule]) => intitule)).not.toContain('Par hectare');
  });

  it('l\'historique va du présent au plus ancien', () => {
    const date = (mois: number) => ({ annee: 1, mois, jourDuMois: 3 });
    const lignes = historique({ ...PARCELLE, chantier: { resteM3: 120 }, ventes: [date(2), date(6)] });
    expect(lignes.map((l) => /à sortir|février|juin/.exec(l)?.[0])).toEqual(['à sortir', 'juin', 'février']);
  });

  it('plusieurs parcelles s\'additionnent, et les essences se pèsent au volume (D-0169)', () => {
    const pins: VueDeParcelle = { ...PARCELLE, volumeM3: 3702, volumesParClasseM3: [702, 3000], essences: [{ essence: 'pin_maritime', part: 1 }] };
    const total = additionner([PARCELLE, pins]);
    expect(total).toMatchObject({ volumeM3: 4936, valeurCentimes: 11_357_800, volumesParClasseM3: [936, 4000] });
    expect(total.essences).toEqual([{ essence: 'pin_maritime', part: 0.75 }, { essence: 'douglas', part: 0.25 }]);
  });
});
