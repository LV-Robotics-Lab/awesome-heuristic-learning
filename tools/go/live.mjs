// GTP bridge for rematch.py. The browser sees the seed and GTP requests only.
// No move record, score, external network or replay file is accessible here.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
import {players} from '../../docs/lab/go63/engine.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const id='63-selected', cfg=players[id];
const dir=new URL('../../docs/lab/go63/',import.meta.url);
const wasm=readFileSync(new URL(cfg.wasm,dir)),model=readFileSync(process.argv[2]);
const hash=buf=>createHash('sha256').update(buf).digest('hex');
assert.equal(hash(wasm),cfg.wasmHash);
assert.equal(hash(model),cfg.policyHash);
const code=readFileSync(new URL('engine.js',dir));
const assets=new Map([
  ['/', ['text/html','<!doctype html><title>Go</title>']],
  ['/engine.js',['text/javascript',code]],
  ['/player.wasm',['application/wasm',wasm]],
  ['/policy.bin',['application/octet-stream',model]]
]);
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined});
const send=value=>process.stdout.write(JSON.stringify(value)+'\n');
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  const origin='http://127.0.0.1';
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()),item=assets.get(url.pathname);
    if(url.origin!==origin||!item)return route.abort();
    return route.fulfill({contentType:item[0],body:item[1]});
  });
  await page.goto(origin+'/');
  await page.evaluate(async id=>{
    const {openEngine,cap,vertex,columns,pass}=await import('/engine.js');
    const bytes=async file=>(await fetch(file)).arrayBuffer();
    const engine=await openEngine(await bytes('/player.wasm'),await bytes('/policy.bin'),id);
    let n=0,trials=0,elapsed=0,longest=0,seed=null;
    function reset(){
      engine.reset([],seed);n=trials=elapsed=longest=0;
      return '';
    }
    window.gtp=request=>{
      if(typeof request==='number'){
        if(!Number.isSafeInteger(request)||request<0)throw Error('Invalid seed');
        seed=request;
        return reset();
      }
      if(seed===null)throw Error('Missing seed');
      const [verb,color,point]=request.split(' ');
      if(request==='boardsize 19'||verb==='clear_board')return reset();
      if(request==='komi 7.5')return '';
      if(verb==='name')return 'Skill19';
      if(verb==='version')return '1';
      if(verb==='stats')return [n,trials,elapsed,longest].join(' ');
      const board=engine.state();
      if(verb==='final_score'){
        if(!board.finished||board.passes<2)throw Error('Unfinished');
        const diff=board.area-board.komi;
        return (diff>0?'B+':'W+')+Math.abs(diff);
      }
      if(board.finished||color!=='BW'[board.side-1])throw Error('Out of turn');
      if(verb==='play'){
        const p=point.toLowerCase()==='pass'?pass:19*(19-Number(point.slice(1)))+columns.indexOf(point[0].toUpperCase());
        if(!board.legal[p]||vertex(p).toLowerCase()!==point.toLowerCase())throw Error('Invalid move');
        engine.play(p);
        return '';
      }
      if(verb==='genmove'){
        const result=engine.search(cap);
        if(!board.legal[result.choice]||result.fresh<0||result.fresh>cap)throw Error('Invalid search');
        engine.play(result.choice);
        n++;trials+=result.fresh;
        elapsed+=result.elapsed/1000;
        longest=Math.max(longest,result.elapsed/1000);
        return vertex(result.choice);
      }
      throw Error('Unsupported request '+request);
    };
  },id);
  send({browser:browser.version(),wasm:hash(wasm),engine:hash(code),policy:hash(model)});
  for await (const line of createInterface({input:process.stdin})){
    const value=await page.evaluate(q=>window.gtp(q),JSON.parse(line));
    send(value);
  }
}finally{await browser.close()}

