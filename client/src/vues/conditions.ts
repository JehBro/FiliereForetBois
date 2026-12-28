// Conditions d'utilisation et politique de confidentialité (U-0004, D-0074, D-0329 P1). Texte validé
// par le fondateur le 2026-12-25, repris mot pour mot. Les champs entre crochets restent à remplir
// par lui avant l'ouverture : on les montre tels quels.
//
// Tout changement de ce texte demande une nouvelle VERSION_DES_CONDITIONS au serveur : chaque joueur
// l'accepte alors de nouveau.

export interface Partie {
  // Les premiers mots, en gras ; vide pour un paragraphe ordinaire.
  titre: string;
  texte: string;
}

export const CHAPEAU_DES_CONDITIONS = 'Pour avoir un compte ForetBois, tu dois accepter ces règles. Elles sont courtes : lis-les jusqu’au bout.';

export const CONDITIONS: Partie[] = [
  { titre: '1. Ce qu’est ForetBois.', texte: 'ForetBois est un jeu gratuit sur la forêt et le bois. Tu y achètes des forêts, tu coupes du bois, tu le transportes et tu le scies. L’argent du jeu n’est pas du vrai argent : il ne s’achète pas et ne se revend pas.' },
  { titre: '2. Qui peut jouer.', texte: 'Tout le monde, à tout âge. Si tu es jeune, parles-en à un adulte de ta famille.' },
  { titre: '3. Ton compte.', texte: 'Pour créer un compte, il faut une adresse e-mail et un pseudonyme. Il n’y a pas de mot de passe : pour te connecter, tu reçois un lien par e-mail. Ce lien ne marche qu’une fois et seulement pendant 15 minutes. Ne le donne à personne.' },
  { titre: '4. Ton pseudonyme.', texte: 'Les autres joueurs peuvent le voir. Choisis-en un qui ne dit pas ton vrai nom et qui ne blesse personne. Un pseudonyme insultant peut être changé ou le compte fermé.' },
  { titre: '5. Jouer correctement.', texte: 'Il est interdit de tricher : utiliser un programme pour jouer à ta place, profiter d’une erreur du jeu, ou ouvrir plusieurs comptes pour t’aider toi-même. Il est interdit d’essayer de casser le jeu ou le site. Si tu trouves une erreur, signale-la.' },
  { titre: '6. Ce que le jeu peut faire.', texte: 'Le jeu est en construction. Il peut changer, avoir des erreurs, s’arrêter un moment ou effacer une partie à cause d’un problème. Il est fourni tel quel, sans garantie.' },
  { titre: '7. Fermer ton compte.', texte: 'Tu peux supprimer ton compte quand tu veux, toi-même, dans les réglages. Tu peux aussi télécharger tes données avant. Si tu ne respectes pas ces règles, ton compte peut être fermé.' },
  { titre: '8. Ce que tu apprends dans le jeu.', texte: 'Le jeu s’inspire de la vraie filière forêt-bois, mais c’est un jeu. Ne prends pas ses chiffres pour des conseils pour acheter une vraie forêt ou gérer une vraie entreprise.' },
  { titre: '9. Si ces règles changent.', texte: 'Nous te prévenons dans le jeu avant que les nouvelles règles s’appliquent. Si tu n’es pas d’accord, tu peux supprimer ton compte.' },
  { titre: '10. Droit applicable.', texte: 'Ces règles suivent le droit français.' },
];

export const CHAPEAU_DE_LA_CONFIDENTIALITE = 'ForetBois garde le moins possible d’informations sur toi : ton adresse e-mail et ton pseudonyme. Rien d’autre sur ta personne.';

export const RESPONSABLE: Partie = { titre: 'Qui s’occupe de tes données.', texte: '[NOM OU RAISON SOCIALE], [ADRESSE DE CONTACT]. C’est le « responsable du traitement ».' };

export const TITRE_DES_DONNEES = 'Ce que nous gardons, et pourquoi.';
export const COLONNES_DES_DONNEES = ['Donnée', 'Pourquoi', 'Combien de temps'];
export const DONNEES_GARDEES: string[][] = [
  ['Adresse e-mail', 'T’envoyer le lien de connexion et les messages du compte', 'Tant que ton compte existe'],
  ['Pseudonyme', 'Te montrer aux autres joueurs et dans les classements', 'Tant que ton compte existe'],
  ['Ta partie (forêts, scierie, argent du jeu)', 'Faire marcher le jeu', 'Tant que ton compte existe'],
  ['Journal technique (erreurs, déconnexions)', 'Réparer le jeu. Il est lié à la partie, jamais à ton e-mail', '6 mois'],
  ['Tes remarques envoyées depuis le jeu', 'Améliorer le jeu', '12 mois après leur traitement'],
  ['Mesures d’usage anonymes (écrans quittés, aide ouverte)', 'Voir ce qui est difficile dans le jeu. Elles ne disent pas qui tu es', 'Anonymes'],
];

export const CONFIDENTIALITE: Partie[] = [
  { titre: '', texte: 'Nous gardons ces données parce que tu as accepté les conditions d’utilisation : sans elles, le jeu ne peut pas marcher. Nous ne demandons pas ta date de naissance, ton nom ni ton adresse.' },
  { titre: 'Ce que nous ne faisons pas.', texte: 'Pas de publicité. Pas de revente de tes données. Pas de cookie qui te suit sur d’autres sites. Le site garde seulement dans ton navigateur ce qui le fait marcher, comme la taille du texte que tu as choisie.' },
  { titre: 'Qui d’autre les voit.', texte: 'Deux prestataires techniques, seulement pour faire marcher le jeu : l’hébergeur du site, [HÉBERGEUR], et le service qui envoie les e-mails, [SERVICE D’ENVOI]. Ils n’ont pas le droit de s’en servir pour autre chose.' },
  { titre: 'Tes droits.', texte: 'Tu peux voir tes données, les corriger, les télécharger, demander qu’on les efface ou t’opposer à leur usage. Tu peux supprimer ton compte et télécharger tes données toi-même, dans les réglages. Pour le reste, écris à [ADRESSE DE CONTACT]. Si tu n’es pas content de la réponse, tu peux te plaindre à la CNIL.' },
];
export const ADRESSE_DE_LA_CNIL = 'https://www.cnil.fr';
