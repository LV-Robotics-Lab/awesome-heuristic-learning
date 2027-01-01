import {start} from './host.js';
import {link,asset} from './archive.js';
import {verify} from './source-map.js';

// This worker accepts a target identifier, a seed from that target's published
// list, and one verified archive. No expressions or module URLs are accepted.
export async function build(signal,bytes){
  const [{py,backend,targets,files,version},trace]=await Promise.all([start(signal,bytes),asset('trace.py',signal)]);
  py.runPython(new TextDecoder('utf-8',{fatal:true}).decode(trace));
  const begin=py.globals.get('begin'),advance=py.globals.get('advance');
  const sources={};
  for(const [k,text] of Object.entries(files)){
    if(k.endsWith('.py'))sources[k]={text,link,archive:true};
  }
  const info={targets,version,accelerated:backend.accelerated,sources};
  function* run({name,seed}){
    if(!Object.hasOwn(targets,name)||!targets[name].seeds.includes(seed))throw Error('Unknown trial');
    backend.record(null);
    begin(seed,name);
    const frames=[];
    backend.record(frame=>frames.push(frame));
    let expected=0,sub=0,stage='',dry=true;
    try{
      for(;;){
        const batch=JSON.parse(advance());
        for(const event of batch){
          if(event.idx!==expected++)throw Error('Trace order changed');
          if(event.kind==='begin'){
            event.frame=backend.frame();
            event.scene=backend.scene;
            event.goal=JSON.parse(py.runPython('packet(np.flatnonzero(driver.target<128))'));
          }
          if(event.kind==='physics'){
            event.frame=frames.shift();
            if(!event.frame||++sub!==event.sub)throw Error('Unpaired physics step');
          }
          if(event.command&&event.kind!=='limits'&&event.kind!==stage){
            stage=event.kind;
            event.yieldFrame=true;
          }
          if(event.kind==='ink'&&event.fragments===1&&dry){
            dry=false;event.firstDot=event.yieldFrame=true;
          }
          yield verify(event,name==='early');
          if(event.last)return;
        }
        if(frames.length)throw Error('Frame advanced without a call');
      }
    }finally{backend.record(null)}
  }
  return {run,info};
}
