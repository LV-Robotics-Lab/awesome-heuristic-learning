import {createAcro,through} from '/lab/q4flight/acro.js';
import {load} from '/lab/q4flight/source.js';
import {sha} from '/lab/q4flight/pins.js';
import {batch} from './matrix.mjs';

function check(x,msg){if(!x)throw Error(msg)}
const tell=s=>self.postMessage({progress:s});

function verifyTraces(lib,test,fast,save){
  const flight=createAcro(lib,test),modes={},sites=new Set(),contacts={};
  const {STRIDE}=lib.flight;
  let ticks=0,total=0,stops=0,differing=0,maximum=0,largestWitnessMm=0,quarterTicks=0,probes=0;
  for(const {mode,gate} of test.configs){
    const original=lib.physics.createPlant(gate,4,false);
    let plain;
    try{plain=lib.flight.simulate(mode,original.create())}finally{original.close()}
    flight.reset({mode});
    const {duration}=plain;
    const rows=new Set();
    const {plan}=flight.geometry();
    const lengths=Object.fromEntries(Object.entries(plan).map(([k,v])=>[k,v.length]));
    check(Object.values(lengths).reduce((x,y)=>x+y,0)===(mode==='slit'?7:['slot','inverted','gate'].includes(mode)?8:4),
      'preflight '+mode);
    check(Object.values(plan).flat(2).every(Number.isFinite),'invalid probe values');
    check(duration===flight.geometry().duration,mode+' duration changed');
    const skip=fast?Math.ceil(duration/40):1;
    for(let i=1;i<=duration;i++){
      if(i!==1&&i%duration&&i%skip)continue;
      if(skip===1||i===1)flight.complete();else flight.seek(i);
      const packet=flight.packet();
      const {ops,states,completed}=packet.trace;
      const sim=ops.filter(e=>e.key==='m105');
      check(completed&&packet.k===i&&sim.length===4&&states.length===6,'missing substeps '+mode+' '+i);
      const dispatch=ops.find(e=>/^[fhvg]/.test(e.key)&&e.key!=='f125'&&e.key!=='h80');
      const entered=ops[ops.indexOf(dispatch)+1];
      check(dispatch&&entered&&dispatch.calls.some(c=>c.path===entered.owner),'stage/pilot path '+mode);
      const command=ops.find(e=>e.key==='p58');
      check(command?.value.length===4&&command.value.every((x,j)=>x===states.at(-1).request[j]),'command mismatch');
      for(let j=0;j<4;j++){
        const state=states[sim[j].frame];
        check(Math.abs(state.ms-(i-1+(j+1)/4))<1e-6,mode+' time');
        check(state.force.every((x,r)=>x===sim[j].value[r+2]),'applied force mismatch');
        check(sim[j].owner.endsWith('Controller.actuate › Plant.step'),'missing actuation path');
        quarterTicks++;
      }
      for(const e of ops){
        check(e.owner&&e.key&&e.value.every(Number.isFinite)&&e.frame>=0&&e.frame<states.length,JSON.stringify(e));
        if(e.key==='h80')probes++;
        if(/^[fhvg]\d/.test(e.key))rows.add(e.key);
        sites.add(e.key);
      }
      ticks++;stops+=ops.length;
    }
    const stream=flight.frames();
    check(stream.length===(duration+1)*STRIDE&&stream.length===plain.frames.length,'sample count');
    for(let j=0;j<stream.length;j++){
      if(stream[j]!==plain.frames[j]){
        differing++;
        maximum=Math.max(maximum,Math.abs(stream[j]-plain.frames[j]));
      }
      total++;
    }
    const packet=flight.packet();
    check(packet.verdict?.pass,'verdict '+mode);
    check(packet.trace.ops.at(-1).calls.map(c=>c.path).join('/')==='evaluate › audit/evaluate › Plant.metrics/evaluate › score','score path');
    if(save){
      const copy=stream.slice().buffer;
      self.postMessage({nominal:mode,copy},[copy]);
    }
    if(gate){
      const rec=packet.records[0];
      check(rec?.segment&&packet.verdict.gapMm===rec.mm,mode+' minimum');
      const end=rec.segment;
      largestWitnessMm=Math.max(largestWitnessMm,Math.abs(Math.hypot(...end.slice(0,3).map((x,j)=>x-end[j+3]))*1000-Math.abs(rec.mm)));
      flight.reset({mode,tight:true});flight.seek(duration);
      const {contact}=flight.packet();
      const expected=test.negative(mode);
      check(contact&&contact.ms===expected.firstContactMs&&contact.depth===expected.signedDistanceMm,mode+' negative control');
      contacts[mode]=contact;
      const last=flight.packet().k;
      flight.seek(last);flight.complete();
      check(flight.packet().contact?.ms===contact.ms,'repeat contact changed');
    }
    modes[mode]={duration,probes:lengths,sites:[...rows],phases:plain.phases,crossing:plain.crossing,roll:plain.rollPass};
    tell(mode+' · '+duration+' ms · '+rows.size+' source call sites');
  }
  flight.close();
  check(!differing,'observed steps diverged '+differing+' peak '+maximum);
  return {ticks,quarterTicks,stops,total,differing,maximum,largestWitnessMm,probes,modes,sites:[...sites],contacts};
}

self.onmessage=async({data:{fast,save}})=>{
  try{
    const lib=await load((i,n)=>{if(i===n)tell('Verified '+n+' source files')},true);
    const test=await lib.acro();
    const trace=verifyTraces(lib,test,fast,save);
    const current=test.configs.map(c=>test.checkedRun(c.mode,4));
    const negative=test.gates.map(test.negative);
    const sensitivity=[];
    for(const mode of [...test.gates,'slit']){
      const seed=sensitivity.length===3?610:undefined;
      sensitivity.push((seed===undefined?[2,4,8]:[2,4,8,16]).map(n=>test.checkedRun(mode,n,seed)));
    }
    const data=await batch(test,fast,({mode,completed,total})=>tell(mode+' '+completed+'/'+total+' '+Math.round(performance.now()/1e3)+' s'));
    self.postMessage({complete:{sha,engine:'chrome',fast,trace,current,negative,sensitivity,...data}});
    lib.close();
  }catch(e){self.postMessage({error:e.message+' '+e.stack})}
};
