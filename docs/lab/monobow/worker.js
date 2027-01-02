import {load} from './engine.js';
import {listen} from './listener.js';
import {config} from './config.js';
let core,seq,iter;
const call=(path,n)=>({path,n});
function* perform({key}){
  for(let idx=0;idx<config.candidates.length;idx++){
    const choice=config.candidates[idx],run=core.stroke(key,choice);
    let before=run.initial;
    for(let j=0;j<2500;j++){
      const s=run.step(),c=s.counts,cycle=idx*2500+s.tick;
      const emit=(pos,calls=[],extra={})=>({cycle,pos,s,before,idx,owner:'step',calls,...extra});
      if(!j)yield emit(1,[call('perform › stroke',1)],{owner:'perform · robust.py'});
      yield emit(2);
      yield emit(3,[call('step › solve',c.solve)]);
      if(s.reaction)yield emit(4);
      yield emit(5,[call('step › mj_step',c.step)]);
      yield emit(6,[call('step › contact',c.check)]);
      if(s.contact)yield emit(7,[call('step › mj_contactForce',c.force)]);
      yield emit(8,[call('step › junction',c.junction),call('junction › reflect',c.reflect)]);
      if(s.correct!=null)yield emit(9);
      yield emit(10,[],{cycleEnd:s.tick<2500});
      if(s.tick===2500){
        const counts={check:0,filter:0,radiate:0,listen:0,fft:0,peaks:0};
        const wave=run.audio(counts);
        yield emit(11,[call('audio › contact',counts.check),call('audio › radiate',counts.radiate),
          call('radiate › filter',counts.filter)],{wave:Float32Array.from(wave)});
        const score=listen(wave,counts);
        yield emit(12,[call('perform › listen',counts.listen),call('listen › transform',counts.fft),
          call('listen › estimate',counts.peaks)],{owner:'listen',score});
        const last=score.passed||idx===config.candidates.length-1;
        yield emit(13,[],{owner:'perform · robust.py',score,cycleEnd:true,yieldFrame:true,last});
        if(last)return;
      }
      before=s.q;
    }
  }
}
self.onmessage=async({data:d})=>{
  try{
    if(d.type==='boot'){
      core=await load();
      postMessage({type:'ready',info:{files:core.files,shapes:core.shapes}});return;
    }
    if(d.type==='start'){seq=d.seq;iter=perform(d.payload)}
    if(seq!==d.seq||!iter)return;
    const batch=[];
    let cycles=0;
    const count=d.untilCycle?d.cyclesPerFrame*14:d.count;
    for(let k=0;k<count;k++){
      const e=iter.next().value;
      if(!e)throw Error('Unexpected end of stroke');
      batch.push(e);
      if(e.last){iter=null;break}
      if(d.untilCycle&&e.cycleEnd&&(e.yieldFrame||++cycles===d.cyclesPerFrame))break;
    }
    postMessage({type:'batch',batch,seq});
  }catch(e){postMessage({type:'error',why:String(e.message||e),seq:d.seq})}
};
