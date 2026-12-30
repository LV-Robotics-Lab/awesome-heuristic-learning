// HP_BROWSER=chrome LETTER_TRACES=../letter-browser node tools/letters/browser.mjs http://127.0.0.1:8080/
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {modes,layouts} from '../../docs/lab/letters/trials.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const [url='http://127.0.0.1:8080/',selection='3640001,3640007',filter='all',program='lines']=process.argv.slice(2);
const directory=process.env.LETTER_TRACES;
if(directory)mkdirSync(directory,{recursive:true});
const base=new URL('lab/',url).href;
const jobs=(selection==='all'?layouts:selection.split(',').map(Number)).flatMap(layout=>
  (filter==='all'?modes:filter.split(',')).map(task=>({layout,task,revision:program})));
const channel=process.env.HP_BROWSER||'chrome';
const browser=await chromium.launch({channel,args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});

async function test({base,jobs,save}){
  const [{Runner},{load}]=await Promise.all([import(base+'runner.js'),import(base+'letters/index.js')]);
  const task=await load({options:jobs[0]}),runner=new Runner(task),{indices,data}=task;
  const assert=(x,msg)=>{if(!x)throw Error(msg)};
  const complete=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const imageSize=224*224*3;
  function short(){
    const seq=[];
    for(let k=0;k<123;k++){
      runner.step();
      const a=task.audit();
      seq.push([runner.event.line,runner.event.value,a.stage,a.steps,[...data.qpos]]);
    }
    return seq;
  }
  const first=short();runner.reset(jobs[0]);
  assert(complete(first,short()),'Different first 123 operations after reset');
  for(const job of jobs){
    runner.reset(job);
    assert(Math.abs(data.time-.09)<1e-10&&task.audit().steps===36&&!task.result()&&!task.detail().letters.pixels,'Reset');
    let operations=0,commands=0,images=0,ret=0,updates=0,issued=0,num=0;
    const counts={},paths={},branch=new Set();
    const head=new Uint8Array(imageSize*50);
    const values=new Float32Array(50*14+800*(14+2+8+44));
    let prev,actions,expect;
    const branches={39:[40,41],47:[48,51],49:[50,51],51:[52,53],54:[55,56],59:[60,61]};
    function put(a){values.set(a,num);num+=a.length}
    while(!runner.done){
      const before=data.time;
      runner.step();
      if(runner.done)break;
      const a=task.audit(),s=task.detail().letters,stage=s.stage;
      assert(a.line===runner.event.line&&a.line===indices[stage]&&a.stage===stage,'Display detached from trace');
      if(expect!==undefined)assert(stage===expect,'Inactive Python branch displayed');
      expect=undefined;
      assert((stage==='step')===(data.time!==before),'Physics on wrong operation');
      assert((stage==='score')===!!task.result(),'Early result');
      assert((stage==='image')===!!s.pixels,'Unexpected camera frame');
      assert(a.steps===36+24*s.cycles&&Math.abs(data.time-(.09+.06*s.cycles))<1e-8,'Physics clock');
      counts[stage]=(counts[stage]||0)+1;
      for(const {path,n} of runner.log.calls||[])paths[path]=(paths[path]||0)+n;
      if(stage==='image'){
        assert(commands===16*images&&s.captured===commands&&s.pixels.length===imageSize,'Sensor timing');
        if(images)assert(complete(s.previous,prev),'Last sent command changed');
        head.set(s.pixels,imageSize*images);put(s.previous);images++;
      }else if(typeof stage==='number'){
        assert(a.focus.line>0&&s.visits.length>0,'No Python visit');
        const raw=task.raw.split('\n')[s.focus.line-1],span=s.focus.span;
        assert(raw.slice(...span).trim()&&span[1]<=raw.length,'Wrong compact range');
        if(stage in branches){
          const predicate=runner.event.value.split(' · ').at(-1);
          assert(['True','False'].includes(predicate),'Missing evaluated condition');
          branch.add(stage+'-'+predicate);
          expect=branches[stage][predicate==='True'?0:1];
        }
        if(stage===75){
          actions=a.plan;ret++;
          assert(actions.length===16&&actions.every(x=>x.length===14&&x.every(Number.isFinite)),'Chunk shape');
          assert(s.moves.every(x=>x&&x[0]>=0&&x[0]<4&&x[1]>=-1&&x[1]<=6),'Missing branch data');
          assert(s.seen.every(x=>x?.length===4&&x.every(Number.isFinite)),'Missing color estimates');
        }
      }else if(stage==='send'){
        assert(issued===commands&&complete(a.sent,actions[commands%16]),'Wrong command');
        issued++;
      }else if(stage==='step'){
        commands++;
        assert(commands===issued&&commands===a.cycles,'Step count');
        if(!a.lock[1])assert(a.applied[1]===a.sent[13],'Unexpected gripper override');
        put(a.sent);put(a.applied);put(a.touch.flat());put(data.qpos);
      }else if(stage==='last'){
        prev=actions[15];
        assert(complete(prev,a.previous)&&commands===16*images,'Feedback clock');
        updates++;
      }
      if(++operations>10000)throw Error('Runaway');
    }
    const result=task.result(),a=task.audit();
    assert(num===values.length&&commands===800&&images===50&&ret===50&&updates===50,'Trial lengths');
    assert(counts.score===1&&result.steps===800&&a.steps===19236&&a.samples>0,'Verdict');
    if(job.revision==='lines'){
      for(const k of [39,47,49,51,54,59])assert(counts[k]>0,'Skipped condition '+k);
      assert(counts[61]+(counts[60]||0)===100,'Wrong number of arm updates');
    }
    const names=Object.keys(paths);
    for(const f of ['Policy.__call__ › E › np.exp','Policy.__call__ › np.clip',
      'Record.step › Record.before','Record.step › Piper.step_joint › mj_step',
      'Record.step › contacts','summarize › score › evidence › table'])
      assert(names.some(k=>k.endsWith(f)),'Missing call '+f+' '+names.slice(-30));
    const row={...job,operations,images,commands,steps:a.steps,samples:a.samples,
      paths:names.length,conditions:[...branch].sort(),counts,result};
    if(save){
      const stream=new Blob([head,values]).stream().pipeThrough(new CompressionStream('gzip'));
      row.binary=await new Response(stream).arrayBuffer();
    }
    postMessage({row});
    await new Promise(resolve=>{self.onmessage=resolve});
  }
  task.dispose();
}

