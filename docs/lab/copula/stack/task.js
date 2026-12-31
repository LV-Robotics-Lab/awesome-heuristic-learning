// A fresh workcell per reset. Only the test and the display have scene access.
// Every policy observation and every motion comes from the current trial.
import {invoke,nested} from '../../calls.js';
import {Simulation} from './original/physics.js';
import {compileStart} from './original/starts.js';
import {stackedStart} from './original/letter-start.js';
import {seeded} from './original/challenge.js';
import {letterCamera} from './live/letter-camera.js';
import {LetterHand} from './live/letter-hand.js';
import {pointerInputs,samples} from './pointer.js';
import {tagCrops} from './patches.js';
import {advance,observe} from './live/steps.js';
import {fixtureAt,seed} from './cases.js';
import {explain,reason} from './guide.js';

const round=x=>+x.toFixed(3);
const mm=p=>Array.from(p,x=>round(1000*x));
const labelTime=s=>s.time.toFixed(3)+' s';

// Same initial poses and support offsets as test-stack.mjs. No runtime
// positions from the scorer are made available to the policy.
export function makeScene(mj,view,spec,single,{onFrame,manual=true}={}){
  const {word,test,top=0,yaw=0,dx=0}=spec;
  const s=new Simulation(mj,'jepa_arrange',word,seeded(seed),{mode:'rgb',limit:25000});
  try{
    const drag=test==='drag'||test==='original',pair=test==='pair'||test==='partial';
    if(test==='preset')stackedStart(s);
    if(pair||drag||test==='offset'){
      const [x,y]=s.goals[0];
      let poses=[[.083,0,0],[x,-.004,0],[.21,0,.06],[-.238,.04,-.03]];
      if(pair){
        poses[0]=[-.054,-.044,0];poses[1]=[-.054,-.044,0];poses[top][2]=yaw;
      }
      if(test==='offset'){
        const [gx,gy]=s.goals[3];
        poses=[[x,y,0],[-.144,-.009,-.16],[gx-dx,gy,yaw],[gx,gy,0]];
      }
      const item=new RegExp('(<body name="item'+top+'" pos="[^ ]+ [^ ]+ )[^"]+');
      compileStart(s,drag?s.xml:s.xml.replace(item,(_,prefix)=>prefix+'0.01525'),poses.slice(0,word.length));
    }
    s.manual=manual;
    view.bind(s,false);
    if(!single)letterCamera(s,view);
    const camera=s.readFrame;
    s.readFrame=()=>{
      const frame=single?{top:invoke('TableCamera.capture',camera)}:camera();
      if(test==='blank')frame.top.fill(0);
      if((test==='partial'||test==='blank')&&s.count<900){frame.left?.fill(0);frame.right?.fill(0)}
      onFrame?.(frame,s.count);
      return single?frame.top:frame;
    };
    return s;
  }catch(e){s.dispose();throw e}
}

// Wrapping calls does not change which branch runs. P / I / M are the
// minified agent's planning, motor and blockage functions respectively.
function traceHelpers(s,single){
  function wrap(owner,key,title){
    const fn=owner[key];
    if(typeof fn!=='function')throw Error('Missing '+title);
    owner[key]=function(...args){return invoke(title,()=>fn.apply(this,args))};
  }
  if(single){
    const motor=s.eye.d;
    wrap(motor,'P','P · plan');wrap(motor,'M','M · blocked');wrap(motor,'I','I · joint step');
  }else{
    wrap(s.eye.policy,'blocked','Policy.blocked');
  }
}

// Like the author's harness, read contact forces only to verify an actual
// grasp. IDs 8, 9 and 17, 18 are the finger links. Letters start at body 19.
export function contact(s){
  const mask=Array(s.word.length).fill(0);
  const force=mask.slice();
  if(s.status.some(Boolean)){
    const d=s.data,cs=d.contact;
    try{
      for(let k=0;k<d.ncon;k++){
        const c=cs.get(k);
        try{
          const a=s.geomBodies[c.geom1],b=s.geomBodies[c.geom2],index=Math.max(a,b)-19;
          const finger=[8,9,17,18].indexOf(Math.min(a,b));
          if(finger<0||index<0||index>=mask.length||c.efc_address<0)continue;
          const n=d.efc_force[c.efc_address];
          if(n>.002){mask[index]|=1<<finger;force[index]+=n}
        }finally{c.delete()}
      }
    }finally{cs.delete()}
  }
  return {mask,force,at:s.count};
}

