import initMuJoCo from '../dexcuber/mujoco.js';
import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';
import {release} from './release.js';
import {buildCamera} from './camera.js';

const sdk='d0a496a9b0d1cc780857fdf5026980ae653da850e840919ca58ac0cfbb248889';
const root='/so101';
export async function read(name,signal,hash){
  const r=await fetch(new URL(name+(hash?'?v='+hash.slice(0,10):''),import.meta.url),{signal});
  if(!r.ok)throw Error('SO-101 · '+name+' HTTP '+r.status);
  let value=new Uint8Array(await r.arrayBuffer());
  if(value[0]===31&&value[1]===139){
    const stream=new Blob([value]).stream().pipeThrough(new DecompressionStream('gzip'));
    value=new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return hash?await verified(value,hash):value;
}

const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
function connect(mj,build,files){
  if(mj.mj_versionString()!=='3.17.0')throw Error('SO-101 uses MuJoCo 3.17.0');
  const meshDir=root+'/sim/assets/meshes';
  mj.FS.mkdirTree(meshDir);
  let at=0;
  for(const [name,n] of Object.entries(release.meshes)){
    mj.FS.writeFile(root+'/'+name,files.subarray(at,at+n));at+=n;
  }
  if(at!==files.length)throw Error('SO-101 STL payload');
  const temp=[], left=new mj.DoubleBuffer(18),right=new mj.DoubleBuffer(18);
  const types=Object.fromEntries(['joint','body','actuator','geom','camera'].map(key=>[key,mj.mjtObj['mjOBJ_'+key.toUpperCase()].value]));
  let cam;
  return {
    mj,left,right,force:new mj.DoubleBuffer(6),matrix:new mj.DoubleBuffer(9),quat:new mj.DoubleBuffer(4),
    compile(xml){
      const m=mj.MjModel.from_xml_string(xml);
      temp.push(m);
      if(m.ncam===2)this.world=m;
      return m;
    },
    data(model){
      const d=new mj.MjData(model);
      temp.push(d);
      if(model.ncam===2)this.state=d;
      return d;
    },
    index(model,kind,name){return mj.mj_name2id(model,types[kind],name)},
    jac(m,d,x,y,z,id){
      if(m.nv!==6)throw Error('Unexpected IK model');
      mj.mj_jac(m,d,left,right,Float64Array.of(x,y,z),id);
    },
    capture(m,d,id){
      cam??=build(mj,m);
      return cam.capture(d,id);
    },
    scene(){
      cam??=build(mj,this.world);
      return cam.sceneData(this.state);
    },
    image(value){
      const buf=value.getBuffer('u8');
      try{this.shot=buf.data.slice()}finally{buf.release()}
    },
    clear(){
      cam?.close();cam=null;
      this.world=null;this.state=null;this.shot=null;
      while(temp.length)temp.pop().delete();
    }
  };
}

export async function install(signal){
  const [py,mj,packed,stls,shim,observer,build]=await Promise.all([
    runtime(['numpy','opencv-python','scipy']),
    read('../dexcuber/mujoco.bin',signal,sdk).then(wasmBinary=>initMuJoCo({wasmBinary})),
    read('program.bin',signal,release.programSha),read('meshes.bin',signal,release.meshesSha),
    read('mujoco.py',signal),read('observe.py',signal),buildCamera(signal)
  ]);
  signal.throwIfAborted();
  const files={},source=JSON.parse(decode(packed));
  for(const [name,text] of Object.entries(source)){
    const path=root+'/'+name;
    py.FS.mkdirTree(path.slice(0,path.lastIndexOf('/')));
    py.FS.writeFile(path,text);
    if(!name.startsWith('yaml/'))files[name]={text,link:release.repo+'/blob/'+release.commit+'/'+name};
  }
  py.FS.writeFile(root+'/mujoco.py',shim);
  const glue=connect(mj,build,stls);
  py.registerJsModule('so101_mj',glue);
  py.runPython(decode(observer));
  return {py,mj,glue,files};
}
