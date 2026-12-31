import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { demoItems } from './artwork.js';
import glb from './assets/jewel_case.glb';
import { studio } from './optics.js';
import { createRecordFactory } from './records.js';
import { createUI } from './ui.js';

const canvas=document.querySelector('#stage');
const state={mode:'wave',collectionMode:'wave',space:'today',libraryKind:'album',scaleSort:'recent',theme:'dark',playerView:'closed',
  active:5,count:12,scroll:5,scrollVelocity:0,playing:false,elapsed:86,ready:false,favorite:false,archived:true,quality:'FLAC',lyrics:[],activeLyricIndex:0,backdropDepth:0,translation:false};
const motion={player:0,shelf:0,orbitX:0,orbitY:0,targetX:0,targetY:0,lyrics:0,depth:0};
let items=demoItems.map(item=>({...item})),records=[],makeRecord,lastTick=5,lastTime=0;
let drag=null,animationId=0,frames=0,transitioning=true,pressPending=false;
const received=[],errors=[];
function emit(type,payload={}){
  const message={type,...payload};received.push(message);
  if(received.length>40)received.shift();
  window.ReactNativeWebView?.postMessage(JSON.stringify({type,payload}));
  window.dispatchEvent(new CustomEvent('discstage',{detail:message}));
}
function haptic(style){emit('haptic',{style,kind:style});}
function item(){return items[state.active];}
function clamp(n,lo,hi){return Math.max(lo,Math.min(hi,n));}
function sync(){ui.update(state,item());}
function setMode(mode){
  if(!['wave','shelf','player','lyrics'].includes(mode))throw new TypeError('Unknown stage mode');
  if(mode==='player'&&state.mode!=='player'){
    if(state.mode!=='lyrics')state.collectionMode=state.mode;state.scroll=state.active;state.scrollVelocity=0;
    state.playerView='open';
    motion.targetX=motion.targetY=0;
  }
  state.mode=mode;sync();emit('modeChange',{mode});
}
function setTheme(theme){
  if(!['dark','light'].includes(theme))throw new TypeError('Unknown stage theme');
  state.theme=theme;ui.theme(theme);sync();
  scene.background.set(theme==='dark'?'#000000':'#ffffff');
}
function setPlayerView(view){
  if(!['closed','open','metallic'].includes(view))throw new TypeError('Unknown player view');
  state.playerView=view;sync();emit('playerViewChange',{view});
}
function setActiveIndex(index){
  if(!Number.isInteger(index)||index<0||index>=items.length)throw new RangeError('Invalid record index');
  state.active=index;state.elapsed=0;state.activeLyricIndex=0;sync();emit('activeChange',{index,item:item()});
}
function setPlaying(playing){state.playing=Boolean(playing);sync();emit('togglePlay',{playing:state.playing});}
function seek(progress){state.elapsed=clamp(Number(progress)||0,0,1)*item().duration;emit('seek',{timeSec:state.elapsed});}
function seekTo(seconds){state.elapsed=clamp(Number(seconds)||0,0,item().duration);emit('seek',{timeSec:state.elapsed});haptic('click');}
function back(){setMode(state.collectionMode);motion.targetX=motion.targetY=0;}
function triggerPressAndCase(){
  if(state.mode!=='player')setMode('player');
  state.playerView='open';
  const r=records[state.active];r.press=-.7;pressPending=true;sync();
}
const ui=createUI({
  theme:()=>setTheme(state.theme==='dark'?'light':'dark'),mode:setMode,view:setPlayerView,
  space:v=>{state.space=v;state.collectionMode=v==='today'?'wave':'shelf';sync();haptic('click');emit('spaceChange',{space:v});},
  library:v=>{state.libraryKind=v;sync();haptic('click');emit('libraryKindChange',{kind:v});},sort:v=>{state.scaleSort=v;sync();haptic('click');emit('scaleSortChange',{sort:v});},
  back,step:d=>setActiveIndex(clamp(state.active+d,0,items.length-1)),
  skip:d=>{setActiveIndex((state.active+d+items.length)%items.length);haptic('heavy');emit('skip',{direction:d});},
  play:()=>setPlaying(!state.playing),seek,seekAt:(el,x)=>{const r=el.getBoundingClientRect();seek((x-r.left)/r.width);haptic('tick');},seekCommit:()=>haptic('click'),seekTo,
  favorite:()=>{state.favorite=!state.favorite;haptic('heavy');sync();emit('toggleFavorite',{favorite:state.favorite});if(!state.archived)triggerPressAndCase();},
  route:()=>emit('openRouteSheet',{quality:state.quality}),more:()=>emit('openMore'),queue:()=>emit('openQueue'),similar:()=>emit('openSimilar'),
  search:()=>emit('openSearch'),settings:()=>emit('openSettings'),drawer:()=>emit('openDrawer'),
  fullLyrics:()=>setMode('lyrics'),closeLyrics:()=>setMode('player'),translation:()=>{state.translation=!state.translation;sync();},lyricSearch:()=>emit('openLyricSearch'),
  lyricStep:d=>{if(!state.lyrics.length)return;state.activeLyricIndex=clamp(state.activeLyricIndex+d,0,state.lyrics.length-1);haptic('tick');sync();},
  seekKey:key=>seek(key==='Home'?0:key==='End'?1:(state.elapsed+(key==='ArrowRight'?5:-5))/item().duration),
});
function setItems(next){
  if(!Array.isArray(next)||!next.length||next.length>48)throw new TypeError('setItems expects 1 to 48 records');
  const normalized=next.map((o,i)=>{
    if(!o||typeof o.id!=='string'||typeof o.title!=='string'||typeof o.artist!=='string'){
      throw new TypeError('Every record needs id, title and artist');
    }
    if(!['archived','streaming'].includes(o.archiveState))throw new TypeError('Invalid archiveState');
    return {...o,palette:o.palette||'blue',year:o.year||2026,
      duration:Number(o.duration)>0?Number(o.duration):240,format:o.format||'FLAC'};
  });
  // 幂等保护：同批次 ID 列表原地更新元数据，绝不销毁重建 3D 场景或打断用户滑动
  if(records.length===normalized.length&&normalized.every((o,i)=>items[i]?.id===o.id)){
    items=normalized;
    records.forEach((r,i)=>{r.item=items[i];});
    sync();
    return;
  }
  records.forEach(r=>r.dispose());items=normalized;
  records=items.map((o,i)=>{const r=makeRecord(o,i);scene.add(r.root);return r;});
  state.count=items.length;state.active=clamp(state.active,0,items.length-1);
  state.scroll=state.active;lastTick=state.active;state.elapsed=0;sync();
}

