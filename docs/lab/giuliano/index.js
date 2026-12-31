import {entered} from '../calls.js';
import {assets} from './world.js';
import {controller} from './python.js';
import {guide} from './guide.js';
import {revision} from './manifest.js';

const source='https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/blob/'+revision+'/policy.py';
const deg=r=>(r*180/Math.PI).toFixed(1)+'°';
const mm=r=>(1000*r).toFixed(1)+' mm';
const xy=(a,b)=>a.toFixed(1)+' '+b.toFixed(1)+' mm';
const verdict=(r,t)=>r.passed?t('Pass','通过'):t('Fail','未通过');
const phaseEnd=new Set(['step','settle','rest','result']);
const pause={rgb:.24,mask:.09,glyph:.13,retry:.1,revisit:.42,side:.2,pick:.16,put:.12,placed:.06};

function camera(task){
  const start={eye:[.075,-1.06,1.19],target:[0,-.018,.136],duration:1.6};
  const broad={eye:[.056,-.58,.855],target:[0,-.016,.084],fov:40,fit:1.32,start};
  if(task==='letters'||task==='recovery'){
    // These four decals exist only in the spectator camera. The rasterizer
    // that feeds play() receives exactly the geoms in the author's MJCF.
    return {...broad,letterGoals:[0,1,2,3].map(i=>[(i-1.5)*.1,-.148])};
  }
  if(task==='cube')return {...broad,eye:[.276,-.415,.355],target:[0,0,.08]};
  if(task==='markers')return {...broad,eye:[.083,-.592,.586],target:[0,.025,.09]};
  return {...broad,eye:[.102,-.583,.517],target:[-.02,-.003,.064]};
}

// Read only the just-completed tick. Nothing in this spectator diagnostic
// is passed into play(). The original judge separately audits all substeps.
function contact(world){
  const n=world.items,t=world.tick-1,f=world.field('loads'),flags=world.field('contacts');
  let weaker=0,touch=false;
  for(let i=t*5*n;i<(t+1)*5*n;i++){
    const k=8*i;
    weaker=Math.max(weaker,Math.min(f[k],f[k+1]),Math.min(f[k+3],f[k+7]));
    if(flags[i]&32)touch=true;
  }
  return {weaker,touch};
}

function label(kind,x,state,t){
  switch(kind){
    case 'setup':return x;
    case 'settle':return state.at+' / 40';
    case 'rgb':return '#'+state.views+' · '+x.slice(0,10);
    case 'mask':return x[0].join(' ')+' · '+x[1]+' px';
    case 'angle':return deg(x);
    case 'glyph':case 'revisit':return 'JEPA'[x[0]]+' · '+xy(x[1],x[2])+' · '+deg(x[3]);
    case 'placed':return 'JEPA'[x]+' ✓';
    case 'retry':return t('Request RGB','请求新图');
    case 'side':return x>0?t('Right','右'):t('Left','左');
    case 'pick':case 'put':return 'LR'[x[0]]+' · '+xy(x[1],x[2])+' · z '+x[3];
    case 'command':{
      const q=x.targets;
      if(x.segments.length!==1)return 'L '+mm(q[6])+' · R '+mm(q[14]);
      const arm=x.segments[0][0],j=8*arm;
      return 'LR'[arm]+' · '+xy(q[j+2]*1000,q[j]*1000)+' · '+mm(q[j+6]);
    }
    case 'step':return '#'+state.at+' · '+state.weaker.toFixed(2)+' N'+(state.touch?' · J ↗':'');
    case 'rest':return state.rest+' × 10 ms';
    case 'result':return verdict(x,t)+' · '+(x.passed?x.ticks+' × 10 ms':x.failures.join(', '));
    default:throw Error('Unknown event '+kind);
  }
}

