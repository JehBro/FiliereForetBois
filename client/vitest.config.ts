import { defineConfig } from 'vitest/config';

// css : sans ce réglage, Vitest remplace les feuilles de style par du vide, et le test de
// contraste ne lirait rien.
export default defineConfig({ test: { css: true } });