function setPlayback(playback={}){
  if(typeof playback.playing==='boolean')state.playing=playback.playing;
  if(Number.isFinite(playback.position))state.elapsed=clamp(playback.position,0,item().duration);
  if(playback.track){const index=items.findIndex(i=>i.id===playback.track.id);if(index>=0)state.active=index;else items[state.active]={...item(),...playback.track};}
  if(Number.isFinite(playback.duration)&&playback.duration>0)items[state.active]={...item(),duration:playback.duration};
  if(Number.isFinite(playback.position))state.elapsed=clamp(playback.position,0,item().duration);
  state.favorite=Boolean(playback.favorite);state.archived=Boolean(playback.archived);state.quality=playback.quality||item().quality||item().format||'在线';
  if(Array.isArray(playback.lyrics))state.lyrics=playback.lyrics;
  if(Number.isInteger(playback.activeLyricIndex))state.activeLyricIndex=playback.activeLyricIndex;
  sync();
}
function setSpace(space){if(!['today','library'].includes(space))throw new TypeError('Unknown space');state.space=space;state.collectionMode=space==='today'?'wave':'shelf';if(state.mode!=='player'&&state.mode!=='lyrics')state.mode=state.collectionMode;sync();}
function setLibraryKind(kind){if(!['album','playlist'].includes(kind))throw new TypeError('Unknown library kind');state.libraryKind=kind;sync();}
function setScaleSort(sort){if(!['recent','year','artist'].includes(sort))throw new TypeError('Unknown library sort');state.scaleSort=sort;sync();}
function setBackdropDepth(progress){state.backdropDepth=clamp(Number(progress)||0,0,1);}
function setSafeArea(insets={}){document.documentElement.style.setProperty('--safe-top',`${Math.max(0,Number(insets.top)||0)}px`);document.documentElement.style.setProperty('--safe-bottom',`${Math.max(0,Number(insets.bottom)||0)}px`);}
function updateArtwork(id,dataUri){const index=items.findIndex(item=>item.id===id);if(index<0||!dataUri)return;records[index]?.updateArtwork?.(dataUri).catch(()=>{});}
function flipDiscSide(){setPlayerView(state.playerView==='metallic'?'open':'metallic');haptic('click');}
const bridge={setMode,setTheme,setPlayerView,setActiveIndex,setPlaying,setItems,setPlayback,setSpace,setLibraryKind,setScaleSort,setBackdropDepth,setSafeArea,updateArtwork,flipDiscSide,triggerPressAndCase,
  getState:()=>({...state}),
  getDiagnostics:()=>({ready:state.ready,webgl2:renderer.capabilities.isWebGL2,
    renderer:renderer.getContext().getParameter(renderer.getContext().RENDERER),
    frames,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
    transitioning,errors:[...errors],events:[...received],modelNodes:records[0]?Object.keys(records[0].parts):[],
    lidAngle:records[state.active]?.open,ejected:records[state.active]?.eject,
    background:`#${scene.background.getHexString()}`,settledFrames,
  }),
};
window.DiscStageBridge=bridge;
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.98;
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();scene.background=new THREE.Color('#000000');
const camera=new THREE.PerspectiveCamera(35,1,.1,70);camera.position.set(0,.25,11);
const environment=studio(renderer);scene.environment=environment.texture;scene.environmentIntensity=1.0;
scene.add(new THREE.AmbientLight('#e2e8ee',.65));
const key=new THREE.DirectionalLight('#ffffff',1.1);key.position.set(-4,6,9);scene.add(key);
const fill=new THREE.DirectionalLight('#c6d9fc',.45);fill.position.set(5,1,6);scene.add(fill);
const lower=new THREE.DirectionalLight('#ffffff',.35);lower.position.set(-2,-5,4);scene.add(lower);
function resize(){
  const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
}
addEventListener('resize',resize);resize();
addEventListener('error',e=>{errors.push(e.message);emit('error',{message:e.message});});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(animationId);emit('contextLost');});
canvas.addEventListener('webglcontextrestored',()=>{lastTime=0;animationId=requestAnimationFrame(frame);emit('contextRestored');});
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
function pick(x,y){
  pointer.set(x/innerWidth*2-1,-y/innerHeight*2+1);raycaster.setFromCamera(pointer,camera);
  return raycaster.intersectObjects(records.map(r=>r.root),true).find(hit=>hit.object.isMesh);
}
function hitIndex(hit){
  if(!hit)return -1;let o=hit.object;
  while(o&&o.parent!==scene)o=o.parent;
  return records.findIndex(r=>r.root===o);
}
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,lastX:e.clientX,lastTime:e.timeStamp,startTime:e.timeStamp,moved:0,velocity:0,
    startScroll:state.scroll,index:hitIndex(pick(e.clientX,e.clientY))};
  state.scrollVelocity=0;
};
canvas.onpointermove=e=>{
  if(!drag)return;
  drag.moved=Math.max(drag.moved,Math.hypot(e.clientX-drag.x,e.clientY-drag.y));
  if(state.mode==='player'){
    motion.targetY=(e.clientX-drag.x)*.012;motion.targetX=(e.clientY-drag.y)*.009;
  }else{
    const dt=Math.max(8,e.timeStamp-drag.lastTime);
    drag.velocity=(drag.lastX-e.clientX)/dt*.012;
    state.scroll=clamp(drag.startScroll+(drag.x-e.clientX)/95,-.2,items.length-.8);
    const index=clamp(Math.round(state.scroll),0,items.length-1);
    if(index!==lastTick){lastTick=index;haptic('tick');}
    if(index!==state.active){state.active=index;state.elapsed=0;sync();emit('activeChange',{index,item:item()});}
  }
  drag.lastX=e.clientX;drag.lastTime=e.timeStamp;
};
function release(e,cancelled=false){
  if(!drag)return;
  if(!cancelled&&drag.moved<7&&drag.index>=0){
    if(state.mode!=='player'&&state.mode!=='lyrics'){
      if(drag.index!==state.active)setActiveIndex(drag.index);else{emit('openItem',{index:state.active,item:item()});setMode('player');}
    }
  }else if(!cancelled&&state.mode==='player'){
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y,dt=Math.max(1,e.timeStamp-drag.startTime),speed=Math.hypot(dx,dy)/dt;
    if(drag.y<innerHeight*.2&&dy>105&&Math.abs(dx)<70){setPlayerView('closed');emit('dismissPlayer');back();}
    else if(drag.x>innerWidth*.56&&drag.y>innerHeight*.17&&drag.y<innerHeight*.58&&Math.abs(dx)>65&&speed>.55){
      const direction=dx<0?1:-1;setActiveIndex((state.active+direction+items.length)%items.length);haptic('heavy');emit('skip',{direction});
    }
    else if(state.mode==='lyrics'&&dx>90&&drag.x<innerWidth*.16){setMode('player');}
    else if(state.mode!=='lyrics'&&drag.y>95&&Math.abs(dx)<75){setPlayerView('closed');emit('dismissPlayer');back();}
  }else if(!cancelled){
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(state.mode!=='player'&&state.space==='today'&&drag.y<innerHeight*.22&&dy>95){
      haptic('tick');emit('refreshDaily');state.scroll=state.active;sync();drag=null;return;
    }
    if(state.mode!=='player'&&state.space==='today'&&drag.y>innerHeight*.35&&drag.y<innerHeight*.72&&dy< -90&&Math.abs(dx)<55){
      const disliked=item();haptic('heavy');emit('dislikeTrack',{item:disliked});setActiveIndex(clamp(state.active+1,0,items.length-1));drag=null;return;
    }
    if(state.mode!=='player'&&drag.y>innerHeight*.82&&dy< -65){emit('openDrawer');drag=null;return;}
    state.scrollVelocity=clamp(drag.velocity*80,-5,5);
    const target=clamp(Math.round(state.scroll+state.scrollVelocity*.24),0,items.length-1);
    if(target!==state.active)setActiveIndex(target);
  }
  drag=null;motion.targetX=motion.targetY=0;
}
canvas.onpointerup=e=>release(e);canvas.onpointercancel=e=>release(e,true);
canvas.ondblclick=e=>{if(state.mode==='player'&&e.clientX>innerWidth*.55&&e.clientY>innerHeight*.17&&e.clientY<innerHeight*.58)flipDiscSide();};
canvas.onwheel=e=>{
  e.preventDefault();if(state.mode!=='player')setActiveIndex(clamp(state.active+Math.sign(e.deltaY||e.deltaX),0,items.length-1));
},{passive:false};
addEventListener('keydown',e=>{
  if(e.target instanceof HTMLButtonElement||e.target?.id==='waveform')return;
  if(e.key==='Escape')back();
  if(e.key==='ArrowRight')setActiveIndex(clamp(state.active+1,0,items.length-1));
  if(e.key==='ArrowLeft')setActiveIndex(clamp(state.active-1,0,items.length-1));
  if(e.code==='Space'){e.preventDefault();setPlaying(!state.playing);}
});

