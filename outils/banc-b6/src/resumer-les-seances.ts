// D-0356 P2, D-0398 P2 : résume les séances relevées dans resultats/, partie par partie puis ensemble.

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resumerLesSeances, type SeanceRelevee } from './seances-relevees';

const dossier = fileURLToPath(new URL('../resultats/', import.meta.url));
const parties = readdirSync(dossier).filter((f) => /^seances-.*\.jsonl$/.test(f))
  .map((f) => ({ f, seances: readFileSync(dossier + f, 'utf8').split('\n').filter((l) => l !== '').map((l) => JSON.parse(l) as SeanceRelevee) }));
for (const { f, seances } of parties) {
  const { parEssence: _, ...resume } = resumerLesSeances(seances);
  console.log(f, JSON.stringify(resume));
}
console.log(JSON.stringify(resumerLesSeances(parties.flatMap((x) => x.seances)), null, 1));
