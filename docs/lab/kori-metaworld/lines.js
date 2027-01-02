import {actor} from './actor.js';
import {lines} from './translated.js';

// Look up the statements in the distributed simulation module itself. The
// Python line map comes from the AST that emits the executable controllers.
const sim='environment.js';
const stops={
  read:'const observation=o;',
  command:'const action=policy.act(observation,trace);',
  target:'d.mocap_pos[i]=clip(',
  jaws:'d.ctrl.set(',
  physics:'for(let i=0;i<5;i++)mj.mj_step();',
  observe:'observe();',
  grade:'const result=grade();'
};
export function listing(task,version,files){
  const policy=actor(task,version),text={},entries=[],positions={};
  for(const name of [sim,...policy.files])text[name]=files[name].split('\n');
  function row(file,n,end,func,marker){
    const snippet=text[file].slice(n-1,end).map(x=>x.trim()).join(' ');
    const pos=entries.length+1;
    positions[marker||file+n]=pos;
    entries.push({pos,n,file,func,marker,snippet});
  }
  function bridge(marker){
    const line=text[sim].findIndex(s=>s.trimStart().startsWith(stops[marker]))+1;
    if(!line)throw Error('Missing controller stop '+marker);
    row(sim,line,line,'tick',marker);
  }
  bridge('read');
  for(const file of policy.files)for(const [n,end,fn] of lines[file])row(file,n,end,fn);
  for(const marker of Object.keys(stops).slice(1))bridge(marker);
  return {entries,positions,main:policy.files[0]};
}
export const policies=Object.keys(lines);
