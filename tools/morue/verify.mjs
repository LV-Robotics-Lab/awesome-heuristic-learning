// node verify.mjs BASE NATIVE OPENINGS OUT
// NATIVE comes from build.py --native. OPENINGS is the pinned ChessSense dev.fen.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,native,file,out]=process.argv.slice(2);
const hash=b=>createHash('sha256').update(b).digest('hex');
const raw=readFileSync(file);
assert.equal(hash(raw),'081ec8422f1002d34e51189ed238d526d4f3cef62bfddb3ff720c69e56454559');
const positions=JSON.parse(readFileSync(new URL('../../docs/lab/morue/positions.json',import.meta.url)));
function boards(fens){
  const call=spawnSync(native,[],{input:fens.map(fen=>'0 0 '+fen+'\n').join(''),encoding:'utf8',maxBuffer:8388608});
  if(call.status!==0)throw Error(call.stderr);
  return call.stdout.trim().split('\n').map(line=>JSON.parse(line).legal);
}
const cases=raw.toString().trim().split('\n').map((fen,i)=>[i+1,fen,3]);
assert.equal(cases.length,2000);
for(const [id,,,fen] of positions.slice(0,2)){
  const first=Object.entries(boards([fen])[0]);
  const second=boards(first.map(x=>x[1]));
  const seen=new Set();
  for(const [i,[move]] of first.entries())for(const [reply,child] of Object.entries(second[i])){
    assert(!seen.has(child));seen.add(child);
    cases.push([id+'-'+move+'-'+reply,child,3]);
  }
  assert.equal(seen.size,id==='king'?113:469);
}
for(const [id,,,fen] of positions)for(let d=1;d<=4;d++)cases.push([id,fen,d]);
for(const [id,fen] of [
  ['mate-end','rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'],
  ['stale','7k/5K2/6Q1/8/8/8/8/8 b - - 0 40'],
  ['material','7k/8/5K2/8/8/8/8/8 b - - 0 40'],
  ['clock','r3k3/8/8/8/8/8/8/R5K1 w - - 100 57']
])cases.push([id,fen,3]);

const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',headless:true,
  args:['--disable-background-networking','--renderer-process-limit=1']});