function measurements(world,s,t){
  const task=world.start.task,q=world.data.qpos,score=s.result;
  const rows=[[t('RGB reads','读图'),s.views]];
  if(task==='cube')rows.push([t('Turn','转角'),deg(q[23])]);
  else if(task==='recovery')rows.push([t('Pushes','受推'),s.pushes]);
  else if(task==='letters')rows.push([t('J height','J 高度'),mm(q[18])]);
  else if(task==='pod')rows.push([t('Bud height','耳机高度'),mm(q[18])]);
  else rows.push([t('Lower pen','较低笔高'),mm(Math.min(q[18],q[25]))]);
  rows.push(score?[t('Result','判分'),verdict(score,t)]:[t('Pinch','夹力'),s.weaker.toFixed(2)+' N']);
  return rows;
}

export function simulation(world,agent,zh=false){
  const t=(en,cn)=>zh?cn:en,{task,seed}=world.start;
  const {lines,keys,guide:notes}=guide(task,t);
  let s,buffer,oldView,delta;
  function reset(){
    buffer=agent.reset(world);
    s={at:0,views:0,captured:null,pushes:0,rest:0,weaker:0,touch:false,lastTouch:-1e4,
      kind:'',line:null,visits:[],result:null,command:null,stroke:null,turned:false,decision:false};
    delta=null;oldView=0;
  }
  reset();
  return {
    data:world.data,mj:world.mj,visual:world.visual,model:world.spec,
    camera:camera(task),lines,guide:notes,language:'Python',raw:agent.raw,source,
    dt:.01,paceByEvent:true,reset,
    checkpoint:()=>s.decision,
    readout:()=>measurements(world,s,t),
    *tick(){
      s.visits=[];
      for(;;){
        if(!buffer.length)buffer=agent.resume();
        const [kind,line,x,tick,calls,visits]=buffer.shift();
        for(const name of calls)entered(name);
        s.kind=kind;s.line=line;s.visits.push(...visits);
        if(kind!=='step'&&kind!=='command')s.command=null;
        if(tick!==null)s.at=tick;
        if(kind==='command')s.command=x;
        if(kind==='rgb'){s.views++;s.captured=tick}
        if(kind==='settle'||kind==='step'||kind==='rest'){
          const {touch,weaker}=contact(world);
          s.weaker=weaker;s.touch=touch;
          if(touch){
            // Only expose a stroke after a measured J/paddle contact. The
            // displacement starts at the same trace row used by the judge.
            if(x!==null&&s.stroke!==x&&kind==='step'){
              s.pushes++;s.stroke=x;
              const q=world.field('trace'),i=x*world.spec.nq+16;
              delta={x:q[i],y:q[i+1],at:s.at};
            }
            s.lastTouch=s.at;
          }
          if(kind==='rest')s.rest++;
        }
        if(kind==='result')s.result=x;
        s.decision=task==='recovery'?kind==='revisit':task==='cube'?kind==='step'&&!s.turned&&world.data.qpos[23]>.35:
          task==='letters'?kind==='pick':kind==='put';
        if(task==='cube'&&s.decision)s.turned=true;
        const boundary=phaseEnd.has(kind);
        yield {line:keys.get(kind),value:label(kind,x,s,t),
          hold:boundary?.01:pause[kind]||0};
        if(boundary)return kind==='result';
      }
    },
    detail(){
      const giuliano={seed,kind:s.kind,at:s.at,views:s.views,captured:s.captured,
        command:s.command,touches:s.pushes,contact:s.touch,recent:s.at-s.lastTouch<40,line:s.line,visits:s.visits,
        result:s.result,decision:s.decision};
      if(s.views!==oldView){
        giuliano.pixels=world.pixels.slice();
        oldView=s.views;
      }
      let act;
      if(delta&&s.at-delta.at<66){
        const {x,y,at}=delta,q=world.data.qpos;
        act={delta:[x,y,q[16]-x,q[17]-y,(s.at-at)/2]};
      }
      return {giuliano,act};
    }
  };
}

export async function load({zh=false,signal,options}){
  const [world,agent]=await Promise.all([
    assets(signal).then(make=>make(options)),controller(signal)
  ]);
  try{return {...simulation(world,agent,zh),destroy:()=>agent.destroy()}}
  catch(error){agent.destroy();throw error}
}
