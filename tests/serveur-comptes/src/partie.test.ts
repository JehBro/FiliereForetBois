/**
 * Serveur de partie : le serveur fait autorité (D-0051) ; rattrapage exact, en plusieurs requêtes si
 * besoin (D-0119) ; sauvegarde en photos et journal des commandes (D-0138) ; le navigateur ne reçoit
 * que la vue de l'acteur, jamais l'état brut (D-0134 R1, R01-14, M01-7). Le noyau est un faux, minuscule.
 */
import { describe, expect, it } from 'vitest';
import { Partie } from './branchement';
import { commande, fauxNoyau, nouvellePartie, VERITE } from './fixtures';

const PHOTO = 30;

describe('rattrapage [D-0119]', () => {
  it('le serveur calcule chaque jour manqué jusqu\'à la date cible', () => {
    const noyau = fauxNoyau();
    const p = Partie.rattraper(nouvellePartie(), 100, 1_000, noyau, PHOTO);
    expect(p.jourCalcule).toBe(100);
    expect(noyau.appels).toBe(100);
  });

  it('un appel ne dépasse pas son budget : il s\'arrête entre deux jours', () => {
    const p = Partie.rattraper(nouvellePartie(), 100, 40, fauxNoyau(), PHOTO);
    expect(p.jourCalcule).toBe(40);
  });

  it('en plusieurs appels, le résultat est exactement celui d\'un seul bloc', () => {
    const noyau = fauxNoyau();
    const bloc = Partie.rattraper(nouvellePartie(), 100, 1_000, noyau, PHOTO);
    let tranches = nouvellePartie();
    while (tranches.jourCalcule < 100) tranches = Partie.rattraper(tranches, 100, 17, noyau, PHOTO);
    expect(noyau.empreinte(tranches.etat)).toBe(noyau.empreinte(bloc.etat));
  });

  it('déjà à la date cible (partie en pause), aucun calcul n\'est fait [D-0149]', () => {
    const noyau = fauxNoyau();
    const p = Partie.rattraper(nouvellePartie(), 100, 1_000, noyau, PHOTO);
    const avant = noyau.appels;
    Partie.rattraper(p, 100, 1_000, noyau, PHOTO);
    expect(noyau.appels).toBe(avant);
  });
});

describe('commandes et journal [D-0051, D-0138]', () => {
  it('une commande est inscrite au journal et appliquée le jour qu\'elle porte', () => {
    const noyau = fauxNoyau();
    let p = Partie.rattraper(nouvellePartie(), 10, 1_000, noyau, PHOTO);
    p = Partie.recevoirCommande(p, commande(1, 15));
    expect(p.journal.map((c) => c.id)).toContain(1);
    const avant = Partie.rattraper(p, 14, 1_000, noyau, PHOTO);
    expect(avant.etat.appliquees).not.toContain(1);
    const apres = Partie.rattraper(avant, 15, 1_000, noyau, PHOTO);
    expect(apres.etat.appliquees).toContain(1);
  });

  it('une commande change bien le monde : avec et sans elle, l\'état diffère', () => {
    const noyau = fauxNoyau();
    const sans = Partie.rattraper(nouvellePartie(), 20, 1_000, noyau, PHOTO);
    const avec = Partie.rattraper(Partie.recevoirCommande(nouvellePartie(), commande(1, 15)), 20, 1_000, noyau, PHOTO);
    expect(noyau.empreinte(avec.etat)).not.toBe(noyau.empreinte(sans.etat));
  });
});

describe('sauvegarde : photos et journal [D-0138]', () => {
  it('des photos sont prises régulièrement', () => {
    const p = Partie.rattraper(nouvellePartie(), 100, 1_000, fauxNoyau(), PHOTO);
    expect(p.photos.filter((ph) => ph.jour > 0).length).toBeGreaterThanOrEqual(3);
  });

  it('recharger = dernière photo + commandes rejouées : on retrouve exactement le même monde', () => {
    const noyau = fauxNoyau();
    let p = nouvellePartie();
    p = Partie.recevoirCommande(p, commande(1, 12));
    p = Partie.recevoirCommande(p, commande(2, 75, 333));
    p = Partie.recevoirCommande(p, commande(3, 95, 7));
    p = Partie.rattraper(p, 100, 1_000, noyau, PHOTO);
    const recharge = Partie.recharger(p, noyau);
    expect(recharge.jourCalcule).toBe(100);
    expect(noyau.empreinte(recharge.etat)).toBe(noyau.empreinte(p.etat));
  });

  it('recharger ne refait que les jours depuis la dernière photo', () => {
    const noyau = fauxNoyau();
    const p = Partie.rattraper(nouvellePartie(), 100, 1_000, noyau, PHOTO);
    const derniere = Math.max(...p.photos.map((ph) => ph.jour));
    const avant = noyau.appels;
    Partie.recharger(p, noyau);
    expect(noyau.appels - avant).toBe(100 - derniere);
  });
});

describe('le navigateur ne reçoit que la vue [D-0134 R1, R01-14]', () => {
  it('la réponse porte la vue de l\'acteur et le jour calculé', () => {
    const noyau = fauxNoyau();
    const p = Partie.rattraper(nouvellePartie(), 10, 1_000, noyau, PHOTO);
    const r = Partie.reponseAuNavigateur(p, 'joueur-1', noyau);
    expect(r).toEqual({ jour: 10, vue: noyau.vue('joueur-1', p.etat) });
  });

  it('rien de l\'état brut ne fuit : la vérité cachée n\'apparaît nulle part dans la réponse', () => {
    const noyau = fauxNoyau();
    const p = Partie.rattraper(nouvellePartie(), 10, 1_000, noyau, PHOTO);
    expect(JSON.stringify(Partie.reponseAuNavigateur(p, 'joueur-1', noyau))).not.toContain(VERITE);
  });
});
