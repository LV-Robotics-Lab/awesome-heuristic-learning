// Served only by tools/microduck-zero/check.mjs. This module runs in a fresh
// browser worker. Per-frame files are local test evidence, never app inputs.
import {start} from '/lab/microduck-zero/engine.js';
import {Controller} from '/lab/microduck-zero/controller.js';
import {core,part} from '/lab/microduck-zero/assets.js';
import {release} from '/lab/microduck-zero/pin.js';
import {sha} from '/lab/microduck-zero/mj340/stamp.js';

let run,plain,live,cfg;
const data=async k=>{
  const r=await fetch('/private/'+k);
  if(!r.ok)throw Error(k+' HTTP '+r.status);
  return r.arrayBuffer();
};
async function digest(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
    n=>n.toString(16).padStart(2,'0')).join('');
}
const assert=(yes,msg)=>{if(!yes)throw Error(msg)};
async function boot({software}) {
  const meshes=new Map(await Promise.all(core.map(async name=>[name,await data(name)])));
  cfg=JSON.parse(new TextDecoder().decode(await data('inputs.json')));
  const engine=await start({meshes,fast:!software});
  run=engine;
  const load=async name=>new Controller(await WebAssembly.compile(await part(name)));
  plain=await load('plain');live=await load('live');
  for(const c of [plain,live]) c.home.set(cfg.home);
  const info=run.meta;
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  assert(same(info.cases,Object.keys(cfg.jobs))&&same(info.fields,cfg.fields)&&
    same([...info.home],cfg.home)&&same(info.modes,cfg.modes),'trial descriptors');
  assert(!software||!info.fast,'expected software fma');
  return {python:info.python,numpy:info.numpy,fast:info.fast,pin:release.pin,
    zero:release.files['components/microduck_zero/zero.c'],
    plain:release.parts.plain.sha,live:release.parts.live.sha,engine:sha};
}

const columns=[
  ['sensors',0,23],['state',23,29],['time',29,30],['xyz',30,33],['yaw',33,34],
  ['tilt',34,35],['v',35,38],['feet',38,40],['support',40,42],['roll',42,43],
  ['joints',43,57],['actions',57,71]
];
function compare(reference,actual) {
  const fields={};
  for(const [name,a,b] of columns){
    let max=0,count=0,first;
    for(let at=0;at<Math.min(actual.length,reference.length);at+=71) {
      for(let j=a;j<b;j++) {
        const x=actual[at+j],y=reference[at+j];
        if(!Object.is(x,y)) {
          count++;max=Math.max(max,Math.abs(x-y));
          first??=[at/71,j-a,x,y];
        }
      }
    }
    if(count)fields[name]={count,max,first};
  }
  return fields;
}

// Both builds consume precisely the same measured native obs and 20 ms clock.
// Neither is the instance used for the independent closed-loop trial below.
function compareCalls(name,ref) {
  const job=cfg.jobs[name];
  const mode=cfg.modes.indexOf(job.original?'initial':job.task);
  let different=0,max=0,states=0;
  for (const c of [plain,live]){
    c.configure(true);
    if(job.gait)c.gait.set(cfg.fields.map(k=>job.gait[k]));
    assert(!c.begin(mode),'unexpected interruption');
  }
  for(let at=0;at<ref.length;at+=71){
    for(const c of [plain,live]){
      c.obs.set(ref.subarray(at,at+23));
      assert(!c.tick(1000000/cfg.hz,!!job.gait),'unexpected suspension');
    }
    for(let j=0;j<14;j++){
      assert(Object.is(plain.out[j],live.out[j]),name+' trace changed command');
      const y=ref[at+57+j];
      if(!Object.is(plain.out[j],y))different++;
      max=Math.max(max,Math.abs(plain.out[j]-y));
    }
    for(let j=0;j<6;j++){
      assert(Object.is(plain.state[j],live.state[j]),name+' trace changed state');
      if(!Object.is(plain.state[j],ref[at+23+j]))states++;
    }
  }
  return {different,max,states};
}

function checkTrace(name,job,active,row,coverage) {
  const {count,tape}=active.cpu,sites=active.meta.sitesC;
  const first=sites[tape[0]];
  assert(first.action==='enter'&&first.fn===(job.gait?'zero_step_gait':'zero_step'),'unexpected entry');
  const reconstructed=new Float64Array(14).fill(NaN);
  const frames=[];
  let entered=0,exits=0;
  for(let i=0; i<count[0]*7; i+=7) {
    const info=sites[tape[i]];
    if(info.action==='enter'){frames.push(info.fn);entered++}
    assert(frames.at(-1)===info.fn,'call nesting '+info.first);
    coverage[info.first]=(coverage[info.first]||0)+1;
    if(info.fields[1]?.startsWith('target['))reconstructed[tape[i+1]]=tape[i+2];
    if(info.action==='leave'){frames.pop();exits++}
  }
  assert(entered===exits&&!frames.length,'unfinished control');
  const out=active.cpu.out;
  for(let i=0;i<14;i++){
    assert(Object.is(out[i],reconstructed[i]),name+' live values '+row+' #'+i);
    assert(Object.is(out[i],active.world.control[i]),name+' actuator write');
  }
  return count[0];
}

async function trial(name){
  const job=cfg.jobs[name];
  const ref=new Float64Array(await data('packets/'+name+'.f64'));
  const packets=compareCalls(name,ref);
  const n=job.limit*cfg.hz;
  const fr=new Float32Array(125*n),values=new Float64Array(71*n),sole=new Uint8Array(4*n);
  const coverage={};
  let events=0;
  run.begin(name);
  const cpu=run.cpu,w=run.world;
  while(!run.done){
    const i=run.ticks;
    const end=run.step('beat',true);
    assert(['beat','done'].includes(end),'unexpected stop '+end);
    events+=checkTrace(name,job,run,i,coverage);
    values.set(cpu.obs,71*i);values.set(cpu.state,71*i+23);
    const start=Math.round((job.push_start??3)*cfg.hz);
    const expected=(job.push&&start<=i&&i<start+5)?job.push:[0,0];
    assert(w.force[0]===expected[0]&&w.force[1]===expected[1],'push window');
    for(let j=0;j<16;j++){
      fr.set(w.live_positions.subarray(3*j,3*j+3),125*i+13+7*j);
      fr.set(w.live_orientations.subarray(4*j,4*j+4),125*i+16+7*j);
    }
    sole.set(w.soles,4*i);
    assert(w.samples===(i+1)*4&&!w.e.warnings(),'integration count');
  }
  const table=run.table(),steps=run.ticks;
  assert(table.length===steps*42&&table.every(Number.isFinite),'telemetry width or values');
  for(let i=0;i<steps;i++) {
    fr.set(table.subarray(i*42,i*42+13),i*125);
    values.set(table.subarray(i*42,i*42+42),i*71+29);
  }
  const observed=values.subarray(0,steps*71),record=fr.subarray(0,steps*125);
  const mismatch=compare(ref,observed);
  return {n:steps,packets,f32:await digest(record),f64:await digest(observed),mismatch,
    result:run.result(),coverage,events,air:name==='sprint-walk'?{
      phaseCount:w.flights,samples:w.off,supportHash:await digest(sole.subarray(0,4*steps))
    }:undefined};
}

self.onmessage=async ({data:cmd})=>{
  try{
    postMessage({result:cmd.name?await trial(cmd.name):await boot(cmd)});
  }catch(e){postMessage({error:String(e)+' '+e.stack})}
};
