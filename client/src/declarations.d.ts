// Fichiers que l'assemblage transforme en texte.
declare module '*.svg' {
  const contenu: string;
  export default contenu;
}
declare module '*?raw' {
  const contenu: string;
  export default contenu;
}
