import {compile,graphics} from '../g1recover/model.js';
import {read,constants,link} from './source.js';
import {prepare} from './motion.js';
import {Episode} from './episode.js';
import {scenario,environment} from './conditions.js';
import {explain,format} from './notes.js';

// A validation sweep can reuse a prepared reference and nominal model.
// Only one episode may use these model arrays at a time.
export async function setup({mj,signal,progress=()=>{}}){
  let model;
  try{
    const [text,params,limits]=await Promise.all([
      read('dance',signal),read('parameters',signal),read('constants',signal),
      compile(mj,signal).then(m=>{model=m})
    ]);
    signal?.throwIfAborted();
    const gains=constants(params,limits),rows=prepare(mj,model,text,progress);
    const configure=environment(mj,model),g1mesh=graphics(mj,model);
    return {model,g1mesh,episode(options){
      const spec=scenario(options);
      configure(spec);
      return new Episode(mj,model,rows,gains,spec);
    }};
  }catch(error){model?.delete();throw error}
}

export function taskFor(suite,options,zh=false){
  const t=(en,cn)=>zh?cn:en,{model,g1mesh}=suite;
  const {keys,lines,guide}=explain(t),meter=format(t);
  const episode=suite.episode(options),d=episode.data;
  let mask=0,other=0;
  function reset(){mask=other=0;episode.reset()}
  function renderExtras(render){
    // The worker recalculates contacts from the exact displayed qpos. The
    // policy never sees this separate display-only MuJoCo data structure.
    mask=other=0;
    const contacts=render.contact;
    for(let i=0;i<render.ncon;i++){
      const c=contacts.get(i),[a,b]=c.geom;
      if(c.dist>0||a!==0&&b!==0)continue;
      const k=g1mesh.soles.indexOf(a||b);
      if(k<0)other++;
      else mask|=1<<k;
    }
  }
  function detail(){
    // Each reading appears only after its operation. The latest target
    // may still be queued when the drive applies an older command.
    const sensed=episode.measured?.[4]??null;
    const issued=episode.last==='queue'||episode.updates>0?(episode.pending.at(-1)?.u??episode.u)[4]:null;
    const applied=episode.steps>0||episode.last==='apply'?d.qfrc_applied[10]:null;
    return {recovery:{mode:'dance',mask,other,push:episode.force?{delta:[0,1]}:null},
      track:{...episode.report(),force:episode.force,last:episode.last,from:episode.from,sensed,issued,applied}};
  }
  function readout(){
    const {rmse,updates,maxTilt}=episode;
    return [[t('Updates','控制次数'),String(updates)+' / 3721'],
      [t('Joint RMSE','关节误差'),rmse===null?'—':rmse.toFixed(2)+'°'],
      [t('Peak tilt','最大倾角'),episode.last?(maxTilt*180/Math.PI).toFixed(1)+'°':'—']];
  }
  function checkpoint(){
    return episode.spec.force?episode.last==='apply'&&episode.force>0:
      episode.steps===500&&episode.last==='balance';
  }
  return {model,data:d,dt:.005,paceByEvent:true,visual:{g1mesh},raw:'',source:link('rules'),language:'C++',
    lines,guide,tick:()=>episode.tick(keys,meter),reset,readout,renderExtras,detail,checkpoint,
    time:()=>episode.elapsed.toFixed(3)+' s',report:()=>episode.report(),close:()=>episode.close()};
}

export async function load(input){
  const suite=await setup(input);
  const task=taskFor(suite,input.options,input.zh),dispose=task.close;
  task.close=()=>{dispose();suite.model.delete()};
  return task;
}
