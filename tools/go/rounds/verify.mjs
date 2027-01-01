// Run the same browser binaries as the site. Only exact files under the supplied
// checkout and transcribed native results are served, on an ephemeral loopback port.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {createReadStream,readFileSync,mkdirSync,existsSync,writeFileSync,renameSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';

const {chromium}=createRequire(import.meta.url)('playwright');
const work=resolve(process.argv[2]),sources=resolve(process.argv[3]);
const dir=fileURLToPath(new URL('../../../docs/lab/go63/',import.meta.url));
const root=join(dir,'rounds'),target=join(work,'browser');
mkdirSync(target,{recursive:true});
const db=JSON.parse(readFileSync(join(root,'catalog.json'),'utf8'));
const plain=process.argv.includes('--plain');
const filter=process.env.ONLY?.split(',')??[];
const documents=new Map(),groups=new Map();
function item(url,path){
  if(!existsSync(path))throw Error('Missing '+path);
  documents.set(url,path);
}
item('/engine.js',join(dir,'engine.js'));
for(const name of ['catalog.json','loader.js','history.js','vendor/xz.js'])item('/rounds/'+name,join(root,name));
for(const [v,series] of Object.entries(db.series)){
  for(const [n,r] of series.rounds.entries()){
    const id=i=>v.replace('.','')+'-'+String(i).padStart(3,'0');
    const k=id(n);
    if(filter.length?!filter.includes(k):n!==r.first)continue;
    if(process.argv.includes('--resume')&&existsSync(join(target,k+'.json'))){
      const past=JSON.parse(readFileSync(join(target,k+'.json'),'utf8'));
      if(past.wasm===series.modules[r.source].wasm&&(!plain||past.plain))continue;
    }
    const table=series.tables[r.weights];
    const path=table?v+'/'+table.path:'';
    if(path)item('/w/'+path,join(sources,path));
    const file=id(r.source)+'.bin';
    item('/rounds/wasm/'+file,join(root,'wasm',file));
    if(plain)item('/plain/'+file,join(work,'plain',file));
    const inputs=JSON.parse(readFileSync(join(work,'native',id(r.first)+'.json'),'utf8'));
    if(!groups.has(path))groups.set(path,[]);
    groups.get(path).push({k,v,n,inputs});
  }
}
const server=createServer((req,res)=>{
  const key=new URL(req.url,'http://localhost').pathname;
  if(key==='/'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<!doctype html><title>Go verification</title>')}
  if(!documents.has(key)){res.writeHead(404);return res.end()}
  res.writeHead(200,{'Content-Type':key.endsWith('.js')?'text/javascript':'application/octet-stream','Cache-Control':'no-store'});
  createReadStream(documents.get(key)).pipe(res);
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const url='http://127.0.0.1:'+server.address().port+'/';
const args={args:['--num-raster-threads=1','--renderer-process-limit=2']};
if(process.env.CHROME)args.executablePath=process.env.CHROME;else if(process.env.HP_BROWSER)args.channel=process.env.HP_BROWSER;
let browser;
try{
  browser=await chromium.launch(args);
  const p=await browser.newPage();
  let total=0;
  for(const group of groups.values()){
    await p.goto(url);
    for(const {k,v,n,inputs} of group){
      const result=await p.evaluate(async({v,n,inputs,plain})=>{
        const {openEngine,vertex,sha256}=await import('/engine.js');
        const {database,binary}=await import('/rounds/loader.js');
        const {describe,decode,rank,snapshot}=await import('/rounds/history.js');
        const db=await (window.db??=database());
        const d=describe(db,v,n);
        if(!window.policy&&d.table){
          const body=await (await fetch('/w/'+d.file)).arrayBuffer();
          window.policy=await decode(body,d);
        }
        let game=await openEngine(await binary(d),window.policy,d);
        const simulate=(engine,r)=>{
          const moves=db.opening.slice(0,r.ply);
          engine.reset(moves,db.seed);
          const result=engine.search();
          if(engine.state().ply!==moves.length)throw Error('Mutated board');
          return result;
        };
        const verify=(condition,message)=>{if(!condition)throw Error(d.game+' '+message)};
        const raw=[],scores=[];
        for(const test of inputs){
          const x=simulate(game,test),log=game.trace(),last=snapshot(log,log.rows-1);
          verify(last.stage===7&&rank(last.values)[0]===x.choice,'GTP choice');
          verify(last.values.every((a,i)=>a===x.counts[i]),'GTP root');
          verify(snapshot(log,0).stage===0&&snapshot(log,log.rows-2).stage===6,'call order');
          let previous=0;
          for(let a=1;a<log.rows-2;a++){
            const snap=snapshot(log,a);
            verify(Object.values(d.module.lines).includes(snap.line),'wrong line');
            verify(snap.iteration>=previous,'out of sequence');
            previous=snap.iteration;
          }
          if(v==='6.3')verify(x.fresh===previous,'loop count');
          const choice=vertex(x.choice);
          raw.push(x);
          scores.push({ply:test.ply,native:test.choice,browser:choice,nativeSim:test.sims,
            browserSim:x.fresh,events:log.rows,diff:x.counts.reduce((n,y,i)=>n+(test.counts[i]!==y),0),
            root:await sha256(x.counts),score:x.counts[x.choice]});
        }
        game=null;
        let uninstrumented='';
        if(plain){
          const response=await fetch('/plain/'+d.id+'.bin');
          const wasm=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
          uninstrumented=await sha256(wasm);
          const peer=await openEngine(wasm,window.policy,{...d,wasmHash:uninstrumented});
          inputs.forEach((test,j)=>{
            const other=simulate(peer,test);
            const x=raw[j];
            verify(x.choice===other.choice&&x.fresh===other.fresh&&x.counts.every((a,i)=>a===other.counts[i]),'probes changed search');
          });
        }
        return {wasm:d.wasmHash,plain:uninstrumented,scores};
      },{v,n,inputs,plain});
      assert.equal(result.scores.length,3);
      for(const [i,s] of result.scores.entries()){
        const bytes=Buffer.from(new Int32Array(inputs[i].counts).buffer);
        s.nativeRoot=createHash('sha256').update(bytes).digest('hex');
        assert.equal(s.nativeRoot===s.root,s.diff===0);
      }
      result.version=browser.version();
      const out=join(target,k+'.json');
      writeFileSync(out+'.tmp',JSON.stringify(result));renameSync(out+'.tmp',out);
      console.log(++total,k,result.scores.map(x=>x.browser+(x.browser===x.native?'':'/'+x.native)+'-'+x.diff).join(' '));
    }
  }
}finally{
  await browser?.close();
  server.close();
}
