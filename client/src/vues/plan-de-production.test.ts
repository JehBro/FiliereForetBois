import { describe, expect, it } from 'vitest';
import { lignesASaisir, lignesDesCommandes, lignesRealisees, lireLesLignes, phraseDuTotal, tientDansLaSemaine, type Plan, type Semaine } from './plan-de-production';

const espacesSimples = (texte: string) => texte.replace(/[\u00a0\u202f]/g, ' ');
const date = (mois: number, jourDuMois = 3) => ({ annee: 1, mois, jourDuMois });
const DOUGLAS = { essence: 'douglas', classe: '40', famille: 'construction' } as const;
const GROS = { ...DOUGLAS, classe: null } as const;
const ABSENT = { ...DOUGLAS, classe: '60' } as const;

const SEMAINE: Semaine = { du: date(5, 7), lundi: 133, capaciteM3: 149.4, lignes: null, proposition: [{ ...DOUGLAS, volumeM3: 80.7 }] };
const PLAN: Plan = {
  niveau: 'assiste',
  bois: [{ ...DOUGLAS, auParcM3: 90, enRouteM3: 0 }, { ...GROS, auParcM3: 0, enRouteM3: 25 }],
  commandes: [{ essence: 'douglas', famille: 'construction', boisM3: 60, echeanceLe: date(6, 1) }],
  semaines: [SEMAINE],
  realise: [{ du: date(4, 30), lignes: [{ ...DOUGLAS, volumeM3: 100, scieM3: 96 }] }],
};
const saisies = (plan: Plan, semaine: Semaine) => lignesASaisir(plan, semaine).map((l) => l.saisie);

describe('le plan de production (U-0141)', () => {
  it('en assisté, la proposition est déjà inscrite ; à la main, les champs sont vides', () => {
    expect(saisies(PLAN, SEMAINE)).toEqual(['80', '']);
    expect(saisies({ ...PLAN, niveau: 'manuel' }, SEMAINE)).toEqual(['', '']);
    expect(lignesASaisir(PLAN, SEMAINE)[1].texte.map(espacesSimples).slice(1)).toEqual(['inconnu', '0 m³', '25 m³']);
  });

  it('une semaine fixée garde ce que le joueur a voulu, même sans ce bois', () => {
    expect(saisies(PLAN, { ...SEMAINE, lignes: [{ ...ABSENT, volumeM3: 12 }] })).toEqual(['', '', '12']);
  });

  it('un champ vide ne se scie pas ; un texte ou un nombre négatif se refuse', () => {
    const lire = (...valeurs: string[]) => lireLesLignes(valeurs.map((saisie) => ({ sorte: DOUGLAS, saisie })));
    expect(lire('', '0', '1 200')).toEqual([{ ...DOUGLAS, volumeM3: 1200 }]);
    expect(lire('douze')).toBeNull();
    expect(lire('-3')).toBeNull();
  });

  it('le total se compare à ce que la ligne peut scier', () => {
    const de = (volumeM3: number) => [{ ...DOUGLAS, volumeM3 }];
    expect(tientDansLaSemaine(de(150), SEMAINE)).toBe(true);
    expect(tientDansLaSemaine(de(151), SEMAINE)).toBe(false);
    expect(espacesSimples(phraseDuTotal(de(151), SEMAINE))).toBe('151 m³ à scier, sur 150 m³ que la ligne peut scier cette semaine-là : c’est trop.');
  });

  it('les commandes et le réalisé se lisent par produit', () => {
    expect(lignesDesCommandes(PLAN)[0].map(espacesSimples).slice(0, 2)).toEqual(['Douglas, construction', '60 m³']);
    expect(lignesRealisees(PLAN.realise[0])[0].map(espacesSimples)).toEqual(['Douglas, construction', '40 cm', '100 m³', '96 m³']);
  });
});
