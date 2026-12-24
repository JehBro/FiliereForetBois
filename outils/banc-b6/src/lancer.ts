// Lance le banc :
//   npm run lancer -- <région> <hectares> <années> <nombre de graines> <catalogue-parametres.csv | aucun>
//
// Les parties se partagent entre les cœurs de la machine. Chaque partie finie est écrite
// aussitôt dans resultats/ : un lancement interrompu reprend où il en était.

import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { lireListe, lireNombre, lireTable, type Parametres } from '../../../noyau/src/parametres';
import type { BassinDeLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from '../../preparation-scenario/src/bassin-d-essai';
import { lireLeCatalogue, parametresNumeriques } from './catalogue';
import { JOUEURS } from './joueurs';
import { jouer } from './partie-de-banc';
import { rapport, type Seuils } from './rapport';
import { parametresDeLaPartie, partiesALancer, reperesDe, type PartieALancer, type PartieJouee } from './serie';
import type { ProfilDuBanc } from '../../../noyau/src/bancs/banc-b6';

const ARGUMENTS_DE_VITE_NODE = 2;
const [region, hectares, nombreDAnnees, nombreDeGraines, catalogue, rangDOuvrier] = process.argv.slice(ARGUMENTS_DE_VITE_NODE);
const [surfaceHa, annees] = [Number(hectares), Number(nombreDAnnees)];
if (!(surfaceHa > 0 && annees >= 1 && Number(nombreDeGraines) >= 1) || catalogue === undefined) {
  console.error('usage : npm run lancer -- <région> <hectares> <années> <nombre de graines> <catalogue-parametres.csv | aucun>');
  process.exit(2);
}
const dossier = fileURLToPath(new URL(`../resultats/${region}-${surfaceHa}ha-${annees}ans/`, import.meta.url));
const parametres = parametresComplets(PARAMETRES_DU_JEU);
const lireLignes = <T>(nom: string): T[] => (existsSync(dossier + nom) ? readFileSync(dossier + nom, 'utf8').split('\n').filter((l) => l !== '').map((l) => JSON.parse(l) as T) : []);
const FICHIERS = Array.from({ length: Math.max(1, availableParallelism() - 1) }, (_, k) => `parties-${k}.jsonl`);
const dejaJouees = () => FICHIERS.flatMap((f) => lireLignes<PartieJouee>(f));

if (rangDOuvrier === undefined) await diriger();
else travailler(Number(rangDOuvrier));

async function diriger(): Promise<void> {
  mkdirSync(dossier, { recursive: true });
  const bassin = bassinDEssai(PARAMETRES_DU_JEU, region, surfaceHa);
  writeFileSync(`${dossier}bassin.json`, JSON.stringify(bassin));
  const graines = Array.from({ length: Number(nombreDeGraines) }, (_, k) => k + 1);
  const { essayes, jamaisLus, nonScalaires } = triDesParametres(bassin);
  const faites = new Set(dejaJouees().map((p) => p.id));
  const parties = partiesALancer(graines, essayes, Object.keys(JOUEURS) as ProfilDuBanc[]).filter((p) => !faites.has(p.id));
  writeFileSync(`${dossier}a-jouer.json`, JSON.stringify(parties));
  console.log(`${parties.length} parties à jouer, ${faites.size} déjà faites`);
  await Promise.all(FICHIERS.map((_, k) => new Promise<void>((fini, rate) => {
    const ouvrier = spawn('npx', ['vite-node', fileURLToPath(import.meta.url), region, hectares, nombreDAnnees, nombreDeGraines, catalogue, String(k)], { stdio: 'inherit' });
    ouvrier.on('exit', (code) => (code === 0 ? fini() : rate(new Error(`l'ouvrier ${k} s'est arrêté (${code})`))));
  })));
  const seuils = { toleranceB2: lireNombre(parametres, 'tolerance_reperes_b2'), fourchetteDesPrixHa: lireListe(parametres, 'fourchette_prix_forets_ha') as [number, number], fermeturesDeScieries: lireListe(parametres, 'repere_fermetures_scieries_an') as [number, number], capaciteDeSciage: lireListe(parametres, 'repere_capacite_sciage_bassin') as [number, number], caParM3Scie: lireTable(parametres, 'repere_ca_par_m3_scie') as unknown as Seuils['caParM3Scie'] };
  const lancement = { region, surfaceHa, annees, graines, version: PARAMETRES_DU_JEU.version, jamaisLus, nonScalaires, seuils };
  writeFileSync(`${dossier}rapport.md`, rapport(lancement, dejaJouees()));
  console.log(`${dossier}rapport.md`);
}

// Un paramètre que la partie ne lit jamais ne peut rien changer : une partie de deux ans le
// dit, car la forêt fait son bilan au bout d'un an.
function triDesParametres(bassin: BassinDeLaPartie) {
  if (catalogue === 'aucun') return { essayes: [], jamaisLus: [], nonScalaires: [] };
  const lus = new Set<string>();
  const espionnes: Parametres = { ...parametres, valeurs: new Proxy(parametres.valeurs, { get: (valeurs, nom) => (lus.add(String(nom)), Reflect.get(valeurs, nom)) }) };
  jouer(bassin, { graine: 1, annees: 2, parametres: espionnes, joueur: null });
  return parametresNumeriques(lireLeCatalogue(readFileSync(catalogue, 'utf8')), parametres, lus);
}

function travailler(rang: number): void {
  const bassin = JSON.parse(readFileSync(`${dossier}bassin.json`, 'utf8')) as BassinDeLaPartie;
  const parties = (JSON.parse(readFileSync(`${dossier}a-jouer.json`, 'utf8')) as PartieALancer[]).filter((_, k) => k % FICHIERS.length === rang);
  for (const partie of parties) appendFileSync(dossier + FICHIERS[rang], `${JSON.stringify(jouerEtResumer(bassin, partie))}\n`);
}

function jouerEtResumer(bassin: BassinDeLaPartie, partie: PartieALancer): PartieJouee {
  const joueur = partie.profil === null ? null : JOUEURS[partie.profil]!;
  try {
    const { releves, alertes, prixDesForetsVenduesHa, fermetures, scieries } = jouer(bassin, { graine: partie.graine, annees, parametres: parametresDeLaPartie(parametres, partie), joueur });
    // Les relevés d'une partie en alerte sont gardés : de quoi chercher la cause.
    if (partie.variante === null || alertes.length > 0) writeFileSync(`${dossier}releves-${partie.id.replace(/[^\w.-]/g, '_')}.json`, JSON.stringify(releves));
    return { ...partie, reperes: reperesDe(releves), alertes, valeurNetteDuJoueur: releves[releves.length - 1].valeurNetteDuJoueur, echec: null, ...(partie.variante === null && joueur === null ? { prixDesForetsVenduesHa, fermetures, scieries } : {}) };
  } catch (erreur) {
    return { ...partie, reperes: {}, alertes: [], valeurNetteDuJoueur: 0, echec: erreur instanceof Error ? erreur.message : String(erreur) };
  }
}
