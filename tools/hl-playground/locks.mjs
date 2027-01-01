// The public snapshot identifies exact bytes including the mixed LF/CRLF endings.
import {readFileSync as read} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';

export const pin='9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574';
export const fingerprint='8c3bd3b2d26bedf6845b1d070960569aee17f241421eab7253bca3f7a74e9439';
export const sets={D:'HL-Evaluation-C/public/dev.json',E:'HL-Evaluation-C/private/blind.json',F:'HL-Evaluation-F/secret/test.json'};
export const hash=buf=>createHash('sha256').update(buf).digest('hex');
export function archive(directory){
  assert(directory,'Provide a pristine HL Playground checkout at '+pin);
  const root=resolve(directory),snapshot=read(join(root,'snapshot.json'));
  assert.equal(hash(snapshot),fingerprint,'Unexpected snapshot');
  const locked=JSON.parse(snapshot);
  locked.LICENSE='5b7a251c029689d4badfe10f6c01524a8fa9b612dec8db19bd7e9092dc7a62da';
  const file=path=>{
    assert(locked[path],'Unknown source '+path);
    const bytes=read(join(root,path));
    assert.equal(hash(bytes),locked[path],'Check bytes of '+path+' (core.autocrlf=false)');
    return bytes;
  };
  const json=path=>JSON.parse(file(path));
  const {files,locks}=json('HL-Evaluation-F/finalists.json');
  const paths={};
  for(const [name,relative] of Object.entries(files)){
    const path=join('HL-Evaluation-F',relative).replaceAll('\\','/');
    assert.equal(locked[path],locks[relative]);
    paths[name]=path;
  }
  for(let i=1;i<=12;i++)paths['V'+i]='HL-Learner-D/V'+i+'.js';
  assert.equal(locked[paths.V12],locked[paths.HL]);
  paths.engine='HL-Evaluation-C/engine.mjs';
  const groups={
    D:['P1','V0',...Array.from({length:12},(_,i)=>'V'+(i+1))],
    E:['P1','V0','V12'],
    F:Object.keys(files)
  };
  return {locked,paths,file,json,groups,root};
}