const targetPosition=new THREE.Vector3(),targetRotation=new THREE.Euler(),targetQuaternion=new THREE.Quaternion();
const focusPosition=new THREE.Vector3(),viewPosition=new THREE.Vector3();
let settledFrames=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function ease(current,target,dt,speed=7){return THREE.MathUtils.lerp(current,target,1-Math.exp(-speed*dt));}
function spring(r,target,dt){
  const delta=target.clone().sub(r.root.position);
  r.velocity.addScaledVector(delta,dt*92);r.velocity.multiplyScalar(Math.exp(-dt*17));
  r.root.position.addScaledVector(r.velocity,dt);
}
function animateRecord(r,i,dt,t){
  const d=i-state.scroll,selected=i===state.active,p=motion.player,s=motion.shelf;
  const wave={x:d*1.08,y:.68+Math.sin(d*.82)*.55-d*.14,z:-Math.abs(d)*.52,
    rx:.06,ry:-.16-d*.22,rz:-.14+d*.17};
  const shelf={x:d*.96+.02,y:.48,z:-Math.abs(d)*.82,
    rx:0,ry:Math.abs(d)<.1?1.43:(d<0?.91:-.91),rz:0};
  targetPosition.set(THREE.MathUtils.lerp(wave.x,shelf.x,s),
    THREE.MathUtils.lerp(wave.y,shelf.y,s),THREE.MathUtils.lerp(wave.z,shelf.z,s));
  targetRotation.set(THREE.MathUtils.lerp(wave.rx,shelf.rx,s),
    THREE.MathUtils.lerp(wave.ry,shelf.ry,s),THREE.MathUtils.lerp(wave.rz,shelf.rz,s));
  const playerMode=state.mode==='player'||state.mode==='lyrics';
  const openTarget=selected&&playerMode&&state.playerView!=='closed'?1:0;
  const ejectTarget=selected&&playerMode&&state.playerView==='metallic'?1:0;
  const before=r.open;r.open=ease(r.open,openTarget,dt,18);r.eject=ease(r.eject,ejectTarget,dt,18);
  if(Math.abs(before-openTarget)>.004&&Math.abs(r.open-openTarget)<=.004&&selected)haptic('snap');
  if(selected){
    const offset=r.open*(1-r.eject)*.63;
    targetPosition.lerp(new THREE.Vector3(offset,1.00,0),p);
    const playerRotation=new THREE.Euler(motion.orbitX-.035*(1-r.eject),motion.orbitY+.025*(1-r.eject),0);
    targetRotation.set(THREE.MathUtils.lerp(targetRotation.x,playerRotation.x,p),
      THREE.MathUtils.lerp(targetRotation.y,playerRotation.y,p),THREE.MathUtils.lerp(targetRotation.z,playerRotation.z,p));
  }else{
    targetPosition.x+=Math.sign(d||1)*p*4;targetPosition.z-=p*11;
  }
  if(!reduced)targetPosition.y+=Math.sin(t*.65+i*.42)*.012*(1-p);
  spring(r,targetPosition,dt);
  targetQuaternion.setFromEuler(targetRotation);r.root.quaternion.slerp(targetQuaternion,1-Math.exp(-dt*7));
  r.settled=r.root.quaternion.angleTo(targetQuaternion)<.002&&r.velocity.length()<.02;
  const collectionScale=THREE.MathUtils.lerp(selected?10.5:9.5,selected?16:10.5,s);
  const depth=state.backdropDepth;
  const scale=THREE.MathUtils.lerp(collectionScale,15-r.open*6.5+r.eject*6.5,p)*(1-depth*.1);
  r.model.scale.setScalar(scale);
  r.parts.CaseLidPivot.rotation.y=-r.open*Math.PI;
  r.material.uniforms.uMetal.value=ease(r.material.uniforms.uMetal.value,r.eject,dt,7);
  const torque=selected&&state.playing?1:0;r.spin=ease(r.spin,torque,dt,1.8);
  if(r.spin>.001)r.disc.rotation.z-=dt*r.spin*.45;
  else r.disc.rotation.z=ease(r.disc.rotation.z,0,dt,7);
  r.disc.position.set(.006-r.eject*.006,0,-.0003+r.eject*.022);
  r.disc.rotation.x=Math.sin(r.eject*Math.PI)*-.8;
  r.disc.rotation.y=Math.sin(r.eject*Math.PI)*1.8;
  const caseScale=Math.max(.001,1-r.eject);
  for(const name of ['CaseTray','CaseLidPivot','CenterHub'])r.parts[name].scale.setScalar(caseScale);
  r.parts.FrontBooklet.visible=selected&&state.playerView==='closed'&&p>.7;
  const archived=r.item.archiveState==='archived';
  if(pressPending&&selected){
    r.press=Math.min(1,r.press+dt*.75);
    r.parts.SpineInsert.visible=true;r.parts.SpineInsert.position.y=(1-r.press)*.16;
    if(r.press===1){r.item.archiveState='archived';pressPending=false;setPlayerView('closed');
      haptic('snap');emit('archiveComplete',{id:r.item.id});sync();}
  }else{
    r.parts.SpineInsert.visible=archived;r.parts.SpineInsert.position.y=0;
  }
  r.parts.SpineInsert.scale.setScalar(caseScale);r.parts.CenterHub.visible=archived;
  r.root.visible=playerMode?selected:(Math.abs(d)<=3.4);
  const edgeAlpha=selected?(state.theme==='light'?.22:.28):(state.theme==='light'?.10:.14);
  r.edges.forEach(edge=>{edge.material.opacity=edgeAlpha;});
}
function frame(ms){
  const dt=lastTime?Math.min((ms-lastTime)/1000,.065):.016;lastTime=ms;
  const isPlayer=state.mode==='player'||state.mode==='lyrics';
  motion.player=ease(motion.player,isPlayer?1:0,dt,5);
  motion.lyrics=ease(motion.lyrics,state.mode==='lyrics'?1:0,dt,5);
  motion.depth=ease(motion.depth,state.backdropDepth,dt,7);
  motion.shelf=ease(motion.shelf,(state.mode==='player'?state.collectionMode:state.mode)==='shelf'?1:0,dt,6);
  motion.orbitX=ease(motion.orbitX,motion.targetX,dt,8);motion.orbitY=ease(motion.orbitY,motion.targetY,dt,8);
  if(!drag){state.scroll=ease(state.scroll,state.active,dt,7);state.scrollVelocity*=Math.exp(-dt*6);}
  if(Math.round(state.scroll)!==lastTick){lastTick=Math.round(state.scroll);haptic('tick');}
  records.forEach((r,i)=>animateRecord(r,i,dt,ms*.001));
  if(state.playing&&state.mode==='player'){
    state.elapsed+=dt;if(state.elapsed>=item().duration){state.elapsed=0;setPlaying(false);emit('ended',{id:item().id});}
  }
  const r=records[state.active];
  r.root.getWorldPosition(focusPosition);viewPosition.copy(focusPosition).applyMatrix4(camera.matrixWorldInverse);
  transitioning=motion.player>.002&&motion.player<.998||Math.abs(state.scroll-state.active)>.002||
    Math.abs(motion.shelf-((state.mode==='player'?state.collectionMode:state.mode)==='shelf'?1:0))>.002||
    Math.abs(r.eject-(isPlayer&&state.playerView==='metallic'?1:0))>.002||
    Math.abs(r.open-(isPlayer&&state.playerView!=='closed'?1:0))>.002||Math.abs(motion.lyrics-(state.mode==='lyrics'?1:0))>.002||Math.abs(motion.depth-state.backdropDepth)>.002;
  transitioning ||= records.some(record=>record.root.visible&&!record.settled);
  settledFrames=transitioning?0:settledFrames+1;
  ui.draw(state,item());
  // 移动端直接硬件渲染主场景保 60-120fps，跳过高带宽 16-tap 全屏后处理拷贝
  renderer.render(scene,camera);
  frames++;animationId=requestAnimationFrame(frame);
}

