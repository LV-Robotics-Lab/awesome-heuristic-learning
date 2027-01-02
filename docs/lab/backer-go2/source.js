import {original,verified} from '../upstream.js';
export const repo='bokubokulee-gif/backer-hl-locomotion',sha='435fe2b2fc5c284e90f62dccabe41d811b5f784a';
export const link='https://github.com/'+repo+'/blob/'+sha+'/';
export const policy='policies/policy_frozen.py',arena='sim_arena.py',scene='assets/unitree_go2/arena_scene.xml';
const files={
  [policy]:'1254f5079d1ae4a375c65edde8ad53f17ed4c1b9df25cb102cdc97bf583b91c3',
  [arena]:'98d813dba5429838f6660119195c100ab888e3168934911dc2e8ec0bb5c9741a',
  [scene]:'f943cf9120a613d9e43ed821e4e2c10af1bb798f5965c70e997d4d08da642d4b'
};
const decode=buf=>new TextDecoder('utf-8',{fatal:true}).decode(buf);
export async function local(path,digest){
  const r=await fetch(new URL(path,import.meta.url));
  if(!r.ok)throw Error('Missing '+path);
  const b=await r.arrayBuffer();
  return digest?verified(b,digest):decode(b);
}
export async function sources(){
  const signal=new AbortController().signal;
  const raw=await Promise.all(Object.keys(files).map(async path=>{
    const content=await original({repo,sha,path,digest:files[path],file:'backer-go2/'+path,signal});
    return [path,{text:decode(content),link:link+path}];
  }));
  const model=await local('../go2/go2.xml','50adb09a4365293e2acdaf2010ae35a82b0f09fea18ae51806fef91e310ed04a');
  raw.push(['go2.xml',{text:decode(model),link:link+'assets/unitree_go2/go2.xml'}]);
  return Object.fromEntries(raw);
}
