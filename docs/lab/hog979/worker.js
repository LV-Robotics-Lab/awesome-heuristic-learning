import {boot} from './runtime.js';

let py,current;
const send=(type,fields)=>postMessage({type,...fields});
self.onmessage=async({data:{type,id,image,count}})=>{
  try{
    if(type==='boot'){
      const result=await boot(name=>send('progress',{name}));
      py=result.py;
      send('ready',{info:result.info});
      return;
    }
    if(type==='start'){
      if(!(image instanceof Uint8Array)||image.length!==784)throw Error('Expected 784 pixels');
      current=id;
      py.FS.writeFile('/input.bin',image);
      py.runPython("start(open('/input.bin','rb').read())");
    }
    if(id!==current)return;
    const rows=[];
    for(let i=0;i<count;i++){
      const [key,shape,calls]=JSON.parse(py.runPython('step()'));
      const data=py.FS.readFile('/step.bin');
      rows.push({key,shape,calls,values:new Float64Array(data.buffer,data.byteOffset,data.byteLength/8)});
      if(key==='return'){
        current=null;
        break;
      }
    }
    postMessage({type:'rows',id,rows},rows.map(r=>r.values.buffer));
  }catch(err){
    send('error',{id,detail:err.message||String(err)});
  }
};
