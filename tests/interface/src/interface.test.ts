/**
 * Lot T7 · Interface (couche C6). Tests INDICATIFS (D-0185) : ils guident, ils ne bloquent pas une version.
 * [CONTRAT PROPOSÉ] pour la forme ; le contenu vient des décisions citées sur chaque test.
 */
import { describe, expect, it } from 'vitest';
import { Interface } from './branchement';
import type { ParcelleVue, SeuilsZoom } from './contrat';

const seuils = (): SeuilsZoom => ({ bassinAuDelaDe: 5000, massifAuDelaDe: 800 });

function parcelle(id: string, modif: Partial<ParcelleVue> = {}): ParcelleVue {
  return {
    id,
    type: 'futaie_reguliere_resineuse',
    essences: { douglas: 300, epicea: 100 },
    volumeM3: 400,
    volumesParClasseDeDiametre: { '30': 150, '40': 250 },
    qualite: 'B',
    ageOuCapital: 45,
    station: 'limon acide frais',
    surfaceHa: 2,
    sectionCadastrale: 'AB',
    proprietaire: 'joueur',
    fonds: 'fonds de pente',
    desserte: 'route',
    servitudesEtProtections: [],
    documentDeGestion: 'PSG',
    certification: 'PEFC',
    assurance: 'incendie',
    obligations: ['PSG'],
    activitePrincipale: 'scierie du joueur',
    valeurCentimes: 2_000_000,
    ...modif,
  };
}

describe('Zoom continu à trois échelles [D-0195]', () => {
  it('de loin le bassin, au milieu le massif, de près l’unité de gestion', () => {
    expect(Interface.niveauDeZoom(8000, seuils())).toBe('bassin');
    expect(Interface.niveauDeZoom(2000, seuils())).toBe('massif');
    expect(Interface.niveauDeZoom(300, seuils())).toBe('unite_de_gestion');
  });

  it('les seuils sont un paramètre : les changer change le niveau à distance égale', () => {
    expect(Interface.niveauDeZoom(2000, { bassinAuDelaDe: 1500, massifAuDelaDe: 500 })).toBe('bassin');
  });

  it('le bassin montre massifs, grandes routes, villes, zones d’activité, usines et dépôts, sans arbres', () => {
    const calques = Interface.calquesVisibles('bassin');
    for (const c of ['massifs', 'grandes_routes', 'villes', 'zones_activite', 'usines', 'depots'] as const) expect(calques).toContain(c);
    expect(calques).not.toContain('arbres');
  });

  it('les flux de bois sont une option du bassin', () => {
    expect(Interface.calquesVisibles('bassin')).not.toContain('flux_de_bois');
    expect(Interface.calquesVisibles('bassin', { fluxDeBois: true })).toContain('flux_de_bois');
  });

  it('le massif montre propriétés, unités de gestion et séries, routes forestières, pistes, places de dépôt, zonage', () => {
    const calques = Interface.calquesVisibles('massif');
    for (const c of ['proprietes', 'unites_de_gestion', 'series', 'routes_forestieres', 'pistes', 'places_de_depot', 'zonage'] as const) {
      expect(calques).toContain(c);
    }
  });

  it('de près : les arbres en 3D, les chantiers, les ornières', () => {
    const calques = Interface.calquesVisibles('unite_de_gestion');
    for (const c of ['arbres', 'chantiers', 'ornieres'] as const) expect(calques).toContain(c);
  });

  it('aucun camion n’est animé, à aucune échelle [D-0036, U-0096]', () => {
    for (const n of ['bassin', 'massif', 'unite_de_gestion'] as const) {
      expect(Interface.calquesVisibles(n, { fluxDeBois: true })).not.toContain('camions_animes');
    }
  });
});

describe('Carte et panneaux contextuels [D-0123]', () => {
  it('un clic sur une parcelle ou une série ouvre le panneau de parcelle (V2)', () => {
    expect(Interface.panneauOuvertPar('parcelle')).toBe('panneau_parcelle_ou_serie');
    expect(Interface.panneauOuvertPar('serie')).toBe('panneau_parcelle_ou_serie');
  });

  it('un clic sur une scierie ou un dépôt ouvre son panneau', () => {
    expect(Interface.panneauOuvertPar('scierie')).toBe('panneau_scierie');
    expect(Interface.panneauOuvertPar('depot')).toBe('panneau_depot');
  });
});

