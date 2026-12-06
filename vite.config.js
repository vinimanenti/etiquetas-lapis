import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const paginas = ['index', 'checkout', 'obrigado', 'pedido', 'admin', 'privacidade', 'trocas'];

export default defineConfig({
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: Object.fromEntries(paginas.map((p) => [p, resolve(import.meta.dirname, `${p}.html`)])),
    },
  },
  server: { port: 5173 },
});
