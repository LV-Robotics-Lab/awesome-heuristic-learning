import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {verified} from '../upstream.js';

const url=name=>new URL(name,import.meta.url).href;
const hashes={577:'2901972f8953e7c8c089c8ade484f67f1788d17bc0db772371dc5a2ed0c2dfca',300:'f556032b9287b3fb4d4d5aaf6b6142f804249fd0c3b4dc287a11fef16b8b1162',999:'411c142df14cce813ba0578c3d985369f727a56c3707d0d5e8fabab605611e07'};
async function load(file,digest){
  const r=await fetch(url(file));
  if(!r.ok)throw Error(file+' '+r.status);
  return digest?verified(await r.arrayBuffer(),digest):r.text();
}
async function boot(){
  const [py,engine,trace,pixels]=await Promise.all([
    loadPyodide({indexURL:url('../pybot/python/'),packageBaseUrl:url('../hlimage/wheels/')})
      .then(async p=>{await p.loadPackage('numpy',{checkIntegrity:true});return p}),
    load('engine.py'),load('trace.py'),load('pixels.bin','e0d69bed07c8fdb78df5e378fb70b108c353db923c0d3178009c0db667fb8809')
  ]);
  py.FS.writeFile('engine.py',engine);
  py.runPython(trace);
  run=py.globals.get('run');
  images=new Float32Array(pixels);
  for(const [size,digest] of Object.entries(hashes)){
    arrays[size]=new Uint8Array(await load('weights'+size+'.bin',digest));
  }
  postMessage({type:'ready',info:{engine,images,arrays}});
}
const arrays={};
let run,stream,images;
self.onmessage=async({data:{type,payload,seq,count}})=>{
  try{
    if(type==='boot'){await boot();return}
    if(type==='start'){
      stream?.destroy();
      const {size,offset}=payload;
      stream=run(images.subarray(offset,offset+784),size,arrays[size]);
    }
    const batch=[];
    for(let i=0;i<count;i++){
      const stop=JSON.parse(stream.next().value);
      stop.delay=['channels','pools','costs','bytes','fft','base5','base7'].includes(stop.tag)?700:360;
      batch.push(stop);
      if(stop.last)break;
    }
    postMessage({type:'batch',seq,batch});
  }catch(e){postMessage({type:'error',seq,why:e.message})}
};
