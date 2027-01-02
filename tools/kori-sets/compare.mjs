import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {pins,revision} from '../../docs/lab/kori-sets/engine.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const [dir,base='http://127.0.0.1:4325/']=process.argv.slice(2);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const p=await browser.newPage();
  await p.route('**/set-test',r=>r.fulfill({body:'<!doctype html><title>Console</title>',contentType:'text/html'}));
  await p.goto(new URL('set-test',base).href);
  const jobs=await p.evaluate(async quick=>{
    const {boot,inspect,methods,seeds}=await import('./lab/kori-sets/engine.js');
    const eng=await boot();
    window.measure=async args=>{
      const {events,info,archive,...out}=await eng.run(...args);
      const stat={frames:0,skips:0,flips:0,fusions:0},stops=new Set();
      let prior;
      for(const e of events){
        const {state,line,focus:i,args:[a,b,c],score,stack}=e;
        const view=inspect(info,state);
        if(score!==view.score||!stack.length)throw Error(args+' score '+line);
        if(out.task==='cover'){
          if([34,65,69,96,98].includes(line)&&view.lit!==info.n)throw Error('Coverage '+line);
          if(line===45&&view.lamps[a])throw Error('Lamps');
          if(line===50){
            if(info.fees[i]!==b||b<=c||!info.cols[i].includes(a)||out.mode!==5)throw Error('Filter');
            stat.skips++;
          }
          if(line===58&&(view.switches[i]||b!==info.fees[i]||!info.cols[i].some(j=>!view.lamps[j])))throw Error('Choose');
          if(line===20&&(!view.switches[i]||a!==info.fees[i]||info.n-view.lit!==b))throw Error('Add');
          if(line===25&&(view.switches[i]||info.n-view.lit!==b||e.phase===1&&b))throw Error('Remove');
        }else{
          if(line===55||line===46){
            const gain=info.adj[i].reduce((sum,[j,w])=>sum+(state[i]===state[j]?w:-w),0);
            if(gain!==(line===55?a:-a))throw Error('Gain');
            if(line===46){
              if(prior.focus!==i||score!==prior.score+a||state[i]===prior.state[i])throw Error('Flip');
              stat.flips++;
            }
          }
          if(line===103){
            if(prior.score+b!==score||b<0||state.reduce((k,d,j)=>k+(d!==prior.state[j]),0)!==a)throw Error('Fuse');
            stat.fusions++;
          }
        }
        prior=e;stat.frames++;stops.add(line);
      }
      return {...out,stat,stops:[...stops]};
    };
    return Object.keys(methods).flatMap(task=>(quick?eng.choices[task].slice(0,1):eng.choices[task])
      .flatMap(id=>(quick?seeds[task].slice(0,1):seeds[task])
        .flatMap(seed=>methods[task].map(mode=>[task,id,mode,seed]))));
  },!!process.env.QUICK);
  const rows=[];
  for(const args of jobs){
    try{rows.push(await p.evaluate(k=>window.measure(k),args))}
    catch(error){console.error(args);throw error}
    if(rows.length%12===0||process.env.QUICK)console.log('checked',args,rows.length,rows.at(-1).metrics,rows.at(-1).stat);
  }
  await writeFile(resolve(dir,process.env.QUICK?'quick.json':'browser.json'),JSON.stringify({revision,pins,browser:browser.version(),rows}));
}finally{
  await browser.close();
}
