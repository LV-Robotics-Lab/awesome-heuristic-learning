import {invoke} from '../calls.js';
// The worker receives only the RGB crop. Published ranks and labels live in
// the page and in the comparison test, outside the prediction process.
import {digest} from './image.js';

export const source='https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/imagenet/6.3/model/';
export const weightsURL='https://media.githubusercontent.com/media/Trinkle23897/beating-neural-nets/e474aa969ba603e232554e2f2ac97b1f5824fb5d/imagenet/6.3/model/data.pt';
const expected='a4464d7572c30c4390dc0676ef354e207d60446f52ada644ebe590c4a21ff001';
export const bytes=65197749;
export const sizes=[480,384,288,204,144,102,72,51,36];
export const lines=[
  'im = rectangle(rgb, short=480)',
  'data = start_weights()',
  'for n in sizes:',
  '    patches += describe(im, n)',
  'for flip in views(await data.dict):',
  '    add_residuals(patches, data.dict, flip)',
  'x = code(pool(residuals))',
  'q = unit(x - (await data.head).center)',
  's = q @ unpack(data.head).T * data.head.gain',
  'z = s / std(s)',
  'z += .25 * correct_top25(z) - freq',
  'return top5(z)'
];

// layout.h starts the classifier head at this boundary. Every learned
// value read by unpack(), assign() and pool() is inside this prefix.
// The prefix and the complete data.pt have independent pinned digests.
export const dictionaryBytes=1272832;
const dictionarySHA='7dd536fa5b2dae2886eace5334bac2b22fce76e79afc5723d7e92c69cf571d10';

async function download(target,notify){
  let offset=0;
  for(let attempt=0;attempt<2;attempt++){
    const controller=new AbortController();
    let timer;
    function watch(){
      clearTimeout(timer);
      timer=setTimeout(()=>controller.abort(),45000);
    }
    try{
      watch();
      const headers=offset?{Range:'bytes='+offset+'-'}:{};
      const response=await fetch(weightsURL,{headers,credentials:'omit',
        referrerPolicy:'no-referrer',signal:controller.signal});
      let position=offset;
      if(response.status===200)position=0;
      else if(!offset||response.status!==206)throw Error('Weights HTTP '+response.status);
      const reader=response.body.getReader();
      for(;;){
        const {value,done}=await reader.read();
        if(done)break;
        if(position+value.length>bytes)throw Error('Unexpected file length');
        // A server may ignore Range on retry. Never overwrite an already
        // verified dictionary while the patch solver is still reading it.
        const skip=Math.min(value.length,offset-position);
        if(skip<value.length){
          target.set(value.subarray(skip),offset);
          offset+=value.length-skip;
          notify(offset);
        }
        position+=value.length;
        watch();
      }
      if(position!==bytes)throw Error('Incomplete weights');
      return;
    }catch(e){
      if(attempt||offset>=bytes)throw e;
    }finally{
      clearTimeout(timer);controller.abort();
    }
  }
}

export async function instantiate(entered=()=>{}){
  entered('WebAssembly.instantiate');
  const wasm=await fetch(new URL('./photo.wasm?v=views',import.meta.url));
  if(!wasm.ok)throw Error('Could not load WebAssembly');
  return (await WebAssembly.instantiate(await wasm.arrayBuffer())).instance.exports;
}

// The worker can use the crop-only scale() pass as soon as this returns.
// Each promise settles to a status. Transfer failures reach the trace at
// the first operation that requires the missing bytes, even after a pause.
export function begin(engine,progress=()=>{},buffer=null,entered=()=>{}){
  const target=new Uint8Array(engine.memory.buffer,engine.weights(),bytes);
  let first,received=0,ready=false,verified=false,last=-1;
  const prefix=new Promise(resolve=>{first=resolve});
  function notify(count){
    received=count;
    if(first&&received>=dictionaryBytes){first(null);first=null}
    const step=received<dictionaryBytes?Math.floor(count*100/dictionaryBytes):100+Math.floor(count*1000/bytes);
    if(step!==last){progress(received);last=step}
  }
  async function upload(){
    if(!buffer){entered('download');return download(target,notify)}
    const file=typeof buffer.arrayBuffer==='function';
    if(file)entered('File.arrayBuffer');
    const data=file?await buffer.arrayBuffer():buffer;
    if(data.byteLength!==bytes)throw Error('Incorrect file length');
    target.set(new Uint8Array(data));notify(bytes);
  }
  const transfer=upload().then(()=>null,error=>{
    if(first)first(error);
    return error;
  });
  return {
    get received(){return received},
    get ready(){return ready},
    get verified(){return verified},
    async dictionary(record=()=>{}){
      if(ready)return;
      const error=await prefix;
      if(error)throw error;
      record('digest(dictionary)');
      if(await digest(target.subarray(0,dictionaryBytes))!==dictionarySHA)
        throw Error('Dictionary digest differs');
      record('engine.unpack');
      engine.unpack();ready=true;
    },
    async head(record=()=>{}){
      if(verified)return;
      const error=await transfer;
      if(error)throw error;
      if(received!==bytes)throw Error('Incomplete weights');
      record('digest(data.pt)');
      if(await digest(target)!==expected)throw Error('The model digest differs from the reference');
      verified=true;
    }
  };
}

// Batch callers can keep the eager API. They use the same two checks.
export async function load(progress=()=>{},buffer=null,entered=()=>{}){
  const engine=await instantiate(entered);
  let last=-1;
  const job=begin(engine,count=>{
    const n=Math.floor(100*count/bytes);
    if(n!==last){progress(n);last=n}
  },buffer,entered);
  await job.dictionary(entered);
  await job.head(entered);
  return engine;
}

