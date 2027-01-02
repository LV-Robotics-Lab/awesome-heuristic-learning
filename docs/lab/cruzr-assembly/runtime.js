import {runtime} from '../jepa2265/source.js';
import {world} from './world.js';
import {inputs} from './source.js';

export async function init(channel,progress=()=>{}){
  const [py,data]=await Promise.all([runtime(['numpy']),inputs(channel,progress)]);
  progress({stage:'compile'});
  const w=await world(data),{files,z,spec}=data;
  w.restore(0);
  py.FS.mkdir('/cruzr');py.FS.chdir('/cruzr');
  for(const [key,src] of Object.entries(files))py.FS.writeFile(key,src.text);
  py.runPython(data.bridge);
  const prepare=py.globals.get('initialize'),drive=py.globals.get('drive'),task=py.globals.get('task');
  prepare(JSON.stringify({...z,...w.params}));prepare.destroy();
  const times=[[z.feeds[0].t,'feed'],...z.moves.map(({end},k)=>[end,'move'+k])];
  let i=0,stageIndex=0,timeIndex=0,pending=[];
  const paths=new Map();
  function calls(raw){
    if(!raw.length)return undefined;
    const key=JSON.stringify(raw);
    if(!paths.has(key))paths.set(key,raw.map(([path,n])=>({path,n})));
    return paths.get(key);
  }
  function checkpoint(){
    const cycle=i+1;
    while(z.phases[stageIndex+1]?.[0]<=i)stageIndex++;
    const phase=z.phases[stageIndex][1];
    const {q,input}=w.restore(i),pre=w.poses();
    const rows=JSON.parse(drive(JSON.stringify([...input,...q])));
    if(rows.at(-1)[0]!==6)throw Error('Drive command missing');
    const target=rows.at(-1)[3][0];
    const {t,ncon,pose}=w.step(target);
    rows.push([7,'Plant._advance',[['mj_step',1]],[t,input[1]*1e6,ncon]]);
    while(times[timeIndex]?.[0]<=t+1e-7){
      const [,key]=times[timeIndex++];
      rows.push(...JSON.parse(task(key)));
    }
    if(cycle===spec.count)rows.push(...JSON.parse(task('score')));
    pending=rows.map(([pos,owner,names,raw],j)=>({
      cycle,phase,pos,owner,calls:calls(names),raw,t:pos<7?input[0]:t,
      pose:pos===1?pre:pos===7?pose:undefined,
      cycleEnd:j===rows.length-1,last:cycle===spec.count&&j===rows.length-1
    }));
    i++;
  }
  function next(count,cycles=0){
    const out=[];
    while((cycles>0||out.length<count)&&(pending.length||i<spec.count)){
      if(!pending.length)checkpoint();
      const e=pending.shift();
      out.push(e);
      if(e.cycleEnd&&cycles&&!--cycles)break;
    }
    return out;
  }
  function start(){i=stageIndex=timeIndex=0;pending=[]}
  return {w,files,next,start,count:spec.count,phases:z.phases};
}
