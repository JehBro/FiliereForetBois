// Copie dans le dépôt public le fichier de paramètres du registre, sans les entrées
// tirées de témoignages d'usage interne (choix du fondateur du 2026-12-23). Celles-ci
// restent privées : le serveur les reçoit au déploiement (PARAMETRES_PRIVES).
//
// Y ajoute parametres/complements.json : les valeurs sourcées qu'une décision cite et que le fichier du
// registre ne porte pas encore (R-39). Une valeur arrivée au registre doit quitter les compléments.
//
// Usage : node ci/extraire-parametres-publics.mjs <fichier du registre> <dossier de sortie>
// Écrit parametres-foretbois.json (public) et parametres-prives.json (à ne jamais versionner).

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Sources d'usage interne au projet (témoignages) : à revoir à chaque nouvelle version du fichier.
const SOURCES_PRIVEES = ['S-0001', 'S-0023', 'S-0024', 'S-0150', 'S-0393'];

const [entree, sortie] = process.argv.slice(2);
if (!entree || !sortie) {
  console.error('usage : node ci/extraire-parametres-publics.mjs <fichier du registre> <dossier de sortie>');
  process.exit(2);
}
const fichier = JSON.parse(readFileSync(entree, 'utf8'));
// Un témoignage peut n'être cité que dans l'unité, ou pour une seule valeur d'une table.
const estPrivee = (e) => SOURCES_PRIVEES.some((s) => JSON.stringify(e).includes(s));
const { entrees: complements } = JSON.parse(readFileSync(new URL('../parametres/complements.json', import.meta.url), 'utf8'));
const enDouble = complements.filter((c) => fichier.entrees.some((e) => e.nom === c.nom)).map((c) => c.nom);
if (enDouble.length > 0) {
  console.error(`à retirer de parametres/complements.json, le registre les porte maintenant : ${enDouble.join(', ')}`);
  process.exit(1);
}
const publique = { version: fichier.version, entrees: [...fichier.entrees.filter((e) => !estPrivee(e)), ...complements] };
const privee = { version: fichier.version, entrees: fichier.entrees.filter(estPrivee) };
writeFileSync(join(sortie, 'parametres-foretbois.json'), JSON.stringify(publique, null, 1) + '\n');
writeFileSync(join(sortie, 'parametres-prives.json'), JSON.stringify(privee, null, 1) + '\n');
console.log(`${publique.entrees.length} entrées publiques, ${privee.entrees.length} privées : ${privee.entrees.map((e) => e.nom).join(', ')}`);
