import {prepare,trial,versions} from './physics.js';

let active=0,requested=null,working=false,env,sceneWasSent=false;
function notify(data) {postMessage({...data,seq:active})}
const send=(type,body={},buffers=[])=>postMessage({type,seq:active,...body},buffers);
const turn=()=>new Promise(next=>setTimeout(next,0));
const stale=()=>requested!==null;

async function sceneData(){
  if(sceneWasSent)return;
  const {m,mj,d,lib,regions}=env;
  const [names,bytes,driver]=await Promise.all([lib.source('assets/meshes.json'),lib.get('assets/meshes.bin'),lib.source('demo.py')]);
  const spec=JSON.parse(names);
  for(const item of spec.geoms){
    const body=m.body(item.body);
    item.link=body.id;body.delete?.();
  }
  const boxes=[],joints=[];
  let waves;
  for(let j=1;j<=29;j++){
    const joint=(m.jnt||m.joint).call(m,j);
    joints.push(joint.name);joint.delete?.();
  }
  for(let j=0;j<m.ngeom;j++) {
    if(m.geom_bodyid[j]!==0)continue;
    const pose={p:d.geom_xpos.slice(3*j,3*j+3),r:d.geom_xmat.slice(9*j,9*j+9),color:m.geom_rgba.slice(4*j,4*j+3)};
    if(m.geom_type[j]===mj.mjtGeom.mjGEOM_BOX.value){
      boxes.push({...pose,size:m.geom_size.slice(3*j,3*j+3)});
    }else if(m.geom_type[j]===mj.mjtGeom.mjGEOM_HFIELD.value){
      waves={...pose,size:m.hfield_size.slice(),cols:m.hfield_ncol[0],rows:m.hfield_nrow[0],heights:m.hfield_data.slice()};
    }
  }
  const files=Object.keys(lib.pins.files).filter(k=>/\.h$/.test(k)||['web/bridge.mjs','web/port.cpp','demo.py','example/tape.py','bindings.py','bindings.cpp'].includes(k));
  send('scene',{scene:{boxes,waves,regions,joints,spec,mesh:bytes.buffer},driver,files,rev:lib.pins.rev});
  sceneWasSent=true;
}

async function alternate(input,paired) {
  const other=versions.find(v=>input.controller!==v);
  const run=await trial(env,paired==='1'?{...input,controller:other}:{...input,mode:paired});
  if(stale())return;
  notify({stage:'pair'});
  const poses=new Float32Array(run.periods*10*217);
  const forces=new Float64Array(run.periods*2);
  let f,tick=0;
  while((f=run.step())){
    const {n,log}=f;
    poses.set(f.poses,tick*217);
    tick+=f.ticks;
    forces[n*2]=log[35]*log[41];forces[n*2+1]=(1-log[35])*log[41];
    if(n%19===18){await turn();if(stale())return}
  }
  send('pair',{pair:{summary:run.result(),poses,tick,forces}},[poses.buffer,forces.buffer]);
}

async function compute({input,paired}) {
  if(!env)env=await prepare(notify);
  if(stale())return;
  await sceneData();
  if(stale())return;
  if(paired){await alternate(input,paired);if(stale())return}
  const run=await trial(env,input);
  if(stale())return;
  send('begin',{laneInfo:run.laneInfo,offset:run.offset,drift:run.drift,periods:run.periods});
  let current,part=[],transfer=[];
  while((current=run.step())){
    part.push(current);
    for(const item of Object.values(current))if(ArrayBuffer.isView(item))transfer.push(item.buffer);
    if(part.length>=10||current.n===0||current.finished){
      send('frames',{part},transfer);
      part=[];transfer=[];
      await turn();
      if(stale())return;
    }
  }
}
onmessage=async ({data})=>{
  requested=data;
  if(working)return;
  working=true;
  while(requested) {
    const config=requested;requested=null;active=config.seq;
    try{await compute(config)}
    catch(error){send('failed',{message:error?.message||String(error)})}
  }
  working=false;
};
