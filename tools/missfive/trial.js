// Served to a dedicated browser worker in the test only.
import init from '../vendor/mj42/init.js';
import {Runner} from '../runner.js';
import {load} from './index.js';
import {prepare,hardware} from './host.js';
import {createLive as sync} from './synchronous.js';
import {files} from './sources.js';
import {filename} from './settings.js';

const check=(ok,msg)=>{if(!ok)throw Error(msg)};
let context,mj,direct;
async function start(body){
  const bin=await fetch(new URL('../vendor/mj42/mujoco.bin',import.meta.url));
  const stream=bin.body.pipeThrough(new DecompressionStream('gzip'));
  mj=await init({wasmBinary:await new Response(stream).arrayBuffer()});
  context=await prepare();
  context.py.runPython(body);
  direct=context.py.globals.get('execute');
}
const hash=async parts=>{
  const bytes=await new Blob(parts).arrayBuffer();
  const sha=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(sha)].map(x=>x.toString(16).padStart(2,'0')).join('');
};
function pack(row){
  const bytes=new Uint8Array(57);
  const view=new DataView(bytes.buffer);
  view.setUint8(0,row[1]);
  for(let i=0;i<7;i++)view.setFloat64(1+i*8,row[2+i],true);
  return bytes;
}
function physics(lab){
  const {d}=lab.sim;
  return new Float64Array([d.time,...d.qpos,...d.qvel,...d.ctrl,...d.xfrc_applied]);
}
async function summary(lab,result,images,order){
  const {views,actions,pulses,ticks,guards}=lab;
  check(images.length===views.length,'capture mismatch');
  check(guards===Math.round(lab.sim.elapsed/.002),'guard count');
  check(ticks===1+Math.round(lab.sim.elapsed/.01),'judge observation count');
  const state=physics(lab);
  return {result,views,actions,pulses,ticks,guards,order,
    action_sha256:await hash(actions.map(pack)),rgb_sha256:await hash(images),state_sha256:await hash([state])};
}

async function reference(options,raw){
  // Execute the unmodified Python in one shot with the original synchronous
  // motor loop. The host omits the release's replay-file and UI packaging.
  const lab=hardware(mj,context,options,sync),images=[],order=[];
  const sense=()=>{const rgb=lab.sensor();images.push(rgb);order.push('S');return rgb};
  const command=(...args)=>{order.push('M');lab.move(args)};
  try{
    direct(raw,sense,command);
    const seconds=lab.sim.elapsed;
    lab.sim.settle();
    return await summary(lab,lab.result(seconds,null),images,order.join(''));
  }finally{lab.dispose()}
}

async function run(options,capture,compare=true){
  const task=await load({options,context,mj});
  const {lab,rows}=task.audit(),frames=[],order=[];
  const sensor=context.host.sense;
  context.host.sense=path=>{
    const rgb=sensor(path);
    check(rgb.length===1040*768*3&&path.endsWith('play › see'),'image boundary '+path);
    frames.push(rgb);order.push('S');return rgb;
  };
  const runner=new Runner(task);
  const code=task.raw.split('\n');
  const checks={steps:0,tests:0,servo:0,vision:0,move:0,settle:0};
  const counts=(op,end)=>op.calls?.reduce((n,x)=>n+(x.path.endsWith(' › '+end)?x.n:0),0)||0;
  let staged;
  try{
    let lastTime=lab.sim.elapsed,lastChecks=0;
    while(!runner.done){
      const nFrames=frames.length,nMoves=lab.actions.length;
      runner.step();
      if(runner.done)break;
      const op=runner.ops.at(-1),{stage,focus,site,progress}=task.audit();
      check(++checks.steps<12000,'runaway');
      if(focus){
        const [line,span]=rows[op.line];
        const text=code[line-1].slice(...span);
        check(focus.line===line&&focus.span.join()===span.join(),'highlight span');
        check(text===task.lines[op.line],'statement mismatch');
        check(op.owner.startsWith('tick › play'),'suspended Python frame '+op.owner);
      }else check(stage==='settle'||stage==='score','unexpected host row '+stage);
      if(stage==='test'){
        checks.tests++;
        check(op.value==='True'||op.value==='False','test verdict');
      }
      if(lab.views.length!==nFrames){
        checks.vision++;
        const which=lab.sim.cameraBackend==='webgl2'?'Sensor.read':'CpuSensor.read';
        check(counts(op,which)===1&&task.lines[op.line].includes('see()'),'missing sensor call');
      }
      if(lab.actions.length!==nMoves){
        order.push('M');checks.move++;
        check(stage==='move'&&task.lines[op.line].startsWith('move('),'missing target row');
        check(op.owner.endsWith(' › go › move'),'motion stack '+op.owner);
      }
      const timed=stage==='settle'||stage==='servo';
      if(timed){
        checks[stage]++;
        check(Math.abs(lab.sim.elapsed-lastTime-.01)<1e-11,'10 ms clock');
        check(lab.guards-lastChecks===5&&counts(op,'mj_step')===5&&counts(op,'meter.guard')===5,'2 ms guard packet');
        check(counts(op,'adapter.observe')===(lastChecks?1:2),'observer boundaries');
        check(op.calls.some(c=>c.path.includes('.Judge.tick')),'real judge tick');
        if(stage==='servo'){
          check(op.owner.endsWith('move › Live.move')&&op.line===site,'servo owner');
          check(task.lines[op.line].startsWith('go('),'actuation source '+task.lines[op.line]);
          check(progress[0]<=progress[1],'motion progress');
        }
      }else check(lab.guards===lastChecks&&lab.sim.elapsed===lastTime,'spurious dynamics at '+stage);
      if(stage==='score')check(op.calls.some(c=>c.path.endsWith('.Judge.score')),'judge score');
      lastTime=lab.sim.elapsed;lastChecks=lab.guards;
    }
    check(checks.settle===60&&checks.tests>0&&checks.vision>0&&checks.move>0,'incomplete trial');
    staged=await summary(lab,task.audit().result,frames,order.join(''));
  }finally{task.dispose()}
  if(compare){
    const original=await reference(options,task.raw);
    for(const key in original)check(JSON.stringify(original[key])===JSON.stringify(staged[key]),
      'synchronous reference mismatch on '+key+' '+JSON.stringify(staged[key]).slice(0,250));
  }
  const row={options,...staged,checks,compare,policy_sha256:files[filename(options.revision)].sha};
  let data;
  if(capture){
    const compressed=new Blob(frames).stream().pipeThrough(new CompressionStream('gzip'));
    data=new Uint8Array(await new Response(compressed).arrayBuffer());
  }
  return {row,data};
}
self.onmessage=async({data})=>{
  try{
    if(data.init){
      await start(data.init);
      postMessage({versions:context.py.runPython('sys.version + " NumPy " + np.__version__ + " cv2 " + cv2.__version__')});
    }else{
      const result=await run(data.options,data.capture,data.compare);
      postMessage(result,result.data?[result.data.buffer]:[]);
    }
  }catch(e){postMessage({error:e.message+'\n'+e.stack})}
};
