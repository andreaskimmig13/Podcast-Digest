import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' = funktioniert unter https://andreaskimmig13.github.io/Podcast-Digest/
export default defineConfig({
  plugins: [react()],
  base: './',
});
