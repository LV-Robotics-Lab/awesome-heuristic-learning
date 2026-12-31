import loadMuJoCo from '../vendor/mj316/init.js';
import {pins} from './pins.js';
import {windowTicks} from './courses.js';

// The controller, terrain, robot geometry and programs are never packaged here.
// Verify every asset before decoding it, creating module URLs or instantiating WASM.
const root='https://raw.githubusercontent.com/'+pins.source+'/'+pins.revision+'/';
const mirrors=[
  k=>root+k,
  k=>'https://cdn.jsdelivr.net/gh/'+pins.source+'@'+pins.revision+'/'+k,
  k=>k.startsWith('docs/')?'https://hangtianxia.github.io/O1-Heuristic-Learning/'+k.slice(5):null
];
const text=new TextDecoder('utf-8',{fatal:true});
export async function verify(key,buffer){
  const [length,sha]=pins.files[key];
  if(buffer.byteLength!==length)throw Error('Unexpected byte count · '+key);
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer));
  if(Array.from(hash,v=>v.toString(16).padStart(2,'0')).join('')!==sha)
    throw Error('SHA-256 mismatch · '+key);
  return buffer;
}
async function remote(key){
  let reason;
  for(const resolve of mirrors){
    const url=resolve(key);
    if(!url)continue;
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),14000);
    try {
      const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
      if(!r.ok||!r.url.startsWith('https://'))throw Error('HTTP '+r.status);
      return await verify(key,await r.arrayBuffer());
    }catch(e){reason=e.message}finally{clearTimeout(timeout)}
  }
  throw Error(key+' · '+reason);
}
async function engine(){
  const response=await fetch(new URL('../vendor/mj316/mujoco.bin',import.meta.url));
  if(!response.ok)throw Error('MuJoCo 3.16.0 · HTTP '+response.status);
  const bin=await response.arrayBuffer();
  const inflated=new Uint8Array(bin)[0]===31?
    await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():bin;
  return loadMuJoCo({wasmBinary:new Uint8Array(await verify('docs/lib/mujoco.wasm',inflated))});
}
export const sourceFiles=['docs/simulation.js','docs/control.js','hl/feedback.c','docs/actuators.js',
  'hl/control.py','hl/refit.py','hl/schedule.py','tools/pack.py','tests/simulation.mjs'];
// Insert observation and pause points only into the pinned JavaScript. All policy arithmetic,
// depth rays, actuator limits, terrain XML and the WASM binary remain upstream code.
function instrument(src,edits){
  const lines=src.split('\n');
  for(const [i,insertion,col=Infinity,n=0] of edits){
    const s=lines[i-1];
    if(!s||Number.isFinite(col)&&col+n>s.length)throw Error('Unmapped source line '+i);
    lines[i-1]=s.slice(0,col)+insertion+s.slice(col+n);
  }
  return URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/javascript'}));
}
async function modules(src,probe){
  const point=name=>' await globalThis.__o1.point("'+name+'");';
  const event=path=>' globalThis.__o1.hit("'+path+'");';
  const act=instrument(src['docs/actuators.js'],[
    [4,event('jacobian')],[52,event('limit')],[57,event('project')],[73,'async ',9],
    [73,event('pd')],[92,point('pd')],[97,point('pla')]
  ]);
  const sim=instrument(src['docs/simulation.js'],[
    [1,act,35,14],[10,event('ground')],[22,event('depth')],[106,event('observe')],
    [148,'async ',2],[148,event('tick')],[151,'await ',18],
    [154,point('targets')],[155,' globalThis.__o1.sub=i+1;'],
    [156,'await ',6],[157,event('mj_step')+point('physics')],
    [162,' await globalThis.__o1.point("ground",floor);'],
    [163,' if(!this.fell)'+point('sense')]
  ]);
  const policy=instrument(src['docs/control.js'],[
    [3,'globalThis.__o1.exp',73,8],[4,' globalThis.__o1.bind(mod);'],
    [11,'async ',4],[11,event('act')],[13,point('input')],
    [14,'await globalThis.__o1.step()',6,10],[14,point('action')]
  ]);
  // One O1 instance per dedicated worker. Do not expose probes in the window.
  globalThis.__o1=probe;
  try{
    const [{Simulation},{controller}]=await Promise.all([import(sim),import(policy)]);
    return {Simulation,controller};
  }finally{
    for(const url of [sim,policy,act])URL.revokeObjectURL(url);
  }
}

function body(d){
  return {
    time:d.time,contacts:d.ncon,q:d.qpos.slice(),v:d.qvel.slice(),
    position:d.xpos.slice(),rotation:d.xquat.slice()
  };
}

