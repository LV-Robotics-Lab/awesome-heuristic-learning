import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';
import {programs,trialSources,read} from './assets.js';
import {upstream} from './sources.js';
import {physics} from './physics.js';
import {optics} from './optics.js';
import {surfaces,transforms} from './surface.js';
import {protocol,stops} from './lines.js';

export async function init(signal,{trial=false,data={},scalar=false,ledger=false,rect=false,turbo=false}={},inspect=null){
  if(turbo&&!trial)throw Error('JPEG decoder is limited to Trial 14');
  const [py,files,solver]=await Promise.all([runtime(['numpy','scipy','opencv-python','pillow']),
    programs(signal,rect,turbo),trial?null:physics(signal,scalar)]);
  signal.throwIfAborted();
  function put(path,content){
    py.FS.mkdirTree('/hinge/'+path.split('/').slice(0,-1).join('/'));
    py.FS.writeFile('/hinge/'+path,content);
  }
  for(const [key,src] of Object.entries(files))put(key,src.text);
  if(trial)for(const [path,f] of Object.entries(await trialSources(ledger))){
    const buf=data[path];
    if(!(buf instanceof Uint8Array)||buf.byteLength!==f.bytes)throw Error('Missing trial input · '+path);
    put(upstream.trial+'/'+path,await verified(buf,f.sha));
  }
  const lens=trial?null:optics();
  let world,geometry,showMesh,images,seen;
  function geometryOf(scene){
    if(!geometry){
      geometry=surfaces(world,scene);
      lens.setup(geometry);
      showMesh=true;
    }
  }
  const rectangle=rect?(await import('./rect413.js')).calipers:null;
  const readJPEG=turbo?(await import('./jpeg.js')).decoder:null;
  py.registerJsModule('solver',{
    ...(turbo?{decode:await readJPEG(await read('jpeg.bin',(await import('./jpeg-meta.js')).codec,signal))}:{}),
    ...(rect?{calipers:await rectangle(await read('rect413.bin',{"size":4573,"sha":"f8fc8865e087ca4e93e71407fc9d004a4edd6d3ffa5fcd40e5676ad7692b8271"},signal))}:{}),
    get abi(){return world.api.abi},
    copy(buffer){world.api.copy(buffer)},
    advance(op,buffer){
      world.api.advance(op,buffer);
      if(op===2&&inspect)inspect(world);
    },
    jac(...args){world.api.jac(...args)},
    force(...args){world.api.force(...args)},
    draw(cam,w,h,buf){
      const scene=world.scene(cam);
      geometryOf(scene);
      lens.draw(scene,w,h,buf);
    },
    image(camera,sha,w,h,proxy){
      if(seen.has(sha))return;
      seen.add(sha);
      const dst=proxy.getBuffer('u8');
      try{images.push({camera,sha,w,h,rgb:dst.data.slice()})}finally{dst.release()}
    }
  });
  py.runPython("import os,sys,gc;sys.dont_write_bytecode=True;os.chdir('/hinge');sys.path.insert(0,'/hinge');"+(rect?"import rect413;":"")+(turbo?"import jpeg;":"")+"import engine as ex");
  const versions=JSON.parse(py.runPython("ex.packet(dict(python=sys.version.split()[0],pillow=__import__('PIL').__version__,opencv=ex.cv2.__version__,numpy=ex.np.__version__,scipy=ex.scipy.__version__))"));
  const evaluate=py.runPython('ex.evaluate'),next=py.runPython('ex.next_packet'),single=py.runPython('ex.single');
  async function run({index=14,version='r13',stride=60}={},trace=true){
    if(!['r13','r12','v1'].includes(version)||trial&&version!=='r12'||!Number.isInteger(index)||index<0||index>=38)
      throw Error('Unexpected release or episode');
    if(![20,60,120].includes(stride))throw Error('Unexpected step sampling');
    images=[];seen=new Set();
    if(!trial){
      if(world?.index!==index){
        world=await solver.create(index);world.index=index;
        lens.reset();geometry=null;
      }else world={...await solver.create(index),index};
      showMesh=true;
    }
    const iter=evaluate(trial?undefined:JSON.stringify(world.rec.spec),version,trace,stride);
    const program=protocol(version,trial);
    let closed=false,queue=[];
    return {
      next(){
        if(closed)return {done:true};
        if(!queue.length){
          const ev=JSON.parse(next(iter));
          ev.last=['verdict','error','verified'].includes(ev.kind);
          if(!trace)return {done:false,value:ev};
          if(!trial){
            const scene=world.scene(0);
            geometryOf(scene);
            ev.pose=transforms(scene);
            if(showMesh){ev.surface=geometry;ev.spec=world.rec.spec;showMesh=false}
          }
          if(images.length){ev.images=images;images=[]}
          queue=stops(ev,program);
        }
        return {done:false,value:queue.shift()};
      },
      return(){
        if(!closed){
          closed=true;
          try{iter.close()}finally{iter.destroy();images=[];seen.clear();queue=[];py.runPython('gc.collect()')}
        }
        return {done:true};
      }
    };
  }
  return {info:{versions,solver:solver?.core,samples:lens?.samples,trial,ledger,rect,turbo},run,
    check(){single();return {single:true}}};
}
