/**
 * Ordre fixe d'une journée de jeu (D-0215 J1, ARCHITECTURE §5.3).
 *
 * 1. pas annuel, mensuel, hebdomadaire ; 2. aléas ; 3. commandes du joueur ;
 * 4. bots ; 5. réglementation ; 6. marché ; 7. contrats ; 8. exploitation ;
 * 9. transport et stocks ; 10. scierie ; 11. économie ; 12. journal.
 * L'ordre est fixe pour le déterminisme : il ne dépend pas de l'ordre dans
 * lequel les modules sont branchés.
 */
import { describe, expect, it } from 'vitest';
import { Ordonnanceur } from './branchement';
import type { CommandeDatee, EtapeDuJour, ModuleDuNoyau, Rythme } from './contrat';
import { ORDRE_DES_ETAPES } from './contrat';
import { GRAINE_DE_TEST, parametresDeTest } from './fixtures';

const parametres = parametresDeTest();

/** Témoin qui laisse une trace à chaque passage. */
function temoin(nom: string, rythme: Rythme, etape?: EtapeDuJour): ModuleDuNoyau {
  return {
    nom,
    rythme,
    etape,
    etatInitial: () => ({}),
    agir(etat, contexte) {
      contexte.emettre({ type: 'passage', module: nom });
      return etat;
    },
    appliquerCommande(etat, commande, contexte) {
      contexte.emettre({ type: 'commande_appliquee', commande: commande.id });
      return etat;
    },
  };
}

const commande = (id: number, jourDeJeu: number): CommandeDatee => ({ id, jourDeJeu, type: 'vider', module: 'cible' });

/** Trace du jour 0 (un 1er janvier) : noms des modules et commandes, dans l'ordre. */
function traceDuPremierJour(modules: ModuleDuNoyau[], commandes: CommandeDatee[] = []): string[] {
  const etat = Ordonnanceur.etatInitial(modules, GRAINE_DE_TEST, 0);
  const { evenements } = Ordonnanceur.avancer(modules, etat, commandes, 1, parametres);
  return evenements
    .filter((e) => e.jourDeJeu === 0)
    .map((e) => (e.type === 'passage' ? String(e.module) : e.type));
}

describe('Ordre d’une journée (D-0215 J1)', () => {
  it('les neuf étapes journalières passent dans l’ordre fixe, quel que soit l’ordre de branchement', () => {
    const journaliers = ORDRE_DES_ETAPES.map((etape) => temoin(etape, 'jour', etape));
    const melanges = [...journaliers].reverse();
    expect(traceDuPremierJour(melanges)).toEqual(ORDRE_DES_ETAPES);
  });

  it('les aléas passent après les pas périodiques et avant les commandes du joueur', () => {
    const modules = [temoin('cible', 'jour', 'marche'), temoin('aleas', 'alea'), temoin('croissance', 'mois'), temoin('climat', 'annee')];
    expect(traceDuPremierJour(modules, [commande(1, 0)])).toEqual(['climat', 'croissance', 'aleas', 'commande_appliquee', 'cible']);
  });

  it('les bots décident après les commandes du joueur, et le marché après les bots', () => {
    const modules = [temoin('marche', 'jour', 'marche'), temoin('bots', 'jour', 'bots'), temoin('cible', 'jour', 'journal')];
    const trace = traceDuPremierJour(modules, [commande(1, 0)]);
    expect(trace.indexOf('commande_appliquee')).toBeLessThan(trace.indexOf('bots'));
    expect(trace.indexOf('bots')).toBeLessThan(trace.indexOf('marche'));
  });

  it('le pas hebdomadaire passe à l’étape 1, après le mensuel et avant les aléas', () => {
    const modules = [temoin('aleas', 'alea'), temoin('plans', 'semaine'), temoin('croissance', 'mois')];
    expect(traceDuPremierJour(modules)).toEqual(['croissance', 'plans', 'aleas']);
  });

  it('un module hebdomadaire est appelé chaque jour : c’est lui qui sert les acteurs dont c’est le jour du plan (D-0215 J3)', () => {
    const modules = [temoin('plans', 'semaine')];
    const etat = Ordonnanceur.etatInitial(modules, GRAINE_DE_TEST, 0);
    const { evenements } = Ordonnanceur.avancer(modules, etat, [], 14, parametres);
    expect(evenements.filter((e) => e.module === 'plans').map((e) => e.jourDeJeu)).toEqual([...Array(14).keys()]);
  });

  it('un jour ordinaire (pas un premier du mois) : aléas, commandes, puis les étapes', () => {
    const modules = [temoin('transport_et_stocks', 'jour', 'transport_et_stocks'), temoin('cible', 'jour', 'bots'), temoin('aleas', 'alea'), temoin('croissance', 'mois')];
    const etat = Ordonnanceur.etatInitial(modules, GRAINE_DE_TEST, 0);
    const { evenements } = Ordonnanceur.avancer(modules, etat, [commande(1, 10)], 11, parametres);
    const trace = evenements.filter((e) => e.jourDeJeu === 10).map((e) => (e.type === 'passage' ? String(e.module) : e.type));
    expect(trace).toEqual(['aleas', 'commande_appliquee', 'cible', 'transport_et_stocks']);
  });
});
