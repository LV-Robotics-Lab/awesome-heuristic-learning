import {onset,duration,difference,weather} from './wind.mjs?v=wind1';
import {failure,status} from './events.js?v=wind1';

const pct=u=>u==null?'—':((1+u)*50).toFixed(2)+'%';
const fill=(el,u)=>el.style.width=(u==null?0:(1+u)*50)+'%';
const put=(e,s)=>{if(e.textContent!==s)e.textContent=s;};
export function windView($,t){
  const pilot=$('[data-side=pilot]'),tape=$('[data-side=tape]'),ui=$('.ar-switch'),badge=$('.ar-peer');
  const sense=$('.ar-observe'),title=$('.ar-label'),level=$('.ar-wind'),bench=$('.air-race');
  const bars=Array.from(bench.querySelectorAll('.ar-gauge em'));
  const side=copy=>copy?t('Fixed','固定'):t('Feedback','闭环');
  function setup(pair){
    const on=!!pair;
    ui.hidden=badge.hidden=!on;title.hidden=on;sense.hidden=!!pair?.copying;
    for(const bar of bars)bar.hidden=!on;
    bench.classList.toggle('ar-paired',on);
    bench.dataset.stream=on?(pair.copying?'tape':'pilot'):'solo';
    for(const b of [pilot,tape]){
      b.setAttribute('aria-pressed',String(on&&pair.copying===(b===tape)));
      b.title=b===pilot?t('Follow the controller and inspect its commands','跟随闭环飞控并查看它的指令'):t('Follow the fixed commands and inspect the replay loop','跟随固定油门一侧并查看回放程序');
    }
    if(!on){
      for(const k of ['peer','air','gust','peerTick','gap'])delete bench.dataset[k];
    }
  }
  function hud(f,pair,motors){
    const {peer}=f,{s,k,done,gap,a}=peer;
    const {air,copying}=pair,opposite=side(!copying);
    const blowing=f.at>onset&&f.at<=onset+duration&&!!air.value;
    badge.classList.toggle('blowing',blowing);
    const err=done&&(failure(s[55],t)||(s[2]?status(s[2],t):t('End of tape','指令耗尽')));
    const words=done?opposite+' · '+err+' '+(k/100).toFixed(2)+' s':
      blowing?t('Gust ','侧风 ')+(air.value>0?'+':'')+air.value+' m/s':
      f.at<=onset?(air.value?t('Gust at 1.00 s','1.00 秒起风'):t('No gust','未加风')):
      t('Gap ','间距 ')+(gap*100).toFixed(1)+' cm';
    put(badge,words);
    Object.assign(bench.dataset,{gust:air.value,air:blowing?'pulse':'base',
      peer:done?(s[2]||'empty'):'flying',peerTick:k,gap:gap==null?'':gap.toFixed(6)});
    for(const [i,{el,bar,value,spin}]of motors.entries()){
      const u=f.orders[i],v=a&&u!=null?a[50+i]:null;
      const feedback=copying?v:u,fixed=copying?u:v;
      fill(bar,feedback);fill(bars[i],fixed);
      put(value,pct(feedback));put(spin,pct(fixed));
      el.title=side(false)+' '+pct(feedback)+' · '+side(true)+' '+pct(fixed);
      if(u!=null&&v!=null)el.title+=' · Δ '+(50*(feedback-fixed)).toFixed(5);
    }
  }
  function firstCorrection(race){
    const {other,air,copying}=race.pair;
    if(!air.value){race.to(onset+1,0);return;}
    for(let i=onset+1;i<other.frames.length&&i<=race.max;i++){
      race.to(i);
      const {state,trace}=race.current;
      if(difference(state,other.frames[i])){
        const op=copying?2001:1037;
        const n=trace.findIndex((x,j)=>!(j%6)&&x===op);
        if(n>=0)race.index=n/6;
        return;
      }
      if(race.done)return;
    }
  }
  return {pilot,tape,level,hud,setup,side,firstCorrection};
}

export function testBoth(rig,config,kind,pair){
  // Run until each arm terminates, independently of the visible cursor.
  const {air,base}=pair;
  return [false,true].map(copy=>{
    const {state}=rig.begin(config,kind);
    let peak=0,n=0;
    const gates=[];
    for(;;){
      weather(rig,air,n);
      const code=copy?rig.replay(base.frames[n+1].subarray(50,54)):rig.tick(),s=rig.raw();
      n++;
      if(s[54])gates.push(n);
      peak=Math.max(peak,3.6*Math.hypot(s[9],s[10],s[11]));
      if(code||copy&&n===base.end[0])return {copy,peak,gates,total:state[3]*state[4],elapsed:n,statusCode:code,cause:s[55]};
    }
  });
}
