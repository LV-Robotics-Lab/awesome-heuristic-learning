import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {start} from './chrome.mjs';

const [url,study,swap,out,...args]=process.argv.slice(2);
const quick=args.includes('--quick'),local=args.includes('--local');
const panels=quick?[['study',study,'results.csv']]:[['study',study,'results.csv'],['mass',swap,'mass-swap.csv']];
function reference(directory){
  const lines=readFileSync(join(directory,'native.csv'),'utf8').trim().split(/\r?\n/);
  const header=lines.shift().split(',');
  const entries=new Map();
  for(const line of lines){
    const cells=line.split(',');
    const key=cells.slice(0,4).join(',');
    assert(!entries.has(key));entries.set(key,Object.fromEntries(header.map((k,i)=>[k,cells[i]])));
  }
  assert.equal(entries.size,1024);return entries;
}
if(!quick)for(const seed of [7201,7202,7203,9300]){
  const name='starts-'+seed+'.json';
  assert.deepEqual(readFileSync(join(study,name)),readFileSync(join(swap,name)));
}
const expected={},dest={},dirs={};
for(const [panel,input] of panels){
  expected[panel]=reference(input);dest[panel]=[];dirs[panel]=input;
}
const seen=new Set(),stride=1901*30*4;
function check(panel){
  const {shift,mass,seed,method,scores,digests}=panel;
  const name=[mass,seed,method].join('-');
  const ref=readFileSync(join(dirs[shift],name+'.f32'));
  assert.equal(ref.length,stride*128);
  const f=new Float32Array(ref.buffer,ref.byteOffset,ref.length/4);
  for(let i=0;i<f.length;i++)if(f[i]===0)f[i]=0;
  for(let i=0;i<128;i++){
    const key=[mass,seed,i,method].join(','),row=expected[shift].get(key);
    assert(row&&!seen.has(key));seen.add(key);
    const digest=createHash('sha256').update(ref.subarray(i*stride,(i+1)*stride)).digest('hex');
    assert.equal(digests[i],digest,key+' trajectory');
    const values=['done','steps','reward','r200','r600','r1300'].map(k=>{
      assert.equal(Number(scores[i][k]),Number(row[k]),key+' '+k);return Number(scores[i][k]);
    });
    dest[shift].push([key,...values,digest].join(','));
  }
  console.log(shift,name,'128/128 trajectory and score matches, delivered',scores.filter(x=>x.done).length);
}
const browser=await start();
try{
  console.log('Chrome',browser.version());
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message));
  await page.route('**/tools/transport/blank.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(new URL('tools/transport/blank.html',url).href);
  await page.exposeFunction('record',check);
  for(const method of ['hold','vmas']){
    const report=await page.evaluate(params=>new Promise((resolve,reject)=>{
      const worker=new Worker('./probe.mjs',{type:'module'});
      let pending=Promise.resolve();
      worker.onerror=e=>{worker.terminate();reject(Error(e.message))};
      worker.onmessage=({data})=>{
        if(data.error){worker.terminate();reject(Error(data.error+'\n'+data.stack))}
        else if(data.done){worker.terminate();pending.then(()=>resolve(data),reject)}
        else pending=pending.then(()=>window.record(data)).catch(e=>{worker.terminate();reject(e)});
      };
      worker.postMessage(params);
    }),{method,local,quick});
    assert.deepEqual(report.missing,[]);
    assert.equal(report.first,quick?1:8);
    console.log(method,report.operations,'suspensions',report.paths.length,'paths, all rows reached');
  }
  assert.equal(seen.size,quick?256:2048);
  mkdirSync(out,{recursive:true});
  for(const [panel,,name] of panels){
    assert.equal(dest[panel].length,quick?256:1024);
    const header='mass,seed,episode,method,done,steps,reward,r200,r600,r1300,trajectory_sha256';
    writeFileSync(join(out,(quick?'sample-':'')+name),[header,...dest[panel],''].join('\n'),{flag:'wx'});
  }
  await page.close();
}finally{await browser.close()}
