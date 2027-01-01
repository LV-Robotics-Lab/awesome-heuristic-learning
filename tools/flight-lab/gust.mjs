// Pair the real foreground and replay integrations. Native runs use the same
// starts and protocol, but their own commands and their own time to completion.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {families} from '../../docs/lab/flight-lab/core.mjs';
import {strengths} from '../../docs/lab/flight-lab/wind.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const home=fileURLToPath(new URL('.',import.meta.url));
const site=fileURLToPath(new URL('../../docs/lab/flight-lab/',import.meta.url));
const [build,out=home]=process.argv.slice(2).map(s=>resolve(s));
const tracks=JSON.parse(readFileSync(join(site,'tracks.json'))),tests=[];
for(const [suite,rows] of Object.entries(tracks))for(const cfg of rows)tests.push({suite,cfg});
for(const [j,family] of families.entries())for(let n=0;n<8;n++){
  tests.push({suite:'generated',cfg:{family,seed:910000+8*j+n,stress:n%2}});
}
const cases=tests.flatMap(({suite,cfg})=>['perf','compact'].map(policy=>({suite,cfg,policy})));
const input=cases.map(({cfg,policy})=>JSON.stringify({...cfg,policy:+(policy==='compact')})).join('\n')+'\n';
const native=spawnSync(join(build,'gust'),[],{input,encoding:'utf8',maxBuffer:8e6});
if(native.status!==0)throw Error((native.error||'')+' '+native.stderr);
const cpp=native.stdout.trim().split('\n').map(line=>line.split(',').map(Number));
assert.equal(cpp.length,cases.length*strengths.length);
console.log('Native done',cpp.length);
const baseline=Object.fromEntries(readFileSync(join(home,'results.csv'),'utf8').trim().split('\n').slice(1).map(s=>{
  const c=s.split(','); return [[c[0],c[1],c[2]].join(),[c[3],c[4],c[6],c[7],c[8],c[9]].map(Number)];
}));
const result=[],browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--disable-gpu','--renderer-process-limit=1','--disable-extensions','--num-raster-threads=1']});
try{
  const page=await browser.newPage();
  await page.route('**/*',r=>{
    const u=new URL(r.request().url()),name=u.pathname.slice(1);
    if(u.hostname!=='localhost'||!/^[a-z0-9.\-]+$/i.test(name))return r.abort();
    if(name==='index.html')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Paired wind check</title>'});
    return r.fulfill({path:join(site,name),contentType:name.endsWith('mjs')?'text/javascript':'application/octet-stream'});
  });
  await page.goto('http://localhost/index.html');
  await page.evaluate(async()=>{
    const {load}=await import('./core.mjs'),{rig}=await load();
    const {record,pulse,replay,weather,difference,strengths,onset}=await import('./wind.mjs');
    function equal(a,b,first,last){
      for(let i=first;i<last;i++)if(a[i]!==b[i]||!Number.isFinite(b[i]))
        throw Error('mismatch at tick '+b[0]+' channel '+i+' '+a[i]+' vs '+b[i]);
    }
    window.trial=({cfg,policy})=>{
      const base=record(rig,cfg,policy);
      const rows=[];
      for(const v of strengths){
        const air=pulse(base,v),copy=replay(rig,cfg,policy,base,air);
        const {state}=rig.begin(cfg,policy);
        equal(state,base.frames[0],0,30);
        let first=0,peak=0,dmax=0,dend=0,n=0;
        while(true){
          weather(rig,air,n);const status=rig.tick(),s=rig.raw(),orig=base.frames[++n],r=copy.frames[n];
          if(!v||n<=onset){
            equal(orig,s,0,30);equal(orig,s,30,65);
            equal(orig,r,0,30);equal(orig,r,50,61);
          }
          if(r){
            equal(s,r,15,18);
            equal(orig,r,50,54);
            if(n<=onset+1)equal(r,s,0,30);
            const delta=difference(s,r);
            if(!first&&delta)first=n;
            peak=Math.max(peak,delta);
            // The original judge retains the previous position on a failed crossing.
            // Compare the two candidate positions at the same integration boundary.
            dend=Math.hypot(s[58]-r[58],s[59]-r[59],s[60]-r[60]);dmax=Math.max(dmax,dend);
          }
          if(status)break;
        }
        if(!v)equal(base.end,copy.end,0,30);
        const s=rig.raw(),e=copy.end;
        rows.push([v,air.xx,air.yy,air.gate+1,s[2],s[0],s[1],s[55],e[2],e[0],e[1],e[55],
          first||'',peak.toPrecision(7),Math.min(n,e[0]),dend.toPrecision(7),dmax.toPrecision(7)]);
      }
      return rows;
    };
  });
  for(const [i,test] of cases.entries()){
    const rows=await page.evaluate(t=>window.trial(t),test);
    const {suite,cfg:{seed},policy}=test;
    for(const row of rows){
      const [v,x,y,...a]=row;
      const [u,X,Y,...b]=cpp[result.length];
      assert.equal(u,v);assert.equal(Math.fround(X),x);assert.equal(Math.fround(Y),y);
      if(!v)assert.deepEqual([b[0],a[1],b[1],a[2],b[2],a[3]],baseline[[suite,seed,policy].join()]);
      result.push([suite,seed,policy,...row,...b]);
    }
    if(i%24===23)console.log(i+1,cases.length);
  }
}finally{await browser.close()}
const header='suite,seed,policy,extra_mps,wind_x,wind_y,axis_gate,live,live_ticks,live_gates,live_cause,replay,replay_ticks,replay_gates,replay_cause,first_correction,max_delta_pp,common_ticks,final_gap_m,max_gap_m,native_live,native_live_ticks,native_live_gates,native_replay,native_replay_ticks,native_replay_gates';
writeFileSync(join(out,'gust.csv'),[header,...result.map(r=>r.join())].join('\n')+'\n');
