import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const result = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, write: false,
  format: 'iife', target: 'chrome113', loader: { '.glb': 'binary' },
  legalComments: 'inline',
});
const [template, css] = await Promise.all([
  readFile('src/index.html', 'utf8'), readFile('src/style.css', 'utf8'),
]);
const html = template.replace('/* STAGE_CSS */', css).replace('/* STAGE_JS */',
  () => result.outputFiles[0].text.replaceAll('</script', '<\\/script'));
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', html);
console.log(`Offline HTML: ${Buffer.byteLength(html).toLocaleString()} bytes`);
