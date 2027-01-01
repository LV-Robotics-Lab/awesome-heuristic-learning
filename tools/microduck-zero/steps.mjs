// Exercise actual generator suspension, including the C stack, in Chrome.
// Usage: node steps.mjs SOURCE
import {local} from './local.mjs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const browser=await local([resolve(process.argv[2],'model/assets')]);
try{
  const result=await browser.page.evaluate(async()=>{
    const base='/lab/microduck-zero/';
    const {core,program}=await import(base+'assets.js');
    const {create}=await import(base+'session.js');
    const {operations,draft}=await import(base+'visits.js');
    const {C,archive,push,reverse}=await import(base+'trial.js');
    const {texts}=await program();
    const lines=Object.fromEntries(Object.entries(texts).map(([name,data])=>[name,data.split('\n')]));
    const meshes=new Map(await Promise.all(core.map(async n=>[n,await(await fetch('/private/'+n)).arrayBuffer()])));
    const session=await create({meshes}),meta=session.meta;
    const view=f=>operations(f,meta,lines,x=>x).result;
    const ensure=(ok,msg)=>{if(!ok)throw Error(msg)};
    const same=(x,y,msg)=>ensure(JSON.stringify(x)===JSON.stringify(y),msg);
    const compact=f=>({ticks:f.ticks,time:f.time,obs:f.obs,out:f.out,ctrl:f.ctrl,state:f.state,
      summary:f.summary,q:f.q,v:f.v,support:f.support,bodies:f.bodies,rot:f.rot,force:f.force,
      markers:f.markers,last:f.last,samples:f.samples,trend:f.trend,soles:f.soles});
    const launch=(trial,pair=false)=>session.reset(trial,pair);
    const to=(goal=5000,mode='beat',more={})=>{
      session.batch({goal,mode,...more,budget:1e6});
      return session.inspect();
    };
    let visits=0,solves=0;
    const validate=(f,name)=>{
      const v=view(f),last=v.at(-1);
      ensure(v.length&&v.every(s=>s.code.length&&s.file&&s.owner),'empty source '+name);
      const sync=Math.abs(f.q[0]-f.bodies[3])<1e-13;
      ensure(sync&&Math.abs(f.time-f.samples/200)<1e-9,'pose sync '+name);
      if(f.stage==='beat'||f.stage==='done'){
        same(draft(f,meta).target,f.ctrl,'actual actuator write '+name);
        same(f.ctrl,f.out,'ctrl '+name);
        same(f.last.slice(14,28),Array.from(f.q.slice(7)),'logged angle '+name);
        for(let side=0;side<2;side++)ensure(Math.abs(f.last[9+side]-f.markers[8*side+2])<1e-12,'foot height');
      }
      return last;
    };
    ensure(archive(texts,meta).length===254,'rounds');
    await launch('sprint-walk');
    const boot=session.inspect().frame;validate(boot,'boot');
    const trace=to(1).frame;
    const first=view(trace);
    const all={};
    await launch('sprint-walk');
    for(const [i,actual] of first.entries()){
      session.once('line');
      const f=session.inspect().frame;
      const cur=validate(f,'visit '+i);
      same(cur,actual,'suspension differs at '+i+' '+cur.sourceLine);
      if(cur.file===C)ensure(f.stage==='c','actual C stop');
      if(cur.action==='native')solves++;
      all[cur.name]=(all[cur.name]||0)+1;
      visits++;
    }
    same(compact(to(1).frame),compact(trace),'first 20 ms');
    await launch('sprint-walk');
    const overflow=to(0,'beat',{event:9999});
    same(compact(overflow.frame),compact(trace),'out-of-range link');
    const partial=to(180,'flight');
    ensure(partial.frame.stage==='solve'&&!partial.frame.support,'actual 5 ms flight');
    const flight=partial.frame.samples;
    const lead=to(500,'brake');
    ensure(lead.frame.stage==='c'&&validate(lead.frame,'brake').sourceLine===174&&lead.frame.ticks===347,
      'braking threshold');
    const finish=to().frame;
    const finalHash=JSON.stringify(compact(finish));
    ensure(finish.summary.passed&&finish.ticks===448,'sprint result');
    await launch('sprint-walk');
    same(compact(to().frame),compact(finish),'uninterrupted sprint');
    await launch('sprint-walk');
    const resume=to(120,'until',{file:C,line:125});
    ensure(resume.frame.stage==='c'&&view(resume.frame).at(-1).joint===0,'C loop');
    await launch(push,true); // cancel a suspended stack before a change of mode
    const dualStart=to(186);
    for(let q=1;q<=4;q++){
      const {frame,other}=to(187,'solve');
      ensure(frame.force[0]===-.5&&other.force[0]===-.5&&frame.samples===other.samples&&
        other.time===frame.time&&frame.sub===q&&other.sub===q,'paired impulse '+q);
      validate(frame,'paired');
    }
    const pushed=to(187);
    const ev=view(pushed.frame);
    const j=ev.findIndex(x=>x.sourceLine===125&&x.joint===3&&x.file===C);
    ensure(ev[j].owner.includes('Zero.step › zero_step › zero_step_gait › control'),'call relationship');
    await launch(push,true);
    const visit=to(186,'beat',{event:j});
    same(view(visit.frame).at(-1),ev[j],'revisit C');
    same(visit.frame.q,dualStart.frame.q,'pose before C commit');
    const paired=to();
    const fall=paired.other;
    ensure(paired.frame.ticks===452&&fall.ticks===268&&fall.summary.fell&&paired.frame.summary.passed,
      'pair after impulse');
    await launch(push);
    same(compact(to().frame),compact(paired.frame),'independent primary');
    await launch('push-203-back-6');
    same(compact(to().frame),compact(fall),'independent companion');
    await launch('push-203-back-6',true);
    const swap=to();
    same(compact(swap.frame),compact(fall),'swap');
    same(compact(swap.other),compact(paired.frame),'swap companion');
    await launch(reverse,true);
    const flip=to();
    ensure(flip.frame.summary.fell&&flip.other.summary.passed,'earlier push counterexample');
    await launch('round-178');
    const quick=to().frame;
    validate(quick,'custom');
    ensure(view(quick).some(x=>x.owner.includes('Zero.step › zero_step_gait › control')),'custom call path');
    ensure(quick.summary.passed&&quick.ticks===440,'round-178');
    await launch('sprint-walk');
    ensure(JSON.stringify(compact(to().frame))===finalHash,'seek/reset');
    session.close();
    return {visits,solves,firstFlightSubstep:flight,brakeStop:lead.frame.ticks,
      backAt3_72:[paired.frame.ticks,fall.ticks],backAt3_26:[flip.frame.ticks,flip.other.ticks],
      pairedPhysics:true,rewindToVisit:j,all};
  });
  assert(!browser.errors.length);
  console.log(JSON.stringify({chrome:browser.version,result},null,2));
}finally{await browser.close()}
