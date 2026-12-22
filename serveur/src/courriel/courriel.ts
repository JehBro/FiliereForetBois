// Envoi des e-mails de connexion (D-0062).
//
// I-0011 : l'offre gratuite de Cloudflare n'envoie qu'aux adresses vérifiées du
// compte (S-0078) ; un service transactionnel tiers gratuit le peut. Brevo est le
// seul instruit et sourcé (300 envois par jour, S-0079) : c'est lui qui est branché.
// Le quota réel reste à vérifier avant ouverture (O7).

import type { CourrielAEnvoyer } from '../comptes/comptes';

export interface Expediteur {
  envoyer(courriel: CourrielAEnvoyer, lien: string): Promise<void>;
}

export interface ConfigurationBrevo {
  cleApi: string;
  adresseExpediteur: string;
  nomExpediteur: string;
}

const API_BREVO = 'https://api.brevo.com/v3/smtp/email';

export function expediteurBrevo(configuration: ConfigurationBrevo, envoyerRequete: typeof fetch = fetch): Expediteur {
  return {
    async envoyer(courriel, lien) {
      const reponse = await envoyerRequete(API_BREVO, {
        method: 'POST',
        headers: { 'api-key': configuration.cleApi, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { email: configuration.adresseExpediteur, name: configuration.nomExpediteur },
          to: [{ email: courriel.a }],
          subject: courriel.type === 'activation' ? 'Activer votre compte ForetBois' : 'Votre lien de connexion ForetBois',
          textContent: texteDuCourriel(courriel, lien),
        }),
      });
      if (!reponse.ok) throw new Error(`envoi de l'e-mail refusé par le service : statut ${reponse.status}`);
    },
  };
}

// Texte court et lisible par un enfant (D-0074).
function texteDuCourriel(courriel: CourrielAEnvoyer, lien: string): string {
  const intro =
    courriel.type === 'activation'
      ? 'Bienvenue dans ForetBois ! Cliquez sur ce lien pour activer votre compte :'
      : 'Cliquez sur ce lien pour vous connecter à ForetBois :';
  return `${intro}\n\n${lien}\n\nCe lien ne marche qu'une fois et pour peu de temps. Si vous n'avez rien demandé, ignorez ce message.`;
}
