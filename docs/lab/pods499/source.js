import {runtime as python} from '../jepa2265/source.js';
import {fixed,pinned} from '../jepa2265/simulation.js';
import {entered} from '../calls.js';
import {runtime as physics} from './engine.js';

export const repo='yuefengw/airpods-499b',rev='525fd4095e6bbc0e6113a6e412b72bb547ff8050';
export const files={
  'characters/locked.json':[637,'f69f3800251d9f427f21de5ce636412b39e17a706fb612ae3e496950df40ce17'],
  'characters/policy499.py':[499,'a1ad8a1ed0d3a05558c14fa734b7aa6ac92e338c261db2ba3e00f05fb10622ed'],
  'characters/score.py':[3044,'3713c372b4d7a70d8af895158dde362817e4dddafcbff2a2694f08758211884e'],
  'policy.py':[5296,'fa9557816673b8f2284987926c8366bd71785b9d5733536de3379194796accbe'],
  'scene.py':[9254,'5be6f8879e177aee0a75674d7fe9d3662c74575b32492547de8a452b7c768bd0'],
  'experiment.py':[6618,'e0fdabe3adb18c9b9e9cae551f64f3857f82aa4b7b5ba841cb80ec047ea0607b']
};
const adapter='b849c91a506e9f87b1f5b1fe8e23712b9d3a826a6c139c1bd9cc69cd8ae9afb6';
const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
export const href='https://github.com/'+repo+'/blob/'+rev+'/docklab/characters/policy499.py';

export async function sources(signal){
  const bank={};
  await Promise.all(Object.entries(files).map(async ([name,[size,sha]])=>{
    const data=await pinned({repo,rev,path:'docklab/'+name,size,sha,local:'pods499/'+name},signal);
    bank[name.split('/').at(-1)]=data;
  }));
  const locked=JSON.parse(decode(bank['locked.json']));
  for(const [name,[,digest]] of Object.entries(files)){
    if(name.endsWith('.py')&&locked.files[name.replace('characters/','').replace(/^((?:scene|policy|experiment)\.py)$/,'../$1')]!==digest)
      throw Error('Release manifest mismatch for '+name);
  }
  return {bank,locked};
}

export async function prepare(mj,signal){
  const [py,engine,bridge,{bank,locked}]=await Promise.all([
    python(),physics(signal),fixed(new URL('bridge.py',import.meta.url),adapter,signal),sources(signal)
  ]);
  signal.throwIfAborted();
  for(const [name,bytes] of Object.entries(bank))if(name.endsWith('.py'))py.FS.writeFile('/'+name,bytes);
  const listing={};
  for(const name of ['policy499.py','experiment.py','score.py'])listing[name]=decode(bank[name]);
  const raw=Object.entries(listing).map(([name,code])=>'# '+name+'\n'+code).join('\n');
  let model,d,xml,info;
  const id=(type,name)=>mj.mj_name2id(model,mj.mjtObj['mjOBJ_'+type].value,name);
  const names=(type,list)=>Object.fromEntries(list.map(n=>[n,id(type,n)]));
  const api={
    pods_enter:entered,
    pods_model(text){
      if(text===xml&&model)return info;
      if(mj.mj_versionString()!=='4.2.0'||text.length>100000)throw Error('Unexpected MJCF input');
      const next=mj.MjModel.from_xml_string(text);
      model?.delete();model=next;
      xml=text;
      d=engine.open(model);
      info=JSON.stringify({ids:Array.from(model.geom_bodyid),
        body:names('BODY',['ear0','ear1']),geom:names('GEOM',['padA','padB','floor']),site:names('SITE',['tool'])});
      return info;
    },
    pods_reset(){d.reset();return d.qpos},
    pods_start(...u){d.qpos.set(u.slice(0,20));d.ctrl.set(u.slice(20))},
    pods_send(...u){d.ctrl.set(u)},
    pods_step(){d.step()},
    pods_forward(){d.forward()},
    pods_data(){
      const contacts=d.contacts(),out=new Float64Array(31+contacts.length);
      out.set(d.qpos);out.set(d.site,20);out.set(d.warnings(),23);out.set(contacts,31);
      return out;
    }
  };
  Object.assign(globalThis,api);
  py.runPython(bridge);
  const reset=py.globals.get('reset'),resume=py.globals.get('advance');
  return {
    raw,listing,locked,get model(){return model},get data(){return d},
    reset(seed,stress){return JSON.parse(reset(seed,stress))},
    resume(){return JSON.parse(resume())},
    dispose(){
      reset.destroy();resume.destroy();engine.close();model?.delete();
      for(const k of Object.keys(api))delete globalThis[k];
    }
  };
}
