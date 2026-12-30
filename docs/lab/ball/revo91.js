// Direct numerical port of zirui's controller.py, low_amplitude.py and the
// test loop in lab.py. Exact Python is exposed separately in Original.
import {invoke,nested} from '../calls.js';
import {world91} from './revo91-world.js';
import meta from './revo91-meta.js';
import {describe91} from './revo91-notes.js';

export async function load91({zh,options={},signal}){
  return trial91(await world91(signal),options.ballTrial,zh);
}

export function trial91({mj,model,data,ball,geom,math},key='nominal',zh=false){
  if(!Object.hasOwn(meta.offsets,key))throw Error('Unknown Revo3 trial');
  const fixed=key==='static',low=key==='low',offset=meta.offsets[key];
  const file=fixed?'lab.py#L94':low?'low_amplitude.py':'controller.py';
  const base='https://github.com/zirui/evocode/blob/'+meta.revision+'/revo3/';
  const raw=fixed?'d.ctrl=.5':low?meta.low:meta.nominal;
  // Parse the exact published literal and coefficients once. Every resumed
  // controller call decodes its 21 bytes afresh and uses only the clock.
  const match=fixed?null:raw.match(/^from numpy import\*\nx=array\(\[\*b'([^']{21})'\]\)\nd.ctrl=x\/80-\.4\+(\.3|\.22)\*sin\(x\+16\*d.time\)\n$/);
  if(!fixed&&!match)throw Error('Unexpected Revo3 source');
  const literal=match?.[1],amplitude=fixed?0:Number(match[2]);
  const {lines,guide}=describe91({zh,key,offset,literal,amplitude,fixed,raw});
  const dt=model.opt.timestep,steps=Math.round(20/dt),warm=Math.round(.4/dt);
  const origin=model.qpos0.slice(-7,-4),p=ball*3,v=ball*6;
  const at=fixed?1:5;
  const lang=(en,cn)=>zh?cn:en;
  const reference={evaluator:meta.evaluator,lab:base+'lab.py#L31-L53',file:file.split('#')[0]};
  let i,turns,air,peak,wave,result,cursor;
  function reset(){
    mj.mj_resetData(model,data);
    // lab.evaluate creates fresh data and offsets qpos without forwarding.
    for(let j=0;j<3;j++)data.qpos[model.nq-7+j]+=offset[j];
    i=turns=air=peak=0;
    wave=result=cursor=null;
  }
  function policyLine(line,value,expression){
    const start=raw.indexOf(expression);
    if(start<0)throw Error('Unexpected source span');
    cursor={policy:true,row:fixed?94:line===0?2:3,start,end:start+expression.length};
    return {line,value};
  }
  function labLine(line,value,row){
    cursor={policy:false,row};
    return {line:at+line,value};
  }
  function* command(){
    if(fixed){
      invoke('ctrl.fill',()=>data.ctrl.fill(.5));
      wave={angle:0,ctrl:data.ctrl.slice()};
      yield policyLine(0,'21 × 0.5',raw);
      return;
    }
    const x=invoke('decodeBytes',()=>Float64Array.from(literal,c=>c.charCodeAt(0)));
    yield policyLine(0,'21 B · x[5] = '+x[5],raw.split('\n')[1]);

    const rest=invoke('map',()=>x.map(b=>b/80-.4));
    yield policyLine(1,'rest[5] '+rest[5].toFixed(4),'x/80-.4');

    const angle=16*data.time;
    const phase=invoke('map',()=>x.map(b=>b+angle));
    yield policyLine(2,'φ[5] '+phase[5].toFixed(3)+' rad','x+16*d.time');

    const s=invoke('map',()=>phase.map(a=>invoke('math.sine',()=>math.sine(a))));
    yield policyLine(3,'s[5] '+s[5].toFixed(5),'sin(x+16*d.time)');

    const ctrl=invoke('map',()=>rest.map((r,j)=>r+amplitude*s[j]));
    invoke('ctrl.set',()=>data.ctrl.set(ctrl));
    wave={angle,ctrl:data.ctrl.slice()};
    yield policyLine(4,'ctrl[5] '+data.ctrl[5].toFixed(5),raw.split('\n')[2]);
  }
  function distance(){
    const a=data.xpos[p]-origin[0],b=data.xpos[p+1]-origin[1],c=data.xpos[p+2]-origin[2];
    return Math.sqrt(a*a+b*b+c*c);
  }
  function* evaluate(){
    yield* nested('command',command());
    invoke('mj_step',()=>mj.mj_step(model,data));
    yield labLine(0,data.time.toFixed(3)+' s · #'+(i+1),36);

    // Read the integrator's own post-step caches. Never overwrite these by
    // forwarding the new qpos for the viewer.
    peak=Math.max(peak,invoke('distance',distance));
    yield labLine(1,(1000*peak).toFixed(3)+' mm',37);
    const dropped=peak>=.07||!invoke('isFinite',()=>data.xpos.subarray(p,p+3).every(Number.isFinite))||data.time<=i*dt;
    yield labLine(2,String(dropped),38);
    if(dropped){
      result={score:-10,dropped:true};
      yield labLine(6,'−10 · '+lang('Dropped','掉球'),41);
      return true;
    }

    const free=!invoke('contact',()=>mj.contact(geom));
    air+=Number(free);
    yield labLine(3,(free?lang('Free','无接触'):lang('Touch','接触'))+' · '+air,42);

    const count=i>=warm;
    yield labLine(4,'i = '+i+' · '+String(count),44);
    if(count){
      turns+=data.cvel[v+2]*dt/(2*Math.PI);
      yield labLine(5,turns.toFixed(6)+' '+lang('turns','圈'),45);
    }
    i++;
    if(i<steps)return false;

    result={score:turns-air*dt,turns,air_frames:air,peak_mm:1000*peak};
    const verdict=fixed||low?'':turns>=1?lang('Pass · ','通过 · '):lang('Fail · ','未通过 · ');
    yield labLine(6,verdict+lang('Score ','得分 ')+result.score.toFixed(6),53);
    return true;
  }
  function* tick(){
    return yield* nested('evaluate',evaluate());
  }
  function readout(){
    const label=!result?lang('Peak','最远'):result.dropped?lang('Dropped','掉球'):
      fixed||low?lang('Score','得分'):turns>=1?lang('Score ✓','得分 ✓'):lang('Score ×','得分 ×');
    return [
      [lang('Z turns','Z 圈数'),turns.toFixed(4)],
      [lang('No contact','无接触步'),String(air)],
      [label,result?result.score.toFixed(3):(1000*peak).toFixed(1)+' mm']
    ];
  }
  reset();
  return {
    mj,model,data,raw,lines,guide,source:base+file,tick,reset,readout,waveState:()=>wave,
    detail:()=>({revo91:{cursor,reference:cursor||result?undefined:reference,result,turns,air,peak}}),
    camera:{target:[-.085,.006,.019],eye:[.135,.16,.25]}
  };
}
