import {entered,nested} from '../../calls.js';
import {open,config,tree} from './engine.js';
import {program} from './guide.js';
import {modes,valid} from './modes.js';

const number=(v,d=3)=>v.toFixed(d);
const vector=(v,d=2)=>Array.from(v,x=>number(x,d)).join(' ');
const gh='https://github.com/Farama-Foundation/Gymnasium/blob/v1.4.0/gymnasium/envs/mujoco/';
function sources(engine,method){
  const initial=method==='cpg-mpc'?'policies/mpc.py':method==='cpg-fsm'?'policies/fsm.py':'policies/cpg.py';
  const paths=[initial,config(method),...(method==='cpg-mpc'?['policies/cpg.py']:[]),
    'policies/base.py','envs.py','policies/registry.py'];
  const rows=paths.map(k=>({name:k.replace('policies/',''),text:engine.code[k],url:tree+k}));
  rows.push({name:'walker2d_v5.py',text:engine.walker,url:gh+'walker2d_v5.py'},
    {name:'walker2d_v5.xml',text:engine.xml,url:gh+'assets/walker2d_v5.xml'});
  return rows;
}

export function experiment(engine,method,t){
  const {mj,model,data}=engine.live;
  const rows=sources(engine,method),{ids,lines,guide}=program(method,t,engine.code);
  const mpc=method==='cpg-mpc';
  const side=i=>i?t('Left','左腿'):t('Right','右腿');
  const feet=b=>b?t('Down','着地'):t('Up','离地');
  const flags=b=>b?t('Yes','是'):t('No','否');
  let s,packet,sendFiles=true,wasDown;
  function reset(seed){
    seed=valid(seed);
    packet=engine.begin(method,seed);
    s={method,seed,steps:0,score:0,standing:true,air:0,strikes:0,command:null,down:null,
      speed:0,candidates:0,best:null,phase:0,finished:false,summary:null,landing:false};
    wasDown=[true,true];
  }
  function status(key,v,result){
    s.last=key;
    switch(key){
      case 'reset':return t('Seed ','种子 ')+v;
      case 'sense':case 'fsm':case 'state':
        return number(v[0])+' m  '+number(v[1])+' rad  '+number(v[2])+' m/s';
      case 'velocity':return v[0]+'  max '+number(v[1]);
      case 'forecast':case 'fall':{
        const {q,samples,speed}=engine.projection();
        if(samples.length!==v[1]*36)throw Error('Incomplete Walker2d forecast');
        s.forecasts.push({q,samples,speed,score:v[0],n:v[1],fell:key==='fall'});
        s.candidates++;
        return '#'+s.candidates+'  '+number(v[0],2)+'  ·  '+v[1]+' / 108';
      }
      case 'initial':s.best=v;s.choice=1;return number(v,2);
      case 'zero':return '#2  +0';
      case 'noise':return '#'+(v[0]+2)+'  '+vector(v[1]);
      case 'best':s.best=v[1];s.choice=v[0]+1;return '#'+s.choice+'  '+number(v[1],2);
      case 'restore':case 'clock':case 'cadence':
        s.phase=v;return number(v,4)+' rad';
      case 'residual':s.preview=v[0];return '#'+s.choice+' · '+number(v[2],2)+' · Δ '+vector(v[1]);
      case 'next':return vector(v);
      case 'warp':case 'linear':case 'balance':case 'stance':case 'hip':case 'knee':case 'ankle':
        return side(v[0])+'  '+number(v[1],4)+' rad';
      case 'touch':
        s.phase=v[3];return side(v[0])+'  Δ '+number(v[1]*v[2],4)+' rad  ·  k '+number(v[2],5);
      case 'down':return side(v[0])+'  '+feet(v[2])+' → '+feet(v[1]);
      case 'bias':case 'leg':case 'offsets':case 'swing':case 'support':return side(v[0])+'  '+vector(v[1],3)+' rad';
      case 'pd':return side(v[0])+'  '+vector(v[1],3);
      case 'land':return side(v[0])+'  '+feet(v[1])+'  '+number(v[2])+' s';
      case 'swap':return side(v);
      case 'timing':return t('Fold ','屈膝 ')+flags(v[0])+'  '+t('Push ','蹬地 ')+flags(v[1]);
      case 'torso':case 'flex':case 'extend':case 'push':return side(v[0])+'  '+number(v[1],4);
      case 'elapsed':return number(v)+' s';
      case 'action':s.command=v;s.preview=null;return vector(v);
      case 'step':
        s.speed=v[0];s.standing=!v[3];s.steps=engine.stats.moves;
        return number(v[0])+' m/s  '+number(v[1])+' m  '+number(v[2])+' rad';
      case 'score':s.score=v[0];return number(v[1],4)+'  ∑ '+number(s.score,3);
      case 'feet':
        [s.steps,s.down,s.air,s.strikes,s.effort,s.finished]=v;
        s.landing=s.down.some((d,i)=>d&&!wasDown[i]);wasDown=s.down;
        if(result)s.summary=result;
        return side(0)+' '+feet(s.down[0])+'  ·  '+side(1)+' '+feet(s.down[1])+'  ·  '+s.strikes;
      default:throw Error('Unknown Walker2d event '+key);
    }
  }
  function* tick(){
    if(s.finished)return true;
    s.candidates=0;s.best=s.choice=null;
    if(mpc){s.forecasts=[];s.forecastStep=s.steps+1}
    for(;;){
      const [key,value,owner,calls,result]=packet||engine.next();
      packet=null;
      for(const path of calls)entered(path);
      const view={line:ids[key],value:status(key,value,result)};
      yield* nested(owner,[view].values());
      if(key==='feet')return s.finished;
    }
  }
  function detail(){
    const out={cpg:{...s}};
    // Observation-independent display probe. The inspector is never read by
    // the controller. Each sample is emitted after the physical step.
    if(method==='cpg-basic'&&s.seed===1004&&s.last==='feet')
      out.cpg.sample=[...data.qpos,...data.qvel];
    if(sendFiles){sendFiles=false;out.cpgFiles=rows}
    return out;
  }
  function readout(){
    const value=s.standing?[t('Step','步数'),s.steps+' / 1000']:[t('Fell at','跌倒步数'),String(s.steps)];
    return [value,[t('Return','累计奖励'),number(s.score,2)]];
  }
  function checkpoint(target){
    if(target==='plan')return s.last==='residual';
    if(target==='touch')return s.last==='touch';
    if(target==='landing')return s.last==='feet'&&s.landing;
    if(target==='flight')return s.last==='feet'&&s.air>0;
    return !s.finished&&s.last==='feet'&&s.steps>=Number(target);
  }
  return {mj,model,data,dt:.008,limitAdvance:mpc,reset,tick,detail,readout,checkpoint,
    source:rows[0].url,raw:rows[0].text,language:'Python · NumPy',lines,guide,
    camera:{scene:'walker',target:[0,0,.94],eye:[1.02,-3.25,1.78],fit:1.08,planar:true,follow:true}};
}
export async function load({signal,t,method}){
  if(!Object.hasOwn(modes,method))throw Error('Unknown Walker2d policy');
  return experiment(await open(signal,[method]),method,t);
}
