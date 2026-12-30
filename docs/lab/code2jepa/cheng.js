import {entered,invoke,nested} from '../calls.js';
import {getSource} from '../cheng/source.js';
import {python,adapter} from './controller.js';
import {targets} from './world.js';
import {chengScene} from './cheng-scene.js';
import {ChengContact} from './cheng-contact.js';
import {script} from './cheng-notes.js';
import {details,stageData,integrate} from './index.js';
import {verdict} from './notes.js';

const source='https://x.com/cheng_zhenglin/status/2137841881212150237';
const bridge='7a9490c246fa492d37e749ec21d8fa2d681dd902c86577b78c7e27225b0fb1e6';
const helpers='6c5160ee2bbca8ae92ca038cbf72d3d7247da845d0a66d477caee9c0173b116e';

export async function prepareCheng(signal=new AbortController().signal){
  const [py,raw,lib,entry]=await Promise.all([
    python(),getSource(signal),adapter('cheng-helpers.py',helpers,signal),adapter('cheng-bridge.py',bridge,signal)
  ]);
  signal.throwIfAborted();
  await py.loadPackage('scikit-learn',{checkIntegrity:true});
  signal.throwIfAborted();
  py.FS.mkdirTree('/contact');
  py.FS.writeFile('/contact/play.py',raw);
  py.FS.writeFile('/contact/cheng_helpers.py',lib);
  globalThis.contact_enter=entered;
  py.runPython(entry);
  return {py,raw,source};
}

export async function policy(signal){
  const {py,raw}=await prepareCheng(signal);
  const fn=Object.fromEntries(['begin','resume','observe','plan','sample'].map(k=>[k,py.globals.get(k)]));
  return {
    raw,source,
    begin:({home,n,p})=>fn.begin(JSON.stringify({home,n,p})),
    resume:()=>JSON.parse(fn.resume()),
    observe:g=>JSON.parse(fn.observe(JSON.stringify(g))),
    plan:()=>JSON.parse(fn.plan()),sample:j=>JSON.parse(fn.sample(j)),
    destroy(){for(const f of Object.values(fn))f.destroy();delete globalThis.contact_enter}
  };
}

const mm=x=>(x*1000).toFixed(1);
const degrees=r=>(r*180/Math.PI).toFixed(1)+'°';
function requestLabel(job){
  const pretty=x=>Array.isArray(x)?'('+x.map(pretty).join(', ')+')':String(+x.toFixed(3));
  const args=[...job.args.map(pretty),...Object.entries(job.options).map(([k,v])=>k+'='+pretty(v))];
  return job.name+'('+args.join(', ')+')';
}
export function run(mj,options,py,t=(en,cn)=>en){
  const scene=chengScene(options),sim=new ChengContact(mj,scene);
  const {model,data}=sim,{keys,lines,guide}=script(scene,t);
  const labels={C:t('Scan','扫描'),Z:t('Move Z','升降'),G:t('Adjust gap','调整开度'),
    A:t('Turn','转动'),m:t('Move','移动'),return:t('Settle','落稳')};
  let trace,active,hands,motion,segment,returned;
  function clear(){
    trace=active=hands=motion=segment=null;
    returned=false;
  }
  clear();
  function* tick(){
    if(!sim.tick){
      clear();invoke('begin',()=>py.begin(scene));
      yield {line:keys.begin,value:'n = '+scene.n+' · p = '+scene.p.toFixed(3)};
    }
    trace=null;
    while(!segment&&!returned){
      const job=invoke('resume',()=>py.resume());
      const {lines:visited,...request}=job;
      const done=job.name==='return';
      active=done?null:{...request,issued:sim.tick};
      motion=labels[job.name];
      trace={lines:visited,step:sim.tick,kind:'play'};
      if(!done)sim.callbacks.push(job.name);
      yield {line:keys.resume,value:done?'return':requestLabel(job)};
      if(done){
        returned=true;
        scene.limit=Math.min(3200,sim.tick+40);
        break;
      }
      if(job.name==='C'){
        const geoms=invoke('geometry',()=>sim.geometry());
        yield {line:keys.surface,value:geoms.length+' × '+t('shape','几何体')};
        const cloud=invoke('observe',()=>py.observe(geoms));
        sim.latest={...cloud,tick:sim.tick};
        sim.scans.push(cloud.points);
        sim.onRead?.(geoms);
        sim.onCall?.(['C',job.args,cloud.points,cloud.mode]);
        yield {line:keys.scan,value:cloud.points+' · '+cloud.mode+' mm'};
      }else{
        segment=invoke('plan',()=>py.plan());
        active.n=segment.steps;active.j=0;
        sim.onCall?.([job.name,segment.args,segment.steps,segment.goal]);
        yield {line:keys.plan,value:job.name+' · '+segment.steps+' × 20 ms'};
      }
    }
    if(returned){
      hands=invoke('hold',()=>hands.map(a=>a.slice()));
      yield {line:keys.hold,value:(40-scene.limit+sim.tick+1)+' / 40'};
    }else{
      hands=invoke('sample',()=>py.sample(++active.j));
      if(active.j===active.n)segment=null;
      yield {line:keys.sample,value:active.name+' · '+active.j+' / '+active.n};
    }
    const setpoint=invoke('targets',()=>targets(hands,false));
    invoke('ctrl.set',()=>data.ctrl.set(setpoint));
    const z=hands.slice(0,scene.n).map(row=>mm(row[2])).join(' / ');
    yield {line:keys.target,value:'Z '+z+' mm'};
    return yield* nested('integrate',integrate(sim,keys,t));
  }
  function readout(){
    const evaluated=sim.inspectedAt===sim.tick;
    const count=evaluated?sim.placed+' / '+sim.count:'…';
    const first=sim.cube?[t('Turn','转角'),degrees(sim.hinge)]:[t('In place','就位'),count];
    const second=sim.bud?[t('Lid','盒盖'),degrees(sim.hinge)]:sim.pushes.length?
      [t('Shift','推移'),evaluated?mm(sim.pushes.at(-1).moved)+' mm':'…']:[t('Scans','扫描'),sim.scans.length];
    const last=sim.final?[t('Local test','本地判据'),verdict(sim.final,t)]:[t('Step','控制步'),sim.tick];
    return [first,second,last];
  }
  return {model,data,dt:.02,sim,keys,...stageData(sim),guide,lines,raw:py.raw,source,language:'Python',
    tick,reset(){clear();sim.reset()},kick:()=>sim.queue(),readout,
    detail:()=>({...details(sim),python:trace,active,hands,motion,cloud:sim.latest}),
    destroy(){sim.destroy();py.destroy()}};
}
export async function create(mj,options,signal,t){
  return run(mj,options,await policy(signal),t);
}
