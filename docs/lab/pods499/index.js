import {invoke} from '../calls.js';
import {href,prepare} from './source.js';
import {guide} from './guide.js';

const mm=x=>(1000*x).toFixed(2);
const places=(x,y)=>mm(x)+', '+mm(y)+' mm';
const rad=x=>x.toFixed(4)+' rad';
const ticks=bytes=>Array.from(bytes,c=>c.charCodeAt(0));

export async function load({mj,options,signal=new AbortController().signal,zh=false}){
  const t=(en,cn)=>zh?cn:en;
  const driver=await prepare(mj,signal);
  const program=guide(t,driver.listing);
  const {lines,indices,phase}=program;
  const scoreOffset=driver.listing['experiment.py'].split('\n').length+1;
  const ear=i=>i===0?t('Left','左耳'):t('Right','右耳');
  const camera={eye:[.365,-.94,.81],target:[-.002,.09,.152],fov:34};
  let s,trace;
  function reset(seed=options.seed){
    const [start,n,stress]=driver.locked[options.split];
    if(!Number.isInteger(seed)||seed<start||seed>=start+n)throw Error('Unknown earbud start');
    const [height,duration]=driver.reset(seed,stress);
    s={seed,stress,scoreOffset,height,duration,hs:ticks(height),ts:ticks(duration),
      eye:null,op:'boot',ear:null,j:null,r:0,attempts:[[],[]],probe:[],contacts:null,
      sample:0,moves:0,reads:0,line:null,lines:[],target:null,attempt:null,measures:[],result:null};
    trace=null;
  }
  reset();

  function record(op,v){
    switch(op){
    case 'look':
      s.eye=v;
      return t('Left / right / case','左耳 / 右耳 / 充电盒');
    case 'select':{
      const [i,j,r,x,y,a]=v;
      Object.assign(s,{ear:i,j,r,pose:[x,y,a],sample:0});
      if(j===7){s.probe=[];s.attempt=null}
      if(j===0){s.attempt=null;s.probe=[]}
      return (j>3?t('Case','盒'):ear(i))+' · '+places(x,y);
    }
    case 'aim':s.p=v;return places(...v);
    case 'elbow':s.b=v;return rad(v);
    case 'shoulder':s.shoulder=v;return rad(v);
    case 'grip':s.g=v;return mm(v)+' mm';
    case 'interpolate':
      s.sample++;
      s.z0=v;
      return (s.j+1)+' · '+s.sample+'/'+s.ts[s.j]+' · '+mm(v)+' mm';
    case 'probe':
      s.reads++;
      s.probe.push(v[0]);
      return mm(v[0])+' → '+mm(v[1])+' mm';
    case 'command':
      s.stage=v[0];s.target=v[2];
      if(v[1]!==s.ear)throw Error('Ear mismatch');
      return ear(s.ear)+' · '+phase[s.j]+' · '+s.sample;
    case 'apply':return mm(driver.data.ctrl[2])+' mm';
    case 'move':
      s.moves++;
      return driver.data.time.toFixed(3)+' s';
    case 'contacts':
      s.contactTick=s.moves;s.contacts=v;
      return ear(0)+' '+v[0].join('')+' · '+ear(1)+' '+v[1].join('');
    case 'decision':{
      const [z,j,r]=v;
      s.reads++;s.lastZ=z;
      const failed=j===5;
      s.attempt=[z,failed,r];
      return mm(z)+' · '+(failed?(r>23?t('Stop','停止'):t('Retry','重试')):t('Insert','插入'));
    }
    case 'offset':
      s.probe=[];s.attempt=null;
      s.attempts[s.ear].push(v);
      return 'r'+v[0]+' · '+places(v[1],v[2]);
    case 'score':
      s.measures.push(v);
      return ear(v[0])+' · '+v[1]+' · '+v[3].toFixed(2)+' mm';
    case 'result':
      s.result=v;
      return v.timeout?t('Time limit','超时'):v.ok?t('Pass','通过'):t('Miss','未通过');
    default:throw Error('Unknown pause '+op);
    }
  }
  function* tick(){
    s.lines=[];
    for(;;){
      const [op,visited,line,value]=invoke('advance',driver.resume);
      s.op=op;s.line=line;
      s.lines.push(...visited);
      const label=record(op,value);
      trace={op,visited,line};
      yield {line:indices[op],value:label};
      if(op==='result')return true;
      if(op==='contacts')return false;
    }
  }
  function readout(){
    const current=s.ear==null?'—':ear(s.ear)+' · '+phase[s.j];
    const pass=s.result;
    const verdict=pass?(pass.timeout?t('Time limit','超时'):pass.ok?t('Pass','通过'):t('Miss','未通过')):current;
    const tries=s.attempts.map(xs=>Math.max(0,xs.length-1)).join(' / ');
    return [[pass?t('Result','结果'):t('Stage','阶段'),verdict],
      [t('Lift','升降轴'),mm(driver.data.qpos[2])+' mm'],[t('Retries L / R','左右换位'),tries]];
  }
  function detail(){
    return {dock:{...s,lift:driver.data.qpos[2],arm:Array.from(driver.data.qpos.slice(0,6)),
      applied:Array.from(driver.data.ctrl),
      readyToProbe:checkpoint()}};
  }
  function checkpoint(){return s.op==='contacts'&&s.j===6&&s.sample===s.ts[6]}
  return {get model(){return driver.model},get data(){return driver.data},get trace(){return trace},
    file:'policy499.py',language:'Python',source:href,raw:driver.raw,guide:program.guide,lines,camera,
    dt:.01,tick,reset,readout,detail,checkpoint,result:()=>s.result,dispose:driver.dispose};
}
