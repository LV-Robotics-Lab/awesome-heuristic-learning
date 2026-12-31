// Exercise the same Pyodide, renderer, trace and physics as the gallery.
import {createRequire} from 'node:module';
import {readFileSync,appendFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,cases,output,limit]=process.argv.slice(2);
if(!output)throw Error('node disks.mjs SITE cases.json chrome.jsonl [count]');
const all=JSON.parse(readFileSync(cases,'utf8'));
const jobs=limit?all.slice(0,Number(limit)):all;
const old=existsSync(output)?readFileSync(output,'utf8').trim().split('\n').filter(Boolean).map(r=>JSON.parse(r)):[];
const start=old.length;
assert.deepEqual(old.map(r=>r.input),jobs.slice(0,start));
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage(),then=Date.now();
  page.on('pageerror',e=>console.error(e.message));
  const setup=async()=>{
    await page.goto(new URL('lab/missfive/settings.js',base).href);
    await page.evaluate(async()=>{
      const root=new URL('../',location.href).href;
      const [{Runner},{load},{prepare},{settings},{default:init},resp]=await Promise.all([
        import(root+'runner.js'),import(root+'missfive/index.js'),import(root+'missfive/host.js'),
        import(root+'missfive/settings.js'),import(root+'vendor/mj42/init.js'),fetch(root+'vendor/mj42/mujoco.bin')
      ]);
      const mj=await init({wasmBinary:await new Response(resp.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()});
      const context=await prepare();
      let previous;
      window.trial=async input=>{
        const [task,shift,seed,revision,mode,pair]=input;
        const cue=mode==='shell'?'white':'black';
        const options=settings(new URLSearchParams({task,shift:Number(shift),layout:seed,revision,cue}));
        if(options.revision!==revision||options.cue!==cue||options.layout!==String(seed))throw Error('Unexpected URL normalization');
        const work=await load({mj,context,options});
        try{
          const run=new Runner(work),{lab}=work.audit();
          let pixels,invalid=0,frames=0,centers;
          for(let cycle=0;cycle<7000&&!run.done;cycle++){
            while(run.next()){
              if(work.audit().stage==='invalid')invalid++;
              if(lab.views.length===frames)continue;
              if(++frames!==lab.views.length)throw Error('An image went untraced');
              if(frames===1&&pair>=0){
                centers=lab.ports;
                if(mode==='native')previous={frame:lab.rgb,seed,revision};
                else{
                  if(previous?.seed!==seed||previous?.revision!==revision)throw Error('Lost the reference frame');
                  const a=previous.frame,b=lab.rgb;
                  pixels=0;
                  for(let k=0;k<a.length;k+=3)if(a[k]!==b[k]||a[k+1]!==b[k+1]||a[k+2]!==b[k+2]){
                    pixels++;
                    const x=(k/3)%1040,y=Math.floor(k/(3*1040));
                    if(!centers.some(([i,j])=>Math.hypot(i-x,j-y)<9))throw Error('Unexpected image difference');
                  }
                  if(!pixels)throw Error('Invisible intervention');
                }
              }
            }
          }
          const {result}=work.audit();
          if(!run.done||!result||result.camera_backend!=='webgl2'||lab.guards!==Math.round(lab.sim.elapsed/.002))throw Error('Incomplete trial');
          if(result.error&&!invalid)throw Error('Unexpected policy fault '+result.error);
          return {input,result,images:lab.views,actions:lab.actions,checks:lab.guards,ticks:lab.ticks,centers,pixels,invalid};
        }finally{work.dispose()}
      };
    });
  };
  for(let i=start-start%2;i<jobs.length;i++){
    if(i===start-start%2||i%40===0)await setup();
    const row=await page.evaluate(input=>trial(input),jobs[i]);
    assert.equal(row.result.moves,row.actions.length);
    assert.equal(row.result.views,row.images.length);
    if(i>=start)appendFileSync(output,JSON.stringify(row)+'\n');
    if(i<4||i%20===19||i+1===jobs.length)console.log(i+1,row.input[3],row.input[4],row.result.ok,
      row.pixels??'—',Math.round((Date.now()-then)/1e3));
  }
}finally{await browser.close()}
