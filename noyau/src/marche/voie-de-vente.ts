// D-0407 P2 : un lot sans rien à scier ne passe plus en séance. Il se vend de gré à gré, à l'industrie (D-0359 P2) ou à un
// exploitant.
export const voieDeVenteDUnLot = (lotDeBoisDIndustrie: boolean): 'seance' | 'gre_a_gre' => (lotDeBoisDIndustrie ? 'gre_a_gre' : 'seance');