describe('Panneau de parcelle [D-0169 N1, U-0097]', () => {
  it('présente les caractéristiques forestières de la dernière expertise (D-0302)', () => {
    const p = Interface.panneauParcelle(parcelle('p1'));
    expect(p.forestier).toEqual({
      type: 'futaie_reguliere_resineuse',
      essences: ['douglas', 'epicea'],
      volumeM3: 400,
      diametres: { '30': 150, '40': 250 },
      qualite: 'B',
      ageOuCapital: 45,
      station: 'limon acide frais',
    });
  });

  it('présente les caractéristiques foncières', () => {
    const p = Interface.panneauParcelle(parcelle('p1', { servitudesEtProtections: ['site classé'] }));
    expect(p.foncier).toEqual({
      surfaceHa: 2,
      sectionCadastrale: 'AB',
      proprietaire: 'joueur',
      fonds: 'fonds de pente',
      desserte: 'route',
      servitudesEtProtections: ['site classé'],
      documentDeGestion: 'PSG',
    });
  });

  it('montre la certification, l’assurance, les obligations en cours et l’activité principale servie', () => {
    const p = Interface.panneauParcelle(parcelle('p1', { obligations: ['PSG', 'reconstitution'] }));
    expect(p.certification).toBe('PEFC');
    expect(p.assurance).toBe('incendie');
    expect(p.obligations).toEqual(['PSG', 'reconstitution']);
    expect(p.activitePrincipale).toBe('scierie du joueur');
  });

  it('une forêt de protection est signalée hors marché [D-0083, U-0096]', () => {
    expect(Interface.panneauParcelle(parcelle('rtm', { horsMarche: true })).horsMarche).toBe(true);
    expect(Interface.panneauParcelle(parcelle('p1')).horsMarche).toBe(false);
  });
});

describe('Sélection de plusieurs parcelles : le panneau agrège [D-0169 N1]', () => {
  const deux = () => [
    parcelle('p1'),
    parcelle('p2', {
      surfaceHa: 3,
      volumeM3: 600,
      essences: { epicea: 600 },
      volumesParClasseDeDiametre: { '40': 200, '50': 400 },
      obligations: ['PSG', 'reconstitution'],
      valeurCentimes: 3_000_000,
    }),
  ];

  it('surface, volume et valeur s’additionnent', () => {
    const a = Interface.agregerParcelles(deux());
    expect(a.nombre).toBe(2);
    expect(a.surfaceHa).toBe(5);
    expect(a.volumeM3).toBe(1000);
    expect(a.valeurCentimes).toBe(5_000_000);
  });

  it('la répartition par essence est pondérée par le volume', () => {
    const a = Interface.agregerParcelles(deux());
    expect(a.partsParEssence.douglas).toBeCloseTo(0.3, 10);
    expect(a.partsParEssence.epicea).toBeCloseTo(0.7, 10);
  });

  it('les volumes par classe de diamètre s’additionnent classe par classe', () => {
    expect(Interface.agregerParcelles(deux()).volumesParClasseDeDiametre).toEqual({ '30': 150, '40': 450, '50': 400 });
  });

  it('les obligations sont listées une seule fois', () => {
    expect([...Interface.agregerParcelles(deux()).obligations].sort()).toEqual(['PSG', 'reconstitution']);
  });
});

describe('Décisions affichées avec leur coût et leur effet [U-0097]', () => {
  it('une décision sans coût ou sans effet attendu n’est pas proposée à la validation', () => {
    const affichees = Interface.decisionsAffichables([
      { nom: 'eclaircie', coutCentimes: 120_000, effetAttendu: '+ diamètre moyen' },
      { nom: 'elagage', coutCentimes: 80_000 },
      { nom: 'desserte', effetAttendu: 'débardage moins cher' },
    ]);
    expect(affichees.map((d) => d.nom)).toEqual(['eclaircie']);
  });
});

