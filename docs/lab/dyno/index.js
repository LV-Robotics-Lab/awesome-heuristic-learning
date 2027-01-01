import {entered,invoke,nested} from '../calls.js';
import {fixed} from '../jepa2265/simulation.js';
import {arena,scene,unpack,url} from './arena.js';
import {program} from './program.js';
import {describe,names} from './notes.js';

const manifest='0c2f3f960c6c047e000a8cb57027dc17064d8f34555cd7d55936a4b4c24c50f6';
export async function load({mj,signal,options={},zh=false}){
  const meta=JSON.parse(await fixed(url('manifest.json'),manifest,signal));
  const {race='sonnet',raceSeed=100}=options;
  if(!Object.hasOwn(meta.players,race)||!Object.hasOwn(meta.seeds,raceSeed))throw Error('Unknown race');
  const desc=meta.players[race];
  const [model,binary,raw,host]=await Promise.all([
    scene(mj,meta,signal),unpack(desc,signal).then(bytes=>WebAssembly.compile(bytes)),
    fixed(url('source/'+race+'.dy'),desc.code,signal),fixed(url('source/arena.py.txt'),meta.arena,signal)
  ]);
  const lab=arena(mj,model,meta);
  const base='https://github.com/dyno-lang/dyno/blob/'+meta.rev+'/experiments/g1-race/';
  const source=base+'entries/'+race+'.dy';
  const original=[{name:race+'.dy',text:raw,href:source},{name:'arena.py',text:host,href:base+'arena.py'}];
  const ui=describe(race,desc,raw,host,zh);
  const t=(en,cn)=>zh?cn:en;
  const perUpdate=race==='opus'?2:5;
  const seconds=n=>n.toFixed(3)+' s',metres=n=>n.toFixed(3)+' m';
  let run,initial=true,current='',inspect=false;
  function leftKnee({line,b}){
    if(race==='haiku')return line===128&&b===3;
    if(race==='fable')return line===247||line===266;
    if(race==='opus')return (line===333||line===345)&&b>0;
    return line===184&&b>0;
  }
  function reset(seed=raceSeed){
    lab.reset(seed);
    run=program(binary,lab,desc,entered);
    current='';inspect=false;
  }
  // Each resume stops immediately after a real statement. The labels are
  // taken from the compiled function stack, including returning callees.
  function* observed(op){
    current=op.path;
    inspect=lab.data.time>=(race==='haiku'?.8:3)&&leftKnee(op);
    yield {line:ui.index(op.line),value:ui.value(op)};
  }
  function* physics(){
    current='arena.step';
    const targets=lab.propose();
    yield {line:ui.host(79),value:[targets[3],targets[9]].map(x=>x.toFixed(3)).join(' · ')+' rad'};
    lab.limit();
    const angles=[lab.aim[lab.act[3]],lab.aim[lab.act[9]]];
    yield {line:ui.host(80),value:angles.map(x=>x.toFixed(3)).join(' · ')+' rad'};
    lab.apply();
    yield {line:ui.host(81),value:lab.data.ctrl.length+t(' targets',' 个目标')};
    const time=invoke('mj_step',lab.advance);
    yield {line:ui.host(82),value:seconds(time)};
    const count=lab.atLimit();
    yield {line:ui.host(87),value:String(count)};
    const done=lab.timeUp();
    yield {line:ui.host(88),value:done?t('Time up','计时结束'):seconds(time)};
    if(done)return true;
    const low=lab.fell();
    yield {line:ui.host(90),value:metres(lab.data.qpos[2])};
    if(low)return true;
    const out=lab.outside();
    yield {line:ui.host(92),value:metres(lab.data.qpos[1])};
    return !!out;
  }
  function* wait(op){
    current='arena.wait';inspect=false;
    const clock=lab.wait(op.a);
    yield {line:ui.host(96),value:seconds(clock)};
    while(lab.pending())if(yield* nested('step',physics()))return true;
    return false;
  }
  function* tick(){
    // One complete 4 or 10 ms activation. Dyno can split a sleep into
    // several calls. Only the arena clock determines how far physics runs.
    const stop=lab.steps+perUpdate;
    do{
      const op=run();
      if(op.line)yield* nested(op.path,observed(op));
      else if(yield* nested(op.path+' › dyno_sleep › arena.wait',wait(op)))return true;
    }while(lab.steps<stop);
    return false;
  }
  function detail(){
    const state=lab.result(),q=lab.data.qpos;
    const s={race:{...state,current,height:q[2],vx:lab.data.qvel[0],
      knees:[3,9].map(i=>[q[lab.qadr[i]],lab.aim[lab.act[i]],lab.speed[i]])}};
    if(initial){s.typed=original;s.own=desc.own;initial=false}
    return s;
  }
  function readout(){
    const {metres:x,sideways:y,end}=lab.result();
    return [[t('Distance','距离'),metres(x)],[t('Offset','侧移'),metres(y)],end?
      [t('Result','结果'),end==='time'?t('Finished','完赛'):end==='fell'?t('Fall','跌倒'):t('Out','越界')]:
      [t('Speed','速度'),lab.data.qvel[0].toFixed(2)+' m/s']];
  }
  const camera={target:[.12,0,.65],eye:[1.98,-2.73,1.57],fit:.85,fov:36,follow:true,scene:'g1walk'};
  reset();
  return {mj,model,data:lab.data,dt:perUpdate*.002,source,raw,lines:ui.lines,guide:ui.guide,
    language:'Dyno · '+names[race],camera,reset,tick,detail,readout,prime:true,checkpoint:()=>inspect};
}
