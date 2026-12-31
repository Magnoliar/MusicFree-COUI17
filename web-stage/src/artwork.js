import * as THREE from 'three';

const demoItems = [
  ['Faint signals','MIRA','cedar',2020,'archived'],
  ['Terra forma','STUDIO NORTH','rust',2021,'archived'],
  ['Soft focus','ELIO','blue',2022,'streaming'],
  ['Quiet architecture','AEON','sand',2023,'archived'],
  ['Low orbit','SILVA','violet',2024,'archived'],
  ['After hours','SORA','blue',2026,'archived'],
  ['Desert radio','INLAND','rust',2025,'archived'],
  ['Glass garden','FEN','cedar',2024,'streaming'],
  ['Parallel lines','FORM','sand',2023,'archived'],
  ['Velvet sky','LUMA','violet',2022,'archived'],
  ['Still life','NOON','sand',2021,'archived'],
  ['Blue distance','AKI','blue',2020,'archived'],
].map(([title, artist, palette, year, archiveState], i) => ({
  id:`mf-${String(i+1).padStart(3,'0')}`, title, artist, palette, year, archiveState,
  duration:272+i*7, format:'FLAC',
}));
const palettes = {
  blue:['#194bff','#071231','#78dcff'],
  rust:['#ff4b24','#40102b','#ffbc25'],
  cedar:['#b9f027','#063d42','#15bfa6'],
  sand:['#ffbd2d','#7e2351','#ffe9a1'],
  violet:['#c143ff','#271553','#ff75ab'],
};

