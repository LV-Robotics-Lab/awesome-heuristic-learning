// Run the pinned policy against identical sensor bytes in the two interpreters.
// Test inputs and comparison targets never pass through the gallery player.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=process.argv[2],base=new URL(process.argv[3]);
if(!['localhost','127.0.0.1'].includes(base.hostname))throw Error('Supply a local preview URL.');
(async()=>{
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1']});
  try{
    const page=await browser.newPage();
    await page.goto(new URL('jiayi/',base).href,{waitUntil:'domcontentloaded'});
    const version=await page.evaluate(async([base,src])=>{
      const {sources}=await import(base+'lab/novakfoam/assets.js');
      const {runtime}=await import(base+'lab/jepa2265/source.js');
      const [files,py]=await Promise.all([sources(new AbortController().signal),runtime(['numpy','opencv-python'])]);
      for(const f of ['control.py','policy.py','calib_sim.json'])py.FS.writeFile(f,files[f].text);
      py.runPython(src,{globals:py.globals});
      const check=py.globals.get('compare'),read=py.globals.get('read_foam');
      window.setFrame=(key,b64)=>py.FS.writeFile(key,Uint8Array.from(atob(b64),c=>c.charCodeAt(0)));
      window.compare=data=>{
        try{return JSON.parse(check(data,read))}
        finally{for(const r of new Set(JSON.parse(data).timeline.map(v=>v.frame)))py.FS.unlink(r)}
      };
      return py.runPython('[sys.version.split()[0], np.__version__, cv2.__version__]').toJs();
    },[base.href,fs.readFileSync(path.join(__dirname,'paired.py'),'utf8').split("if __name__")[0]+
         '\ndef read_foam(name):\n    return Path(name).read_bytes()\n']);
    const runs=[];
    for(const seed of fs.readdirSync(root).filter(s=>/^\d{3}$/.test(s)).sort()){
      const dir=path.join(root,seed);
      const data=fs.readFileSync(path.join(dir,'inputs.json'),'utf8');
      const native=JSON.parse(fs.readFileSync(path.join(dir,'native.json')));
      for(const key of new Set(JSON.parse(data).timeline.map(r=>r.frame))){
        assert(/^[0-9a-f]{64}$/.test(key));
        await page.evaluate(([key,img])=>setFrame(key,img),[key,fs.readFileSync(path.join(dir,key+'.z'),'base64')]);
      }
      const {plans,waypoints,...r}=await page.evaluate(data=>compare(data),data);
      r.decisions=plans.length;
      r.paths=waypoints.flat().length;
      const q=waypoints.flat(2),target=native.waypoints.flat(2);
      r.max_rad=r.first===null&&target.length===q.length?Math.max(0,...q.map((v,i)=>Math.abs(v-target[i]))):null;
      fs.writeFileSync(path.join(dir,'browser.json'),JSON.stringify({plans,waypoints,...r}));
      runs.push(r);
      console.log(seed,r.identical,r.frames,r.matched,r.decisions,r.first,r.max_rad);
    }
    fs.writeFileSync(path.join(root,'paired.json'),JSON.stringify({version,runs},null,2)+'\n');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
