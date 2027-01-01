// Compare the sensor, action, integrator and acceptance rule independently.
// A fresh browser rollout supplies the same inputs to each native component.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {endianness} from 'node:os';
const {chromium}=createRequire(import.meta.url)('playwright');
const here=fileURLToPath(new URL('.',import.meta.url));
const [url,build,dest=join(here,'paired.csv')]=process.argv.slice(2);
const expected=readFileSync(join(here,'results.csv'),'utf8').trim().split('\n').slice(1).map(x=>x.split(','));
const host=new URL('lab/flight-lab/',url);
assert(['localhost','127.0.0.1','[::1]'].includes(host.hostname));
assert.equal(endianness(),'LE');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--disable-gpu','--renderer-process-limit=1','--disable-extensions']});
const columns=['obs','action','x','v','q','rates','motors'];
const title=['suite','seed','policy','ticks','committed','judge_changes',
  ...columns.flatMap(group=>['changes','first','peak','over01'].map(metric=>group+'_'+metric))];
const packed=[title.join(',')];
const math=process.argv[5]?[]:null;
try{
  const page=await browser.newPage();
  const root=host.href+'pair.html';
  await page.route('**/*',async r=>{
    const request=r.request();
    if(request.url()===root)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Controlled comparison</title>'});
    if(request.url()===host.href+'paired'){
      const trial=expected[packed.length-1];
      const input=request.postDataBuffer();
      if(math)math.push({trial,input});
      const {stdout,status,stderr}=spawnSync(resolve(build,'paired'),[],{input});
      if(status!==0)return r.fulfill({status:500,body:stderr.toString()});
      const line=stdout.toString().trim();
      if(line.split(',').length!==title.length-3||line.split(',')[0]!==trial[7])
        return r.fulfill({status:500,body:'Unexpected step count '+line});
      packed.push([...trial.slice(0,3),line].join(','));
      return r.fulfill({body:'ok'});
    }
    return new URL(request.url()).origin===host.origin?r.continue():r.abort();
  });
  await page.goto(root);
  await page.evaluate(async list=>{
    const {load,families}=await import('./core.mjs');
    const {rig,tracks}=await load();
    for(const [suite,s,policy,,verdict,,,steps,,gates] of list){
      const seed=Number(s);
      const row=suite==='generated'?{family:families[Math.floor((seed-910000)/8)],seed,stress:seed%2}:
        tracks[suite].find(r=>r.seed===seed);
      const conf={...row,policy:policy==='compact'?1:0};
      const init=rig.begin(row,policy),count=init.gates.length*4;
      const buffer=new Float32Array(65*(Number(steps)+1)+count);
      buffer.set(init.state);
      init.gates.forEach((g,i)=>buffer.set(g,65+4*i));
      for(let i=1;i<=steps;++i){
        const status=rig.tick();
        const frame=rig.raw();
        if(frame[0]!==i||status!==(i<steps?0:Number(verdict))||(status&&frame[1]!==Number(gates)))
          throw Error('Independent run differs from results.csv for '+[suite,s,policy]);
        buffer.set(frame,i*65+count);
      }
      const resp=await fetch('./paired',{method:'POST',body:new Blob([JSON.stringify(conf)+'\n',buffer])});
      if(!resp.ok)throw Error([suite,s,policy]+' '+await resp.text());
    }
  },expected);
}finally{await browser.close()}
assert.equal(packed.length,expected.length+1);
writeFileSync(dest,packed.join('\n')+'\n');
console.log('Wrote',packed.length-1,'paired flights');
if(math)(await import('./trig.mjs')).testMath(math,build,process.argv[5]);
