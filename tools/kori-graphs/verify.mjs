import {start} from '../nero/chrome.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const href=process.env.KG_URL||'http://127.0.0.1:4325/';
const native=JSON.parse(await readFile(new URL('native.json',import.meta.url),'utf8'));
const files=['graphs.json','adjacency.bin','color.csv','clique.csv','color.cpp.txt','board.hpp.txt','orbit.hpp.txt','partial.hpp.txt',
  'search.cpp.txt','band.hpp.txt','color.mjs','clique.mjs','color.wasm','clique.wasm','kernel.js'];
const hashes={};
for(const file of files)hashes[file]=createHash('sha256').update(await readFile(new URL('../../docs/lab/kori-graphs/'+file,import.meta.url))).digest('hex');
assert.equal(hashes['adjacency.bin'],native.adjacency);
const browser=await start();
try{
  const page=await browser.newPage();
  page.on('console',m=>{if(m.type()==='log')console.log(m.text())});
  await page.goto(href+'lab/kori-graphs/LICENSE.txt');
  const output=await page.evaluate(async native=>{
    const {kernel,legal,graph,apply,record,blank,tasks,stateAt}=await import('./kernel.js');
    const dims=await fetch('./graphs.json').then(r=>r.json());
    const bytes=await fetch('./adjacency.bin').then(r=>r.arrayBuffer()).then(a=>new Uint8Array(a));
    let context='';
    const verify=(v,reason)=>{if(!v)throw Error(context+' · '+reason)};
    const summary={graphs:0,runs:0,legal:0,decisions:0,inspections:0,replayMatches:0,clips:{},results:{},crossChecks:[]};
    function examine(g,result){
      verify(legal(g,result),'invalid final witness');
      let witness=false;
      for(const clip of result.clips){
        const {kind}=clip;
        summary.clips[kind]=(summary.clips[kind]||0)+1;
        const state=blank(g.n,clip);
        for(let i=0;i<clip.count;i++){
          const row=record(clip,i),[u,v,a,b,c,d,e,f,h]=row;
          const check=i%Math.max(1,Math.floor(clip.count/32))===0||i===clip.count-1;
          if(check){
            summary.inspections++;
            verify(stateAt(g,clip,i).every((x,j)=>x===state[j]),'seek '+kind+' at '+i);
          }
          if(kind===1){
            verify(state[u]===-1&&c===a*g.n+b&&e===i,'DSATUR candidate');
            if(check){
              const assigned=new Set(g.adj[u].map(x=>state[x]).filter(c=>c>=0));
              verify(assigned.size===a&&g.adj[u].filter(j=>state[j]<0).length===b,'DSATUR counts');
              verify(!assigned.has(v)&&Array.from({length:v},(_,j)=>assigned.has(j)).every(Boolean),'DSATUR minimum color');
            }
          }else if(kind===10){
            if(u>=0){
              verify(state[u]===-1,'reduction vertex');
              if(check)verify(g.adj[u].filter(i=>state[i]===v).length===d,'reduction neighbors');
            }
          }else if(kind===2){
            verify(v===(b+2*a)%d,'toroidal formula');
          }else if(kind===3){
            verify((v&3)===0&&d<row[7]&&e<row[7],'reflections');
          }else if(kind===4){
            verify(a===state[u]&&a!==v&&h-f===c&&b+c>=0,'tabu delta');
            if(check){
              const cnt=color=>g.adj[u].reduce((s,j)=>s+Number(state[j]===color),0);
              verify(cnt(a)===f&&cnt(v)===h,'tabu neighbors');
            }
          }else if(kind===5){
            verify(state[u]===-1,'partial pool');
            if(check)verify(state.filter(c=>c<0).length===b,'pool size');
          }else{
            verify(state[u]===-1&&(v<0||state[v]===0),'clique candidate');
            const before=Array.from(state,(z,j)=>z>=0?j:-1).filter(j=>j>=0);
            const blockers=before.filter(j=>!g.has(u,j));
            verify(v<0?!blockers.length:blockers.length===1&&blockers[0]===v,'clique blocker');
            verify(before.length+(v<0?1:0)===c,'clique count');
          }
          apply(g,state,kind,row);
          summary.decisions++;
        }
        if(kind>=6&&kind<=8){
          if(result.solution.every(u=>state[u]===0)&&state.filter(c=>c>=0).length===result.score)witness=true;
        }else if(state.every((c,i)=>c===result.solution[i]))witness=true;
      }
      verify(witness,'no retained winning trace');
    }
    for(const task of Object.keys(tasks)){
      const solve=await kernel(task),byMode=summary.results[task]={};
      const refs=await fetch('./'+task+'.csv').then(r=>r.text()).then(t=>t.trim().split(/\r?\n/).slice(1).map(r=>r.split(',')));
      for(const mode of tasks[task])byMode[mode]={runs:0,legal:0,authorHits:0,hits:0,equalsAuthor:0,equalsNative:0,rows:[]};
      for(const [name,meta] of Object.entries(dims)){
        if(meta.task!==task)continue;
        const g=graph(meta,bytes);
        summary.graphs++;
        for(const row of refs.filter(row=>row[0]===name)){
          const seed=+row[1],mode=+row[2],ref=+row[task==='color'?5:3],author=+row[task==='color'?7:4];
          const nr=native.results[task][mode].rows.find(r=>r[0]===name&&r[1]===seed);
          context=[name,mode,seed].join('/');
          verify(nr&&nr[3]===author&&nr[4]===ref,'unmatched author row');
          const r=solve(g,mode,seed);
          examine(g,r);
          const out=byMode[mode];
          out.runs++;out.legal++;out.authorHits+=Number(author===ref);out.hits+=Number(r.score===ref);
          out.equalsAuthor+=Number(r.score===author);out.equalsNative+=Number(r.score===nr[2]);
          out.rows.push([name,seed,r.score,author,ref,nr[2],r.steps,r.starts,r.us,r.checks,r.warm,r.orbit,r.stop]);
          summary.runs++;summary.legal++;summary.replayMatches++;
        }
        console.log(summary.runs+' '+name);
      }
      const other=task==='color'?'brock200_1':'queen12_12';
      for(const mode of tasks[task]){
        const g=graph(dims[other],bytes);
        const r=solve(g,mode,137);
        verify(legal(g,r),'cross task');
        summary.crossChecks.push([task,other,mode,r.score]);
      }
    }
    return summary;
  },native);
  assert.equal(output.runs,804);assert.equal(output.graphs,78);assert.equal(output.legal,804);
  const report={revision:native.revision,chrome:browser.version(),sha256:hashes,
    scope:'Browser wall-clock budgets per solve, 150 ms for color and 180 ms for clique. Second pass repeats the timed cutoff checks. Exact final witnesses and counters must agree between these passes. Original native CPU targets and author scores are compared separately. Timing and objective equality across machines are not assumed.',
    rowFields:['name','seed','browserObjective','publishedObjective','reference','nativeObjective','steps','starts','elapsed_us','clockCalls','oneEighth','threeQuarters','cutoff'],...output};
  await writeFile(new URL('./verified.json',import.meta.url),JSON.stringify(report)+'\n');
  console.log(JSON.stringify(report,(k,v)=>k==='rows'||k==='sha256'?undefined:v));
}finally{await browser.close()}
