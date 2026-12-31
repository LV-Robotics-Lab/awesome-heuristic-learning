import manifest from './manifest.js';
import {physics} from './world.js';
import {runtime} from '../jepa2265/source.js';
import {original,verified} from '../upstream.js';

const {repo,sha}=manifest;
const digest='ee7e59b164c40b6ad8f35c4cfec88e2a533cd9375c597ce9919559c570e1ea54';
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);

async function sources(signal){
  const files={},texts={},queue=Object.entries(manifest.files);
  async function next(){
    while(queue.length){
      const [path,digest]=queue.shift(),title=path.split('/').at(-1);
      const file='retry-'+title+'.txt';
      const text=decode(await original({repo,sha,path,file,digest,signal,timeout:18000}));
      texts[path]=text;
      if(!path.endsWith('.json'))files[path]={title,text,link:'https://github.com/'+repo+'/blob/'+sha+'/'+path};
    }
  }
  await Promise.all([next(),next(),next()]);
  const sim=await physics(signal,texts['assets/workcell.xml']);
  return {files,texts,...sim};
}

export async function init(signal){
  const [py,{files,texts,geometry,arena,pose},bridge]=await Promise.all([
    runtime(),sources(signal),
    fetch(new URL('bridge.py?v='+digest.slice(0,10),import.meta.url),{signal}).then(async r=>{
      if(!r.ok)throw Error('Retry bridge '+r.status);
      return verified(await r.arrayBuffer(),digest);
    })
  ]);
  py.registerJsModule('arena',arena);
  py.runPython(decode(bridge));
  const roster=JSON.parse(py.globals.get('install')(JSON.stringify(texts),JSON.stringify(geometry)));
  const start=py.globals.get('start'),advance=py.globals.get('advance');
  function* run({id,view,arm},audit=false){
    start(id,view,arm,audit);
    let cycle=1;
    for(;;){
      const e=JSON.parse(advance());
      e.cycle=cycle;
      e.calls=e.calls.map(([path,n])=>({path,n}));
      if(!audit)e.pose=pose();
      if(e.pos===90||e.pos===58||e.last){e.cycleEnd=true;cycle++}
      e.delay=e.last?1:e.steps?(e.monitoring?24:e.steps*2):
        e.pos===57&&e.wait===10?100:e.pos===202?320:e.action||e.sensor||e.stop?620:360;
      e.yieldFrame=e.pos!==90;
      yield e;
      if(e.last)return;
    }
  }
  function check(payload){
    for(const e of run(payload,true))if(e.last)return e.report;
    throw Error('No verdict');
  }
  return {info:{files,geometry,roster},run,check};
}
