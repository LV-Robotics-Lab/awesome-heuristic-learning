// The test transport is strictly loopback. It buffers only the in-flight job,
// never writes a trajectory, and never sends samples to the gallery server.
import {strict as assert} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {createRequire,stripTypeScriptTypes} from 'node:module';
import {extname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {engineSHA} from './reference.mjs';

const mime={'.js':'text/javascript','.ts':'text/javascript','.json':'application/json','.xml':'application/xml',
  '.txt':'text/plain','.bin':'application/octet-stream','.glb':'model/gltf-binary'};
const root=process.env.G1FLIP_ROOT||fileURLToPath(new URL('../../',import.meta.url));
const script=readFileSync(new URL('./test-worker.mjs',import.meta.url));
const allow=new Set(['127.0.0.1','localhost','[::1]']);
function localSource(source,path){
  const key=path.slice('/media/sources/g1flip/'.length);
  if(key==='glb.bin')return join(source,'src/assets/unitree-g1.glb');
  if(key==='xml.txt')return join(source,'src/sim/g1.xml');
  if(!/^(?:multiple-)?[a-z]+\.txt$/.test(key))throw Error('Unexpected G1 module');
  return join(source,'src/sim',key.slice(0,-4).replace(/^multiple-/,'multiple/')+'.ts');
}
function stageEndpoint(){
  if(!process.env.G1FLIP_SITE)return null;
  const url=new URL(process.env.G1FLIP_SITE);
  if(url.protocol!=='http:'||!allow.has(url.hostname)||url.username||url.password)
    throw Error('G1FLIP_SITE must be a local HTTP server');
  url.pathname=url.pathname.replace(/\/?(index\.html)?$/,'/');
  url.search=url.hash='';
  return url;
}

export async function browser(source,mode='gallery'){
  const probe=mode==='probe'||mode==='pair';
  const stage=stageEndpoint();
  let pending,chrome,server;
  const serve=async(req,res)=>{
    const path=new URL(req.url,'http://127.0.0.1/').pathname;
    const send=(body,type='text/plain',status=200)=>{
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store'});
      res.end(body);
    };
    if(req.method==='POST'){
      if(!pending||pending.frames||path!=='/capture/'+pending.token)return send('Invalid job','text/plain',409);
      const job=pending;
      if(Number(req.headers['content-length'])!==job.bytes)return send('Wrong motion length','text/plain',400);
      const bytes=new Uint8Array(job.bytes);
      let count=0;
      for await(const chunk of req){bytes.set(chunk,count);count+=chunk.length}
      if(count!==bytes.length)return send('Short motion','text/plain',400);
      job.frames=new Float32Array(bytes.buffer);
      return send('ok');
    }
    if(req.method!=='GET')return send('Invalid request','text/plain',405);
    if(path==='/')return send('<!doctype html><link rel="icon" href="data:,"><title>G1 motion check</title>','text/html');
    if(path==='/worker.mjs')return send(script,'text/javascript');
    if(probe&&/^\/source\/src\/sim\/(?:multiple\/)?[\w-]+\.(?:ts|xml)$/.test(path)){
      const input=readFileSync(join(source,path.slice('/source/'.length)),'utf8');
      const body=path.endsWith('.ts')?stripTypeScriptTypes(input):input;
      return send(body,mime[extname(path)]);
    }
    if(!/^\/(?:lab\/|media\/sources\/g1flip\/)[\w.-]+(?:\/[\w.-]+)*$/.test(path)||path.includes('..'))
      return send('Unexpected path','text/plain',404);
    const type=mime[extname(path)]||'application/octet-stream';
    if(stage){
      const upstream=new URL(req.url.slice(1),stage);
      assert.equal(upstream.origin,stage.origin);
      const r=await fetch(upstream,{redirect:'error'});
      return send(new Uint8Array(await r.arrayBuffer()),type,r.status);
    }
    // Without a preview endpoint, serve the pinned checkout directly on
    // loopback. No source mirror needs to be written into the gallery.
    if(path.startsWith('/media/sources/g1flip/'))return send(readFileSync(localSource(source,path)),type);
    return send(readFileSync(join(root,'docs',path)),type);
  };
  server=createServer((req,res)=>serve(req,res).catch(e=>{
    res.writeHead(e.code==='ENOENT'?404:500);
    res.end(e.message);
  }));
  const close=async()=>{
    await chrome?.close();
    await new Promise(done=>server.close(done));
  };
  try{
    await new Promise((ok,no)=>server.once('error',no).listen(0,'127.0.0.1',ok));
    const {chromium}=createRequire(import.meta.url)('playwright');
    chrome=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
      args:['--renderer-process-limit=1','--disable-background-networking','--num-raster-threads=1']});
    const page=await chrome.newPage();
    await page.goto('http://127.0.0.1:'+server.address().port+'/');
    await page.evaluate(mode=>{
      const worker=new Worker('/worker.mjs?mode='+mode,{type:'module'});
      window.test=(options,token)=>new Promise((ok,no)=>{
        const alarm=setTimeout(()=>no(Error('Worker timeout')),120000);
        worker.onerror=e=>{clearTimeout(alarm);no(Error(e.message+' '+e.filename+':'+e.lineno))};
        worker.onmessage=({data})=>{
          clearTimeout(alarm);
          if(data.error)no(Error(data.error));else ok(data);
        };
        worker.postMessage({options,token});
      });
    },mode);
    const run=async(job,stride)=>{
      assert.equal(pending,undefined);
      const token=randomUUID();
      pending={token,bytes:(Number(job.expected.durationMs)+1)*stride*Float32Array.BYTES_PER_ELEMENT};
      try{
        const result=await page.evaluate(([options,id])=>window.test(options,id),[job.options,token]);
        assert.equal(result.wasmSHA256,engineSHA,'Browser loaded a different MuJoCo build');
        assert.ok(pending.frames);
        return {motion:{...result.metadata,frames:pending.frames},trace:result.trace};
      }finally{pending=undefined}
    };
    return {run,close,version:chrome.version()};
  }catch(e){await close();throw e}
}
