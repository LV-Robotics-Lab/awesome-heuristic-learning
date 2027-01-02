import {embedded,download,engine,link} from './engine.js';

// Selected offsets in the pinned module, shown in byte order with their real operands.
const marks=[
  [0x08b,2,'local.get 1'],
  [0x528,3,'i32.store8'],
  [0x5b1,3,'i32.store8'],
  [0x221d,3,'i32.store8'],
  [0x2254,6,'call 1'],
  [0x226c,6,'call 1'],
  [0x2385,2,'local.tee 21'],
  [0x23c4,1,'select']
];
const hex=(data)=>Array.from(data,n=>n.toString(16).padStart(2,'0')).join(' ');
let data,predict,events;
function* trace(image){
  const owner='predict',cycle=1;
  yield {pos:1,owner:'worker',cycle,image,calls:[{path:'worker › predict',n:1}],delay:550};
  const out=predict(image);
  for(const [i,field] of out.planes.entries())yield {pos:i+2,owner,cycle,field,delay:i<2?500:680,
    calls:i<3?[]:[{path:'predict › func[1]',n:1}]};
  for(let c=0;c<43;c++)yield {pos:7,owner,cycle,c,score:out.scores[c],bias:out.biases[c],
    weights:out.weights.slice(c*96,c*96+96),calls:[],delay:60};
  yield {pos:8,owner,cycle,label:out.label,calls:[],last:true,cycleEnd:true};
}
self.onmessage=async({data:{type,seq,payload,count}})=>{
  try{
    if(type==='boot'){
      data=await embedded(await download());
      predict=engine(data.wasm);
      const text=marks.map(([i,n,op])=>'0x'+i.toString(16).padStart(4,'0')+'  '+hex(data.wasm.subarray(i,i+n)).padEnd(18)+'  '+op).join('\n');
      return postMessage({type:'ready',info:{meta:data.meta,labels:data.labels,files:{
        'predict.wasm':{text,link,archive:true},
        'index.html':{text:data.source,link}
      }}});
    }
    if(type==='start')events=trace(payload.photo||data.photo(payload.index));
    if(type!=='start'&&type!=='next')return;
    const batch=[];
    while(batch.length<count){
      const e=events.next();
      if(e.done)break;
      batch.push(e.value);
      if(e.value.last)break;
    }
    postMessage({type:'batch',seq,batch});
  }catch(e){postMessage({type:'error',seq,why:e.message})}
};
