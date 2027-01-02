// Use the gallery's Runner, controller and WebAssembly engine. Reuse only
// the Python runtime, model memory and shared base scene across reset calls.
import {start} from '../nero/chrome.mjs';
import {writeFileSync,appendFileSync} from 'node:fs';
const browser=await start();
const base=process.env.BASE||'http://127.0.0.1:4322/';
const out=process.env.OUT||'chrome-sg.jsonl';
const slots=process.argv.slice(2);
try{
  const page=await browser.newPage();
  await page.goto(new URL('lab/worker.js',base).href,{waitUntil:'commit'});
  await page.evaluate(async()=>{
    const {policy}=await import('./sharpa-general/index.js');
    const {loadFile}=await import('./sharpa/world.js');
    [window.python,window.shared]=await Promise.all([policy(),loadFile('scene.bin')]);
  });
  writeFileSync(out,'');
  for(const slot of slots.length?slots:Array.from({length:10},(_,k)=>'D'+String(k+1).padStart(2,'0'))){
    const rows=await page.evaluate(async({slot,count,fast})=>{
      const {load}=await import('./sharpa-general/index.js');
      const {Runner}=await import('./runner.js');
      let checks=[];
      const task=await load({options:{slot,fast},shared:window.shared,python:window.python,
        observe(w){
          const ms=w.state().steps;
          if([0,10,100,500,1000,1500].includes(ms)){
            checks.push({ms,qpos:Array.from(w.q),targets:Array.from(w.cmd)});
          }
        }});
      const runner=new Runner(task),rows=[];
      for(let pose=1;pose<=count;pose++){
        checks=[];
        runner.reset({pose});
        while(!runner.done)runner.advance(.5,1);
        const {status,steps,h,fz,touch,off,missing}=task.detail().waveInfo;
        rows.push({row:(Number(slot.slice(1))-1)*25+pose,slot,pose,status,steps,mm:h*1000,
          fz,touch,off,missing,checks,fast:task.visual.fast});
      }
      return rows;
    },{slot,count:Number(process.env.POSES||25),fast:process.env.SCALAR?false:undefined});
    appendFileSync(out,rows.map(r=>JSON.stringify(r)+'\n').join(''));
    console.log(slot,rows.filter(r=>r.status==='review').length,'/',rows.length,rows[0].steps);
  }
}finally{await browser.close()}
