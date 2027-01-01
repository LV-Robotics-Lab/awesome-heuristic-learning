import {runtime} from '../jepa2265/source.js';
import {sources,validate,dynamics} from './assets.js';
import {positions} from './lines.js';

const transfer=(proxy,fn)=>{
  if(proxy==null)return;
  const buf=proxy.getBuffer('u8');
  try{return fn(new Uint8Array(buf.data.buffer,buf.data.byteOffset,buf.data.byteLength))}
  finally{buf.release()}
};

// check() only renders an independent inspection view. The policy has no
// interface to it or to evaluator information.
export async function init(signal,boot,onStep=null){
  const {data,demo}=boot;
  await validate(data,demo);
  const [py,files,engine]=await Promise.all([runtime(['numpy','opencv-python']),
    sources(signal),demo?null:dynamics(signal,data)]);
  signal.throwIfAborted();
  function put(path,content){
    py.FS.mkdirTree('/l67/'+path.split('/').slice(0,-1).join('/'));
    py.FS.writeFile('/l67/'+path,content);
  }
  for(const [key,src] of Object.entries(files))put(key,src.bytes);
  for(const name of ['policy','benchmark','robosuite','robosuite/utils','robosuite/controllers','libero'])
    put(name+'/__init__.py','');
  put('policy/perception.xz',data.bank);
  if(demo)put('example/observations.xz',data.demo);
  else{
    if(onStep){
      // Verification-only measurement, never visible to the policy.
      const {api,raw}=engine.sim,step=api.step;
      api.step=(inputs,state)=>{const t=step(inputs,state);onStep(raw());return t};
    }
    py.registerJsModule('dynamics',engine.sim.api);
    put('model.json',JSON.stringify(engine.spec));
    put('states.zip',data.states);
  }
  let observation=null,show=true;
  py.registerJsModule('lenses',{
    sample(mask,seconds){
      const state=engine.sim.position();
      const front=(mask&1)||show?engine.camera.capture(state,0):null;
      const wrist=mask&2?engine.camera.capture(state,1):null;
      observation={state,front,wrist,mask,seconds};
    },
    read(bit,proxy){
      const pixels=bit===1?observation.front:observation.wrist;
      if(!pixels||!(observation.mask&bit))throw Error('Missing requested RGB');
      transfer(proxy,x=>x.set(pixels));
    },
    record(a,b){observation={front:transfer(a,x=>x.slice()),wrist:transfer(b,x=>x.slice())}}
  });
  py.runPython("import gc,os,sys; os.chdir('/l67'); sys.path.insert(0,'/l67'); import experiment as ex");
  const versions=JSON.parse(py.runPython('ex.packet([sys.version.split()[0],ex.np.__version__,ex.cv2.__version__])'));
  const evaluate=py.runPython('ex.evaluate'),next=py.runPython('ex.next_packet');
  function run({j=48,mode='both'},trace=true){
    if(!Number.isInteger(j)||j<30||j>49||!/^(none|item|basket|both)(-frozen)?$/.test(mode))
      throw Error('Unknown LIBERO reset or protocol');
    show=trace;
    observation=null;
    const iterator=evaluate(j,mode,trace);
    let closed=false;
    return {
      next(){
        if(closed)return {done:true};
        const e=JSON.parse(next(iterator));
        if(e.view||e.rec)e.rgb=observation;
        e.pos=positions[e.kind];
        if(!e.pos)throw Error('Unknown LIBERO line · '+e.kind);
        return {done:false,value:e};
      },
      return(){
        if(!closed){closed=true;try{iterator.close()}finally{iterator.destroy();observation=null;py.runPython('gc.collect()')}}
        return {done:true};
      }
    };
  }
  function check({state,orbit,key}){
    return {pixels:engine.camera.capture(state,0,orbit),key};
  }
  return {info:{versions,demo,samples:engine?.camera.samples},run,check};
}
