import {hop} from './inputs.js';
import {signs} from './guide.js';

const title=side=>side?'B':'A';

function card(node,side,t,choose){
  const $=s=>node.querySelector(s),bars=$('.tv-band');
  const count=side?22:18,floor=Math.log(side?380:6e7);
  const strips=Array.from({length:count},()=>{
    const item=document.createElement('i');
    bars.append(item);
    return item;
  });
  node.onclick=()=>choose(side);
  let ceiling;
  return {
    setup(frames){ceiling=1e-4;for(const pair of frames)ceiling=Math.max(ceiling,...pair[side].bands.map(v=>v-floor))},
    paint(data,selected,visit){
      const {events,score,bands}=data;
      const done=!selected||visit===events.length-1;
      const [line,values]=events[selected?visit:events.length-1];
      let active=0;
      if(!side&&line>=6&&line<=9)active=values[0]-4+(line===9?1:0);
      else if(side?line>=5:line>=10)active=count;
      node.setAttribute('aria-pressed',String(selected));
      node.dataset.state=done?score>0?'speech':'quiet':'reading';
      for(let i=0;i<count;i++){
        const b=strips[i];
        const hz=(i+(side?3:4))*100/3,seen=i<active;
        b.title=hz.toFixed(1)+' Hz · '+(seen?bands[i].toFixed(3):'—');
        b.style.height=seen?Math.max(5,97*(bands[i]-floor)/ceiling)+'%':'3%';
        b.classList.toggle('tv-hot',seen&&i===active-1&&active<count);
      }
      $('.tv-verdict').textContent=done?(score>0?t('Speech','语音'):t('No speech','无语音')):t('Reading','计算中');
      const text=done?signs(score):'—';
      $('.tv-margin').textContent=text;
      const axis=$('.tv-axis i'),p=done?Math.min(50,Math.abs(score)*2.5):0;
      axis.style.left=(score<0?50-p:50)+'%';axis.style.width=p+'%';
      bars.ariaLabel=title(side)+' · '+active+'/'+count+' '+t('bands','个频带');
    }
  };
}

export function visual({panel,tr:t,signal},choose,go){
  const $=s=>panel.querySelector(s),zone=$('.tv-chart'),can=$('.tv-wave'),pin=$('.tv-pin');
  const cards=[...panel.querySelectorAll('.tv-card')].map((node,i)=>card(node,i,t,choose));
  const tracks=[...panel.querySelectorAll('.tv-track')];
  let pcm,frames,last=0;
  function draw(){
    if(!frames)return;
    const g=can.getContext('2d'),width=can.clientWidth,height=can.clientHeight;
    if(!width||!height)return;
    const dpr=Math.min(2,devicePixelRatio);
    can.width=Math.round(width*dpr);can.height=Math.round(height*dpr);g.scale(dpr,dpr);
    const div=width/frames.length;
    g.fillStyle='#28322f';
    for(let x=0;x<frames.length;x+=10)g.fillRect(x*div,0,1,height);
    let peak=1;
    for(const v of pcm)peak=Math.max(peak,Math.abs(v));
    const gap=width>370?2:1;
    for(let x=0;x<width;x+=gap+1){
      let amp=0,end=Math.floor((x+gap+1)/width*pcm.length);
      for(let i=Math.floor(x/width*pcm.length);i<end&&i<pcm.length;i++)amp=Math.max(amp,Math.abs(pcm[i]));
      const dy=Math.max(.75,amp/peak*.48*height);
      g.fillStyle='#d7e6dc';g.fillRect(x,height/2-dy,gap,2*dy);
    }
    paintPin();
  }
  function paintPin(){
    pin.style.width=Math.max(2,can.clientWidth/frames.length)+'px';
    pin.style.left=100*last/frames.length+'%';
  }
  const resize=new ResizeObserver(draw);resize.observe(can);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  function seek(e){
    const r=can.getBoundingClientRect();
    if(!frames||e.clientX<r.left||e.clientX>r.right)return;
    go(Math.min(frames.length-1,Math.floor((e.clientX-r.left)/r.width*frames.length)));
  }
  zone.onpointerdown=e=>{if(e.button===0){zone.setPointerCapture(e.pointerId);seek(e)}};
  zone.onpointermove=e=>{if(zone.hasPointerCapture(e.pointerId))seek(e)};
  zone.onkeydown=e=>{
    if(!frames||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    go(e.key==='Home'?0:e.key==='End'?frames.length-1:Math.min(frames.length-1,Math.max(0,last+(e.key==='ArrowRight'?1:-1))));
  };
  return {
    setup(audio,list){
      pcm=audio;frames=list;last=0;
      zone.setAttribute('aria-valuemax',frames.length);
      for(let side=0;side<2;side++){
        const bar=tracks[side];
        bar.replaceChildren();let begin=-1,n=0;
        for(let i=0;i<=frames.length;i++){
          if(frames[i]?.[side].score>0){if(begin<0)begin=i;n++}
          else if(begin>=0){
            const part=document.createElement('i');
            part.style.left=100*begin/frames.length+'%';part.style.width=100*(i-begin)/frames.length+'%';
            bar.append(part);begin=-1;
          }
        }
        bar.nextElementSibling.textContent=(n*.03).toFixed(2)+' s';
        cards[side].setup(frames);
      }
      draw();
    },
    paint(i,side,step){
      last=i;
      zone.setAttribute('aria-valuenow',i+1);paintPin();
      cards.forEach((card,k)=>card.paint(frames[i][k],k===side,step));
      $('.tv-clock').textContent=(hop*i/16)+'–'+(hop*(i+1)/16)+' ms';
    }
  };
}
