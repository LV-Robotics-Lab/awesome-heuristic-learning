// Headless reference run of both lanes through the same engine as the page.
import {local} from '../dyno/local.mjs';
import {writeFileSync} from 'node:fs';
const {page,origin,close,errors,version}=await local(process.env.G1?[process.env.G1]:[]);
try{
  const report=await page.evaluate(async({mock,stop,count,raw})=>{
    const script=`import {engine} from '${location.origin}/lab/g1-cem-walk/engine.js';
    import {meta} from '${location.origin}/lab/g1-cem-walk/manifest.js';
    const files=${mock}?await Promise.all(Object.keys(meta.files).map(async n=>
      new File([await (await fetch('${location.origin}/private/'+n)).blob()],n.split('/').at(-1)))):undefined;
    try{
      const sims=await engine(files,x=>postMessage({note:x}));
      const {versions,sha,catalog,starts}=sims.intro;
      postMessage({note:JSON.stringify({versions,sha,catalog})});
      const out=[];
      for(let i=0;i<${count};i++){
        const t=performance.now(),initial=sims.start(i);
        const a={initial:starts[i],events:[0,0],calls:[0,0],result:[],sample:null,raw:[[],[]]};
        for(let k=1;k<=${stop};k++){
          const pair=sims.next();
          if(k===1)postMessage({note:JSON.stringify({...pair[1],pose:null,seq:pair[1].seq.length})});
          for(let lane=0;lane<2;lane++){
            const state=pair[lane];
            if(!state)continue;
            const d=sims.world.pair[lane];
            if(${raw})a.raw[lane].push(...d.qpos,...d.ctrl,...state.force);
            if(!Number.isFinite(state.dx)||Math.abs(state.dx-(d.qpos[0]+10))>1e-9)
              throw Error('Forward distance mismatch');
            let depth=0,solved=0;
            for(const token of state.seq){
              if(token&0x4000){depth++;a.calls[lane]++}
              else if(token&0x8000){
                if(catalog[(token&0x3fff)>>8][1]==='mj_step')solved++;
                depth--;
              }else a.events[lane]++;
              if(depth<0)throw Error('Bad stack');
            }
            if(depth||solved!==1)throw Error('Missing physics or return');
            if(k===1250&&lane===1)a.sample={...state,pose:null,seq:state.seq.length};
            if(state.report)a.result[lane]=JSON.parse(state.report);
          }
        }
        a.seconds=(performance.now()-t)*.001;
        postMessage({note:JSON.stringify([i,a.seconds,a.result.map(v=>[v.passed,v.metrics.forward_m,v.metrics.alternating_steps])])});
        out.push(a);
      }
      postMessage({out,versions,sha});
    }catch(e){postMessage({error:String(e)+'\\n'+e.stack})}`;
    const worker=new Worker(URL.createObjectURL(new Blob([script],{type:'text/javascript'})),{type:'module'});
    try{return await new Promise((resolve,reject)=>{
      worker.onerror=e=>reject(Error(e.message));
      worker.onmessage=e=>e.data.note?console.log(e.data.note):e.data.error?reject(Error(e.data.error)):resolve(e.data);
    })}finally{worker.terminate()}
  },{mock:!!process.env.G1,stop:+(process.env.STOP||5000),count:+(process.env.CASES||4),raw:!!process.env.RAW});
  if(errors.length)throw Error(errors.join(' '));
  if(process.env.RAW)for(const [i,row] of report.out.entries()){
    for(const [j,data] of row.raw.entries())writeFileSync(process.env.RAW+'-'+i+'-'+j+'.f64',Buffer.from(new Float64Array(data).buffer));
    delete row.raw;
  }
  writeFileSync(process.env.OUT||'chrome.json',JSON.stringify({...report,version},null,2));
}finally{await close()}
