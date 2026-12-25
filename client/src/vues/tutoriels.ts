// Les tutoriels courts (D-0252, SP-13 R13-02) : quelques étapes au premier usage d'un écran. On
// peut les passer, et les revoir depuis les réglages (D-0274 point 6).

export type EcranExplique = 'Carte' | 'Marché' | 'Scieries' | 'Exploitation' | 'Flotte' | 'Mes consignes' | 'Finances et scores' | 'Journal';

const ETAPES: Record<EcranExplique, string[]> = {
  Carte: [
    'Voici votre bassin. Glissez pour vous déplacer, tournez la molette pour vous rapprocher.',
    'Cliquez sur une parcelle ou sur une scierie : sa fiche s’ouvre avec ce que vous pouvez y faire.',
    'En haut, un bouton par écran. À gauche, la date, la vitesse du temps et votre argent.',
  ],
  Marché: [
    '« Prix » montre ce que valent le bois sur pied et les sciages, mois après mois.',
    '« Coupes à vendre » liste le bois que des propriétaires proposent. Certaines se négocient, d’autres passent en séance : vous écrivez alors une offre que personne d’autre ne voit.',
    '« Forêts à vendre » permet d’acheter le terrain et les arbres.',
  ],
  Scieries: [
    'Toutes les scieries du bassin sont ici, avec le prix demandé par leur propriétaire.',
    'Pour en acheter une, choisissez-la et faites une offre. La banque peut en prêter une partie.',
    'Votre scierie achète son bois seule, sauf si vous lui donnez une consigne d’achat.',
  ],
  Exploitation: [
    'Une équipe, ce sont des machines et des salariés. Elle coupe le bois et l’amène au bord de la route.',
    'Le recrutement prend du temps : l’équipe travaille quand tous ses salariés sont là.',
    'Sans équipe, des entreprises font le travail à votre place.',
  ],
  Flotte: [
    'Vos camions portent d’abord le bois de votre scierie, si vous en avez une.',
    'Vous pouvez aussi vendre leurs voyages : choisissez la part de leur temps que vous proposez aux autres.',
  ],
  'Mes consignes': [
    'Une consigne décide pour vous chaque jour, même quand vous n’êtes pas là.',
    'Certaines sont déjà réglées pour vous protéger. Vous pouvez les changer, puis revenir au réglage de départ.',
  ],
  'Finances et scores': [
    '« Trésorerie » : l’argent en caisse, ce qui est entré et sorti, et ce que vous devrez bientôt.',
    '« Emprunts » : ce que la banque accepte encore de vous prêter, et vos échéances.',
    'La valeur nette compte tout ce que vous possédez, moins ce que vous devez.',
  ],
  Journal: ['Tout ce qui vous est arrivé est noté ici, le plus récent en premier. Vous pouvez choisir ce que vous voulez relire.'],
};

export function etapesDuTutoriel(titre: string): string[] {
  return ETAPES[titre as EcranExplique] ?? [];
}

export const ecransExpliques = (): EcranExplique[] => Object.keys(ETAPES) as EcranExplique[];
