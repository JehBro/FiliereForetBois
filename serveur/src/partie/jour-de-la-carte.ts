// D-0339 P6 : la carte du jour change à minuit, heure de Paris.

const MS_PAR_JOUR = 86_400_000;
const CALENDRIER_DE_PARIS = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });

// AAAA-MM-JJ, à Paris, de cet instant.
export function jourDeLaCarte(instantUtc: string): string {
  const parties = Object.fromEntries(CALENDRIER_DE_PARIS.formatToParts(new Date(instantUtc)).map(({ type, value }) => [type, value]));
  return `${parties.year}-${parties.month}-${parties.day}`;
}

// Le même jour, compté depuis 1970 : la partie ne garde que ce nombre.
export const rangDuJourDeLaCarte = (maintenantMs: number): number => Date.parse(jourDeLaCarte(new Date(maintenantMs).toISOString())) / MS_PAR_JOUR;