describe('Avertissement avant une action contestée : jamais de refus [D-0161, D-0169 N2]', () => {
  it('réglementation : la fenêtre donne le motif, la sanction et la fiche ; le joueur confirme ou renonce', () => {
    const f = Interface.fenetreDAvertissement({ motif: 'reglementation', regle: 'coupe sans autorisation', sanction: 'amende 20 000 €/ha', fiche: 'autorisation-de-coupe' });
    expect(f.motif).toContain('coupe sans autorisation');
    expect(f.sanction).toBe('amende 20 000 €/ha');
    expect(f.fiche).toBe('autorisation-de-coupe');
    expect([...f.choix].sort()).toEqual(['confirmer', 'renoncer']);
  });

  it('certification : même fenêtre, plus de refus (D-0169 corrige N2)', () => {
    const f = Interface.fenetreDAvertissement({ motif: 'certification', regle: 'coupe rase au-delà du plafond', sanction: 'audit : suspension du certificat', fiche: 'certification' });
    expect(f.choix).not.toContain('refuser');
    expect([...f.choix].sort()).toEqual(['confirmer', 'renoncer']);
  });
});

describe('Pilotage de la supply : paramètres réglables [D-0169 N5]', () => {
  // Copie adaptée (lot indicatif, D-0185) : D-0267 ajoute le négociant, le registre teste encore quatre onglets.
  it('un écran unique en onglets par rôle : scieur, transporteur, exploitant, forestier, négociant [D-0267]', () => {
    expect([...Interface.ongletsDuPilotage()].sort()).toEqual(['exploitant', 'forestier', 'negociant', 'scieur', 'transporteur']);
  });

  it('chaque paramètre réglable affiche sa valeur par défaut, même quand le joueur l’a changé', () => {
    const sansReglage = Interface.parametresDuPilotage('scieur', {});
    expect(sansReglage.length).toBeGreaterThan(0);
    for (const p of sansReglage) expect(p.valeur).toEqual(p.valeurParDefaut);

    const premier = sansReglage[0]!;
    const autre = typeof premier.valeurParDefaut === 'number' ? premier.valeurParDefaut + 1 : `${premier.valeurParDefaut}-change`;
    const regle = Interface.parametresDuPilotage('scieur', { [premier.nom]: autre }).find((p) => p.nom === premier.nom)!;
    expect(regle.valeur).toEqual(autre);
    expect(regle.valeurParDefaut).toEqual(premier.valeurParDefaut);
  });
});

describe('Vitesse et pause [D-0169 N6, D-0148, D-0149]', () => {
  it('un contrôle permanent du temps en partie solo et en scénario', () => {
    expect(Interface.controleDuTempsVisible('solo')).toBe(true);
    expect(Interface.controleDuTempsVisible('scenario')).toBe(true);
  });
});

describe('Accessibilité de base : rien par la seule couleur [D-0169 N7, U-0096]', () => {
  it('chaque classe de qualité a un libellé, distinct des autres', () => {
    const libelles = ['A', 'B', 'C', 'D'].map((c) => Interface.indicationDeClasseDeQualite(c).libelle);
    for (const l of libelles) expect(l.trim().length).toBeGreaterThan(0);
    expect(new Set(libelles).size).toBe(4);
  });

  // Copie adaptée (lot indicatif, D-0185) : les niveaux sont ceux de D-0253, pas « attention » et « danger ».
  it('chaque niveau d’alerte a un libellé, pas seulement une couleur', () => {
    for (const n of ['information', 'a_surveiller', 'urgent']) expect(Interface.indicationDAlerte(n).libelle.trim().length).toBeGreaterThan(0);
  });

  it('la taille du texte est réglable : au moins deux tailles', () => {
    expect(new Set(Interface.taillesDeTexte()).size).toBeGreaterThanOrEqual(2);
  });
});

