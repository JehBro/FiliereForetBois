// Matière du sol de la maquette : couleur des parcelles, limites adoucies et courbes de
// niveau, calculées par la carte graphique. Même vote entre cellules que vues/lissage.ts.

import * as THREE from 'three';

export interface ReglagesDuSol {
  identites: { value: THREE.DataTexture };
  taille: { value: THREE.Vector2 };
  altitudes: { value: THREE.DataTexture };
  // Opacité des limites de parcelles, 0 pour les cacher.
  limites: { value: number };
  // Mètres d'altitude entre deux courbes de niveau.
  equidistance: { value: number };
}

const DECLARATIONS = /* glsl */ `
uniform sampler2D identites;
uniform vec2 taille;
uniform float limites;
uniform float equidistance;
uniform sampler2D altitudes;

vec4 poids(float t) {
  float r = 1.0 - t;
  return vec4(r * r * r, 3.0 * t * t * t - 6.0 * t * t + 4.0, 3.0 * r * r * r - 6.0 * r * r + 4.0, t * t * t) / 6.0;
}
vec4 pentes(float t) {
  float r = 1.0 - t;
  return vec4(-r * r, 3.0 * t * t - 4.0 * t, -3.0 * r * r + 4.0 * r, t * t) / 2.0;
}

vec2 onduler(vec2 p) {
  return p + 0.62 * vec2(sin(0.37 * p.y + 0.11 * p.x), sin(0.35 * p.x - 0.13 * p.y + 2.1))
    + 0.33 * vec2(sin(0.71 * p.y - 0.23 * p.x + 1.3), sin(0.67 * p.x + 0.29 * p.y + 4.0));
}

// Couleur du sol ; de près, celle de la parcelle la plus présente autour du point.
vec3 couleurDuSol() {
  vec2 enCellules = vMapUv * taille;
  float cellulesParPixel = max(length(dFdx(enCellules)), length(dFdy(enCellules)));
  vec3 deLoin = texture2D(map, vMapUv).rgb;
  if (cellulesParPixel > 1.2) return deLoin;

  vec2 p = onduler(enCellules) - 0.5;
  ivec2 base = ivec2(floor(p));
  vec2 t = fract(p);
  vec4 px = poids(t.x), py = poids(t.y), dx = pentes(t.x), dy = pentes(t.y);
  float identite[16];
  vec3 part[16]; // poids, puis sa pente en x et en y
  ivec2 dernier = ivec2(taille) - 1;
  for (int k = 0; k < 16; k++) {
    int i = k % 4, j = k / 4;
    vec4 lu = texelFetch(identites, clamp(base + ivec2(i - 1, j - 1), ivec2(0), dernier), 0);
    identite[k] = dot(floor(lu.rgb * 255.0 + 0.5), vec3(1.0, 256.0, 65536.0));
    part[k] = vec3(px[i] * py[j], dx[i] * py[j], px[i] * dy[j]);
  }
  int gagnante = 0;
  vec3 premiere = vec3(0.0), seconde = vec3(0.0);
  for (int k = 0; k < 16; k++) {
    vec3 total = vec3(0.0);
    bool dejaVue = false;
    for (int m = 0; m < 16; m++) {
      if (identite[m] != identite[k]) continue;
      if (m < k) { dejaVue = true; break; }
      total += part[m];
    }
    if (dejaVue) continue;
    if (total.x > premiere.x) { seconde = premiere; premiere = total; gagnante = k; }
    else if (total.x > seconde.x) seconde = total;
  }
  vec3 couleur = texelFetch(map, clamp(base + ivec2(gagnante % 4 - 1, gagnante / 4 - 1), ivec2(0), dernier), 0).rgb;
  if (seconde.x > 0.0) {
    vec3 ecart = premiere - seconde;
    float pixels = ecart.x / max(length(ecart.yz), 0.001) / cellulesParPixel;
    couleur = mix(couleur, vec3(0.03, 0.055, 0.042), limites * (1.0 - smoothstep(0.3, 1.1, pixels)));
  }
  return couleur;
}

// Altitude lissée entre les points du relief : des courbes rondes, sans facettes.
float altitudeLissee() {
  ivec2 dernier = textureSize(altitudes, 0) - 1;
  vec2 p = vMapUv * vec2(dernier);
  ivec2 base = ivec2(floor(p));
  vec2 t = fract(p);
  vec4 px = poids(t.x), py = poids(t.y);
  float somme = 0.0;
  for (int k = 0; k < 16; k++) {
    int i = k % 4, j = k / 4;
    somme += px[i] * py[j] * texelFetch(altitudes, clamp(base + ivec2(i - 1, j - 1), ivec2(0), dernier), 0).r;
  }
  return somme;
}

// 1 sur une courbe, 0 ailleurs ; s'efface quand les courbes se toucheraient à l'écran.
float courbe(float altitude, float pas, float demiEpaisseur) {
  float rang = altitude / pas;
  if (rang < 0.5) return 0.0; // pas de courbe sur l'eau, à l'altitude zéro
  float parPixel = max(fwidth(rang), 0.00001);
  float pixels = abs(fract(rang + 0.5) - 0.5) / parPixel;
  return (1.0 - smoothstep(demiEpaisseur, demiEpaisseur + 0.8, pixels)) * smoothstep(3.0, 7.0, 1.0 / parPixel);
}
`;

const COULEUR = /* glsl */ `
diffuseColor.rgb *= couleurDuSol();
float altitude = altitudeLissee();
float niveaux = max(0.34 * courbe(altitude, equidistance, 0.25), 0.62 * courbe(altitude, equidistance * 5.0, 0.7));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.05, 0.02), niveaux);
`;

export function matiereDuSol(couleurs: THREE.DataTexture, reglages: ReglagesDuSol): THREE.MeshLambertMaterial {
  // Le sol est poussé un peu en arrière : les traits posés dessus restent visibles.
  const matiere = new THREE.MeshLambertMaterial({ map: couleurs, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
  matiere.onBeforeCompile = (programme) => {
    Object.assign(programme.uniforms, reglages);
    programme.fragmentShader = programme.fragmentShader
      .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\n${DECLARATIONS}`)
      .replace('#include <map_fragment>', COULEUR);
  };
  return matiere;
}

// Un numéro par cellule, sur trois octets.
export function textureDesIdentites(identites: Int32Array, largeur: number, hauteur: number): THREE.DataTexture {
  const octets = new Uint8Array(identites.length * 4);
  identites.forEach((n, i) => octets.set([n & 255, (n >> 8) & 255, (n >> 16) & 255, 255], i * 4));
  const texture = new THREE.DataTexture(octets, largeur, hauteur);
  texture.needsUpdate = true;
  return texture;
}

export function textureDesAltitudes(altitudesM: number[], largeur: number, hauteur: number): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Float32Array(altitudesM), largeur, hauteur, THREE.RedFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}
