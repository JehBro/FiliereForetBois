// Le dépôt d'un joueur (D-0105, D-0330) : du bois rond stocké hors de la forêt et hors du parc.

// D-0330 P4 : une grue à grappin pose le bois, puis le recharge. En euros.
export const coutDeManutentionAuDepot = (volumeM3: number, coutParM3: number): number => volumeM3 * coutParM3;

// D-0330 P2 : seul un grand dépôt attend une autorisation (installation classée). En mois.
export const delaiDAutorisationDuDepot = (capaciteM3: number, seuilM3: number, delaiMois: number): number => (capaciteM3 > seuilM3 ? delaiMois : 0);

export type SortieDuDepot = 'scierie_du_joueur' | 'vente_en_lots';

// D-0330 P3.
export const sortiesDuDepot = (): SortieDuDepot[] => ['scierie_du_joueur', 'vente_en_lots'];