function random(seed) {
  let state = seed + 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
function canvas(w,h=w) {
  const c=document.createElement('canvas'); c.width=w;c.height=h;
  return [c,c.getContext('2d')];
}
function texture(c) {
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  // GLB 导出时已将 V 转为图像自顶向下的约定，上传时不再翻转。
  t.flipY=false;
  t.anisotropy=4;return t;
}
function cover(item,index) {
  const [c,g]=canvas(768), rng=random(index+91);
  const p=palettes[item.palette] || palettes.blue;
  const grad=g.createLinearGradient(0,0,500,768);
  grad.addColorStop(0,p[0]);grad.addColorStop(.58,p[2]);grad.addColorStop(1,p[1]);
  g.fillStyle=grad;g.fillRect(0,0,768,768);
  // 原创色场与几何版画，每张专辑使用不同构图。
  const sun=g.createRadialGradient(520,265,0,520,265,235);
  sun.addColorStop(0,'#ffffff90');sun.addColorStop(1,'#ffffff00');
  g.fillStyle=sun;g.fillRect(0,0,768,768);
  for(let layer=0;layer<9;layer++){
    g.beginPath();g.moveTo(0,768);
    for(let x=0;x<=776;x+=8){
      const y=380+layer*38+60*Math.sin(x/270+index*.8+layer*.34)+23*Math.sin(x/100+layer*.4);
      g.lineTo(x,y);
    }
    g.lineTo(768,768);g.closePath();g.fillStyle=p[1];g.globalAlpha=.07+layer*.022;g.fill();
  }
  g.globalAlpha=1;
  g.save();g.translate(395,354);g.rotate(-.27+index*.07);
  for(let j=0;j<7;j++){
    g.beginPath();g.ellipse(0,0,144+j*12,194+j*7,0,0,Math.PI*2);
    g.strokeStyle=`rgba(255,255,255,${.21-j*.018})`;g.lineWidth=.8;g.stroke();
  }g.restore();
  g.save();g.translate(384,384);g.rotate(index*.47-.3);
  g.globalCompositeOperation='screen';g.fillStyle=p[0];
  if(index%3===0){
    for(let j=0;j<6;j++){g.globalAlpha=.7-j*.07;g.fillRect(-320+j*90,-270,34,580-j*38);}
  }else if(index%3===1){
    g.globalAlpha=.85;g.beginPath();g.arc(70,-45,225,0,Math.PI*2);g.fill();
    g.globalCompositeOperation='multiply';g.fillStyle=p[1];g.beginPath();g.arc(-60,90,190,0,Math.PI*2);g.fill();
  }else{
    g.globalAlpha=.85;g.fillStyle=p[2];g.beginPath();g.moveTo(-340,190);g.lineTo(90,-300);g.lineTo(325,250);g.closePath();g.fill();
    g.globalCompositeOperation='multiply';g.fillStyle=p[0];g.fillRect(-300,-110,650,150);
  }
  g.restore();
  const image=g.getImageData(0,0,768,768);
  for(let i=0;i<image.data.length;i+=4){const n=(rng()-.5)*12;
    image.data[i]+=n;image.data[i+1]+=n;image.data[i+2]+=n;}
  g.putImageData(image,0,0);
  g.fillStyle='#ffffff';g.font='600 64px Arial';g.letterSpacing='-2px';g.textAlign='center';
  const words=item.title.toUpperCase().split(' ');
  words.forEach((s,i)=>g.fillText(s,384,190+i*66,550));
  g.letterSpacing='2px';g.font='16px monospace';g.fillText(item.artist,384,600);
  g.font='14px monospace';g.fillText(`MF / ${String(index+1).padStart(3,'0')}`,384,636);
  return texture(c);
}
function spine(item,index) {
  const [c,g]=canvas(160,1536), rng=random(index+3);
  g.fillStyle='#dddcd0';g.fillRect(0,0,160,1536);
  for(let i=0;i<14000;i++){
    g.fillStyle=`rgba(62,55,42,${rng()*.13})`;g.fillRect(rng()*160,rng()*1536,1+rng()*3,1+rng()*12);
  }
  const edge=g.createLinearGradient(0,0,160,0);
  edge.addColorStop(0,'#3f403c88');edge.addColorStop(.15,'#ffffff22');
  edge.addColorStop(.8,'#ffffff00');edge.addColorStop(1,'#302f2a66');
  g.fillStyle=edge;g.fillRect(0,0,160,1536);
  g.save();g.translate(110,40);g.rotate(Math.PI/2);
  g.fillStyle='#343630';g.font='bold 57px Arial';g.fillText(item.artist,0,0,570);
  g.fillStyle='#b44d39';g.fillRect(640,-22,62,3);
  g.font='49px Arial';g.fillStyle='#55574e';g.fillText(item.title,850,0,570);g.restore();
  g.fillStyle='#66665f';g.font='19px monospace';g.save();g.translate(62,810);g.rotate(Math.PI/2);
  g.fillText(`MF-${String(index+1).padStart(3,'0')}`,0,0);g.restore();
  return texture(c);
}
function etched(item,index) {
  const [c,g]=canvas(1536);g.clearRect(0,0,1536,1536);
  g.fillStyle='#10202a';g.textAlign='center';g.textBaseline='middle';
  const title=item.title;const angle=Math.min(1.95,title.length*.12);
  g.font=`bold ${title.length>16?103:124}px Arial`;
  const widths=[...title].map(ch=>g.measureText(ch).width), sum=widths.reduce((a,b)=>a+b,0);
  let cursor=-angle/2;
  for(let i=0;i<title.length;i++){
    const advance=widths[i]/sum*angle, a=cursor+advance/2;
    g.save();g.translate(768+Math.sin(a)*535,768-Math.cos(a)*535);g.rotate(a);
    g.fillText(title[i],0,0);g.restore();cursor+=advance;
  }
  g.font='24px Arial';g.letterSpacing='9px';g.fillText(item.artist,768,430);g.letterSpacing='0px';
  g.textAlign='left';g.font='bold 16px monospace';
  [`MF-${String(index+1).padStart(3,'0')}`,item.format || 'FLAC','STEREO','44.1 kHz'].forEach((s,i)=>g.fillText(s,180,704+i*24));
  g.textAlign='right';g.font='bold italic 33px Arial';g.fillText('compact',1350,715);g.font='bold italic 53px Arial';g.fillText('disc',1350,758);
  const rng=random(index+10);let x=640;
  while(x<894){const w=2+Math.floor(rng()*5);g.fillRect(x,1260,w,37);x+=w+2+Math.floor(rng()*4);}
  g.font='16px monospace';g.textAlign='center';g.fillText(`${item.year}    /    ${item.format || 'FLAC'}    /    MF ARCHIVE`,768,1340);
  g.beginPath();g.arc(768,1120,51,0,Math.PI*2);g.lineWidth=14;g.strokeStyle='#142630';g.stroke();
  return texture(c);
}
function scratches() {
  const [c,g]=canvas(512), rng=random(842);
  g.fillStyle='#808080';g.fillRect(0,0,512,512);
  for(let i=0;i<1750;i++){
    const x=rng()*512,y=rng()*512;
    g.strokeStyle=`rgba(${rng()>.5?'225,225,225':'40,40,40'},${.05+rng()*.13})`;
    g.lineWidth=.35;g.beginPath();g.moveTo(x,y);g.lineTo(x+2+rng()*21,y+rng()*3);g.stroke();
  }
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;
  return t;
}
function createArtwork(item,index) {
  return {cover:cover(item,index),spine:spine(item,index),etched:etched(item,index)};
}
export { demoItems, createArtwork, scratches, palettes };
