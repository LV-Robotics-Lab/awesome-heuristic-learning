import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {assets} from './manifest.js';
import {hashes} from './hashes.js';
import {bundles,model,reactor,source} from './world.js';

function shell(mesh){
  const {faces,vertices,shapes}=assets.visual;
  return shapes.map(s=>{
    // The MJB arrays may be unaligned. The viewer uses all original triangles.
    const v=vertices+s.v*12,f=faces+s.f*12;
    return {...s,xyz:new Float32Array(mesh.slice(v,v+12*s.nv).buffer),
      index:new Uint32Array(mesh.slice(f,f+12*s.nf).buffer)};
  });
}
function unpack(z){
  if(!z)return null;
  const [h,w,hex]=z;
  const b=Uint8Array.fromHex?Uint8Array.fromHex(hex):Uint8Array.from({length:hex.length>>1},(_,i)=>parseInt(hex.slice(i*2,i*2+2),16));
  const mm=new Uint16Array(b.buffer);
  if(h*w!==mm.length)throw Error('Sensor dimensions');
  let hits=0;for(const distance of mm)if(distance)hits++;
  return {h,w,mm,hits};
}
const coords=scan=>({origin:scan[0],rot:scan[1],depth:unpack(scan[2]),lidar:unpack(scan[3])});

export async function init(signal,testing=false){
  const get=f=>fixed(new URL(f+'?v='+hashes[f].slice(0,10),import.meta.url),hashes[f],signal);
  const [pack,py,bridge,trace]=await Promise.all([bundles(signal),runtime(['numpy','scipy']),get('bridge.py'),get('trace.py')]);
  signal.throwIfAborted();
  const core=reactor(pack.core,py);
  const files={};
  for(const [name,text] of Object.entries(pack.code)){
    const path='/g1/'+name;
    py.FS.mkdirTree(path.slice(0,path.lastIndexOf('/')));
    py.FS.writeFile(path,text);
    if(/\.(py|cc|json|txt)$/.test(name)&&text.trim()){
      const title=name.slice(6);
      files[title]={text,title,link:source.replace('/tree/','/blob/')+'/'+title};
    }
  }
  py.FS.writeFile('/g1/mujoco.py',bridge);
  py.registerJsModule('nav_abi',core.python);
  py.runPython("import sys;sys.path.insert(0,'/g1')\n"+trace);
  const advance=py.globals.get('advance'),start=py.globals.get('start'),close=py.globals.get('close');
  const info={files,joints:Object.values(pack.layouts.cases)[0][0].m.arrays.jnt_bodyid.slice(1),shapes:testing?[]:shell(pack.mesh),scenes:{}};
  for(const [k,[v]] of Object.entries(pack.layouts.cases))info.scenes[k]=v.scene;
  const cycleEnd=line=>line===117||line===110||line===113||line===126;
  const intern=new Map();
  function path(p){if(!intern.has(p))intern.set(p,p);return intern.get(p)}
  async function run({course,seed,sensor='both',speed=.9}){
    if(!assets.scenes.includes(course)||!assets.seeds.includes(seed)||!['both','depth','lidar'].includes(sensor)
      ||![.6,.9,1.2].includes(speed))throw Error('Unexpected G1 input');
    close();
    const config=await model(pack,course,seed);
    signal.throwIfAborted();
    core.load(config);
    py.FS.writeFile('/spec.json',JSON.stringify(config.spec));
    start(course,seed,speed,sensor);
    let state={time:0,passed:0,frame:0,point:0,pair:0,peaks:[0,0],sub:0,hold:0};
    return (function*(){
      for(;;){
        const [cycle,pos,owner,edges,patch]=JSON.parse(advance());
        if(patch.scan)patch.scan=coords(patch.scan);
        if(patch.q)patch.pose=Float32Array.from(core.draw(patch.q));
        if(pos===79)Object.assign(patch,{distance:null,sub:0});
        if(pos===95)patch.targetAt=state.time;
        if(pos===299)patch.tauAt=state.time;
        if(pos===84)Object.assign(patch,{servo:0,pred:0});
        state={...state,...patch};
        const calls=edges.map(([label,n])=>({path:path(label),n}));
        // A presentation stop is distinct from completing a cycle. These are
        // executed conditional paths, never interpolated trace positions.
        const yieldFrame=pos===79?380:pos===120?520:pos===87?(cycle===1?460:135):
          pos===92?125:pos===89&&state.near[state.flank]>.01?125:pos===63?(cycle===1?340:72):
          cycle===1&&state.pred===1&&pos===57?280:
          cycle===1&&pos===95?285:cycle===1&&pos===299&&state.servo===1?270:
          cycle===1&&pos===300&&state.sub===1?265:0;
        yield {cycle,pos,owner:path(owner),calls,state,cycleEnd:cycleEnd(pos),last:pos===126,yieldFrame};
        if(pos===126)return;
      }
    })();
  }
  return {info,run,...(testing?{core,py,pack,close}:{})};
}
