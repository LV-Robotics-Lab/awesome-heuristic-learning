// Compare every local score and every native trial via the real browser engine.
// Usage: node tools/inkmatch/browser.mjs /tmp/ink-check > /tmp/ink.ndjson
import {launch,worker} from './server.mjs';
const [work,...splits]=process.argv.slice(2);
if(!work)throw Error('Pass the private work directory from reference.py');

async function examine(base,splits,limit,plain,arm){
  const {open}=await import(base+'/lab/inkmatch/engine.js');
  const {backend}=await import(base+'/lab/inkmatch/backend.js');
  const {py,info,solver,keys,ensure,powers}=await open(new AbortController().signal);
  async function get(file){
    const r=await fetch(base+'/test/'+file);
    if(!r.ok)throw Error(file+' '+r.status);
    return r;
  }
  globalThis.ink_plain=(await backend(py,await (await get('plain.wasm')).arrayBuffer())).run;
  py.runPython(await (await get('audit.py')).text(),{filename:'audit.py'});
  const audit=py.globals.get('audit');
  const out=[];
  await powers(arm);
  solver.enable(false);
  for(const suite of splits){
    const name=await ensure(suite);
    const n=Math.min(keys[suite].length,limit||Infinity);
    const at=performance.now();
    for(let i=0;i<n;i++){
      const b=new Uint8Array(await (await get(suite+'-'+i+'.npz')).arrayBuffer());
      const outcome=JSON.parse(audit(name,JSON.stringify(keys[suite][i]),b,plain));
      out.push({suite,episode:i+1,...outcome});
      if((i+1)%10===0||i===0||i+1===n)postMessage({progress:[suite,i+1,n,Math.round((performance.now()-at)/100)/10+'s'].join(' ')});
    }
  }
  return {versions:info.versions,out};
}

await launch(work,async(page,base,browser)=>{
  page.on('console',m=>{if(m.type()==='log')console.error(m.text())});
  await page.goto(base+'/empty');
  const groups=splits.length?splits:['fresh','official','expanded'];
  // The separate offline report reads the answer key after inference.
  for(const suite of groups){
    const arm=process.env.INK_ARM==='1';
    const {versions,out}=await worker(page,base,examine,[suite],
      Number(process.env.INK_LIMIT||0),!process.env.INK_QUICK,arm);
    for(const record of out)console.log(JSON.stringify({browser,...versions,...record,...(arm?{powers:'arm64'}:{})}));
  }
});
