// Start tools/preview.mjs first.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {revision} from '../../docs/lab/tiny-vad-hl/engine.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const [file,base='http://127.0.0.1:4325/']=process.argv.slice(2);
const {reports,...host}=JSON.parse(await readFile(file));
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const page=await browser.newPage();
  await page.route('**/vad-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Frame comparison</title>'}));
  await page.goto(new URL('vad-test',base).href);
  const {streams,...wasm}=await page.evaluate(async names=>{
    const {recording}=await import('./lab/tiny-vad-hl/inputs.js');
    const {init}=await import('./lab/tiny-vad-hl/engine.js');
    const engine=await init(),py=engine.py;
    py.runPython(`
import vad_a, vad_b
def unmodified(arg):
    x=bytes(arg.to_py())
    s,t=[],[]
    return json.dumps([[vad_a.vad(x[j:j+960],s),float(vad_b.vad(x[j:j+960],t))]
                       for j in range(0,len(x),960)])
`);
    const original=py.globals.get('unmodified'),streams={};
    for(const k of names){
      const x=await recording(k);
      const pcm=new Uint8Array(x.buffer,x.byteOffset,x.byteLength);
      const ref=JSON.parse(original(pcm));
      engine.reset();
      let i=0;
      for(let j=0;j<pcm.length;j+=16*960){
        for(const pair of engine.chunk(pcm.subarray(j,j+16*960))){
          pair.forEach(({score,events,terms,bands},side)=>{
            if(score!==ref[i][side]||terms.reduce((a,b)=>a+b)!==score||events.at(-1)[1][0]!==score||
               events.length!==(side?9:84)||bands.length!==(side?22:18))throw Error(k+' frame '+i+' '+side);
            if(!side&&events.filter(e=>e[0]===9).length!==18)throw Error('Missing filter');
          });
          i++;
        }
      }
      if(i!==ref.length)throw Error('Missing frames');
      streams[k]=ref;
    }
    return {streams,pyodide:py.version,numpyWasm:py.runPython('np.__version__')};
  },Object.keys(reports));
  const cases=[];
  for(const [id,scores] of Object.entries(reports)){
    const test=streams[id];
    assert.equal(test.length,scores.length);
    const maxError=[0,1].map(s=>Math.max(...scores.map((p,i)=>Math.abs(p[s]-test[i][s]))));
    assert(maxError.every(n=>n<2e-6));
    const bits=arr=>arr.map(([a,b])=>Number(a>0)+Number(b>0)*2).join('');
    assert.equal(bits(test),bits(scores));
    const disagreement=test.filter(([a,b])=>(a>0)!==(b>0)).length;
    cases.push({id,frames:scores.length,disagreement,maxError,decisions:bits(test)});
  }
  const metrics=list=>({
    streams:list.length,frames:list.reduce((s,c)=>s+c.frames,0),
    maxAbsError:[0,1].map(side=>Math.max(...list.map(c=>c.maxError[side]))),
    passed:true,
    disagree:list.reduce((s,c)=>s+c.disagreement,0)
  });
  const builtIn=metrics(cases.slice(0,-1)),paired=metrics(cases.slice(-1));
  console.log({builtIn,paired});
  await writeFile(new URL('verified.json',import.meta.url),JSON.stringify({
    revision,...host,...wasm,chrome:browser.version(),builtIn,paired,
    legend:['neither','A only','B only','both'],cases
  },null,2)+'\n');
}finally{await browser.close()}
