import {tag} from '../program-view/view.js';
const sr=16000;
const seconds=n=>(n/sr).toFixed(3)+' s';

function contour(hz,lo,hi){
  const path=hz.map((h,i)=>(i?'L':'M')+(3+i/(hz.length-1)*94).toFixed(1)+' '+(44-40*(h-lo)/(hi-lo)).toFixed(1)).join('');
  const y=h=>(44-40*(h-lo)/(hi-lo)).toFixed(1);
  return '<svg aria-hidden="true" viewBox="0 0 100 48" preserveAspectRatio="none">'+
    '<path d="M0 24 H100" stroke="currentColor" stroke-opacity=".18" stroke-dasharray="3 4"/>'+
    '<path d="'+path+'" stroke="currentColor" stroke-width="2.3" vector-effect="non-scaling-stroke" fill="none"/>'+
    [0,hz.length-1].map((i,j)=>'<circle r="2.8" cx="'+(j?97:3)+'" cy="'+y(hz[i])+'" fill="currentColor"/>').join('')+'</svg>';
}

export function monitor({$,t,signal}){
  const tiles=$('.sp-tiles'),play=$('.sp-play'),clock=$('.sp-clock'),msg=$('.sp-message'),unit=$('.sp-unit'),metric=$('.sp-metrics output');
  const canvas=$('.sp-signal canvas'),ctx=canvas.getContext('2d');
  let audio,source,frame,current,selected=-1,levels=[],buttons=[],lastPos=0;
  function clockAt(pos){
    lastPos=pos;
    clock.textContent=current?.samples?(current.last?seconds(pos)+' / ':'')+seconds(current.samples)+' · 16 kHz':'16 kHz · PCM';
  }
  function draw(pos=lastPos){
    const scale=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(canvas.clientWidth*scale);canvas.height=Math.round(canvas.clientHeight*scale);
    ctx.scale(scale,scale);
    const w=canvas.clientWidth,h=canvas.clientHeight,n=current?.samples||1;
    for(const [i,p] of (current?.parts||[]).entries()){
      if(!current.samples)break;
      ctx.fillStyle=i===selected?'#ff915922':i%2?'#9edfc10a':'#9edfc111';
      ctx.fillRect(p.start*w/n,0,(p.end-p.start)*w/n,h);
    }
    ctx.fillStyle='#415048';ctx.fillRect(0,h/2,w,1);
    const p=source?pos*w/n:-1;
    for(let x=0;x<w;x+=3){
      const a=Math.floor(x*levels.length/w),b=Math.min(levels.length,Math.ceil((x+3)*levels.length/w));
      let peak=0;
      for(let k=a;k<b;k++)peak=Math.max(peak,levels[k]);
      ctx.fillStyle=x<p?'#ff995e':'#9cdebc';
      if(peak>0)ctx.fillRect(x,(1-peak)*h/2,2,Math.max(2,peak*h));
    }
    if(p>=0){ctx.fillStyle='#ff995e';ctx.fillRect(p,0,2,h)}
  }
  const watch=new ResizeObserver(()=>draw());watch.observe(canvas);
  function select(i){
    if(selected===i)return;
    selected=i;
    buttons.forEach((el,j)=>el.classList.toggle('is-hot',j===i));
    const b=buttons[i];
    if(b){
      const diff=b.getBoundingClientRect().left-tiles.getBoundingClientRect().left;
      if(diff<0||diff+b.offsetWidth>tiles.clientWidth)tiles.scrollLeft+=diff+(b.offsetWidth-tiles.clientWidth)/2;
    }
  }
  function stop(){
    cancelAnimationFrame(frame);
    if(source){source.onended=null;source.stop();source.disconnect();source=null}
    play.textContent='▶  '+t('Listen','试听');
    clockAt(0);select(-1);draw();
  }
  signal.addEventListener('abort',()=>{stop();audio?.close();watch.disconnect()},{once:true});
  function listen(i=-1){
    const e=current;
    if(!e?.audio)return;
    stop();
    const part=e.parts[i],from=part?.start||0,to=part?.end||e.samples;
    const fail=()=>{if(current===e&&!signal.aborted){stop();msg.textContent=t('Audio unavailable.','无法播放音频。')}};
    try{
      audio??=new AudioContext();
      audio.resume().catch(fail);
      const buffer=audio.createBuffer(1,e.samples,sr);
      const data=buffer.getChannelData(0);
      for(let j=0;j<e.samples;j++)data[j]=e.audio[j]/32768;
      source=audio.createBufferSource();source.buffer=buffer;source.connect(audio.destination);
      const start=audio.currentTime;
      source.onended=stop;
      source.start(start,from/sr,(to-from)/sr);
      play.textContent='■  '+t('Stop','停止');
      function tick(){
        if(!source)return;
        const n=Math.min(to,from+Math.round((audio.currentTime-start)*sr));
        select(e.parts.findIndex(x=>x.start<=n&&x.end>n));
        clockAt(n);draw(n);frame=requestAnimationFrame(tick);
      }
      tick();
    }catch{fail()}
  }
  play.onclick=()=>source?stop():listen();
  function paint(e,config){
    if(current===e&&e)return;
    current=e;
    stop();levels=[];buttons=[];tiles.replaceChildren();
    play.disabled=!e?.audio;
    msg.textContent=!config?t('Enter a phrase to synthesize.','输入短句即可合成。'):e?.last?
      t('Select a tile to hear one unit.','点击音节块可单独试听。'):e?.samples?t('Rendering samples…','正在生成采样…'):t('Building the pronunciation…','正在生成读音…');
    const parts=e?.parts||[];
    unit.textContent=e?.change?t('Substitute','替换')+' · '+e.change:
      t('Pitch controls','音高控制')+(e?.focus?' · '+e.focus:'');
    metric.textContent='';
    if(!parts.length){
      const caption=e?.pos===3?'B = '+e.value:e?.pos===124||e?.change?e.value:config?.text;
      tag(tiles,'span','sp-placeholder',caption||'…');
      draw();return;
    }
    const values=parts.flatMap(p=>p.pitch),lo=Math.floor(Math.min(...values)/10)*10-10,hi=Math.ceil(Math.max(...values)/10)*10+10;
    metric.textContent=lo+'–'+hi+' Hz';
    const oldScroll=tiles.scrollLeft;
    for(const [i,p] of parts.entries()){
      const b=tag(tiles,'button','sp-tile');
      b.disabled=!e.audio;
      b.onclick=()=>listen(i);
      const row=tag(b,'span','sp-token');
      tag(row,'b','',p.label);
      tag(row,'span','',p.tone?'T'+p.tone:(p.stress?t('stress','重音'):'EN'));
      tag(b,'span','sp-contour').innerHTML=contour(p.pitch,lo,hi);
      tag(b,'small','',Math.round((p.end-p.start)/16)+' ms');
      b.title=seconds(p.start)+' – '+seconds(p.end);
      buttons.push(b);
    }
    tiles.scrollLeft=oldScroll;
    if(!e.last)select(e.index??parts.length-1);
    if(e.audio){
      for(let i=0;i<e.samples;i+=32){
        let v=0;
        for(let j=i;j<i+32&&j<e.samples;j++)v=Math.max(v,Math.abs(e.audio[j]));
        levels.push(v);
      }
    }else if(e.samples){
      levels=Array(Math.ceil(e.samples/32)).fill(0);
      for(const p of parts)if(p.signal)levels.splice(p.start/32,p.signal.length,...p.signal);
    }
    const peak=Math.max(.0001,...levels);
    levels=levels.map(v=>.92*v/peak);
    draw();
  }
  return {paint,error(text){paint(null,null);msg.textContent=text}};
}
