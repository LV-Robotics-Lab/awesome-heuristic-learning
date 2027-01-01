// Diagnostic only. This deliberately holds each native pose fixed and
// compares RGB generation in isolation. No trial accepts stored poses.
import {launch,worker} from './browser.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

export async function witnesses(page,url,path){
  await page.route(url+'lab/r6-diagnostic/**',route=>{
    const parts=new URL(route.request().url()).pathname.split('/');
    const [id,file]=parts.slice(-2);
    assert.match(id,/^[1-7]-\d{1,3}$/);
    assert.match(file,/^((rgb|pose|control|start)\.bin|record\.json)$/);
    return route.fulfill({path:join(path,id,file)});
  });
}

async function inspect({base,keys}){
  const [{default:init},reply,{engine},{input,scene}]=await Promise.all([
    import(base+'vendor/mj42/init.js'),fetch(base+'vendor/mj42/mujoco.bin'),
    import(base+'hlr6/runtime.js'),import(base+'hlr6/trials.js')
  ]);
  const wasmBinary=await new Response(reply.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),run=await engine(mj);
  const size=384*384*3;
  const category=(k,r,g,b)=>{
    if(k===0)return Math.max(r,g,b)-Math.min(r,g,b)>22;
    if(k<3)return g>97;
    return g<[0,0,0,51,62,65][k];
  };
  try{
    for(const key of keys){
      const info=input(key),spec=scene(run,{...info,sight:'live',shifted:info.extra});
      const m=mj.MjModel.from_xml_string(spec.xml);
      try{
        const root=base+'r6-diagnostic/'+key+'/';
        const [trace,poses,rgb]=await Promise.all([
          fetch(root+'record.json').then(r=>r.json()).then(r=>r.trace),
          fetch(root+'pose.bin').then(r=>r.arrayBuffer()).then(b=>new Float64Array(b)),
          fetch(root+'rgb.bin').then(r=>r.arrayBuffer()).then(b=>new Uint8Array(b))
        ]);
        if(poses.length!==trace.length*12*m.ngeom||rgb.length!==trace.length*size)throw Error('Witness length');
        const see=run.camera.prepare(m);
        for(const [j,{view,tick}] of trace.entries()){
          const a=j*12*m.ngeom,b=a+3*m.ngeom;
          const native=rgb.subarray(j*size,j*size+size);
          const data={geom_xpos:poses.subarray(a,b),geom_xmat:poses.subarray(b,b+9*m.ngeom)};
          const actual=see(data,...run.views[view].map(x=>x*.001));
          let exact=0,sum=0,max=0,union=0,diff=0,foreground=0;
          for(let i=0;i<size;i+=3){
            const f=category(view,native[i],native[i+1],native[i+2]);
            const g=category(view,actual[i],actual[i+1],actual[i+2]);
            if(f)foreground++;
            if(f!==g)diff++;
            if(f||g)union++;
            for(let c=i;c<i+3;c++){
              const d=Math.abs(native[c]-actual[c]);
              exact+=d===0;
              sum+=d;
              max=Math.max(max,d);
            }
          }
          postMessage({case:key,tick,view,exact,sum,max,foreground,diff,union});
        }
      }finally{m.delete()}
    }
  }finally{run.dispose()}
}

async function main(){
  const [url,path,destination,...which]=process.argv.slice(2);
  const base=new URL('lab/',url).href;
  const selected=JSON.parse(readFileSync(new URL('sample.json',import.meta.url))).witness;
  const {browser,page}=await launch(url);
  const rows=[];
  try{
    await witnesses(page,url,path);
    await page.goto(base+'hlr6/manifest.js');
    await page.exposeFunction('reportRow',row=>rows.push(row));
    await worker(page,inspect,{base,keys:which.length?which:selected});
    for(let i=0;i<=5;i++){
      const sub=rows.filter(r=>r.view===i);
      if(!sub.length)continue;
      const sum=f=>sub.reduce((a,b)=>a+b[f],0);
      const channels=384*384*3*sub.length;
      console.log(i,sub.length,'MAE',sum('sum')/channels,'exact',sum('exact')/channels,
        'mask Δ',sum('diff'),'native pixels',sum('foreground'),'IoU',1-sum('diff')/sum('union'));
    }
    writeFileSync(destination,JSON.stringify(rows,null,2)+'\n');
  }finally{await browser.close()}
}
if(process.argv[1]?.endsWith('/optics.mjs'))await main();
