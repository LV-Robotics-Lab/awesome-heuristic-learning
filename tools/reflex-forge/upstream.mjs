// Run the original checked-in TypeScript as the reference in Node (24+).
// This tool accepts no external program text, no remote requests and no credentials.
import {stripTypeScriptTypes} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

export const lab=new URL('../../docs/lab/reflex-forge/',import.meta.url);
export const source=key=>readFileSync(new URL(key,lab),'utf8');
const swing=new URL(import.meta.url).searchParams.has('swing');
const base=new URL('upstream/'+(swing?'swing/':''),import.meta.url);
const sim=new URL('environments.ts',swing?base:lab);
const workerFile=new URL('sandboxWorker.ts',base);
const known=JSON.parse(readFileSync(new URL('digests.json',base)));
for(const file of [sim,workerFile,...(swing?[new URL('types.ts',base)]:[])]){
  const digest=createHash('sha256').update(readFileSync(file)).digest('hex');
  assert.equal(digest,known[file.pathname.split('/').at(-1)]);
}
export const upstream=await import(sim.href);
export const gen0=upstream.NAIVE_POLICY_CODE;
const ts=readFileSync(workerFile,'utf8').replace("from './environments'","from '"+sim.href+"'");
const src=stripTypeScriptTypes(ts,{mode:'strip'});
const helper='const self={};\n'+src+'\nexport {self,runEpisodes,compilePolicy,tunePolicyParameters,parseParamBlock};';
const mod=await import('data:text/javascript;base64,'+Buffer.from(helper).toString('base64'));
const labStart=source('lab-start.js').slice('export '.length).trim();
export const codeOf=key=>key==='gen0'?gen0:key==='lab-start'?labStart:source(key==='lab-swing'?'lab-swing.js':'lab-final.js').slice('export '.length).trim();

export function evaluate(key,{seeds=upstream.DEFAULT_SEEDS,obstacles=upstream.DEFAULT_OBSTACLES,wind=true,tune=false}={}){
  const code=codeOf(key);
  let result;
  mod.self.postMessage=e=>{result=e.result};
  mod.self.onmessage({data:{id:0,code,obstacles,windEnabled:wind,seeds,tune}});
  assert.equal(result.ok,true,result.error);
  return result;
}
export function episodes(key,{seeds=upstream.DEFAULT_SEEDS,obstacles=upstream.DEFAULT_OBSTACLES,wind=true}={}){
  return mod.runEpisodes(mod.compilePolicy(codeOf(key)),seeds,obstacles,wind,true);
}

