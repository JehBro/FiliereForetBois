// Tests du développeur : le plan simple de gestion du joueur (U-0128).

import { describe, expect, it } from 'vitest';
import { avecLaCoupe, boutonDuDepot, lignesDuPlan, nomDeLAnnee, phraseDeLAvenant, phraseDeLObligation, phraseDuDelai, sansLaCoupe, type CoupeDuProgramme, type DepotDePlan, type VueDuPlan } from './plan-de-gestion';

const espaces = (texte: string) => texte.replace(/\s/g, ' ');
const le = (annee: number, mois = 1) => ({ annee, mois, jourDuMois: 1 });
const DEPOT: DepotDePlan = { coutCentimes: 110_000, mois: 6, annees: [{ annee: 3, debutLe: le(2) }, { annee: 4, debutLe: le(3) }], programme: [] };
const PLAN: VueDuPlan = { obligatoire: true, seuilHa: 20, surfaceHa: 30, dureeAnnees: 15, toleranceAnnees: 4, forets: [], enVigueur: null, enInstruction: null, nouveau: DEPOT, avenant: null };

describe('le plan de gestion', () => {
  it('dit s’il est obligatoire, ce qu’il coûte et ce qu’il permet', () => {
    expect(phraseDeLObligation(PLAN)).toContain('le plan est obligatoire');
    expect(phraseDeLObligation({ ...PLAN, obligatoire: false })).toContain('n’est obligatoire qu’à partir de');
    expect(espaces(boutonDuDepot(DEPOT, true))).toBe('Envoyer ce plan pour 1 100 €');
    expect(phraseDuDelai(DEPOT, PLAN, true)).toBe('Réponse en 6 mois. Le plan vaut ensuite 15 ans. Une coupe peut se faire jusqu’à 4 ans avant ou après l’année prévue.');
    expect(phraseDuDelai(DEPOT, PLAN, false)).not.toContain('15 ans');
    expect(espaces(phraseDeLAvenant({ coutCentimes: 50_000, mois: 6 }))).toContain('coûte 500 € et se fait dans 6 mois');
  });

  it('montre le plan en vigueur et la demande en cours', () => {
    expect(lignesDuPlan(PLAN)).toEqual([]);
    expect(lignesDuPlan({ ...PLAN, enVigueur: { agreeLe: le(1, 7), finLe: le(16, 7) }, enInstruction: { type: 'redessin', reponseLe: le(2, 3) } })).toEqual([
      ['Plan en vigueur', 'du 1er juillet, année 1 au 1er juillet, année 16'], ['Nouvelles limites de forêts envoyées', 'réponse le 1er mars, année 2'],
    ]);
  });

  it('les années se lisent dans le calendrier du joueur, et une coupe ne s’inscrit qu’une fois', () => {
    expect([nomDeLAnnee(DEPOT.annees, 4), nomDeLAnnee([{ annee: 4, debutLe: le(2029) }], 4)]).toEqual(['année 3', '2029']);
    const coupe: CoupeDuProgramme = { unite: 7, sorte: 'finale', annee: 4 };
    const programme = avecLaCoupe([coupe], { unite: 7, sorte: 'entretien', annee: 3 });
    expect(programme.map((c) => c.annee)).toEqual([3, 4]);
    expect(avecLaCoupe(programme, { ...coupe })).toBe(programme);
    expect(sansLaCoupe(programme, { ...coupe })).toHaveLength(1);
  });
});