describe('Journal et écran de retour [V9, V10, D-0119, U-0055]', () => {
  const journal = () => [
    { date: '2027-01-03', type: 'vente', texte: 'lot vendu' },
    { date: '2027-01-10', type: 'alea', texte: 'tempête' },
    { date: '2027-02-01', type: 'vente', texte: 'lot invendu' },
  ];

  it('le journal se filtre par type et par date', () => {
    expect(Interface.filtrerJournal(journal(), { types: ['vente'] }).map((e) => e.texte)).toEqual(['lot vendu', 'lot invendu']);
    expect(Interface.filtrerJournal(journal(), { depuis: '2027-01-05' }).map((e) => e.texte)).toEqual(['tempête', 'lot invendu']);
  });

  it('au retour : le rattrapage en cours d’abord, avec sa progression', () => {
    expect(Interface.ecranDeRetour({ joursFaits: 10, joursTotal: 40 }, journal())).toEqual({ ecran: 'rattrapage', joursFaits: 10, joursTotal: 40 });
  });

  it('puis le résumé de l’absence, une fois le rattrapage fini', () => {
    const e = Interface.ecranDeRetour({ joursFaits: 40, joursTotal: 40 }, journal());
    expect(e.ecran).toBe('resume_de_l_absence');
    if (e.ecran === 'resume_de_l_absence') expect(e.evenements).toHaveLength(3);
  });
});

describe('Cadre permanent de l’écran [D-0253]', () => {
  it('bandeau : date et saison, trésorerie, valeur nette, nombre d’alertes', () => {
    expect([...Interface.elementsDuBandeau()].sort()).toEqual(['alertes', 'date_et_saison', 'tresorerie', 'valeur_nette']);
  });

  it('barre d’accès : consignes, marché, finances et scores, journal, encyclopédie, cartes, compte', () => {
    expect(Interface.ecransDeLaBarre()).toHaveLength(7);
  });

  it('alertes : urgent au bandeau et en pastille, à surveiller en pastille, information au journal seulement', () => {
    expect([...Interface.affichageDUneAlerte('urgent')].sort()).toEqual(['bandeau', 'pastille']);
    expect(Interface.affichageDUneAlerte('a_surveiller')).toEqual(['pastille']);
    expect(Interface.affichageDUneAlerte('information')).toEqual(['journal']);
  });

  it('le résumé de l’absence tient en 5 lignes au plus', () => {
    const beaucoup = Array.from({ length: 30 }, (_, i) => ({ date: `2027-01-${String(i + 1).padStart(2, '0')}`, type: 'vente', texte: `lot ${i}` }));
    expect(Interface.resumeDeLAbsence(beaucoup).length).toBeLessThanOrEqual(5);
  });

  it('le gain de carte vient après le résumé, jamais avant', () => {
    const ordre = Interface.ordreALArrivee();
    expect(ordre.indexOf('gain_de_carte')).toBeGreaterThan(ordre.indexOf('resume'));
    expect(ordre[0]).toBe('retour');
  });
});

describe('Visite type [D-0254]', () => {
  it('la liste « À décider » est triée par date limite', () => {
    const l = Interface.listeADecider([
      { objet: 'contrat', dateLimite: '2027-03-01' },
      { objet: 'offre', dateLimite: '2027-01-15' },
      { objet: 'emprunt', dateLimite: '2027-02-01' },
    ]);
    expect(l.map((c) => c.objet)).toEqual(['offre', 'emprunt', 'contrat']);
  });

  it('le repère pulse lentement, jamais plus de 3 fois par seconde, et reste fixe si l’animation est coupée', () => {
    const p = Interface.pulsationsParSecondeDuRepere(false);
    expect(p).toBeGreaterThan(0);
    expect(p).toBeLessThanOrEqual(3);
    expect(Interface.pulsationsParSecondeDuRepere(true)).toBe(0);
  });

  it('aucun e-mail de jeu en janvier : seulement les liens de connexion', () => {
    expect(Interface.emailsEnvoyes()).toEqual(['lien_de_connexion']);
  });
});

