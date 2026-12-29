// Usage: node tools/go/panel.mjs /checkout/go results.jsonl 4
// GO_PLAYER selects the WASM player. The worker gets ONLY the opposing
// color's moves. Compare the returned actions against the record in Node.
import {readFileSync,existsSync,appendFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {players} from '../../docs/lab/go63/engine.js';
const config=players[process.env.GO_PLAYER||'63-selected'];
assert(config?.id,'Unknown GO_PLAYER');
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,output,threads='2']=process.argv.slice(2);
const n=Number(threads);
assert(Number.isInteger(n)&&n>=1&&n<=8);
const records=readFileSync(resolve(base,config.records));
const hash=buf=>createHash('sha256').update(buf).digest('hex');
assert.equal(hash(records),config.recordHash);
const games=gunzipSync(records).toString().trim().split(/\r?\n/).slice(1)
  .filter(line=>line.startsWith('pachi,')).map((line,id)=>{
    const [,seed,color,result,,diff,,trials,moves]=line.split(',');
    return {id,seed:Number(seed),color,result,diff:Number(diff),trials:Number(trials),moves:moves.split(' ').map(Number)};
  });
assert.equal(games.length,512);
const contents={
  '/':['text/html','<!doctype html><title>Local Go verification</title>'],
  '/engine.js':['text/javascript',readFileSync(new URL('../../docs/lab/go63/engine.js',import.meta.url))],
  '/engine.wasm':['application/wasm',readFileSync(new URL('../../docs/lab/go63/'+config.wasm,import.meta.url))],
  '/policy.bin':['application/octet-stream',config.policySize?readFileSync(resolve(base,config.source+'/policy.bin')):new Uint8Array(0)],
  '/eval.js':['text/javascript',`
import {openEngine,cap} from "./engine.js";
const read=async u=>(await fetch(u)).arrayBuffer();
const engine=await openEngine(...await Promise.all([read("/engine.wasm"),read("/policy.bin")]),"${config.id}");
onmessage=({data:{id,seed,color,opponent}})=>{
  try{
    engine.reset([],seed);
    let trials=0, reply=0;
    const generated=[];
    for(let turn=0;turn<1536;turn++){
      const s=engine.state(); if(s.finished)break;
      const mine=(s.side===1)===(color==="B");
      if(mine){
        const r=engine.search(cap);
        engine.play(r.choice);generated.push(r.choice);trials+=r.fresh;
      }else{
        if(reply>=opponent.length||!s.legal[opponent[reply]])break;
        engine.play(opponent[reply++]);
      }
    }
    const s=engine.state();
    postMessage({id,generated,trials,ply:s.ply,margin:s.area-s.komi,done:s.passes===2});
  }catch(e){postMessage({id,error:e.message})}
};
postMessage({ready:true});`]
};
const wasm=hash(contents['/engine.wasm'][1]);
assert.equal(wasm,config.wasmHash);
const server=createServer((req,res)=>{
  const pair=contents[req.url];
  if(!pair||!Array.isArray(pair)){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':pair[0],'Cache-Control':'no-store'});
  res.end(pair[1]);
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const seen=new Map();
if(existsSync(output)){
  for(const line of readFileSync(output,'utf8').split('\n').filter(Boolean)){
    const row=JSON.parse(line);
    assert.equal(row.wasm,wasm);seen.set(row.id,row);
  }
}
const browser=await chromium.launch({...(process.env.HP_BROWSER?{channel:process.env.HP_BROWSER}:{}),headless:true,args:['--disable-background-networking','--no-first-run','--disable-background-timer-throttling']});
try{
  const page=await browser.newPage();
  const version=browser.version();
  console.log(config.id,'Chromium',version,wasm,'workers',n,'previously checked',seen.size);
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const pending=games.filter(g=>!seen.has(g.id));
  let at=0;
  await Promise.all(Array.from({length:n},async(_,id)=>{
    await page.evaluate(async id=>{
      window.threads??=[];
      const worker=window.threads[id]=new Worker('/eval.js',{type:'module'});
      await new Promise((yes,no)=>{worker.onmessage=e=>e.data.ready?yes():no(Error('init'));worker.onerror=e=>no(Error(e.message))});
    },id);
    while(at<pending.length){
      const g=pending[at++], mine=g.color==='B'?0:1;
      const expected=g.moves.filter((_,j)=>j%2===mine);
      const msg={id:g.id,seed:g.seed,color:g.color,opponent:g.moves.filter((_,j)=>j%2!==mine)};
      const r=await page.evaluate(([i,msg])=>new Promise((yes,no)=>{
        const w=window.threads[i];w.onmessage=e=>yes(e.data);w.onerror=e=>no(Error(e.message));w.postMessage(msg);
      }),[id,msg]);
      if(r.error)throw Error(JSON.stringify(r));
      let prefix=0;
      while(prefix<expected.length&&r.generated[prefix]===expected[prefix])prefix++;
      const match=prefix===expected.length&&r.generated.length===prefix&&r.done&&r.margin===g.diff&&r.ply===g.moves.length&&r.trials===g.trials;
      const result={id:g.id,seed:g.seed,side:g.color,wasm,version,decisions:expected.length,prefix,match,
        trials:r.trials,expectedTrials:g.trials,moveDigest:hash(JSON.stringify(r.generated)),expectedDigest:hash(JSON.stringify(expected)),
        margin:match?r.margin:null,recorded:g.result};
      appendFileSync(output,JSON.stringify(result)+'\n');seen.set(g.id,result);
      if(!match||seen.size<=4||seen.size%16===0)console.log(seen.size,'of',games.length,'last',g.id,prefix,expected.length,'matched',Array.from(seen.values()).filter(x=>x.match).length,new Date().toISOString());
    }
  }));
  console.log('Matched games:',Array.from(seen.values()).filter(x=>x.match).length,'of',seen.size);
  assert.equal(seen.size, games.length);
  for(const r of seen.values()){
    assert(r.match && r.moveDigest===r.expectedDigest && r.trials===r.expectedTrials, 'Mismatch in game '+r.id);
  }
}finally{await browser.close();server.close();}
