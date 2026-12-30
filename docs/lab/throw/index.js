import {lesson} from './lesson.js';
import {settings} from './settings.js';
import {Run,learnThrow,pathPoints} from './engine.js';
import {nested} from '../calls.js';
import {program} from './lines.js';
import {revision} from './revision.js';

const root='https://github.com/Misakago/make-it-miss/blob/'+revision+'/src/';
const sources={before:'policy/practice',hand:'policy/toss',wait:'lab/fixedWait',after:'sim/learn',learn:'sim/learn'};
const mm=n=>Number.isFinite(n)?(n*1e3).toFixed(1)+' mm':'—';
const sec=n=>n.toFixed(3)+' s';
async function read(file){
  const r=await fetch(new URL(file,import.meta.url));
  if(!r.ok)throw Error(file+' HTTP '+r.status);
  return r.text();
}

export async function resources(){
  const paths=[...new Set(Object.values(sources))];
  const [xml,starts,...raw]=await Promise.all(['panda.xml','starts.json',
    ...paths.map(s=>s.split('/')[1]+'.txt')].map(read));
  return {xml,starts:JSON.parse(starts),originals:Object.fromEntries(paths.map((s,i)=>[s,raw[i]]))};
}

export function session(mj,files){
  const {xml,starts}=files;
  const lab=lesson(mj,xml,starts);
  const {sim}=lab;
  return {dispose:()=>sim.dispose(),create(options,zh=false){
    const t=(a,b)=>zh?b:a;
    const opts=settings(new URLSearchParams(options));
    const lessonMode=opts.revision==='learn';
    const phases=zh?{
      approach:'靠近',grasp:'抓取',lift:'抬起',carry:'移动',avoid:'绕障',hover:'瞄准',
      swing:'挥臂',release:'松手',flight:'飞行',settle:'落点',success:'接住',failure:'未接住'
    }:{
      approach:'Reach',grasp:'Grip',lift:'Lift',carry:'Move',avoid:'Avoid',hover:'Aim',
      swing:'Swing',release:'Open',flight:'Flight',settle:'Landing',success:'Caught',failure:'Miss'
    };
    const codes={before:t('Original','原版'),wait:t('+140 ms','等 140 ms'),hand:t('Handwritten','手写版'),after:t('Fitted','拟合版')};
    let run,spec,kind,lessonLog,learning,fit,prior,book,replace,field,
      table,record,released,trial,phase,validation;
    const start=(version,candidate)=>{
      kind=version;
      spec=lab.pick({...opts,revision:version},candidate);
      book=program(spec.policy,t,lessonMode);
      replace=true;
      run=new Run(sim,spec);
      field=pathPoints(spec.scenario);
      record=[];
      phase=run.frame.phase;
      trial=run.frame;
      released=false;
    };
    function reset(){
      lessonLog=[];
      learning=null;
      fit=prior=validation=null;
      table=[];
      start(lessonMode?'before':opts.revision);
      lessonLog.push(run.frame);
    }
    reset();
    function addEvents(frame){
      for(const e of frame.events)if(!record.includes(e))record.push(e);
    }
    function* stop(name,value,hold=0){
      if(book.ids[name]===undefined)throw Error('Unmapped expression '+name);
      yield {line:book.ids[name],value,hold};
    }
    function* perform(iterator){
      try{
        for(;;){
          const next=iterator.next();
          if(next.done)return next.value;
          const [name,a,b,c]=next.value;
          let v,hold=0;
          switch(name){
            case 'drive':
              released=false;
              v='Y '+mm(a.cup[1])+' · '+(a.barrier?t('wall up','有墙'):t('clear','畅通'));
              break;
            case 'solve': {
              trial=sim.frame();
              phase=b;
              addEvents(trial);
              v=sec(a)+' · '+(c?t('closed','夹紧'):t('open','松开'));
              if(trial.events.some(e=>e.type==='rim')){
                hold=.5;
                v=t('Rim offset ','杯口偏差 ')+mm(record.findLast(e=>e.type==='rim').value);
              }
              break;
            }
            case 'settle':
              phase=sim.phase;
              v=b?phases[phase]:a+' / 51';
              hold=.01;
              break;
            case 'observe':
              phase=b;
              v='Y '+mm(a.cupY)+' · v '+a.vy.toFixed(3)+' m/s';
              if(['swing','release','flight'].includes(b))hold=b==='flight'?.021:.013;
              break;
            case 'aim':v=a.map(mm).join(' · ');break;
            case 'open':
              v=a?t('Commit','出手'):c?t('Blocked','路径受阻'):b?t('Wait','等待'):t('Arm moving','准备中');
              // Stop on the decision until the next real update. Never move
              // the cursor through calls skipped during the flight.
              if(!a&&kind!=='wait')hold=.010;
              break;
            case 'waitTicks':v=a+' / 14';hold=.010;break;
            case 'swing':v=sec(a)+' · '+b/2*10+' ms';phase='swing';hold=.30;break;
            case 'release':
              released=sim.task.ball==='red';
              phase='release';
              v=sec(a);hold=.29;break;
            case 'launch':
              learning={stage:name};
              v=a.toFixed(3)+' m/s · '+mm(b);learning.value=v;hold=.70;break;
            case 'amplitude':
              v=mm(a)+' · n = '+b;learning={stage:name,value:v};hold=.61;break;
            case 'forecast':
              table.push({i:a,error:b});v='#'+(a+1)+' · '+b.toFixed(3)+' mm';
              learning={stage:name,value:v};hold=.23;break;
            case 'pair':
              v=(b+1)+' / 6 · '+(a.before.success?'✓':'×')+' → '+(a.after.success?'✓':'×');
              learning={stage:name,value:v};hold=.155;break;
            default:
              v=a.toFixed(6)+(['t','flight'].includes(name)?' s':name==='vz0'?' m/s':name==='w2'?' s⁻²':' m');
          }
          if(name==='swing'||name==='release'||name==='settle')addEvents(sim);
          yield* stop(name,v,hold);
        }
      } finally {iterator.return?.()}
    }
    function* tick(){
      if(learning?.stage==='accept'){
        if(!validation?.accepted)return true;
        start('after',fit.policy);
        learning=null;
      }
      const f=yield* perform(nested('Run.next',run.advance()));
      trial=f;phase=f.phase;addEvents(f);
      if(lessonMode&&kind==='before')lessonLog.push(f);
      if(!f.result)return false;
      // Events from the current integration were recorded above. Check the
      // terminal sample now that inspectGrip and the settle judge have run.
      if(!lessonMode||kind!=='before')return true;
      prior=f.result;
      if(f.result.reason!=='Missed cup')return true;
      const log=lessonLog.map(({t,step,phase,observation,events,result})=>({t,step,phase,observation,events,result}));
      learning={stage:'miss',value:mm(prior.error)};
      yield* stop('settle',mm(prior.error),1);
      fit=yield* perform(nested('learnThrow',learnThrow(spec.policy,log)));
      if(!fit)return true;
      const pick=fit.fit.forecasts[fit.fit.chosen];
      learning={stage:'fit',value:t('Order ','阶数 ')+pick.order+' · '+pick.rmseMm.toFixed(3)+' mm'};
      yield* stop('fit',learning.value,.72);
      validation=yield* perform(nested('evaluateRepair',lab.verify(fit.policy)));
      const kept=validation.pairs.filter(p=>p.after.success).length;
      learning={stage:'accept',value:kept+' / 6'};
      yield* stop('accept',validation.accepted?t('Accepted','通过'):t('Rejected','未通过'),.8);
      return !validation.accepted;
    }
    const launches=()=>record.filter(e=>e.type==='swing');
    function readout(){
      const cross=record.findLast(e=>e.type==='rim'&&e.step===sim.index);
      const last=launches().at(-1);
      if(learning)return [
        [t('Miss','偏差'),mm(prior.error)],
        [t('Fit','拟合'),learning.value]
      ];
      const now=trial.result?phases[trial.phase]:phases[phase]||'—';
      const miss=sim.decision?.vars?.miss;
      return [
        [codes[kind],now],
        [last?t('Swing','挥臂'):t('Ball','球'),last?last.t.toFixed(2)+' s':sim.task.ball==='red'?t('Red','红'):t('Orange','橙')],
        [cross?t('Rim offset','杯口偏差'):t('Forecast gap','预测偏差'),mm(cross?.value??miss)]
      ];
    }
    function detail(){
      const resetLines=replace?book.lines:undefined;
      replace=false;
      return {resetLines,shot:{
        frame:sim.frame(),kind,learning,prior,table,chosen:fit?.fit.chosen,
        swing:launches().at(-1)?.t,release:record.findLast(e=>e.type==='release'&&e.step===sim.index)?.t,
        offset:record.findLast(e=>e.type==='rim'&&e.step===sim.index)?.value,
        ...(resetLines?{path:field}:{}),
      }};
    }
    const file=sources[opts.revision];
    return {source:root+file+'.ts',language:'TypeScript',raw:files.originals[file],lines:book.lines,guide:book.guide,
      camera:{scene:'throw'},observationOnly:true,visual:{},dt:.01,paceByEvent:true,
      time:()=>sec(sim.t),readout,checkpoint:()=>released,detail,tick,reset,
      result:()=>({frame:trial,events:record,fit:fit?.fit,validation,prior,spec})};
  }};
}

export async function load({mj,options,zh}){
  const lab=session(mj,await resources());
  return {...lab.create(options,zh),dispose:lab.dispose};
}
