/** Verify live pause/resume, exact inputs, captured score arithmetic and fallback. */
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const args=process.argv.slice(2),root=args[args.indexOf('--idx')+1];
assert.ok(args.includes('--idx')&&root,'Pass --idx /directory/containing/official/idx/files');
const source=new URL('../../docs/lab/ftlc/',import.meta.url);
const raw=readFileSync(join(root,'t10k-images-idx3-ubyte.gz'));
assert.equal(createHash('sha256').update(raw).digest('hex'),'8d422c7b0a1c1c79245a5bcf07fe86e33eeafee792b84584aec276f5a2dbc4e6');
const images=gunzipSync(raw).subarray(16);
const mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||(existsSync(mac)?mac:undefined),
  args:['--disable-default-apps','--disable-sync','--disable-extensions','--disable-background-networking',
    '--disable-component-update','--disable-gpu','--renderer-process-limit=1']});
const result={chrome:browser.version(),ids:[0,18,149,211,9999],variants:[],closed:false};
try{
  const page=await browser.newPage();
  const host='http://127.0.0.1:4311/';
  await page.route(/^http:\/\/127\.0\.0\.1:4311\//,route=>{
    const path=new URL(route.request().url()).pathname.slice(1);
    if(!path)return route.fulfill({body:'<!doctype html><title>FTLC live stops</title>',contentType:'text/html'});
    if(path==='pixels')return route.fulfill({body:images,contentType:'application/octet-stream'});
    if(['source.js','pixels.js','probe.js'].includes(path))return route.fulfill({body:readFileSync(new URL(path,source)),contentType:'text/javascript'});
    return route.abort();
  });
  await page.goto(host);
  for(const id of ['stroke','jointspin']){
    const row=await page.evaluate(async ({id,ids})=>{
      const {obtain}=await import('./source.js');
      const {build,canSuspend,run}=await import('./probe.js');
      const {rotate}=await import('./pixels.js');
      const check=(ok,msg)=>{if(!ok)throw Error(msg)};
      check(canSuspend,'Requires JSPI for this acceptance test');
      const pair=await obtain(id),program=await build(pair);
      const bad={...pair,wasm:pair.wasm.slice()};bad.wasm[90]^=1;
      check(await build(bad).then(()=>false,()=>true),'Bad digest accepted');
      const {instance}=await WebAssembly.instantiate(pair.wasm);
      const m=instance.exports;m._initialize();
      const spin=id==='jointspin',W=spin?32:28,round=spin?(x=>x):Math.fround;
      const input=new (spin?Int32Array:Uint8Array)(m.memory.buffer,m.pixels.value,784);
      const set=new Uint8Array(await(await fetch('./pixels')).arrayBuffer());
      const out={id,originals:[],views:0,liveStops:0,reviewStops:0,bins:0,bytes:0,
        scoreChecks:0,returns:0,cancellations:0,paths:{},extraPredictions:[]};
      const examples=ids.map(k=>set.slice(784*k,784*(k+1)));
      examples.push(new Uint8Array(784),new Uint8Array(784).fill(255));
      for(const index of [0,3])for(const pivot of [13.5,14])for(const a of [90,180,270]){
        examples.push(rotate(examples[index],a,pivot).pixels);
      }
      for(const [index,img]of examples.entries()){
        input.set(img);
        const label=m.f(m.pixels.value);
        if(index<ids.length)out.originals.push(label);
        else out.extraPredictions.push(label);
        const buffered=run(program,img,false);
        const iter=run(program,img,true);
        let count=0,plane,bins,previous,past,visits=0,live=0;
        const expected=spin?648:157;
        for(;;){
          const a=await iter.next(),b=await buffered.next();
          check(a.done===b.done,'Inconsistent iterator');
          if(a.done)break;
          const e=a.value;
          check(JSON.stringify(e)===JSON.stringify(b.value),'Fallback differs from live step');
          if(!count&&!index)await new Promise(r=>setTimeout(r,35));
          count++;
          if(!e.last){out.liveStops++;out.reviewStops++}
          const paths={};
          for(const c of e.calls){
            paths[c.path]=c.n;
            out.paths[c.path]=(out.paths[c.path]||0)+c.n;
          }
          if(e.pos===1){
            out.views++;previous=Array(10).fill(0);past=0;bins=null;
            check(e.view===visits++,'Wrong view');
            const pad=new Uint8Array(W**2),src=e.view?plane:img;
            src.forEach((a,i)=>{
              if(e.view)pad[(i%W)*W+W-1-Math.floor(i/W)]=a;
              else pad[spin?66+i+4*Math.floor(i/28):i]=a;
            });
            plane=e.plane;
            check(pad.every((x,j)=>x===plane[j]),'Input orientation');
          }else if(e.pos===2){
            let m=spin?1e-9:1,X=0,Y=0,XY=0,YY=1;
            for(let i=W**2-1;i>=0;i--){
              const x=i%W,y=i/W|0,t=plane[i];
              m=round(m+t);X=round(X+x*t);Y=round(Y+y*t);XY=round(XY+x*y*t);YY=round(YY+y*y*t);
            }
            const skew=round(.75*round(round(m*XY)-round(X*Y))/round(round(m*YY)-round(Y*Y)));
            check(e.mass===m&&e.cx===round(X/m)&&e.cy===round(Y/m)&&e.skew===skew,'Wrong moments');
          }else if(e.pos===3){
            const n=e.from-e.to+1;
            check(paths['f › hypot']===n&&paths['f › sin']===128*n&&paths['f › cos']===128*n&&
              paths['f › fmax']===384*n,'Unexpected row call counts '+JSON.stringify(paths));
            check(e.bins.every((x,k)=>x>=(bins?.[k]||0)),'Decreasing feature');
            bins=e.bins;out.bins+=128;
          }else if(e.pos===4){
            check(paths['f › pow']===1,'Wasm power call');
            check(Math.abs(e.power-bins[e.ix]**.4)<1e-9,'Power readout');
            check(past===e.offset,'Different byte cursor');past+=e.bytes.length;out.bytes+=e.bytes.length;
            let state=0;
            for(const b of e.bytes)state=(Math.imul(state,spin?97:256)+b)>>>0;
            const gain=e.bytes.at(spin?-2:-3)-31;
            e.scores.forEach((x,d)=>{
              state=Math.imul(state,1664525);
              const y=round(previous[d]+e.power*state*gain);
              check(y===x&&x-previous[d]===e.delta[d],'Packed contribution '+d+' at '+e.ix);
              out.scoreChecks++;
            });
            previous=e.scores;
          }else if(e.pos===5){
            check(past===(spin?278:384),'Packed size');
            if(!live||Math.max(...previous)>live)live=Math.max(...previous);
            check(e.best.value===live,'Best score');
          }else if(e.last){
            check(e.label===label&&count===expected+1,'Output '+count+' '+e.label+' '+label);
            out.returns++;
          }else check(false,'Unrecognized event');
        }
        if(index===0){
          for(const n of [1,2,4,46,expected]){
            const interrupted=run(program,img,true);
            for(let i=0;i<n;i++)check(!(await interrupted.next()).done,'Early finish');
            check((await interrupted.return()).done,'Cancel');out.cancellations++;
          }
        }
      }
      return out;
    },{id,ids:result.ids});
    assert.deepEqual(row.originals,id==='stroke'?[7,3,8,3,6]:[7,8,8,5,6]);
    result.variants.push(row);
    console.log(row.id,row.liveStops,row.reviewStops,row.scoreChecks,row.returns);
  }
}finally{await browser.close();result.closed=true}
if(args.includes('--save'))writeFileSync(new URL('probes.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