function colors(bins,rows,cols){
  // Encode the dominant signed direction by hue and the original pooled
  // magnitude by brightness. The display colors never enter the solver.
  const hue=[[255,100,63],[255,189,74],[200,225,107],[84,225,159],
    [84,209,235],[95,148,255],[163,131,245],[247,106,178]];
  const rgba=new Uint8ClampedArray(rows*cols*4);
  for(let i=0;i<rows*cols;i++){
    const p=i*11;
    let magnitude=0,k=0;
    for(let j=0;j<8;j++){
      magnitude+=bins[p+j];
      if(bins[p+j]>bins[p+k])k=j;
    }
    const amplitude=1-Math.exp(-magnitude/31);
    for(let j=0;j<3;j++)rgba[i*4+j]=13+amplitude*hue[k][j];
    rgba[i*4+3]=255;
  }
  return {rgba,width:cols,height:rows};
}

const summary=(w,h,n)=>[Math.floor(n*h/1440),Math.floor(n*w/1440)];
export function* run(e,input,visual=true){
  const {width,height,data}=input;
  if(!invoke('e.reset',()=>e.reset(height,width))||data.length!==width*height*3)throw Error('Incorrect input dimensions');
  const memory=e.memory.buffer;
  new Uint8Array(memory,e.input(),data.length).set(data);
  const vec=(ptr,len)=>new Float32Array(memory,ptr,len);
  const ids=(ptr,len)=>Array.from(new Int32Array(memory,ptr,len));
  const top=(indices,ptr)=>indices.map(id=>({id,score:vec(ptr,1000)[id]}));
  const counts=[];
  let total=0;
  for(let k=0;k<sizes.length;k++){
    const n=sizes[k];
    yield {line:2,n,k};
    const count=invoke('e.scale',()=>e.scale(k));
    counts.push(count);
    total+=count;
    const [rows,cols]=summary(width,height,n);
    if(count!==(rows-3)*(cols-3))throw Error('Grid size mismatch');
    const edge=visual?colors(vec(e.histogram(k),rows*cols*11),rows,cols):null;
    yield {line:3,k,n,count,total,edge};
  }
  for(let side=0;side<2;side++){
    yield {line:4,side,total};
    let done=0;
    for(const [k,count] of counts.entries()){
      for(let i=0;i<count;i+=1536){
        const stop=Math.min(i+1536,count);
        if(!invoke('e.assign',()=>e.assign(side,k,i,stop)))throw Error('Patch aggregation failed');
        done+=stop-i;
        const event={line:5,side,n:sizes[k],done,total,partial:done<total};
        if(visual){
          // Only read rows already evaluated in this pass. Later batches
          // may still contain the preceding view or the previous image.
          const [rows,cols]=summary(width,height,sizes[k]);
          const data=new Uint8Array(memory,e.matches(k)+i*8,(stop-i)*8).slice();
          event.batch={data,k,start:i,stop,width:cols-3,height:rows-3};
        }
        yield event;
      }
    }
  }
  const x=vec(invoke('e.pool',()=>e.pool()),239072);
  yield {line:6,count:x.length,preview:Array.from(x.subarray(0,5)),
    field:visual?vec(e.energy(),992).slice():null};
  const query=vec(invoke('e.center',()=>e.center()),239072);
  yield {line:7,preview:Array.from(query.subarray(0,5)),
    field:visual?query.subarray(0,992).slice():null};
  for(let i=0;i<1000;i+=50){
    if(!invoke('e.score',()=>e.score(i,i+50)))throw Error('Class score failed');
    let leaders;
    if(visual){
      const seen=vec(e.raw(),i+50);
      const best=Array.from(seen.keys()).sort((a,b)=>seen[b]-seen[a]||a-b).slice(0,5);
      leaders=top(best,e.raw());
    }
    yield {line:8,done:i+50,total:1000,partial:i<950,leaders};
  }
  const pre=ids(invoke('e.standardize',()=>e.standardize()),25);
  yield {line:9,pre:top(pre.slice(0,5),e.base())};
  const order=ids(invoke('e.rerank',()=>e.rerank()),5);
  yield {line:10,change:pre.filter(i=>vec(e.adjust(),1000)[i]!==0).length,
    corrections:visual?top(pre.slice(0,5),e.base()).map(item=>({
      ...item,adjust:vec(e.adjust(),1000)[item.id],score:vec(e.final(),1000)[item.id]
    })):null};
  const final=top(order,invoke('e.final',()=>e.final()));
  if(final.some(a=>!Number.isFinite(a.score)))throw Error('Non-finite scores');
  yield {line:11,final};
}


// Read only the requested class and pattern. See Word and Term in photo.cpp.
export function inspect(e,label,word){
  const ptr=e.inspect(label,word);
  if(!ptr)throw Error('Invalid class or pattern');
  const buf=e.memory.buffer,bytesView=new Uint8Array(buf,e.weights(),bytes);
  const f=new Float32Array(buf,ptr,8+241*10),u=new Uint32Array(buf,ptr,f.length);
  const terms=Array.from({length:241},(_,j)=>{
    const i=8+j*10,offset=u[i+1];
    return {feature:u[i],offset,bits:j<64?1:2,byte:bytesView[offset],shift:u[i+2],
      code:u[i+3],step:u[i+4],x:f[i+5],center:f[i+6],q:f[i+7],weight:f[i+8],term:f[i+9]};
  });
  return {label,word,gain:f[0],raw:f[1],base:f[2],adjust:f[3],freq:f[4],score:f[5],
    contribution:f[6],scale:u[7],terms};
}
