import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.BASE_PATH ?? '/cabina-musica/',
  build: { target: 'es2022' },
  plugins: [{
    // Escribe en el service worker la lista de archivos de esta versión, para abrir sin internet desde la primera visita
    name: 'cabina-sw', apply: 'build',
    writeBundle(o, bundle) {
      const list = [...Object.keys(bundle).filter((f) => !f.endsWith('.woff') && f !== 'index.html'), 'icon.svg', 'icon-192.png', 'manifest.webmanifest'];
      const sw = `${o.dir}/sw.js`;
      const v = createHash('sha1').update(list.join() + readFileSync(`${o.dir}/index.html`)).digest('hex').slice(0, 10);
      writeFileSync(sw, readFileSync(sw, 'utf8').replace('__VERSION__', v).replace('/*__FILES__*/', list.map((f) => JSON.stringify(f)).join()));
    },
  }],
});
