import {runtime} from '../jepa2265/source.js';
import {original,verified} from '../upstream.js';

const repo='anu-teams/HL879',sha='d742a987f79183792566332c5af82c930cd83063',path='HL879.zip';
const digest='1342d970a653f5fef3ff2bdb207e8fb234de7426f3811b49744c3834258d2276';
const bridge='1a802a9f1468961a7d804e1ac169bc66122e4487e0a1fb58e43bcfa6a7c7ff59';

export async function init(signal){
  const [py,zip,source]=await Promise.all([
    runtime(),original({repo,sha,path,file:path,digest,signal,timeout:22000}),
    fetch(new URL('bridge.py?v='+bridge.slice(0,10),import.meta.url),{signal}).then(async r=>{
      if(!r.ok)throw Error('HL879 bridge '+r.status);
      return verified(await r.arrayBuffer(),bridge);
    })
  ]);
  py.runPython(new TextDecoder('utf-8',{fatal:true}).decode(source));
  const raw=py.toPy(new Uint8Array(zip));
  let data;
  try{data=JSON.parse(py.globals.get('init')(raw))}finally{raw.destroy?.()}
  const {texts,...info}=data;
  info.files=Object.fromEntries(Object.entries(texts).map(([title,text])=>{
    const archive=title!=='hl879.py',link='https://github.com/'+repo+'/blob/'+sha+'/'+(archive?path:title);
    return [title,{title,text,link,archive}];
  }));
  const begin=py.globals.get('begin'),advance=py.globals.get('tick'),compare=py.globals.get('check');
  function* run(cfg){
    begin(JSON.stringify(cfg));
    let cycle=1;
    for(;;){
      const e=JSON.parse(advance());
      e.cycle=cycle;
      e.calls=e.calls.map(([path,n])=>({path,n}));
      if(e.state||e.cloud||e.scores||e.selection||e.last){e.cycleEnd=true;cycle++}
      e.delay=e.last?1:e.changes?.length?740:e.scores?660:e.cloud?540:e.target?320:360;
      yield e;
      if(e.last)return;
    }
  }
  function check(payload){return JSON.parse(compare(JSON.stringify(payload)))}
  return {info,run,check};
}