// Only for the display after a manual release. The lower letter can be
// inferred from geometry even when it carries no load, so measure load too.
function supportForce(s,{i,j}){
  const d=s.data,cs=d.contact;
  let normal=0;
  try{
    for(let k=0;k<d.ncon;k++){
      const c=cs.get(k);
      try{
        const ids=[s.geomBodies[c.geom1],s.geomBodies[c.geom2]];
        if(c.efc_address>=0&&ids.includes(19+i)&&ids.includes(j<0?0:19+j))
          normal+=d.efc_force[c.efc_address];
      }finally{c.delete()}
    }
  }finally{cs.delete()}
  return {i,j,z:s.p[i][2],normal,time:s.time};
}

function monitor(s,record,c){
  // Preserve test-stack.mjs's exact 10-step sampling cadence, including
  // partial terminal batches. One controller step advances 0.002 seconds.
  if(s.count===0&&s.failed)return;
  record.initialVisible??=s.eye.visible;
  if(s.eye.waiting)record.held++;
  if(record.spec.test==='partial'&&s.count<=900&&(!s.eye.waiting||s.status.some(Boolean)))record.unsafe=true;
  if(s.phase!==record.prev){
    if(s.phase==='grasp')record.firstPick??=s.policy.i;
    if(record.prev==='grasp'&&s.phase==='recover')record.misses++;
    record.prev=s.phase;
  }
  if(!record.drop&&record.first&&s.phase==='return')record.drop=s.p.map(mm);
  if(s.phase==='lift'||s.phase==='transfer'){
    c.mask.forEach((m,i)=>{if((m===3||m===12)&&s.p[i][2]>.065)record.seen.add(i)});
  }
}

export function result(s,r){
  const {word,test,top=0,yaw=0,dx=0}=r.spec;
  const aligned=!!(s.success&&s.placed===word.length&&s.data.qpos[6]>.03&&s.data.qpos[14]>.03);
  const splits=s.eye.events?.map(p=>[p.i,round(p.dz*1000),p.park])||[];
  return {index:r.index,test,word,top,yaw,dx,initialVisible:r.initialVisible,
    firstPick:r.firstPick,misses:r.misses,held:r.held,unsafe:r.unsafe,
    droppedOn:r.drop?.slice(0,2),twoFingerLifts:[...r.seen],splits,
    aligned,time:round(s.time),reason:s.failed||null};
}

