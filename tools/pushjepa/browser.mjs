// Run the same worker modules as the gallery in a fresh, anonymous Chrome.
// A second, separate check re-scores the native first image without advancing
// the simulation. Its outputs never enter the closed loop.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT||'playwright');
const [base,native,out,...cases]=process.argv.slice(2);
if(!base||!native||!out)throw Error('browser.mjs <site>/ <native-output> <browser-output> [42:main …]');
const jobs=cases.length?cases:['42:main','10000:main','10037:main','10037:direct','20000:main','20000:stress','30000:raw','30000:level'];
const library=new URL('lab/pushjepa/runtime.js',base).href;
fs.mkdirSync(out,{recursive:true});
const launch=await chromium.launch({headless:true,channel:'chrome',args:[
  '--disable-background-networking','--disable-sync','--disable-extensions','--no-default-browser-check',
  '--renderer-process-limit=1','--disable-gpu']});
try {
  const page=await launch.newPage();
  page.on('pageerror',e=>console.error(e.message));
  page.on('console',m=>{if(m.type()==='error')console.warn(m.text().slice(-500))});
  page.on('requestfailed',r=>console.warn(r.url().split('/').at(-1),r.failure()?.errorText));
  // Provide a minimal same-origin page. Do not intercept runtime fetches.
  await page.route(new URL('pushjepa-check.html',base).href,route=>route.fulfill({status:200,
    contentType:'text/html',body:'<!DOCTYPE html><title>pushJEPA checks</title>'}));
  await page.goto(new URL('pushjepa-check.html',base).href);
  await page.evaluate(async moduleURL=>{
    function job(){
      let app;
      onmessage=async ({data:m})=>{
        try{
          if(m.boot){
            const {load}=await import(m.boot);
            app=await load((phase,n)=>postMessage({progress:[phase,n]}));
            app.py.runPython(`
import platform, shapely, scipy
def native_first():
    z=np.fromfile('/first.f32',np.float32).reshape(768,1024)
    on=np.abs(z*1000-vision.DEPTH)<.8
    out=dict(mask=hashlib.sha256(np.packbits(on).tobytes()).hexdigest(), on=int(on.sum()))
    try:
        obs=vision.estimate(z)
    except ValueError as e:
        out['error']=str(e)
        return json.dumps(out)
    if session['stress']:
        obs+=np.random.default_rng(session['seed']+700000).normal(size=(4,3))*[.65,.65,np.deg2rad(.9)]
    out['observed']=obs.tolist()
    dx,da=letters.errors(obs)
    if max(dx.max(),da.max())>=3.5:
        mv=policy.Policy(session['mode']=='direct').decide(obs)
        if mv is not None:
            i,a,b=mv
            out['move']=[i,*a.tolist(),*b.tolist()]
            xyz,q,vel=arm.stroke(arm.SCAN,a,b,True)
            u=q+env.delay*vel
            out['control']=[len(u),u[0].tolist(),u[len(u)//2].tolist(),u[-1].tolist()]
    return json.dumps(out)

def depth_pair():
    native=np.fromfile('/first.f32',np.float32)
    browser=np.fromfile('/browser.f32',np.float32)
    a,b=[np.abs(z*1000-vision.DEPTH)<.8 for z in (native,browser)]
    diff=np.abs(native-browser)*1000
    return json.dumps(dict(pixels=int(diff.size),xor=int((a^b).sum()),
        iou=float((a&b).sum()/max(1,(a|b).sum())),mean_mm=float(diff.mean()),
        within_005mm=int((diff<.05).sum()), max_mm=float(diff.max())))
`);
            postMessage({ok:true});
          }else{
            const {py,live,info}=app;
            const start=py.globals.get('begin'),next=py.globals.get('advance');
            const called=new Set();
            let status=JSON.parse(start(m.seed,m.mode,true));
            const startTime=performance.now();
            let steps=0;
            while(!status.done){
              const a=status.stack.at(-1);
              called.add(a[0]+':'+a[2]);
              const stage=(steps++<m.detailed?'step':'end');
              status=JSON.parse(next(stage,1200));
              if(steps>20000)throw Error('No termination');
            }
            const record=JSON.parse(py.runPython('report()'));
            const version=py.runPython('json.dumps(dict(python=platform.python_version(),numpy=np.__version__,scipy=scipy.__version__,opencv=cv.__version__,shapely=shapely.__version__,mujoco=mj.__version__))');
            Object.assign(record,{mode:m.mode,commit:info.commit,runtime:{...JSON.parse(version),
              wasmFMA:live.describe().accelerated},trace:{serial:status.serial,steps,stops:[...called]},
              seconds_wall:(performance.now()-startTime)/1000});
            start.destroy();next.destroy();
            const depth=live.initial();
            if(m.native){
              const raw=await new Response(new Response(m.native).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
              py.FS.writeFile('/first.f32',new Uint8Array(raw));
              py.FS.writeFile('/browser.f32',new Uint8Array(depth.buffer));
              record.same_image=JSON.parse(py.runPython("native_first()"));
              record.depth_pair=JSON.parse(py.runPython("depth_pair()"));
              py.FS.unlink('/first.f32');py.FS.unlink('/browser.f32');
            }
            postMessage({record});
          }
        }catch(e){postMessage({error:String(e.stack||e)})}
      };
    }
    const url=URL.createObjectURL(new Blob(['('+job.toString()+')()'],{type:'text/javascript'}));
    const worker=new Worker(url,{type:'module'});
    globalThis.send=m=>new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('Runtime timeout')),420000);
      worker.onmessage=({data})=>{
        if(data.progress)return;
        clearTimeout(timeout);
        if(data.error)reject(Error(data.error));else resolve(data);
      };
      worker.onerror=e=>{clearTimeout(timeout);reject(Error(e.message))};
      worker.postMessage(m);
    });
    await globalThis.send({boot:moduleURL});
  },library);
  console.log('Chrome',launch.version());
  for(const key of jobs){
    const [seed,mode]=key.split(':'),stem=seed+'-'+mode;
    const dest=path.join(out,stem+'.json');
    if(process.env.RESUME&&fs.existsSync(dest))continue;
    const depth=path.join(native,stem+'.f32');
    const first=fs.existsSync(depth)?gzipSync(fs.readFileSync(depth)).toString('base64'):null;
    const {record}=await page.evaluate(m=>{
      if(m.native)m.native=Uint8Array.from(atob(m.native),v=>v.charCodeAt(0));
      return globalThis.send(m);
    },{seed:Number(seed),mode,native:first,detailed:Number(process.env.DETAIL||0)});
    record.runtime.chrome=launch.version();
    fs.writeFileSync(dest,JSON.stringify(record)+'\n');
    console.log(stem,record.reason,record.pushes,record.seconds,record.depth_pair?.xor,record.seconds_wall.toFixed(2));
  }
}finally{await launch.close()}
