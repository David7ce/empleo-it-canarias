import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Rutas relativas: el build funciona también servido desde un subdirectorio
  // (GitHub Pages) o abierto con `npm run preview`.
  base: './',
  test: {
    environment: 'node',
    include: ['test/**/*.test.{ts,mjs}'],
  },
});