export function createTask(mj,view,options,t,original){
  const single=options.single,index=single&&options.index===28?48:options.index;
  const spec=fixtureAt(index),word=spec.word;
  const ui=explain(options,word,t);
  let s,r,latest,lastSide,inputs,frameId=0;
  const emit=(key,data,hold,mark)=>{
    if(key==='parallax')r.shifts.push([data[0],data[1]]);
    if(key==='upper')r.estimate={i:data[0],mm:data[1]*1e3,park:data[2],time:s.time,
      shifts:r.shifts,crops:tagCrops(s.eye,data[0],latest,lastSide)};
    const event=ui.at(key,data,hold,mark);
    // A decision, contact, or user intervention is a real suspension point.
    if(mark||['drop','result'].includes(key)){
      const text=event.value;
      if(r.history[0]?.text!==text){
        r.history.unshift({time:labelTime(s),text,key});
        if(r.history.length>18)r.history.pop();
      }
    }
    return event;
  };
  function onFrame(frame,count){
    r.shifts=[];
    const id=++frameId;
    latest={top:frame.top,count,id};
    if(frame.left)lastSide={left:frame.left,right:frame.right,count,id};
  }
  function reset(){
    view.cancelHand?.();
    s?.dispose();s=null;
    r={index,spec,misses:0,held:0,unsafe:false,seen:new Set(),shifts:[],history:[],
      lastMask:'',cameraRises:0,custom:false,force:false};
    latest=lastSide=null;
    s=makeScene(mj,view,spec,single,{onFrame});
    inputs=['pointer','collision'].includes(spec.test)?pointerInputs(view,s,spec.test==='collision'):null;
    s.traceDrop=true;
    traceHelpers(s,single);
    r.contact=contact(s);
    view.dirty=true;
  }
  function intervene(){
    if(!s)return;
    r.custom=true;
    r.estimate=null;r.support=null;
    if(s.done){
      r.seen.clear();r.misses=0;r.lastLift=-1;
    }
    if(r.force)s.drag=null;
    r.force=false;
    r.result=null;
  }
  // The short gesture from test-hand.mjs. Release *before* the first
  // integration pass. No hidden weld and no write to a free joint.
  function shortDrop(i,j){
    if(!s.success||s.hand||i===j||i<0||i>=word.length||j>=word.length)throw Error('No free drop');
    const [x,y]=j<0?[.162,.055]:s.p[j];
    intervene();
    const hand=new LetterHand(s,i);
    hand.move(s,x,y);
    hand.release();
    return {x,y,hand};
  }
  function* tick(){
    if(s.hand){
      const hand=s.hand;
      invoke('LetterHand.step',()=>hand.step(s,1));
      r.contact=invoke('loadedFingers',()=>contact(s));
      yield emit('hand',[hand.i,s.p[hand.i][2],hand.open],.002);
      if(!s.hand){
        // LetterHand.step normally takes this final observation inline. Put
        // that same call here so the new plan also appears in the trace.
        const pixels=invoke('readFrame',()=>s.readFrame());
        yield emit('capture',single?1:pixels.left?3:1);
        if(single){
          invoke('agent.observe',()=>s.eye.observe(pixels));
          yield emit('oldObservation',s.eye.visible);
        }else yield* nested('LetterEye.observe',observe.call(s.eye,pixels,emit));
        r.support=invoke('supportForce',()=>supportForce(s,s.lastDrop));
        yield emit('drop',r.support,.08,true);
      }
      return false;
    }
    if(inputs&&!r.custom&&inputs.events.has(s.count)){
      const command=invoke('shiftDrag',()=>inputs.apply(s.count));
      r.force=!!s.drag;
      yield emit('cursor',command,.18,true);
    }
    // Test inputs are applied on the same ten-step boundaries as the
    // published comparison. A user's own gesture takes over from here.
    if(!r.custom&&(spec.test==='drag'||spec.test==='original')&&s.count%10===0){
      if(s.phase==='transfer'&&!r.first){
        if(s.policy.i!==0)throw Error('Unexpected transfer target');
        const [x,y]=s.goals[0];
        r.first=s.count;s.drag={i:1,x,y};r.force=true;
        yield emit('startDrag',true,.18,true);
      }
      if(r.force&&s.count-r.first>=398){
        s.drag=null;r.force=false;yield emit('startDrag',false,.13,true);
      }
    }
    yield* nested('Simulation.advance',advance.call(s,emit,single));
    const c=r.contact=invoke('loadedFingers',()=>contact(s));
    if(s.count%10===0||s.done)monitor(s,r,c);
    const mask=c.mask.join('.');
    const i=c.mask.findIndex(m=>m===3||m===12);
    const newlyHigh=i>=0&&r.seen.has(i)&&r.lastLift!==i;
    if(i<0)r.lastLift=-1;
    if(i>=0&&(r.lastMask!==mask||newlyHigh||s.count%10===0)){
      if(newlyHigh)r.lastLift=i;
      yield emit('loaded',[c.mask[i],i,s.p[i][2]],newlyHigh?.14:0,newlyHigh);
    }
    r.lastMask=mask;
    if(inputs&&!r.custom&&samples.has(s.count)){
      const sample=invoke('audit',()=>[s.placed,s.eye.visible,word.length,s.phase]);
      yield emit('sample',sample,.22,true);
    }
    if(s.doneTicks)yield emit('settle',s.doneTicks);
    if(s.done){
      r.result=invoke('checkAlignment',()=>result(s,r));
      yield emit('result',r.result,0,true);
      return true;
    }
    return false;
  }
  function readout(){
    const score=r.result;
    const which=score?(score.aligned?t('Settled','归位'):score.reason?reason(score.reason,t):t('Miss','未完成')):
      s.hand?(s.hand.open?t('Dropping','放下'):t('Dragging','拖动')):s.eye.waiting?t('Waiting','等待'):ui.phase(s.phase);
    const p=ui.name(s.policy.i);
    return [[t('Placed','归位'),s.placed+' / '+word.length],
            [t('Tag pairs','标记对'),(s.eye.visible??'—')+' / '+word.length],
            [score?t('Result','结果'):t('Motion','动作'),!score&&p!=='—'&&!s.hand?p+' · '+which:which]];
  }
  reset();
  return {tick,reset,readout,intervene,shortDrop,dt:.002,paceByEvent:true,time:()=>labelTime(s),
    get grip(){return r.contact.at===s.count?r.contact:contact(s)},
    get sim(){return s},get record(){return r},get latest(){return latest},get sides(){return lastSide},
    ...ui,...original,language:'JavaScript',dispose(){s?.dispose();s=null}};
}
