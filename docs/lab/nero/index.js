// MuJoCo, the instrumented Python controller and the evaluator run here.
// Only depth, calibration, time and joint measurements cross into the policy.
import {invoke} from '../calls.js';
import {fixtures} from './fixtures.js';
import {world} from './world.js';
import {bind,loadPolicy,source} from './controller.js';
import {audit} from './audit.js';
import {script} from './trace.js';

function preview({depth,groups}){
  // Map only the latest sensor frame to ink. This copy is never read back.
  const rgb=new Uint8ClampedArray(480*270*3);
  const colors=[[255,123,78],[95,216,204],[240,188,96],[202,172,244],[250,152,181],[160,212,102]];
  for(let j=0,i=0;j<540;j+=2)for(let k=0;k<960;k+=2){
    const p=j*960+k,g=groups?.[p],z=depth[p];
    if(g){
      const c=colors[g%colors.length];
      rgb[i++]=c[0];rgb[i++]=c[1];rgb[i++]=c[2];
    }else{
      const u=z>0?Math.max(.02,Math.min(1,1.3-z)):0;
      rgb[i++]=7+172*u;rgb[i++]=12+186*u;rgb[i++]=16+192*u;
    }
  }
  return rgb;
}
const mm=x=>x.toFixed(2)+' mm';
export async function load({mj,zh,options={task:'impact'},signal=new AbortController().signal}){
  const t=(en,cn)=>zh?cn:en,key=options.task;
  const [sim,policy]=await Promise.all([world(mj,key,signal),loadPolicy(signal)]);
  const app=bind(mj,sim,policy),check=audit(mj,sim,app);
  const {lines,guide,emit}=script(t);
  const {model:m,data:d,spec}=sim,total=spec.objects.length;
  const cloth=spec.objects.filter(o=>o.flex!=null).map(o=>{
    const i=o.flex,b=m.flex_elemdataadr[i],n=3*m.flex_elemnum[i];
    return {...o,faces:Uint32Array.from(m.flex_elem.subarray(b,b+n))};
  });
  let path,at,last,stage,note,found,display,until,grips,cancels,photo;
  function reset(){
    app.reset();check.reset();
    path=[];at=last=note=display=until=photo=null;stage='settle';grips=cancels=0;found=false;
  }
  reset();
  const yn=b=>b?t('Pass','通过'):t('Reject','不通过');
  function output(k,v){
    const e=app.current;
    switch(k){
      case 'sense':return (v?t('Grip check','夹取复核'):t('Table scan','桌面扫描'))+' · 960 × 540';
      case 'patches':return v+t(' depth groups',' 个深度分组');
      case 'pose':return yn(v[0])+' · ('+v[1]+', '+v[2]+') mm';
      case 'sweep':case 'safe':case 'delivery':case 'protected':case 'clear_fingers':return yn(v);
      case 'phase':return v;
      case 'target':return 'q₀ '+v[0].toFixed(3)+' rad · '+mm(v[1]*1000);
      case 'step':return v+' × 1 ms · '+mm((d.qpos[7]-d.qpos[8])*1000);
      case 'start_attempt':return v[0]+' · '+v[1]+' mm';
      case 'finish_attempt':return (last||'')+' · '+(sim.step*.001).toFixed(3)+' s';
      case 'cancel':return mm(e.mismatch_mm)+' > 16 mm';
      case 'abort':return t('Empty grip','空抓');
      case 'mismatch_mm':return mm(v.mismatch_mm);
      case 'measured':return mm(v.measured);
      case 'release':return v.release.toFixed(3)+' s';
      default:throw Error('Missing observation for '+k);
    }
  }
  function* tick(){
    path=[];
    // The sequence starts at the last suspension and stops after a real
    // physics tick or a discrete decision, whichever comes first.
    for(;;){
      const item=until==null&&app.next();
      if(!item)break;
      const [kind,value,[line,a,b]]=item;
      const k=kind!=='report'?kind:Object.keys(value)[0];
      path.push(line);
      at=a==null?line:{line,span:[a,b]};
      stage=app.phase;
      if(k==='start_attempt'){last=app.current.name;note=null}
      if(k==='mismatch_mm')note=mm(value.mismatch_mm);
      if(k==='cancel'){cancels++;note=mm(app.current.mismatch_mm)+' > 16 mm'}
      if(k==='measured'){grips++;note=null}
      if(k==='finish_attempt')note=null;
      found||=key==='impact'?k==='cancel':k==='measured';
      const hold=k==='step'?value/1000:k==='target'?0:k==='cancel'?.85:k==='mismatch_mm'?.48:
        k==='patches'||k==='start_attempt'?.20:k==='measured'||k==='sense'?.16:k==='phase'?.035:0;
      yield emit(k,output(k,value),hold);
      if(k==='step'||hold)return false;
    }
    if(until==null)until=check.settle();
    stage='settling';at=null;
    if(sim.step<until){
      const n=Math.min(20,until-sim.step);
      invoke('audit.settle',()=>invoke('mj_step',()=>sim.tick(null,n)));
      yield emit('settle',(sim.step*.001).toFixed(3)+' s',n*.001);
      return false;
    }
    const result=invoke('audit.result',check.result);
    stage='done';
    yield emit('score',result.carried+' / '+total+t(' delivered',' 件搬运成功'));
    return true;
  }
  function readout(){
    const a=check.final;
    return a?[[t('Delivered','搬运成功'),a.carried+' / '+total],
        [t('Replans','重规划'),String(a.replans)],[t('In bin','箱内'),a.inside+' / '+total]]:
      [[t('Gap','开口'),mm((d.qpos[7]-d.qpos[8])*1000)],
        [t('Grips','闭爪'),String(grips)],[t('Replans','重规划'),String(cancels)]];
  }
  function detail(){
    const scan=app.scan;
    let pixels;
    if(scan?.depth){
      const code=scan.index*2+Number(!!scan.groups);
      if(code!==display){
        display=code;pixels=preview(scan);
        photo={time:scan.step*.001,detail:scan.detail,grouped:!!scan.groups};
      }
    }
    return {nero:{stage,path,at,pixels,photo,found,grips,cancels,note,phase:app.phase,
      active:app.current?.name,
      aim:app.current?.close==null&&app.current?.xy?{xy:app.current.xy,axis:app.current.axis,gap:app.current.opening,z:app.current.tip}:null,score:check.final,pressure:check.pressure}};
  }
  return {model:m,data:d,paceByEvent:true,dt:.001,tick,reset,readout,detail,
    checkpoint:()=>found,source,raw:policy.raw,language:'Python',lines,guide,
    renderExtras(d,extra){
      const i=fixtures.gripper,p=d.xpos,r=d.xmat;
      extra.tip=[0,1,2].map(k=>p[3*i+k]+.118*r[9*i+3*k+2]);
    },
    flex:!!cloth.length,camera:{key,cloth},result:()=>check.final,
    destroy(){check.destroy();app.destroy();sim.destroy()}};
}
