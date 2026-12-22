// Envoi des e-mails du compte (D-0062).
//
// I-0011 : l'offre gratuite de Cloudflare n'envoie qu'aux adresses vérifiées du
// compte (S-0078) ; un service transactionnel tiers gratuit le peut. Brevo est le
// seul instruit et sourcé (300 envois par jour, S-0079) : c'est lui qui est branché.
// Le quota réel reste à vérifier avant ouverture (O7).

import type { Envoi, Motif } from '../comptes/comptes';

export interface Expediteur {
  envoyer(envoi: Envoi, lien: string | null): Promise<void>;
}

export interface ConfigurationBrevo {
  cleApi: string;
  adresseExpediteur: string;
  nomExpediteur: string;
}

const API_BREVO = 'https://api.brevo.com/v3/smtp/email';

// Textes courts et lisibles par un enfant (D-0074).
const TEXTES: Record<Motif, { sujet: string; intro: string }> = {
  activation: { sujet: 'Activer votre compte ForetBois', intro: 'Bienvenue dans ForetBois ! Cliquez sur ce lien pour activer votre compte :' },
  connexion: { sujet: 'Votre lien de connexion ForetBois', intro: 'Cliquez sur ce lien pour vous connecter à ForetBois :' },
  confirmation_adresse: { sujet: 'Confirmer votre nouvelle adresse', intro: 'Cliquez sur ce lien pour confirmer votre nouvelle adresse ForetBois :' },
  avis_changement_adresse: {
    sujet: 'Changement d\'adresse demandé',
    intro: 'Quelqu\'un a demandé à changer l\'adresse de votre compte ForetBois. Si ce n\'est pas vous, ne confirmez rien et écrivez-nous.',
  },
};

export function expediteurBrevo(configuration: ConfigurationBrevo, envoyerRequete: typeof fetch = fetch): Expediteur {
  return {
    async envoyer(envoi, lien) {
      const reponse = await envoyerRequete(API_BREVO, {
        method: 'POST',
        headers: { 'api-key': configuration.cleApi, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { email: configuration.adresseExpediteur, name: configuration.nomExpediteur },
          to: [{ email: envoi.a }],
          subject: TEXTES[envoi.motif].sujet,
          textContent: texteDuCourriel(envoi.motif, lien),
        }),
      });
      if (!reponse.ok) throw new Error(`envoi de l'e-mail refusé par le service : statut ${reponse.status}`);
    },
  };
}

function texteDuCourriel(motif: Motif, lien: string | null): string {
  const { intro } = TEXTES[motif];
  if (lien === null) return intro;
  return `${intro}\n\n${lien}\n\nCe lien ne marche qu'une fois et pour peu de temps. Si vous n'avez rien demandé, ignorez ce message.`;
}
