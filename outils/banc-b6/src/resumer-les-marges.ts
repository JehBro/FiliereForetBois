// D-0390 : la marge de chaque prévision, d'après toutes les mesures de resultats/. À reporter dans
// parametres/parametres-mesures.json (`marge_prevision`).

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { margesMesurees, type PrevisionComparee } from './ecarts-des-previsions';

const dossier = fileURLToPath(new URL('../resultats/', import.meta.url));
const comparees = readdirSync(dossier).filter((f) => /^marges-.*\.jsonl$/.test(f))
  .flatMap((f) => readFileSync(dossier + f, 'utf8').split('\n').filter((l) => l !== '').map((l) => JSON.parse(l) as PrevisionComparee));
for (const quoi of ['ventes', 'transports'] as const) {
  const retenues = comparees.filter((c) => c.quoi === quoi);
  console.log(quoi, `${retenues.length} prévisions`, margesMesurees(retenues));
}
