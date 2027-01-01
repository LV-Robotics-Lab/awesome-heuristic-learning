import {control} from './controller.js';
import {guideFor} from './guide.js';
import {link,settings,describe} from './settings.js';
import {entered,nested} from '../calls.js';

const f=(x,n=1)=>Number(x).toFixed(n);
const compact=x=>Array.isArray(x)?x.map(compact).join(' '):typeof x==='number'?
  String(Number(x.toFixed(4))):String(x);
function targets(v){
  return v.map((a,i)=>(i?'R ':'L ')+a.map((x,j)=>f(x,j>=3&&j<6?2:1)).join(' ')).join(' · ');
}
function example([kind,n,v,extra],t){
  if(kind==='request')return t('Request RGB','申请 RGB');
  if(kind==='frame')return '#'+v+' · 640 × 480';
  if(kind==='target'||kind==='helper'&&n===49)return targets(v);
  if(kind==='verdict')return describe(v.reason,t)+' · '+v.ticks+' × 10 ms';
  if(kind==='step')return f(v/100,2)+' s · '+extra+t(' contacts',' 处接触');
  if(kind==='score')return v.join(' ')+' → '+extra.join(' ');
  if(kind==='push')return '#'+v+' · '+compact(extra)+' N';
  if(kind==='settle')return f(v/100,2)+' s';
  if(kind==='turn')return f(v*180/Math.PI,1)+'°';
  if(kind==='amplitude')return f(v,2)+' mm';
  if(kind==='command')return '#'+v+' · 16 '+t('targets','目标');
  if(kind==='closed')return t('Seated at ','已就位，')+f(v/100,2)+' s';
  if(kind==='set'&&n===21)return f(v[0]*180/Math.PI,2)+'° · '+f(v[1],2)+' mm²';
  return compact(v);
}

function* suspend(evt){yield evt}

