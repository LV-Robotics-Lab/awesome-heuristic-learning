// DexCuber, 8august8, MIT. src/worker.js with resumable call boundaries.
// Model time, the controller, physical contacts and pass tests are upstream.
import {invoke,nested} from '../calls.js';
import {world} from './world.js';
import {setup,quarter} from './input.js';
import {describe,pose,targets,bodyTurn} from './observe.js';
import {makeAnchor,schedule} from './anchor.js';
import {makeAudit} from './audit.js';
import {makeServo} from './servo.js';
import {listing} from './notes.js';

const source='https://github.com/8august8/dexcuber/blob/85e30ef9ea4cb16255b27fcfc05bee8c66182ec8/src/worker.js';
const event=(line,value,hold=0)=>({line,value,hold});
const deg=value=>value.toFixed(2)+'°';
const peak=arr=>Math.max(...arr).toFixed(2)+' N';
const states=['Cross','F2L','OLL','PLL'];

export async function load({zh=false,options={},engine}={}){
  const t=(en,cn)=>zh?cn:en;
  const {m,model,meta,planner,observer,rows,coeff,tables,raw,visual}=engine??await world();
  const {word}=setup(options.scramble);
  const mode=options.plan==='lookahead'?'lookahead':'human';
  const {lines,guide}=listing(t);
  let d,audit,servo,solution,plan,phase,cursor,action,checked,last,report,rowIndex,stepCount;
  // These hooks run inside the functions doing the work. Repeated calls stay
  // repeated. Neither the display nor the test results feed the controller.
  function traced(obj,namespace,keys){
    const copy={...obj};
    for(const key of keys)copy[key]=(...args)=>invoke(namespace+'.'+key,()=>obj[key](...args));
    return copy;
  }
  const search=traced(planner,'planner',['plan','apply','turn','normalize']);
  const eye=traced(observer,'observer',['evaluate','initialize']);

  function* drive(u,profile,active,settling){
    invoke('servo.drive',()=>servo.drive(u,profile));
    yield event(5,'52 · '+d.ctrl[0].toFixed(3)+' … '+d.ctrl[51].toFixed(3));
    invoke('mj_step',()=>m.mj_step(model,d));
    stepCount++;
    yield event(6,stepCount+' ms');
    invoke('servo.read',()=>servo.read());
    yield event(7,peak(servo.raw));
    invoke('audit.sample',()=>audit.sample(active,settling,Math.min(cursor+1,plan.turns.length),action?.key,phase));
    yield event(8,audit.warn.size?[...audit.warn].join(' · '):stepCount+' ms',.001);
    // A null sentinel closes exactly one physics cycle in the gallery.
    yield null;
  }

  function* solve(){
    const state=search.apply(tables.solved,quarter(word));
    const recipe=invoke('describe',()=>describe(search,tables,state,mode,meta));
    plan=recipe.plan;
    const {expected,moves}=recipe,{turns,rot}=plan;
    const script=invoke('schedule',()=>schedule(plan,meta));
    const frame0=invoke('pose',()=>pose(plan.centres,tables));
    eye.initialize(d,expected[0],frame0,meta.states.C.target);
    servo=invoke('makeServo',()=>makeServo(m,model,d,meta.settings));
    invoke('mj_forward',()=>m.mj_forward(model,d));
    invoke('servo.read',()=>servo.read());
    audit=invoke('makeAudit',()=>makeAudit(m,model,d,servo,meta,expected,eye));
    const anchors=invoke('makeAnchor',()=>makeAnchor(meta.tuning.anchor,frame0,rows,coeff,meta.tuning.tip));
    let at='C',tilt=frame0.clone();
    yield event(0,turns.length+' × 90° · '+plan.centres,.34);

    function* hold(count,settling){
      const s=meta.states[at];
      const u=invoke('anchors.apply',()=>anchors.apply(Float64Array.from(s.hold)));
      const profile=meta.profiles[s.profile];
      phase=settling?'final_hold':'pregrip';
      rowIndex=null;
      yield event(1,phase+' · '+count+' ms',.07);
      for(let n=0;n<count;n++)yield* nested('step',drive(u,profile,-1,settling));
    }
    function* check(i,landing){
      const r=invoke('audit.check',()=>audit.check(i,tilt,landing));
      if(landing&&r.ok)checked++;
      last={i,ok:r.ok,landing,frame:r.frame_deg,angle:r.hinge_deg,block:r.block_deg,
        matched:[...(r.stickers??"")].filter((letter,k)=>letter===expected[i][k]).length};
      yield event(landing?9:10,i+' · '+last.matched+'/54 · '+deg(r.hinge_deg),landing?.235:.045);
      return r;
    }
    yield* nested('hold',hold(meta.pregrip_ticks,false));
    yield* nested('handoff',check(0,false));
    loop:for(action of script.out){
      const key=action.key;
      if(audit.warn.size)break;
      const a=meta.actions[key];
      if(!a||a.from!==at)throw Error('Missing transition '+key);
      let face=-1,unwindFront=false;
      for(let j=0;j<a.phases.length;j++){
        const [begin,name,,id]=a.phases[j];
        invoke('anchors.prepare',()=>anchors.prepare(a,j,d.qpos,unwindFront));
        const end=a.phases[j+1]?.[0]??a.ticks;
        const profile=meta.profiles[id];
        phase=meta.frames[a.token]?'body_'+a.token:name;
        yield event(2,key+' · '+phase+' · '+(end-begin)+' ms',.018);
        if(name==='turn'){
          face=invoke('targets',()=>targets(moves[cursor],audit.hinges));
          yield event(3,moves[cursor]+' · '+face,.07);
        }
        const landing=name==='check'||name==='landing';
        const active=name==='turn'||name==='trim'||landing?face:-1;
        for(let k=begin;k<end;k++){
          rowIndex=a.start+k;
          const x=160*rowIndex;
          const row=invoke('anchors.apply',()=>anchors.apply(rows.subarray(x,x+160),k));
          yield event(4,'#'+rowIndex+' · '+row[0].toFixed(4)+' …');
          yield* nested('step',drive(row,profile,active,false));
        }
        if(landing){
          const r=yield* nested('landing',check(cursor+1,true));
          unwindFront=key==='C:F'&&turns[cursor+1]==='U'&&cursor+1!==rot&&r.frame_deg>4;
          if(!r.ok)break loop;
        }
      }
      if(meta.frames[a.token])tilt.premultiply(invoke('bodyTurn',()=>bodyTurn(a.token))).normalize();
      else if(a.token)cursor++;
      at=a.to;
      yield* nested('handoff',check(cursor,false));
    }
    const complete=!audit.warn.size&&cursor===turns.length&&Math.abs(tilt.w)>.999999;
    action=null;
    if(complete)yield* nested('hold',hold(meta.confirm_ticks,true));
    report=invoke('audit.report',()=>audit.report(complete));
    phase=report.ok?'solved':'failed';
    yield event(11,report.ok?'✓ '+checked+' / '+turns.length:report.issues.join(' · '));
  }
  function reset(){
    solution?.return();audit?.free();servo?.free();d?.delete();
    d=new m.MjData(model);
    plan=action=audit=servo=last=report=rowIndex=null;
    phase='pregrip';cursor=checked=stepCount=0;
    solution=solve();
  }
  function* tick(){
    const result=yield* nested('solve',(function*(){
      while(true){
        const {done,value}=solution.next();
        if(done)return true;
        if(value===null)return false;
        yield value;
      }
    })());
    return result;
  }
  function detail(){
    let count=0;
    const stage=states[plan?.stages.findIndex(n=>(count+=n)>cursor)];
    return {phase,cursor,stage,checked,last,stepCount,report,
      turns:plan?.turns,stages:plan?.stages,skill:action?.skill,key:action?.key,digit:action?.digit,
      forces:servo?.raw.slice(),word,rowIndex};
  }
  function readout(){
    const n=plan?.turns.length??0;
    const status=report?(report.ok?t('Solved','还原成功'):t('Failed','未通过')):
      phase==='pregrip'?t('Grip','抓握'):phase==='final_hold'?t('Hold','保持'):
      (plan?.turns[cursor]??'–')+' · '+phase.replace('body_','↻ ');
    return [[t('Verified','已核验'),checked+' / '+n],[t('Motion','动作'),status],
      [report?t('Steady','稳定'):t('Max pad','最大指力'),report?report.settled_ms+' ms':servo?peak(servo.raw):'—']];
  }
  reset();
  return {mj:m,model,get data(){return d},language:'JavaScript',lines,raw,source,visual,guide,
    camera:{scene:'dexcuber'},dt:.001,paceByEvent:true,prime:true,
    time:()=>((stepCount-meta.pregrip_ticks)/1000).toFixed(3)+' s',
    checkpoint:()=>!!last?.landing,readout,detail,reset,tick,
    free(){solution.return();audit?.free();servo?.free();d.delete()}};
}
