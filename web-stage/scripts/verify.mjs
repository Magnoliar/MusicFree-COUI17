import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const distHtmlPath = path.join(rootDir, 'dist', 'index.html');
const distGlbPath = path.join(rootDir, 'dist', 'jewel_case.glb');
const androidDir = path.resolve(
  rootDir,
  '..',
  'android',
  'app',
  'src',
  'main',
  'assets',
  'disc-stage',
);
const androidHtmlPath = path.join(androidDir, 'index.html');
const androidGlbPath = path.join(androidDir, 'jewel_case.glb');

const [distHtml, androidHtml, distGlb, androidGlb] = await Promise.all([
  readFile(distHtmlPath, 'utf8'),
  readFile(androidHtmlPath, 'utf8'),
  stat(distGlbPath),
  stat(androidGlbPath),
]);

if (distHtml !== androidHtml) {
  throw new Error('Android disc-stage index.html is out of sync with dist/index.html');
}
if (distGlb.size !== androidGlb.size || distGlb.size < 100000) {
  throw new Error('Android jewel_case.glb missing or size mismatch');
}

const requiredTokens = [
  'DiscStageBridge',
  'setItems',
  'setLayout',
  'setFocusedIndex',
  'setPlayingKey',
  'setTheme',
  'setPaused',
  'updateArtwork',
  'getDiagnostics',
  'measureFps',
  'jewel_case.glb',
];
for (const token of requiredTokens) {
  if (!distHtml.includes(token)) {
    throw new Error(`Missing required bridge/runtime token: ${token}`);
  }
}

const forbiddenTokens = [
  String.fromCharCode(183), // 禁用中文间隔号
  'After hours',
  'Desert radio',
  'SORA',
  'uEtched',
  'full-lyrics',
  'waveform',
];
for (const token of forbiddenTokens) {
  if (distHtml.includes(token)) {
    throw new Error(`Forbidden legacy token found in bundle: ${token}`);
  }
}

// 源码层严禁调用同步像素读回接口
const artworkSrc = await readFile(path.join(rootDir, 'src', 'artwork.js'), 'utf8');
if (/\bgetImageData\s*\(/.test(artworkSrc)) {
  throw new Error('Forbidden getImageData call found in src/artwork.js');
}

const distStat = await stat(distHtmlPath);
console.log(
  JSON.stringify({
    htmlBytes: distStat.size,
    glbBytes: distGlb.size,
    androidSynced: true,
    bridgeVerified: true,
    zeroLegacyTokens: true,
  }),
);
