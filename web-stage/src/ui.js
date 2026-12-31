const $=s=>document.querySelector(s);
const time=seconds=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
function createUI(actions) {
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>actions.mode(b.dataset.mode));
  document.querySelectorAll('[data-space]').forEach(b=>b.onclick=()=>actions.space(b.dataset.space));
  document.querySelectorAll('[data-library]').forEach(b=>b.onclick=()=>actions.library(b.dataset.library));
  document.querySelectorAll('[data-sort]').forEach(b=>b.onclick=()=>actions.sort(b.dataset.sort));
  $('#search').onclick=actions.search;$('#settings').onclick=actions.settings;$('#drawer').onclick=actions.drawer;
  let drawerStart=0;$('#drawer').onpointerdown=e=>{drawerStart=e.clientY;};$('#drawer').onpointerup=e=>{if(drawerStart-e.clientY>28)actions.drawer();};
  $('#enter').onclick=()=>actions.mode('player');$('#back').onclick=actions.back;
  $('#lyrics-expand').onclick=actions.fullLyrics;$('#lyrics-shortcut').onclick=actions.fullLyrics;$('#lyrics-back').onclick=actions.closeLyrics;
  $('#prev').onclick=()=>actions.step(-1);$('#next').onclick=()=>actions.step(1);
  $('#prev-track').onclick=()=>actions.skip(-1);$('#next-track').onclick=()=>actions.skip(1);
  $('#play').onclick=actions.play;$('#favorite').onclick=actions.favorite;$('#route').onclick=actions.route;
  $('#more').onclick=actions.more;$('#queue').onclick=actions.queue;$('#similar').onclick=actions.similar;
  $('#translation').onclick=()=>actions.translation();$('#lyric-search').onclick=actions.lyricSearch;
  let lyricStart=null;
  $('#liner').onpointerdown=e=>{lyricStart=e.clientY;};
  $('#liner').onpointerup=e=>{if(lyricStart!==null&&Math.abs(e.clientY-lyricStart)>12)actions.lyricStep(Math.round((lyricStart-e.clientY)/25));lyricStart=null;};
  $('#liner').onwheel=e=>{e.preventDefault();actions.lyricStep(Math.sign(e.deltaY));};
  let fullStart=null;
  $('#full-lines').onpointerdown=e=>{fullStart=e.clientY;};
  $('#full-lines').onpointerup=e=>{if(fullStart!==null&&Math.abs(e.clientY-fullStart)>12)actions.lyricStep(Math.round((fullStart-e.clientY)/28));fullStart=null;};
  $('#full-lines').onwheel=e=>{e.preventDefault();actions.lyricStep(Math.sign(e.deltaY));};
  $('#waveform').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);actions.seekAt(e.currentTarget,e.clientX);};
  $('#waveform').onpointermove=e=>{if(e.buttons)actions.seekAt(e.currentTarget,e.clientX);};
  $('#waveform').onpointerup=actions.seekCommit;
  $('#waveform').onkeydown=e=>{if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){e.preventDefault();actions.seekKey(e.key);}};
  const ticks=$('#ticks'),wave=$('#waveform');
  function size(c){const rect=c.getBoundingClientRect(),dpr=Math.min(devicePixelRatio,2);const w=Math.round(rect.width*dpr),h=Math.round(rect.height*dpr);if(c.width!==w||c.height!==h){c.width=w;c.height=h;}return [c.getContext('2d'),rect.width,rect.height,dpr];}
  function renderLines(target,lyrics,index,full){
    target.replaceChildren();
    if(!lyrics?.length){
      ['Desert radio','Glass garden','Parallel lines','Velvet sky','Still life','Blue distance'].forEach((title,i)=>{
        const row=document.createElement('button');row.className='lyric-row';row.textContent=title;row.onclick=()=>actions.step(i%2?1:-1);target.append(row);
      });return;
    }
    const start=Math.max(0,index-5),end=Math.min(lyrics.length,index+6);
    for(let i=start;i<end;i++){
      const line=lyrics[i],row=document.createElement('button');row.className='lyric-row';row.classList.toggle('active',i===index);
      row.style.setProperty('--distance',Math.abs(i-index));row.textContent=typeof line==='string'?line:(line.text||'');
      if(typeof line==='object')row.onclick=()=>actions.seekTo(Number(line.time)||0);target.append(row);
    }
    if(full)target.style.setProperty('--lyric-index',String(index));
  }
  return {
    theme(theme){document.documentElement.dataset.theme=theme;},
    update(state,item){
      const player=state.mode==='player'||state.mode==='lyrics';$('#collection-ui').hidden=player;$('#modes').hidden=player;$('#player-ui').hidden=!player;
      $('header').hidden=player;
      document.body.classList.toggle('lyrics-mode',state.mode==='lyrics');
      $('#library-options').hidden=player||state.space!=='library';$('#full-lyrics').hidden=state.mode!=='lyrics';$('.player-bottom').hidden=state.mode==='lyrics';$('#liner').hidden=state.mode==='lyrics';$('#back').hidden=state.mode==='lyrics';
      document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===state.collectionMode)));
      document.querySelectorAll('[data-space]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.space===state.space)));
      document.querySelectorAll('[data-library]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.library===state.libraryKind)));
      document.querySelectorAll('[data-sort]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sort===state.scaleSort)));
      $('#index').textContent=String(state.active+1).padStart(2,'0');$('#total').textContent=String(state.count).padStart(2,'0');
      const idxText=`${String(state.active+1).padStart(2,'0')} / ${String(state.count).padStart(2,'0')}`;
      $('#artist').textContent=item.artist;$('#catalog').textContent=item.quality||item.format||idxText;$('#year').textContent=item.year;
      $('#album').textContent=item.title;$('#album').classList.toggle('long',item.title.length>16);
      $('#player-title').textContent=item.title;$('#player-artist').textContent=`${item.artist} / ${item.year}`;
      $('#duration').textContent=time(item.duration);$('#route').textContent=item.quality||item.format||'在线';
      $('#favorite').textContent=state.favorite?'♥':'♡';$('#favorite').classList.toggle('selected',state.favorite);
      $('#play').setAttribute('aria-label',state.playing?'暂停':'播放');$('#play path').setAttribute('d',state.playing?'M7 5H10V19H7ZM14 5H17V19H14Z':'M8 5L19 12L8 19Z');
      renderLines($('#liner-lines'),state.lyrics,state.activeLyricIndex,false);renderLines($('#full-lines'),state.lyrics,state.activeLyricIndex,true);
    },
    draw(state,item){
      const light=state.theme==='light';
      if(state.mode!=='player'&&state.mode!=='lyrics'){
        const [g,w,h,dpr]=size(ticks);g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
        const spacing=40,offset=(state.scroll-state.active)*spacing;
        for(let i=-16;i<=16;i++){const x=w/2+i*spacing/5-offset,curve=9*Math.pow((x-w/2)/(w/2),2),major=i%5===0,center=i===0;
          g.strokeStyle=center?(light?'#222b20':'#d8ed9c'):(light?'#c3c6c0':'#3e413c');g.beginPath();g.moveTo(x,49-curve);g.lineTo(x,49-curve-(major?12:5));g.stroke();
          if(major){const n=state.active+i/5;if(n>=0&&n<state.count){g.fillStyle=center?(light?'#1a2017':'#f1f1e8'):(light?'#9c9f96':'#6d7268');g.textAlign='center';g.font='9px monospace';g.fillText(String(n+1).padStart(2,'0'),x,24-curve);}}
        }
        g.strokeStyle=light?'#e2e4df':'#252823';g.beginPath();for(let x=0;x<=w;x+=2)g.lineTo(x,50-9*Math.pow((x-w/2)/(w/2),2));g.stroke();
      }else if(state.mode==='player'){
        const [g,w,h,dpr]=size(wave);g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);const progress=state.elapsed/item.duration;
        for(let x=2;x<w;x+=3.5){const amp=2+Math.floor((.5+.5*Math.sin(x*.071+1.4)*Math.cos(x*.17))*(4+Math.sin(x*.034)*2));g.fillStyle=x/w<progress?(light?'#202b21':'#e1edb2'):(light?'#a1a79e':'#636b60');for(let j=-amp;j<=amp;j++)g.fillRect(x,h/2+j*2.7,1.5,1.5);}
        $('#elapsed').textContent=time(state.elapsed);wave.setAttribute('aria-valuenow',String(Math.round(progress*100)));
      }
    },
  };
}
export { createUI };