describe('Entrées par rôle et objectifs [D-0260, D-0261]', () => {
  it('cinq rôles, transporteur compris', () => {
    expect([...Interface.rolesDEntree()].sort()).toEqual(['exploitant', 'negociant', 'proprietaire', 'scieur', 'transporteur']);
  });

  it('quatre objectifs par rôle, dans l’ordre, qui ne rapportent pas d’argent', () => {
    for (const r of Interface.rolesDEntree()) {
      const o = Interface.objectifsDuRole(r);
      expect(o).toHaveLength(4);
      for (const x of o) expect(x.recompenseCentimes).toBe(0);
    }
  });

  it('le transporteur commence par acheter un camion et finit par en acheter un deuxième', () => {
    const o = Interface.objectifsDuRole('transporteur').map((x) => x.id);
    expect(o[0]).toMatch(/camion/);
    expect(o[3]).toMatch(/deuxieme_camion/);
  });
});

describe('Inventaire des écrans [D-0262]', () => {
  it('V1 à V20 : premier lancement, objectifs, exploitation, flotte, réglages ajoutés', () => {
    const e = Interface.ecrans();
    for (let i = 1; i <= 20; i++) expect(e).toContain(`V${i}`);
  });
});

describe('Contraste WCAG 2.2 AA [D-0275]', () => {
  it('noir sur blanc : 21:1', () => {
    expect(Interface.rapportDeContraste('#000000', '#FFFFFF')).toBeCloseTo(21, 2);
  });

  it('texte : 4,5:1 au moins ; grand texte et composants : 3:1', () => {
    // #767676 sur blanc ≈ 4,54 ; #777777 ≈ 4,48 ; #949494 ≈ 3,03
    expect(Interface.contrasteSuffisant('#767676', '#FFFFFF', false)).toBe(true);
    expect(Interface.contrasteSuffisant('#777777', '#FFFFFF', false)).toBe(false);
    expect(Interface.contrasteSuffisant('#777777', '#FFFFFF', true)).toBe(true);
    expect(Interface.contrasteSuffisant('#949494', '#FFFFFF', true)).toBe(true);
  });

  it('alertes : urgent vermillon, à surveiller orange, information bleu, toujours avec une icône (Okabe-Ito)', () => {
    expect(Interface.indicationDAlerte('urgent').couleur.toUpperCase()).toBe('#D55E00');
    expect(Interface.indicationDAlerte('a_surveiller').couleur.toUpperCase()).toBe('#E69F00');
    expect(['#0072B2', '#56B4E9']).toContain(Interface.indicationDAlerte('information').couleur.toUpperCase());
    for (const n of ['urgent', 'a_surveiller', 'information']) expect(Interface.indicationDAlerte(n).icone ?? '').not.toBe('');
  });
});

describe('Journal du joueur [D-0269]', () => {
  it('détail sur les 10 dernières années de jeu, puis un bilan par année', () => {
    const ev = [2010, 2015, 2016, 2017, 2026].map((a) => ({ date: `${a}-06-01`, type: 'vente', texte: `vente ${a}` }));
    const j = Interface.journalConserve(ev, 2026, 10);
    expect(j.details.map((e) => e.texte)).toEqual(['vente 2017', 'vente 2026']);
    expect(j.bilansParAnnee).toEqual([2010, 2015, 2016]);
  });
});

describe('États visuels de la carte [D-0276]', () => {
  it('six stades : semis, fourré, perchis, jeune futaie, futaie adulte, gros bois', () => {
    expect(Interface.stadesVisibles()).toHaveLength(6);
  });

  it('un arbre affiché pour un nombre fixe de tiges, avec un plafond par parcelle', () => {
    expect(Interface.arbresAffiches(1000, 50, 100)).toBe(20);
    expect(Interface.arbresAffiches(100_000, 50, 100)).toBe(100);
  });
});

describe('Premier lancement : métier puis région [D-0286]', () => {
  it('par rôle : la région se choisit après le métier', () => {
    const e = Interface.etapesDuPremierLancement('role');
    expect(e).toContain('metier');
    expect(e).toContain('region');
    expect(e.indexOf('region')).toBeGreaterThan(e.indexOf('metier'));
  });

  it('le tutoriel se joue dans une région imposée : pas de choix de région', () => {
    expect(Interface.etapesDuPremierLancement('tutoriel')).not.toContain('region');
  });
});
