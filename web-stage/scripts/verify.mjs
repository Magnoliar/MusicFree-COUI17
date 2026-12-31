import { stat, readFile } from 'node:fs/promises';
const html=await readFile('dist/index.html','utf8');
if(!html.includes('DiscStageBridge'))throw new Error('Bridge missing from offline bundle');
if(html.includes(String.fromCharCode(183)))throw new Error('Forbidden middle dot in stage bundle');
const glb=await stat('src/assets/jewel_case.glb');
const bundle=await stat('dist/index.html');
console.log(JSON.stringify({bundleBytes:bundle.size,glbBytes:glb.size,offline:true,bridge:true}));
