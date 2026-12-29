// Icônes Lucide (S-0338), et icônes maison au même trait (D-0275).

import axe from 'lucide-static/icons/axe.svg';
import footprints from 'lucide-static/icons/footprints.svg';
import handshake from 'lucide-static/icons/handshake.svg';
import map from 'lucide-static/icons/map.svg';
import signpost from 'lucide-static/icons/signpost.svg';
import trees from 'lucide-static/icons/trees.svg';
import vent from 'lucide-static/icons/wind.svg';
import truck from 'lucide-static/icons/truck.svg';
import type { RoleDEntree } from '../vues/objectifs';
import type { Entree } from '../vues/premier-lancement';

// Lame de scie circulaire : Lucide n'en a pas.
const lameDeScie =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M12.0 2.0L12.9 4.5L17.9 3.9L17.2 6.4L21.5 8.9L19.5 10.5L21.5 15.1L18.9 15.2L17.9 20.1L15.7 18.6L12.0 22.0L11.1 19.5L6.1 20.1L6.8 17.6L2.5 15.1L4.5 13.5L2.5 8.9L5.1 8.8L6.1 3.9L8.3 5.4z"/><circle cx="12" cy="12" r="2"/></svg>';

export const logo = trees;

export const iconesDEntree: Record<Entree, string> = { metier: signpost, tutoriel: footprints, carte_libre: map, scenario: vent };

export const iconesDeMetier: Record<RoleDEntree, string> = {
  proprietaire: trees,
  exploitant: axe,
  transporteur: truck,
  scieur: lameDeScie,
  negociant: handshake,
};