class Probes {
  constructor(){
    this.jspi=typeof WebAssembly.Suspending==='function'&&typeof WebAssembly.promising==='function';
    const capture=x=>{
      const y=Math.exp(x);
      this.count++;
      if(this.emit){
        this.logits[this.count-1]=x;
        const at=this.count===1?'project':this.count===108?'exp':null;
        if(at){
          const hold=this.point(at);
          if(this.jspi&&hold&&typeof hold.then==='function')return hold.then(()=>y);
        }
      }
      return y;
    };
    this.exp=this.jspi?new WebAssembly.Suspending(capture):capture;
  }
  bind(mod){
    this.wasm=mod;
    this.step=this.jspi?WebAssembly.promising(mod.step):mod.step;
    this.input=new Float32Array(mod.memory.buffer,mod.observations(),2336);
    this.output=new Float32Array(mod.memory.buffer,mod.actions(),29);
    // Read-only offsets for this specific pinned binary. Assertions below also run in tests.
    if(mod.actions()!==1487456||mod.coefficients()!==1024||mod.observations()!==1478112)
      throw Error('Unexpected controller memory map');
    this.features=new Float32Array(mod.memory.buffer,1487664,11048);
    this.entered=new Int32Array(mod.memory.buffer,1487572,1);
  }
  hit(name){
    if(this.emit){
      this.hits[name]=(this.hits[name]||0)+1;
      this.calls.push(name);
    }
  }
  begin(command,emit){
    this.sub=0;this.count=0;this.emit=emit;
    this.command=command;
    if(emit){
      this.hits={};this.calls=[];this.logits=new Float32Array(108);
      this.view={cycle:this.sim.count+1,command,body:body(this.sim.data)};
    }
  }
  point(tag,floor){
    if(!this.emit)return;
    const s=this.sim,v=this.view, d=s.data;
    let pausable=true;
    if(tag==='input')v.obs=this.input.slice();
    if(tag==='project'){
      v.used=this.input[69];v.xy=this.features.slice(1,97);v.norm=this.features.slice(97,572);
      pausable=this.jspi;
    }
    if(tag==='exp'){
      v.logits=this.logits.slice();
      pausable=this.jspi;
    }
    if(tag==='action'){
      v.action=this.output.slice();
      v.feature=this.features.slice();
      v.gates=Float32Array.from({length:108},(_,i)=>v.feature[572+i*97]);
      v.latched=Boolean(this.entered[0]);
      const total=v.gates.reduce((a,b)=>a+b,0);
      if(this.count!==108||this.features[0]!==1||!(Math.abs(total-1)<1e-5)||
         v.latched!==Boolean(this.latch||v.obs[284]>Math.fround(1.38)||v.obs[285]>Math.fround(1.38)))
        throw Error('Unexpected feedback state');
    }
    if(tag==='targets')v.target=s.target.slice();
    if(tag==='pd'){v.raw=d.ctrl.slice();v.ctrl=null}
    if(tag==='pla')v.ctrl=d.ctrl.slice();
    if(tag==='physics')v.body=body(d);
    if(tag==='ground'){v.floor=floor;v.fell=s.fell}
    if(tag==='sense')v.next=s.obs.slice();
    const result={...v,tag,sub:this.sub,hits:this.hits,calls:this.calls,exp:this.count,pausable};
    this.hits={};this.calls=[];
    return this.emit(result);
  }
}

export async function createRuntime({progress=()=>{},graphics=true}={}){
  const keys=['docs/feedback.wasm','docs/assets/feedback.bin','docs/assets/courses.json',
    'docs/assets/robot.xml','docs/assets/robot.json',...sourceFiles];
  if(graphics)keys.push('docs/assets/visuals.bin');
  const data={},sources={},probe=new Probes();
  let current=0,done=0;
  const mark=key=>progress(++done,keys.length+1,key);
  async function queue(){
    while(current<keys.length){
      const key=keys[current++];
      data[key]=await remote(key);mark(key);
    }
  }
  const [mj]=await Promise.all([engine().then(m=>{mark('MuJoCo 3.16.0');return m}),...Array.from({length:5},queue)]);
  for(const key of sourceFiles)sources[key]=text.decode(data[key]);
  const {Simulation,controller}=await modules(sources,probe);
  const coefficients=data['docs/assets/feedback.bin'];
  const policy=await controller(data['docs/feedback.wasm'],coefficients);
  const robot=JSON.parse(text.decode(data['docs/assets/robot.json']));
  const courses=JSON.parse(text.decode(data['docs/assets/courses.json']));
  const simulation=new Simulation(mj,policy,text.decode(data['docs/assets/robot.xml']),robot);
  probe.sim=simulation;
  return {
    simulation,robot,courses,sources,coefficients,visuals:data['docs/assets/visuals.bin'],jspi:probe.jspi,
    reset(course,friction){
      const boxes=courses[course];
      if(!Object.hasOwn(courses,course)||!Number.isFinite(friction)||friction<0.4||friction>0.9)
        throw Error('Invalid reset');
      const s=simulation;
      probe.hits={};probe.calls=[];probe.emit=()=>{};
      s.load(boxes,friction);probe.emit=null;
      if(probe.entered[0]!==0)throw Error('Controller reset failed');
      this.horizon=windowTicks(course);
      this.front=Math.max(...boxes.map(b=>b[0]+b[3]))-0.55;
      this.back=boxes[0][0]-boxes[0][3]+0.35;
      this.outcome='';
      return {body:body(s.data),cycle:0,tag:'reset',sub:0,obs:s.obs.slice(),hits:probe.hits,calls:probe.calls,exp:0};
    },
    async tick(command,emit){
      const s=simulation;
      if(s.fell||!Number.isFinite(command)||Math.abs(command)>0.4)throw Error('Invalid tick');
      probe.latch=Boolean(probe.entered[0]);
      probe.begin(command,emit);
      await s.tick(command);
      probe.emit=null;probe.view=null;
      const x=s.data.qpos[0];
      this.outcome=s.fell?'fall':x>=this.front?'front':x<this.back?'back':'';
    }
  };
}
