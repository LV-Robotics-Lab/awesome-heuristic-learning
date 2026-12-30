// Usage: node tools/go/panel.mjs /checkout/go results.jsonl 4
// GO_PLAYER selects the WASM player. GO_RIVAL selects pachi, gnu or kata.
// GO_GAMES limits a fresh check to the first N games. Omit it to resume all 512.
// The only moves sent to the worker are the opposing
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
const rival=process.env.GO_RIVAL||'pachi';
assert(['pachi','gnu','kata'].includes(rival),'Unknown GO_RIVAL');
assert(config?.id,'Unknown GO_PLAYER');
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,output,threads='2']=process.argv.slice(2);
const n=Number(threads);
assert(Number.isInteger(n)&&n>=1&&n<=8);
const records=readFileSync(resolve(base,config.records));
const hash=buf=>createHash('sha256').update(buf).digest('hex');
assert.equal(hash(records),config.recordHash);
const games=gunzipSync(records).toString().trim().split(/\r?\n/).slice(1)
  .filter(line=>line.startsWith(rival+',')).map((line,id)=>{
    const [,seed,color,result,agreement,diff,,trials,moves]=line.split(',');
    const partial=agreement==='unfinished';
    assert.equal(partial,!diff&&!trials);
    return {id,seed:Number(seed),color,result,agreement,partial,
      diff:partial?null:Number(diff),trials:partial?null:Number(trials),
      moves:moves.trim()?moves.trim().split(/\s+/).map(Number):[]};
  });
assert.equal(games.length,512);
const limit=Number(process.env.GO_GAMES??games.length);
assert(Number.isInteger(limit)&&limit>0&&limit<=games.length,'GO_GAMES must be 1 to 512');
games.length=limit;
const contents={
  '/':['text/html','<!doctype html><title>Local Go verification</title>'],
  '/engine.js':['text/javascript',readFileSync(new URL('../../docs/lab/go63/engine.js',import.meta.url))],
  '/engine.wasm':['application/wasm',readFileSync(new URL('../../docs/lab/go63/'+config.wasm,import.meta.url))],
  '/policy.bin':['application/octet-stream',config.policySize?readFileSync(resolve(base,config.source+'/policy.bin')):new Uint8Array(0)],
  '/eval.js':['text/javascript',`
import {openEngine,cap} from "./engine.js";
const read=async u=>(await fetch(u)).arrayBuffer();
const engine=await openEngine(...await Promise.all([read("/engine.wasm"),read("/policy.bin")]),"${config.id}");
onmessage=({data:{id,seed,color,opponent,stopAt}})=>{
  try{
    engine.reset([],seed);
    let trials=0, reply=0;
    const generated=[];
    for(let turn=0;turn<stopAt;turn++){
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
    assert.equal(row.wasm,wasm);
    assert.equal(row.rival??'pachi',rival);
    assert(Number.isInteger(row.id)&&row.id>=0&&row.id<games.length&&!seen.has(row.id),
      'The log contains a duplicate or out-of-range game. Use the original limit or a fresh log.');
    seen.set(row.id,row);
  }
}
const browser=await chromium.launch({...(process.env.HP_BROWSER?{channel:process.env.HP_BROWSER}:{}),headless:true,args:['--disable-background-networking','--no-first-run','--disable-background-timer-throttling']});
try{
  const page=await browser.newPage();
  const version=browser.version();
  console.log(config.id,rival,'Chromium',version,wasm,'workers',n,'previously checked',seen.size);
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
      // A GNU Go interruption supplies only a prefix. Never extend, score or
      // fill in an interrupted record. A complete game must end by two passes.
      const msg={id:g.id,seed:g.seed,color:g.color,opponent:g.moves.filter((_,j)=>j%2!==mine),
        stopAt:g.partial?g.moves.length:1536};
      const r=await page.evaluate(([i,msg])=>new Promise((yes,no)=>{
        const w=window.threads[i];w.onmessage=e=>yes(e.data);w.onerror=e=>no(Error(e.message));w.postMessage(msg);
      }),[id,msg]);
      if(r.error)throw Error(JSON.stringify(r));
      let prefix=0;
      while(prefix<expected.length&&r.generated[prefix]===expected[prefix])prefix++;
      const terminal=g.partial?!r.done:(r.done&&r.margin===g.diff&&r.trials===g.trials);
      const match=prefix===expected.length&&r.generated.length===prefix&&r.ply===g.moves.length&&terminal;
      const result={id:g.id,rival,seed:g.seed,side:g.color,wasm,version,agreement:g.agreement,
        plies:r.ply,done:r.done,decisions:expected.length,prefix,match,
        trials:r.trials,expectedTrials:g.trials,moveDigest:hash(JSON.stringify(r.generated)),expectedDigest:hash(JSON.stringify(expected)),
        margin:match&&!g.partial?r.margin:null,recorded:g.result};
      appendFileSync(output,JSON.stringify(result)+'\n');seen.set(g.id,result);
      if(!match||seen.size<=4||seen.size%16===0)console.log(seen.size,'of',games.length,'last',g.id,prefix,expected.length,'matched',Array.from(seen.values()).filter(x=>x.match).length,new Date().toISOString());
    }
  }));
  console.log('Matched games:',Array.from(seen.values()).filter(x=>x.match).length,'of',seen.size);
  assert.equal(seen.size, games.length);
  for(const r of seen.values()){
    assert(r.match && r.moveDigest===r.expectedDigest && (r.agreement==='unfinished'||r.trials===r.expectedTrials), 'Mismatch in game '+r.id);
  }
}finally{await browser.close();server.close();}
