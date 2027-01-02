// Verify the instrumented browser worker against a native, uninstrumented build.
import {start} from '../nero/chrome.mjs';
import {spawn,execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const base=(process.env.BASE||'http://127.0.0.1:4325/').replace(/\/$/,'')+'/lab/rust-hl-chess/';
const cwd=resolve(process.argv[2],'native');
const out=process.argv[3]||fileURLToPath(new URL('./verified.json',import.meta.url));
const rust=execFileSync(process.env.RUSTC||'rustc',['--version'],{encoding:'utf8'}).trim();
const native=spawn(resolve(cwd,'check'),[],{cwd,stdio:['pipe','pipe','inherit']});
const reader=createInterface({input:native.stdout})[Symbol.asyncIterator]();
const labels=['blockade','race','start','active','passive','rooks','traded','knight','split','promotion'];
const jobs=new Map();
async function reference(preset,depth,history=[]){
  const key=[preset,depth,...history].join(' ');
  if(!jobs.has(key)){
    native.stdin.write(key+'\n');
    const {value}=await reader.next();
    if(!value)throw Error('Native run failed · '+key);
    jobs.set(key,{args:{preset,depth,history:[...history]},data:JSON.parse(value)});
  }
  return jobs.get(key).data;
}
const report={
 source:'https://github.com/realwaynesun/chess-heuristic-bot/tree/e369ce772e96e4660c85fe4e06884b119f4f8ee4',
 native:rust,
 wasmSha256:createHash('sha256').update(readFileSync(new URL('../../docs/lab/rust-hl-chess/engine.wasm',import.meta.url))).digest('hex'),
 config:'One thread. Full search flags, no clock, book, experience prior or NNUE. Stock 824 coefficients. Fresh TT per call.',
 comparison:'Native core files unchanged. The browser worker uses the same inputs plus event probes, compiled-in weights and single-thread compatibility. Checks include all legal FENs, scores, feature vectors, selected moves, nodes, PV, leaf FEN, check and result.',
 presets:[], games:[], special:{}, examined:0, evaluatedBoards:0, candidateReturns:0, completedDepths:0, nodes:0, maxDotError:0,
 maxRuleError:0, callsByLine:{}, maxScalarDifference:0, ruleLines:[]
};
try{
  for(const [i,key] of labels.entries()){
    const depths=[];
    for(let d=1;d<=5;d++){
      const {search:s,initial}=await reference(i,d);
      depths.push({depth:d,best:s.best,score:s.score,nodes:s.nodes});
      if(d===3)report.presets.push({key,fen:initial.fen,base:initial.base,hl:initial.hl,depths});
    }
  }
  // The same three detector tests as upstream search.rs.
  const h=report.presets.map(p=>p.hl);
  assert(h[1]>400&&h[3]>h[4]+20&&h[6]<h[5]);
  for(const [name,moves] of Object.entries({
      castle:'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1',
      enPassant:'e2e4 a7a6 e4e5 d7d5 e5d6',
      mate:'f2f3 e7e5 g2g4 d8h4',
      repetition:'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8'
  })){
    const r=await reference(2,3,moves.split(' '));
    report.special[name]={moves,fen:r.initial.fen,status:r.status};
    if(name==='mate')assert.equal(r.status,2);
    if(name==='repetition')assert.equal(r.status,3);
  }
  for(const p of 'qrbn'){
    const moves=['a7a8'+p],r=await reference(9,3,moves);
    assert.equal(r.initial.fen[0],p.toUpperCase());
    report.special[moves[0]]={fen:r.initial.fen,status:r.status};
  }
  for(const i of labels.keys()){
    const moves=[];
    let r;
    for(let n=0;n<=300;n++){
      r=await reference(i,3,moves);
      if(r.status||n===300)break;
      moves.push(r.search.best);
    }
    report.games.push({position:labels[i],depth:3,plies:moves.length,status:r.status,sequence:moves.join(' ')});
  }
}finally{
  native.stdin.end();
  assert.equal((await once(native,'exit'))[0],0);
}
function same(actual,wanted,context){
  if(typeof wanted==='number'){
    const e=Math.abs(actual-wanted);
    report.maxScalarDifference=Math.max(report.maxScalarDifference,e);
    assert.ok(e<1e-8,context+' · '+actual+' vs '+wanted);
  }else if(wanted&&typeof wanted==='object'){
    assert.deepEqual(Object.keys(actual),Object.keys(wanted),context);
    for(const k of Object.keys(wanted))same(actual[k],wanted[k],context+'.'+k);
  }else assert.equal(actual,wanted,context);
}
const lines=new Set();
function inspect(v){
  report.evaluatedBoards++;
  report.maxDotError=Math.max(report.maxDotError,Math.abs(v.base-v.dot));
  let sum=0;
  for(const [line,change,total] of v.rules){
    lines.add(line);sum+=change;
    report.maxRuleError=Math.max(report.maxRuleError,Math.abs(sum-total));
  }
  report.maxRuleError=Math.max(report.maxRuleError,Math.abs(sum-v.hl));
  v.rules=[];
}
const browser=await start();
try{
  report.browser=browser.version();
  const page=await browser.newPage();
  await page.goto(base+'LICENSE.txt');
  await page.evaluate(()=>{
    const worker=new Worker('./worker.js',{type:'module'});
    window.run=args=>new Promise((res,rej)=>{
      worker.onmessage=({data:r})=>r.error?rej(Error(r.error)):res(r.report);
      worker.onerror=e=>rej(Error(e.message));
      worker.postMessage(args);
    });
  });
  for(const [key,{args,data:n}] of jobs){
    const w=await page.evaluate(args=>window.run(args),args);
    inspect(w.initial);
    for(const p of w.legal)inspect(p.post);
    if(w.search){
      const s=w.search,legal=new Set(w.legal.map(p=>p.u));
      let prev=0,evals=0;
      for(const [line,d,u,score,a,b,nodes,count] of s.steps){
        assert([620,704,715,717,720,832].includes(line));
        report.callsByLine[line]=(report.callsByLine[line]||0)+1;
        assert(legal.has(u)&&d<=s.depth&&a<b);
        assert(nodes>=prev&&count>=evals);
        prev=nodes;evals=count;
        if(line===832)report.completedDepths++;else report.candidateReturns++;
      }
      const last=s.steps.at(-1);
      assert.equal(last[0],832);assert.equal(last[2],s.best);
      assert.equal(last[3],s.score);assert.equal(last[6],s.nodes);
      report.nodes+=s.nodes;
      s.steps=[];
    }
    same(w,n,key);report.examined++;
  }
  report.ruleLines=[...lines].sort((a,b)=>a-b);
  assert.equal(lines.size,10);
  assert(report.maxDotError<1e-8&&report.maxRuleError<1e-8);
  writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({...report,presets:undefined,games:report.games.map(({position,plies,status})=>({position,plies,status})),special:undefined}));
}finally{await browser.close()}
