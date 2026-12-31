import {entered,nested} from '../calls.js';
import {fixed} from '../jepa2265/simulation.js';
import {setup} from './runtime.js';
import {decode,blob} from './sources.js';
import {listing,reading} from './guide.js';

function visualModel({model:m,cfg}){
  const shapes=[],pads=[];
  for(let i=0;i<m.ngeom;i++){
    if(/^[lr]_foot[1-7]_collision$/.test(cfg.geoms[i]))pads.push(i);
    if(m.geom_group[i]||m.geom_bodyid[i]===0)continue;
    const vec=(data,n)=>data.slice(i*n,(i+1)*n);
    const type=m.geom_type[i];
    if(![2,3,6].includes(type))throw Error('Unexpected ELF3 primitive');
    shapes.push({id:i,body:m.geom_bodyid[i],type,p:vec(m.geom_pos,3),q:vec(m.geom_quat,4),
      size:vec(m.geom_size,3),color:vec(m.geom_rgba,4)});
  }
  if(pads.length!==14||shapes.length!==39)throw Error('Unexpected ELF3 body layout');
  return {bodies:cfg.bodies,shapes,pads,floor:cfg.geoms.indexOf('sim_floor')};
}

export async function session({world,py,src},zh,signal,number=4){
  const t=(en,cn)=>zh?cn:en;
  const {model,data,mj}=world;
  const modelView=visualModel(world);
  const files=Object.entries(src).map(([name,bytes])=>({name,text:decode(bytes),href:blob(name)}));
  const stack=[];
  let args,report;
  py.registerJsModule('elf_trace',{
    values:(...v)=>{args=v},
    push:name=>{stack.push(name);entered(stack.join(' › '))},
    pop:()=>{stack.pop()},
    finished:raw=>{report=JSON.parse(raw)}
  });
  const script=await fixed(new URL('./trace.py',import.meta.url),
    '3d0b036ad6ed1776289c0b57e7af2c9f2ecaf93f5f9060224134fe4b28990203',signal);
  py.runPython(script);
  const start=py.globals.get('start'),next=py.globals.get('resume'),end=py.globals.get('shutdown');
  const keys=py.globals.get('enqueue');
  const table=listing(files,t,!number);
  let chosen=number,state,key,limit;
  function choose(num){
    if(!Number.isInteger(num)||num<0||num>12)throw Error('Expected an ELF3 mode');
    chosen=num;report=null;key=0;
    start(chosen);
    const [,seed,duration]=args;
    limit=Math.round(duration*1000);
    state={number:chosen,seed,limit,cmd:[0,0,0],speed:null,weights:null,counter:0,
      direction:0,magnitude:60,mu:.8,force:[0,0],load:null,motor:0,delay:null,
      phase:0,fallen:false,passed:null,width:null,reasons:[],touch:[],initial:null};
  }
  choose(number);
  function reset(){choose(chosen)}
  function update(){
    const [a,b,c,d]=args;
    switch(key){
      case 2168:
        state.cmd=[a,b,c];if(!d)state.counter++;
        if(state.initial===null)state.initial=data.ncon;
        break;
      case 2128:state.delay=[b*2,c*2];break;
      case 3326:state.speed=a;state.weights=[b,c];break;
      case 3324:state.phase=a;break;
      case 4183:state.magnitude=b;state.direction=c;state.mu=d;break;
      case 2186:state.force=[a,b];break;
      case 2187:state.motor++;break;
      case 2198:state.load=[a,b];break;
      case 1128:case 4200:state.fallen=!!a;break;
      case 1198:state.passed=!!a;state.width=b<0?null:b;break;
    }
  }
  function* line(mark){yield mark}
  function* tick(){
    let cost=0;
    for(;;){
      key=next();
      if(key===0){
        if(report===null)throw Error('Missing ELF3 result');
        state.reasons=report.reasons;
        return true;
      }
      const index=table.keys.indexOf(key);
      if(index<0)throw Error('Missing ELF3 line '+key);
      update();
      let hold=0;
      if(key===2187){hold=.001-cost;cost=0}
      else if(![1128,1133,1198,4200].includes(key)){
        hold=Math.min(.000057,Math.max(0,.00086-cost));cost+=hold;
      }
      const owner=stack.join(' › ');
      yield* nested(owner,line({line:index,value:reading(key,args,t),hold}));
      if((key===1128||key===4200)&&!state.fallen&&(!limit||state.motor<limit))return false;
    }
  }
  function renderExtras(view){
    const points=[],contacts=view.contact;
    for(let i=0;i<view.ncon;i++){
      const c=contacts.get(i),[a,b]=c.geom;
      const id=modelView.pads.indexOf(a===modelView.floor?b:b===modelView.floor?a:-1);
      if(id>=0&&c.dist<=0)points.push([id,c.pos[0],c.pos[1],c.pos[2]]);
      c.delete();
    }
    contacts.delete();
    state.touch=points;
  }
  function readout(){
    const f=x=>x.toFixed(3)+' m';
    return [[t('Torso','躯干高度'),f(data.qpos[2])],
      [t('Speed','水平速率'),Math.hypot(data.qvel[0],data.qvel[1]).toFixed(2)+' m/s'],
      [t('Delay','观测与指令'),state.delay?state.delay.join(' + ')+' ms':'—']];
  }
  return {mj,model,data,dt:.002,paceByEvent:true,lines:table.lines,guide:table.guide,
    visual:{elfModel:modelView,typed:files},raw:files[0].text,language:'Python',source:files[0].href,
    tick,reset,choose,renderExtras,readout,detail:()=>({elf:state}),report:()=>report,
    checkpoint:()=>chosen&&key===3326&&state.motor>=2300,
    drive:events=>{if(!chosen&&events)keys(events)},
    close(){end();start.destroy();next.destroy();keys.destroy();end.destroy();world.close()}};
}

export async function load({zh=false,signal,options}){
  return session(await setup(options.files,signal),zh,signal,options.number);
}