try{
  const page=await browser.newPage();
  await page.goto(base+'letters/files.json');
  await page.exposeFunction('emit',row=>{
    const {binary,layout,task,revision}=row;
    if(directory)writeFileSync(join(directory,task+'-'+layout+'-'+revision+'.gz'),Buffer.from(binary,'base64'));
    delete row.binary;
    console.log(JSON.stringify(row));
  });
  const src='('+test.toString()+')('+JSON.stringify({base,jobs,save:!!directory})+').then(()=>postMessage({done:true}),e=>postMessage({error:e.message,stack:e.stack}))';
  await page.evaluate(script=>new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
    const worker=new Worker(url,{type:'module'});
    worker.onerror=e=>reject(Error(e.message));
    worker.onmessage=async({data})=>{
      if(data.error)return reject(Error(data.error+'\n'+data.stack));
      if(data.done){worker.terminate();URL.revokeObjectURL(url);return resolve()}
      const {row}=data;
      if(row.binary){
        let text='';
        const bytes=new Uint8Array(row.binary);
        for(let i=0;i<bytes.length;i+=24576)text+=String.fromCharCode(...bytes.subarray(i,i+24576));
        row.binary=btoa(text);
      }
      try{await window.emit(row);worker.postMessage('next')}
      catch(e){reject(e)}
    };
  }),src);
}finally{await browser.close()}
