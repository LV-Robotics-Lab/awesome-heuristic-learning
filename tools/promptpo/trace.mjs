// Exercise exactly the UI driver, monitoring, Python/JSON round trip and poses.
// Usage: node tools/promptpo/trace.mjs path/to/browser.csv > trace.json
import {launch,worker} from './server.mjs';
import {readFileSync} from 'node:fs';

const scenes=JSON.parse(readFileSync(new URL('../../docs/lab/promptpo/scenes.json',import.meta.url)));
const [filename,...only]=process.argv.slice(2);
const [header,...rows]=readFileSync(filename||new URL('./browser.csv',import.meta.url),'utf8').trim().split('\n');
const keys=header.split(',');
const table=rows.map(line=>Object.fromEntries(line.split(',').map((x,i)=>[keys[i],x])));
const seeds=Number(process.env.PP_SEEDS||64);
const arm=Boolean(process.env.PP_ARM);

async function exercise(base,key,rows,arm){
  const {init}=await import(base+'/lab/promptpo/engine.js');
  const {run,info}=await init(new AbortController().signal,{key,arm});
  const m=info.meta;
  const sum={episodes:0,steps:0,stops:0,stackCalls:0,policyStops:0,ifs:[0,0],iterations:0,poses:0,actionDigests:0};
  const seen={1:new Set(),5:new Set()};
  const hex=async u=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',u)),x=>x.toString(16).padStart(2,'0')).join('');
  const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,k)=>v===b[k]);
  for(const r of rows){
    const seed=+r.seed,rep=+r.round;
    const iter=run({rep,seed});
    let stage='reset',first,input,shadow,state,act,count=0,visits=0,terminal=false,observedArm=false;
    const values=new Float64Array(m.nu*m.cap);
    const required=(ok,why)=>{if(!ok)throw Error([key,rep,seed,count,stage,why].join(' '))};
    const score=[0,0];
    const source=info.files[m.programs[rep].split('/').at(-1)].text.split('\n');
    for(;;){
      // Single stops as well as normal and bulk playback.
      if(visits--<=0){visits=count===0?0:count%3===0?1199:127;iter.requestStops(visits+1)}
      const item=iter.next();
      required(!item.done,'early end');
      const e=item.value;
      const has=k=>e.calls.some(c=>c.path.split(' › ').at(-1)===k);
      required(e.cycle===count+1,'cycle');
      required(e.cycleEnd===(e.kind==='total'),'cycle marker');
      required(!e.last||e.cycleEnd,'end marker');
      sum.stops++;
      for(const c of e.calls){
        required(c.path.startsWith('episode › '),'root '+c.path);
        sum.stackCalls+=c.n;
        if(c.path.includes('phase_sin'))observedArm=true;
      }
      if(e.pose){
        required(e.kind==='step'||e.kind==='reset','pose timing');
        required(e.pose.length===m.ngeom*12+m.njnt*3&&e.pose.every(Number.isFinite),'geometry');
        required(Math.abs(e.time-(count+Number(e.kind==='step'))*m.dt)<1e-8,'simulation clock');
        sum.poses++;
      }
      if(stage==='policy'){
        required(e.owner==='episode › act*','line owner');
        required(info.policies[rep].some(p=>p.pos===e.pos&&p.kind===e.kind),'line number');
        required(source[e.pos-1]?.trim(),'source');
        seen[rep].add(e.pos);sum.policyStops++;
        if(e.kind==='if')sum.ifs[Number(Boolean(e.number))]++;
        if(e.kind==='for')sum.iterations++;
        if(e.kind==='return'){shadow=e.number;stage='act'}
        continue;
      }
      required(e.owner==='episode'&&e.kind===stage&&info.sites[stage]===e.pos,'episode line '+e.kind);
      switch(stage){
        case 'reset':
          required(e.pose&&has('mj_resetData')&&has('mj_forward'),'reset calls');
          first=e.number;stage='init';break;
        case 'init':stage='fill';break;
        case 'fill':
          required(has('fill_from_env')&&same(e.record.obs_vector,first),'initial input');
          input=e.number;stage='sense';break;
        case 'sense':
          required(same(e.number,input),'stale input');stage='policy';break;
        case 'act':
          act=e.number;
          required(has('act')&&same(act,shadow)&&act.length===m.nu,'policy mismatch');
          values.set(act,count*m.nu);stage='step';break;
        case 'step':
          required(e.pose&&has('mj_step')&&has('mj_rnePostConstraint')&&has('do_simulation'),'physics calls');
          state=e.number;stage='next';break;
        case 'next':
          required(has('fill_from_env')&&same(e.number,state)&&same(e.record.obs_vector,state),'next observation');
          input=e.number;stage='reward';break;
        case 'reward':
          required(has('calculate_reward'),'reward call');
          score[0]+=e.number[0];score[1]+=e.number[1];stage='total';break;
        case 'total':
          required(score[0]===e.number[0]&&score[1]===e.number[1],'running score');
          count++;sum.steps++;
          required(e.last===Boolean(e.number[2]||e.number[3]),'terminal');
          if(e.last){
            required(Number(e.number[2])===+r.end&&Number(e.number[3])===+r.limit,'stop reason');
            terminal=true;
          }
          stage='sense';break;
      }
      if(terminal)break;
    }
    required(iter.next().done,'continued past terminal');
    required(observedArm===arm,'unexpected trigonometry mode');
    required(count===+r.steps&&score[0]===+r.score&&score[1]===+r.gym_score,'closed loop');
    required(await hex(new Float64Array(first))===r.start_sha256,'initial SHA');
    required(await hex(values.subarray(0,count*m.nu))===r.actions_sha256,'control SHA');
    sum.actionDigests++;sum.episodes++;
    if(rep===5&&seed%16===15)postMessage({progress:key+' '+(seed+1)+' seeds'});
  }
  sum.unvisited=Object.fromEntries([1,5].map(rep=>[rep,info.policies[rep].map(p=>p.pos).filter(n=>!seen[rep].has(n))]));
  return sum;
}

await launch('.',async(page,base,browser)=>{
  await page.goto(base+'/empty');
  page.on('console',m=>{if(m.type()==='log')console.error(m.text())});
  const runs={};
  for(const key of only.length?only:Object.keys(scenes)){
    const refs=table.filter(r=>r.task===scenes[key].task&&Number(r.seed)<seeds);
    if(refs.length!==seeds*2)throw Error('Missing references for '+key);
    const start=Date.now();
    runs[key]=await worker(page,base,exercise,key,refs,arm);
    console.error(key,runs[key].steps,(Date.now()-start)/1000+' s');
  }
  console.log(JSON.stringify({browser,seeds,arm,runs},null,2));
});
