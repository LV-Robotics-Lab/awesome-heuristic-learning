import {controller} from './runtime.js';

let api,epoch=0,ticks=0;

function emit(kind,data={}) {
  postMessage({kind,epoch,...data});
}
function failure(error) {
  console.error(error);
  emit('failure',{message:String(error)});
}

async function load() {
  api=await controller(stage=>emit('progress',{stage}),true);
  const source=[];
  for(const [local,data] of api.files) {
    if(!/\.py\.txt$|\.json$/.test(local))continue;
    const file=api.index.files[local].path;
    source.push({file,name:file.split('/').pop(),body:new TextDecoder().decode(data)});
  }
  api.world.afterTick=()=>{ticks++};
  emit('ready',{source,commit:api.index.commit,versions:api.versions});
}

function rgbaBytes(bytes){
  return Uint8Array.from(atob(bytes),c=>c.charCodeAt(0));
}

function packet(e) {
  if(e.kind==='reset'||e.kind==='step') {
    e.state=Array.from(api.world.state());
    e.pixels=api.world.sensor().slice();
    if(e.kind==='reset') {
      e.coverage=api.world.coverage();
      e.background=new Float32Array(rgbaBytes(e.background).buffer);
    } else {
      e.ticks=ticks;
      if(ticks!==10)throw Error('Expected ten simulation ticks per command');
      ticks=0;
      if(e.success||e.issued===300) {
        e.end=api.advance();
        if(e.end.kind!=='end'||e.end.issued!==e.issued)throw Error('Evaluator did not finish');
      }
    }
  }
  for(const event of e.events)if(event.key==='evidence')event.data[1]=rgbaBytes(event.data[1]);
  return e;
}

self.onmessage=({data})=>{
  if(data.kind==='load'){load().catch(failure);return}
  try{
    if(data.kind==='start') {
      epoch=data.epoch;
      ticks=0;
      const reset=packet(api.reset(data.seed));
      const first=packet(api.advance());
      emit('events',{items:[reset,first]});
    }else if(data.kind==='advance'&&epoch===data.epoch) {
      const e=packet(api.advance());
      // A terminal hold can legitimately skip on_action_issued.
      const items=e.kind==='issue'&&!e.events.length?[e,packet(api.advance())]:[e];
      emit('events',{items});
    }
  }catch(error){failure(error)}
};
