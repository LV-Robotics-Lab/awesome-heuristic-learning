import {load} from './runtime.js';

let app,begin,advance,id=0,seen=0;
const send=(kind,body,transfer=[])=>postMessage({id,kind,...body},transfer);
function sendFrame(raw){
  const data=JSON.parse(raw),pose=app.live.pose(),capture=app.live.frame();
  let image=null;
  if(capture&&seen!==capture.seq){
    seen=capture.seq;
    image={seq:seen,pixels:capture.pixels.slice()};
  }
  send('frame',{data,pose,image},[pose.xyz.buffer,pose.mat.buffer,pose.q.buffer,pose.cmd.buffer,
      ...image?[image.pixels.buffer]:[]]);
}
async function handle(m){
  if(m.type==='load'){
    id=m.id;
    app=await load((phase,count)=>send('progress',{phase,count}));
    begin=app.py.globals.get('begin');advance=app.py.globals.get('advance');
  }
  if(m.type==='validate'&&m.id===id){
    const check=app.py.globals.get('check_layout');
    try{send('placement',{error:check(m.layout),layout:m.layout})}finally{check.destroy()}
    return;
  }
  if(m.type==='load'||m.type==='reset'){
    id=m.id;seen=0;
    const frame=begin(m.seed,m.mode,false,m.layout||"");
    if(m.type==='load'){
      const model=app.live.describe(),info={...app.info,sources:app.sourceText};
      send('ready',{model,info},Object.values(model).filter(ArrayBuffer.isView).map(x=>x.buffer));
    }
    sendFrame(frame);
  }else if(m.id===id&&m.type==='next'){
    sendFrame(advance(m.action,Math.min(1200,Math.max(1,m.stride|0))));
  }
}
let queue=Promise.resolve();
onmessage=({data})=>{
  queue=queue.then(()=>handle(data)).catch(e=>send('error',{why:String(e.message||e).slice(-2000)}));
};
