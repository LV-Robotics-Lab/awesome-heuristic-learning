// Verification only. Run the three uninstrumented Python functions on the SAME
// numeric observations and RGB arrays as native Python. No labels enter Chrome.
import {launch,site} from './context.mjs';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createInterface} from 'node:readline';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync,gzipSync} from 'node:zlib';

const [src,out]=process.argv.slice(2);
if(!src||!out)throw Error('fixed.mjs reference-directory output-directory');
const rel=JSON.parse(await readFile(new URL('../../docs/lab/push-golf/release.json',import.meta.url),'utf8'));
const scripts={};
for(const f of ['tasks/pusht.py','tasks/pusht-pixels.py','tasks/extra/pusht_hold.py']){
  const k=f.slice(6).replaceAll('/','-')+'.txt';
  const bytes=await readFile(new URL('../../docs/lab/push-golf/'+k,import.meta.url));
  assert.deepEqual([bytes.length,createHash('sha256').update(bytes).digest('hex')],rel.files[f]);
  scripts[bytes.length]=bytes.toString('utf8');
}
await mkdir(out,{recursive:true});
const {browser,page,errors}=await launch();
try{
  await page.goto(new URL('lab/push-golf/bridge.py',site).href);
  const moments=await readFile(new URL('moments.py',import.meta.url),'utf8');
  const versions=await page.evaluate(async ({scripts,moments})=>{
    const url=s=>new URL(s,location.href).href;
    const {loadPyodide}=await import(url('../pybot/python/pyodide.mjs'));
    const py=await loadPyodide({indexURL:url('../pybot/python/'),packageBaseUrl:url('../hlimage/wheels/')});
    await py.loadPackage('numpy',{checkIntegrity:true});
    py.globals.set('sources', JSON.stringify(scripts));
    const meta=py.runPython(`
import json, sys, zlib, base64
import numpy as np
programs = {}
for size, src in json.loads(sources).items():
    scope = {}
    exec(compile(src, str(size)+'.py', 'exec'), scope)
    programs[int(size)] = scope['play']

def evaluate(n, obs, rgb):
    a = np.asarray(json.loads(obs),dtype=np.float64)
    if rgb:
        data = zlib.decompress(base64.b64decode(rgb),31)
        frames = np.frombuffer(data,np.uint8).reshape(len(a),96,96,3)
    play = programs[n]
    out = []
    for i,v in enumerate(a):
        o = dict(pixels=frames[i].copy(),agent_pos=v) if rgb else v
        out.append(np.clip(np.asarray(play(o),np.float32),0,512).tolist())
    return json.dumps(out,allow_nan=False)
json.dumps(dict(python=sys.version.split()[0],numpy=np.__version__))
`);
    const check=py.globals.get('evaluate');
    window.check=([n,obs,rgb])=>JSON.parse(check(n,JSON.stringify(obs),rgb));
    py.globals.set('diagnostic_source',moments);
    const inspect=py.runPython(`tools={'__name__':'diagnostics'}
exec(diagnostic_source,tools)
lambda x,y,frame: tools['diagnose'](programs[360],x,y,frame)`);
    window.diagnose=arg=>JSON.parse(inspect(...arg));
    return JSON.parse(meta);
  },{scripts,moments});
  const result={pin:rel.pin,chrome:browser.version(),versions,groups:{}};
  for(const id of ['360-300000','257-300000','283-100000','283-300000','360-100000','257-100000']){
    const input=createInterface({input:createReadStream(join(src,id+'.jsonl'),'utf8'),crlfDelay:Infinity});
    const report=result.groups[id]={episodes:0,commands:0,unequal:0,maxDifference:0,differences:[]};
    for await (const line of input){
      const {n,seed,steps,actions,observations}=JSON.parse(line);
      const rgb=n===360?await readFile(join(src,'rgb',seed+'.gz'),'base64'):'';
      const values=observations.slice(0,-1).map(v=>rgb?v.slice(0,2):v);
      const reply=await page.evaluate(args=>window.check(args),[n,values,rgb]);
      assert.equal(reply.length,steps);
      report.commands+=steps; report.episodes++;
      for(let i=0;i<steps;i++){
        const d=Math.max(...reply[i].map((v,k)=>Math.abs(v-actions[i][k])));
        assert(Number.isFinite(d));
        report.maxDifference=Math.max(d,report.maxDifference);
        if(d>0){
          report.unequal++;
          const item={seed,index:i,native:actions[i],chrome:reply[i]};
          if(rgb){
            const frame=gunzipSync(Buffer.from(rgb,'base64')).subarray(27648*i,27648*(i+1));
            assert.equal(createHash('sha256').update(frame).digest('hex'),observations[i][2]);
            item.browserMoment=await page.evaluate(arg=>window.diagnose(arg),
              [...values[i],gzipSync(frame).toString('base64')]);
            assert.deepEqual(item.browserMoment.action,reply[i]);
          }
          report.differences.push(item);
        }
      }
    }
    console.log(id,report.episodes,report.commands,report.unequal,report.maxDifference);
  }
  assert.deepEqual(errors,[]);
  await writeFile(join(out,'same-input.json'),JSON.stringify(result,null,2)+'\n');
}finally{await browser.close()}
