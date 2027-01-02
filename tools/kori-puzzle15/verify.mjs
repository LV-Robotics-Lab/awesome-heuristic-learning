import {start} from '../nero/chrome.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const fixtures=JSON.parse(await readFile(process.argv[2],'utf8'));
assert.equal(fixtures.runs.length,600);
const base=process.env.P15_URL||'http://127.0.0.1:4325/';
const hashes={};
for(const name of ['solve.cpp.txt','patterns.h.txt','boards.json','scores.csv','engine.mjs','engine.wasm','kernel.js']){
  const bytes=await readFile(new URL('../../docs/lab/kori-puzzle15/'+name,import.meta.url));
  hashes[name]=createHash('sha256').update(bytes).digest('hex');
}
const b=await start();
try{
  const page=await b.newPage();
  page.on('console',m=>{if(m.type()==='log')console.log(m.text())});
  await page.goto(base+'lab/kori-puzzle15/LICENSE.txt');
  const data=await page.evaluate(async runs=>{
    const {solver,cap}=await import('./kernel.js');
    const {trace,at}=await import('./trace.js');
    const engine=await solver();
    const boards=await fetch('./boards.json').then(r=>r.json());
    const csv=(await fetch('./scores.csv').then(r=>r.text())).trim().split(/\r?\n/).slice(1).map(r=>r.split(','));
    const refs=Object.fromEntries(csv.map(r=>[[r[0]==='korf'?'korf':'generated',+r[1],+r[2]].join('/'),r]));
    const totals={runs:0,expanded:0,rounds:0,visits:0,sourceStops:0,edges:0,solutions:0,exhausted:0,slides:0,modes:{},example:{},differences:[]};
    const offsets={U:-4,D:4,L:-1,R:1};
    const valid=(z,p)=>p>=0&&p<16&&Math.abs(z%4-p%4)+Math.abs((z>>2)-(p>>2))===1;
    const linear=board=>{
      let taxicab=0;
      for(let i=0;i<16;i++){
        const t=board[i];if(t)taxicab+=Math.abs(t%4-i%4)+Math.abs((t>>2)-(i>>2));
      }
      const lines=[];
      for(let k=0;k<8;k++){
        const items=Array.from({length:4},(_,i)=>board[k<4?k*4+i:k-4+i*4]).filter(t=>t&&(k<4?t>>2:(t&3)+4)===k);
        let best=0;
        for(let subset=1;subset<(1<<items.length);subset++){
          const candidate=items.filter((_,j)=>subset&(1<<j));
          if(candidate.every((t,i)=>!i||candidate[i-1]<t))best=Math.max(best,candidate.length);
        }
        lines.push(2*(items.length-best));
      }
      return {taxicab,lines};
    };
    const sw=(b,z,p)=>{let v=b.slice();v[z]=b[p];v[p]=0;return v};
    for(const [set,i,version,path,expanded,bound] of runs){
      const key=[set,i,version].join('/'),ref=refs[key];
      const check=(v,tag)=>{if(!v)throw Error(key+' '+tag)};
      const board=boards[set][i-1],solution=engine.solve(board,version);
      if(path!==solution.path||expanded!==solution.expanded||bound!==solution.bound)totals.differences.push(key);
      check(solution.expanded===+ref[4]&&solution.bound===+ref[5],'csv totals');
      check(solution.steps===(ref[3]?+ref[3]:-1),'csv steps');
      const root=linear(board);
      let previous=0,threshold;
      for(const round of solution.rounds){
        engine.inspect(round);
        const line=trace(solution,round,(s)=>s),before=at(line,0),after=at(line,line.events.length-1);
        check(before.tiles.join()===board.join()&&after.tiles.join()===board.join(),'root restored');
        check(line.moves.length===round.nodes.length,'route length');
        for(const [depth,k] of line.moves.entries()){
          const step=at(line,k),v=round.nodes[depth];
          check(step.tiles.join()===v.tiles.join()&&step.score.h===v.h&&step.g===depth,'route stop');
          for(const c of v.children){
            const edge=at(line,line.neighbors[depth][c.direction]);
            check(edge.tiles.join()===c.state.join()&&edge.score.h===c.h2&&edge.event.n===71,'child stop');
          }
        }
        for(const [k,e] of line.events.entries()){
          check(e.pos===k&&e.packet.rows[k-e.packet.start]===e,'source index');
          check((e.file==='solve.cpp'&&e.n>0&&e.n<=108)||(e.file==='patterns.h'&&e.n>=96&&e.n<=98),'source range');
        }
        totals.sourceStops+=line.events.length;
        check(round.start===previous&&round.end>round.start&&round.end<=cap,'round budget');
        if(threshold!=null)check(round.limit===threshold+2,'IDA* threshold');
        previous=round.end;threshold=round.limit;
        const first=round.nodes[0];
        check(first.score.taxicab===root.taxicab&&first.score.lines.join()===root.lines.join(),'linear conflict');
        check(first.prev===-1&&first.before===round.start,'root');
        check(round.nodes.at(-1).status!=='expand','branch terminus');
        for(const [d,node] of round.nodes.entries()){
          check(node.hole===node.tiles.indexOf(0)&&node.depth===d&&node.before<=round.end,'branch node');
          check(node.gate===(d+node.h>round.limit?52:!node.h?53:node.before>=cap?54:55),'gate');
          const visited=Object.values(offsets).map(n=>node.hole+n).filter(n=>valid(node.hole,n)&&(node.seen&(1<<n))&&n!==node.prev);
          check(visited.join()===node.children.map(c=>c.next).join(),'actual neighbors');
          check(node.score.h===node.h&&node.score.partitions.length===(version-1)*2,'partition count');
          if(version>1){
            check(node.h===Math.max(...node.score.partitions.map(x=>x.sum)),'partition max');
            for(const p of node.score.partitions)check(p.sum===p.costs.reduce((a,b)=>a+b,0),'partition sum');
          }
          const legal=Object.entries(offsets).map(([c,n])=>[c,node.hole+n]).filter(([,n])=>n!==node.prev&&valid(node.hole,n));
          let before=node.before+1;
          for(const [k,e] of node.children.entries()){
            check(e.next===legal[k][1]&&e.direction===legal[k][0]&&e.tile===node.tiles[e.next],'UDLR');
            check(e.from===before&&e.to>=e.from&&e.to<=round.end,'sibling totals');
            check(e.state.join()===sw(node.tiles,node.hole,e.next).join(),'child board');
            check(e.score.h===e.h2,'child score');
            if(e.status==='cut')check(e.from===e.to,'cutoff count');
            if(k===node.children.length-1){
              const next=round.nodes[d+1];
              check(next&&next.tiles.join()===e.state.join()&&next.prev===node.hole&&next.before===e.from,'record chain');
            }
            before=e.to;totals.edges++;
          }
          if(node.children.length)check(before===round.end,'final child accounting');
          totals.visits++;
        }
        totals.rounds++;
      }
      check(previous===expanded&&threshold===bound,'threshold history');
      const stat=totals.modes[version]??={korf:0,generated:0};
      if(path==='-'){
        check(expanded===cap&&solution.steps===-1,'exhaustion');
        totals.exhausted++;
      }else{
        check(path.length===solution.steps&&solution.steps===bound,'length');
        if(set==='generated')check(path===ref[7],'published path');
        else check(path.length===+ref[8],'Korf length');
        const chain=solution.rounds.at(-1).nodes;
        check(chain.at(-1).status==='goal'&&chain.length===path.length+1,'goal');
        let tiles=board.slice();
        for(const [d,c] of [...path].entries()){
          const z=tiles.indexOf(0),next=z+offsets[c],edge=chain[d].children.at(-1);
          check(valid(z,next)&&edge.direction===c&&edge.ok,'move');
          tiles=sw(tiles,z,next);totals.slides++;
        }
        check(tiles.every((v,k)=>v===k),'finish');
        stat[set]++;totals.solutions++;
      }
      if(set==='korf'&&i===1)totals.example[version]={steps:solution.steps,expanded,bound,initial:solution.rounds[0].limit};
      totals.runs++;totals.expanded+=expanded;
      if(totals.runs%50===0)console.log(totals.runs+' runs');
    }
    return totals;
  },fixtures.runs);
  const record={revision:'1eee18e784b768a96a762386da5f245502f4fa72',source:'https://github.com/Lee-Li-404/15Puzzle_Search/blob/e17d87a7058198e190fbc4e67700f1630c693280/test_full.txt',
    inputSha256:'bf5f8b5259291e0138d919edde231beaddc18e3cd4dde60d692329ece1beeddb',native:fixtures.compiler,chrome:b.version(),sha256:hashes,
    scope:'All 600 original runs. Four million expansions per board, separate table construction. Compare expanded nodes, final threshold, solution length, generated paths and Korf reference lengths to published rows. Compare full UDLR solutions to native C++. Replay every solved board. Inspect the last descending branch of every threshold and its attempted sibling roots. Elapsed time excluded.',...data};
  console.log(JSON.stringify(data));
  assert.deepEqual(data.differences,[]);assert.equal(data.runs,600);
  await writeFile(new URL('./verified.json',import.meta.url),JSON.stringify(record,null,2)+'\n');
}finally{await b.close()}
