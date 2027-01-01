// Exercise the same Runner, task, source stops and bookmark decisions as the gallery.
import {launch,worker} from './browser.mjs';
import {slot} from '../../docs/lab/pochen-jepa/trials.js';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';

const [root,destination,...keys]=process.argv.slice(2);
const base=new URL('lab/',root).href;
async function exercise({base,key,options}){
  const [{Runner},{load},{sites},{default:init},response]=await Promise.all([
    import(base+'runner.js'),import(base+'pochen-jepa/index.js'),import(base+'pochen-jepa/probes.js'),
    import(base+'vendor/mj42/init.js'),fetch(base+'vendor/mj42/mujoco.bin')]);
  const wasmBinary=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),task=await load({mj,options});
  const runner=new Runner(task),d=task.data;
  function check(test,msg){
    if(!test)throw Error(key+' · '+msg+' · event '+JSON.stringify(runner.event));
  }
  try{
    check(task.result()===null&&task.raw.length>38000&&d.time===0,'fresh');
    // Two identical starts, pausing in the middle of a hold, a camera request,
    // the first colour scan and a chain of inverse kinematics.
    const stops=[];
    let pending=null;
    for(let pass=0;pass<2;pass++){
      for(let i=0;i<525;i++){
        const t=d.time;
        runner.step();
        const {line,value}=runner.event,p=task.detail().pochen;
        const row=JSON.stringify([line,value,p.kind,p.line,p.stack,p.frames,p.fingers,d.time]);
        if(!pass)stops.push(row);
        else check(stops[i]===row,'reset produced another branch');
        check(p.measured.length===16&&p.measured.every((v,i)=>v===d.qpos[i]),'published joint position');
        check(p.targets.length===14,'command width');
        if(p.kind==='action')pending=p.targets;
        else check(p.targets.every((v,i)=>v===d.ctrl[i]),'writable control');
        if(p.kind==='ctrl'){
          check(pending?.every((v,i)=>v===d.ctrl[i]),'Rust packet not applied');
          pending=null;
        }
        check((p.kind==='step')===(d.time!==t),'integration at wrong line');
        check((p.kind==='see')===!!p.pixels,'exposure at wrong line');
        if(p.kind==='see')check(p.pixels.length===230400,'bad RGB image');
        if(['request','probe','action'].includes(p.kind)){
          check(p.line===line+1&&sites.includes(p.line),'source correspondence');
          check(p.stack.length>0&&p.stack[0]===353,'controller stack');
        }
        check(task.result()===null&&!p.verdict,'early verdict');
      }
      runner.reset();
      check(!task.sampleIndex()&&!d.time&&!task.detail().pochen.image,'stale observation');
    }
    const paths=new Set(),hit=new Map(),raw=task.raw.split('\n');
    let i=0,samples=0,commands=0,integrations=0,writes=0,masks=0,maxDepth=0;
    const episodes=[];
    let bookmark=null,entry=null,total=0;
    const changes=[];
    while(!runner.done){
      const t=d.time,b=task.sampleIndex();
      runner.step();
      if(runner.done)break;
      const e=runner.event,n=e.line+1;
      check(++i<650000,'unbounded execution');
      check(!!task.lines[e.line],'unmapped line');
      if(task.indices.see===e.line){
        const p=task.detail().pochen;
        check(task.sampleIndex()===b+1&&p.at===integrations&&p.which>=0&&p.which<3,'mistimed exposure');
        check(p.pixels.length===230400,'missing observation');
        samples++;
      }else check(b===task.sampleIndex(),'new exposure without a request');
      if(task.indices.step===e.line)integrations++;
      if(task.indices.ctrl===e.line)writes++;
      if(n===257||n===264)commands++;
      if(n===554){
        const p=task.detail().pochen;
        check(p.mask?.delta&&p.mask.mask.filter(v=>v===7).length===p.mask.count,'change overlay');
        changes.push(p.mask.count);
      }
      if(n===133){
        const p=task.detail().pochen;
        check(p.mask?.mask?.length===76800,'mask');
        check(p.mask.mask.reduce((a,v)=>a+Number(!!v),0)===p.mask.count,'mask count');
        check(Number.isInteger(p.calls[99])&&p.calls[99]>=total,'helper counts');
        total=p.calls[99];
        masks++;
      }
      if(e.line<raw.length){
        check(task.lines[e.line]===raw[e.line].trim()&&sites.includes(n),'not the source statement');
        hit.set(n,(hit.get(n)||0)+1);
      }
      if(integrations===40&&!entry&&e.line===task.indices.see)entry={camera:task.detail().pochen.which,n};
      check((t!==d.time)===(e.line===task.indices.step),'simulation clock');
      if(e.line!==task.indices.score&&e.line!==task.indices.timeout)
        check(!task.result(),'premature score');
      for(const c of runner.log.calls??[])paths.add(c.path);
      const owner=runner.ops.at(-1)?.owner??'';
      maxDepth=Math.max(maxDepth,owner.split(' › ').length);
      if(!bookmark&&task.checkpoint()){
        const p=task.detail().pochen;
        bookmark={step:integrations,kind:p.kind,line:p.line};
        if(n===554){
          bookmark.pixels=changes.at(-1);
          check(bookmark.pixels>140||changes.length===2,'image-change bookmark');
        }
      }
      if([363,379,384,387,554,559,604,630,697].includes(n))episodes.push([integrations,n,e.value]);
    }
    const result=task.result(),detail=task.detail().pochen;
    check(commands===integrations&&writes===integrations,'action counts');
    check(result.steps===commands&&result.frames.reduce((a,b)=>a+b,0)===samples,'final counters');
    check(hit.get(273)===samples&&entry?.camera===0,'camera request counts');
    check([...paths].some(p=>p.includes('run ›')&&p.includes('move_to')),'nested calls');
    check([...paths].some(p=>p.includes('scan_region › project_to_plane')),'projection calls');
    check(detail.calls[99]>0&&masks>0,'pixel processing');
    check(episodes[0]&&bookmark,'missed milestone');
    check(changes.filter(v=>v>140).length===detail.changed,'wait branch');
    postMessage({case:key,task:options.task,steps:commands,frames:samples,
      success:result.success,stops:i,sourceLines:hit.size,paths:paths.size,
      maxDepth,bookmark,masks,projections:detail.calls[99],classifications:detail.calls[143],
      changePixels:changes,changeWaits:detail.changed,shifts:detail.shifts,entry:episodes[0][1],issue:result.success?'':detail.status[1]});
  }finally{task.dispose()}
}

const {browser,page}=await launch(root),rows=[];
try{
  await page.goto(base+'pochen-jepa/files.json');
  await page.exposeFunction('reportRow',row=>{rows.push(row);console.log(row.case,row.success,row.steps,row.stops)});
  for(const key of keys){
    const choice=slot(key);assert(choice);
    await worker(page,exercise,{base,key,options:{...choice,layout:key}});
  }
  assert.equal(rows.length,keys.length);
  writeFileSync(destination,JSON.stringify(rows,null,2)+'\n');
}finally{await browser.close()}