export function assemble({driver,options,zh=false,observe=null}){
  const {sim,sources,calls}=driver,t=(en,cn)=>zh?cn:en;
  const {revision,task}=options;
  const main=revision==='idle'?'base.py':'policy.py';
  const program=sources[revision==='before'?'old.py':main],ref=sources['sim.py'];
  const {lines,guide,lookup}=guideFor(options,t,program,ref);
  const raw=program+'\n# sim.py\n'+ref+'\n# scene.py\n'+sources['scene.py'];
  const source=link+(revision==='before'?'README.md#why-the-earpiece-failed':main);
  let pending,state,verdict,visits,mark;
  const paths=Array.from({length:task==='markers'?2:task==='letters'||task==='disturbed'?4:1},
    ()=>new Float32Array(3*3632));
  let count=0;
  function sample(){
    const {meta,data}=sim;
    // Read the same positions that the trial's scorer sees after mj_step.
    const index=meta.body.indexOf('item0');
    for(let obj=0;obj<paths.length;obj++){
      const j=3*(index+obj);
      paths[obj].set(data.xpos.subarray(j,j+3),3*count);
    }
    count++;
    if(task==='bud'){
      const plate=meta.geom.indexOf('plate');
      const edge=data.geom_xpos[3*plate]-meta.size[3*plate];
      if(state.rim==null&&data.xpos[3*index]>=edge)state.rim=sim.now;
      // First direct contact, or when the red body's centre reaches the
      // left edge of the lid. Different layouts can approach from elsewhere.
      if(sim.first.bud!=null||sim.first.left!=null||state.rim!=null)mark=true;
    }
  }
  function reset(){
    pending=driver.begin(options);
    if(pending[0]!=='init')throw Error('Expected initial state');
    state={counts:null,command:null,aim:null,group:null,area:null,hit:null,hand:null,
      lifts:[],bits:[],pushes:[],hint:null,closed:false,mask:null,turn:false,push:null,
      target:null,source:0,active:'init',readings:0};
    verdict=null;visits=[];mark=false;count=0;sample();
  }
  reset();

  function update(event){
    const [kind,n,v,more]=event;
    state.source=n;state.active=kind;
    if(kind==='frame'){
      state.readings=v;state.aim=state.hit=state.area=state.counts=null;
    }else if(kind==='masks')state.counts=v;
    else if(kind==='target')state.command=v;
    else if(kind==='set'){
      if(n===21)state.area=v;
      if(n===13){state.area=null;state.hit=null}
      if(n===25)state.hit=v;
      if(n===33)state.target=v;
      if(n===60)state.aim=v;
      if(n===72)state.group=v;
    }else if(kind==='helper'&&(n===16||n===26)){
      state.aim=v;
    }else if(kind==='branch'&&[44,68,84].includes(n)){
      if(v||n===84)state.mask=n===44?'cube':n===68?'letters':v?'markers':'bud';
    }else if(kind==='closed')state.closed=true;
    else if(kind==='turn')state.turn=true;
    else if(kind==='withdraw')state.withdrawn=v;
    else if(kind==='handoff')state.handoff=v;
    else if(kind==='push'){
      state.push={item:v,force:more,at:sim.now};state.pushes.push({at:sim.now,item:v});
    }else if(kind==='amplitude')state.pushes.at(-1).mm=v;
    else if(kind==='score'){
      state.bits=v;state.lifts=more;
    }else if(kind==='verdict'){
      verdict=v;
      if(v.reason.startsWith('policy '))throw Error(v.reason);
    }
    if(kind==='step'||kind==='score'){
      if(kind==='step')sample();
      if(task==='bud')return;
      if(task==='disturbed')mark=sim.first.push!=null;
      else if(task==='cube')mark=state.turn;
      else mark=state.lifts.some(x=>x>0);
    }
  }

  function* tick(){
    visits=[];
    for(;;){
      const event=pending||driver.advance();pending=null;
      const [kind,n,v,,stack]=event;
      if(kind==='end'){
        if(!verdict||v.reason!==verdict.reason)throw Error('Verdict changed');
        return true;
      }
      const prior=mark;
      update(event);observe?.(event);
      const line=lookup.get(kind==='verdict'?-206:n);
      if(line===undefined)throw Error('No live explanation for '+kind+' '+n);
      visits.push(n);
      for(const name of calls)entered(name);
      calls.length=0;
      const hold=!prior&&mark ? 0.68 : kind==='step' ? 0.010 : kind==='frame'?.27:kind==='masks'?.18:
        (kind==='set'&&n===21)?.002:kind==='settle'?.2:kind==='push'?.18:0;
      const owner=stack.join(' › ')||'trial';
      yield* nested(owner,suspend({line,value:example(event,t),hold}));
      if(kind==='score')return false;
    }
  }
  function detail(){
    const scene=sim.pose();
    return {tt:{...scene,...state,paths:paths.map(a=>a.slice(0,3*count)),visits:visits.slice(),verdict}};
  }
  function readout(){
    const bits=state.bits;
    const right=bits.some(x=>(x&12)===12),left=bits.some(x=>(x&3)===3);
    const held=left?(right?t('Both','双爪'):t('Left','左')):right?t('Right','右'):'—';
    const answer=verdict?describe(verdict.reason,t):held;
    const out=[[t('RGB reads','读图'),String(state.readings)],
      [verdict?t('Verdict','判定'):t('Grip','夹持'),answer]];
    if(task==='bud'||task==='cube'){
      const a=sim.data.qpos.at(-1);
      out.push([task==='bud'?t('Lid','盖角'):t('Turn','转角'),f(Math.abs(a)*180/Math.PI,1)+'°']);
    }else out.push([t('Lifted','提起'),state.lifts.filter(n=>n>=4).length+'/'+(task==='markers'?2:4)]);
    return out;
  }
  const initial=sim.meta;
  return {observationOnly:true,visual:{meta:initial,zh,options},lines,raw,source,language:'Python',guide,
    time:()=>f(sim.now/100,2)+' s',dt:.01,paceByEvent:true,tick,reset,readout,detail,
    sampleIndex:()=>sim.now,checkpoint:()=>mark,result:()=>verdict,dispose:driver.dispose};
}

export async function load({mj,zh=false,signal,options=settings(new URLSearchParams())}){
  const driver=await control(mj,signal);
  return assemble({driver,options,zh});
}
