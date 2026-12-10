import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Cardápio público: põe a versão do build nos arquivos, para o celular nunca ficar com a versão antiga guardada. */
function versaoNoCardapio() {
  return {
    name: 'versao-no-cardapio',
    apply: 'build' as const,
    closeBundle() {
      const v = Date.now().toString(36);
      for (const pagina of ['cardapio', 'loja']) {
        const f = resolve(__dirname, `dist/${pagina}/index.html`);
        if (!existsSync(f)) continue;
        writeFileSync(f, readFileSync(f, 'utf8').replace(/"(\.\.?\/[a-z/]*?(?:lib|cardapio|loja)\.(?:js|css))"/g, `"$1?v=${v}"`));
      }
    },
  };
}

/** Páginas públicas: grava em dist/nuvem.js qual projeto Firebase ler (o mesmo do sistema). */
function nuvemPublica(env: Record<string, string>) {
  let saida = resolve(__dirname, 'dist');
  return {
    name: 'nuvem-publica',
    apply: 'build' as const,
    configResolved(c: { root: string; build: { outDir: string } }) {
      saida = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const cfg = { projeto: env.VITE_FB_PROJECT_ID ?? '', chave: env.VITE_FB_API_KEY ?? '' };
      writeFileSync(resolve(saida, 'nuvem.js'), `window.ORBITEI = ${JSON.stringify(cfg)};\n`);
    },
  };
}

// base './' faz o site funcionar em qualquer endereço do GitHub Pages
// (usuario.github.io/repositorio/) sem precisar configurar o nome do repositório.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), versaoNoCardapio(), nuvemPublica({ ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env } as Record<string, string>)],
  build: { chunkSizeWarningLimit: 2000 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
}));
