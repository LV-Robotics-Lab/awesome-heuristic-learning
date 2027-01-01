// Only the pinned formula and the three matching inputs are used in inference.
import {loadPyodide} from '../pybot/python/pyodide.mjs';

const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const url=src=>new URL(src,import.meta.url).href;
async function get(name,sha,compressed=false){
  const r=await fetch(url(name));
  if(!r.ok)throw Error(name+' HTTP '+r.status);
  const data=compressed?await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():await r.arrayBuffer();
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
  if(sha!==digest)throw Error('SHA-256 · '+name);
  return data;
}
const read=(v,o)=>v.getFloat64(o,true);
const send=(type,args={})=>postMessage({type,token,...args});
const files=new Map();
let py,sheet,formula,inspect,metric,book,selected,group,token=0;
async function init(){
  const [runtime,meta,text]=await Promise.all([
    loadPyodide({indexURL:url('../pybot/python/'),stdout:()=>{},stderr:()=>{}}),
    get('cells.json','702f716285a0698ffa4b601437f67c0e712eb9db8a263fc1839eacbf63469b14'),
    get('observe.py','6259764a64db63e210b19d70156ce3656acc561772c71cc214b475a5ea535c5c')
  ]);
  sheet=JSON.parse(decode(meta));
  formula=decode(text).split('\n').find(s=>s.startsWith('f=lambda'));
  if(formula!==sheet.formula||formula.length!==53)throw Error('Formula mismatch');
  py=runtime;
  py.runPython(decode(text));
  inspect=py.globals.get('observe');metric=py.globals.get('evaluate');
}
function offset(n){return n*(group==='test'?76:32)}
async function select(key){
  if(!py)await init();
  group=Object.hasOwn(sheet.sets,key)?key:'test';
  selected=sheet.sets[group];
  if(!files.has(group))files.set(group,new DataView(await get(selected.name,selected.digest,true)));
  book=files.get(group);
  if(book.byteLength!==offset(selected.n))throw Error('Invalid battery table');
}
function source(c,i){
  const at=offset(c.at),header=at+i*32;
  const row=group==='test'?book.getUint32(at+32*c.n+4*i,true):i;
  const t=read(book,header),q=read(book,header+8),s=read(book,header+16);
  const [estimate,ops]=JSON.parse(inspect(t,q,s));
  if(ops.length!==9||ops[8][7]!==estimate)throw Error('Incomplete trace');
  const capacity=read(book,header+24),actual=capacity/1.1;
  const trials=group==='test'?Array.from({length:10},(_,k)=>book.getFloat32(at+36*c.n+(i*10+k)*4,true)):null;
  return {t,q,s,row,estimate,ops,capacity,actual,trials,err:Math.abs(estimate/actual-1)*100,index:i};
}
function population(){
  const entries=[];
  let errors=0,pinn=0;
  for(const c of selected.cells){
    const size=c.n;
    const start=offset(c.at);
    const error=metric(new Uint8Array(book.buffer,start,size*32));
    let baseline=null;
    if(group==='test'){
      let accum=0;
      for(let i=0;i<size;i++){
        const y=Math.fround(read(book,start+i*32+24)/1.1);
        for(let j=0;j<10;j++){
          const pred=book.getFloat32(start+size*36+(i*10+j)*4,true);
          accum+=Math.abs(pred/y-1);
        }
      }
      baseline=10*accum/size;pinn+=size*baseline;
    }
    errors+=size*error;
    entries.push({...c,error,baseline});
  }
  return {cells:entries,error:errors/selected.n,baseline:group==='test'?pinn/selected.n:null,n:selected.n};
}
const metrics=new Map();
let current;
async function run({data:m}){
  token=m.token;
  try{
    if(m.type==='open'){
      await select(m.group);
      if(!metrics.has(group))metrics.set(group,population());
      current=selected.cells.find(c=>c.id===m.cell)||selected.cells[0];
      const i=Math.max(0,Math.min(current.n-1,Math.floor(Number(m.index)||0)));
      send('loaded',{group,cell:current.id,formula,stats:metrics.get(group),r:source(current,i)});
    }
    if(m.type==='rows'){
      const from=Math.max(0,Math.floor(m.from));
      const to=Math.min(current.n,from+Math.min(100,m.count));
      const rows=[];
      for(let i=from;i<to;i++)rows.push(source(current,i));
      send('rows',{rows});
    }
  }catch(e){send('error',{text:String(e?.message||e).slice(-640)})}
}
let queue=Promise.resolve();
onmessage=e=>{queue=queue.then(()=>run(e))};
