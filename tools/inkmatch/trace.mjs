// Drive the regular page iterator from the first pixel to the final flag.
// Supply the work directory containing the independent plain WASM build.
import {launch,worker} from './server.mjs';
const [work,...splits]=process.argv.slice(2);
if(!work)throw Error('Pass the work directory used by backend.py');

async function trace(base,suite,limit,arm){
  const {open}=await import(base+'/lab/inkmatch/engine.js');
  const {backend}=await import(base+'/lab/inkmatch/backend.js');
  const {program}=await import(base+'/lab/inkmatch/program.js');
  const {info,run,py,keys}=await open(new AbortController().signal);
  const code=program(x=>x,arm).lines;
  const lines=Object.fromEntries(code.map(([id,,,file])=>[id,file]));
  if(code.length!==Object.keys(lines).length)throw Error('Repeated line number');
  const load=async name=>{
    const res=await fetch(base+'/test/'+name);
    if(!res.ok)throw Error(name);
    return res;
  };
  globalThis.ink_plain=(await backend(py,await (await load('plain.wasm')).arrayBuffer())).run;
  py.runPython(await (await load('audit.py')).text(),{filename:'audit.py'});
  const replay=py.globals.get('check_visit');
  const tally={suite,episodes:0,queries:0,visits:0,cpp:0,fields:0,pairs:0,values:0};
  const starts=keys[suite].length,n=Math.min(limit||Infinity,starts);
  const locations=new Set(),all=[];
  for(let episode=0;episode<n;episode++){
    // Cover every template set, cycling across test positions.
    const item=(episode*7+4)%20;
    const it=await run({suite,episode,item,arm});
    const need=(cond,why)=>{if(!cond)throw Error([suite,episode,item,why].join(' '))};
    let pair=0,raw,cycle=0,scores={},best,gap,kept,rows=0;
    const freq={},num=x=>Number.isFinite(x);
    for(const e of it){
      rows++;tally.visits++;
      const {kind,pos,number:x}=e;
      const file=lines[pos];
      need(file&&info.files[file].text.split('\n')[pos-1]?.trim(),'Missing source '+pos);
      need(e.cycle===cycle||e.cycle===cycle+1,'cycle');
      cycle=e.cycle;
      locations.add(pos);
      need(e.owner.startsWith('query › '),'owner '+e.owner);
      need(e.calls.every(c=>c.path.startsWith('query › ')&&c.n>0),'calls');
      if(file==='match.cpp'){
        tally.cpp++;
        need(e.owner.includes('distances › batch › worker'),'C++ stack');
        need(e.pair===pair,'C++ pair');
      }
      if(kind==='pixels')need(e.images.length===105*105*21&&e.paths.length===21,'pixels');
      if(kind==='scale'){
        need(x[2]===arm&&x[0].length===2&&x[1].every(num),'scale');
        const seen=e.calls.filter(c=>c.path.endsWith(' › arm64_power')).reduce((s,c)=>s+c.n,0);
        need(seen===(arm?2:0),'power lookup '+seen);
      }
      if(kind==='samples')need(x[0].length===88&&x[1].length===88,'sites');
      if(kind==='gallery')need(x.length===20&&x.every(g=>g.length===88),'references');
      if(kind==='context')need(x.length===20&&x.every(g=>g.length===68),'context');
      if(kind==='signed')need(x.join()==='7,3,0,1,1,4,2,1,-3,0,-1,-1,-1,-3,-2,0','weights');
      if(e.u){
        need(e.v&&e.u.length===176&&e.v.length===176&&e.u.every(num)&&e.v.every(num),'fields');
        tally.fields++;
      }
      if(kind==='nearest'||kind==='residual'||kind==='fixed'){
        need(x.length===3&&x.every(num),'measure');
        need(e.calls.some(c=>c.path.endsWith(' › measure')),'missing measure');
      }
      if(kind==='fit'||kind==='smooth'){
        const fn=kind==='fit'?'Basis.fit':'smooth';
        need(e.calls.filter(c=>c.path.endsWith(' › '+fn)).reduce((s,c)=>s+c.n,0)===2,'bidirectional '+fn);
      }
      if(kind==='channels68')raw=x;
      if(kind==='pair'){
        need(e.pair===pair&&x.length===68&&raw.length===68&&x.every((q,i)=>q===raw[i]),'raw C++/NumPy');
        pair++;tally.pairs++;
      }
      if(['pocket','full','lite'].includes(kind)){
        need(x.length===20&&x.every(num),'costs');
        scores[kind]=x;
      }
      if(kind==='winners'){
        best=x;
        need(x.every((v,i)=>v===Object.values(scores)[i].indexOf(Math.min(...Object.values(scores)[i]))),'argmin');
      }
      if(kind==='gap'){
        gap=x;
        const sorted=scores.pocket.slice().sort((a,b)=>a-b);
        need(sorted[1]-sorted[0]===gap,'gap');
      }
      if(kind==='review'){kept=x;need(e.last&&e.cycleEnd&&kept===(gap>=2),'review')}
      freq[kind]=(freq[kind]||0)+1;
    }
    need(rows>300&&pair===20&&best.length===3&&typeof kept==='boolean','terminal');
    for(const [k,count] of Object.entries({fit:240,smooth:200,nearest:120,residual:80,fixed:160})){
      need(freq[k]===count,k+' count '+freq[k]);
    }
    // Confirm that the trace callbacks did not change a single channel.
    const plain=JSON.parse(replay());
    need(JSON.stringify(plain)===JSON.stringify(Object.values(scores)),'plain scorer vs trace');
    tally.episodes++;tally.queries++;tally.values+=60;
    all.push([episode+1,item+1,plain]);
    if((episode+1)%20===0||episode===0||episode+1===n)postMessage({progress:suite+' '+(episode+1)+'/'+n});
  }
  const unvisited=Object.keys(lines).map(Number).filter(x=>!locations.has(x));
  if(unvisited.length)throw Error('Missed '+unvisited);
  return {tally,all};
}

await launch(work,async(page,base,browser)=>{
  page.on('console',m=>{if(m.type()==='log')console.error(m.text())});
  await page.goto(base+'/empty');
  for(const suite of splits.length?splits:['fresh','official','expanded']){
    const arm=process.env.INK_ARM==='1';
    const result=await worker(page,base,trace,suite,Number(process.env.INK_LIMIT||0),arm);
    console.log(JSON.stringify({browser,...result,...(arm?{powers:'arm64'}:{})}));
  }
});
