// node browser.cjs http://127.0.0.1:4325/ /tmp/grid-results [--all]
// The cache stores test predictions in a private output directory so an interrupted check can resume.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{chromium}=require('playwright');
const [base,dir,flag]=process.argv.slice(2);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const file=name=>path.join(dir,name);
async function verify(url){
  const [{boot},{dataset}]=await Promise.all([import(url+'tiny-shift-mnist/runtime.js'),import(url+'mnist/test-set.js')]);
  const [{py},test]=await Promise.all([boot(),dataset(new AbortController().signal)]);
  py.FS.writeFile('images',test.images);
  py.runPython(`
import numpy as np
import observe
images=np.fromfile('images','u1').reshape(-1,28,28)
def batch(n,j,i):
    labels=np.empty(len(images),dtype='u1')
    for k,image in enumerate(images):
        labels[k]=observe.sample(n,image,j,i,False)
        if k % 251 == 0:
            traced=observe.sample(n,image,j,i)
            assert [e[0] for e in traced] == list(range(1,15))
            assert traced[-1][1]['label']==labels[k]
            assert np.argmax(traced[-2][1]['scores'])==labels[k]
    labels.tofile('labels')
`);
  onmessage=({data:{n,dy,dx}})=>{
    try{
      py.runPython('batch('+[n,dy,dx].join(',')+')');
      postMessage(py.FS.readFile('labels'));
    }catch(e){postMessage({error:String(e)})}
  };
  postMessage({ready:true,numpy:py.runPython('np.__version__'),python:py.runPython('import sys\nsys.version.split()[0]')});
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--disable-background-timer-throttling']});
  try{
    const page=await browser.newPage();
    await page.goto(new URL('lab/tiny-shift-mnist/runtime.js',base).href);
    const info=await page.evaluate(source=>{
      const js='('+source+')('+JSON.stringify(new URL('../',location.href).href)+').catch(e=>postMessage({error:String(e)}))';
      const w=new Worker(URL.createObjectURL(new Blob([js],{type:'text/javascript'})),{type:'module'});
      window.next=task=>new Promise((res,rej)=>{
        w.onerror=e=>rej(Error(e.message));w.onmessage=({data})=>{
          if(data.error)rej(Error(data.error));
          else if(data.ready)res(data);
          else res(Array.from(data));
        };
        if(task)w.postMessage(task);
      });
      return next();
    },verify.toString());
    const all=flag==='--all';
    const out={chrome:browser.version(),numpy:info.numpy,python:info.python,grid:all,results:{}};
    const code=path.join(__dirname,'../../docs/lab/tiny-shift-mnist');
    const prefix=hash(Buffer.concat(['observe.py','runtime.js',...['358','339','299','260'].map(n=>'phase'+n+'.py')].map(n=>fs.readFileSync(path.join(code,n))).concat(Buffer.from(JSON.stringify(out))))).slice(0,12);
    const order=[];
    for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++)if(all||(!dy&&!dx))order.push({dx,dy});
    let found=0;
    const first=Date.now(),byDistance=[...order].sort((a,b)=>Math.max(Math.abs(a.dx),Math.abs(a.dy))-Math.max(Math.abs(b.dx),Math.abs(b.dy)));
    for(const n of [358,339,299,260]){
      const pairs=new Map();
      for(const {dy,dx} of byDistance){
        const key='phase'+n+'.py_'+dy+'_'+dx+'.bin',dest=file('wasm-'+prefix+'-'+key),pinned=fs.readFileSync(file(key));
        let result;
        if(fs.existsSync(dest)&&fs.readFileSync(dest).equals(pinned))result=pinned;
        else{
          result=Buffer.from(await page.evaluate(t=>window.next(t),{n,dy,dx}));
          if(!result.equals(pinned)){
            const k=result.findIndex((v,i)=>v!==pinned[i]);
            throw Error(key+' #'+k+' native '+pinned[k]+' wasm '+result[k]);
          }
          fs.writeFileSync(dest,result);
        }
        pairs.set(dy+','+dx,result);
        console.log(++found, n,dy,dx,Date.now()-first,hash(result).slice(0,12));
      }
      const sum=hash(Buffer.concat(order.map(({dy,dx})=>pairs.get(dy+','+dx))));
      out.results[n]={count:pairs.size*10000,sha256:sum};
      const ref=JSON.parse(fs.readFileSync(file('native.json'),'utf8')).results['phase'+n+'.py'];
      assert.equal(sum,all?ref.gridSha256:ref.centerSha256);
    }
    fs.writeFileSync(file(all?'browser.json':'center.json'),JSON.stringify(out,null,2)+'\n');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