async function init(){
  try{
    const gltf=await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),'');
    makeRecord=createRecordFactory(gltf.scene,renderer);setItems(items);
    state.lyrics=[
      ['00:00','Neon spills across the empty avenue'],['00:18','A silver echo circles through the room'],
      ['00:36','The city keeps its quiet after hours'],['00:54','Your shadow moves beneath the blue'],
      ['01:12','Slow lights are turning into morning'],['01:26','I keep the night in fragments of you'],
      ['01:44','The record glows against the dark'],['02:02','A distant signal finds its way back'],
      ['02:20','Every small reflection starts to shimmer'],['02:38','And all the streets begin to breathe'],
      ['02:56','We drift where all the colors meet'],['03:14','The last note hangs above the rooftops'],
      ['03:32','A softer world comes into view'],['03:50','The needle turns, the sky turns silver'],
      ['04:08','One more slow orbit around you'],['04:26','Until the room is still again'],
    ].map(([stamp,text],i)=>({time:i*17,text}));
    state.activeLyricIndex=5;
    ui.theme(state.theme);state.ready=true;
    const loading=document.querySelector('#loading');loading.style.opacity=0;setTimeout(()=>loading.remove(),450);
    emit('ready',{version:1,webgl2:true});animationId=requestAnimationFrame(frame);
  }catch(e){errors.push(e.message);document.querySelector('#loading span').textContent=e.message;emit('error',{message:e.message});}
}
init();