try{
  const page=await browser.newPage();
  await page.goto(new URL('lab/morue/positions.json',base).href);
  await page.evaluate(async()=>{
    const {start}=await import('./engine.js');
    window.engine=await start();
  });
  const records=['set,id,model,limit,depth,static,score,move,nodes,roots,evals,leaves,pieces,legal,moves_sha256'];
  const counts={nodes:0,roots:0,evals:0,leaves:0,pieces:0,legal:0};
  const changes={dev:[0,0],king:[0,0],pair:[0,0]},err=structuredClone(changes);
  for(let i=0;i<cases.length;i+=25){
    const jobs=cases.slice(i,i+25).flatMap(([id,fen,d])=>[0,1,2].map(model=>({id,fen,model,d})));
    const raw=spawnSync(native,[],{input:jobs.map(o=>o.model+' '+o.d+' '+o.fen+'\n').join(''),encoding:'utf8',maxBuffer:4194304});
    if(raw.status!==0)throw Error(raw.stderr);
    const expected=raw.stdout.trim().split('\n').map(s=>JSON.parse(s));
    const actual=await page.evaluate(requests=>requests.map(({id,fen,d,model})=>{
      const {static:root,calls,...r}=window.engine(fen,model,d);
      const demand=(x,txt)=>{if(!x)throw Error([id,fen,d,model,txt].join(' '))};
      let evals=0,leaves=0,pieces=0;
      function leaf(s){
        const ps=s.fen.split(' ')[0].split('/').reverse().join('').replace(/\d/g,v=>'.'.repeat(Number(v)));
        let total=0,phase=0,w=0,b=0,n=0;
        for(let k=0;k<64;k++)if(ps[k]!=='.'){
          const p=ps[k], white=p===p.toUpperCase();
          const [sq,m,pst,v]=s.pieces[n++];
          demand(k===sq,'square order');
          demand(m===[100,320,330,500,900,20000]['pnbrqk'.indexOf(p.toLowerCase())],'material');
          if(m!==100&&m!==20000)phase+=m;
          if(p==='b')b++;
          if(p==='B')w++;
          total+=(white?1:-1)*(m+pst);
          demand(total===v,'subtotal');
        }
        demand(n===s.pieces.length&&(model===0?s.phase===-1:phase===s.phase),'phase');
        demand(total+(model===2?40*((w>=2)-(b>=2)):0)===s.cp,'sum');
        pieces+=n;
      }
      demand(root.cp===r.cp&&root.fen===r.fen,'root');
      leaf(root);
      let depth=0,n=0,alpha,best;
      let seen=new Set();
      const mc=Object.keys(r.legal).length;
      for(const c of calls){
        if(depth!==c.d){
          demand((!depth||seen.size===mc)&&c.d===depth+1,'root count');
          depth=c.d;alpha=-1000000000;best=null;seen=new Set();
        }
        demand(!seen.has(c.move)&&r.legal[c.move]&&c.alpha===alpha,'order');
        seen.add(c.move);
        demand(c.better===(c.score>alpha),'improve');
        if(c.better){alpha=c.score;best=c.move}
        demand(c.high===alpha&&c.best===best,'running best');
        demand(c.n===n+c.nodes&&c.nodes>0,'node');
        demand(!!c.leaf===(c.evals>0),'leaf');
        if(c.leaf){
          let q=0,prior=r.fen;
          for(const [ply,isQ,l,a,b,g,row,m,fen] of c.leaf.stack){
            if(!q)demand(row===190&&m===c.move&&fen===r.legal[m],'root edge');
            else if(row===228)demand(isQ&&!m&&fen===prior,'horizon');
            else if(row===269)demand(!isQ&&!m&&fen.split(' ')[1]!==prior.split(' ')[1],'null');
            else demand((row===297||row===402)&&m.length>=4&&fen.split(' ')[1]!==prior.split(' ')[1],'child');
            prior=fen;
            demand(g>n&&g<=c.n&&g>q,'stack');
            q=g;
          }
          demand(q>0&&prior===c.leaf.fen,'nonempty stack');
          leaf(c.leaf);leaves++;
        }
        n=c.n;evals+=c.evals;
      }
      if(r.status==='play')demand(r.best===best&&r.score===alpha&&r.depth===depth&&r.nodes===n&&mc===seen.size,'result');
      else demand(!n&&!r.best,'terminal');
      return {r,counts:{nodes:n,roots:calls.length,evals,leaves,pieces,legal:mc}};
    }),jobs);
    for(const [j,job] of jobs.entries()){
      const {r,counts:c}=actual[j];
      assert.deepEqual(r,expected[j],JSON.stringify(job));
      const set=typeof job.id==='number'?'dev':job.id.split('-').length===3?job.id.split('-')[0]:'board';
      if(set!=='board'&&job.model){
        const prior=actual[j-1].r;
        if(prior.best!==r.best)changes[set][job.model-1]++;
        if(prior.cp!==r.cp)err[set][job.model-1]++;
      }
      for(const k of Object.keys(c))counts[k]+=c[k];
      records.push([set,job.id,['E0','H1','E2a'][job.model],job.d,r.depth||0,
        r.cp,r.score??'',r.best||r.status,c.nodes,c.roots,c.evals,c.leaves,c.pieces,c.legal,hash(JSON.stringify(r.legal))].join(','));
    }
    if(i%250===0)console.log(i,counts.nodes);
  }
  writeFileSync(out,records.join('\n')+'\n');
  console.log(JSON.stringify({browser:browser.version(),runs:records.length-1,counts,changes,staticChanges:err}));
}finally{await browser.close()}
