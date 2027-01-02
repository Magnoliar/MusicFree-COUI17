import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
process.chdir(rootDir);

// 构建无状态轻量化 3D 浏览舞台：不再把 376 KB GLB 经 Base64 内联进 HTML，改为同目录独立二进制资产直读
const result = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
  target: 'chrome113',
  legalComments: 'none',
});

const [template, css] = await Promise.all([
  readFile('src/index.html', 'utf8'),
  readFile('src/style.css', 'utf8'),
]);

const html = template
  .replace('/* STAGE_CSS */', () => css)
  .replace('/* STAGE_JS */', () =>
    result.outputFiles[0].text.replaceAll('</script', '<\\/script'),
  );

const glbSrc = path.join(rootDir, 'src', 'assets', 'jewel_case.glb');
const distDir = path.join(rootDir, 'dist');
const androidAssetsDir = path.resolve(
  rootDir,
  '..',
  'android',
  'app',
  'src',
  'main',
  'assets',
  'disc-stage',
);

await Promise.all([
  mkdir(distDir, { recursive: true }),
  mkdir(androidAssetsDir, { recursive: true }),
]);

await Promise.all([
  writeFile(path.join(distDir, 'index.html'), html, 'utf8'),
  copyFile(glbSrc, path.join(distDir, 'jewel_case.glb')),
  writeFile(path.join(androidAssetsDir, 'index.html'), html, 'utf8'),
  copyFile(glbSrc, path.join(androidAssetsDir, 'jewel_case.glb')),
]);

const [htmlStat, glbStat] = await Promise.all([
  stat(path.join(distDir, 'index.html')),
  stat(path.join(distDir, 'jewel_case.glb')),
]);

console.log(
  `Built lean disc-stage: index.html=${htmlStat.size.toLocaleString()} bytes, jewel_case.glb=${glbStat.size.toLocaleString()} bytes -> dist/ & android/app/src/main/assets/disc-stage/`,
);
