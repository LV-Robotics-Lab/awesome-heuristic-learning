import {entered} from '../../calls.js';
import {camera,penAxis} from '../index.js?v=catch1';
import {pairs,runner,setting} from './options.js';
import {controller} from './source.js';
import {create} from './engine.js';
import {guide} from './guide.js';

const seconds=n=>(.005*n).toFixed(3)+' s';

export function simulation(cfg,engine,python,t){
  const mj=engine.live.mj,m=mj.model,d=mj.data;
  const {radius,half}=engine.live;
  const book=guide(t);
  const files=['physics.py','flows.py','sustain.py','start.py',
    ...['sense','act','recover','tune','screen','menu','bridge','choose'].map(key=>
      (key==='menu'&&cfg.version==='v1'?'versions/v1/':'')+'methods/'+key+'/'+key+'.py')];
  const sections=files.map(file=>file==='start.py'?python.start:python.texts[file]);
  book.guide.sources=files.map((file,i)=>[file,sections[i].length]);
  const raw=sections.join('\n\n');
  let sample,r,last,net,score,complete;
  function reset(seed=pairs[0][1]){
    sample=python.reset(cfg,seed,engine);
    last=penAxis(d.qpos);net=0;score=null;complete=false;
    r={pair:sample.pair,seed:sample.seed,version:cfg.version,step:0,phase:0,tick:0,action:'ready',
      line:null,checked:0,singles:0,tested:0,eligible:0,checks:0,contact:null,floor:null};
  }
  function measure(){
    if(r.floor)return;
    const axis=penAxis(d.qpos),[x,y,z]=axis;
    if(d.qpos[24]-radius*Math.sqrt(Math.max(0,1-z*z))-half*Math.abs(z)<=0)r.floor=r.step;
    else net+=last[0]*y-last[1]*x;
    last=axis;
  }
  function event(v){
    const {action:a,line}=v;
    r.line=line;r.action=a;r.checked=engine.branch.steps();
    for(const path of v.calls)entered(path);
    if(v.path&&!v.calls.length)entered(v.path+(a==='step'?' › mj_step':a==='write'?' › write':''));
    let text,hold=0;
    switch(a){
      case 'goals':text='48 × 22 · '+v.head.map(x=>x.toFixed(3)).join(' ');hold=.2;break;
      case 'project':
        r.checks++;r.predicted=v.forecast;r.curve=v.curve;r.work=v.work;
        text=v.forecast.floor>0?t('Floor in ','触地还剩 ')+seconds(v.forecast.floor):
          t('Net ','净转 ')+(v.forecast.turns/1000).toFixed(3);
        if(v.tick===0)hold=.48;
        break;
      case 'sense':
        r.mode=v.mode;r.depth=v.depth;text=v.mode+' · '+v.depth;
        if(v.tick===0)hold=.28;break;
      case 'menu':r.menu=v.count;text=t('Limit ','上限 ')+v.depth+' / '+v.count;hold=.18;break;
      case 'original':r.predicted=v.forecast;r.curve=v.curve;text=t('Grade ','等级 ')+v.grade+' · max '+v.cap;hold=.12;break;
      case 'single':
        r.curve=v.curve;r.single=v.move;r.singles=v.index+1;r.hit=v.forecast.floor;r.grade=v.grade;
        text='#'+v.index+'  ['+v.move+'] · '+(r.hit>0?seconds(r.hit):t('Grade ','等级 ')+v.grade);
        hold=.018;break;
      case 'picked':
        r.singleIndex=v.index;r.valid=v.valid;
        text=t('Valid ','合格 ')+v.valid+' / '+v.count+' · index '+v.index;hold=.42;break;
      case 'request':
        r.request=v.active;r.shortlist=v.rows;
        text=v.active?t('Check top eight','检查前八项'):t('No rescue requested','不触发换招');hold=.15;break;
      case 'screen':
        r.planSize=v.count;r.screen=!!v.active;r.curve=null;r.hit=null;
        text=t('Plans ','组合 ')+v.count;hold=.28;break;
      case 'bridge':
        r.curve=v.curve;r.tested=v.index+1;r.testMove=v.move;r.fact=v.measured;r.hit=v.measured[0];
        r.accepted=v.eligible;if(v.eligible)r.eligible++;
        text='#'+v.index+'  ['+v.move+'] · '+(v.eligible?t('Eligible','合格'):t('Rejected','淘汰'));
        hold=.105;break;
      case 'choose':
        r.chosen=v.index;r.plan=v.move.length?v.move:null;
        text=v.index>=0?'#'+v.index+'  ['+v.move+']':t('Keep previous motion','保持原动作');hold=.45;break;
      case 'first':
        r.first=v.move;r.cut=v.cut;r.shift=v.shift;r.nextPulse=v.pulse;
        text='['+v.move+'] · '+seconds(4*v.cut);hold=.3;break;
      case 'switch':
        r.switched=true;r.phase=v.phase;
        text=seconds(4*v.cut)+' · '+t('Phase ','相位 ')+v.phase;hold=.55;break;
      case 'write':
        r.tick=v.tick;r.phase=v.phase;r.pulse=v.pulse;r.target=d.ctrl[34];
        text='k '+v.tick+' · q₁₇ '+r.target.toFixed(3)+' rad';
        break;
      case 'step':
        r.step=v.step;r.contact=v.touch;measure();
        text=seconds(v.step)+' · '+((v.step-1)%4+1)+' / 4';hold=.005;break;
      case 'judge':
        score=v;
        if(v.floor!==(r.floor??-1)||Math.abs(v.turns-Math.abs(net)/(2*Math.PI))>1e-8)throw Error('Score changed');
        text=(v.passed?t('Pass ','通过 '):t('Fail ','未通过 '))+v.turns.toFixed(5);
        break;
      default:throw Error('Unknown operation');
    }
    return {line:book.index[a],value:'L'+line+' · '+text,hold};
  }
  function* tick(){
    if(!r.eye){
      r.eye=sample.eye;r.action='release';entered('read_release');
      yield {line:book.index.release,value:sample.pair+' · '+sample.eye.slice(0,3).map(x=>x.toFixed(4)).join(' '),hold:.3};
    }
    while(!score){
      const v=python.next();
      yield event(v);
      if(v.action==='single'||v.action==='bridge'||v.action==='step'&&v.step%4===0)return false;
    }
    complete=true;return true;
  }
  function readout(){
    const turns=(score?.turns??Math.abs(net)/(2*Math.PI)).toFixed(2);
    const label=r.floor?t('Drop ','落地 ')+seconds(r.floor):score?score.passed?t('Pass','通过'):t('Fail','未通过'):
      r.contact?seconds(r.contact):'—';
    return [[t('Preview steps','预演步数'),String(r.checked)],
      [t('Turns','有效圈数'),turns],[score||r.floor?t('Result','判定'):t('First touch','首次接触'),label]];
  }
  return {
    model:m,data:d,mj,camera,raw,language:'Python',guide:book.guide,lines:book.lines,source:runner+'physics.py',
    readout,reset,tick,dt:.02,paceByEvent:true,fixPhase(){},
    checkpoint:()=>r.plan?!!r.switched:!!(r.contact||r.floor),
    detail:()=>({rulf:{...r,score,angle:d.qpos[17]}}),
    audit:()=>{if(!complete)throw Error('Motion pending');return python.audit()},
    destroy(){python.destroy();engine.destroy()}
  };
}
export async function load({zh,signal,options,accelerate=true}){
  const cfg=setting(options.grip);
  if(!cfg)throw Error('Invalid Rulf setting');
  const [engine,python]=await Promise.all([create(cfg.wide,signal,accelerate),controller(signal)]);
  signal.throwIfAborted();
  return simulation(cfg,engine,python,(en,cn)=>zh?cn:en);
}
