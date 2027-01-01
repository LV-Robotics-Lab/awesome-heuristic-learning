// node tools/hl-playground/pack.mjs /path/to/hl-playground [outdir]
import {writeFileSync,mkdirSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {archive,hash,pin,sets} from './locks.mjs';
import {engine,policy} from './instrument.mjs';

const arc=archive(process.argv[2]);
const out=process.argv[3]?resolve(process.argv[3]):fileURLToPath(new URL('../../docs/lab/playground/',import.meta.url));
mkdirSync(out,{recursive:true});
const save=(path,buf)=>writeFileSync(join(out,path),buf);
const notice='// Adapted from HL Playground · Copyright (c) 2026-2027 杨林 · MIT (LICENSE-HL-Playground.txt).\n'+
  '// Generated with tools/hl-playground/pack.mjs from '+pin+'.\n';
const sources={},tracks={},definitions=[],makers=[];
for(const [key,path] of Object.entries(arc.paths)){
  const bytes=arc.file(path),code=bytes.toString('utf8');
  sources[key]={path,bytes:bytes.length,sha:hash(bytes),code};
  if(key==='engine'){
    save('engine.js',notice+engine(code)+'\n');
  }else if(key==='HL'){
    makers.push('HL:createV12');
  }else{
    definitions.push(policy(key,code));
    makers.push(key+':create'+key);
  }
}
for(const [name,path] of Object.entries(sets)){
  const raw=arc.file(path),zip=gzipSync(raw,{level:9}),asset='tracks-'+name+'.bin';
  const index=JSON.parse(raw).map(sc=>[sc.scenarioId,sc.shortName,sc.name,sc.trackGeometry.totalLength]);
  tracks[name]={path,asset,sha:hash(raw),bytes:raw.length,index};
  save(asset,zip);
  console.log(asset,index.length,zip.length);
}
save('programs.js',notice+definitions.join('\n\n')+
  '\nexport const factories={'+makers.join(',')+'};\n');
save('originals.js',notice+Object.entries({pin,groups:arc.groups,sources,tracks})
  .map(([k,v])=>'export const '+k+'='+JSON.stringify(v,null,2)+';\n').join(''));
save('LICENSE-HL-Playground.txt',arc.file('LICENSE').toString().trimEnd()+'\n');
