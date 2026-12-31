import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { chromium } from 'playwright-core';
const output=process.env.DISC_PREVIEW_DIR || 'C:/Users/zrhel/.gemini/antigravity/brain/5bbc2e97-bb11-43e9-9939-71e8bee69eb7/scratch/webgl_preview_v2';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({
  executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,
  args:['--enable-webgl','--enable-unsafe-swiftshader','--use-angle=swiftshader','--hide-scrollbars'],
});
const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,
  isMobile:true,hasTouch:true,reducedMotion:'reduce'});
const page=await context.newPage();
const errors=[],requests=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,2000));}});
page.on('request',req=>requests.push(req.url()));
await page.goto('http://127.0.0.1:4173',{waitUntil:'load'});
await page.waitForFunction(()=>window.DiscStageBridge?.getState().ready,{},{timeout:120000});
const settle=async()=>{
  for(let attempt=0;attempt<30;attempt++){
    const diagnostics=await page.evaluate(()=>window.DiscStageBridge.getDiagnostics());
    if(diagnostics.settledFrames>=8)break;
    if(attempt===29)throw new Error(`Stage did not settle: ${JSON.stringify(diagnostics)}`);
    await page.waitForTimeout(2000);
  }
  await page.evaluate(()=>document.fonts.ready);
};
const shots=[
  ['01_today_wave_dark.png',{space:'today',mode:'wave',theme:'dark'}],
  ['02_library_shelf_dark.png',{space:'library',mode:'shelf',theme:'dark',kind:'album',sort:'year'}],
  ['03_library_shelf_light.png',{space:'library',mode:'shelf',theme:'light',kind:'album',sort:'year'}],
  ['04_player_open_lyrics.png',{space:'today',mode:'player',theme:'dark',view:'open'}],
  ['05_player_fullscreen_lyrics.png',{space:'today',mode:'lyrics',theme:'dark',view:'open'}],
];
const report={viewport:{width:390,height:844,dpr:2},rendering:'Chromium ANGLE SwiftShader WebGL2',shots:[],errors};
for(const [name,settings] of shots){
  await page.evaluate(s=>{
    const b=window.DiscStageBridge;b.setTheme(s.theme);b.setSpace(s.space);b.setLibraryKind(s.kind||'album');b.setScaleSort(s.sort||'recent');
    b.setMode(s.mode==='lyrics'?'player':s.mode);if(s.view)b.setPlayerView(s.view);
    b.setPlayback({playing:true,position:86,favorite:true,archived:true,quality:'FLAC',lyrics:[
      {time:0,text:'Neon spills across the empty avenue'},{time:18,text:'A silver echo circles through the room'},
      {time:36,text:'The city keeps its quiet after hours'},{time:54,text:'Your shadow moves beneath the blue'},
      {time:72,text:'Slow lights are turning into morning'},{time:90,text:'I keep the night in fragments of you'},
      {time:108,text:'The record glows against the dark'},{time:126,text:'A distant signal finds its way back'},
      {time:144,text:'Every small reflection starts to shimmer'},{time:162,text:'And all the streets begin to breathe'},
      {time:180,text:'We drift where all the colors meet'},{time:198,text:'The last note hangs above the rooftops'},
      {time:216,text:'A softer world comes into view'},{time:234,text:'The needle turns, the sky turns silver'},
      {time:252,text:'One more slow orbit around you'},{time:270,text:'Until the room is still again'},
    ],activeLyricIndex:5});if(s.mode==='lyrics')b.setMode('lyrics');
  },settings);
  // 模式更新后的首帧才会刷新稳定计数，先跨过两帧再判定。
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await settle();
  await page.screenshot({path:path.join(output,name),timeout:120000});
  const diagnostics=await page.evaluate(()=>window.DiscStageBridge.getDiagnostics());
  report.shots.push({name,settings,diagnostics});
  console.log(name,JSON.stringify({frames:diagnostics.frames,angle:diagnostics.lidAngle}));
}
report.externalRequests=requests.filter(u=>!u.startsWith('http://127.0.0.1:4173')&&!u.startsWith('data:'));
await writeFile(path.join(output,'capture-report.json'),JSON.stringify(report,null,2));
await browser.close();
if(errors.length||report.externalRequests.length)process.exitCode=1;
