// Run with a local preview in another terminal. One real gallery worker at a time.
import {start} from '../nero/chrome.mjs';
import {writeFileSync} from 'node:fs';
const browser=await start();
const out={};
try{
  const page=await browser.newPage();
  const base=process.env.BASE||'http://127.0.0.1:4322/';
  await page.goto(new URL('lab/worker.js',base).href,{waitUntil:'commit'});
  page.on('pageerror',e=>console.error(e.message));
  const cases=process.argv.slice(2);
  if(!cases.length)for(const policy of ['closed_loop','open_loop']){
    for(const skill of ["balls_40","balls_34","pen","bulb","bulb_thin","bulb_thick","bulb_stiff"])cases.push([skill,policy,'nominal',0].join('/'));
  }
  if(!process.argv.slice(2).length)cases.push("cube/closed_loop/nominal/0");
  for(const key of cases){
    const [skill,policy,world,seed]=key.split('/');
    console.log('Running',key);
    out[key]=await page.evaluate(async options=>{
      const worker=new Worker(location.href,{type:'module'});
      try{
        const act=(action,extra={})=>new Promise((ok,no)=>{
          worker.onerror=e=>no(Error(e.message));
          worker.onmessage=({data:s})=>s.error?no(Error(s.error)):ok(s);
          worker.postMessage({action,...extra});
        });
        const first=await act('start',{options,id:'code2control',zh:false});
        if(!first.c2||!first.raw||first.lines.length!==first.guide.notes.length||!first.shapes.length)
          throw Error('Missing code, geometry or guide');
        const frames=[],events=new Set(),calls=new Set();
        let s=first,substep=0;
        while(!s.done){
          const {phase}=s.c2;
          events.add(phase);
          for(const {path} of s.trace.ops.at(-1)?.calls??[])calls.add(path);
          if(phase==='step')substep++;
          if(phase==='tick'){
            const {trial:k,joints,xyz,second,goal}=s.c2;
            if(substep!==4*k||Math.abs(parseFloat(s.time)-.02*k)>.0001)throw Error('Physics lost sync');
            const q=[...joints,...xyz,...(second??[])];
            frames.push({k,q,u:Array.from(goal)});
            if(k===20)break;
          }
          s=await act('step');
        }
        const score=await act('finish');
        if(!score.done||!score.c2.score||score.c2.phase!=='result')throw Error('Trial did not complete');
        if(options.skill==='cube'){
          const a=first.c2.stickers,b=score.c2.stickers;
          if(a.length!==54||new Set(a).size!==6||a.every((v,i)=>v===a[9*Math.floor(i/9)+4]))throw Error('Bad scramble');
          if(score.c2.score.success&&!b.every((v,i)=>v===b[9*Math.floor(i/9)+4]))throw Error('Unsolved stickers');
        }
        const reset=await act('reset');
        if(reset.time!==first.time||reset.c2.phase!==first.c2.phase||reset.c2.steps!==first.c2.steps||
          JSON.stringify(reset.c2.xyz)!==JSON.stringify(first.c2.xyz)||
          JSON.stringify(reset.c2.stickers)!==JSON.stringify(first.c2.stickers))throw Error('Reset not reproducible');
        if(![...calls].some(k=>k.includes('mj_step'))||!calls.has('tick › Policy.act'))
          throw Error('Missing real command or solver calls');
        return {score:score.c2.score,plans:score.c2.plans,steps:score.c2.steps,frames,
          events:[...events],camera:first.camera,geometry:first.shapes.length};
      }finally{worker.terminate()}
    },{skill,policy,world,seed:+seed});
    console.log(out[key].score);
    writeFileSync(process.env.OUT||'browser.json',JSON.stringify(out)+'\n');
  }
}finally{await browser.close()}
