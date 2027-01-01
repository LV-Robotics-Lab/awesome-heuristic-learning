/** Run policy-only on the unmodified inputs generated in fixtures.py. */
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {launch} from './serve.mjs';
import assert from 'node:assert/strict';
const [folder,out]=process.argv.slice(2),rect=!!process.env.BI_RECT;
if(!folder)throw Error('Supply the scratch directory containing the fixed inputs.');
const items=readdirSync(folder).filter(x=>/^\d+-(v1|r1[23])\.json$/.test(x));
assert(items.length);
const script=readFileSync(resolve(import.meta.dirname,'fixtures.py'),'utf8');
await launch(async(page,origin,browser)=>{
  await page.goto(origin+'/empty');
  await page.evaluate(async({origin,source,rect})=>{
    async function diagnostic(origin,rect){
      const {runtime}=await import(origin+'/lab/jepa2265/source.js');
      const {programs,read}=await import(origin+'/lab/bimanual-hl/assets.js');
      const [py,files]=await Promise.all([runtime(['numpy','scipy','opencv-python','pillow']),
        programs(new AbortController().signal,rect)]);
      function put(filename,content){
        const name='/hinge/'+filename;
        py.FS.mkdirTree(name.slice(0,name.lastIndexOf('/')));
        py.FS.writeFile(name,content);
      }
      for(const [path,file] of Object.entries(files))put(path,file.text);
      if(rect){
        const {calipers}=await import(origin+'/lab/bimanual-hl/rect413.js');
        const bytes=await read('rect413.bin',{size:4573,sha:'f8fc8865e087ca4e93e71407fc9d004a4edd6d3ffa5fcd40e5676ad7692b8271'});
        py.registerJsModule('solver',{calipers:await calipers(bytes)});
      }
      let test;
      self.onmessage=({data})=>{
        try{
          if(data.source){
            put('fixtures.py',data.source);
            py.runPython("import sys,os,json;os.chdir('/hinge');sys.path.insert(0,'/hinge');"+(rect?"import rect413;":"")+"import fixtures");
            test=py.runPython("lambda s:json.dumps(fixtures.check(s),allow_nan=False)");
            postMessage({ok:true});
          }else postMessage({result:JSON.parse(test(data.payload))});
        }catch(e){postMessage({error:String(e.stack||e)})}
      };
    }
    const body='('+diagnostic.toString()+')('+JSON.stringify(origin)+','+String(rect)+').then(()=>postMessage({ready:true})).catch(e=>postMessage({error:String(e.stack||e)}));';
    const worker=new Worker(URL.createObjectURL(new Blob([body],{type:'text/javascript'})),{type:'module'});
    globalThis.send=x=>new Promise((accept,fail)=>{
      const stop=setTimeout(()=>fail(Error('Policy-only test timed out')),30000);
      worker.onmessage=({data})=>{clearTimeout(stop);data.error?fail(Error(data.error)):accept(data)};
      worker.onerror=e=>fail(Error(e.message));
      if(x)worker.postMessage(x);
    });
    await send(null);
    await send({source});
  },{origin,source:script,rect});
  const experiments=[];
  const traced=readFileSync(resolve(import.meta.dirname,rect?'traced-413.jsonl':'traced.jsonl'),'utf8').trim().split('\n').map(line=>JSON.parse(line));
  for(const name of items.sort()){
    const payload=readFileSync(resolve(folder,name),'utf8');
    const {result}=await page.evaluate(content=>send({payload:content}),payload);
    const {rows,...meta}=result;
    const same=rows.filter(x=>x.expected===x.actual).length;
    const summary={...meta,same,kind:rows.filter(x=>x.same_kind).length,phase:rows.filter(x=>x.same_phase).length,
      first:rows.find(x=>x.expected!==x.actual)?.index??null};
    const closed=traced.find(r=>r.index===meta.index&&r.version===meta.version);
    if(closed){
      const actions=closed.evidence.commands;
      assert(actions.every((a,i)=>a.i===i&&a.obs&&a.act));
      const first=(k,ref)=>rows.find((r,i)=>actions[i]&&actions[i][k]!==r[ref])?.index??null;
      summary.closed_loop={actions:actions.length,first_observation:first('obs','obs'),first_action:first('act','expected'),
        first_kind:first('kind','kind_ref'),first_phase:first('phase','phase_ref')};
    }
    console.log(JSON.stringify(summary));
    experiments.push({...summary,rows});
  }
  writeFileSync(out||resolve(import.meta.dirname,rect?'fixed-413.json':'fixed.json'),JSON.stringify({browser,rect,experiments},null,2)+'\n');
});
